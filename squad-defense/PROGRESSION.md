# Leveling and unlocks (plan, not built yet)

A new player starts as a **Cadet** with a small starter kit and earns the rest by playing. This plan ties into two later milestones: persistent loadouts and the personal ship hub. Nothing here is built yet; it comes after the current rework, where support items move from scrap-built to called in.

## Goals

- A cadet's first missions are readable: few buttons, and every tool is understood before the next arrives.
- Every level brings something: a weapon, a support item, or a slot.
- Unlocks add **options, not raw power**. A level 20 Assault Rifle is the same rifle as a level 1 one, so mixed-level squads stay fair, and balance tables stay valid.
- Bots fill a squad at about the squad's level, so a cadet's bot squadmates don't carry the whole kit.

## Experience

| Source | XP |
| --- | --- |
| Objective completed (squad-wide) | 100 each |
| Extracted | +150 |
| Mission played, win or lose | 50 |
| Threat level reached | 10 per level |

Kills give no XP, so nobody steals kills or skips objectives to farm them.

A typical win is about 500 XP and a loss about 150 to 250. Each level needs 300 + 100 × level XP, so level 10 comes after roughly 15 to 20 missions and level 20 after about 50.

## Starter kit (level 1, Cadet)

Every class is open from the start, so a squad can always form. Each class starts with one main weapon and one secondary from its families:

| Class | Main | Secondary |
| --- | --- | --- |
| Assault | Assault Rifle | Magnum |
| Vanguard | LMG | Breaching Shotgun |
| Engineer | SMG | Sidearm |
| Combat Medic | Service Carbine | Sidearm |

The other weapons in each family unlock by level. A cadet also starts with:

- **Backup items:** one slot, holding Frag Grenade or Med Kit.
- **Support items** (called in): one slot, holding Supply Pod or Gun Sentry.

## Unlocks by level

| Level | Rank | Unlock |
| --- | --- | --- |
| 2 | Private | Ammo Pack |
| 3 | Private | **2nd support slot** · Anti-tank Mines |
| 4 | Private First Class | Battle Rifle (Assault) · Combat Shotgun (Engineer) |
| 5 | Lance Corporal | **2nd backup item slot** · Napalm Strike |
| 6 | Corporal | Marksman Rifle (Medic) · Flamethrower (Vanguard) |
| 7 | Corporal | Field Repair · Rocket Sentry |
| 8 | Sergeant | Grenade Launcher (Assault) · Machine Pistol (Engineer, Medic) |
| 9 | Sergeant | Rocket Launcher (Vanguard) · Tar Pit |
| 10 | Staff Sergeant | **3rd support slot** · Heavy Sentry Drop |
| 12 | Sergeant First Class | Flame Sentry |
| 14 | Master Sergeant | Called-in Rocket Launcher (any class) |
| 15 | First Sergeant | **Headhunter class** · Railgun (Headhunter) |
| 18 | Warrant Officer | Called-in Railgun (any class) |
| 20 | Lieutenant | **4th support slot** · first cosmetic set (ship hub) |

After 20, levels keep coming with cosmetics, ship-hub upgrades and titles, but no new gear.

**Armor gate.** Anti-armor tools arrive early: Anti-tank Mines at 3, a heavy (AP 3) main weapon for every class by level 6, Rocket Launcher at 9. A cadet's first armor answer is flanking, which is the lesson the armor system teaches.

## Matchmaking and bots

- Missions have a recommended level, and threat rules don't change with level. A cadet in a level 15 squad simply has fewer tools.
- Bots fill a squad at its median level and roll loadouts only from what that level has unlocked. The balance runner gets a `--level N` flag, so each stage of the curve can be tested (for example, "is level 1 winnable?").

## Where it lives in code (when built)

- `src/progression.js`: the XP formula, the level table above as data, and `unlockedAt(level)` returning allowed weapons, items, support items and slot counts.
- `validateLoadout(cls, loadout, level)`: rejects anything locked, so a server can enforce it.
- The player profile (level, XP, chosen loadouts) is plain JSON. In the browser prototype it lives in localStorage; later the server owns it. The simulation itself never reads the profile. It only gets an already-validated loadout, so determinism is unaffected.
- The ship hub milestone becomes the screen where the profile, unlocks and loadouts live.

## Open questions

1. **Unlock style.** Should unlocks come automatically at each level, as above? Or should levels give requisition points to spend in any order? The second gives players a choice but can lock cadets into weak builds.
2. **Class progression.** One shared level, or a level per class, so playing Medic unlocks Medic gear?
3. **Weapon mastery.** After unlocking a weapon, should using it earn mastery: attachments or cosmetics, but never more damage?
4. **Losing a mission.** Is partial XP on a loss right, or should a failed extraction keep only objective XP?
5. **Ranks.** Use military ranks as above, or a themed rank ladder for the setting?
