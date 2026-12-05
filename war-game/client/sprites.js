// Code-drawn pixel sprites. Each sprite is rows of characters; each character is one pixel:
//   . empty   o outline   b team colour   a team highlight   s steel   w wood
// Sprites are pre-rendered once per team into small canvases, then drawn with smoothing off.

export const SPRITES = {
  spear: { scale: 3, rows: [
    '.....s..',
    '..ooos..',
    '..obos..',
    '.obbbs..',
    '.obaas..',
    '..obbo..',
    '..o..o..',
    '..o..o..',
  ] },
  axe: { scale: 3, rows: [
    'ss.ooo..',
    'sswobbo.',
    '..wbbbo.',
    '..waaabo',
    '..wbbbo.',
    '...obo..',
    '..o..o..',
    '..o..o..',
  ] },
  gun: { scale: 3, rows: [
    '..ooo...',
    '..obo...',
    '.obbbsss',
    '.obaao..',
    '.obbbo..',
    '..obo...',
    '..o.o...',
    '..o.o...',
  ] },
  rider: { scale: 3, rows: [
    '....ooo...',
    '....obo..s',
    '...obaaos.',
    '.wwwwbwww.',
    'wwwwwwwwww',
    '.ww....ww.',
    '.w......w.',
    '.o......o.',
  ] },
  golem: { scale: 4, rows: [
    '....oooo....',
    '...osssso...',
    '...osaaso...',
    '.oossssssoo.',
    'osssbbbbssso',
    'osssbaabssso',
    'oss.bbbb.sso',
    'oo..ssss..oo',
    '....s..s....',
    '...ss..ss...',
    '...ss..ss...',
    '..ooo..ooo..',
  ] },
  catapult: { scale: 3, rows: [
    '..........ss',
    '.........sas',
    '........ww..',
    '......ww....',
    '....ww......',
    '.wwwbbbbww..',
    '.wbaaaaabw..',
    '.wwwwwwwww..',
    '.oo.....oo..',
  ] },
};

export const TEAM_COLORS = [
  { b: '#3d6fd6', a: '#a9c8ff', ui: '#5b8cff' },
  { b: '#c9443a', a: '#ffb39c', ui: '#ff6b5b' },
];

const FIXED = { o: '#14151a', s: '#a3a9b3', w: '#8a5a2b' };

const cache = new Map();

/** A canvas with the sprite drawn at 1 pixel per character, for one team. */
export function spriteCanvas(shape, team) {
  const key = `${shape}:${team}`;
  if (cache.has(key)) return cache.get(key);
  const sp = SPRITES[shape];
  const h = sp.rows.length, w = Math.max(...sp.rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const pal = { ...FIXED, b: TEAM_COLORS[team].b, a: TEAM_COLORS[team].a };
  sp.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (!col) continue;
      // Team 1 faces down the field: mirror horizontally so the pair reads as opposing sides.
      g.fillStyle = col;
      g.fillRect(team === 1 ? w - 1 - x : x, y, 1, 1);
    }
  });
  const out = { canvas: c, w, h, scale: sp.scale };
  cache.set(key, out);
  return out;
}
