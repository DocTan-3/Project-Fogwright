## Hollin's Cross (lore.md: the starter port, a crossroads where all peoples meet, where Farhallow's survivors come
## ashore; Aldrath's outer city 2.6 km to its north, per the continent map): the last stage of the prologue and the first
## hub, built from its plan (tools/map/hollins_plan.py writes data/hollins_cross.json, the ground's heights in
## data/hollins_ground.bin and what the ground is in data/hollins_kinds.png). At the head of the bay where the Aldwater
## runs out to sea: the quay where the last ship ties up, the plaza round Hollin's great waystone where the north road
## meets the coast roads, houses in rows along curving streets on both banks, the bridge, and across it Hollin's
## Crafters' Yard (a first station for every craft), the tannery and the slipway; at the town's edges the woodlot, the
## herb meadow, the old quarry and a wreck on the beach, where the first gathering is done.
## Built hidden while the ship is at sea (plan point `berth` is where the ship lies); shown when it comes in.
##   var hc := HollinsCross.build(level, ship)
class_name HollinsCross
extends RefCounted

const DECK := 1.0              # the quay's top: the height the gangplank's foot is made for (village_dress.gd DECK)
const QUAY_EDGE := -4.3        # in the ship's frame: the hull's side and 2 m of water, then stone
const PLAN := "res://data/hollins_cross.json"
const BAKED := "res://assets/voxel/baked/hollins_%02d.scn"
## plan types without a kit style of their own, built in the style they share most with
const STYLE_OF := {"warehouse": "store", "harbour_office": "merchant_house_small", "waylodge": "street_house", "inn": "merchant_house"}
const CUSTOM := ["crafters_yard", "tannery", "slipway", "market_hall"]   # built here, in scripts/prologue/crafters_yard.gd

static var plan := {}
static var berth := Vector2.ZERO
static var _H := PackedFloat32Array()
static var _g0 := Vector2.ZERO
static var _gn := Vector2i.ZERO
static var _kinds: Image
static var _kr := 0.25

static func load_plan() -> void:
	if not plan.is_empty(): return
	plan = JSON.parse_string(FileAccess.get_file_as_string(PLAN))
	berth = Vector2(plan.berth[0], plan.berth[1])
	var f := FileAccess.open("res://data/hollins_ground.bin", FileAccess.READ)
	var all := f.get_buffer(f.get_length()).to_float32_array()
	_g0 = Vector2(all[0], all[1]); _gn = Vector2i(int(all[2]), int(all[3])); _H = all.slice(4)
	# read the PNG itself, not the imported texture: the import's lossless WebP throws away the colour under alpha 0, and
	# the paved ground (alpha 0) is also path (red), which the grass and the footing need to know
	_kinds = Image.new(); _kinds.load_png_from_buffer(FileAccess.get_file_as_bytes("res://data/hollins_kinds.png"))
	_kinds.convert(Image.FORMAT_RGBA8)
	_kr = float(plan.ground.kmap)

## the ground's height at a plan point (bilinear between the plan's 1 m corners)
static func hp(p: Vector2) -> float:
	var q := p - _g0; var i := clampi(int(floor(q.x)), 0, _gn.x - 2); var j := clampi(int(floor(q.y)), 0, _gn.y - 2)
	var u := clampf(q.x - i, 0, 1); var v := clampf(q.y - j, 0, 1)
	var a := _H[j * _gn.x + i]; var b := _H[j * _gn.x + i + 1]; var c := _H[(j + 1) * _gn.x + i]; var d := _H[(j + 1) * _gn.x + i + 1]
	return lerpf(lerpf(a, b, u), lerpf(c, d, u), v)

## a plan point in the town's own frame (the ship's position, level), on the ground plus dy
static func L(p: Vector2, dy := 0.0) -> Vector3: return Vector3(p.x - berth.x, hp(p) + dy, p.y - berth.y)
static func L0(p: Vector2, y: float) -> Vector3: return Vector3(p.x - berth.x, y, p.y - berth.y)
static func V2(a: Array) -> Vector2: return Vector2(float(a[0]), float(a[1]))

## what the ground is at a plan point: "path", "sand", "dirt" or "grass"
static func kind(p: Vector2) -> String:
	var x := int((p.x - _g0.x) / _kr); var y := int((p.y - _g0.y) / _kr)
	if x < 0 or y < 0 or x >= _kinds.get_width() or y >= _kinds.get_height(): return "grass"
	var c := _kinds.get_pixel(x, y)
	if c.r > 0.5: return "path"
	if c.g > 0.5: return "sand"
	if c.b > 0.5: return "dirt"
	return "grass"

static func build(level: Node3D, ship: Node3D, bake := false) -> Node3D:
	load_plan()
	var root := Node3D.new(); root.name = "HollinsCross"; level.add_child(root)
	root.global_position = Vector3(ship.global_position.x, 0.0, ship.global_position.z)
	var t0 := Time.get_ticks_msec()
	_ground(root); var t1 := Time.get_ticks_msec()
	_quays(root); _river_walls(root); _bridge(root); _ford(root)
	_buildings(root, bake); var t2 := Time.get_ticks_msec()
	_plaza(root)
	CraftersYard.build_all(root)
	_woodlot(root); _meadow(root); _quarry(root); _wreck(root)
	_dress(root)
	var glow := _aldrath_glow(level); glow.global_position = root.global_position + Vector3(0, 230, -2600); glow.visible = false
	root.set_meta("glow", glow)
	print("HOLLINS ground %d ms, buildings %d ms, all %d ms" % [t1 - t0, t2 - t1, Time.get_ticks_msec() - t0])
	root.visible = false
	return root

# ---------------------------------------------------------------- the land and the water
static func _ground(root: Node3D) -> void:
	var gr: Dictionary = plan.ground
	var rect := Rect2(float(gr.x0) - berth.x, float(gr.y0) - berth.y, float(gr.w), float(gr.h))
	var h := func(p: Vector2) -> float: return hp(p + berth)
	var k := func(p: Vector2, _s: float) -> String: return kind(p + berth)
	var g := GroundKit.build(h, rect, k, 3.5, 23, _kinds.duplicate())
	g.name = "Ground"; root.add_child(g)
	root.set_meta("ground", g)

## the quays: dressed stone, 25 cm blocks, flags laid in courses with a kerb of coping along the water, the wall face
## down into the sea, steps down to the water at the ends, bollards for ships' lines
static func _quays(root: Node3D) -> void:
	var v := VBox.new(0.25)
	var stone := Color8(150, 144, 132); var stone_d := Color8(118, 112, 104); var cope := Color8(170, 164, 150)
	var top := int(DECK / 0.25) - 1; var qb: float = plan.quay_back
	for line in [plan.quay_w, plan.quay_e]:
		var pts: Array = line
		var x0 := int(floor(float(pts[0][0]) / 0.25)); var x1 := int(ceil(float(pts[-1][0]) / 0.25))
		for i in range(x0, x1):
			var px := (i + 0.5) * 0.25; var ey := _edge_y(pts, px)
			var k0 := int(floor(qb / 0.25)); var k1 := int(floor(ey / 0.25))
			for k in range(k0, k1 + 1):
				var c := stone if (hash(Vector2i(i / 3, k / 2)) % 4) else stone_d
				if k >= k1 - 1: c = cope
				v.put(Vector3i(i, top, k), c, 0.04)
				for j in range(1, top): v.put(Vector3i(i, j, k), stone_d, 0.03)   # the fill under the flags, down to the ground
			for j in range(-12, top):   # the wall face, down into the water
				v.put(Vector3i(i, j, k1), stone_d if (i + j) % 3 else stone, 0.05)
		# the quay's ends where they meet the river: walls down to the riverbed
		for endx: float in [float(pts[0][0]), float(pts[-1][0])]:
			var ii := int(floor(endx / 0.25)) - (0 if endx == float(pts[0][0]) else 1)
			for k in range(int(floor(qb / 0.25)), int(floor(_edge_y(pts, endx) / 0.25)) + 1):
				for j in range(-12, top): v.put(Vector3i(ii, j, k), stone_d, 0.05)
	var mi := v.node(Vector3.ZERO, "Quays"); root.add_child(mi)
	mi.position = Vector3(-berth.x, 0, -berth.y)
	# collision: one box per 4 m of quay, following the edge
	for line in [plan.quay_w, plan.quay_e]:
		var pts: Array = line; var x := float(pts[0][0])
		while x < float(pts[-1][0]) - 0.1:
			var x2 := minf(x + 4.0, float(pts[-1][0])); var ey := minf(_edge_y(pts, x), _edge_y(pts, x2))
			VBox.collider(root, L0(Vector2((x + x2) * 0.5, (qb + ey) * 0.5), DECK - 0.5), Vector3(x2 - x, 1.0, ey - qb))
			x = x2
	var b := VBox.new(0.05)
	for x: float in [72.0, 84.0, 104.0, 116.0, 170.0, 190.0, 205.0]:
		var pts: Array = plan.quay_w if x < 150 else plan.quay_e
		var ey := _edge_y(pts, x) - 0.45
		b.box(Vector3(x - 0.15, DECK, ey - 0.15), Vector3(x + 0.15, DECK + 0.55, ey + 0.15), Color8(46, 44, 44))
		b.box(Vector3(x - 0.22, DECK + 0.5, ey - 0.22), Vector3(x + 0.22, DECK + 0.6, ey + 0.22), Color8(60, 58, 56))
	var bm := b.node(Vector3.ZERO, "Bollards"); root.add_child(bm); bm.position = Vector3(-berth.x, 0, -berth.y)
	# the ship's lines out to the bollards
	var rope := ImmediateMesh.new(); rope.surface_begin(Mesh.PRIMITIVE_LINES)
	for x: float in [84.0, 104.0]:
		rope.surface_add_vertex(L0(Vector2(x, _edge_y(plan.quay_w, x) - 0.45), DECK + 0.55)); rope.surface_add_vertex(Vector3((x - berth.x) * 0.5, 2.6, -2.2))
	rope.surface_end()
	var rm := MeshInstance3D.new(); rm.mesh = rope; var mat := StandardMaterial3D.new(); mat.albedo_color = Color8(60, 52, 44); mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rm.material_override = mat; root.add_child(rm)

static func _edge_y(pts: Array, x: float) -> float:   # the quay's water edge (plan y) at plan x
	for k in pts.size() - 1:
		var a := V2(pts[k]); var b := V2(pts[k + 1])
		if x >= a.x and x <= b.x: return lerpf(a.y, b.y, (x - a.x) / maxf(b.x - a.x, 0.001))
	return float(pts[0][1]) if x < float(pts[0][0]) else float(pts[-1][1])

## the Aldwater's embankments through the town: stone walls from the riverbed up to the street, with a coping course
static func _river_walls(root: Node3D) -> void:
	var v := VBox.new(0.25); var stone := Color8(140, 136, 126); var stone_d := Color8(112, 108, 100); var cope := Color8(166, 160, 148)
	var riv: Array = plan.river; var done := {}
	for k in riv.size() - 1:
		var a := V2(riv[k]); var b := V2(riv[k + 1]); var hw := float(riv[k][2])
		if a.y < 70.0: continue
		var t := (b - a).normalized(); var n := Vector2(-t.y, t.x)
		var steps := int(a.distance_to(b) / 0.2) + 1
		for s in steps:
			var c := a.lerp(b, float(s) / steps)
			for side: float in [-1.0, 1.0]:
				var e := c + n * side * (hw + 0.15)
				var cell := Vector2i(int(floor(e.x / 0.25)), int(floor(e.y / 0.25)))
				if done.has(cell): continue
				done[cell] = true
				if e.y > _edge_y(plan.quay_w, 141.0) - 0.3: continue   # the quays' own walls finish the mouth
				var topj := int(floor((hp(c + n * side * (hw + 1.2)) + 0.2) / 0.25))
				for j in range(-10, topj + 1):
					v.put(Vector3i(cell.x, j, cell.y), cope if j == topj else (stone if (cell.x + cell.y + j) % 3 else stone_d), 0.05)
	var mi := v.node(Vector3.ZERO, "Embankments"); mi.position = Vector3(-berth.x, 0, -berth.y); root.add_child(mi)
	# the walls as colliders, a box per stretch, so nobody walks off into the river without meaning to
	for k in range(0, riv.size() - 1, 3):
		var a := V2(riv[k]); var b := V2(riv[mini(k + 3, riv.size() - 1)]); var hw := float(riv[k][2])
		if a.y < 70.0: continue
		var t := (b - a).normalized(); var n := Vector2(-t.y, t.x); var mid := (a + b) * 0.5
		for side: float in [-1.0, 1.0]:
			var e := mid + n * side * (hw + 0.15); var top := hp(mid + n * side * (hw + 1.2)) + 0.45
			if absf(e.y - plan.bridge_y) < 3.4: continue
			VBox.collider(root, L0(e, top - 1.6), Vector3(0.3, 3.2, a.distance_to(b) + 0.3), atan2(t.x, t.y))

## the stone bridge on the bridge road: one segmental arch over the Aldwater, the road on it between parapets
static func _bridge(root: Node3D) -> void:
	var y: float = plan.bridge_y; var x0 := 140.0; var x1 := 160.0
	var h0 := hp(Vector2(x0 - 0.5, y)); var h1 := hp(Vector2(x1 + 0.5, y))
	var v := VBox.new(0.25); var stone := Color8(146, 140, 128); var stone_d := Color8(120, 116, 106); var cope := Color8(170, 164, 150)
	for i in range(int(x0 / 0.25), int(x1 / 0.25)):
		var x := (i + 0.5) * 0.25; var u := (x - x0) / (x1 - x0)
		var deck := lerpf(h0, h1, u)
		var soffit := 0.6 + 2.6 * sin(clampf((x - 141.5) / 17.0, 0, 1) * PI) if x > 141.5 and x < 158.5 else -2.5
		for k in range(int(floor((y - 3.2) / 0.25)), int(ceil((y + 3.2) / 0.25))):
			var z := (k + 0.5) * 0.25; var edge := absf(z - y) > 2.7
			var topj := int(floor((deck + (0.95 if edge else -0.05)) / 0.25))
			for j in range(int(floor(soffit / 0.25)), topj + 1):
				var c := stone if (i / 2 + j + k / 3) % 4 else stone_d
				if edge and j == topj: c = cope
				if not edge and j == topj: c = Color8(150, 128, 98)   # the road's packed surface
				if j * 0.25 < soffit + 0.3 and (i % 3 == 0): c = stone_d   # voussoirs round the arch
				v.put(Vector3i(i, j, k), c, 0.05)
	var mi := v.node(Vector3.ZERO, "Bridge"); mi.position = Vector3(-berth.x, 0, -berth.y); root.add_child(mi)
	var n := 8
	for s in n:   # the deck in eight boxes, following its slope; the parapets
		var xa := lerpf(x0, x1, float(s) / n); var xb := lerpf(x0, x1, float(s + 1) / n); var dh := lerpf(h0, h1, (float(s) + 0.5) / n)
		VBox.collider(root, L0(Vector2((xa + xb) * 0.5, y), dh - 0.4), Vector3(xb - xa + 0.05, 0.8, 5.4))
		for side: float in [-1.0, 1.0]: VBox.collider(root, L0(Vector2((xa + xb) * 0.5, y + side * 2.95), dh + 0.5), Vector3(xb - xa + 0.05, 1.0, 0.5))

## stepping stones over the Aldwater above the town (the ford path from the lantern road to the herb meadow)
static func _ford(root: Node3D) -> void:
	var v := VBox.new(0.1); var stone := Color8(130, 128, 120)
	for k in 6:
		var c := Vector2(140.5 + k * 3.1, 31.0 + (k % 2) * 0.6)
		var r := 0.6 + 0.1 * (k % 3)
		v.blob(L0(c, 0.05) + Vector3(berth.x, 0, berth.y), Vector3(r, 0.35, r * 0.85), stone, 0.08, k)
		VBox.collider(root, L0(c, 0.15), Vector3(r * 1.6, 0.4, r * 1.4))
	var mi := v.node(Vector3.ZERO, "Ford"); mi.position = Vector3(-berth.x, 0, -berth.y); root.add_child(mi)

# ---------------------------------------------------------------- the buildings
static func _buildings(root: Node3D, bake: bool) -> void:
	var bs: Array = plan.buildings
	var made := 0
	for i in bs.size():
		var b: Dictionary = bs[i]
		if b.type in CUSTOM: continue
		var style: String = STYLE_OF.get(b.type, b.type)
		var a := float(b.a); var ca := cos(a); var sa := sin(a); var dl := []
		var hw := float(b.w) * 0.5; var hh := float(b.h) * 0.5
		for dd in b.doors:   # the outside doors only: those on the building's outline, in its own frame
			var v := Vector2(float(dd[0]) - float(b.x), float(dd[1]) - float(b.y))
			var lp := Vector2(v.x * ca + v.y * sa, -v.x * sa + v.y * ca)
			if absf(absf(lp.x) - hw) < 0.2 or absf(absf(lp.y) - hh) < 0.2: dl.append(lp)
		var lay := KitLayouts.for_plot(style, float(b.w), float(b.h), dl, i + 40)
		var holder := Node3D.new(); holder.name = "Hollin%02d" % i; root.add_child(holder)
		var bk := BuildingKit.load_or_build(lay, BAKED % i, bake); holder.add_child(bk)
		var sz: Vector2i = lay.size
		bk.rotation.y = PI; bk.position = Vector3(sz.x, 0, -sz.y)
		holder.position = L0(Vector2(b.x, b.y), float(plan.pads[i])); holder.rotation.y = -a
		holder.set_meta("plan", b); made += 1
	print("HOLLINS %d kit buildings" % made)

# ---------------------------------------------------------------- the plaza
## where the roads cross: Hollin's great waystone on its stepped base, his lamp burning on it, the market's stalls round
## the rim, the notice board facing the stone, benches, lamps
static func _plaza(root: Node3D) -> void:
	var ws := V2(plan.waystone); var lvl: float = plan.waystone_level
	var c := L0(ws, lvl)
	var stone := _great_stone(); root.add_child(stone); stone.position = c + Vector3(0, 0.75, 0)
	var v := VBox.new(0.25); var st := Color8(160, 152, 138); var st_d := Color8(128, 122, 112)
	for i in range(-14, 15):
		for k in range(-14, 15):
			var r := Vector2(i + 0.5, k + 0.5).length()
			if r > 14.0: continue
			var g := hp(ws + Vector2(i + 0.5, k + 0.5) * 0.25)
			for j in range(int(floor((g - lvl) / 0.25)) - 1, 1): v.put(Vector3i(i, j, k), st_d, 0.04)   # down to the sloping plaza
			v.put(Vector3i(i, 1, k), st if (i + k) % 2 else st_d, 0.04)
			if r < 9.0: v.put(Vector3i(i, 2, k), st, 0.04)
	var step := v.node(Vector3.ZERO, "StoneSteps"); root.add_child(step); step.position = c
	VBox.collider(root, c + Vector3(0, 0.37, 0), Vector3(4.5, 0.75, 4.5))
	VBox.collider(root, c + Vector3(0, 0.12, 0), Vector3(7.0, 0.5, 7.0))
	var lamp := VoxelProps.flame(0.6, true); root.add_child(lamp); lamp.position = c + Vector3(0, 6.55, 0); lamp.name = "HollinLampGreat"
	var l := lamp.get_child(lamp.get_child_count() - 1)
	if l is OmniLight3D: (l as OmniLight3D).light_energy = 3.0; (l as OmniLight3D).omni_range = 18.0
	root.set_meta("waystone", c)
	# the notice board, facing the stone from the plaza's north-west rim; the market stalls round the east rim
	var nb := _prop(root, "notice post", 0.8, 2.0, ws + Vector2(-9.0, -7.5), 0.9, "NoticeBoard")
	root.set_meta("notice_board", nb.position)
	var stalls := [[ws + Vector2(12.5, -4.0), -1.6, "cloth"], [ws + Vector2(12.0, 3.5), -1.4, "fish"], [ws + Vector2(7.5, 10.5), -0.6, "apple"], [ws + Vector2(-10.5, 6.0), 1.9, "bronze"]]
	for k in stalls.size():
		var s: Array = stalls[k]
		var n := CraftersYard.stall(root, s[0], s[1], s[2], k)
		if k == 3: root.set_meta("cook_stall", n.position)
	for p: Vector2 in [ws + Vector2(-6.0, 9.5), ws + Vector2(3.0, -10.5)]: _prop(root, "bench", 1.6, 0.5, p, atan2((ws - p).x, (ws - p).y))
	for p: Vector2 in [ws + Vector2(-12.5, -2.0), ws + Vector2(10.0, -11.0), ws + Vector2(-4.0, 14.5), ws + Vector2(14.0, 9.0)]: _lamp_post(root, p)

static func _prop(root: Node3D, kind_: String, w: float, h: float, p: Vector2, yaw: float, nm := "", y := -999.0) -> MeshInstance3D:
	var m := VoxelProps.mesh(kind_, w, h)
	var mi := MeshInstance3D.new(); mi.mesh = m; mi.material_override = Vox.grain_material(0.05); root.add_child(mi)
	if nm != "": mi.name = nm
	mi.position = L(p) if y < -900.0 else L0(p, y); mi.rotation.y = yaw
	VBox.collider(root, mi.position + Vector3(0, h * 0.5, 0), Vector3(w, h, maxf(w * 0.5, 0.4)), yaw)
	return mi

static func _lamp_post(root: Node3D, p: Vector2) -> void:
	var v := VBox.new(0.05)
	v.box(Vector3(-0.08, 0, -0.08), Vector3(0.08, 3.2, 0.08), Color8(46, 44, 44)); v.box(Vector3(-0.2, 3.2, -0.2), Vector3(0.2, 3.3, 0.2), Color8(60, 58, 56))
	v.box(Vector3(-0.16, -0.1, -0.16), Vector3(0.16, 0.3, 0.16), Color8(60, 58, 56))
	var mi := v.node(Vector3.ZERO, "LampPost"); root.add_child(mi); mi.position = L(p)
	var f := VoxelProps.flame(0.18, true); mi.add_child(f); f.position = Vector3(0, 3.35, 0)
	VBox.collider(root, mi.position + Vector3(0, 1.6, 0), Vector3(0.2, 3.2, 0.2))

# ---------------------------------------------------------------- the edges: where the gathering is done
## Hollin's woodlot (logging): coppiced oak and ash, the stools cut in turn, standards left to grow among them; at its
## edge, poles cut and stacked and the logs waiting to be split (the gathering spots)
static func _woodlot(root: Node3D) -> void:
	var poly := PackedVector2Array(); for p in plan.areas["Hollin's woodlot"]: poly.append(V2(p))
	var oak := [_broadleaf(31, 0.1, 7.5, Color8(86, 108, 60)), _broadleaf(32, 0.1, 6.0, Color8(96, 116, 64)), _broadleaf(33, 0.1, 8.5, Color8(80, 100, 56))]
	var stool := _coppice(34)
	var r := RandomNumberGenerator.new(); r.seed = 77
	var xs := {0: [], 1: [], 2: [], 3: []}
	var bb := Rect2(poly[0], Vector2.ZERO); for p in poly: bb = bb.expand(p)
	var y := bb.position.y
	while y < bb.end.y:
		var x := bb.position.x
		while x < bb.end.x:
			var p := Vector2(x + r.randf_range(-1.4, 1.4), y + r.randf_range(-1.4, 1.4))
			if Geometry2D.is_point_in_polygon(p, poly) and kind(p) != "path":
				var k := 3 if r.randf() < 0.45 else r.randi() % 3
				xs[k].append(Transform3D(Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3.ONE * r.randf_range(0.85, 1.2)), L(p, -0.1)))
				if k != 3:
					var body := StaticBody3D.new(); var col := CollisionShape3D.new(); var cyl := CylinderShape3D.new(); cyl.radius = 0.4; cyl.height = 4.0
					col.shape = cyl; body.add_child(col); body.position = L(p, 2.0); root.add_child(body)
			x += 4.2
		y += 4.2
	var meshes := oak + [stool]
	for k in xs:
		var ts: Array = xs[k]
		if ts.is_empty(): continue
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = meshes[k]; mm.instance_count = ts.size()
		for i in ts.size(): mm.set_instance_transform(i, ts[i])
		var mmi := MultiMeshInstance3D.new(); mmi.multimesh = mm; mmi.material_override = Vox.grain_material(0.1); mmi.name = "Woodlot%d" % k
		root.add_child(mmi)
	# the cutting at the woodlot's south-east edge, by the track: logs to split, poles stacked (gathering: logs)
	var spots := []
	for k in 4:
		var p := Vector2(37.0 + k * 2.4, 60.0 + (k % 2) * 1.6)
		var g := Gatherable.make("log", p, root); spots.append(g)
	root.set_meta("gather_wood", spots)
	_prop(root, "woodpile", 2.4, 1.2, Vector2(33.0, 57.5), 0.3)

## the river meadow (herbalism): flowering herbs in drifts by the Aldwater - sweet balm, yarrow, meadowsweet
static func _meadow(root: Node3D) -> void:
	var poly := PackedVector2Array(); for p in plan.areas["river meadow"]: poly.append(V2(p))
	var r := RandomNumberGenerator.new(); r.seed = 91
	var bb := Rect2(poly[0], Vector2.ZERO); for p in poly: bb = bb.expand(p)
	var pts := {"Flower_3_Group": [], "Flower_4_Group": [], "Bush_Common_Flowers": []}
	for n in 700:
		var p := Vector2(r.randf_range(bb.position.x, bb.end.x), r.randf_range(bb.position.y, bb.end.y))
		if not Geometry2D.is_point_in_polygon(p, poly) or kind(p) != "grass": continue
		pts[["Flower_3_Group", "Flower_4_Group", "Flower_3_Group", "Bush_Common_Flowers"][n % 4]].append(L(p, -0.02))
	for k in pts: _flora(root, "res://assets/nature/quaternius/%s.gltf" % k, pts[k], Vector2(0.35, 0.6) if k != "Bush_Common_Flowers" else Vector2(0.3, 0.45), r)
	var spots := []
	for p: Vector2 in [Vector2(170, 40), Vector2(176, 46), Vector2(183, 38), Vector2(166, 30), Vector2(180, 28), Vector2(188, 44)]:
		spots.append(Gatherable.make("herb", p, root))
	root.set_meta("gather_herb", spots)

## the old quarry (mining): a scooped bowl of grey stone, faces with green copper and rusty iron-stone in them
static func _quarry(root: Node3D) -> void:
	var poly := PackedVector2Array(); for p in plan.areas["old quarry"]: poly.append(V2(p))
	var v := VBox.new(0.1); var r := RandomNumberGenerator.new(); r.seed = 13
	var stone := Color8(128, 124, 116)
	for k in 14:   # broken blocks and spoil on the quarry floor, a few squared stones waiting for a cart
		var p := Vector2(r.randf_range(222, 242), r.randf_range(24, 38))
		if not Geometry2D.is_point_in_polygon(p, poly): continue
		var at := L(p) + Vector3(berth.x, 0, berth.y)
		if k % 3 == 0: v.box(at + Vector3(-0.5, -0.1, -0.35), at + Vector3(0.5, 0.55, 0.35), stone.lightened(0.08), 0.04)
		else: v.blob(at + Vector3(0, 0.1, 0), Vector3(0.45, 0.35, 0.4) * r.randf_range(0.7, 1.4), stone, 0.08, k)
	var mi := v.node(Vector3.ZERO, "QuarrySpoil"); mi.position = Vector3(-berth.x, 0, -berth.y); root.add_child(mi)
	var spots := []
	for p: Vector2 in [Vector2(228, 22), Vector2(234, 21.5), Vector2(240, 24), Vector2(225, 26)]:
		spots.append(Gatherable.make("ore", p, root))
	root.set_meta("gather_ore", spots)

## a wreck on the west beach (salvage): a coaster's broken ribs and keel half in the sand, brass fittings to pull out
static func _wreck(root: Node3D) -> void:
	var w := V2(plan.wreck); var v := VBox.new(0.1); var tar := Color8(70, 58, 48); var tar_l := Color8(96, 80, 64)
	var base := hp(w)
	for k in 9:   # ribs, leaning, broken off at different heights
		var x := -4.0 + k * 1.0; var hgt := 1.0 + 1.6 * absf(sin(k * 1.7))
		for side: float in [-1.0, 1.0]:
			v.beam(Vector3(x, base - 0.3, side * 0.3), Vector3(x + 0.2, base + hgt, side * (1.6 + hgt * 0.2)), 0.16, tar if k % 2 else tar_l)
	v.beam(Vector3(-4.8, base - 0.1, 0), Vector3(4.6, base + 0.2, 0), 0.3, tar)
	for k in 4: v.box(Vector3(-3.0 + k * 1.6, base, 1.2), Vector3(-1.8 + k * 1.6, base + 0.12, 1.9), tar_l)
	var mi := v.node(Vector3.ZERO, "Wreck"); root.add_child(mi); mi.position = L0(w, 0.0); mi.rotation.y = 0.6
	var spots := []
	for p: Vector2 in [w + Vector2(-2.0, 1.0), w + Vector2(1.5, -1.0), w + Vector2(3.0, 1.5)]: spots.append(Gatherable.make("scrap", p, root))
	root.set_meta("gather_scrap", spots)

## a broadleaf tree in voxels: a stout trunk, two or three limbs, a rounded crown in clumps (oak and ash of the Downs)
static func _broadleaf(seed_: int, size: float, tall: float, leaf: Color) -> ArrayMesh:
	var v := VBox.new(size); var r := RandomNumberGenerator.new(); r.seed = seed_
	var bark := VoxelProps.C.bark
	var top := Vector3(r.randf_range(-0.3, 0.3), tall * 0.55, r.randf_range(-0.3, 0.3))
	v.beam(Vector3(0, -0.3, 0), top, 0.45, bark)
	var limbs := r.randi_range(3, 4)
	for k in limbs:
		var a := k * TAU / limbs + r.randf()
		var end := top + Vector3(cos(a) * 1.6, tall * 0.25, sin(a) * 1.6)
		v.beam(top, end, 0.22, bark)
		v.blob(end + Vector3(0, 0.4, 0), Vector3(1.3, 0.95, 1.3) * r.randf_range(0.85, 1.15), leaf if k % 2 else leaf.darkened(0.1), 0.1, seed_ + k)
		v.blob(end.lerp(top, 0.5) + Vector3(0, 0.9, 0), Vector3(1.0, 0.8, 1.0), leaf.lightened(0.04), 0.1, seed_ + 9 + k)
	v.blob(top + Vector3(0, tall * 0.35, 0), Vector3(1.4, 1.1, 1.4), leaf.lightened(0.07), 0.1, seed_)
	return v.mesh()

## a coppice stool: a low knot of stumps with young poles springing from it (cut on a ten-year turn)
static func _coppice(seed_: int) -> ArrayMesh:
	var v := VBox.new(0.1); var r := RandomNumberGenerator.new(); r.seed = seed_
	v.blob(Vector3(0, 0.1, 0), Vector3(0.6, 0.3, 0.6), VoxelProps.C.bark, 0.08)
	for k in 7:
		var a := k * TAU / 7 + r.randf() * 0.4; var tip := Vector3(cos(a) * 0.9, r.randf_range(2.4, 3.4), sin(a) * 0.9)
		v.beam(Vector3(cos(a) * 0.3, 0.2, sin(a) * 0.3), tip, 0.1, Color8(104, 90, 70))
		v.blob(tip + Vector3(0, 0.2, 0), Vector3(0.55, 0.5, 0.55), Color8(98, 122, 66), 0.1, seed_ + k)
	return v.mesh()

# ---------------------------------------------------------------- dressing
## the quay's cargo, a cart, a crane; lamp posts along the streets near the plaza and the quay
static func _dress(root: Node3D) -> void:
	var items := [["crate", 1.0, 0.9, Vector2(70, 140.5)], ["crate", 0.9, 0.8, Vector2(71.2, 139.5)], ["barrel", 0.6, 0.9, Vector2(74.5, 141.0)],
		["barrel", 0.6, 0.9, Vector2(75.3, 140.2)], ["sacks", 1.2, 0.6, Vector2(110, 141.0)], ["sacks", 1.0, 0.5, Vector2(111.4, 140.0)],
		["cart", 2.4, 1.4, Vector2(122, 141.5)], ["crate", 1.0, 0.9, Vector2(126, 140.0)], ["keg", 0.5, 0.6, Vector2(62, 140.0)],
		["lobster pots", 1.2, 0.7, Vector2(198, 146.0)], ["net rack", 3.0, 1.8, Vector2(203, 142.0)], ["drying rack", 2.4, 1.6, Vector2(192, 141.0)],
		["barrel", 0.6, 0.9, Vector2(160.5, 140.0)], ["crate", 1.0, 0.9, Vector2(163, 141.0)]]
	for it in items:
		var p: Vector2 = it[3]
		_prop(root, it[0], it[1], it[2], p, float(hash(p) % 7) * 0.4, "", DECK if p.y > float(plan.quay_back) else -999.0)
	for x: float in [66.0, 90.0, 102.0, 124.0, 168.0, 196.0]: _lamp_post(root, Vector2(x, float(plan.quay_back) + 1.0))
	# the harbour crane: a timber mast and jib over the quay
	var cr := VBox.new(0.1); var oak := Color8(92, 70, 50)
	cr.box(Vector3(-0.25, 0, -0.25), Vector3(0.25, 7.0, 0.25), oak); cr.beam(Vector3(0, 6.6, 0), Vector3(0, 7.4, 6.0), 0.2, oak)
	cr.box(Vector3(-0.6, 0, -0.6), Vector3(0.6, 0.4, 0.6), Color8(70, 66, 60))
	var crm := cr.node(Vector3.ZERO, "Crane"); root.add_child(crm); crm.position = L0(Vector2(80, 143.0), DECK)
	VBox.collider(root, crm.position + Vector3(0, 3.5, 0), Vector3(0.6, 7.0, 0.6))
	# fishing off the quay's east end (gathering: fish) - a stool, a rod's rest, a creel
	var fish := Gatherable.make("fish", Vector2(132.0, 149.6), root, DECK)
	root.set_meta("gather_fish", [fish])
	# a few lamps along the streets
	for p: Vector2 in [Vector2(104, 66), Vector2(92, 128), Vector2(66, 103), Vector2(176, 101.5), Vector2(200, 106)]: _lamp_post(root, p)

## Aldrath's glow over the northern horizon, 2.6 km off: a pale gold column into the sky, not lit by the fog
static func _aldrath_glow(parent: Node3D) -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.name = "AldrathGlow"; var cm := CylinderMesh.new(); cm.top_radius = 14.0; cm.bottom_radius = 60.0; cm.height = 600.0; cm.radial_segments = 16
	mi.mesh = cm
	var sh := Shader.new(); sh.code = """
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, fog_disabled;
uniform float strength = 1.0;
void fragment() { float y = UV.y; float edge = pow(abs(dot(NORMAL, VIEW)), 1.5);
	ALBEDO = vec3(1.0, 0.82, 0.5) * strength * edge * (0.15 + 0.85 * y * y) * 0.5; }
"""
	var m := ShaderMaterial.new(); m.shader = sh; mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi

## Hollin's great waystone: a tall dressed pillar on a stepped plinth, carved on its faces with the roads and their
## distances, a bronze lamp cradle on its head where Hollin's lamp burns (the mother of the Fog-pusher lamps)
static func _great_stone() -> MeshInstance3D:
	var v := VBox.new(0.1); var st := Color8(176, 170, 156); var st_d := Color8(146, 140, 128); var cut := Color8(96, 92, 84)
	v.box(Vector3(-1.1, 0, -1.1), Vector3(1.1, 0.4, 1.1), st_d)
	for j in 50:   # the pillar, tapering
		var r := lerpf(0.75, 0.5, j / 50.0)
		v.box(Vector3(-r, 0.4 + j * 0.1, -r), Vector3(r, 0.5 + j * 0.1, r), st if (j / 4) % 2 else st.darkened(0.03), 0.03)
	for f in 4:   # carved bands of road names on each face (dark grooves)
		for k in 6:
			var y := 1.4 + k * 0.45; var w := 0.25 + float((k * 7 + f * 3) % 5) * 0.06
			var a := f * PI * 0.5; var n := Vector3(sin(a), 0, cos(a)); var t := Vector3(cos(a), 0, -sin(a))
			var face := lerpf(0.75, 0.5, (y - 0.4) / 5.0) + 0.02
			v.box(n * face - t * w + Vector3(0, y, 0) - Vector3(0.02, 0.04, 0.02), n * face + t * w + Vector3(0, y + 0.04, 0) + Vector3(0.02, 0, 0.02), cut)
	v.box(Vector3(-0.6, 5.4, -0.6), Vector3(0.6, 5.6, 0.6), st_d)   # the cap
	for a in 8:   # the bronze cradle for the lamp
		var p := Vector3(cos(a * TAU / 8) * 0.45, 5.6, sin(a * TAU / 8) * 0.45)
		v.box(p - Vector3(0.05, 0, 0.05), p + Vector3(0.05, 0.6, 0.05), VoxelProps.C.bronze)
	v.box(Vector3(-0.35, 5.6, -0.35), Vector3(0.35, 5.7, 0.35), VoxelProps.C.bronze)
	return v.node(Vector3.ZERO, "HollinStone")

## low-poly flora (not voxels: the art direction keeps flowers and grass soft), batched
static func _flora(root: Node3D, path: String, pts: Array, scale_range: Vector2, r: RandomNumberGenerator) -> void:
	var s: PackedScene = load(path)
	if s == null or pts.is_empty(): return
	var proto: Node3D = s.instantiate()
	for mi in proto.find_children("*", "MeshInstance3D", true, false):
		var src := mi as MeshInstance3D
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = src.mesh; mm.instance_count = pts.size()
		for i in pts.size():
			mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3.ONE * r.randf_range(scale_range.x, scale_range.y)), pts[i]) * src.transform)
		var mmi := MultiMeshInstance3D.new(); mmi.multimesh = mm; mmi.visibility_range_end = 90.0; root.add_child(mmi)
	proto.free()
