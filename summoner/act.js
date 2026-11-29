/* The run around the battles: Act 1 progress, levels, rewards and events. No DOM. */
const ACT = (() => {
  const S = typeof SIM !== 'undefined' ? SIM : require('./sim.js');
  const LEVEL_XP = [0, 80, 170];
  const level = xp => LEVEL_XP.filter(n => xp >= n).length;

  function newMeta() { return { xp: 0, uses: {}, claimed: 1, notices: [] }; }
  /* upgrades wait here until the player confirms each one */
  const note = (list, art, title, text) => list.push({ art, title, text });
  const total = (meta, run, id) => Math.round(((1 + 0.12 * (run.ranks[id] || 0)) * (1 + 0.04 * S.useLevel(meta.uses[id])) - 1) * 100);
  const gainText = id => id === 'mercy' ? 'It now heals beyond full health.' : id === 'rally' ? 'It now lasts longer.' : 'More health and damage.';
  function flush(meta, run) { (meta.notices = meta.notices || []).push(...(run.notices || []).splice(0)); }
  function newRun(meta, seed) {
    const run = { seed: seed | 0, battle: 0, deck: S.STARTER.slice(), ranks: {}, skills: [], bonusHp: 0, stage: 'map', reward: null, note: '' };
    unlock(meta, run);
    return run;
  }
  function rand(run) {
    run.seed = (run.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(run.seed ^ (run.seed >>> 15), 1 | run.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /* level 2 puts the first spell in your deck */
  function unlock(meta, run) {
    if (level(meta.xp) >= 2 && !run.deck.includes('mercy')) { run.deck.push('mercy'); return true; }
    return false;
  }
  const setup = (meta, run) => ({ boss: run.battle, deck: run.deck.slice(), ranks: { ...run.ranks }, uses: { ...meta.uses },
    level: level(meta.xp), skills: run.skills.slice(), bonusHp: run.bonusHp });

  /* a new copy of a unit you own empowers it; a card you lack joins the deck */
  function give(run, id) {
    if (run.deck.includes(id)) { run.ranks[id] = (run.ranks[id] || 0) + 1;
      note(run.notices = run.notices || [], id, `${S.CARDS[id].name} upgraded`, `A duplicate card empowered them: +${run.ranks[id] * 12}% from duplicates. ${gainText(id)}`);
      return `${S.CARDS[id].name} grow stronger (+${run.ranks[id] * 12}%).`.replace("Mercy grow ", "Mercy grows ").replace("Cry grow ", "Cry grows ").replace("Bannerman grow ", "Bannerman grows "); }
    run.deck.push(id);
    return `${S.CARDS[id].name} joins your deck.`;
  }
  function learn(run) {
    const open = Object.keys(S.SKILLS).filter(k => !run.skills.includes(k));
    if (!open.length) return '';
    const k = open[Math.floor(rand(run) * open.length)];
    run.skills.push(k);
    note(run.notices = run.notices || [], 'adam', `Adam learned ${S.SKILLS[k].name}`, `${S.SKILLS[k].text}. It lasts for this run.`);
    return `Adam remembers ${S.SKILLS[k].name}: ${S.SKILLS[k].text.toLowerCase()}.`;
  }

  /* call once when a battle ends */
  function finish(meta, run, battle) {
    run.notices = run.notices || [];
    for (const id in battle.played) {
      const was = S.useLevel(meta.uses[id]);
      meta.uses[id] = (meta.uses[id] || 0) + battle.played[id];
      const now = S.useLevel(meta.uses[id]);
      if (now > was) note(run.notices, id, `${S.CARDS[id].name} gained experience`, `Card experience level ${now}. Total bonus now +${total(meta, run, id)}%. ${gainText(id)}`);
    }
    const before = level(meta.xp), won = battle.phase === 'won';
    const gained = won ? 80 + run.battle * 20 : 25 + Math.round(50 * (1 - battle.boss.hp / battle.boss.max));
    meta.xp += gained;
    const after = level(meta.xp);
    const lines = [`+${gained} experience.`];
    if (after > before) lines.push(after >= 3 && before < 3 ? 'Level 3: Spears and Bows now bring two waves of reinforcements.' : "Level 2: spells unlocked. Merrith's Mercy joins your deck.");
    if (after >= 3 && before < 2) lines.push("Spells unlocked. Merrith's Mercy joins your deck.");
    unlock(meta, run);
    if (after >= 3 && before < 3) for (const id of ['militia', 'archers']) note(run.notices, id, `${S.CARDS[id].name} reinforced`, 'Two extra waves now follow when you play this card.');
    if (!won) { run.stage = 'lost'; run.report = lines; flush(meta, run); return; }
    lines.push(learn(run));
    const pool = ['militia', 'archers', 'heavies', 'knives'];
    if (after >= 2) pool.push('mercy', 'rally');
    const id = pool[Math.floor(rand(run) * pool.length)];
    run.reward = { id, text: give(run, id) };
    run.report = lines.filter(Boolean);
    run.stage = 'reward';
    flush(meta, run);
  }

  const EVENTS = [
    { title: 'A torn banner', text: 'A spirit still stands in the trench, holding what is left of his colours.', choices: [
      { label: 'Call him back', gain: 'The Fallen Bannerman joins your deck.', apply: run => give(run, 'banner') },
      { label: 'Let him rest', gain: 'You gain 20 health for this act.', apply: run => { run.bonusHp += 20; return "Merrith's thread holds you closer. +20 health."; } } ] },
    { title: 'Voices in the mud', text: 'Survivors crawl out of the Sunken Field. Some can still hold a spear.', choices: [
      { label: 'Rally them', gain: 'Another Spears card joins your deck.', apply: run => { run.deck.push('militia'); return 'Another Spears card joins your deck.'; } },
      { label: 'Have them fletch arrows', gain: 'Bows grow stronger.', apply: run => give(run, 'archers') } ] },
    { title: 'The bridge at Gunhill', text: 'Adam stops at a narrow bridge and looks at it for a long while.', choices: [
      { label: 'Ask what he remembers', gain: 'Adam gains a random skill.', apply: run => learn(run) || 'Adam has nothing more to remember.' },
      { label: 'Cross and arm the Mauls', gain: 'Mauls grow stronger.', apply: run => give(run, 'heavies') } ] },
  ];
  function afterReward(run) {
    if (run.battle >= S.BOSSES.length - 1) run.stage = 'done';
    else run.stage = 'event';
    run.reward = null;
  }
  function choose(meta, run, i) {
    run.note = EVENTS[run.battle].choices[i].apply(run);
    flush(meta, run);
    run.battle++; run.stage = 'map';
  }
  /* after a loss Merrith picks another claimed: the act restarts, experience stays */
  function nextClaimed(meta, seed) { meta.claimed++; return newRun(meta, seed); }

  return { LEVEL_XP, level, newMeta, newRun, setup, finish, afterReward, choose, nextClaimed, EVENTS };
})();
if (typeof module !== 'undefined') module.exports = ACT;
