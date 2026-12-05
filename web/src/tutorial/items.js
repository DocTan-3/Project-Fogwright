// The item list: every wearable or holdable thing the tutorial (and later the game) can hand out.
// To plug a new item in, add one line to ITEMS (or call registerItem from the thread that made it).
//   slot:   main | offhand | body | arm | armL | belt   (one equipped item per slot)
//   arm = right cyber arm, armL = left cyber arm (a gun arm later; the right hand stays free for a weapon),
//   offhand = shield and the like, a separate slot from both arms.
//   apply(char, ctx) / remove(char, ctx) put it on or take it off the rigged character.
// Weapons are already mounted on the hero (rigged.js LOOKS.hero.weapons); armour sets, the cyber arm and
// the belt come from src/armour. When real tool-belt or armour models land, change that entry only.
export const SLOT_NAMES = { main: 'Main hand', offhand: 'Off hand', body: 'Body', arm: 'Right arm', armL: 'Left arm', belt: 'Belt' };
export const SLOT_ORDER = ['main', 'offhand', 'body', 'arm', 'armL', 'belt'];

const weapon = (id, name, icon, desc) => [id, {
  slot: 'main', name, icon, desc,
  apply: (c, ctx) => ctx.combat.setWeapon(id),
  remove: (c) => c.userData.setWeapon('none'),
}];
const armourSet = (tier, name, desc) => ['armour_' + tier, {
  slot: 'body', name, icon: '⛨', desc,
  apply: (c) => c.userData.armour && c.userData.armour.setAll(tier),
  remove: (c) => c.userData.armour && c.userData.armour.setAll('none'),
}];

export const ITEMS = Object.fromEntries([
  weapon('sword', "Warden's sword", '⚔', 'A plain iron blade. Basic attacks use whatever is in your hand.'),
  weapon('bow', 'Ash bow', '➶', 'Draw and loose from range.'),
  weapon('crossbow', 'Heavy crossbow', '✥', 'Slow, heavy bolts.'),
  weapon('pistol', 'Flintlock pistol', '⌐', 'One ball, a slow reload, a hard hit.'),
  weapon('rifle', 'Flintlock rifle', '═', 'Long barrel, long reach.'),
  weapon('blunderbuss', 'Blunderbuss', '✸', 'A cone of shot at close range.'),
  armourSet('light', "Warden's jerkin", 'Light armour: boiled leather and a cap.'),
  armourSet('medium', 'Mail and tassets', 'Medium armour.'),
  armourSet('heavy', 'Plate harness', 'Heavy armour.'),
  ['arm_veteran', { slot: 'arm', name: 'Veteran iron arm', icon: '⚙', desc: 'A grimy iron right arm, bolted to the shoulder.',
    apply: (c) => c.userData.armour && c.userData.armour.setArm('veteran'),
    remove: (c) => c.userData.armour && c.userData.armour.setArm(null) }],
  // Placeholder for the left cyber-arm slot (plain iron arm); real gun arms replace it once the concept art is in.
  ['armL_socket', { slot: 'armL', name: 'Left arm socket (placeholder)', icon: '⚙', desc: 'A plain iron left arm: the slot a steampunk gun arm will use.',
    apply: (c) => c.userData.armour && c.userData.armour.setArmL('socket'),
    remove: (c) => c.userData.armour && c.userData.armour.setArmL(null) }],
  // The tool belt: today the armour work's plain belt with pouches. The real model (2 consumable
  // sockets, tool and ammo pouches, warp pouch) replaces this entry when it exists.
  ['belt_tool', { slot: 'belt', name: 'Tool belt', icon: '◎', desc: 'Two sockets for consumables (keys 1 and 2).',
    apply: (c) => c.userData.armour && c.userData.armour.setBelt(true),
    remove: (c) => c.userData.armour && c.userData.armour.setBelt(false) }],
]);

export function registerItem(id, def) { ITEMS[id] = def; }

// What the player owns and wears. The tutorial hands items out with give().
export function makeLoadout() {
  const bag = new Set(), worn = {};
  const listeners = [];
  const emit = (t, id) => listeners.forEach((f) => f(t, id));
  return {
    bag, worn,
    on(f) { listeners.push(f); },
    give(id) { if (!ITEMS[id]) return; bag.add(id); emit('give', id); },
    has: (id) => bag.has(id),
    equip(id, char, ctx) {
      const it = ITEMS[id]; if (!it || !bag.has(id)) return;
      if (worn[it.slot]) ITEMS[worn[it.slot]].remove(char, ctx);
      worn[it.slot] = id; it.apply(char, ctx); emit('equip', id);
    },
    unequip(slot, char, ctx) {
      const id = worn[slot]; if (!id) return;
      ITEMS[id].remove(char, ctx); delete worn[slot]; emit('unequip', id);
    },
    // After a respawn the character is rebuilt: put everything back on.
    reapply(char, ctx) { for (const slot of SLOT_ORDER) if (worn[slot]) ITEMS[worn[slot]].apply(char, ctx); },
  };
}
