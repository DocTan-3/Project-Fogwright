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
