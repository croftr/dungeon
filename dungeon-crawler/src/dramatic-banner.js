// Centre-screen dramatic title/subtitle overlay used for one-shot unlock moments
// (e.g. "Stances Unlocked" after meeting the stance NPC). Styled to match the
// level-up overlay's gold-on-black theme.

import { asset } from './assets.js';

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
