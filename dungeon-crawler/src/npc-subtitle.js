// ─────────────────────────────────────────────────────────────────────────────
//  NPC NARRATION / SUBTITLE COMPONENT
//
//  Shared bottom-center torn-parchment narration bar used by all speaking NPCs
//  across the game. Supports both single-line barks/greetings and multi-cue
//  timed transcripts for longer voice lines.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Verbatim transcripts keyed by relative audio path (matched against the
 * normalised tail of any URL, including S3/CDN asset URLs).
 *
 * Each entry has:
 *   speaker: string
 *   text?:   string                              (single-line dialogue)
 *   cues?:   Array<{ at: number, text: string }> (seconds from audio start)
 *   fallbackDurationMs?: number                  (used when buffer duration isn't passed)
 */
export const NPC_DIALOGUE_TRANSCRIPTS = {
  // ── The Gatekeeper (Level 0 & Level 4) ────────────────────────────────────
  'npcs/otter/intro.mp3': {
    speaker: 'The Gatekeeper',
    fallbackDurationMs: 26000,
    cues: [
      { at: 0,    text: "Well, look at the lot of you. I hope you're fond of the company — because that rubble behind you isn't moving anytime soon." },
      { at: 9.3,  text: "There's no climbing back out the way you came. The only way back to the surface is straight through this gate, all the way to the true exit." },
      { at: 18.6, text: "Just one small problem: something down there doesn't care to let anyone leave. Ready to see what it is?" },
    ],
  },
  'sounds/npcs/incomplete-party.mp3': {
    speaker: 'The Gatekeeper',
    text: 'A brave lot, certainly. But perhaps a bit thin? The darkness ahead demands four souls to balance the scales.',
    fallbackDurationMs: 7000,
  },
  'npcs/otter/post-minotaur.mp3': {
    speaker: 'The Gatekeeper',
    fallbackDurationMs: 28500,
    cues: [
      { at: 0,    text: "You've cleared the foyer, my friends. But don't bother cleaning your blades just yet." },
      { at: 6.8,  text: "The deeper levels don't care for your reputation — and the things waiting down there..." },
      { at: 12.6, text: "They've been eating Minotaurs for breakfast since the First Age." },
      { at: 18.0, text: 'Catch your breath, if you can. But keep your eyes open. The real descent begins now.' },
    ],
  },
  'npcs/otter/post-mino-bark.mp3': {
    speaker: 'The Gatekeeper',
    text: "The blood's already drying and the walls are listening. Unless you're planning on moving in, I suggest you keep walking.",
    fallbackDurationMs: 8800,
  },

  // ── Weapons & Armour Merchant (Level 0) ───────────────────────────────────
  'npcs/merchant1/quality-steel.mp3': {
    speaker: 'Weapons Merchant',
    text: "Quality steel speaks for itself. Look all you want — just don't touch the edges with bare thumbs.",
    fallbackDurationMs: 7500,
  },
  'npcs/merchant1/shield-dents.mp3': {
    speaker: 'Weapons Merchant',
    text: "Don't mind the dents in that shield — it's proof it works.",
    fallbackDurationMs: 4200,
  },
  'npcs/merchant1/what-can-i-do-for-you.mp3': {
    speaker: 'Weapons Merchant',
    text: 'What can I do for you?',
    fallbackDurationMs: 2500,
  },

  // ── Apothecary / Potion Merchant (Level 0) ────────────────────────────────
  'npcs/potion-merchant/greting1.mp3': {
    speaker: 'The Apothecary',
    text: 'Greetings, seeker.',
    fallbackDurationMs: 2500,
  },
  'npcs/potion-merchant/greeting2.mp3': {
    speaker: 'The Apothecary',
    text: "Stocking up? Wise. The dead don't have much use for gold.",
    fallbackDurationMs: 6500,
  },

  // ── Stance Master (Crow Realm & Level 0) ──────────────────────────────────
  'npcs/stance-npc/intro.mp3': {
    speaker: 'Stance Master',
    fallbackDurationMs: 26800,
    cues: [
      { at: 0,    text: "The silence... finally. That feathered fiend's croaking nearly drove me to madness." },
      { at: 7.2,  text: 'You have my eternal gratitude. To repay you, I will show you that steel is only as sharp as the mind behind it.' },
      { at: 16.0, text: 'Listen closely. There is a rhythm to the slaughter.' },
      { at: 20.4, text: 'By shifting your stance mid-fray, you do not just fight — you transcend.' },
    ],
  },
  'npcs/stance-npc/outro.mp3': {
    speaker: 'Stance Master',
    text: "I'm heading back to the camp at the entrance to gather my wits. Look for me there.",
    fallbackDurationMs: 5200,
  },
  'npcs/stance-npc/bark1.mp3': {
    speaker: 'Stance Master',
    text: 'May your stance be firm, and your spirit firmer.',
    fallbackDurationMs: 4200,
  },
  'npcs/stance-npc/bark2.mp3': {
    speaker: 'Stance Master',
    text: 'Still practicing your forms? I can see the arcane in your step.',
    fallbackDurationMs: 5000,
  },
  'npcs/stance-npc/bark3.mp3': {
    speaker: 'Stance Master',
    text: 'The air tastes sweeter since you silenced that crow.',
    fallbackDurationMs: 4200,
  },

  // ── Aldous Vane (Crow Realm & Level 0) ────────────────────────────────────
  'npcs/scroll-merchant/intro.mp3': {
    speaker: 'Aldous Vane',
    fallbackDurationMs: 25500,
    cues: [
      { at: 0,    text: 'By the ink of the ancients — rescuers! That infernal bird had me penned up here for days, pecking at my satchel and rattling my nerves!' },
      { at: 12.0, text: 'You have my deepest gratitude, my friends.' },
      { at: 16.0, text: 'A humble scholar has little gold to spare, but my finest arcane scrolls are yours for the taking.' },
    ],
  },
  'npcs/scroll-merchant/outro.mp3': {
    speaker: 'Aldous Vane',
    text: "I'm teleporting back to the entrance hall to set up my lectern. Seek me out there whenever you need a fresh spell scroll!",
    fallbackDurationMs: 8500,
  },
  'npcs/scroll-merchant/bark1.mp3': {
    speaker: 'Aldous Vane',
    text: 'Ah, a seeker of the arcane! Careful with the parchment — some of these inkings still bite.',
    fallbackDurationMs: 6500,
  },
  'npcs/scroll-merchant/bark2.mp3': {
    speaker: 'Aldous Vane',
    text: 'Steel dulls in the dark, friend, but a well-scribed spell? That burns eternal.',
    fallbackDurationMs: 5800,
  },
  'npcs/scroll-merchant/bark3.mp3': {
    speaker: 'Aldous Vane',
    text: 'Freshly bound and sealed in wax. Come, let us see what incantations suit your purse.',
    fallbackDurationMs: 6200,
  },

  // ── Barnaby (Level 1 pit & Level 0) ───────────────────────────────────────
  'npcs/monster-npc/help.mp3': {
    speaker: 'Barnaby',
    text: 'Hey! Down here! Please, help!',
    fallbackDurationMs: 5200,
  },
  'npcs/monster-npc/thank-you.mp3': {
    speaker: 'Barnaby',
    fallbackDurationMs: 27800,
    cues: [
      { at: 0,    text: 'Thank you, traveller! My legs are a bit shaky, but my head is still on straight — which is more than I expected ten minutes ago.' },
      { at: 8.4,  text: "Listen, I can't stay here. This air is thick with things that want to eat me, and you shouldn't linger either." },
      { at: 15.8, text: "I'm heading back to base camp. Once you've finished your business in this godforsaken hole, seek me out there." },
      { at: 22.4, text: "I owe you a debt, and I have knowledge of these halls that'll keep you breathing longer than a week." },
    ],
  },
  'npcs/monster-npc/greeting1.mp3': {
    speaker: 'Barnaby',
    text: "Back from the depths? Let's see what prizes you've plucked from the dark.",
    fallbackDurationMs: 5000,
  },
  'npcs/monster-npc/greeting2.mp3': {
    speaker: 'Barnaby',
    text: 'I can smell the essence on you from here. A productive trip, then?',
    fallbackDurationMs: 5000,
  },
  'npcs/monster-npc/new-essence.mp3': {
    speaker: 'Barnaby',
    fallbackDurationMs: 24500,
    cues: [
      { at: 0,    text: "Incredible! I've only ever read of this specimen in crumbling scrolls. Seeing it in the light — it's breathtaking." },
      { at: 7.8,  text: "I've already drafted a parchment listing the rare ingredients we'll need to harness this essence." },
      { at: 13.4, text: "Since you brought it to me, I'm offering you these scrolls at a special discount." },
      { at: 18.2, text: "Buy the parchment, gather what's listed, and I'll forge you something the likes of which this dungeon has never seen." },
    ],
  },

  // ── The Jester ────────────────────────────────────────────────────────────
  'sounds/npcs/welcome-adventure.mp3': {
    speaker: 'The Jester',
    text: 'Welcome, adventurers. You have done well to get this far.',
    fallbackDurationMs: 4800,
  },
};

let _dismissTimer = null;
let _cueTimers = [];

function _clearTimers() {
  if (_dismissTimer) {
    clearTimeout(_dismissTimer);
    _dismissTimer = null;
  }
  for (const id of _cueTimers) clearTimeout(id);
  _cueTimers = [];
}

function _ensureBar() {
  if (typeof document === 'undefined') return null;
  let bar = document.getElementById('npc-subtitle-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'npc-subtitle-bar';
    bar.innerHTML = `<div class="npc-sub-speaker"></div><div class="npc-sub-text"></div>`;
    document.body.appendChild(bar);
  }
  return bar;
}

function _renderLine(bar, speaker, text) {
  const speakerEl = bar.querySelector('.npc-sub-speaker');
  const textEl = bar.querySelector('.npc-sub-text');
  if (speakerEl) speakerEl.textContent = speaker ?? '';
  if (textEl) textEl.textContent = text ? `“${text}”` : '';
}

/**
 * Display a single NPC narration line in the shared bottom-center parchment bar.
 */
export function showNpcSubtitle(speaker, text, durationMs = 6000) {
  if (!text) return;
  const bar = _ensureBar();
  if (!bar) return;

  _clearTimers();
  _renderLine(bar, speaker, text);
  bar.classList.add('visible');

  if (durationMs > 0) {
    _dismissTimer = setTimeout(() => {
      hideNpcSubtitle();
    }, durationMs);
  }
}

/**
 * Look up an NPC voice audio URL in NPC_DIALOGUE_TRANSCRIPTS and display its
 * narration (with timed cues for longer speeches). Returns true if a matching
 * transcript was found and displayed.
 */
export function showNpcSubtitleForAudio(url, durationSec = null) {
  if (!url || typeof url !== 'string') return false;
  const cleanUrl = url.split('?')[0].replace(/\\/g, '/').toLowerCase();

  let entry = null;
  for (const [key, val] of Object.entries(NPC_DIALOGUE_TRANSCRIPTS)) {
    if (cleanUrl.endsWith(key.toLowerCase())) {
      entry = val;
      break;
    }
  }
  if (!entry) return false;

  const bar = _ensureBar();
  if (!bar) return false;

  _clearTimers();

  const totalMs = (typeof durationSec === 'number' && durationSec > 0)
    ? Math.round(durationSec * 1000) + 400
    : (entry.fallbackDurationMs ?? 6000);

  if (Array.isArray(entry.cues) && entry.cues.length > 0) {
    _renderLine(bar, entry.speaker, entry.cues[0].text);
    bar.classList.add('visible');

    for (let i = 1; i < entry.cues.length; i++) {
      const cue = entry.cues[i];
      const timerId = setTimeout(() => {
        _renderLine(bar, entry.speaker, cue.text);
      }, Math.max(0, Math.round(cue.at * 1000)));
      _cueTimers.push(timerId);
    }
  } else if (entry.text) {
    _renderLine(bar, entry.speaker, entry.text);
    bar.classList.add('visible');
  } else {
    return false;
  }

  _dismissTimer = setTimeout(() => {
    hideNpcSubtitle();
  }, totalMs);

  return true;
}

/**
 * Immediately fade out the NPC narration bar and cancel any pending cues.
 */
export function hideNpcSubtitle() {
  _clearTimers();
  if (typeof document === 'undefined') return;
  const bar = document.getElementById('npc-subtitle-bar');
  if (bar) bar.classList.remove('visible');
}
