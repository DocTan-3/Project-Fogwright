/* Battle rules. No DOM in here, so it can be tested on its own. */
const SIM = (() => {
  const T = { ally: 1.4, wolfHp: 48, wolfDmg: 6.5, bruteHp: 280 };
  /* Every battle in order of the story. The act structure lives in act.js.
     wolves = pack size, grow = packs per extra foe, lurk/howl = every nth pack (0 = never), brute = seconds between elites.
     roster: which foe kinds fill each role (pack fighters cycle through the list). Texts are what the banner says. */
  const WOLVES = { pack: ['wolf'], lurk: 'lurker', howl: 'howler', brute: 'brute' };
  const WOLF_TEXT = { packText: 'A wolf pack comes out of the Fog.', bruteText: 'An elite brute steps out of the Fog.', roarText: 'howls. Its pack speeds up.' };
  const BOSSES = [
    { id: 'drill', name: 'The Straw Captain', place: 'The waystone camp', tests: 'Cards, picks and the camera', art: 'strawman', hp: 1400, bite: 0, wolves: 2, every: 12, grow: 99, lurk: 0, howl: 0, brute: 0, roar: false,
      roster: { pack: ['dummy', 'sparring'] }, packText: 'Adam sends out more sparring partners.', training: true },
    { id: 'road', start: ['f_palisade'], cards: ['f_tower', 'f_palisade'], cardEvery: 34, name: 'Sallow Jack', place: 'The Concord road', tests: 'Learning your picks', art: 'bandit_chief', hp: 3000, bite: 8, wolves: 2, every: 14, grow: 8, lurk: 0, howl: 0, brute: 0, roar: true,
      roster: { pack: ['bandit', 'bandit', 'raider_bow'] }, packText: 'Bandits climb out of the ditches.', roarText: 'bellows. His men press harder.' },
    { id: 'ford', start: ['f_shieldwall', 'f_shieldwall'], cards: ['f_tower', 'f_shieldwall'], cardEvery: 30, foeK: 1.3, name: 'Captain Osric Vane', place: 'Tollford', tests: 'Reaching enemy supports', art: 'vane', hp: 5200, bite: 9, wolves: 2, every: 11, grow: 2, lurk: 0, howl: 2, brute: 0, roar: false,
      roster: { pack: ['deserter'], howl: 'raider_bow' }, packText: 'Deserters lock shields and cross the ford.' },
    { id: 'keep', start: ['f_tower', 'f_tower', 'f_palisade'], cards: ['f_tower', 'f_palisade'], cardEvery: 28, foeK: 1.6, name: 'Gorran Redhook', place: 'Redhook Keep', tests: 'Protecting yourself', art: 'redhook', hp: 10100, bite: 9, wolves: 3, every: 11, grow: 2, lurk: 1, howl: 0, brute: 50, roar: false,
      roster: { pack: ['bandit', 'raider_bow'], lurk: 'bandit', brute: 'brute_h' }, packText: 'Raiders drop from the keep walls.', bruteText: 'An enforcer shoulders out of the gate.' },
    { id: 'barrows', start: ['f_totem', 'f_palisade'], cards: ['f_totem', 'f_tower', 'f_palisade'], cardEvery: 24, foeK: 1.95, name: 'Father Callow', place: 'The Kingsbarrows', tests: 'Everything together', art: 'witch_priest', hp: 13200, bite: 11, wolves: 3, every: 10, grow: 2, lurk: 0, howl: 2, brute: 45, roar: true,
      roster: { pack: ['bandit', 'bandit', 'raider_bow'], howl: 'cultist', brute: 'brute_h' }, packText: 'The Open Hand come out from the tombs.', bruteText: 'An enforcer of the Open Hand joins the fight.', roarText: 'chants. The air thickens and his followers speed up.' },
    { id: 'fords', start: ['f_palisade'], cards: ['f_tower', 'f_palisade'], cardEvery: 30, foeK: 1.6, name: 'Ser Edric Vantal', place: 'The fords of the Rede', tests: 'Breaking a line', art: 'b_lordknight', hp: 9000, bite: 11, wolves: 2, every: 11, grow: 4, lurk: 0, howl: 0, brute: 40, roar: true,
      roster: { pack: ['f_levy', 'f_pike', 'f_levy'], brute: 'f_knight' }, packText: 'The lords send another line of levies across the ford.', bruteText: 'A knight rides down to the water.', roarText: 'raises his lance. His levies press forward.' },
    { id: 'leap', start: ['f_palisade'], cards: ['f_palisade'], cardEvery: 30, foeK: 1.8, name: 'Cathal of Dun Brannoch', place: "Brannoch's Leap", tests: 'Fighting your own people', art: 'b_warchief', hp: 10000, bite: 12, wolves: 3, every: 11, grow: 4, lurk: 2, howl: 0, brute: 45, roar: true,
      roster: { pack: ['f_warrior', 'f_hound', 'f_warrior'], lurk: 'f_hound', brute: 'f_warrior' }, packText: 'Ruadhan warriors come down the hill, hounds at their heels.', bruteText: 'A champion of the clans steps forward.', roarText: 'roars. His hounds run faster.' },
    { id: 'copper', start: ['f_tower', 'f_tower'], cards: ['f_tower'], cardEvery: 26, foeK: 2.0, name: 'Varga Coalbrand', place: 'Copperhythe', tests: 'Guns behind walls', art: 'b_gunmaster', hp: 11000, bite: 12, wolves: 2, every: 10, grow: 4, lurk: 0, howl: 2, brute: 0, roar: false,
      roster: { pack: ['f_warrior', 'f_gunner'], howl: 'f_gunner' }, packText: 'Hired blades come out of the mine.', },
    { id: 'trench', start: ['f_shieldwall', 'f_palisade', 'f_tower'], cards: ['f_shieldwall', 'f_tower'], cardEvery: 24, foeK: 2.3, name: 'Lord-Marshal Severin Hale', place: 'The Trenchworks', tests: 'Everything together', art: 'b_marshal', hp: 13000, bite: 13, wolves: 3, every: 10, grow: 2, lurk: 0, howl: 3, brute: 40, roar: true,
      roster: { pack: ['f_pike', 'f_levy', 'f_gunner'], howl: 'f_gunner', brute: 'f_knight' }, packText: 'Another company climbs out of the trenches.', bruteText: 'Knights form up behind the shields.', roarText: 'lifts his banner. The whole line advances.' },
    { id: 'alpha', start: ['f_fogbank'], cards: ['f_fogbank'], cardEvery: 34, foeK: 3.3, name: 'Pack Alpha', place: 'Trenchworks', tests: 'Learning the Fog', art: 'alpha', hp: 10100, bite: 8, wolves: 3, every: 14, grow: 2, lurk: 0, howl: 0, brute: 0, roar: true },
    { id: 'elder', start: ['f_fogbank'], cards: ['f_fogbank'], cardEvery: 30, foeK: 3.6, name: 'Elder Howler', place: 'Gunhill', tests: 'Reaching enemy supports', art: 'elder', hp: 14200, bite: 9, wolves: 3, every: 10, grow: 2, lurk: 0, howl: 2, brute: 0, roar: true },
    { id: 'matriarch', start: ['f_fogbank', 'f_fogbank'], cards: ['f_fogbank'], cardEvery: 28, foeK: 3.9, name: 'Lurker Matriarch', place: 'Sunken Field', tests: 'Protecting yourself', art: 'matriarch', hp: 15500, bite: 9, wolves: 3, every: 10, grow: 2, lurk: 1, howl: 0, brute: 0, roar: false },
    { id: 'boss', start: ['f_fogbank', 'f_fogbank'], cards: ['f_fogbank'], cardEvery: 24, foeK: 4.3, name: 'Many-Eyed Wolf', place: 'Fort Cinder', tests: 'Everything together', art: 'boss', hp: 18900, bite: 12, wolves: 4, every: 11, grow: 2, lurk: 3, howl: 3, brute: 40, roar: true },
  ].map(B => Object.assign({}, WOLF_TEXT, B, { roster: Object.assign({}, WOLVES, B.roster && { lurk: null, howl: null, brute: null }, B.roster) }));
  /* Each place is fought in stages: lieutenants, then the boss. Lieutenants are smaller copies of their boss's battle. */
  const LT = { road: ["Jack's lookout", 'lt_road'], ford: ["Vane's sergeant", 'lt_ford'], keep: ["Redhook's hookman", 'lt_keep'], barrows: ['An Open Hand acolyte', 'lt_barrows'],
    fords: ['A knight-sergeant', 'lt_fords'], leap: ['A clan champion', 'lt_leap'], copper: ['A Ferrin foreman', 'lt_copper'], trench: ['A trench captain', 'lt_trench'],
    alpha: ['A grey wolf', 'lt_fog'], elder: ['A howling grey wolf', 'lt_fog'], matriarch: ['A creeping grey wolf', 'lt_fog'], boss: ['A many-eyed whelp', 'lt_fog'] };
  /* lieutenant stages per place: more of them as the run goes on */
  const STAGES = { road: 1, ford: 2, keep: 2, barrows: 3, fords: 2, leap: 2, copper: 3, trench: 3, alpha: 2, elder: 3, matriarch: 3, boss: 4 };
  for (const B of BOSSES.slice()) {
    const lt = LT[B.id], n = STAGES[B.id] || 0; if (!lt) continue;
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0 : i / (n - 1), late = i >= n - 1 && n > 1;
      BOSSES.push(Object.assign({}, B, {
        id: `${B.id}_${i + 1}`, name: lt[0], art: lt[1], hp: Math.round(B.hp * (0.3 + 0.25 * f) / 100) * 100, bite: Math.round(B.bite * 0.6), lieutenant: true,
        wolves: Math.max(1, B.wolves - (late ? 0 : 1)), every: B.every + 2, lurk: late ? B.lurk : 0, brute: late && B.brute ? B.brute + 15 : 0, roar: false,
        start: (B.start || []).slice(0, i + 1), cards: i ? (B.cards || []).slice(0, 1) : [], cardEvery: (B.cardEvery || 30) + 10 }));
    }
  }
  const BOSS_INDEX = Object.fromEntries(BOSSES.map((B, i) => [B.id, i]));
  const W = 960, DEPTH = 170, MID = 85, SUMMONER_X = 34, SPAWN_X = 72, BOSS_X = 905, STEP = 0.05, PICK_EVERY = 15, SIM_LO = 42, SIM_HI = 132, DANGER = 230;

  /* Keywords: every unit's behaviour comes from its keywords, and the cards show them.
     A second copy of a unit card (rank 2) adds that card's bonus keyword. */
  const KEYWORDS = {
    ranged:    { name: 'Ranged', text: 'Attacks from a distance and stays behind the front line.' },
    swift:     { name: 'Swift', text: 'Moves 35% faster.' },
    slow:      { name: 'Slow', text: 'Moves 25% slower.' },
    flanker:   { name: 'Flanker', text: 'Goes round the edge of the field to reach its target.' },
    breaker:   { name: 'Breaker', text: 'Seeks elites and the boss, and deals +50% damage to them.' },
    hunter:    { name: 'Hunter', text: 'Seeks enemy supports: shooters and chanters.' },
    guard:     { name: 'Guard', text: 'Always turns back to protect the Summoner when enemies come close.' },
    healer:    { name: 'Healer', text: 'Heals the most hurt ally nearby instead of fighting.' },
    mend:      { name: 'Mend', text: 'Allies close by slowly heal.' },
    inspire:   { name: 'Inspire', text: 'Follows your largest group. Allies close by deal +30% damage.' },
    taunt:     { name: 'Taunt', text: 'Enemies close by attack this first.' },
    structure: { name: 'Structure', text: 'Holds its slot on the field and never moves.' },
    fades:     { name: 'Fades', text: 'Loses health over time.' },
    hero:      { name: 'Hero', text: 'Stands again some seconds after falling.' },
    special:   { name: 'Special', text: 'Uses a special move on its own when the moment is right, at most once every 20 seconds per regiment.' },
    beast:     { name: 'Beast', text: 'An animal. A Pack Leader nearby makes it fight harder.' },
    packleader:{ name: 'Pack Leader', text: 'Follows your beasts. Beasts close by deal +30% damage.' },
    reinforce: { name: 'Reinforce', text: 'Extra waves of the same soldiers follow (the number says how many).' },
    /* enemy keywords */
    shooter:   { name: 'Shooter', text: 'An enemy that attacks from a distance.', foe: true },
    chanter:   { name: 'Chanter', text: 'Hangs back. Enemies close to it move and attack faster.', foe: true },
    assassin:  { name: 'Assassin', text: 'Creeps round the edge and goes for the Summoner. Hard to spot.', foe: true },
    elite:     { name: 'Elite', text: 'A big, tough enemy that hits hard.', foe: true },
    training:  { name: 'Training', text: 'Practice only. Barely hurts.', foe: true },
  };
  /* Cultures: a tag in a card's corner. Each has a small passive, and a stronger one with 3+ cards of it in the deck. */
  const CULTURES = {
    wayfolk: { name: 'Wayfolk', text: 'People of the road. No bonus.' },
    ferrin:  { name: 'Ferrin', text: 'Armor: take 10% less damage. With 3 or more Ferrin cards: 20%.', armor: [0.1, 0.2] },
    ilvari:  { name: 'Ilvari', text: 'Their healing is 15% stronger. With 3 or more Ilvari cards: 30%.', heal: [0.15, 0.3] },
    ruadhan: { name: 'Ruadhan', text: 'Swift hill folk: move 10% faster. With 3 or more Ruadhan cards: 20%.', pace: [0.1, 0.2] },
    aurelan: { name: 'Aurelan', text: 'Well armoured and well fed: +10% health. With 3 or more Aurelan cards: +20%.', health: [0.1, 0.2] },
    spirit:  { name: 'Spirit', text: 'Called by outlaw magic, not by Merrith. No bonus.' },
    merrith: { name: 'Merrith', text: "The Summoner's own gifts from Merrith. No bonus." },
  };
  /* how many cards of a culture the deck holds, and which tier of its bonus applies (0 = passive, 1 = 3+ cards) */
  const cultureCount = (cfg, c) => cfg.deck.filter(id => CARDS[id] && CARDS[id].culture === c).length;
  const cultureTier = (cfg, c) => cultureCount(cfg, c) >= 3 ? 1 : 0;
  /* foe stats for wolf-sized enemies are scaled by T in addUnit */
  const UNITS = {
    militia: { name: 'Spear', hp: 40, dmg: 6, cd: 1.0, range: 12, speed: 30 , kw: [] },
    archer:  { name: 'Bow', hp: 24, dmg: 6, cd: 1.4, range: 120, speed: 28 , kw: ['ranged'] },
    heavy:   { name: 'Maul', hp: 110, dmg: 17, cd: 1.7, range: 15, speed: 24 , kw: ['breaker'] },
    knives:  { name: 'Knife', hp: 38, dmg: 13, cd: 0.8, range: 11, speed: 39 , kw: ['hunter', 'flanker', 'swift'] },
    banner:  { culture: 'merrith', name: 'Bannerman', hp: 110, dmg: 5, cd: 1.3, range: 14, speed: 30 , kw: ['inspire'] },
    adam:    { name: 'Adam', hp: 320, dmg: 18, cd: 1.2, range: 20, speed: 27, big: 8 , kw: ['hero', 'guard'] },
    wolf:    { name: 'Wolf', hp: 1, dmg: 1, cd: 1.0, range: 12, speed: 36 , kw: [] },
    lurker:  { name: 'Lurker', hp: 1.1, dmg: 1.2, cd: 0.9, range: 12, speed: 33 , kw: ['assassin', 'swift'] },
    howler:  { name: 'Howler', hp: 1.5, dmg: 0.6, cd: 1.6, range: 12, speed: 30 , kw: ['chanter'] },
    brute:   { name: 'Elite brute', hp: 1, dmg: 3.5, cd: 1.8, range: 20, speed: 21, big: 9 , kw: ['elite'] },
    /* people of the second age (foes) */
    bandit:     { name: 'Bandit', hp: 1, dmg: 1, cd: 1.0, range: 12, speed: 32 , kw: [] },
    deserter:   { name: 'Deserter', hp: 1.5, dmg: 1.1, cd: 1.1, range: 14, speed: 26 , kw: [] },
    raider_bow: { name: 'Raider bow', hp: 0.8, dmg: 0.8, cd: 1.6, range: 95, speed: 28 , kw: ['shooter'] },
    cultist:    { name: 'Cultist', hp: 1.3, dmg: 0.5, cd: 1.6, range: 12, speed: 28 , kw: ['chanter'] },
    brute_h:    { name: 'Enforcer', hp: 1, dmg: 3.2, cd: 1.8, range: 20, speed: 21, big: 9 , kw: ['elite'] },
    dummy:      { name: 'Straw dummy', hp: 1.2, dmg: 0, cd: 9, range: 0, speed: 0, role: 'dummy' , kw: ['training'] },
    sparring:   { name: 'Sparring soldier', hp: 0.8, dmg: 0.35, cd: 1.2, range: 12, speed: 30 , kw: ['training'] },
    /* enemy structures, built by bosses */
    f_palisade:   { name: 'Palisade', hp: 4.5, dmg: 0, cd: 9, range: 0, speed: 0, at: 1, kw: ['structure'] },
    f_shieldwall: { name: 'Shield wall', hp: 6, dmg: 0.6, cd: 1.4, range: 16, speed: 0, at: 1, kw: ['structure'] },
    f_tower:      { name: 'Watchtower', hp: 3, dmg: 0.9, cd: 1.5, range: 115, speed: 0, at: 1, kw: ['structure', 'shooter'] },
    f_totem:      { name: 'Cult totem', hp: 2.5, dmg: 0, cd: 9, range: 0, speed: 0, at: 1, kw: ['structure', 'chanter'] },
    f_fogbank:    { name: 'Fog bank', hp: 4, dmg: 0.5, cd: 1.6, range: 22, speed: 0, at: 1, kw: ['structure', 'chanter'] },
    /* Act 2 foes (mirrored ally sprites) */
    f_levy:     { name: 'Levy', hp: 1, dmg: 1, cd: 1.0, range: 13, speed: 28, kw: [] },
    f_pike:     { name: 'Pikeman', hp: 1.2, dmg: 0.9, cd: 1.2, range: 20, speed: 26, kw: [] },
    f_knight:   { name: 'Knight', hp: 1, dmg: 2.8, cd: 1.5, range: 16, speed: 22, big: 6, kw: ['elite'] },
    f_warrior:  { name: 'Ruadhan warrior', hp: 1.2, dmg: 1.2, cd: 1.0, range: 13, speed: 30, kw: [] },
    f_hound:    { name: 'War hound', hp: 0.7, dmg: 0.9, cd: 0.8, range: 11, speed: 40, kw: ['swift'] },
    f_gunner:   { name: 'Ferrin mercenary', hp: 0.9, dmg: 1.4, cd: 2.4, range: 120, speed: 22, kw: ['shooter'] },
    rival:      { name: 'Rival claimed', hp: 0.8, dmg: 2.2, cd: 1.2, range: 16, speed: 30, big: 6 , kw: ['elite'] },
    /* allies from the themed packs */
    skirmisher: { name: 'Skirmisher', hp: 30, dmg: 7, cd: 1.0, range: 55, speed: 30 , kw: ['ranged', 'swift'] },
    gunner:     { name: 'Gunner', hp: 30, dmg: 22, cd: 3.0, range: 140, speed: 29 , kw: ['ranged', 'slow', 'breaker'] },
    witch:      { name: 'Hedge-witch', hp: 28, dmg: 3, cd: 1.5, range: 70, speed: 26, heals: 12 , kw: ['healer'] },
    spirit:     { name: 'Wild spirit', hp: 150, dmg: 20, cd: 1.1, range: 14, speed: 34, fades: 3.2 , kw: ['fades'] },
    wagon:      { name: 'Supply wagon', hp: 160, dmg: 0, cd: 9, range: 0, speed: 0, at: 58, aura: 2.5 , kw: ['structure', 'mend'] },
    barricade:  { name: 'Barricade', hp: 420, dmg: 0, cd: 9, range: 0, speed: 0, at: 250, big: 6 , kw: ['structure', 'taunt'] },
    caravan:    { name: 'Caravan guard', hp: 85, dmg: 6, cd: 1.2, range: 18, speed: 26, kw: ['guard', 'taunt'] },
    /* Act 2: Ruadhan and Aurelan allies */
    hound:      { name: 'War hound', hp: 26, dmg: 7, cd: 0.8, range: 11, speed: 30, kw: ['beast', 'swift', 'flanker'] },
    rider:      { name: 'Ruadhan rider', hp: 70, dmg: 14, cd: 1.3, range: 14, speed: 30, big: 4, kw: ['beast', 'swift', 'breaker'] },
    tamer:      { name: 'Beast-tamer', hp: 40, dmg: 6, cd: 1.1, range: 12, speed: 28, kw: ['packleader'] },
    knight:     { name: 'Aurelan knight', hp: 120, dmg: 14, cd: 1.4, range: 15, speed: 22, kw: ['guard'] },
    pike:       { name: 'Aurelan pike', hp: 45, dmg: 8, cd: 1.2, range: 22, speed: 26, kw: ['taunt'] },
    banner_a:   { name: 'Field banner', hp: 140, dmg: 0, cd: 9, range: 0, speed: 0, at: 64, aura: 2.5, kw: ['structure', 'mend'] },
    turret:     { name: 'Clockwork turret', hp: 120, dmg: 8, cd: 0.7, range: 120, speed: 0, at: 70 , kw: ['structure', 'ranged'] },
  };
  const FOES = ['wolf', 'lurker', 'howler', 'brute', 'bandit', 'deserter', 'raider_bow', 'cultist', 'brute_h', 'dummy', 'sparring', 'rival', 'f_palisade', 'f_shieldwall', 'f_tower', 'f_totem', 'f_fogbank', 'f_levy', 'f_pike', 'f_knight', 'f_warrior', 'f_hound', 'f_gunner'];
  const roleOf = kind => { const k = UNITS[kind].kw; return UNITS[kind].role || (k.includes('assassin') ? 'lurk' : k.includes('chanter') ? 'howl' : k.includes('shooter') ? 'shoot' : k.includes('elite') ? 'brute' : 'pack'); };

  const CARDS = {
    militia: { culture: 'wayfolk', bonus: 'guard', name: 'Volunteer Spears', short: 'Spears', type: 'Unit', unit: 'militia', count: 4, text: 'Line fighters who march straight ahead.', move: 'Brace: stops a big enemy.' },
    archers: { culture: 'wayfolk', bonus: 'hunter', name: 'Volunteer Bows', short: 'Bows', type: 'Unit', unit: 'archer', count: 3, text: 'Archers who shoot the weakest enemy in range.', move: 'Volley: hits a bunched group.' },
    heavies: { culture: 'wayfolk', bonus: 'swift', name: 'Volunteer Mauls', short: 'Mauls', type: 'Unit', unit: 'heavy', count: 2, text: 'Breakers who head for elites and bosses.', move: 'Great Swing: hits all around when surrounded.' },
    knives:  { culture: 'wayfolk', bonus: 'breaker', name: 'Volunteer Knives', short: 'Knives', type: 'Unit', unit: 'knives', count: 2, text: 'Assassins who slip around the edge to kill enemy supports.' },
    banner:  { bonus: 'guard', name: 'Fallen Bannerman', short: 'Bannerman', type: 'Spirit', unit: 'banner', count: 1, text: 'A spirit who follows your largest group. Nearby allies deal +30% damage.' },
    mercy:   { culture: 'merrith', name: "Merrith's Mercy", short: 'Mercy', type: 'Spell', text: 'Waits, then fully heals a regiment that drops below half health.' },
    rally:   { culture: 'merrith', name: 'Rallying Cry', short: 'Rally', type: 'Spell', text: 'Waits until enemies reach midfield, then your army attacks faster for 8s.' },
    /* themed packs (story.js says which choices open them) */
    ruadhan_hounds: { culture: 'ruadhan', bonus: 'hunter', name: 'War Hounds', short: 'Hounds', type: 'Unit', unit: 'hound', count: 4, pack: 'ruadhan', text: 'Ruadhan war hounds. Fast, they run round the edges and tear at stragglers.' },
    ruadhan_riders: { culture: 'ruadhan', bonus: 'guard', name: 'Ruadhan Riders', short: 'Riders', type: 'Unit', unit: 'rider', count: 2, pack: 'ruadhan', text: 'Riders on shaggy hill ponies. They charge the biggest enemy.' },
    ruadhan_tamer:  { culture: 'ruadhan', bonus: 'swift', name: 'Beast-Tamer', short: 'Tamer', type: 'Unit', unit: 'tamer', count: 1, pack: 'ruadhan', text: 'She walks with your beasts, and they fight harder near her.' },
    ruadhan_call:   { culture: 'ruadhan', name: "Brannoch's Call", short: 'Call', type: 'Spell', pack: 'ruadhan', text: 'Your next unit card brings one more soldier.' },
    aurelan_knights:{ culture: 'aurelan', bonus: 'taunt', name: 'Aurelan Knights', short: 'Knights', type: 'Unit', unit: 'knight', count: 2, pack: 'aurelan', text: 'Armoured knights. Slow and hard to kill; they turn back to guard you.' },
    aurelan_pikes:  { culture: 'aurelan', bonus: 'guard', name: 'Aurelan Pikes', short: 'Pikes', type: 'Unit', unit: 'pike', count: 4, pack: 'aurelan', text: 'Levies with long pikes. They hold the line and draw enemies onto it.' },
    aurelan_banner: { culture: 'aurelan', name: 'Field Banner', short: 'Banner', type: 'Structure', unit: 'banner_a', count: 1, pack: 'aurelan', text: 'A banner behind your line. Allies near it slowly heal.' },
    aurelan_charter:{ culture: 'aurelan', name: "Steward's Charter", short: 'Charter', type: 'Spell', pack: 'aurelan', text: 'Your next structure is built half again as strong.' },
    wayfolk_skirmishers: { culture: 'wayfolk', bonus: 'flanker', name: 'Wayfolk Skirmishers', short: 'Skirmish', type: 'Unit', unit: 'skirmisher', count: 3, pack: 'wayfolk', text: 'Drovers with slings and javelins. Fast, they harass from a short distance.' },
    wayfolk_caravan: { culture: 'wayfolk', bonus: 'swift', name: 'Caravan Guard', short: 'Caravan', type: 'Unit', unit: 'caravan', count: 2, pack: 'wayfolk', text: 'Wayfolk drivers with long poles. They form a wall in front of you and draw enemies onto it.' },
    wayfolk_road_kin:{ culture: 'wayfolk', name: 'Kin of the Road', short: 'Road Kin', type: 'Spell', pack: 'wayfolk', text: 'The next regiment you call brings an extra wave of Wayfolk kin behind it.' },
    tech_gun_crew:   { culture: 'ferrin', bonus: 'guard', name: 'Gun Crew', short: 'Guns', type: 'Unit', unit: 'gunner', count: 2, pack: 'ferrin', text: 'Long iron barrels. Slow to load, very long range, heavy hits.' },
    tech_barricade:  { culture: 'ferrin', name: "Engineers' Barricade", short: 'Barricade', type: 'Structure', unit: 'barricade', count: 1, pack: 'ferrin', text: 'Timber and sandbags at midfield. Enemies must break it or go round.' },
    tech_turret:     { culture: 'ferrin', name: 'Clockwork Turret', short: 'Turret', type: 'Structure', unit: 'turret', count: 1, pack: 'ferrin', text: 'A brass gun near you. It fires at any enemy that comes close.' },
    magic_hedge_charm: { culture: 'ilvari', name: 'Hedge Charm', short: 'Charm', type: 'Spell', pack: 'ilvari', text: 'Waits until enemies bunch up, then thorns bind their feet for 3 seconds.' },
    magic_hedge_witch: { culture: 'ilvari', bonus: 'mend', name: 'The Hedge-Witch', short: 'Witch', type: 'Unit', unit: 'witch', count: 1, pack: 'ilvari', text: 'She stays at the back and heals the most hurt soldier near her.' },
    magic_wild_spirit: { culture: 'spirit', bonus: 'swift', name: 'Wild Spirit', short: 'Spirit', type: 'Spirit', unit: 'spirit', count: 1, pack: 'ilvari', text: 'Called by outlaw magic, not by Merrith. Hits hard, then fades.' },
  };
  const SKILLS = {
    bulwark: { name: 'Bulwark', text: '+35% health' },
    arm:     { name: 'Heavy Arm', text: '+35% damage' },
    return_: { name: 'Quick Return', text: 'Returns in 6s' },
    guard:   { name: 'Wide Guard', text: 'Draws enemies from farther away' },
    furnace: { name: 'Furnace Heart', text: 'Slowly repairs himself' },
  };
  /* the keywords a card shows: its unit's, plus keywords added by upgrades, Special and Reinforce */
  const MOVES = { militia: 1, archers: 1, heavies: 1 };
  function cardKeywords(id, cfg) {
    const c = CARDS[id], list = c.unit ? UNITS[c.unit].kw.slice() : [];
    for (const k of ((cfg.kws || {})[id] || [])) if (!list.includes(k)) list.push(k);
    if (MOVES[id]) list.push('special');
    if (reinforced(cfg.level, id)) list.push('reinforce');
    return list;
  }
  const STARTER = ['militia', 'militia', 'militia', 'archers', 'heavies'];
  const MOVE_WAIT = 20, WAVE_EVERY = 20;
  /* duplicates empower a card; every 6 plays also strengthens it */
  /* cards grow only through upgrades picked in a run: each strength rank is +12% health and damage */
  const useLevel = () => 0;
  const power = rank => 1 + 0.12 * (rank || 0);
  /* soldiers a card brings: its base count plus +1 soldier upgrades */
  const countOf = (cfg, id) => CARDS[id].count + ((cfg.plus || {})[id] || 0);

  function rand(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* setup: { boss, deck: [card ids], ranks (strength), plus (extra soldiers), kws (added keywords), level,
     skills: [hero skill ids], hp and maxHp (the Summoner's health carries over between battles), firstPick, keep (cards kept at the start) } */
  function create(seed, setup = {}) {
    const cfg = Object.assign({ boss: 0, deck: STARTER, ranks: {}, plus: {}, kws: {}, level: 1, skills: [], bonusHp: 0, keep: 3 }, setup);
    const B = BOSSES[cfg.boss], max = (cfg.maxHp || 100) + cfg.bonusHp, hp = Math.min(max, cfg.hp == null ? max : cfg.hp + cfg.bonusHp);
    const s = { v: 3, seed: seed | 0, cfg, phase: 'prep', t: 0, draw: [], hand: [], discard: [], offer: [], nextPick: PICK_EVERY - (cfg.firstPick || 0), played: {},
      summoner: { hp, max },
      boss: { hp: B.hp, max: B.hp, cd: 0, spawnT: 3, howlT: 22, bruteT: B.brute, packs: 0, howling: 0, atk: 0, stun: 0, cardT: B.cardEvery || 30, played: 0 },
      units: [], regiments: [], armed: [], rally: 0, heroT: 0, nextId: 1, events: [] };
    s.draw = shuffle(s, cfg.deck.map((id, uid) => ({ uid, id, tired: 0 })));
    s.hand = s.draw.splice(0, 5);
    return s;
  }
  /* reinforcements unlock at level 3 for Spears and Bows */
  const reinforced = (level, id) => level >= 3 && (id === 'militia' || id === 'archers');

  function addUnit(s, kind, x, y, extra) {
    const d = UNITS[kind], foe = FOES.includes(kind);
    /* foeK: each battle's enemy pressure, ramping through an act */
    const fk = foe ? Math.sqrt(BOSSES[s.cfg.boss].foeK || 1) : 1; /* half of foeK is tougher foes, half is more of them */
    const hp = (UNITS[kind].role === 'brute' ? T.bruteHp : foe ? d.hp * T.wolfHp : d.hp) * fk;
    let dmg = foe ? d.dmg * T.wolfDmg * fk : d.dmg * T.ally;
    const u = Object.assign({ id: s.nextId++, kind, team: foe ? 'foe' : 'ally', x, y: clamp(y, 2, DEPTH - 2), hp, max: hp, dmg,
      cd: rand(s) * 0.5, reach: d.range + rand(s) * 4, atk: 0, moving: false, edge: 0, off: rand(s) * 80, role: foe ? roleOf(kind) : kind, kw: UNITS[kind].kw.slice() }, extra);
    if (!foe && extra && extra.card) { const cu = CULTURES[CARDS[extra.card].culture]; if (cu) { const tier = cultureTier(s.cfg, CARDS[extra.card].culture); if (cu.pace) u.pace = cu.pace[tier]; if (cu.health) { u.hp *= 1 + cu.health[tier]; u.max *= 1 + cu.health[tier]; } if (cu.armor) u.armor = cu.armor[cultureTier(s.cfg, CARDS[extra.card].culture)]; if (cu.heal) u.healBonus = cu.heal[cultureTier(s.cfg, CARDS[extra.card].culture)]; } }
    if (!foe && extra && extra.card) for (const k of ((s.cfg.kws || {})[extra.card] || [])) if (!u.kw.includes(k)) u.kw.push(k);
    if (!foe) {
      let m = 1;
      if (extra && extra.card) m = power(s.cfg.ranks[extra.card]);
      u.hp *= m; u.max *= m; u.dmg *= m;
    }
    if (kind === 'adam') {
      const k = s.cfg.skills;
      if (k.includes('bulwark')) { u.hp *= 1.35; u.max *= 1.35; }
      if (k.includes('arm')) u.dmg *= 1.35;
    }
    if (u.kw.includes('flanker') || u.role === 'lurk') u.edge = rand(s) < 0.5 ? 6 : DEPTH - 6;
    s.units.push(u);
    return u;
  }
  const say = (s, text, fx) => s.events.push(Object.assign({ type: 'msg', text }, fx));
  const living = (s, rid) => s.units.filter(u => u.regiment === rid && u.hp > 0);

  function summon(s, r, n) {
    const band = r.band;
    const kind = CARDS[r.card.id].unit;
    if (UNITS[kind].at) { for (let i = 0; i < n; i++) addUnit(s, kind, UNITS[kind].at, kind === 'barricade' ? MID : r.band, { regiment: r.id, card: r.card.id }); return; }
    for (let i = 0; i < n; i++) addUnit(s, kind, SPAWN_X - 14 + (i % 2) * 11 + rand(s) * 6, band - 18 + (i * 36 / Math.max(1, n)) + rand(s) * 8, { regiment: r.id, card: r.card.id });
  }
  function play(s, card) {
    const c = CARDS[card.id];
    s.played[card.id] = (s.played[card.id] || 0) + 1;
    if (!c.unit) { s.armed.push(card.id); say(s, `${c.name} is ready and waiting.`); return; }
    const n = countOf(s.cfg, card.id) - card.tired;
    const r = { id: s.nextId++, card, name: c.name, size: n, band: 30 + rand(s) * (DEPTH - 60), moveT: 0,
      waves: reinforced(s.cfg.level, card.id) ? 2 : 0, waveT: WAVE_EVERY };
    const call = s.armed.indexOf('ruadhan_call'), charter = s.armed.indexOf('aurelan_charter');
    let extra = 0, sturdy = false;
    if (call >= 0 && !UNITS[c.unit].at) { s.armed.splice(call, 1); extra = 1; say(s, `Brannoch's Call: one more answers for ${c.name}.`); }
    if (charter >= 0 && UNITS[c.unit].at) { s.armed.splice(s.armed.indexOf('aurelan_charter'), 1); sturdy = true; }
    const kin = s.armed.indexOf('wayfolk_road_kin');
    if (kin >= 0 && !UNITS[c.unit].at) { s.armed.splice(kin, 1); r.waves++; r.waveT = Math.min(r.waveT, 8); say(s, `Kin of the Road: Wayfolk follow ${c.name}.`); }
    s.regiments.push(r);
    summon(s, r, n + extra);
    if (sturdy) for (const u of s.units) if (u.regiment === r.id) { u.hp *= 1.5; u.max *= 1.5; }
    say(s, `${c.name} answer your call.`, { fx: 'summon', x: SPAWN_X, y: r.band });
  }

  function start(s, chosen) {
    const need = Math.min(s.cfg.keep, s.hand.length);
    if (s.phase !== 'prep' || new Set(chosen).size !== need) return false;
    const picks = chosen.map(i => s.hand[i]);
    s.discard.push(...s.hand.filter((_, i) => !chosen.includes(i)));
    s.hand = []; s.phase = 'battle';
    addUnit(s, 'adam', SPAWN_X + 24, MID);
    /* the boss's structures are already standing when the battle begins */
    const B0 = BOSSES[s.cfg.boss];
    (B0.start || []).forEach((k, i) => addUnit(s, k, BOSS_X - 150 - (i % 2) * 70, 35 + ((i * 53) % (DEPTH - 70))));
    (s.cfg.extraFoes || []).forEach((k, i) => addUnit(s, k, BOSS_X - 70 - i * 14, MID - 20 + i * 40));
    if (s.cfg.extraText) say(s, s.cfg.extraText, { fx: 'elite', x: BOSS_X - 70, y: MID });
    picks.forEach(card => play(s, card));
    return true;
  }
  function offerCards(s) {
    if (s.draw.length < 3 && s.discard.length) s.draw.push(...shuffle(s, s.discard.splice(0)));
    s.offer = s.draw.splice(0, 3);
    if (s.offer.length) s.phase = 'pick';
  }
  function pick(s, i) {
    if (s.phase !== 'pick' || !s.offer[i]) return false;
    const card = s.offer[i];
    s.discard.push(...s.offer.filter((_, j) => j !== i));
    s.offer = []; s.phase = 'battle'; s.nextPick = s.t + PICK_EVERY;
    play(s, card);
    return true;
  }
  const cardsLeft = s => s.draw.length + s.discard.length + s.offer.length;
  function regimentTick(s, dt) {
    s.regiments = s.regiments.filter(r => {
      if (r.waves > 0) {
        r.waveT -= dt;
        if (r.waveT <= 0) {
          r.waves--; r.waveT = WAVE_EVERY;
          const n = Math.min(Math.ceil(r.size / 2), countOf(s.cfg, r.card.id) - r.card.tired);
          if (n > 0) { summon(s, r, n); say(s, `Reinforcements for ${r.name}.`, { fx: 'summon', x: SPAWN_X, y: r.band }); }
        }
      }
      if (living(s, r.id).length || r.waves > 0) return true;
      if (r.card.tired < countOf(s.cfg, r.card.id)) {
        s.discard.push(r.card);
        say(s, `${r.name} leave the field. The card returns.`);
      } else say(s, `${r.name} are all exhausted. The card is out for this battle.`);
      return false;
    });
  }

  /* Special moves: used automatically, no cost, then the regiment waits MOVE_WAIT seconds before the next one. */
  function specials(s, c, dt) {
    for (const r of s.regiments) {
      r.moveT = Math.max(0, r.moveT - dt);
      if (r.moveT > 0) continue;
      const id = r.card.id;
      if (id !== 'militia' && id !== 'archers' && id !== 'heavies') continue;
      for (const u of s.units) {
        if (u.regiment !== r.id || u.hp <= 0 || u.gone) continue;
        const around = (p, rad) => c.foes.filter(f => f.hp > 0 && dist(p, f) < rad);
        let done = null;
        if (id === 'militia') {
          const brute = c.brutes.find(f => f.hp > 0 && dist(u, f) < 34);
          if (brute) { brute.stun = 2; brute.hp -= 12 * u.dmg / 8; done = { name: 'Brace', x: brute.x, y: brute.y, rad: 20 }; }
          else if (c.boss && c.boss.x - u.off - u.x < 30 && s.boss.stun <= 0) { s.boss.stun = 1.5; hurt(s, c.boss, 12 * u.dmg / 8); done = { name: 'Brace', x: c.boss.x, y: u.y, rad: 24 }; }
        } else if (id === 'archers') {
          const mid = c.foes.find(f => f.hp > 0 && dist(u, f) <= u.reach && around(f, 40).length >= 3);
          if (mid) { around(mid, 40).forEach(f => { f.hp -= u.dmg * 1.3; }); done = { name: 'Volley', x: mid.x, y: mid.y, rad: 40 }; }
        } else if (around(u, 36).length >= 3) {
          around(u, 36).forEach(f => { f.hp -= u.dmg * 1.1; }); done = { name: 'Great Swing', x: u.x, y: u.y, rad: 36 };
        }
        if (done) {
          r.moveT = MOVE_WAIT;
          say(s, `${CARDS[id].short}: ${done.name}!`, { fx: 'move', x: done.x, y: done.y, rad: done.rad, ux: u.x, uy: u.y });
          break;
        }
      }
    }
    s.units = s.units.filter(u => !u.gone);
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.2);
  function nearest(u, list, max = Infinity) {
    let t = null, best = max;
    for (const e of list) { if (e.hp <= 0) continue; const d = dist(u, e); if (d < best) { best = d; t = e; } }
    return t;
  }

  /* Each role returns { target } to attack, and/or { go: {x, y} } to walk toward when nothing is in reach. */
  function think(s, u, c) {
    const bossT = c.boss, front = c.front;
    const inReach = nearest(u, c.foes, u.reach);
    if (c.defenders.has(u.id)) {
      const e = nearest(u, c.intruders);
      if (e) return { target: e };
    }
    const bossNear = bossT && dist(u, bossT) <= u.reach ? bossT : null;
    const has = k => u.kw.includes(k);
    if (has('structure')) { const e = nearest(u, u.team === 'foe' ? c.allies : c.foes, u.reach); return e && u.dmg > 0 ? { target: e } : {}; }
    const brain = u.team === 'foe' ? 'foe' : has('guard') && has('taunt') && !has('hero') ? 'wall' : has('healer') ? 'healer' : has('hero') ? 'hero' : has('inspire') || has('packleader') ? 'inspire'
      : has('ranged') ? 'ranged' : has('hunter') ? 'hunter' : has('breaker') ? 'breaker' : 'line';
    switch (brain) {
      case 'wall': {
        /* a living wall a little in front of the Summoner */
        if (inReach) return { target: inReach };
        const hold = SUMMONER_X + 70;
        return Math.abs(u.x - hold) > 6 ? { go: { x: hold, y: clamp(u.y, MID - 45, MID + 45) } } : {};
      }
      case 'healer': {
        let low = null;
        for (const a of c.allies) if (a !== u && a.hp < a.max * 0.85 && dist(u, a) < 160 && (!low || a.hp / a.max < low.hp / low.max)) low = a;
        if (low) return { heal: low };
        const hold = Math.max(SPAWN_X, c.front - 60);
        return Math.abs(u.x - hold) > 10 ? { go: { x: hold, y: u.y } } : (inReach ? { target: inReach } : {});
      }
      case 'line': {
        const e = nearest(u, c.foes.filter(f => f.role !== 'lurk' || dist(u, f) < 60), 95); // lurkers are hard to spot
        if (e) return { target: e };
        if (bossT && bossT.x - u.x < 110) return { target: bossT };
        return { go: { x: W, y: u.y } };
      }
      case 'ranged': {
        /* ranged units pick the weakest foe in reach; Hunters prefer supports, Breakers prefer elites */
        const pref = has('hunter') ? c.howlers : has('breaker') ? c.brutes : null;
        let weak = pref ? nearest(u, pref, u.reach) : null;
        if (!weak) for (const e of c.foes) if (e.hp > 0 && dist(u, e) <= u.reach && (!weak || e.hp < weak.hp)) weak = e;
        if (weak) return { target: weak };
        if (bossNear) return { target: bossNear };
        const limit = c.melee ? front - 46 : W;
        if (u.x < limit) return { go: { x: Math.min(limit, bossT ? bossT.x : W), y: u.y } };
        const e = nearest(u, c.foes, 170);
        return e ? { go: { x: Math.min(e.x, limit), y: e.y } } : {};
      }
      case 'breaker': {
        const big = nearest(u, c.brutes, 330) || bossT;
        if (big && dist(u, big) <= u.reach) return { target: big };
        if (inReach && (inReach.role === 'brute' || u.hp < u.max * 0.6)) return { target: inReach };
        return big ? { go: big } : (inReach ? { target: inReach } : { go: { x: W, y: u.y } });
      }
      case 'hunter': {
        const prey = nearest(u, c.howlers);
        const goal = prey || bossT;
        if (prey && dist(u, prey) <= u.reach) return { target: prey };
        if (goal && Math.abs(goal.x - u.x) > 80) return has('flanker') ? { go: { x: goal.x, y: u.edge }, edge: true } : { go: goal };
        if (prey) return { go: prey };
        const e = nearest(u, c.foes, 60);
        return e ? { target: e } : (bossT ? { target: bossT } : {});
      }
      case 'inspire': {
        if (inReach) return { target: inReach };
        if (c.crowd) return { go: { x: c.crowd.x - 16, y: c.crowd.y } };
        return { go: { x: Math.min(front, 300), y: MID } };
      }
      case 'hero': {
        if (inReach) return { target: inReach };
        let threat = null;
        for (const e of c.foes) if (e.hp > 0 && e.role !== 'lurk' && e.x < front + 90 && (!threat || e.x < threat.x)) threat = e;
        if (threat) return { target: threat };
        if (bossT && bossT.x - u.x < 120) return { target: bossT };
        return { go: { x: c.melee > 1 ? front : W, y: MID } };
      }
      default: { /* every foe */
        const summ = c.summ;
        const adam = c.adam;
        if (adam && dist(u, adam) < c.guard) return { target: adam };
        const taunt = c.taunts.find(t => t.hp > 0 && dist(u, t) < 70);
        if (taunt && u.role !== 'dummy') return { target: taunt };
        if (u.role === 'dummy') return {};
        if (u.role === 'shoot') {
          const e = inReachOf(u, c.allies);
          if (e) return { target: e };
          const hold = c.allyFront + 80;
          if (u.x > hold + 8) return { go: { x: hold, y: u.y } };
          return c.allies.length ? { go: nearest(u, c.allies) || summ } : { target: summ };
        }
        if (u.role === 'lurk') {
          if (u.x > 150) { const e = nearest(u, c.allies, u.reach); return e ? { target: e } : { go: { x: 130, y: u.edge }, edge: true }; }
          const e = nearest(u, c.allies, 40);
          return { target: e || summ };
        }
        if (u.role === 'howl') {
          if (inReachOf(u, c.allies)) return { target: inReachOf(u, c.allies) };
          const hold = c.allyFront + 130;
          if (u.x > hold + 8) return { go: { x: hold, y: u.y } };
          if (!c.allies.length) return { target: summ };
          return {};
        }
        const e = nearest(u, c.allies, u.role === 'brute' ? 130 : 95);
        if (e) return { target: e };
        if (u.x - summ.x < 130) return { target: summ };
        return { go: { x: summ.x, y: u.y } };
      }
    }
  }
  const inReachOf = (u, list) => nearest(u, list, u.reach);

  function walk(u, goal, speed, dt, edge) {
    let dx = goal.x - u.x, dy = goal.y - u.y;
    if (edge && Math.abs(dy) > 6) dx = Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(dy) * 0.8); // reach the edge first
    const d = Math.hypot(dx, dy);
    if (d < 1) return false;
    const m = Math.min(d, speed * dt);
    u.x = clamp(u.x + dx / d * m, SUMMONER_X, BOSS_X - 22);
    u.y = clamp(u.y + dy / d * m, 2, DEPTH - 2);
    return true;
  }

  function hurt(s, target, amount) {
    if (target.boss) s.boss.hp = Math.max(0, s.boss.hp - amount);
    else if (target.summoner) { s.summoner.hp = Math.max(0, s.summoner.hp - amount); s.events.push({ type: 'summonerHit' }); }
    else target.hp -= amount * (1 - (target.armor || 0));
  }

  function bossActs(s, dt) {
    const b = s.boss, B = BOSSES[s.cfg.boss];
    b.howling = Math.max(0, b.howling - dt); b.atk = Math.max(0, b.atk - dt); b.stun = Math.max(0, b.stun - dt);
    b.spawnT -= dt;
    if (b.spawnT <= 0) {
      const n = Math.round((B.wolves + Math.floor(b.packs / B.grow)) * Math.sqrt(B.foeK || 1)), y = 30 + rand(s) * (DEPTH - 60), k = b.packs + 1;
      const R = B.roster;
      for (let i = 0; i < n; i++) addUnit(s, R.pack[(b.packs + i) % R.pack.length], BOSS_X - 60 + rand(s) * 30, y - 24 + rand(s) * 48);
      if (B.lurk && R.lurk && k % B.lurk === 0) addUnit(s, R.lurk, BOSS_X - 50, rand(s) < 0.5 ? 6 : DEPTH - 6, { role: 'lurk', edge: rand(s) < 0.5 ? 6 : DEPTH - 6 });
      if (B.howl && R.howl && k % B.howl === 0) addUnit(s, R.howl, BOSS_X - 40, y);
      b.packs++; b.spawnT = B.every;
      say(s, B.packText, { fx: 'pack', x: BOSS_X - 45, y });
    }
    if (B.cards && B.cards.length) {
      b.cardT -= dt;
      if (b.cardT <= 0) {
        const k = B.cards[b.played % B.cards.length], x = BOSS_X - 130 - rand(s) * 230, y = 25 + rand(s) * (DEPTH - 50);
        b.played++; b.cardT = B.cardEvery || 30;
        addUnit(s, k, x, y);
        say(s, `${B.name} plays ${UNITS[k].name}.`, { fx: 'elite', x, y });
      }
    }
    if (B.brute) {
      b.bruteT -= dt;
      if (b.bruteT <= 0) { b.bruteT = B.brute; addUnit(s, B.roster.brute || 'brute', BOSS_X - 55, MID); say(s, B.bruteText, { fx: 'elite', x: BOSS_X - 55, y: MID }); }
    }
    if (B.roar) {
      b.howlT -= dt;
      if (b.howlT <= 0) { b.howlT = 24; b.howling = 6; say(s, `${B.name} ${B.roarText}`, { fx: 'howl', x: BOSS_X, y: MID }); }
    }
    b.cd -= dt;
    if (b.cd <= 0 && b.hp > 0 && b.stun <= 0) {
      const near = s.units.filter(u => u.team === 'ally' && u.hp > 0 && u.x > BOSS_X - 115 && Math.abs(u.y - MID) < 70).slice(0, 3);
      if (near.length) { near.forEach(u => { u.hp -= B.bite * (1 - (u.armor || 0)); }); b.cd = 1.6; b.atk = 0.3; }
    }
  }

  function spells(s) {
    const charm = s.armed.indexOf('magic_hedge_charm');
    if (charm >= 0) {
      const foes = s.units.filter(u => u.team === 'foe' && u.hp > 0 && u.x < BOSS_X - 80);
      for (const f of foes) {
        const group = foes.filter(g => dist(f, g) < 36);
        if (group.length >= 4) {
          s.armed.splice(charm, 1);
          group.forEach(g => { g.stun = 3; g.hp -= 6; });
          say(s, 'Hedge Charm: thorns bind the enemy\'s feet.', { fx: 'move', x: f.x, y: f.y, rad: 40 });
          break;
        }
      }
    }
    if (s.armed.includes('mercy')) {
      for (const r of s.regiments) {
        const L = living(s, r.id);
        if (!L.length || L.length * 2 < r.size) continue;
        if (L.reduce((a, u) => a + u.hp, 0) < 0.5 * L.reduce((a, u) => a + u.max, 0)) {
          const extra = power(s.cfg.ranks.mercy);
          L.forEach(u => { u.hp = u.max * extra; });
          s.armed.splice(s.armed.indexOf('mercy'), 1);
          say(s, `Merrith's Mercy heals ${r.name}.`, { fx: 'heal', x: L[0].x, y: L[0].y });
          break;
        }
      }
    }
    if (s.armed.includes('rally') && s.units.some(u => u.team === 'foe' && u.x < W / 2) && s.units.some(u => u.team === 'ally')) {
      s.rally = 8 * power(s.cfg.ranks.rally);
      s.armed.splice(s.armed.indexOf('rally'), 1);
      say(s, 'Rallying Cry! Your army attacks faster.', { fx: 'rally', x: W / 2, y: MID });
    }
  }

  function context(s) {
    const allies = s.units.filter(u => u.team === 'ally'), foes = s.units.filter(u => u.team === 'foe');
    const melee = allies.filter(u => !u.kw.some(k => k === 'ranged' || k === 'healer' || k === 'structure' || k === 'inspire' || k === 'packleader' || k === 'hunter'));
    const xs = melee.map(u => u.x).sort((a, b) => b - a);
    const front = xs.length ? xs[Math.floor(xs.length * 0.2)] : 200;
    let crowd = null, most = 0;
    for (const r of s.regiments) {
      if (r.card.id === 'banner') continue;
      const L = allies.filter(u => u.regiment === r.id);
      if (L.length > most) { most = L.length; crowd = { x: L.reduce((a, u) => a + u.x, 0) / L.length, y: L.reduce((a, u) => a + u.y, 0) / L.length }; }
    }
    /* foes near the Summoner: Adam and nearby fighters turn back; if too few are near, the closest others do too */
    const intruders = foes.filter(f => f.x < DANGER && f.role !== 'dummy'), defenders = new Set();
    if (intruders.length) {
      const gapTo = a => Math.min(...intruders.map(f => dist(a, f)));
      const able = allies.map(a => ({ a, d: gapTo(a) })).sort((p, q) => p.d - q.d);
      const wanted = Math.max(3, intruders.length * 2);
      for (const { a, d } of able) if (a.kw.includes('guard') || d < 220 || (defenders.size < wanted && !a.kw.some(k => k === 'ranged' || k === 'structure' || k === 'healer'))) defenders.add(a.id);
    }
    return { intruders, defenders, allies, foes, front, crowd, melee: xs.length, allyFront: xs.length ? front : SPAWN_X, guard: s.cfg.skills.includes('guard') ? 95 : 58,
      brutes: foes.filter(u => u.role === 'brute'), howlers: foes.filter(u => u.role === 'howl' || u.role === 'shoot'), chanters: foes.filter(u => u.role === 'howl'),
      adam: allies.find(u => u.kind === 'adam'), banners: allies.filter(u => u.kw.includes('inspire')), leaders: allies.filter(u => u.kw.includes('packleader')), taunts: allies.filter(u => u.kw.includes('taunt')),
      boss: s.boss.hp > 0 ? { boss: true, x: BOSS_X - 34, y: MID, hp: s.boss.hp } : null,
      summ: { summoner: true, x: SUMMONER_X + 8, y: MID, hp: s.summoner.hp } };
  }

  function step(s) {
    if (s.phase !== 'battle') return;
    const dt = STEP;
    s.t += dt;
    s.rally = Math.max(0, s.rally - dt);
    bossActs(s, dt);
    const c = context(s);
    specials(s, c, dt);
    for (const u of s.units) {
      if (u.hp <= 0) continue;
      const d = UNITS[u.kind], ally = u.team === 'ally';
      const howled = !ally && (s.boss.howling > 0 || (u.role !== 'howl' && c.chanters.some(h => h.hp > 0 && dist(h, u) < 120)));
      if (u.stun > 0) { u.stun -= dt; u.atk = 0; u.moving = false; continue; }
      const haste = howled ? 1.35 : ally && s.rally > 0 ? 1.5 : 1, pace = haste * (u.kw.includes('swift') ? 1.35 : u.kw.includes('slow') ? 0.75 : 1) * (1 + (u.pace || 0));
      u.cd -= dt * haste; u.atk = Math.max(0, u.atk - dt); u.moving = false;
      if (u.kw.includes('fades')) u.hp -= (d.fades || 3) * dt;
      if (u.kw.includes('mend')) for (const a of c.allies) if (a !== u && a.hp > 0 && a.hp < a.max && dist(a, u) < 70) a.hp = Math.min(a.max, a.hp + (d.aura || 2) * dt);
      const plan = think(s, u, c);
      if (plan.heal) {
        const h = plan.heal;
        if (dist(u, h) <= u.reach) { if (u.cd <= 0) { h.hp = Math.min(h.max, h.hp + d.heals * (u.dmg / d.dmg) * (1 + (u.healBonus || 0))); u.cd = d.cd; u.atk = 0.22; s.events.push({ type: 'heal', x: h.x, y: h.y }); } }
        else u.moving = walk(u, h, d.speed * pace, dt);
        continue;
      }
      let t = plan.target;
      /* each fighter takes its own spot along the boss's wide front */
      if (t && t.boss) t = { boss: true, x: t.x - u.off, y: clamp(u.y, SIM_LO, SIM_HI) };
      if (t) {
        /* the boss is wide, so anyone level with its body can reach it */
        const gap = t.boss ? Math.max(0, t.x - u.x) + Math.abs(u.y - t.y) : t.summoner ? Math.max(0, u.x - t.x) + Math.max(0, Math.abs(u.y - MID) - 30) : dist(u, t) - (UNITS[t.kind].big || 0);
        if (gap <= u.reach) {
          if (u.cd <= 0) {
            let dmg = u.dmg;
            if (t.boss || t.role === 'brute') { if (u.kw.includes('breaker')) dmg *= 1.5; }
            if (ally && u.kw.includes('beast') && c.leaders.some(f => f.hp > 0 && dist(f, u) < 75)) dmg *= 1.3;
            if (ally && !u.kw.includes('inspire') && c.banners.some(f => f.hp > 0 && dist(f, u) < 75)) dmg *= 1.3;
            hurt(s, t, dmg); u.cd = d.cd; u.atk = 0.22;
            if (u.kw.includes('ranged') || u.role === 'shoot') s.events.push({ type: 'arrow', x: u.x, y: u.y, tx: t.x, ty: t.y });
          }
        } else if (d.speed) u.moving = walk(u, t, d.speed * pace, dt);
      } else if (plan.go && d.speed) u.moving = walk(u, plan.go, d.speed * pace, dt, plan.edge);
    }
    /* keep bodies from stacking on one spot */
    const by = s.units.slice().sort((a, b) => a.x - b.x);
    for (let i = 0; i < by.length; i++) for (let j = i + 1; j < by.length && by[j].x - by[i].x < 7; j++) {
      const a = by[i], b = by[j];
      if (a.team === b.team && Math.abs(a.y - b.y) < 8 && !UNITS[a.kind].at && !UNITS[b.kind].at) { const p = (a.y <= b.y ? 1 : -1) * 16 * dt; a.y = clamp(a.y - p, 2, DEPTH - 2); b.y = clamp(b.y + p, 2, DEPTH - 2); }
    }
    for (const u of s.units) {
      if (u.hp > 0) continue;
      s.events.push({ type: 'death', x: u.x, y: u.y, team: u.team });
      if (u.kind === 'adam') { s.heroT = s.cfg.skills.includes('return_') ? 6 : 10; say(s, `Adam falls. He will stand again in ${s.heroT}s.`, { fx: 'herofall', x: u.x, y: u.y }); }
      if (u.role === 'brute') say(s, `The ${UNITS[u.kind].name.toLowerCase()} falls.`, { fx: 'elitefall', x: u.x, y: u.y });
    }
    s.units = s.units.filter(u => u.hp > 0);
    if (s.heroT > 0) { s.heroT -= dt; if (s.heroT <= 0) { addUnit(s, 'adam', SPAWN_X, MID); say(s, 'Adam stands again.', { fx: 'summon', x: SPAWN_X, y: MID }); } }
    const hero = s.units.find(u => u.kind === 'adam');
    if (hero && s.cfg.skills.includes('furnace')) hero.hp = Math.min(hero.max, hero.hp + hero.max * 0.015 * dt);
    regimentTick(s, dt);
    spells(s);
    if (s.boss.hp <= 0) s.phase = 'won';
    else if (s.summoner.hp <= 0) s.phase = 'lost';
    else if (s.t >= s.nextPick - 1e-9) {
      if (cardsLeft(s) > 0) offerCards(s); else s.nextPick = s.t + PICK_EVERY;
    }
  }

  return { CULTURES, cultureCount, cultureTier, KEYWORDS, cardKeywords, T, W, DEPTH, MID, SUMMONER_X, BOSS_X, STEP, PICK_EVERY, UNITS, CARDS, BOSSES, BOSS_INDEX, SKILLS, STARTER, FOES, create, start, pick, step, cardsLeft, reinforced, useLevel, countOf };
})();
if (typeof module !== 'undefined') module.exports = SIM;
