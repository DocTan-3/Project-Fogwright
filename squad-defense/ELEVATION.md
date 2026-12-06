# Elevation in Squad Defense: design exploration

Status: draft for Doc Tan. Design only, no game code changed. Bugs are the only faction. Items marked **(guess)** are my estimates, not decided or measured.

## 1. Where the code is today

Elevation already half exists, as terrain with no rules attached.

- `src/opmap.js` builds a height level (0 to 3) per tile from two octaves of noise. Each tile next to lower ground becomes a cliff (ROCK), except a hashed 16% in 4x4 blocks, which stay open and act as ramps. Places like the drop zone are flattened. A test checks that no open tile touches lower ground without rock or a ramp.
- `client/terrain.js` already draws plateaus with a dark south ledge face and a lit north rim, so the look is mostly there.
- `heightAt()` in `src/map.js` is a hook that nothing calls (README open question 6).
- Every rule treats a cliff as rock: movement, bullets (`sim.js` ~1025), `lineOfSight` (`sim.js` ~250), `clearLine` in `vision.js`, and the bug flow field in `pathing.js`. Height is ignored everywhere.

So the question is not "add a third dimension" but "which of the existing rock rules should a cliff stop obeying".

## 2. Decided so far (Doc Tan)

- Lead idea: from a ledge you fire down at ground bugs. Only ranged bugs can hit back. Others must path around to a ramp.
- Ground soldiers **can** shoot up at a ledge, with a big penalty.
- No jumping, no dropping off a ledge. Ramps are the only way between levels, both directions. Spacebar is kept for mobility backpacks.
- Future, not planned now: aerial division or temporary air support.

## 3. Three approaches

### A. Ledge fire (recommended)
Cliffs stay impassable for walking but stop blocking fire and sight when the height profile allows it.

**The rule.** Keep `tiles` as is and add a `map.cliff` mask marking cliff tiles (a new tile value would be wrongly passable in `pathing.js`, which only blocks tile value 1). A line between two points is *fire-clear* if every solid tile on it is a cliff tile and no tile on it is higher than both end points. Outcrops, ruins and walls block as before. Same-level shots over a lower pit also work, since the pit is below both ends.

**Numbers (guess):**
- Fire down: no penalty, +10% view range from the ledge.
- Fire up by a ground soldier: range x0.6, spread x1.8, no aim-assist help.
- Spitters (range 6) hit a ledge at range x0.8 and do not need the penalty, because acid lobs. They are the only bug that punishes camping, as you suggested.
- Bugs have no sight sense (they aggro at 1.4 to 3 tiles), so a ledge is a hiding place from patrols too.

**Two checks, not one.** Today one `lineOfSight` answers both "can I see or shoot it" and "can I walk straight at it". After this change, melee and swarm bugs must use the old walk check (rock only), or they will see a player across a cliff and push into the wall. Ranged bugs, player fire, vision and sentries use the new fire-clear check.

**Bullets.** A bullet stores the level it was fired from. If the aim point is on a higher level and the line is fire-clear, the bullet takes that level so it can cross the cliff (the up-fire case). It stops on a cliff tile higher than its level. Deterministic, one integer per bullet.

**Bug pathing.** Nothing new is needed for correctness: the flow field already treats cliffs as walls and sends bugs through ramps, and `computeFlowTo` already exists for flow toward players. The real changes are:
1. Melee aggro uses the walk check (above).
2. A bug that cannot reach its target should go to the ramp, not hug the cliff foot. Use a flow field toward players, recomputed about once a second per squad, not every tick **(guess: about 15,600 tiles, a few ms; to be measured)**.
3. Expect clumping at the ramp. That is the point (a chokepoint kill zone), but it makes the ramp the main balance lever.

**Anti-camping (guess).** The spawn director adds a few extra spitters, and patrols that route to the ramp, if a squad stays on a plateau for a long time. Heat already rises with time, so this may not be needed.

### B. Soft high ground (cheap alternative)
Cliffs keep blocking shots and sight exactly as now. Standing on a higher level only gives +range and +view range. No changes to bullets or pathing, only a `heightAt` read in vision and weapon range. Low risk, but it does not give you the "fire down at bugs that cannot reach me" moment, and it barely changes play.

### C. Continuous height and arcing shots (not recommended)
Real height values, bullets as arcs, shadows cast by height. It fights the tile grid, costs sim time on 20 Hz, and fine height differences are unreadable on a phone.

**Recommendation:** A. It is the smallest change that creates the moment you described. It could ship in two steps: B's rules first (an hour of work), then A's fire-clear check.

## 4. How it plays

**Stealth.** A ledge overlooking a patrol or a nest field is a sniping post. Suppressed guns from the divisions doc fit it: shooting down is quiet and safe, and bugs only react to noise. Walking is noisy as before. Taking a ramp is the exposed part.

**All-in.** Hold a plateau with one ramp: sentries and gunfire cover the ramp, spitters are the threat. A plateau with several ramps is a fort that can be flanked.

**Noise and alarm (guess).** Shots from a ledge carry normally. No special sound rules, to keep the noise system simple.

**Mission layouts (guess):**
- Overwatch plateau beside a nest field.
- Uplink on a plateau with 1 or 2 ramps, defended against spitters.
- Extraction zone stays on open ground for the ship drop, unless you want a plateau extraction as a harder variant.
- Static spawns can sit below a ledge, so a stealth squad can shoot them without crossing the ground.

**Ramps need to be designed, not hashed.** The current 16% hash gives ramps at random 4-tile gaps. For A, place 1 to 3 ramps per plateau, at least 2 for any plateau with an objective, so no fortress is a dead end for bugs or players.

## 5. Costs

- **Sim (20 Hz, deterministic):** `lineOfSight` and `clearLine` get one extra array lookup per sample (every half tile). Bullets add one integer. Heights are integers, so determinism is unaffected. The one real cost is the flow field toward players (see above), to measure.
- **Client:** the fog and vision raycast must use the same fire-clear rule as the sim, or players see through cliffs that bugs cannot, or the reverse. Terrain drawing already supports levels.
- **Bots (`bots.js`):** friendly-fire checks use the same line test, so they must switch to the fire-clear check. Careful and Guardian bots could prefer ledges **(guess)**. Hothead bots must not run down a ramp alone. Bots need to path to ramps, which their `distanceTo` already does.
- **Tests:** add cliffs to `map.test.js` and `ops.test.js` (fire-clear in both directions, melee does not target across a cliff, every plateau has a ramp).

## 6. Phone readability

- Show a plateau by color tone per level (already drawn) plus a strong cliff edge. Ramps need an obvious look: lighter tone and chevrons pointing uphill.
- On touch, firing up must show its penalty: a shorter, wider aim cone. Do not rely on small numbers.
- Do not draw drop shadows from height at small scale; the south ledge face is enough.
- The minimap already shades by level.

## 7. Future: air units and mobility backpacks

Give each entity a `level` (integer). Walking units stay on a plateau level. A flying unit or a jump backpack could ignore the cliff mask for movement, and the fire-clear rule already compares levels, so air support has a place to plug in. Nothing is planned beyond this.

## 8. Open questions

1. Should spitters need the ramp too, or always hit ledges within 6 tiles (current plan)?
2. Should patrols ever stand on plateaus, or only on open ground?
3. Do sentry and support-call beacons work on a plateau (needs the beacon to land on a non-cliff tile)? Likely yes.
4. How many levels per map (now 4)? Fewer might read better on a phone.
5. Is a plateau extraction a harder variant, or too punishing?
6. Do you want a throwaway prototype of the fire-clear rule in the existing tests to measure flow-field cost before committing?
