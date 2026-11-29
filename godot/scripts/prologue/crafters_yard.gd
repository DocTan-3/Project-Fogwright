## Hollin's Crafters' Yard and the port's other working buildings (tools/map/hollins_plan.py types crafters_yard,
## tannery, slipway, market_hall): built here in voxels, not from the house kit, because they are open sheds and arcades.
## The yard (docs/crafting.md: public stations in cities, a station per craft): a walled compound with lean-to sheds round
## a working floor, the gate on the bridge road. Front row: the alchemy table, the kitchen hearth, the yard master's desk
## and recipe board, the gate, the forge shed (the Smith's forge and anvil, the Armourer's plate forge and trip hammer).
## East side: the relic bench and rendering still. West side: the smelter and charcoal. Back row: the workbench and gun
## bench, the sawpit, and the wheel house, whose line shaft runs out through the wall to a waterwheel in the Aldwater and
## turns the grindstone (repairs), the lathe, the trip hammer and the forge's blowers.
## Each station is a node in group "station" (meta "station": its id in Crafting.STATIONS).
class_name CraftersYard
extends RefCounted

static var _W := 36.0
static var _D := 24.0

static func build_all(root: Node3D) -> void:
	var bs: Array = HollinsCross.plan.buildings
	var stations := {}
	for i in bs.size():
		var b: Dictionary = bs[i]
		if not b.type in HollinsCross.CUSTOM: continue
		var holder := Node3D.new(); holder.name = "Hollin%02d_%s" % [i, b.type]; root.add_child(holder)
		holder.position = HollinsCross.L0(Vector2(b.x, b.y), float(HollinsCross.plan.pads[i])); holder.rotation.y = -float(b.a)
		_W = float(b.w); _D = float(b.h)
		match b.type:
			"crafters_yard": _yard(holder, root, stations, b)
			"tannery": _tannery(holder, root, stations)
			"slipway": _slipway(holder, stations, b)
			"market_hall": _market_hall(holder, stations)
	root.set_meta("stations", stations)

## a floorplan point (u across the front, v back from it, metres) in the building's own frame
static func F(u: float, v: float, y := 0.0) -> Vector3: return Vector3(u - _W * 0.5, y, v - _D * 0.5)

static func _station(holder: Node3D, stations: Dictionary, id: String, at: Vector3, yaw := 0.0) -> Node3D:
	var n := Node3D.new(); n.name = "Station_" + id; holder.add_child(n); n.position = at; n.rotation.y = yaw
	n.add_to_group("station"); n.set_meta("station", id); stations[id] = n
	return n

static func _mesh(holder: Node3D, v: VBox, nm: String) -> MeshInstance3D:
	var mi := v.node(Vector3.ZERO, nm); holder.add_child(mi); return mi

static func _vp(holder: Node3D, kind: String, w: float, h: float, at: Vector3, yaw := 0.0, solid := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.mesh = VoxelProps.mesh(kind, w, h); mi.material_override = Vox.grain_material(0.05)
	holder.add_child(mi); mi.position = at; mi.rotation.y = yaw
	if solid: VBox.collider(holder, at + Vector3(0, h * 0.5, 0), Vector3(w, h, maxf(w * 0.6, 0.4)), yaw)
	return mi

# ---------------------------------------------------------------- the yard
static func _yard(h: Node3D, root: Node3D, st: Dictionary, b: Dictionary) -> void:
	var stone := Color8(146, 140, 128); var stone_d := Color8(118, 114, 104); var cope := Color8(166, 160, 148)
	var oak := Color8(92, 70, 50); var oak_d := Color8(70, 54, 40); var slate := Color8(84, 88, 96); var slate_d := Color8(70, 74, 82)
	var WALL_H := 3.0
	# the walls round the compound, the gate in the front (u 21 to 25), the wheel house's back wall with the shaft's hole
	var w := VBox.new(0.25)
	var wall := func(u0: float, v0: float, u1: float, v1: float) -> void:
		w.box(F(minf(u0, u1), minf(v0, v1), -0.5), F(maxf(u0, u1), maxf(v0, v1), WALL_H), stone, 0.05)
		w.box(F(minf(u0, u1) - 0.05, minf(v0, v1) - 0.05, WALL_H), F(maxf(u0, u1) + 0.05, maxf(v0, v1) + 0.05, WALL_H + 0.25), cope, 0.03)
	wall.call(0.0, 0.0, 20.6, 0.5); wall.call(25.4, 0.0, 36.0, 0.5)
	wall.call(0.0, 23.5, 36.0, 24.0); wall.call(0.0, 0.0, 0.5, 24.0); wall.call(35.5, 0.0, 36.0, 24.0)
	# the gate's piers and the lintel board with the yard's name
	w.box(F(20.2, -0.2, -0.5), F(21.0, 0.7, 3.8), stone_d); w.box(F(25.0, -0.2, -0.5), F(25.8, 0.7, 3.8), stone_d)
	_mesh(h, w, "YardWalls")
	for c: Array in [[18.0, 0.25, 36.0, 0.5], [18.0, 23.75, 36.0, 0.5]]: VBox.collider(h, F(c[0], c[1], WALL_H * 0.5), Vector3(c[2], WALL_H + 1.0, c[3]))
	VBox.collider(h, F(0.25, 12.0, WALL_H * 0.5), Vector3(0.5, WALL_H + 1.0, 24.0)); VBox.collider(h, F(35.75, 12.0, WALL_H * 0.5), Vector3(0.5, WALL_H + 1.0, 24.0))
	# (the front wall in two pieces, either side of the gate)
	for c: Array in [[10.3, 20.6], [30.7, 10.6]]: VBox.collider(h, F(c[0], 0.25, WALL_H * 0.5), Vector3(c[1], WALL_H + 1.0, 0.6))
	var t := VBox.new(0.1)
	t.box(F(20.6, -0.15, 3.5), F(25.4, 0.65, 3.9), oak)
	for k in 7: t.box(F(21.2 + k * 0.55, -0.2, 3.58), F(21.5 + k * 0.55, -0.15, 3.82), Color8(214, 190, 120))   # the painted name, a row of gilt letters
	# lean-to sheds round the floor: posts on the yard side, rafters up to the wall, slates; high at the wall, low inside
	var roof := VBox.new(0.2)
	var shed := func(u0: float, v0: float, u1: float, v1: float, high_side: String) -> void:
		var lo_h := 2.55; var hi_h := WALL_H + 0.2
		var nu := int((u1 - u0) / 0.2); var nv := int((v1 - v0) / 0.2)
		for i in nu:
			for k in nv:
				var u := u0 + (i + 0.5) * 0.2; var vv := v0 + (k + 0.5) * 0.2
				var f: float = {"v0": 1.0 - (vv - v0) / (v1 - v0), "v1": (vv - v0) / (v1 - v0), "u0": 1.0 - (u - u0) / (u1 - u0), "u1": (u - u0) / (u1 - u0)}[high_side]
				var y := lerpf(lo_h, hi_h, f)
				roof.box(F(u - 0.1, vv - 0.1, y), F(u + 0.1, vv + 0.1, y + 0.2), slate if (i + k / 2) % 3 else slate_d, 0.05)
		# the posts along the open side, a plate on them
		var along_u := high_side in ["v0", "v1"]
		var line := (v1 if high_side == "v0" else v0) if along_u else (u1 if high_side == "u0" else u0)
		var a0 := u0 if along_u else v0; var a1 := u1 if along_u else v1
		var n := maxi(2, int((a1 - a0) / 3.0) + 1)
		for k in n:
			var s := lerpf(a0 + 0.2, a1 - 0.2, float(k) / (n - 1))
			var p := F(s, line) if along_u else F(line, s)
			t.box(p + Vector3(-0.12, 0, -0.12), p + Vector3(0.12, lo_h, 0.12), oak)
			VBox.collider(h, p + Vector3(0, lo_h * 0.5, 0), Vector3(0.24, lo_h, 0.24))
		var pa := F(a0, line, lo_h - 0.2) if along_u else F(line, a0, lo_h - 0.2); var pb := F(a1, line, lo_h) if along_u else F(line, a1, lo_h)
		t.box(Vector3(minf(pa.x, pb.x) - 0.1, pa.y, minf(pa.z, pb.z) - 0.1), Vector3(maxf(pa.x, pb.x) + 0.1, pb.y, maxf(pa.z, pb.z) + 0.1), oak_d)
	shed.call(0.5, 0.5, 20.6, 7.5, "v0"); shed.call(25.4, 0.5, 35.5, 7.5, "v0")
	shed.call(0.5, 16.5, 25.8, 23.5, "v1")
	shed.call(0.5, 7.5, 7.5, 16.5, "u0"); shed.call(29.0, 7.5, 35.5, 16.5, "u1")
	# the wheel house: plank walls, a door to the floor, a roof of its own
	var wh := VBox.new(0.1)
	wh.box(F(25.8, 16.4, 0), F(26.0, 23.5, 3.2), Color8(120, 92, 62)); wh.box(F(26.0, 16.4, 0), F(35.5, 16.6, 3.2), Color8(120, 92, 62))
	wh.box(F(29.4, 16.3, 0), F(30.8, 16.7, 2.2), Color8(60, 46, 34))   # the doorway, dark
	for k in 5: wh.box(F(26.0, 16.3, 0.2 + k * 0.62), F(35.5, 16.4, 0.26 + k * 0.62), Color8(98, 74, 50))   # the boards' lap lines
	_mesh(h, wh, "WheelHouse")
	VBox.collider(h, F(25.9, 20.0, 1.6), Vector3(0.2, 3.2, 7.1)); VBox.collider(h, F(27.7, 16.5, 1.6), Vector3(3.4, 3.2, 0.2)); VBox.collider(h, F(33.1, 16.5, 1.6), Vector3(4.8, 3.2, 0.2))
	shed.call(25.8, 16.5, 35.5, 23.5, "v1")
	_mesh(h, roof, "ShedRoofs"); _mesh(h, t, "ShedTimbers")
	# (the yard's floor is paved in the ground's own kind map: setts, no grass)
	_stations(h, st)
	_waterwheel(h, root, b)

static func _stations(h: Node3D, st: Dictionary) -> void:
	# --- front row, under the sheds, facing into the yard (+v) ---
	# the alchemy table: a long table of flasks and jars, a mortar, an alembic on a little burner, herbs hung to dry
	var al := VBox.new(0.05)
	al.box(F(2.0, 2.6, 0), F(6.0, 3.6, 0.85), Color8(116, 86, 58)); al.box(F(2.1, 2.7, 0), F(5.9, 3.5, 0.75), Color8(0, 0, 0, 0))
	for k in 9:
		var c: Color = [Color8(120, 170, 160), Color8(180, 120, 160), Color8(200, 180, 90), Color8(110, 140, 190)][k % 4]
		var p := F(2.3 + k * 0.4, 3.1, 0.85); al.box(p + Vector3(-0.07, 0, -0.07), p + Vector3(0.07, 0.25 + (k % 3) * 0.08, 0.07), c, 0.02)
	var mp := F(5.4, 2.9, 0.85); al.box(mp + Vector3(-0.15, 0, -0.15), mp + Vector3(0.15, 0.15, 0.15), Color8(150, 146, 136))
	var ap := F(3.0, 2.8, 0.85); al.box(ap + Vector3(-0.15, 0, -0.15), ap + Vector3(0.15, 0.3, 0.15), Color8(160, 100, 60)); al.beam(ap + Vector3(0, 0.3, 0), ap + Vector3(0.6, 0.5, 0.1), 0.05, Color8(170, 110, 66))
	for k in 6: al.box(F(1.5 + k * 0.8, 1.2, 2.2), F(1.7 + k * 0.8, 1.3, 2.7), Color8(110, 130, 70))   # bunches drying under the roof
	al.box(F(1.0, 1.15, 2.7), F(6.4, 1.25, 2.75), Color8(70, 54, 40))
	_mesh(h, al, "AlchemyTable"); VBox.collider(h, F(4.0, 3.1, 0.45), Vector3(4.0, 0.9, 1.0))
	_station(h, st, "alchemy", F(4.0, 4.4))
	# the kitchen hearth: a raised stone hearth against the wall, a fire, a pot on its crane, a spit
	var kh := VBox.new(0.1)
	kh.box(F(9.5, 0.6, 0), F(13.5, 2.0, 0.6), Color8(130, 124, 116)); kh.box(F(10.2, 0.6, 0.6), F(12.8, 1.0, 1.4), Color8(46, 42, 40))
	kh.box(F(9.8, 0.5, 2.2), F(13.2, 2.1, 2.5), Color8(60, 56, 52))   # the hood
	kh.beam(F(10.0, 1.3, 0.6), F(10.0, 1.3, 1.8), 0.1, Color8(50, 50, 54)); kh.beam(F(10.0, 1.3, 1.8), F(11.4, 1.4, 1.8), 0.08, Color8(50, 50, 54))
	kh.box(F(11.1, 1.1, 1.0), F(11.7, 1.7, 1.5), Color8(40, 40, 42))
	_mesh(h, kh, "KitchenHearth"); VBox.collider(h, F(11.5, 1.3, 0.5), Vector3(4.0, 1.0, 1.4))
	var fire := VoxelProps.flame(0.3, true); h.add_child(fire); fire.position = F(11.5, 1.2, 0.65)
	_vp(h, "barrel", 0.6, 0.9, F(14.0, 1.2), 0.0); _vp(h, "sacks", 1.0, 0.5, F(8.8, 1.4), 0.4)
	_station(h, st, "kitchen", F(11.5, 3.6))
	# the yard master's desk and the recipe board on the wall behind it (every craft's first recipes, pinned up)
	var rb := VBox.new(0.05)
	rb.box(F(15.6, 0.55, 0.8), F(20.2, 0.7, 2.6), Color8(104, 78, 52))
	for k in 18:
		var p := F(15.9 + (k % 6) * 0.72, 0.5, 1.0 + (k / 6) * 0.55)
		rb.box(p, p + Vector3(0.5, 0.42, 0.04), Color8(214, 204, 176) if k % 4 else Color8(190, 176, 140))
	rb.box(F(16.5, 2.8, 0), F(19.0, 3.6, 0.8), Color8(112, 82, 54)); rb.box(F(16.6, 3.0, 0.8), F(17.4, 3.4, 0.85), Color8(214, 204, 176))
	_mesh(h, rb, "RecipeBoard"); VBox.collider(h, F(17.75, 3.2, 0.4), Vector3(2.5, 0.8, 0.8))
	_station(h, st, "board", F(17.75, 4.6))
	# the forge shed: the Smith's forge and anvil, slack tub; the Armourer's plate forge, its anvil and the trip hammer
	_vp(h, "forge", 1.5, 1.65, F(28.2, 1.4), 0.0); _vp(h, "bellows", 1.11, 1.61, F(26.6, 1.4), 0.0)
	_vp(h, "anvil", 0.75, 0.65, F(28.2, 3.6), 0.0); _vp(h, "slack tub", 0.86, 0.82, F(29.6, 3.2), 0.0)
	_vp(h, "tool rack", 0.9, 0.12, F(30.4, 0.75), 0.0, false); _vp(h, "coal bin", 0.6, 0.55, F(27.0, 3.0), 0.0)
	var fire2 := VoxelProps.flame(0.22, true); h.add_child(fire2); fire2.position = F(28.2, 1.4, 1.0)
	_station(h, st, "forge", F(28.2, 4.6))
	var pf := VBox.new(0.1)
	pf.box(F(32.0, 0.6, 0), F(35.2, 2.4, 0.9), Color8(126, 120, 112)); pf.box(F(32.6, 0.9, 0.9), F(34.6, 2.0, 1.1), Color8(40, 36, 34))
	pf.box(F(32.2, 0.6, 2.6), F(35.0, 2.4, 2.9), Color8(60, 56, 52)); pf.box(F(33.2, 0.6, 2.9), F(34.0, 1.4, 6.5), Color8(110, 104, 98))   # hood, chimney up past the roof
	# the trip hammer: a frame, the helve with its iron head, the cam on the line shaft
	pf.box(F(31.2, 3.6, 0), F(31.5, 3.9, 2.2), Color8(92, 70, 50)); pf.box(F(34.5, 3.6, 0), F(34.8, 3.9, 2.2), Color8(92, 70, 50))
	pf.beam(F(31.3, 3.75, 1.4), F(34.7, 3.75, 1.6), 0.18, Color8(80, 60, 44)); pf.box(F(33.6, 3.5, 0.9), F(34.2, 4.0, 1.5), Color8(56, 56, 60))
	pf.box(F(33.5, 3.5, 0), F(34.3, 4.0, 0.7), Color8(70, 70, 74))   # its anvil block
	_mesh(h, pf, "PlateForge"); VBox.collider(h, F(33.6, 1.5, 0.6), Vector3(3.2, 1.2, 2.0)); VBox.collider(h, F(33.0, 3.75, 1.0), Vector3(3.6, 0.6, 2.0))
	var fire3 := VoxelProps.flame(0.25, true); h.add_child(fire3); fire3.position = F(33.6, 1.5, 1.0)
	_station(h, st, "plate_forge", F(33.0, 5.0))
	# --- east side: the relic bench and the rendering still ---
	var rl := VBox.new(0.05)
	rl.box(F(1.0, 9.0, 0), F(2.2, 13.0, 0.9), Color8(96, 72, 50))
	for k in 3:   # brass rings of a half-mended relic, a core glowing in it
		var c := F(1.6, 10.2 + k * 0.9, 1.25)
		for a in 16:
			var p := c + Vector3(0, sin(a * TAU / 16) * 0.3, cos(a * TAU / 16) * 0.3)
			rl.box(p - Vector3(0.03, 0.03, 0.03), p + Vector3(0.03, 0.03, 0.03), VoxelProps.C.bronze)
	rl.box(F(1.0, 14.0, 0), F(2.4, 15.6, 0.5), Color8(120, 116, 108))   # the rendering still: a copper pot on a firebox
	var sp := F(1.7, 14.8, 0.5); rl.blob(sp + Vector3(0, 0.5, 0), Vector3(0.55, 0.55, 0.55), Color8(176, 106, 66), 0.04)
	rl.beam(sp + Vector3(0, 1.0, 0), sp + Vector3(0.2, 1.5, -0.9), 0.08, Color8(176, 106, 66))
	for a in 10: rl.box(sp + Vector3(1.0 + cos(a) * 0.2, 0.3 + a * 0.08, -1.0 + sin(a) * 0.2), sp + Vector3(1.08 + cos(a) * 0.2, 0.36 + a * 0.08, -0.92 + sin(a) * 0.2), Color8(176, 106, 66))
	_mesh(h, rl, "RelicBench"); VBox.collider(h, F(1.6, 11.0, 0.5), Vector3(1.2, 1.0, 4.0)); VBox.collider(h, F(1.7, 14.8, 0.8), Vector3(1.4, 1.6, 1.6))
	var core := OmniLight3D.new(); core.light_color = Color(0.6, 0.85, 1.0); core.light_energy = 1.2; core.omni_range = 3.0; h.add_child(core); core.position = F(1.6, 11.1, 1.3)
	var cm := MeshInstance3D.new(); var sm := SphereMesh.new(); sm.radius = 0.09; sm.height = 0.18; cm.mesh = sm
	var em := StandardMaterial3D.new(); em.emission_enabled = true; em.emission = Color(0.6, 0.85, 1.0); em.emission_energy_multiplier = 3.0; em.albedo_color = Color(0.6, 0.85, 1.0); cm.material_override = em
	h.add_child(cm); cm.position = F(1.6, 11.1, 1.25)
	_station(h, st, "relic", F(3.4, 12.0), -PI * 0.5)
	# --- west side: the smelter (a clay shaft furnace) and the charcoal ---
	var sm2 := VBox.new(0.1)
	for j in 22:
		var r := lerpf(0.75, 0.45, j / 22.0)
		for i in range(-8, 9):
			for k in range(-8, 9):
				var d := Vector2(i + 0.5, k + 0.5).length() * 0.1
				if d > r or d < r - 0.2: continue
				var p := F(33.2, 12.0, j * 0.1) + Vector3(i * 0.1, 0, k * 0.1)
				sm2.box(p, p + Vector3(0.1, 0.1, 0.1), Color8(150, 96, 70) if (i + j + k) % 4 else Color8(130, 82, 60), 0.05)
	sm2.box(F(32.2, 11.75, 0), F(32.5, 12.25, 0.4), Color8(50, 30, 24))   # the tapping arch
	sm2.beam(F(31.0, 12.0, 0.6), F(32.4, 12.0, 0.4), 0.15, Color8(90, 90, 94))   # the tuyere from the blower
	_mesh(h, sm2, "Smelter"); VBox.collider(h, F(33.2, 12.0, 1.1), Vector3(1.5, 2.2, 1.5))
	var glow := OmniLight3D.new(); glow.light_color = Color(1.0, 0.5, 0.25); glow.light_energy = 1.4; glow.omni_range = 3.5; h.add_child(glow); glow.position = F(32.1, 12.0, 0.4)
	_vp(h, "charcoal", 1.8, 1.0, F(32.5, 15.0), PI * 0.5)
	_station(h, st, "smelter", F(31.0, 12.0), PI * 0.5)
	# --- back row: workbench, gun bench, sawpit; the grindstone by the wheel house door ---
	_vp(h, "bench vise", 1.9, 0.97, F(4.0, 21.8), PI)
	var wb := VBox.new(0.05)
	for k in 5:   # gears and springs hung on the wall over the bench
		var c := F(2.4 + k * 0.8, 23.3, 1.8 + (k % 2) * 0.4)
		for a in 12:
			var p := c + Vector3(cos(a * TAU / 12) * (0.18 + (k % 3) * 0.05), sin(a * TAU / 12) * (0.18 + (k % 3) * 0.05), 0)
			wb.box(p - Vector3(0.03, 0.03, 0.03), p + Vector3(0.03, 0.03, 0.03), VoxelProps.C.bronze if k % 2 else VoxelProps.C.iron_l)
	# the gun bench: a bench with a stock clamped in it, bows and long guns racked on the wall, arrows in a barrel
	wb.box(F(9.0, 21.6, 0), F(13.0, 22.6, 0.85), Color8(110, 82, 54))
	wb.beam(F(10.0, 22.0, 0.9), F(12.2, 22.1, 0.95), 0.08, Color8(80, 60, 40)); wb.beam(F(11.0, 22.05, 0.95), F(12.6, 22.05, 0.98), 0.04, VoxelProps.C.iron)
	for k in 6:
		var x := 9.2 + k * 0.6
		if k % 2: wb.beam(F(x, 23.35, 0.5), F(x + 0.1, 23.35, 2.2), 0.05, Color8(120, 88, 56))   # a bow
		else: wb.beam(F(x, 23.35, 0.4), F(x, 23.35, 2.0), 0.06, Color8(70, 54, 40)); wb.beam(F(x, 23.3, 1.3), F(x, 23.3, 2.0), 0.04, VoxelProps.C.iron)
	_mesh(h, wb, "Benches"); VBox.collider(h, F(11.0, 22.1, 0.45), Vector3(4.0, 0.9, 1.0))
	_vp(h, "barrel", 0.6, 0.9, F(13.8, 22.6))
	_station(h, st, "workbench", F(4.0, 20.2), PI); _station(h, st, "gun_bench", F(11.0, 20.6), PI)
	# the sawpit: a pit with a log on the trestles over it, the long saw standing in it, planks stacked
	var sw := VBox.new(0.1)
	sw.box(F(18.0, 18.6, -0.1), F(23.0, 20.4, 0.02), Color8(46, 36, 28))
	for x: float in [18.4, 22.6]: sw.box(F(x - 0.15, 18.4, 0), F(x + 0.15, 20.6, 0.7), Color8(92, 70, 50))
	sw.beam(F(17.6, 19.5, 0.95), F(23.4, 19.5, 0.95), 0.45, VoxelProps.C.bark)
	sw.box(F(20.4, 19.45, -0.6), F(20.5, 19.55, 2.2), VoxelProps.C.iron_l)
	for k in 6: sw.box(F(16.8, 21.4, k * 0.08), F(24.0, 22.8, k * 0.08 + 0.06), Color8(176, 140, 96) if k % 2 else Color8(160, 126, 86))
	_mesh(h, sw, "Sawpit"); VBox.collider(h, F(20.5, 19.5, 0.6), Vector3(6.0, 1.2, 0.8)); VBox.collider(h, F(20.4, 22.1, 0.25), Vector3(7.2, 0.5, 1.4))
	_station(h, st, "sawpit", F(20.5, 17.4), PI)
	_vp(h, "grindstone", 1.14, 0.9, F(27.6, 15.4), 0.0)
	_station(h, st, "grindstone", F(27.6, 14.2))

## the waterwheel in the Aldwater beside the wheel house: an undershot wheel on the river's edge, its axle a line shaft
## on trestles through the yard's wall to the wheel house, turning all the time
static func _waterwheel(h: Node3D, root: Node3D, b: Dictionary) -> void:
	var house := h.global_transform * F(35.5, 20.0, 1.6)   # where the shaft comes through the wall (world)
	var hp_ := Vector2(house.x - root.global_position.x, house.z - root.global_position.z) + HollinsCross.berth   # plan
	var best := Vector2.ZERO; var bd := INF; var hw := 7.5
	for r in HollinsCross.plan.river:
		var p := Vector2(r[0], r[1]); var d := p.distance_to(hp_)
		if d < bd: bd = d; best = p; hw = float(r[2])
	var out := (hp_ - best).normalized(); var at := best + out * (hw - 1.4)   # in the water, just off the wall
	var wheel := Node3D.new(); wheel.name = "Waterwheel"; root.add_child(wheel)
	wheel.position = HollinsCross.L0(at, 1.3); wheel.rotation.y = atan2(out.x, out.y)
	var v := VBox.new(0.1); var oak := Color8(98, 76, 54)
	for k in 12:   # spokes and paddles round the hub (in the wheel's own plane: x up the radius, z across)
		var a := k * TAU / 12
		v.beam(Vector3.ZERO, Vector3(0, sin(a) * 2.0, cos(a) * 2.0), 0.12, oak)
		var p := Vector3(0, sin(a) * 2.2, cos(a) * 2.2)
		v.box(p + Vector3(-0.6, -0.15, -0.15), p + Vector3(0.6, 0.15, 0.15), oak.darkened(0.1))
	for k in 48:
		var a := k * TAU / 48
		for s: float in [-0.55, 0.55]: v.box(Vector3(s - 0.05, sin(a) * 2.0 - 0.06, cos(a) * 2.0 - 0.06), Vector3(s + 0.05, sin(a) * 2.0 + 0.06, cos(a) * 2.0 + 0.06), oak)
	var wm := v.node(Vector3.ZERO, "Wheel"); wheel.add_child(wm)
	var tw := wm.create_tween().set_loops(); tw.tween_property(wm, "rotation:x", -TAU, 9.0).from(0.0)
	# the shaft from the hub to the wall, on two trestles, iron-banded
	var s := VBox.new(0.1); var hub := HollinsCross.L0(at, 1.3); var wallp := Vector3(house.x - root.global_position.x, 1.6 + h.position.y - 0.0, house.z - root.global_position.z)
	s.beam(hub, wallp, 0.18, Color8(70, 70, 74))
	for t_: float in [0.35, 0.7]:
		var p := hub.lerp(wallp, t_); var g := HollinsCross.hp(Vector2(p.x, p.z) + HollinsCross.berth)
		s.box(Vector3(p.x - 0.12, g, p.z - 0.12), Vector3(p.x + 0.12, p.y, p.z + 0.12), oak)
	var smi := s.node(Vector3.ZERO, "LineShaft"); root.add_child(smi)

# ---------------------------------------------------------------- the tannery, the slipway, the market hall
static func _tannery(h: Node3D, root: Node3D, st: Dictionary) -> void:
	var v := VBox.new(0.1); var oak := Color8(92, 70, 50); var board := Color8(122, 94, 64); var heather := Color8(120, 104, 80)
	# an open-fronted shed (the front, u along the road, open), plank back and sides, a heather roof
	v.box(F(0, 4.8, 0), F(10, 5.0, 3.0), board); v.box(F(0, 0, 0), F(0.2, 5.0, 3.0), board); v.box(F(9.8, 0, 0), F(10, 5.0, 3.0), board)
	for x: float in [0.1, 3.3, 6.6, 9.9]: v.box(F(x - 0.12, -0.1, 0), F(x + 0.12, 0.14, 2.8), oak)
	for i in 100:
		for k in 54:
			var u := i * 0.1; var vv := -0.4 + k * 0.1; var y := lerpf(2.8, 3.4, vv / 5.0)
			v.box(F(u, vv, y), F(u + 0.1, vv + 0.1, y + 0.2), heather if (i + k / 3) % 5 else heather.darkened(0.12), 0.06)
	# racks of hides stretched on frames, a floor loom, the tan pits behind
	for k in 3:
		var x := 1.2 + k * 2.0
		v.box(F(x, 3.0, 0), F(x + 0.1, 3.1, 2.0), oak); v.box(F(x + 1.5, 3.0, 0), F(x + 1.6, 3.1, 2.0), oak); v.box(F(x, 3.0, 1.9), F(x + 1.6, 3.1, 2.0), oak)
		v.box(F(x + 0.15, 3.02, 0.5), F(x + 1.45, 3.08, 1.8), Color8(176, 146, 112) if k % 2 else Color8(150, 118, 86))
	v.box(F(7.6, 1.0, 0), F(9.4, 3.6, 0.2), oak); v.box(F(7.6, 1.0, 1.4), F(9.4, 3.6, 1.6), oak)
	for k in 14: v.box(F(7.65 + k * 0.12, 1.2, 0.2), F(7.7 + k * 0.12, 3.4, 1.4), Color8(220, 210, 180))   # the warp
	for k in 3:
		var c := F(2.0 + k * 3.0, 6.5, 0)
		v.box(c + Vector3(-1.0, -0.05, -0.8), c + Vector3(1.0, 0.25, 0.8), Color8(96, 80, 62)); v.box(c + Vector3(-0.85, 0.15, -0.65), c + Vector3(0.85, 0.22, 0.65), Color8(96, 70, 44))
	_mesh(h, v, "Tannery")
	VBox.collider(h, F(5.0, 4.9, 1.5), Vector3(10.0, 3.0, 0.2)); VBox.collider(h, F(0.1, 2.5, 1.5), Vector3(0.2, 3.0, 5.0)); VBox.collider(h, F(9.9, 2.5, 1.5), Vector3(0.2, 3.0, 5.0))
	VBox.collider(h, F(8.5, 3.6, 1.0), Vector3(1.8, 2.0, 2.6))
	_station(h, st, "tanning", F(4.0, 1.6))
	# the offcut pile by the door (gathering: hides)
	var g := Gatherable.new(); g.kind = "hide"; g.name = "Gather_hide"; h.add_child(g); g.position = F(-0.8, 1.0)
	g._visual = Gatherable._model("hide"); g.add_child(g._visual); g.add_to_group("gatherable")
	var g2 := Gatherable.new(); g2.kind = "hide"; g2.name = "Gather_hide2"; h.add_child(g2); g2.position = F(-0.8, 2.6)
	g2._visual = Gatherable._model("hide"); g2.add_child(g2._visual); g2.add_to_group("gatherable")
	root.set_meta("gather_hide", [g, g2])

static func _slipway(h: Node3D, st: Dictionary, b: Dictionary) -> void:
	var v := VBox.new(0.1); var oak := Color8(92, 70, 50); var heather := Color8(112, 98, 78)
	var deck := HollinsCross.DECK
	# the ways: two timber rails down into the water; a hull on them, half planked; a roof on posts over it
	for x: float in [3.2, 6.8]: v.beam(F(x, 0.0, 0.0), F(x, 18.0, -2.6), 0.3, oak.darkened(0.15))
	for x: float in [0.3, 9.7]:
		for k in 4: v.box(F(x - 0.15, 1.0 + k * 3.0, -1.5), F(x + 0.15, 1.3 + k * 3.0, 4.2), oak)
	for i in 100:
		for k in 120:
			var u := i * 0.1; var vv := k * 0.1; var y := 4.2 + 0.9 * (1.0 - absf(u - 5.0) / 5.0)
			v.box(F(u, vv, y), F(u + 0.1, vv + 0.1, y + 0.2), heather if (i / 2 + k) % 6 else heather.darkened(0.12), 0.06)
	_mesh(h, v, "Slipway")
	var hull := MeshInstance3D.new(); hull.mesh = VoxelProps.mesh("boat hull", 7.0, 2.2); hull.material_override = Vox.grain_material(0.05)
	h.add_child(hull); hull.position = F(5.0, 6.0, 0.2); hull.rotation = Vector3(0, PI * 0.5, 0.0)
	VBox.collider(h, F(5.0, 6.0, 1.0), Vector3(2.4, 1.8, 7.0))
	VBox.collider(h, F(5.0, 1.0, -0.35), Vector3(10.0, 0.7, 2.0))   # the head of the ways, on the quay
	_station(h, st, "slipway", F(5.0, -0.8))

static func _market_hall(h: Node3D, st: Dictionary) -> void:
	# an open arcade on posts with stalls inside, the town hall over it, a slate roof (Wayfolk: the market at the cross)
	var v := VBox.new(0.1); var oak := Color8(92, 70, 50); var plaster := Color8(214, 204, 182); var slate := Color8(84, 88, 96)
	var H1 := 3.2
	for i in 5:
		for side: float in [0.25, _D - 0.25]: var p := F(0.25 + i * (_W - 0.5) / 4.0, side); v.box(p + Vector3(-0.2, 0, -0.2), p + Vector3(0.2, H1, 0.2), oak)
	for side: float in [0.25, _W - 0.25]: var p := F(side, _D * 0.5); v.box(p + Vector3(-0.2, 0, -0.2), p + Vector3(0.2, H1, 0.2), oak)
	v.box(F(-0.3, -0.3, H1), F(_W + 0.3, _D + 0.3, H1 + 0.3), oak.darkened(0.1))   # the jettied floor over the arcade
	v.box(F(0, 0, H1 + 0.3), F(_W, _D, H1 + 2.8), plaster)
	for k in 6: v.box(F(1.0 + k * 2.6, -0.05, H1 + 1.0), F(2.2 + k * 2.6, 0.0, H1 + 2.2), Color8(60, 70, 80))   # windows
	for k in 8: v.box(F(k * 2.2, -0.08, H1 + 0.3), F(k * 2.2 + 0.2, 0.0, H1 + 2.8), oak)   # studs
	for i in int(_W / 0.1) + 6:
		for k in int(_D / 0.1) + 6:
			var u := -0.3 + i * 0.1; var vv := -0.3 + k * 0.1; var y := H1 + 2.8 + 2.6 * (1.0 - absf(vv - _D * 0.5) / (_D * 0.5 + 0.3))
			v.box(F(u, vv, y), F(u + 0.1, vv + 0.1, y + 0.2), slate if (i / 2 + k) % 4 else slate.darkened(0.1), 0.05)
	_mesh(h, v, "MarketHall")
	for i in 5:
		for side: float in [0.25, _D - 0.25]: VBox.collider(h, F(0.25 + i * (_W - 0.5) / 4.0, side, H1 * 0.5), Vector3(0.4, H1, 0.4))
	for side: float in [0.25, _W - 0.25]: VBox.collider(h, F(side, _D * 0.5, H1 * 0.5), Vector3(0.4, H1, 0.4))
	# stalls inside, and the market clerk's desk (the player market: list a thing, a fee, buyers come)
	for k in 3: stall_local(h, F(3.0 + k * 5.0, 6.6), PI, ["cloth", "bronze", "apple"][k], k + 10)
	var d := VBox.new(0.05); d.box(F(6.5, 2.6, 0), F(9.5, 3.4, 1.0), Color8(104, 78, 52)); d.box(F(6.8, 2.9, 1.0), F(7.4, 3.2, 1.02), Color8(214, 204, 176))
	_mesh(h, d, "ClerkDesk"); VBox.collider(h, F(8.0, 3.0, 0.5), Vector3(3.0, 1.0, 0.8))
	_station(h, st, "market", F(8.0, 1.6))

## a market stall: a counter, four posts and a striped awning, goods on the counter
static func stall(root: Node3D, p: Vector2, yaw: float, goods: String, k: int) -> Node3D:
	var n := Node3D.new(); n.name = "Stall%d" % k; root.add_child(n); n.position = HollinsCross.L(p); n.rotation.y = yaw
	_stall_mesh(n, goods, k); VBox.collider(root, n.position + Vector3(0, 0.5, 0), Vector3(2.4, 1.0, 1.0), yaw)
	return n

static func stall_local(h: Node3D, at: Vector3, yaw: float, goods: String, k: int) -> void:
	var n := Node3D.new(); n.name = "Stall%d" % k; h.add_child(n); n.position = at; n.rotation.y = yaw
	_stall_mesh(n, goods, k); VBox.collider(h, at + Vector3(0, 0.5, 0), Vector3(2.4, 1.0, 1.0), yaw)

static func _stall_mesh(n: Node3D, goods: String, k: int) -> void:
	var v := VBox.new(0.05); var oak := Color8(104, 80, 56)
	var stripe: Color = [Color8(150, 60, 50), Color8(60, 90, 130), Color8(170, 140, 60), Color8(70, 110, 80)][k % 4]
	v.box(Vector3(-1.2, 0, -0.5), Vector3(1.2, 0.95, 0.5), oak)
	for x: float in [-1.15, 1.15]:
		for z: float in [-0.45, 0.45]: v.box(Vector3(x - 0.05, 0, z - 0.05), Vector3(x + 0.05, 2.2 if z < 0 else 2.0, z + 0.05), oak.darkened(0.1))
	for i in 26:
		for kk in 14:
			var x := -1.3 + i * 0.1; var z := -0.75 + kk * 0.1; var y := lerpf(2.25, 1.95, (z + 0.75) / 1.4)
			v.box(Vector3(x, y, z), Vector3(x + 0.1, y + 0.05, z + 0.1), stripe if (i / 3) % 2 else Color8(220, 210, 190), 0.02)
	var gc: Color = VoxelProps.C.get(goods, Color8(180, 160, 120))
	for i in 8: v.box(Vector3(-1.0 + i * 0.26, 0.95, -0.2), Vector3(-0.82 + i * 0.26, 1.08 + (i % 3) * 0.04, 0.2), gc, 0.08)
	var mi := v.node(Vector3.ZERO, "StallMesh"); n.add_child(mi)
