// Minimal HUD: skill bar (1234 + QWER for now) and a hint line.
export function buildHud(keys) {
  const bar = document.createElement('div'); bar.id = 'skills';
  for (const k of keys) {
    const s = document.createElement('div'); s.className = 'slot'; s.dataset.key = k;
    s.innerHTML = `<span>${k.toUpperCase()}</span>`;
    bar.appendChild(s);
  }
  document.body.appendChild(bar);
  const hint = document.createElement('div'); hint.id = 'hint';
  hint.textContent = 'Right-click to move · wheel to zoom · 1-4 and Q W E R skills';
  document.body.appendChild(hint);
}

export function flashSkill(k) {
  const s = document.querySelector(`.slot[data-key="${k}"]`);
  if (!s) return;
  s.classList.remove('cast'); void s.offsetWidth; s.classList.add('cast');
}
