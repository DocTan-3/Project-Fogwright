# Deployment system (Mission Table)

Flow: ship hub, Mission Table, galaxy, planet, chain of 2-3 missions, difficulty (5 levels), Launch.

- `src/galaxy.js`: galaxies, High Command orders, scanned planets (seeded), site report, reward bonus, campaign progress. Pure; tests in `test/galaxy.test.js`.
- `client/deploy.js`: the Mission Table screen (one canvas). `client/planetart.js`: procedural planets, galaxies and icons.
- Campaign progress is stored under its own localStorage key (`squad-defense-campaign-v1`), apart from the profile.

Rules (Doc Tan, 2026-12-08):
- Orders open galaxies; free choice covers open galaxies only. Only campaign planets remember progress; scanned planets are fresh.
- Scan: 15 s cooldown, no cost. Listing open multiplayer sessions needs an always-on directory: not built.
- The planet seed drives the real map: mission seed is `<planet seed>:<step>`, the planet's biomes are passed to the map generator (`biomeOnly`), and the site report is read from that same map.
- Campaign planets show every feature (confirmed). Scanned planets show common features (probable); rare ones (fire vents, brood mouth, crash site) need Bridge Mk III.
- Rewards: x(1 + 0/15/35/60/100%) by difficulty, +25% more on the last mission of a cleared chain. These numbers are proposals.
- Not done: online co-op launch from the Mission Table (host picks), open-session list, hold-the-base map report, caves/geysers as map features (the game has fire vents and mud flats, not caves).
