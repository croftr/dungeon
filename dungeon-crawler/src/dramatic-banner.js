// Centre-screen dramatic title/subtitle overlay used for one-shot unlock moments
// (e.g. "Stances Unlocked" after meeting the stance NPC). Styled to match the
// level-up overlay's gold-on-black theme.

import { asset } from './assets.js';
import { getWeaponSkillTheme } from './weapon-skill-meta.js';

export function showDramaticUnlock(title, subtitle = '') {
  try {
    const audio = new Audio(asset('/sounds/quest-accepted.mp3'));
    audio.volume = 0.9;
    audio.play().catch(() => {});
  } catch (e) { /* ignore */ }

  let overlay = document.getElementById('dramatic-unlock-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'dramatic-unlock-overlay';
    document.body.appendChild(overlay);
  }

  const banner = document.createElement('div');
  banner.className = 'dramatic-unlock-banner';

  const titleEl = document.createElement('div');
  titleEl.className = 'du-title';
  titleEl.textContent = title;
  banner.appendChild(titleEl);

  if (subtitle) {
    const subEl = document.createElement('div');
    subEl.className = 'du-subtitle';
    subEl.textContent = subtitle;
    banner.appendChild(subEl);
  }

  overlay.appendChild(banner);

  requestAnimationFrame(() => banner.classList.add('du-show'));

  setTimeout(() => {
    banner.classList.remove('du-show');
    setTimeout(() => banner.remove(), 800);
  }, 4200);
}

/**
 * Crimson-and-iron Souls-style boss title card shown during boss gate reveals
 * and boss encounters. Uses the same overlay container as showDramaticUnlock.
 */
export function showBossBanner({
  eyebrow = 'FLOOR GUARDIAN',
  title = 'BOSS',
  subtitle = '',
  soundUrl = '/sounds/boss/boss-banner-sting.mp3',
  durationMs = 4600,
} = {}) {
  if (soundUrl) {
    try {
      const audio = new Audio(asset(soundUrl));
      audio.volume = 0.88;
      audio.play().catch(() => {});
    } catch (e) { /* ignore */ }
  }

  let overlay = document.getElementById('dramatic-unlock-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'dramatic-unlock-overlay';
    document.body.appendChild(overlay);
  }

  const banner = document.createElement('div');
  banner.className = 'dramatic-boss-banner';

  if (eyebrow) {
    const eyeEl = document.createElement('div');
    eyeEl.className = 'db-eyebrow';
    eyeEl.textContent = eyebrow;
    banner.appendChild(eyeEl);
  }

  const ruleTop = document.createElement('div');
  ruleTop.className = 'db-rule';
  banner.appendChild(ruleTop);

  const titleEl = document.createElement('div');
  titleEl.className = 'db-title';
  titleEl.textContent = title;
  banner.appendChild(titleEl);

  const ruleBot = document.createElement('div');
  ruleBot.className = 'db-rule';
  banner.appendChild(ruleBot);

  if (subtitle) {
    const subEl = document.createElement('div');
    subEl.className = 'db-subtitle';
    subEl.textContent = subtitle;
    banner.appendChild(subEl);
  }

  overlay.appendChild(banner);

  requestAnimationFrame(() => banner.classList.add('db-show'));

  setTimeout(() => {
    banner.classList.remove('db-show');
    setTimeout(() => banner.remove(), 950);
  }, durationMs);
}

/**
 * Brief, punchy floating callout + subtle themed viewport edge pulse when a
 * party member triggers a weapon skill. Non-blocking (`pointer-events: none`)
 * so real-time combat clicks are never interrupted.
 */
export function showWeaponSkillCallout(memberName, itemDef) {
  const ws = itemDef?.weaponSkill;
  if (!ws || typeof document === 'undefined' || !document.body) return;
  const theme = getWeaponSkillTheme(itemDef);
  const color = theme?.color ?? '#ffd24a';
  const rgb = theme?.rgb ?? '255, 210, 74';

  // 1. Subtle radial edge flash around the viewport perimeter
  let flash = document.getElementById('wskill-impact-flash');
  if (!flash) {
    flash = document.createElement('div');
    flash.id = 'wskill-impact-flash';
    document.body.appendChild(flash);
  }
  flash.style.setProperty('--ws-rgb', rgb);
  flash.classList.remove('is-flashing');
  void flash.offsetWidth;
  flash.classList.add('is-flashing');
  clearTimeout(flash._hideTimer);
  flash._hideTimer = setTimeout(() => flash.classList.remove('is-flashing'), 420);

  // 2. Floating skill callout pill (cap stack at 2 to keep combat view clean)
  let stack = document.getElementById('wskill-callout-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'wskill-callout-stack';
    document.body.appendChild(stack);
  }
  while (stack.children.length >= 2) {
    stack.firstElementChild.remove();
  }

  const pill = document.createElement('div');
  pill.className = 'wskill-callout';
  pill.style.setProperty('--ws-color', color);
  pill.style.setProperty('--ws-rgb', rgb);

  if (theme?.svg) {
    const iconEl = document.createElement('span');
    iconEl.className = 'wskill-callout-icon';
    iconEl.innerHTML = theme.svg;
    pill.appendChild(iconEl);
  }

  const textWrap = document.createElement('span');
  textWrap.className = 'wskill-callout-text';

  const nameEl = document.createElement('span');
  nameEl.className = 'wskill-callout-name';
  nameEl.textContent = ws.name;
  textWrap.appendChild(nameEl);

  if (memberName) {
    const actorEl = document.createElement('span');
    actorEl.className = 'wskill-callout-actor';
    actorEl.textContent = memberName;
    textWrap.appendChild(actorEl);
  }

  pill.appendChild(textWrap);
  stack.appendChild(pill);

  setTimeout(() => pill.remove(), 1320);
}
