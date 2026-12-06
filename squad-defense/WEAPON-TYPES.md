# Squad Defense: weapon types (draft)

Decided by Doc Tan, 2026-12-06. Bug faction only.

## Primaries
| Type | Role | Today's guns (E) | Notes |
| --- | --- | --- | --- |
| AR | All-rounder | Assault Rifle, Service Carbine (Basic Issue) | |
| SMG | Fast, close, mobile | SMG | |
| Shotgun | Close crowd breaker, loud (20 tiles of noise) | Combat Shotgun, Breaching Shotgun | |
| LMG | Lane holder, big mag | LMG | |
| Marksman (incl. sniper rifles) | Range and weak spots | Marksman Rifle, Battle Rifle | Battle Rifle moved here |
| Explosive | Area burst | Rocket Launcher, Grenade Launcher | Grenade Launcher was a secondary; now both slots have Explosive |
| Spray | Short-range streams | Flamethrower | Later: acid, cryo guns |
| Melee | Close, quiet | none yet | New; needs its own design pass |

## Secondaries
| Type | Today's guns | Notes |
| --- | --- | --- |
| Pistol (incl. revolvers) | Sidearm, Magnum, Machine Pistol | |
| Melee | none yet | New |
| Explosive | Disposable Rockets (tube), later small launchers | |

Open: which primary types fit each division; stat ranges per type; noise radius per type (shotgun 20, rifle about 14 as baseline).

## Melee (decided 2026-12-06; numbers are first guesses)
| Weapon | Slot | Damage | Speed | Penetration | Noise | Role |
| --- | --- | --- | --- | --- | --- | --- |
| Power Hammer | Primary | 90 | slow | 4 | loud | Breaks armor, short stagger |
| Arming Sword | Secondary | 30 | quick, wide arc | 1 | quiet | Clears swarms |

## Armor breaking (decided 2026-12-06; not in code)
A hit from the Power Hammer or a heavy weapon (rockets, Railgun, anti-tank mines) can strip a bug's armor plate, so weaker guns can then hurt it. Open: how long a broken plate stays broken, and how much armor it loses.

## Noise radius so far (tiles; decided 2026-12-06)
| Weapon | Noise |
| --- | --- |
| Assault Rifle | 14 (baseline) |
| SMG | 10 |
| Combat Shotgun | 20 |
| LMG | 22 |
| Arming Sword | quiet |
| Power Hammer | loud |

## Base values per type (proposal; per-gun feel comes later)
These are the type baselines. Each gun adjusts them. Shotgun 20, LMG 22, AR 14 and SMG 10 are already decided; the rest are my guesses.

| Type | Slot | Noise (tiles) | Damage class | Penetration | Range band | Role |
| --- | --- | --- | --- | --- | --- | --- |
| AR | Primary | 14 | medium | 2 | mid | All-rounder |
| SMG | Primary | 10 | low | 1 | short | Mobile close fire |
| Shotgun | Primary | 20 | high burst (pellets) | 1 | short | Crowd breaker |
| LMG | Primary | 22 | low per shot, high volume | 2 | mid | Lane holder |
| Marksman (incl. snipers) | Primary | 18 (snipers 24) | high single shot | 3 (snipers 3 to 4) | long | Weak spots, range |
| Spray | Primary | 12 | low per tick, area | 3 | very short | Burning and area control |
| Explosive | Primary | 24 | very high splash | 4 | long arc | Armor, clumps; can break plates |
| Melee: hammer | Primary | 16 | high | 4 | contact | Armor breaker |
| Pistol (incl. revolvers) | Secondary | 12 (revolvers 16) | low to medium | 1 (revolvers 3) | short to mid | Backup |
| Melee: sword | Secondary | 4 | low | 1 | contact | Swarm clearer, quiet |
| Explosive | Secondary | 20 | high splash | 3 | mid arc | Emergency burst |

Suppressed variants: -35% noise, -10% damage, -15% range (the cost decided for quiet guns). Heavy weapons (Explosive, Hammer) and Spray cannot be suppressed.

## Weapon stat sheet by type (base values; decided 2026-12-06 that bullet size gives hit width and stagger)
RPM comes from today's ticks between shots (20 ticks a second). Piercing is a special stat: blank means none, and only a few guns get it. Bullet size is S, M, L or XL: bigger is easier to land on small bugs and staggers a little more. All values are baselines; each gun adjusts them.

| Type | RPM | Reload (s) | Damage | Armor pen | Noise (tiles) | Bullet size | Piercing |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AR | 400 | 1.8 | 15 | 2 | 14 | M | |
| SMG | 600 | 1.6 | 10 | 1 | 10 | S | |
| Shotgun | 85 | 2.5 | 13 x 8 pellets | 1 | 20 | S pellets | |
| LMG | 600 | 4.0 | 13 | 2 | 22 | M | |
| Marksman | 150 (snipers 60) | 2.0 | 48 (snipers 100+) | 3 | 18 (snipers 24) | L | sniper rounds: 1 |
| Spray | continuous | 3.0 | 5 per tick | 3 | 12 | stream | |
| Explosive (primary) | 40 | 2.5 | 110 splash | 4 | 24 | XL | |
| Hammer | 40 swings | none | 90 | 4 | 16 | XL, stagger | |
| Pistol | 240 (revolvers 100) | 1.2 | 18 (revolvers 50) | 1 (revolvers 3) | 12 (revolvers 16) | M (revolvers L) | |
| Sword | 120 swings | none | 30 | 1 | 4 | wide arc | |
| Explosive (secondary) | 40 | 2.0 | 60 splash | 3 | 20 | L | |

## Ammo by type (base values; added 2026-12-06)
Mag size is rounds loaded; reserve is spare rounds. Today's guns are the guide.

| Type | Mag | Reserve | Total |
| --- | --- | --- | --- |
| AR | 30 | 210 | 240 |
| SMG | 40 | 240 | 280 |
| Shotgun | 8 | 64 | 72 |
| LMG | 100 | 300 | 400 |
| Marksman | 15 (snipers 5) | 90 (snipers 30) | 105 (snipers 35) |
| Spray | 120 | 360 | 480 |
| Explosive (primary) | 1 | 8 | 9 |
| Hammer, Sword | none | none | none |
| Pistol | 12 (revolvers 6) | unlimited | unlimited |
| Explosive (secondary) | 1 | 4 | 5 |

## Tags (decided 2026-12-06; replaces the piercing column)
Instead of a Piercing stat, a gun can carry **tags** for special effects: piercing, incendiary, explosive, electric, and more later (cryo, acid, and so on). Most guns have no tags. Tags are not stats; they are special properties that change how a hit works. Open: can a gun carry more than one tag, and do tags stack with suppression?

## Reload rules (decided 2026-12-06, Helldivers style; not in code)
- **Magazine waste on every magazine gun.** Reserve ammo is counted in whole magazines. Reloading a partly full magazine throws away the rounds left in it.
- **Round-by-round reload** for guns that load shells one at a time (shotguns and similar). Each shell loads separately, you can stop mid-reload and fire, and nothing is wasted.
- Reserve in magazines at baseline: AR 7 mags (30 each), SMG 6 (40), LMG 3 (100), Marksman 6 (15), Pistol unlimited.

## Bolt action (decided 2026-12-06)
Bolt action belongs to sniper rifles only: each shot needs a bolt cycle, shots are slower and heavier. The Marksman line's entry rifles (Longview, Lancer) stay semi-auto.

## Grips and shields (decided 2026-12-06; not in code)
Weapons have a grip: one-handed or two-handed. Two-handed guns (rifles, shotguns, LMG, Hammer, snipers) are steadier and stronger. One-handed guns (pistols, machine pistols, SMGs, Arming Sword) aim faster and leave a hand free for a shield. Shields become a primary-slot weapon type, so shield-and-sword and shield-and-pistol builds exist. Open: how a shield blocks (frontal arc, durability, can you shoot while holding it) and which division carries the shields (Shock Trooper likely).

Shield rule (decided 2026-12-06): a held shield blocks bug hits from the front arc until its durability runs out, then recharges. You can fire a one-handed gun from behind it. Open: durability numbers, recharge time, and which division carries shields.

## Support weapons (decided 2026-12-06; not in code)
A third weapon tier with its own slot, separate from primary and secondary. It holds the heavy launchers and the Railgun: Rocket Launcher (Pike), later the Backpack Mortar, rail weapons, and similar. The Grenade Launcher (Thumper) stays a secondary. The "Explosive" primary and secondary types are replaced by this tier. The slot is open from level 1 and starts empty until a support weapon is researched (decided). Open: how backpack items such as the Reload Rig fit with it.

Support weapons that need a backpack (decided 2026-12-06): they drop with their own backpack, so the Reload Rig is not a separate unlock. The Pike comes with its rig. Open: whether the bundled backpack takes your backpack slot.

Rig rule (decided 2026-12-06, like Helldivers): a support weapon that needs a rig drops with its own rig as a separate pickup. You can wear a different backpack and still carry the weapon, but reloading needs the rig to be worn, by you or a teammate who reloads it for you. Without the rig the weapon fires its loaded rounds only.
