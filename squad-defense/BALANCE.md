# Balance report

300 all-bot missions, 4-player squads (one of each class), random loadouts, seeds `bal0`..`bal299`. Overall win rate **53%**.

End reasons: extracted 159, base destroyed 139, squad wiped out 2.

## Flags

- Vanguard main weapon: **Flamethrower** wins 61% vs **LMG** 44%.
- Combat Medic main weapon: **Marksman Rifle** wins 63% vs **Service Carbine** 43%.
- Devices: **Sentry Turret** wins 59% vs **Barricade** 44%.
- Difficulty does not hold across squad sizes: 4 players 55%, 8 players 80%, 12 players 60%.

## Loadout tables

Win rate is the mission win rate when that option is in the squad (bots play it, so it measures bot-played strength). Damage share is that player's part of the squad's total damage, devices included.

### Classes

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Engineer | 300 | 53% | 24% | 107 | 2.38 | 45 |
| Vanguard | 300 | 53% | 20% | 88 | 1.68 | 57 |
| Assault | 300 | 53% | 28% | 128 | 0.88 | 110 |
| Combat Medic | 300 | 53% | 27% | 129 | 0.80 | 63 |

### Assault main weapon

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Battle Rifle | 157 | 56% | 30% | 139 | 0.71 | 115 |
| Assault Rifle | 143 | 50% | 26% | 116 | 1.06 | 105 |

### Assault secondary

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Magnum | 159 | 58% | 29% | 134 | 0.77 | 95 |
| Grenade Launcher | 141 | 47% | 28% | 122 | 1.00 | 128 |

### Vanguard main weapon

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Flamethrower | 158 | 61% | 19% | 84 | 2.18 | 43 |
| LMG | 142 | 44% | 21% | 92 | 1.11 | 72 |

### Vanguard secondary

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Breaching Shotgun | 151 | 54% | 20% | 84 | 2.05 | 42 |
| Rocket Launcher | 149 | 52% | 21% | 91 | 1.30 | 71 |

### Engineer main weapon

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Combat Shotgun | 154 | 55% | 25% | 113 | 3.47 | 43 |
| SMG | 146 | 51% | 23% | 101 | 1.23 | 49 |

### Engineer secondary

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Sidearm | 160 | 55% | 25% | 108 | 2.24 | 44 |
| Machine Pistol | 140 | 51% | 24% | 106 | 2.54 | 47 |

### Combat Medic main weapon

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Marksman Rifle | 155 | 63% | 33% | 160 | 0.51 | 65 |
| Service Carbine | 145 | 43% | 21% | 96 | 1.11 | 60 |

### Combat Medic secondary

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Machine Pistol | 162 | 54% | 27% | 126 | 0.86 | 57 |
| Sidearm | 138 | 51% | 27% | 132 | 0.72 | 69 |

### Devices

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Sentry Turret | 605 | 59% | 27% | 121 | 1.41 | 65 |
| Tar Pit | 615 | 55% | 23% | 105 | 1.43 | 58 |
| Mine | 612 | 53% | 25% | 114 | 1.49 | 92 |
| Barricade | 568 | 44% | 25% | 112 | 1.40 | 59 |

### Backup items

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Ammo Pack | 797 | 54% | 25% | 113 | 1.49 | 60 |
| Frag Grenade | 791 | 53% | 25% | 114 | 1.51 | 78 |
| Med Kit | 812 | 52% | 25% | 113 | 1.31 | 68 |

### Stratagems

| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |
| --- | --- | --- | --- | --- | --- | --- |
| Supply Pod | 579 | 55% | 25% | 112 | 1.38 | 73 |
| Napalm Strike | 597 | 53% | 25% | 114 | 1.48 | 68 |
| Field Repair | 615 | 52% | 24% | 110 | 1.52 | 66 |
| Heavy Sentry Drop | 609 | 52% | 26% | 116 | 1.35 | 68 |

Per player per mission: 15.5 devices placed, 4.9 items used, 4.0 stratagems called.

## Headcount scaling

| Squad size | Missions | Win rate | Avg waves reached | Avg length | Avg extracted | ms per mission |
| --- | --- | --- | --- | --- | --- | --- |
| 4 | 40 | 55% | 8.0 | 6.3 min | 2.2 | 295 |
| 8 | 40 | 80% | 7.9 | 6.4 min | 5.3 | 646 |
| 12 | 40 | 60% | 7.9 | 6.2 min | 4.8 | 1113 |

_Run time 168 s._