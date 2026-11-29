## The last ship out of Farhallow: a two-masted coastal trader of the far coast, about 16 m on deck, built the way such a
## ship is built (docs: the Fogwright rule, real construction, richly detailed). In 10 cm voxels for the hull and 5 cm for
## the fittings:
##   - a carvel hull of planks laid edge to edge in strakes, each strake a plank's height with a dark caulked seam above
##     it and butt joints staggered along it; tarred below the waterline with a band of weed at the water, two heavy wales
##     standing proud along the sides, a painted strake under the cap rail, scuppers at the deck;
##   - bulwarks to the waist with stanchions inside and a cap rail over them, an entry port cut in the side where the
##     gangplank comes aboard, with a step down inside;
##   - a raised stern castle with a carved rail, a transom with three framed windows and a stern lantern, the rudder
##     hung on the stern post, the name board;
##   - a bow with its stem post and a gull figurehead, catheads and an anchor hung ready, hawse holes, the bowsprit
##     with a furled jib;
##   - a deck of fore-and-aft planks with caulked seams, the main hatch with a raised coaming and a grating, a capstan,
##     fife rails round the masts with belaying pins, the tiller on the stern castle, a ladder up to it;
##   - two masts, octagonal and tapering, with iron hoops, a fighting top on each and a topmast over it, two yards each
##     with the sail furled along it and tied with gaskets; shrouds from deadeyes on the chain plates to the tops with
##     ratlines across them, stays, halyards; cargo lashed by the bulwarks: barrels, crates, coiled rope.
## The contract the village and the prologue rely on: the node is "LastShip" with meta deck_y; the deck's walking surface
## is at `top`; the entry port spans x -0.8..0.2 on the -z side; a child "Gangplank" reaches the pier at height DECK.
class_name ShipKit
extends RefCounted

const L := 16.0
const BEAM := 4.6
const DEPTH := 3.2
const DECK_Y := 2.4
const PORT := [-0.8, 0.2]            # the entry port in the side (x, the ship's frame), on the -z (pier) side
const STERN_T := 0.22                # the stern castle runs from the stern to here (fraction of the length)

static func half(t: float, h: float) -> float:   # the hull's half breadth at t along (0 stern, 1 bow), h up (0 keel, 1 rail)
	var along := pow(sin(PI * clampf(t * 0.92 + 0.04, 0, 1)), 0.6) * (1.0 - 0.35 * pow(t, 3))
	return BEAM * 0.5 * along * (0.35 + 0.65 * sqrt(h))

static func top() -> float: return (int(DECK_Y / 0.1) - 10 + 1) * 0.1

static func build(pier_deck: float) -> Node3D:
	var C := VoxelProps.C
	var hull := VBox.new(0.1)
	var fit := VBox.new(0.05)
	var nl := int(L / 0.1); var nh := int(DEPTH / 0.1)
	var tar_d: Color = C.tar_d; var tar: Color = C.tar; var oak: Color = C.oak; var oak_d: Color = C.oak_d
	var plank := Color8(112, 86, 62); var plank_d := Color8(96, 72, 52); var seam := Color8(44, 36, 30)
	var weed := Color8(58, 70, 52); var paint := Color8(74, 102, 112); var paint_l := Color8(190, 168, 110)
	var deck_c := Color8(170, 146, 112); var deck_d := Color8(146, 124, 94)
	var dj := int(DECK_Y / 0.1) - 10                       # the deck's voxel row
	var water_j := 0                                       # y = 0 is the sea
	# ---- the hull: strakes of planks, each column filled across to its neighbours so there are no gaps
	var zs := []
	for i in nl + 1:
		var col := []
		for j in nh + 1: col.append(int(round(half(float(i) / nl, float(j) / nh) / 0.1)))
		zs.append(col)
	for i in nl:
		var t := float(i) / nl; var x := i - nl / 2
		var rise := int(0.6 * pow(absf(t - 0.45) * 2.0, 3) / 0.1)
		for j in nh + 1:
			var y := j + rise - 10
			var z: int = zs[i][j]
			var zlo: int = z
			if j > 0: zlo = mini(zlo, zs[i][j - 1] + 1)
			if i > 0: zlo = mini(zlo, zs[i - 1][j])
			if i < nl - 1: zlo = mini(zlo, zs[i + 1][j])
			zlo = mini(zlo, z)
			var strake := j / 2; var butt := (i + strake * 23) % 24 == 0
			var c: Color
			if y < water_j - 1: c = tar_d
			elif y <= water_j + 1: c = weed if (hash(Vector2i(i, j)) % 3) else tar_d
			elif j % 2 == 1: c = seam if (i % 3) else plank_d   # the caulked seam over each strake
			else: c = plank if (hash(Vector2i(i / 6, strake)) % 3) else plank_d
			if butt and y > water_j + 1: c = seam
			# the painted strake under the rail, and the wales standing proud
			var above := y - dj
			var wale := (y == dj - 9 or y == dj - 8 or y == dj - 3 or y == dj - 2)
			if above >= 4 and above <= 5: c = paint
			if above == 6: c = paint_l
			if wale: c = oak_d
			for s in [-1, 1]:
				# the entry port: no bulwark above the deck in the gap, on the pier side
				if s < 0 and above >= 1 and x * 0.1 >= PORT[0] and x * 0.1 <= PORT[1] and t >= STERN_T: continue
				for zz in range(zlo, z + 1): hull.put(Vector3i(x, y, s * zz), c, 0.03, 9)
				if above >= 1 and y < nh + rise - 10:   # inside the bulwark: its lining of plain boards, a stanchion every 1.2 m
					hull.put(Vector3i(x, y, s * (zlo - 1)), C.board_d if y % 2 else C.board, 0.03)
					if i % 12 == 0: hull.put(Vector3i(x, y, s * (zlo - 2)), oak_d, 0.03)
				if wale: hull.put(Vector3i(x, y, s * (z + 1)), oak_d, 0.03)
			# scuppers: little drains at the deck, dark
			if above == 1 and i % 15 == 7 and t > 0.25 and t < 0.9:
				for s in [-1, 1]: hull.put(Vector3i(x, y, s * z), seam)
		# ---- the deck, fore-and-aft planks with caulked seams; the stern castle's deck a storey up
		var db := int(round(half(t, DECK_Y / DEPTH) / 0.1))
		for k in range(-db + 1, db):
			var dc := deck_c if (k % 3 != 0) else deck_d
			if k % 3 == 0 and (i + absi(k) * 7) % 32 == 0: dc = seam   # a butt joint now and then along a seam
			hull.put(Vector3i(x, dj, k), dc, 0.03)
			if t < STERN_T: hull.put(Vector3i(x, dj + 10, k), dc, 0.03)
		# ---- the cap rail: a lighter board along the top of the bulwark, wider than it
		var top_j := nh + rise - 10
		for s in [-1, 1]:
			if s < 0 and x * 0.1 >= PORT[0] and x * 0.1 <= PORT[1] and t >= STERN_T: continue
			var zt: int = zs[i][nh]
			hull.put(Vector3i(x, top_j + 1, s * zt), oak, 0.03); hull.put(Vector3i(x, top_j + 1, s * (zt - 1)), oak, 0.03)
			# the stern castle's rail: turned balusters under a rail
			if t < STERN_T:
				for y in range(top_j + 2, top_j + 8):
					if i % 4 == 0 or y == top_j + 7: hull.put(Vector3i(x, y, s * (zt - 1)), oak_d if y == top_j + 7 else oak, 0.03)
	# ---- the stern castle: its forward wall with a door and a ladder up, the transom aft with windows
	var sx := int(STERN_T * nl) - nl / 2
	var sdb := int(round(half(STERN_T, DECK_Y / DEPTH) / 0.1)) - 1
	for k in range(-sdb, sdb + 1):
		for y in range(dj + 1, dj + 10):
			if absi(k) < 4 and y < dj + 9: continue           # the door
			hull.put(Vector3i(sx, y, k), C.board if (k % 4) else C.board_d, 0.03)
	for k in range(-4, 5): hull.put(Vector3i(sx, dj + 9, k), oak_d)   # the lintel
	for y in range(dj + 1, dj + 9): hull.put(Vector3i(sx + 1, y, -4), oak_d); hull.put(Vector3i(sx + 1, y, 4), oak_d)
	# the ladder up to the stern castle, against its wall to starboard of the door: rails and rungs
	for y in range(dj + 1, dj + 11):
		fit.put(Vector3i(sx * 2 + 3, y * 2, 14), oak_d); fit.put(Vector3i(sx * 2 + 3, y * 2, 22), oak_d)
		fit.put(Vector3i(sx * 2 + 3, y * 2 + 1, 14), oak_d); fit.put(Vector3i(sx * 2 + 3, y * 2 + 1, 22), oak_d)
		if y % 2 == 0: for k in range(15, 22): fit.put(Vector3i(sx * 2 + 3, y * 2, k), oak)
	# the transom: flat stern planking with three framed windows, the name board under them
	var tx := -nl / 2
	var glass := Color8(214, 176, 96)
	for k in range(-14, 15):
		for y in range(dj + 2, dj + 9):
			var win := (absi(k) <= 2 or absi(k - 8) <= 2 or absi(k + 8) <= 2) and y >= dj + 4 and y <= dj + 7
			var frame := win and (y == dj + 4 or y == dj + 7 or absi(k) == 2 or absi(k - 8) == 2 or absi(k + 8) == 2)
			hull.put(Vector3i(tx - 1, y, k), oak_d if frame else (glass if win else (C.board_d if y % 2 else C.board)), 0.0 if win and not frame else 0.03)
		hull.put(Vector3i(tx - 1, dj + 2, k), paint_l); hull.put(Vector3i(tx - 1, dj + 1, k), paint)   # the name board
	# the rudder on the stern post: a tall blade from below the water to the stern castle, with its iron pintles
	for y in range(-9, dj + 2):
		for k in [-1, 0]:
			hull.put(Vector3i(tx - 2, y, k), oak_d if y > 0 else tar_d)
			if y < 4: hull.put(Vector3i(tx - 3, y, k), oak_d if y > 0 else tar_d); hull.put(Vector3i(tx - 4, y, k), oak_d if y > 0 else tar_d)
		if y % 6 == 0: hull.put(Vector3i(tx - 2, y, 1), C.iron); hull.put(Vector3i(tx - 2, y, -2), C.iron)
	# ---- the bow: the stem rising over the rail, a gull for a figurehead, catheads and the anchor
	var bx := nl / 2 - 1
	var bow_rise := int(0.6 * pow(0.55 * 2.0, 3) / 0.1)
	for y in range(0, nh + 2):   # the stem post, the full height of the bow, doubled where the figurehead sits on it
		hull.put(Vector3i(bx + 1, y + bow_rise - 10, 0), oak_d)
		if y > nh - 12: hull.put(Vector3i(bx + 2, y + bow_rise - 10, 0), oak_d)
	var fy := DECK_Y + 0.05   # the figurehead: under the bowsprit, on the stem's face
	var gull := Color8(214, 210, 198)
	fit.blob(Vector3(L * 0.5 + 0.35, fy - 0.35, 0), Vector3(0.22, 0.14, 0.12), gull)
	fit.blob(Vector3(L * 0.5 + 0.57, fy - 0.25, 0), Vector3(0.09, 0.08, 0.07), gull)
	fit.box(Vector3(L * 0.5 + 0.65, fy - 0.27, -0.02), Vector3(L * 0.5 + 0.76, fy - 0.24, 0.02), Color8(200, 150, 60))
	for s in [-1, 1]:   # the gull's wings, spread back along the bow
		fit.beam(Vector3(L * 0.5 + 0.35, fy - 0.3, s * 0.1), Vector3(L * 0.5 - 0.1, fy - 0.12, s * 0.5), 0.07, gull)
	for s in [-1, 1]:   # catheads, the anchor hung from the starboard one, hawse holes for the cable
		var cz: float = s * (half(0.9, 1.0) + 0.1)
		fit.box(Vector3(L * 0.4 - 0.1, top() + 0.6, cz - 0.08 * s), Vector3(L * 0.4 + 0.1, top() + 0.75, cz + 0.35 * s), oak_d)
		hull.put(Vector3i(int(L * 0.43 / 0.1), dj - 3, s * (int(round(half(0.93, 0.6) / 0.1)) + 0)), seam)
		hull.put(Vector3i(int(L * 0.43 / 0.1) + 1, dj - 3, s * (int(round(half(0.93, 0.6) / 0.1)) + 0)), seam)
	var az := half(0.9, 1.0) + 0.42
	var iron: Color = C.iron; var iron_l: Color = C.iron_l
	fit.box(Vector3(L * 0.4 - 0.03, top() - 1.1, az - 0.03), Vector3(L * 0.4 + 0.03, top() + 0.6, az + 0.03), iron)       # the shank
	fit.box(Vector3(L * 0.4 - 0.3, top() + 0.35, az - 0.04), Vector3(L * 0.4 + 0.3, top() + 0.42, az + 0.04), oak_d)      # the stock
	fit.beam(Vector3(L * 0.4, top() - 1.1, az), Vector3(L * 0.4 - 0.35, top() - 0.75, az), 0.06, iron)                  # the arms
	fit.beam(Vector3(L * 0.4, top() - 1.1, az), Vector3(L * 0.4 + 0.35, top() - 0.75, az), 0.06, iron)
	fit.box(Vector3(L * 0.4 - 0.42, top() - 0.8, az - 0.06), Vector3(L * 0.4 - 0.3, top() - 0.7, az + 0.06), iron_l)     # the flukes
	fit.box(Vector3(L * 0.4 + 0.3, top() - 0.8, az - 0.06), Vector3(L * 0.4 + 0.42, top() - 0.7, az + 0.06), iron_l)
	# the bowsprit and its jib boom, the jib furled along it
	fit.box(Vector3(L * 0.45, DECK_Y + 0.38, -0.1), Vector3(L * 0.45 + 3.2, DECK_Y + 0.58, 0.1), oak)
	fit.box(Vector3(L * 0.45 + 3.0, DECK_Y + 0.5, -0.05), Vector3(L * 0.45 + 4.6, DECK_Y + 0.62, 0.05), oak)
	for k in 10: fit.blob(Vector3(L * 0.45 + 0.6 + k * 0.32, DECK_Y + 0.72, 0), Vector3(0.18, 0.12, 0.13), C.linen)
	# ---- on deck: the main hatch, a capstan, fife rails with belaying pins round the masts, the tiller aft
	var tp := top()
	for x in range(-8, 9):
		for z in range(-11, 12):
			var edge := absi(x) == 8 or absi(z) == 11
			if edge: fit.put(Vector3i(28 + x, int(tp / 0.05), z), oak_d); fit.put(Vector3i(28 + x, int(tp / 0.05) + 1, z), oak_d)
			elif x % 2 == 0 or z % 2 == 0: fit.put(Vector3i(28 + x, int(tp / 0.05), z), oak)   # the grating
	var cap_x := 6.6   # the capstan, forward of the foremast: drum, whelps, a head with holes for the bars
	fit.blob(Vector3(cap_x, tp + 0.35, 0), Vector3(0.28, 0.35, 0.28), oak)
	fit.box(Vector3(cap_x - 0.36, tp + 0.68, -0.36), Vector3(cap_x + 0.36, tp + 0.82, 0.36), oak_d)
	for k in 4:
		var a := k * PI * 0.5
		fit.beam(Vector3(cap_x, tp + 0.75, 0), Vector3(cap_x + cos(a) * 0.9, tp + 0.78, sin(a) * 0.9), 0.06, oak)
	for mx in [-1.5, 3.5]:
		for s in [-1, 1]:
			# a fife rail: two turned posts and the rail across them, the belaying pins through it
			for px in [mx - 0.45, mx + 0.45]: fit.box(Vector3(px - 0.04, tp, s * 0.55 - 0.04), Vector3(px + 0.04, tp + 0.7, s * 0.55 + 0.04), oak_d)
			fit.box(Vector3(mx - 0.52, tp + 0.66, s * 0.55 - 0.05), Vector3(mx + 0.52, tp + 0.74, s * 0.55 + 0.05), oak)
			for p in 5: fit.box(Vector3(mx - 0.3 + p * 0.15 - 0.015, tp + 0.5, s * 0.55 - 0.015), Vector3(mx - 0.3 + p * 0.15 + 0.015, tp + 0.9, s * 0.55 + 0.015), Color8(170, 140, 100))
	var stern_top := tp + 1.0
	fit.beam(Vector3(-L * 0.47, stern_top + 0.9, 0), Vector3(-L * 0.36, stern_top + 0.75, 0), 0.09, oak)   # the tiller
	fit.box(Vector3(-L * 0.47 - 0.1, stern_top, -0.1), Vector3(-L * 0.47 + 0.1, stern_top + 0.9, 0.1), oak_d)
	# cargo lashed by the bulwarks: barrels, crates, coiled rope (clear of the walking middle of the deck)
	for c in [[1.5, 1.75, "barrel"], [2.1, 1.7, "barrel"], [5.0, -1.6, "crate"], [-2.6, 1.6, "crate"], [5.6, 1.5, "coil"], [-0.2, 1.75, "coil"], [-2.8, -1.65, "coil"]]:
		var x: float = c[0]; var z: float = c[1]
		match c[2]:
			"barrel":
				for y in 15:
					var r := 0.19 + 0.03 * sin(PI * y / 14.0)
					for a in 20:
						var p := Vector3(x + cos(a * TAU / 20) * r, tp + y * 0.05, z + sin(a * TAU / 20) * r)
						fit.box(p, p + Vector3.ONE * 0.05, C.iron if y in [2, 12] else (C.board if a % 3 else C.board_d), 0.03)
			"crate":
				fit.box(Vector3(x - 0.35, tp, z - 0.3), Vector3(x + 0.35, tp + 0.55, z + 0.3), C.board)
				fit.box(Vector3(x - 0.36, tp + 0.24, z - 0.31), Vector3(x + 0.36, tp + 0.3, z + 0.31), C.board_d)
			"coil":
				for a in 28:
					var r := 0.12 + 0.12 * fmod(a / 9.0, 1.0)
					var p := Vector3(x + cos(a * TAU / 9.0) * r, tp + 0.05 * (a / 9), z + sin(a * TAU / 9.0) * r)
					fit.box(p, p + Vector3.ONE * 0.05, C.rope)
	# ---- the masts: octagonal, tapering, iron hoops; a top on each, the topmast over it, the yards
	for mx in [-1.5, 3.5]:
		var hgt := 11.0
		for y in int(hgt / 0.05):
			var yy := tp - 0.9 + y * 0.05; var r := lerpf(0.16, 0.1, float(y) / (hgt / 0.05))
			if yy > tp + 7.0: r = lerpf(0.09, 0.06, (yy - tp - 7.0) / 4.0)
			var hoop := y % 30 == 0 and yy < tp + 6.5
			for a in 8:
				var p := Vector3(mx + cos(a * TAU / 8.0) * r, yy, sin(a * TAU / 8.0) * r)
				fit.put(Vector3i(int(floor(p.x / 0.05)), int(floor(p.y / 0.05)), int(floor(p.z / 0.05))), iron if hoop else Color8(120, 92, 64), 0.03)
			if r > 0.12:   # the mast is solid
				fit.box(Vector3(mx - r * 0.7, yy, -r * 0.7), Vector3(mx + r * 0.7, yy + 0.05, r * 0.7), Color8(120, 92, 64), 0.03)
		# the top: a platform with a rim, on its trestle trees
		var ty := tp + 7.0
		fit.box(Vector3(mx - 0.6, ty, -0.7), Vector3(mx + 0.6, ty + 0.08, 0.7), oak)
		fit.box(Vector3(mx - 0.62, ty + 0.08, -0.72), Vector3(mx + 0.62, ty + 0.14, 0.72), oak_d)
		for s in [-1, 1]: fit.box(Vector3(mx - 0.1, ty - 0.12, s * 0.7 - 0.05), Vector3(mx + 0.1, ty, s * 0.7 + 0.05), oak_d)
		# two yards, each with its sail furled along it in a roll, tied every 0.6 m with a gasket
		for yy in [tp + 4.0, tp + 9.0]:
			var half_y := 3.0 if yy < ty else 2.2
			fit.box(Vector3(mx - 0.06, yy, -half_y), Vector3(mx + 0.06, yy + 0.12, half_y), oak_d)
			for k in int(half_y * 2.0 / 0.25):
				var z := -half_y + 0.2 + k * 0.25
				var fat := 0.13 + 0.05 * sin(PI * float(k) / (half_y * 8.0))
				fit.blob(Vector3(mx + 0.06, yy - 0.08, z), Vector3(fat, fat * 1.1, 0.16), C.linen if (k % 5) else Color8(186, 176, 152), 0.05)
				if k % 3 == 1: fit.box(Vector3(mx - 0.14, yy - 0.25, z - 0.03), Vector3(mx + 0.24, yy + 0.1, z + 0.03), C.rope)
	# chain plates and deadeyes outside the hull at each mast, where the shrouds come down
	var dead := []   # world points of the deadeyes, for the rigging
	for mx in [-1.5, 3.5]:
		for s in [-1, 1]:
			for k in 3:
				var x: float = mx - 0.5 + k * 0.5
				var zz: float = s * (half((x + L * 0.5) / L, 1.0) + 0.12)
				fit.box(Vector3(x - 0.04, tp - 0.9, zz - 0.03), Vector3(x + 0.04, tp + 0.5, zz + 0.03), iron)
				fit.blob(Vector3(x, tp + 0.62, zz), Vector3(0.08, 0.1, 0.05), oak_d)
				dead.append([Vector3(x, tp + 0.7, zz), mx])
	# ---- the meshes
	var root := hull.node(Vector3.ZERO, "LastShip")
	var fm := fit.node(Vector3.ZERO, "Fittings"); root.add_child(fm)
	# the stern lantern and a lantern at the mainmast: lit
	var lan := VBox.new(0.025)
	lan.box(Vector3(-0.1, 0, -0.1), Vector3(0.1, 0.03, 0.1), iron); lan.box(Vector3(-0.1, 0.28, -0.1), Vector3(0.1, 0.31, 0.1), iron)
	for s in [Vector2(-1, -1), Vector2(-1, 1), Vector2(1, -1), Vector2(1, 1)]: lan.box(Vector3(s.x * 0.1 - 0.012, 0, s.y * 0.1 - 0.012), Vector3(s.x * 0.1 + 0.012, 0.31, s.y * 0.1 + 0.012), iron)
	lan.blob(Vector3(0, 0.36, 0), Vector3(0.06, 0.05, 0.06), iron)
	for at in [Vector3(-L * 0.5 - 0.05, stern_top + 1.0, 0), Vector3(-1.5, tp + 2.4, 0.2)]:
		var ln := lan.node(Vector3.ZERO, "Lantern"); root.add_child(ln); ln.position = at
		var f := VoxelProps.flame(0.08, true); ln.add_child(f); f.position = Vector3(0, 0.06, 0)
	if true:   # its iron bracket on the taffrail
		var lantern_post := VBox.new(0.05)
		lantern_post.box(Vector3(-L * 0.5 - 0.06, stern_top, -0.04), Vector3(-L * 0.5 + 0.02, stern_top + 1.05, 0.04), iron)
		root.add_child(lantern_post.node(Vector3.ZERO, "LanternPost"))
	# the rigging (rope: lines): shrouds to the tops with ratlines, stays fore and aft, halyards to the yards
	var rope := ImmediateMesh.new(); rope.surface_begin(Mesh.PRIMITIVE_LINES)
	var ln_ := func(a: Vector3, b: Vector3): rope.surface_add_vertex(a); rope.surface_add_vertex(b)
	for d in dead:
		var a: Vector3 = d[0]; var mx: float = d[1]
		var b := Vector3(mx, tp + 7.0, signf(a.z) * 0.6)
		ln_.call(a, b)
	for mx in [-1.5, 3.5]:   # ratlines: the rungs across each side's shrouds, every 38 cm
		for s in [-1, 1]:
			var a0 := Vector3(mx - 0.5, tp + 0.7, s * (half((mx - 0.5 + L * 0.5) / L, 1.0) + 0.12)); var a2 := Vector3(mx + 0.5, tp + 0.7, s * (half((mx + 0.5 + L * 0.5) / L, 1.0) + 0.12))
			var b := Vector3(mx, tp + 7.0, s * 0.6)
			for r in range(1, 17):
				var u := r / 17.0
				ln_.call(a0.lerp(b, u), a2.lerp(b, u))
		ln_.call(Vector3(mx, tp + 10.8, 0), Vector3(mx, tp + 9.1, 0)); ln_.call(Vector3(mx + 0.1, tp + 7.2, 0), Vector3(mx + 0.1, tp + 4.1, 0))   # halyards
		for s in [-1, 1]:   # the braces from the yard arms aft
			ln_.call(Vector3(mx, tp + 4.05, s * 3.0), Vector3(mx - 3.0, tp + 0.9, s * 1.9))
			ln_.call(Vector3(mx, tp + 9.05, s * 2.2), Vector3(mx - 3.0, tp + 7.0, s * 0.6))
	ln_.call(Vector3(3.5, tp + 10.8, 0), Vector3(L * 0.45 + 4.5, DECK_Y + 0.6, 0))   # the fore stays to the jib boom
	ln_.call(Vector3(3.5, tp + 7.1, 0), Vector3(L * 0.45 + 3.1, DECK_Y + 0.55, 0))
	ln_.call(Vector3(-1.5, tp + 10.8, 0), Vector3(3.5, tp + 10.8, 0)); ln_.call(Vector3(-1.5, tp + 7.1, 0), Vector3(3.5, tp + 4.6, 0))
	ln_.call(Vector3(-1.5, tp + 10.6, 0), Vector3(-L * 0.47, stern_top + 1.1, 0))   # the backstay to the stern
	rope.surface_end()
	var rm := MeshInstance3D.new(); rm.name = "Rigging"; rm.mesh = rope
	var rmat := StandardMaterial3D.new(); rmat.albedo_color = Color8(60, 52, 44); rmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rm.material_override = rmat; root.add_child(rm)
	# ---- collision: the hull as a box under the deck, the stern castle's deck, the bulwarks (in at the entry port), the
	# ladder as a ramp you can walk up beside it, the hatch's coaming low enough to step over
	var sb := StaticBody3D.new(); sb.name = "ShipBody"; root.add_child(sb)
	var tpp := top()
	for hb in [[Vector3(0, tpp - 1.0, 0), Vector3(L * 0.85, 2.0, BEAM * 0.75)], [Vector3(-L * 0.39, tpp + 0.5, 0), Vector3(L * 0.2, 1.0, BEAM * 0.7)]]:
		var cs := CollisionShape3D.new(); var bs := BoxShape3D.new(); bs.size = hb[1]; cs.shape = bs; cs.position = hb[0]; sb.add_child(cs)
	for rail in [[-L * 0.42, L * 0.43, 1], [-L * 0.42, PORT[0], -1], [PORT[1], L * 0.43, -1]]:
		var cs := CollisionShape3D.new(); var bs := BoxShape3D.new(); bs.size = Vector3(rail[1] - rail[0], 1.0, 0.15); cs.shape = bs
		cs.position = Vector3((rail[0] + rail[1]) * 0.5, tpp + 0.5, rail[2] * BEAM * 0.375); sb.add_child(cs)
	var ramp := CollisionShape3D.new(); var rb := BoxShape3D.new(); rb.size = Vector3(2.24, 0.1, 0.5); ramp.shape = rb
	ramp.position = Vector3(sx * 0.1 + 1.1, tpp + 0.5, 0.9); ramp.rotation.z = -atan2(1.0, 2.0)   # high end at the stern castle; sb.add_child(ramp)
	# ---- the gangplank: from the pier's boards through the entry port onto the deck, cleats across it, a rope rail
	var z0 := -4.9; var z1 := -1.5; var rise := tpp - (pier_deck + 0.08); var run := z1 - z0; var lp := sqrt(rise * rise + run * run)
	var gp := VBox.new(0.05)
	gp.box(Vector3(-0.4, 0, 0), Vector3(0.4, 0.08, lp), C.drift_d)
	for k in int(lp / 0.3): gp.box(Vector3(-0.38, 0.08, 0.15 + k * 0.3), Vector3(0.38, 0.12, 0.2 + k * 0.3), C.tar_d)
	for s in [-1, 1]: gp.box(Vector3(s * 0.38 - 0.02, 0.08, 0), Vector3(s * 0.38 + 0.02, 0.85, 0.05), oak_d); gp.box(Vector3(s * 0.38 - 0.02, 0.08, lp - 0.05), Vector3(s * 0.38 + 0.02, 0.85, lp), oak_d)
	var g := gp.node(Vector3.ZERO, "Gangplank"); root.add_child(g); g.position = Vector3(-0.3, pier_deck, z0); g.rotation.x = -atan2(rise, run)
	var grope := ImmediateMesh.new(); grope.surface_begin(Mesh.PRIMITIVE_LINES)
	for s in [-1, 1]: grope.surface_add_vertex(Vector3(s * 0.38, 0.85, 0.02)); grope.surface_add_vertex(Vector3(s * 0.38, 0.85, lp - 0.02))
	grope.surface_end()
	var grm := MeshInstance3D.new(); grm.mesh = grope; grm.material_override = rmat; g.add_child(grm)
	var gsb := StaticBody3D.new(); var gcs := CollisionShape3D.new(); var gbs := BoxShape3D.new(); gbs.size = Vector3(0.8, 0.12, lp + 0.9)
	gcs.shape = gbs; gcs.position = Vector3(0, 0.0, (lp - 0.9) * 0.5); gsb.add_child(gcs); g.add_child(gsb)
	root.set_meta("deck_y", DECK_Y)
	root.set_meta("voxels", hull.cells.size() + fit.cells.size())
	return root
