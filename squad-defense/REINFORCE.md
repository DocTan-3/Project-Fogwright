# Reinforce and revive (decided by Doc, 2026-12-07)

- Hit to 0 HP: downed for 15 s. A teammate presses E beside them and stays 3 s: revived at 30% HP (Second Chance: 60%, first revive faster). Heron drone still revives downed players only.
- Killing blow that takes HP below -150% of max HP: gib death (heavy gibs), no revive window.
- Timed out or gibbed: only a reinforcement beacon helps. Reinforce is a fixed white wedge in the Q ring (strat slot 7 on the wire), shown only while a teammate is dead and the squad has reinforcements. Throw range 16 tiles.
- Beacon flight 0.8 s, lock 3 s, warning 2 s, then the pod hits: 500 damage, armor pierce 5, 2 tile radius, hurts bugs, players and devices alike, noise 40 tiles. The player lands AFTER the damage (podImpact(state, b, deliver) runs the delivery after the hit). One squad reinforcement per landed pod, no cooldown. Longest-dead player returns first.
- Bots revive downed mates and throw beacons when calm and clear of friends.
- Not done: other pod deliveries (outpost turrets, sentry drops) are not on this branch; use podImpact with a deliver callback when they land.
