// FNV-1a 32-bit over a canonical string. Used to check that two machines ran the same battle.

export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function hashState(state) {
  const parts = [
    state.round, state.phase, state.nextId, state.rng.s, state.bastion.join(','), String(state.winner),
  ];
  for (const p of state.players) {
    parts.push(`P${p.index}:${p.supply}:${p.hand.join('|')}:${p.drawPile.join('|')}:${p.discard.join('|')}`);
  }
  for (const u of state.units) {
    parts.push(`U${u.id}:${u.owner}:${u.card}:${u.x}:${u.y}:${u.hp}:${u.maxHp}:${u.atk}:${u.armor}:${u.alive ? 1 : 0}`);
  }
  for (const t of state.traps) parts.push(`T${t.id}:${t.owner}:${t.x}:${t.y}:${t.triggered ? 1 : 0}`);
  return fnv1a(parts.join(';'));
}
