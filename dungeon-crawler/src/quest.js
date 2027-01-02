// ─────────────────────────────────────────────────────────────────────────────
//  QUEST SYSTEM — quest state, Quest Conversation Stage, quest log (L key)
// ─────────────────────────────────────────────────────────────────────────────

import { asset } from './assets.js';
import { playSoundByUrl, playQuestAudio, fadeOutQuestAudio, playItemSound } from './audio.js';
import { party, addGold } from './party.js';
import { getItemDef } from './items.js';
import { showMessage } from './minimap.js';
import { addItemToInventory, consumeItemAt } from './equipment.js';
import { hideNpcSubtitle } from './npc-subtitle.js';
import { showDramaticUnlock } from './dramatic-banner.js';
import QUESTS from './data/quests.json';
import { getHelpTopicsForNpc, getHelpPage, openHelpPage } from './help-pages.js';

// ── NPC Presentation Metadata ────────────────────────────────────────────────
const NPC_PROFILES = {
    'weapons-merchant': {
        name: 'Weapons Merchant',
        portrait: '/icons/npc-profile/merchant.webp',
    },
    'potion-merchant': {
        name: 'The Apothecary',
        portrait: '/icons/npc-profile/potion-merchant.webp',
    },
    'monster-npc': {
        name: 'Barnaby',
        portrait: '/icons/npc-profile/monster-npc-barnaby.webp',
    },
    'stance-npc': {
        name: 'Stance Master',
        portrait: '/icons/npc-profile/stance-npc.webp',
    },
    'scroll-merchant': {
        name: 'Aldous Vane',
        portrait: '/icons/npc-profile/scroll-merchant.webp',
    },
};

function _getNpcProfile(npcId, quest = null) {
    const base = NPC_PROFILES[npcId] || {};
    return {
        name: quest?.giverName || base.name || 'Traveller',
        portrait: quest?.portrait || base.portrait || null,
    };
}

// Ephemeral hooks registered by objects.js at init time (avoids circular ESM imports)
let _npcGestureTrigger = null;
let _setPlayerFrozenHook = null;
let _isMonsterSlainHook = null;
let _onStationUnlockedHook = null;
export function setQuestStageHooks({ triggerNpcGesture, setPlayerFrozen, isMonsterSlain, onStationUnlocked } = {}) {
    if (typeof triggerNpcGesture === 'function') _npcGestureTrigger = triggerNpcGesture;
    if (typeof setPlayerFrozen === 'function') _setPlayerFrozenHook = setPlayerFrozen;
    if (typeof isMonsterSlain === 'function') _isMonsterSlainHook = isMonsterSlain;
    if (typeof onStationUnlocked === 'function') _onStationUnlockedHook = onStationUnlocked;
}

export function isQuestCompleted(questId) {
    return _questLog[questId] === 'completed';
}

// ── State ────────────────────────────────────────────────────────────────────
// questId → 'available' | 'accepted' | 'completed'
const _questLog = {};

let _questDialogOpen = false;
let _questStageOpen = false;
let _questLogOpen = false;
let _npcChoiceOpen = false;
let _pendingNpcChoiceCallback = null; // { talk, trade }

// Ephemeral Quest Stage session state (not saved)
let _stageReturnContext = null; // { returnToMerchant, listContainer, npcQuests, npcId }
let _stageTypingTimer = null;
let _stageFullText = '';
let _stageTypedIndex = 0;
let _stageTypingDone = true;
let _stageSessionId = 0;
let _pendingMerchantRestoreAfterComplete = null;

// ── Public getters / setters (for save/restore) ─────────────────────────────

export function getQuestLog() {
    return { ..._questLog };
}

export function setQuestLog(data) {
    Object.keys(_questLog).forEach(k => delete _questLog[k]);
    if (data) Object.assign(_questLog, data);
}

export function isQuestModalOpen() {
    const completeOpen = !document.getElementById('quest-complete-overlay')?.classList.contains('chest-hidden');
    return _questDialogOpen || _questStageOpen || _questLogOpen || _npcChoiceOpen || completeOpen;
}

// ── Inventory / Requirement helpers ──────────────────────────────────────────

function _countPartyItem(itemName) {
    let count = 0;
    for (const m of party) {
        if (m.isEmpty) continue;
        for (const it of m.inventory) {
            if (it && it.name === itemName) {
                count += (it.quantity || 1);
            }
        }
    }
    return count;
}

function _isQuestLocked(quest) {
    const prereqs = quest.prerequisiteQuests;
    if (!prereqs || prereqs.length === 0) return false;
    return prereqs.some(id => _questLog[id] !== 'completed');
}

function _checkQuestRequirements(quest) {
    if (quest.requiredItems?.length) {
        for (const reqItemName of quest.requiredItems) {
            if (_countPartyItem(reqItemName) < 1) return false;
        }
    }
    if (quest.requiredKills?.length) {
        for (const target of quest.requiredKills) {
            if (!_isMonsterSlainHook?.(target.level ?? 1, target.id)) return false;
        }
    }
    return true;
}

export function onMonsterSlainForQuests(monster) {
    if (!monster) return;
    const mLevel = monster.level ?? 1;
    for (const q of QUESTS) {
        if (_questLog[q.id] !== 'accepted' || !q.requiredKills?.length) continue;
        const matches = q.requiredKills.some(t => t.id === monster.id && (t.level ?? 1) === mLevel);
        if (!matches) continue;

        const slainCount = q.requiredKills.filter(t => _isMonsterSlainHook?.(t.level ?? 1, t.id)).length;
        const total = q.requiredKills.length;
        const profile = _getNpcProfile(q.giver, q);
        if (slainCount >= total) {
            showMessage(`${q.name}: All ${total}/${total} cleared! Return to ${profile.name}.`);
        } else {
            showMessage(`${q.name}: ${monster.name} slain (${slainCount}/${total}).`);
        }
    }
}

// ── Reward items ─────────────────────────────────────────────────────────────

function _giveRewardItems(itemNames) {
    for (const name of itemNames) {
        let placed = false;
        for (let i = 0; i < party.length; i++) {
            if (party[i].isEmpty) continue;
            if (addItemToInventory(i, name, 1)) { placed = true; break; }
        }
        if (placed) {
            playItemSound(name);
            const rewardDef = getItemDef(name);
            const wsSuffix = rewardDef?.weaponSkill?.name ? ` — Skill: ${rewardDef.weaponSkill.name}` : '';
            showMessage(`Received: ${name}${wsSuffix}`);
        } else {
            showMessage(`No room for ${name}!`);
        }
    }
}

// ── NPC choice panel (Talk / Trade) ─────────────────────────────────────────

export function showNpcChoice(talkCb, tradeCb) {
    _pendingNpcChoiceCallback = { talk: talkCb, trade: tradeCb };
    document.getElementById('npc-choice-overlay').classList.remove('chest-hidden');
    _npcChoiceOpen = true;
}

function _closeNpcChoice() {
    document.getElementById('npc-choice-overlay').classList.add('chest-hidden');
    _npcChoiceOpen = false;
    _pendingNpcChoiceCallback = null;
}

// ── Quest Dialog (NPC quest panel) ──────────────────────────────────────────

export function renderMerchantQuestPanel(npcId) {
    const container = document.getElementById('merchant-quest-body');
    if (!container) return;
    const npcQuests = QUESTS.filter(q => q.giver === npcId);
    const helpTopics = getHelpTopicsForNpc(npcId);
    if (!npcQuests.length && !helpTopics.length) {
        container.innerHTML = '<div class="merchant-quest-empty">No quests available.</div>';
        return;
    }
    _renderQuestList(container, npcQuests, npcId, { fromMerchant: true });
}

export function openQuestDialog(npcId) {
    const npcQuests = QUESTS.filter(q => q.giver === npcId);
    if (!npcQuests.length) return;

    // If the NPC only has a single unlocked quest, jump straight to the Quest Stage
    const unlocked = npcQuests.filter(q => {
        const status = _questLog[q.id] || 'available';
        return !(status === 'available' && _isQuestLocked(q));
    });
    if (npcQuests.length === 1 && unlocked.length === 1) {
        openQuestStage(unlocked[0], { npcId, returnToMerchant: false });
        return;
    }

    const overlay = document.getElementById('quest-dialog-overlay');
    const body = document.getElementById('quest-dialog-body');

    _renderQuestList(body, npcQuests, npcId, { fromMerchant: false });

    overlay.classList.remove('chest-hidden');
    _questDialogOpen = true;
}

function _closeQuestDialog() {
    document.getElementById('quest-dialog-overlay')?.classList.add('chest-hidden');
    _questDialogOpen = false;
}

function _renderQuestList(body, npcQuests, npcId = null, { fromMerchant = false } = {}) {
    body.innerHTML = '';
    const list = document.createElement('div');
    list.className = 'quest-list';

    npcQuests.forEach(q => {
        const status = _questLog[q.id] || 'available';
        const locked = status === 'available' && _isQuestLocked(q);
        const ready = status === 'accepted' && _checkQuestRequirements(q);
        const row = document.createElement('div');
        row.className = 'quest-list-item';

        const marker = document.createElement('span');
        marker.className = 'quest-list-marker';
        if (locked) {
            marker.textContent = '🔒';
            marker.classList.add('quest-marker-locked');
        } else if (ready) {
            marker.textContent = '?';
            marker.classList.add('quest-marker-ready');
        } else if (status === 'available') {
            marker.textContent = '!';
            marker.classList.add('quest-marker-new');
        } else if (status === 'accepted') {
            marker.textContent = '•';
            marker.classList.add('quest-marker-active');
        } else {
            marker.textContent = '✓';
            marker.classList.add('quest-marker-done');
        }

        const name = document.createElement('span');
        name.className = 'quest-list-name';
        name.textContent = q.name;

        const badge = document.createElement('span');
        badge.className = 'quest-list-badge';
        if (locked) {
            badge.textContent = 'locked';
            badge.classList.add('quest-locked-badge');
            row.classList.add('quest-list-item-locked');
        } else if (ready) {
            badge.textContent = 'Ready!';
            badge.classList.add('quest-ready-badge');
        } else if (status === 'accepted') {
            badge.textContent = 'active';
            badge.classList.add('quest-accepted-badge');
        } else if (status === 'completed') {
            badge.textContent = 'done';
            badge.classList.add('quest-completed-badge');
        }

        row.appendChild(marker);
        row.appendChild(name);
        if (badge.textContent) row.appendChild(badge);

        if (!locked) {
            row.addEventListener('click', () => {
                if (!fromMerchant) _closeQuestDialog();
                openQuestStage(q, {
                    npcId: npcId || q.giver,
                    returnToMerchant: fromMerchant,
                    listContainer: body,
                    npcQuests,
                });
            });
        }
        list.appendChild(row);
    });

    body.appendChild(list);

    // Append help-page entries (lore topics) for this NPC, if any.
    const helpTopics = npcId ? getHelpTopicsForNpc(npcId) : [];
    if (helpTopics.length) {
        const header = document.createElement('div');
        header.className = 'merchant-quest-panel-label help-topic-section-label';
        header.textContent = 'Lore & Knowledge';
        body.appendChild(header);

        const helpList = document.createElement('div');
        helpList.className = 'quest-list help-topic-list';
        helpTopics.forEach(topicId => {
            const page = getHelpPage(topicId);
            if (!page) return;
            const row = document.createElement('div');
            row.className = 'quest-list-item help-topic-item';
            row.style.setProperty('--help-accent', page.accent);

            const mark = document.createElement('span');
            mark.className = 'help-topic-mark';
            mark.textContent = topicId === 'magic' ? '✦' : '⚔';
            mark.style.color = page.accent;

            const name = document.createElement('span');
            name.className = 'quest-list-name';
            name.textContent = page.listLabel;

            row.appendChild(mark);
            row.appendChild(name);
            row.addEventListener('click', () => openHelpPage(topicId));
            helpList.appendChild(row);
        });
        body.appendChild(helpList);
    }
}

// ── Quest Conversation Stage (Option 2: CRPG Dialogue over live 3D NPC) ──────

function _stopStageTyping() {
    if (_stageTypingTimer) {
        clearInterval(_stageTypingTimer);
        _stageTypingTimer = null;
    }
}

function _setStageSpeaking(active) {
    const frame = document.getElementById('quest-stage-portrait-frame');
    const indicator = document.getElementById('quest-stage-voice-indicator');
    if (frame) frame.classList.toggle('is-speaking', !!active);
    if (indicator) indicator.classList.toggle('quest-stage-hidden', !active);
}

function _revealAllStageText() {
    _stopStageTyping();
    _stageTypedIndex = _stageFullText.length;
    _stageTypingDone = true;
    const textEl = document.getElementById('quest-stage-text');
    const hintEl = document.getElementById('quest-stage-skip-hint');
    if (textEl) textEl.textContent = _stageFullText ? `“${_stageFullText}”` : '';
    if (hintEl) hintEl.classList.add('is-done');
}

function _startStageTypewriter(fullText, msPerChar = 28) {
    _stopStageTyping();
    _stageFullText = fullText || '';
    _stageTypedIndex = 0;
    _stageTypingDone = _stageFullText.length === 0;

    const textEl = document.getElementById('quest-stage-text');
    const hintEl = document.getElementById('quest-stage-skip-hint');
    if (!textEl) return;

    if (_stageTypingDone) {
        textEl.textContent = '';
        if (hintEl) hintEl.classList.add('is-done');
        return;
    }

    textEl.textContent = '“';
    if (hintEl) hintEl.classList.remove('is-done');

    const stepMs = Math.max(16, Math.min(60, Math.round(msPerChar)));
    _stageTypingTimer = setInterval(() => {
        // Advance 1-2 chars per tick for smooth reading
        _stageTypedIndex = Math.min(_stageFullText.length, _stageTypedIndex + 1);
        const slice = _stageFullText.slice(0, _stageTypedIndex);
        if (_stageTypedIndex >= _stageFullText.length) {
            _revealAllStageText();
        } else {
            textEl.textContent = `“${slice}”`;
        }
    }, stepMs);
}

function _buildObjectiveChips(quest) {
    const frag = document.createDocumentFragment();
    if (quest.requiredItems?.length) {
        for (const reqItemName of quest.requiredItems) {
            const have = _countPartyItem(reqItemName);
            const met = have >= 1;
            const chip = document.createElement('span');
            chip.className = 'quest-obj-chip' + (met ? ' is-met' : '');
            const keptTag = quest.keepRequiredItems ? ' (kept)' : '';
            chip.textContent = `${met ? '✓' : '○'} ${reqItemName} (${Math.min(have, 1)}/1)${keptTag}`;
            frag.appendChild(chip);
        }
    }
    if (quest.requiredKills?.length) {
        const slainCount = quest.requiredKills.filter(t => _isMonsterSlainHook?.(t.level ?? 1, t.id)).length;
        const total = quest.requiredKills.length;
        const met = slainCount >= total;
        const chip = document.createElement('span');
        chip.className = 'quest-obj-chip' + (met ? ' is-met' : '');
        chip.textContent = `${met ? '✓' : '○'} Critters Slain (${slainCount}/${total})`;
        frag.appendChild(chip);
    }
    return frag;
}

function _buildKillChecklistGrid(quest, { compact = false } = {}) {
    if (!quest.requiredKills?.length) return null;
    const grid = document.createElement('div');
    grid.className = compact ? 'quest-kill-grid quest-kill-grid-compact' : 'quest-kill-grid';

    for (const target of quest.requiredKills) {
        const slain = !!_isMonsterSlainHook?.(target.level ?? 1, target.id);
        const card = document.createElement('div');
        card.className = 'quest-kill-card' + (slain ? ' is-slain' : ' is-alive');
        card.title = `${target.name} — ${slain ? 'Slain' : 'Still Alive'}`;

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'quest-kill-thumb';
        if (target.image) {
            const img = document.createElement('img');
            img.src = asset(target.image);
            img.alt = target.name;
            thumbWrap.appendChild(img);
        }
        const badge = document.createElement('span');
        badge.className = 'quest-kill-badge';
        badge.textContent = slain ? '✓' : '•';
        thumbWrap.appendChild(badge);
        card.appendChild(thumbWrap);

        const info = document.createElement('div');
        info.className = 'quest-kill-info';
        const nameEl = document.createElement('span');
        nameEl.className = 'quest-kill-name';
        nameEl.textContent = target.name;
        const stateEl = document.createElement('span');
        stateEl.className = 'quest-kill-state';
        stateEl.textContent = slain ? 'Slain' : 'Alive';
        info.appendChild(nameEl);
        info.appendChild(stateEl);
        card.appendChild(info);

        grid.appendChild(card);
    }
    return grid;
}

function _buildRewardChips(rewardsList) {
    const frag = document.createDocumentFragment();
    if (!rewardsList?.length) return frag;

    for (const reward of rewardsList) {
        const chip = document.createElement('span');
        chip.className = 'quest-reward-chip';

        if (typeof reward === 'object' && reward.name === 'Gold Coins') {
            const img = document.createElement('img');
            img.src = asset('/icons/gold_coins.webp');
            img.alt = 'Gold';
            chip.appendChild(img);
            const lbl = document.createElement('span');
            lbl.textContent = `${reward.quantity || 0} Gold`;
            chip.appendChild(lbl);
        } else {
            const name = typeof reward === 'string' ? reward : reward.name;
            const def = getItemDef(name);
            if (def?.icon) {
                const img = document.createElement('img');
                img.src = asset(def.icon);
                img.alt = name;
                chip.appendChild(img);
            }
            const lbl = document.createElement('span');
            lbl.textContent = name;
            chip.appendChild(lbl);
        }
        frag.appendChild(chip);
    }
    return frag;
}

function _restoreMerchantIfNeeded(ctx) {
    if (!ctx?.returnToMerchant) return;
    const merchantOverlay = document.getElementById('merchant-overlay');
    if (merchantOverlay) merchantOverlay.classList.remove('merchant-hidden');
    if (ctx.listContainer && ctx.listContainer.isConnected && ctx.npcQuests) {
        _renderQuestList(ctx.listContainer, ctx.npcQuests, ctx.npcId, { fromMerchant: true });
    } else if (ctx.npcId) {
        renderMerchantQuestPanel(ctx.npcId);
    }
}

export function closeQuestStage({ fadeAudio = true, restoreMerchant = true } = {}) {
    if (!_questStageOpen) return;
    _stageSessionId++;
    _stopStageTyping();
    _setStageSpeaking(false);
    if (fadeAudio) fadeOutQuestAudio(0.35);

    const overlay = document.getElementById('quest-stage-overlay');
    if (overlay) overlay.classList.add('chest-hidden');
    _questStageOpen = false;
    _setPlayerFrozenHook?.(false);

    const ctx = _stageReturnContext;
    _stageReturnContext = null;

    if (restoreMerchant) {
        _restoreMerchantIfNeeded(ctx);
    }
}

export function openQuestStage(quest, {
    npcId = null,
    returnToMerchant = false,
    listContainer = null,
    npcQuests = null,
} = {}) {
    const overlay = document.getElementById('quest-stage-overlay');
    if (!overlay || !quest) return;

    const effectiveNpcId = npcId || quest.giver;
    const status = _questLog[quest.id] || 'available';
    const met = status === 'accepted' && _checkQuestRequirements(quest);
    const useCompletion = met || status === 'completed';

    // Temporarily hide merchant modal so the live 3D NPC is unobstructed
    if (returnToMerchant) {
        document.getElementById('merchant-overlay')?.classList.add('merchant-hidden');
    }

    _stageReturnContext = { returnToMerchant, listContainer, npcQuests, npcId: effectiveNpcId };
    _questStageOpen = true;
    const sessionId = ++_stageSessionId;

    // Freeze movement and clear any ambient bark subtitle
    _setPlayerFrozenHook?.(true);
    hideNpcSubtitle();

    // Trigger 3D NPC gesture animation in the world viewport
    _npcGestureTrigger?.(effectiveNpcId);

    // Populate NPC portrait & speaker name
    const profile = _getNpcProfile(effectiveNpcId, quest);
    const portraitEl = document.getElementById('quest-stage-portrait');
    const speakerEl = document.getElementById('quest-stage-speaker');
    if (speakerEl) speakerEl.textContent = profile.name;
    if (portraitEl) {
        if (profile.portrait) {
            portraitEl.src = asset(profile.portrait);
            portraitEl.style.display = '';
        } else {
            portraitEl.removeAttribute('src');
            portraitEl.style.display = 'none';
        }
    }

    // Header title + status pill
    const titleEl = document.getElementById('quest-stage-title');
    if (titleEl) titleEl.textContent = quest.name;

    const pillEl = document.getElementById('quest-stage-status-pill');
    if (pillEl) {
        pillEl.className = '';
        if (met) {
            pillEl.textContent = 'Ready to Turn In';
            pillEl.classList.add('pill-ready');
        } else if (status === 'available') {
            pillEl.textContent = 'New Quest';
            pillEl.classList.add('pill-available');
        } else if (status === 'accepted') {
            pillEl.textContent = 'In Progress';
            pillEl.classList.add('pill-accepted');
        } else {
            pillEl.textContent = 'Completed';
            pillEl.classList.add('pill-completed');
        }
    }

    // Dialogue text + optional ElevenLabs voice audio
    const speechText = (useCompletion && quest.completionText) ? quest.completionText : quest.text;
    const audioPath = (useCompletion && quest.completionAudio) ? quest.completionAudio : quest.audio;

    // Start typewriter immediately with comfortable default pace; if voiced audio loads, re-pace to match voice
    _startStageTypewriter(speechText, 28);
    _setStageSpeaking(false);

    if (audioPath) {
        playQuestAudio(asset(audioPath), 0.85).then(src => {
            if (!src || sessionId !== _stageSessionId) return;
            _setStageSpeaking(true);

            // Re-pace typewriter to roughly match voice duration if still typing
            if (!_stageTypingDone && src.buffer?.duration && _stageFullText.length > 0) {
                const remainingChars = Math.max(1, _stageFullText.length - _stageTypedIndex);
                const targetMs = Math.max(1200, src.buffer.duration * 920);
                const msPerChar = targetMs / remainingChars;
                _stopStageTyping();
                const stepMs = Math.max(18, Math.min(62, Math.round(msPerChar)));
                const textEl = document.getElementById('quest-stage-text');
                _stageTypingTimer = setInterval(() => {
                    _stageTypedIndex = Math.min(_stageFullText.length, _stageTypedIndex + 1);
                    if (_stageTypedIndex >= _stageFullText.length) {
                        _revealAllStageText();
                    } else if (textEl) {
                        textEl.textContent = `“${_stageFullText.slice(0, _stageTypedIndex)}”`;
                    }
                }, stepMs);
            }

            src.addEventListener('ended', () => {
                if (sessionId === _stageSessionId) {
                    _setStageSpeaking(false);
                }
            });
        });

        if (status === 'available' && quest.video) {
            window.playNectarQuestVideo?.();
        }
    }

    // Meta bar: Objectives & Rewards
    const objContainer = document.getElementById('quest-stage-objectives');
    const rewContainer = document.getElementById('quest-stage-rewards');
    const metaEl = document.getElementById('quest-stage-meta');

    if (objContainer) {
        objContainer.innerHTML = '';
        if (quest.requiredItems?.length || quest.requiredKills?.length || quest.objectiveText) {
            const sec = document.createElement('div');
            sec.className = 'quest-meta-section';
            const lbl = document.createElement('div');
            lbl.className = 'quest-meta-label';
            lbl.textContent = 'Objective';
            sec.appendChild(lbl);

            const listWrap = document.createElement('div');
            listWrap.className = 'quest-meta-list';
            if (quest.objectiveText) {
                const chip = document.createElement('span');
                chip.className = 'quest-obj-chip' + (met ? ' is-met' : '');
                chip.textContent = quest.objectiveText;
                listWrap.appendChild(chip);
            }
            listWrap.appendChild(_buildObjectiveChips(quest));
            sec.appendChild(listWrap);

            if (quest.requiredKills?.length) {
                const killGrid = _buildKillChecklistGrid(quest, { compact: true });
                if (killGrid) sec.appendChild(killGrid);
            }
            objContainer.appendChild(sec);
        }
    }

    if (rewContainer) {
        rewContainer.innerHTML = '';
        const hasCompletionRewards = quest.completionRewards?.length > 0;
        const hasUpfrontItems = status === 'available' && quest.rewardItems?.length > 0;
        if (hasCompletionRewards || hasUpfrontItems) {
            const sec = document.createElement('div');
            sec.className = 'quest-meta-section';
            const lbl = document.createElement('div');
            lbl.className = 'quest-meta-label';
            lbl.textContent = hasUpfrontItems && !hasCompletionRewards ? 'Provided' : 'Rewards';
            sec.appendChild(lbl);

            const listWrap = document.createElement('div');
            listWrap.className = 'quest-meta-list';
            if (hasCompletionRewards) {
                listWrap.appendChild(_buildRewardChips(quest.completionRewards));
            }
            if (hasUpfrontItems) {
                for (const itemName of quest.rewardItems) {
                    const chip = document.createElement('span');
                    chip.className = 'quest-obj-chip';
                    chip.textContent = `+ ${itemName} (on accept)`;
                    listWrap.appendChild(chip);
                }
            }
            sec.appendChild(listWrap);
            rewContainer.appendChild(sec);
        }
    }

    if (metaEl) {
        const hasMeta = (objContainer?.children.length || 0) > 0 || (rewContainer?.children.length || 0) > 0;
        metaEl.classList.toggle('quest-stage-hidden', !hasMeta);
    }

    // Action buttons
    const actionsEl = document.getElementById('quest-stage-actions');
    if (actionsEl) {
        actionsEl.innerHTML = '';

        if (status === 'available') {
            const declineBtn = document.createElement('button');
            declineBtn.className = 'quest-btn quest-btn-decline';
            declineBtn.textContent = returnToMerchant ? 'Back to Shop' : 'Decline';
            declineBtn.addEventListener('click', () => closeQuestStage({ fadeAudio: true, restoreMerchant: true }));
            actionsEl.appendChild(declineBtn);

            const acceptBtn = document.createElement('button');
            acceptBtn.className = 'quest-btn quest-btn-accept';
            acceptBtn.textContent = 'Accept Quest';
            acceptBtn.addEventListener('click', () => {
                _questLog[quest.id] = 'accepted';
                showDramaticUnlock('Quest Accepted', quest.name);
                if (quest.rewardItems?.length) {
                    _giveRewardItems(quest.rewardItems);
                }
                closeQuestStage({ fadeAudio: true, restoreMerchant: true });
            });
            actionsEl.appendChild(acceptBtn);
        } else if (met) {
            const backBtn = document.createElement('button');
            backBtn.className = 'quest-btn quest-btn-decline';
            backBtn.textContent = returnToMerchant ? 'Back to Shop' : 'Close';
            backBtn.addEventListener('click', () => closeQuestStage({ fadeAudio: true, restoreMerchant: true }));
            actionsEl.appendChild(backBtn);

            const claimBtn = document.createElement('button');
            claimBtn.className = 'quest-btn quest-btn-claim';
            claimBtn.textContent = 'Claim Reward';
            claimBtn.addEventListener('click', () => {
                claimBtn.disabled = true;
                const savedCtx = _stageReturnContext;
                closeQuestStage({ fadeAudio: false, restoreMerchant: false });
                _completeQuest(quest, savedCtx);
            });
            actionsEl.appendChild(claimBtn);
        } else {
            const backBtn = document.createElement('button');
            backBtn.className = 'quest-btn quest-btn-decline';
            backBtn.textContent = returnToMerchant ? 'Back to Shop' : 'Close';
            backBtn.addEventListener('click', () => closeQuestStage({ fadeAudio: true, restoreMerchant: true }));
            actionsEl.appendChild(backBtn);
        }
    }

    overlay.classList.remove('chest-hidden');
}

function _completeQuest(quest, returnCtx = null) {
    // 1. Remove required items (unless quest flags them as kept).
    //    Stacked items are decremented by 1 rather than having the whole stack removed.
    if (quest.requiredItems && !quest.keepRequiredItems) {
        for (const reqItemName of quest.requiredItems) {
            for (const m of party) {
                if (m.isEmpty) continue;
                const idx = m.inventory.findIndex(it => it && it.name === reqItemName);
                if (idx !== -1) {
                    consumeItemAt(m, idx, 1);
                    break;
                }
            }
        }
    }

    // 2. Set status & unlock any tied hub crafting station
    _questLog[quest.id] = 'completed';
    if (quest.unlockStation) {
        _onStationUnlockedHook?.(quest.unlockStation);
    }

    // 3. Close legacy quest dialog if open
    _closeQuestDialog();

    // 4. Give rewards and show modal
    const itemNames = [];
    let gold = 0;
    if (quest.completionRewards) {
        quest.completionRewards.forEach(reward => {
            if (typeof reward === 'string') {
                itemNames.push(reward);
            } else if (reward.name === 'Gold Coins') {
                gold += (reward.quantity || 0);
            } else {
                itemNames.push(reward.name);
            }
        });
    }
    if (itemNames.length > 0) _giveRewardItems(itemNames);
    if (gold > 0) addGold(gold);

    _pendingMerchantRestoreAfterComplete = returnCtx;
    _showQuestCompleteModal(itemNames, gold);
}

function _closeQuestCompleteModal() {
    const overlay = document.getElementById('quest-complete-overlay');
    if (overlay) overlay.classList.add('chest-hidden');
    const ctx = _pendingMerchantRestoreAfterComplete;
    _pendingMerchantRestoreAfterComplete = null;
    if (ctx) _restoreMerchantIfNeeded(ctx);
}

function _showQuestCompleteModal(itemNames, gold) {
    const overlay = document.getElementById('quest-complete-overlay');
    const itemsEl = document.getElementById('quest-complete-items');
    itemsEl.innerHTML = '';

    for (const name of itemNames) {
        const def = getItemDef(name);
        const row = document.createElement('div');
        row.className = 'quest-complete-item';
        if (def?.icon) {
            const iconWrap = document.createElement('div');
            iconWrap.className = 'merch-slot';
            iconWrap.style.width = '64px';
            iconWrap.style.height = '64px';
            iconWrap.style.flexShrink = '0';
            const img = document.createElement('img');
            img.src = asset(def.icon);
            img.alt = name;
            iconWrap.appendChild(img);
            row.appendChild(iconWrap);
        }
        const label = document.createElement('span');
        label.className = 'quest-complete-item-name';
        label.textContent = name;
        row.appendChild(label);
        itemsEl.appendChild(row);
    }
    if (gold > 0) {
        const row = document.createElement('div');
        row.className = 'quest-complete-item';
        const iconWrap = document.createElement('div');
        iconWrap.className = 'merch-slot';
        iconWrap.style.width = '64px';
        iconWrap.style.height = '64px';
        iconWrap.style.flexShrink = '0';
        const img = document.createElement('img');
        img.crossOrigin = 'anonymous';
        img.src = asset('/icons/gold_coins.webp');
        img.alt = 'Gold';
        iconWrap.appendChild(img);
        row.appendChild(iconWrap);
        const label = document.createElement('span');
        label.className = 'quest-complete-item-name';
        label.textContent = `${gold} Gold`;
        row.appendChild(label);
        itemsEl.appendChild(row);
    }

    overlay.classList.remove('chest-hidden');
    playSoundByUrl(asset('/sounds/quest-complete.mp3'), 0.8);

    document.getElementById('quest-complete-ok').onclick = _closeQuestCompleteModal;
}

// ── Quest Log Modal (L key) ─────────────────────────────────────────────────

export function openQuestLogModal() {
    const overlay = document.getElementById('quest-log-overlay');
    const body = document.getElementById('quest-log-body');

    body.innerHTML = '';

    const accepted = QUESTS.filter(q => _questLog[q.id] === 'accepted');
    const completed = QUESTS.filter(q => _questLog[q.id] === 'completed');

    if (accepted.length === 0 && completed.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'quest-log-empty';
        empty.textContent = 'No active quests.';
        body.appendChild(empty);
    } else {
        if (accepted.length > 0) {
            const header = document.createElement('h3');
            header.className = 'quest-log-section-header';
            header.textContent = 'Active Quests';
            body.appendChild(header);

            accepted.forEach(q => {
                const entry = document.createElement('div');
                entry.className = 'quest-log-entry';

                const profile = _getNpcProfile(q.giver, q);
                const ready = _checkQuestRequirements(q);

                const head = document.createElement('div');
                head.className = 'quest-log-entry-head';

                const name = document.createElement('div');
                name.className = 'quest-log-entry-name';
                name.style.marginBottom = '0';
                name.textContent = q.name;
                head.appendChild(name);

                if (ready) {
                    const pill = document.createElement('span');
                    pill.className = 'quest-log-ready-pill';
                    pill.textContent = `Return to ${profile.name}`;
                    head.appendChild(pill);
                } else {
                    const giver = document.createElement('span');
                    giver.className = 'quest-log-entry-giver';
                    giver.textContent = profile.name;
                    head.appendChild(giver);
                }
                entry.appendChild(head);

                if (q.requiredItems?.length || q.requiredKills?.length) {
                    const objWrap = document.createElement('div');
                    objWrap.className = 'quest-log-entry-objectives';
                    objWrap.appendChild(_buildObjectiveChips(q));
                    entry.appendChild(objWrap);
                }

                if (q.requiredKills?.length) {
                    const killGrid = _buildKillChecklistGrid(q, { compact: false });
                    if (killGrid) entry.appendChild(killGrid);
                }

                const text = document.createElement('div');
                text.className = 'quest-log-entry-text';
                text.textContent = q.text;
                entry.appendChild(text);

                body.appendChild(entry);
            });
        }

        if (completed.length > 0) {
            const header = document.createElement('h3');
            header.className = 'quest-log-section-header';
            header.textContent = 'Completed Quests';
            body.appendChild(header);

            completed.forEach(q => {
                const entry = document.createElement('div');
                entry.className = 'quest-log-entry quest-log-completed';

                const profile = _getNpcProfile(q.giver, q);
                const head = document.createElement('div');
                head.className = 'quest-log-entry-head';

                const name = document.createElement('div');
                name.className = 'quest-log-entry-name';
                name.style.marginBottom = '0';
                name.textContent = `✓ ${q.name}`;
                head.appendChild(name);

                const giver = document.createElement('span');
                giver.className = 'quest-log-entry-giver';
                giver.textContent = profile.name;
                head.appendChild(giver);

                entry.appendChild(head);
                body.appendChild(entry);
            });
        }
    }

    overlay.classList.remove('chest-hidden');
    _questLogOpen = true;
}

function _closeQuestLogModal() {
    document.getElementById('quest-log-overlay').classList.add('chest-hidden');
    _questLogOpen = false;
}

// ── Init (keyboard + button listeners) ──────────────────────────────────────

export function initQuests() {
    // NPC choice buttons
    document.getElementById('npc-choice-talk')?.addEventListener('click', () => {
        const cb = _pendingNpcChoiceCallback;
        _closeNpcChoice();
        if (cb?.talk) cb.talk();
    });
    document.getElementById('npc-choice-trade')?.addEventListener('click', () => {
        const cb = _pendingNpcChoiceCallback;
        _closeNpcChoice();
        if (cb?.trade) cb.trade();
    });

    // Quest Conversation Stage listeners
    document.getElementById('quest-stage-close')?.addEventListener('click', () => {
        closeQuestStage({ fadeAudio: true, restoreMerchant: true });
    });
    document.getElementById('quest-stage-dialogue-box')?.addEventListener('click', () => {
        if (!_stageTypingDone) _revealAllStageText();
    });
    document.getElementById('quest-stage-overlay')?.addEventListener('click', (e) => {
        if (e.target === document.getElementById('quest-stage-overlay')) {
            closeQuestStage({ fadeAudio: true, restoreMerchant: true });
        }
    });

    // Quest dialog close
    document.getElementById('quest-dialog-close')?.addEventListener('click', _closeQuestDialog);
    document.getElementById('quest-dialog-overlay')?.addEventListener('click', (e) => {
        if (e.target === document.getElementById('quest-dialog-overlay')) _closeQuestDialog();
    });

    // Quest log close
    document.getElementById('quest-log-close')?.addEventListener('click', _closeQuestLogModal);
    document.getElementById('quest-log-overlay')?.addEventListener('click', (e) => {
        if (e.target === document.getElementById('quest-log-overlay')) _closeQuestLogModal();
    });

    // Keyboard
    document.addEventListener('keydown', (e) => {
        if (_questStageOpen && (e.key === ' ' || e.key === 'Enter')) {
            if (!_stageTypingDone) {
                e.preventDefault();
                _revealAllStageText();
                return;
            }
        }
        if (e.key === 'Escape') {
            const completeOverlay = document.getElementById('quest-complete-overlay');
            if (completeOverlay && !completeOverlay.classList.contains('chest-hidden')) {
                _closeQuestCompleteModal();
                return;
            }
            if (_questStageOpen) { closeQuestStage({ fadeAudio: true, restoreMerchant: true }); return; }
            if (_npcChoiceOpen) { _closeNpcChoice(); return; }
            if (_questDialogOpen) { _closeQuestDialog(); return; }
            if (_questLogOpen) { _closeQuestLogModal(); return; }
        }
        if (e.key === 'l' || e.key === 'L') {
            // Don't open if any modal is open — check common modal states
            if (_questLogOpen) { _closeQuestLogModal(); return; }
            if (_questStageOpen || _questDialogOpen || _npcChoiceOpen) return;
            // Check if other modals are open (merchant, inventory, etc.)
            const merchantOpen = !document.getElementById('merchant-overlay')?.classList.contains('merchant-hidden');
            const chestOpen = !document.getElementById('chest-overlay')?.classList.contains('chest-hidden');
            const equipOpen = !document.getElementById('equip-overlay')?.classList.contains('equip-hidden');
            if (merchantOpen || chestOpen || equipOpen) return;
            openQuestLogModal();
        }
    });
}
