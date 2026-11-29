## Hollin's Cross (lore.md: the starter port, a crossroads where all peoples meet, where Farhallow's survivors come
## ashore; Aldrath's outer city about 2 km to its north): the last stage of the prologue, built round the ship where it
## lies after the crossing. A stone quay with the ship tied up along it, the harbour's houses in a row behind, a plaza
## with Hollin's great waystone and its lamp (the Fog-pusher lamps' mother), and the road north to Aldrath, whose glow
## stands over the horizon. Built hidden while the ship is at sea; shown when it comes in.
##   var hc := HollinsCross.build(level, ship, buildings)   # ship: the LastShip node; buildings: kit holders to copy
class_name HollinsCross
extends RefCounted

const DECK := 1.0              # the quay's top: the height the gangplank's foot is made for (village_dress.gd DECK)
const QUAY_EDGE := -4.3        # in the ship's frame: the hull's side and 2 m of water, then stone
const QUAY_BACK := -19.0
const ROW := -22.0             # the houses' fronts

static func build(level: Node3D, ship: Node3D, buildings: Array) -> Node3D:
	var root := Node3D.new(); root.name = "HollinsCross"; level.add_child(root)
	root.global_position = Vector3(ship.global_position.x, 0.0, ship.global_position.z)
	_ground(root)
	_quay(root)
	_houses(root, buildings)
	_plaza(root)
	_dress(root)
	var glow := _aldrath_glow(level); glow.global_position = root.global_position + Vector3(0, 230, -1400); glow.visible = false
	root.set_meta("glow", glow)
	root.visible = false
	return root

## the ground behind the quay: flat by the water, rising gently inland toward the road north (the ground kit)
static func _ground(root: Node3D) -> void:
	var h := func(p: Vector2) -> float: return DECK + maxf(0.0, -p.y - 40.0) * 0.06
	var kind := func(p: Vector2, _s: float) -> String:
		if absf(p.x) < 3.2 + maxf(0.0, -p.y - 60.0) * 0.0 and p.y < -30.0: return "path"   # the road north
		if p.y > -40.0 and p.y < -26.0 and absf(p.x) < 14.0: return "path"                   # the plaza
		if p.y > QUAY_BACK - 4.0: return "path"                                              # the street along the quay
		return "grass"
	var g := GroundKit.build(h, Rect2(-70, -110, 140, 100), kind, 3.0, 11)
	g.position = Vector3(0, 0, 0); root.add_child(g)

## dressed stone, 25 cm blocks: a top course of flags with a kerb of bigger coping stones along the water's edge, the
## wall face down into the sea, bollards for the ship's lines
static func _quay(root: Node3D) -> void:
	var v := VBox.new(0.25)
	var stone := Color8(150, 144, 132); var stone_d := Color8(118, 112, 104); var cope := Color8(170, 164, 150)
	var x0 := -128; var x1 := 128; var z1 := int(QUAY_EDGE / 0.25); var z0 := int(QUAY_BACK / 0.25)
	var top := int(DECK / 0.25) - 1
	for i in range(x0, x1):
		for k in range(z0, z1):
			var c := stone if (hash(Vector2i(i / 3, k / 2)) % 4) else stone_d
			if k >= z1 - 2: c = cope
			v.put(Vector3i(i, top, k), c, 0.04)
		for j in range(-6, top):   # the wall face, down into the water
			v.put(Vector3i(i, j, z1 - 1), stone_d if (i + j) % 3 else stone, 0.05)
	var mi := v.node(Vector3.ZERO, "Quay"); root.add_child(mi)
	VBox.collider(root, Vector3(0, DECK - 0.5, (QUAY_EDGE + QUAY_BACK) * 0.5), Vector3(64.0, 1.0, QUAY_EDGE - QUAY_BACK))
	var b := VBox.new(0.05)
	for x in [-24.0, -12.0, 8.0, 20.0]:
		b.box(Vector3(x - 0.15, DECK, QUAY_EDGE - 0.6), Vector3(x + 0.15, DECK + 0.55, QUAY_EDGE - 0.3), Color8(46, 44, 44))
		b.box(Vector3(x - 0.22, DECK + 0.5, QUAY_EDGE - 0.67), Vector3(x + 0.22, DECK + 0.6, QUAY_EDGE - 0.23), Color8(60, 58, 56))
	var bm := b.node(Vector3.ZERO, "Bollards"); root.add_child(bm)
	# the ship's lines out to the bollards (rope: lines)
	var rope := ImmediateMesh.new(); rope.surface_begin(Mesh.PRIMITIVE_LINES)
	for x in [-12.0, 8.0]:
		rope.surface_add_vertex(Vector3(x, DECK + 0.55, QUAY_EDGE - 0.45)); rope.surface_add_vertex(Vector3(x * 0.5, 2.6, -2.2))
	rope.surface_end()
	var rm := MeshInstance3D.new(); rm.mesh = rope; var mat := StandardMaterial3D.new(); mat.albedo_color = Color8(60, 52, 44); mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rm.material_override = mat; root.add_child(rm)

## the harbour row: houses copied from the kit's buildings, their doors to the quay, a gap in the middle for the plaza
static func _houses(root: Node3D, buildings: Array) -> void:
	var xs := [-46.0, -31.0, -18.0, 18.0, 31.0, 46.0]
	for k in mini(buildings.size(), xs.size()):
		var src: Node3D = buildings[k][0]; var foot: Array = buildings[k][1]
		var n := src.duplicate() as Node3D; n.name = "Harbour%d" % k; root.add_child(n)
		# turned half round, the door side (the plan's -v) faces the quay; its front edge on the row
		n.rotation = Vector3(0, PI, 0)
		var w := float(foot[2]) - float(foot[0])
		var x: float = xs[k] + (float(foot[0]) + float(foot[2])) * 0.5
		n.position = Vector3(x, DECK, ROW + float(foot[1]))
		n.set_meta("width", w)

## the plaza where the roads cross: Hollin's great waystone, his lamp burning on it, steps round its foot
static func _plaza(root: Node3D) -> void:
	var c := Vector3(0, DECK, -33.0)
	var ws := Vox.prop("res://assets/props/fogwright/Waystone_Village.glb")
	if ws: root.add_child(ws); ws.position = c; ws.scale = Vector3.ONE * 2.2; ws.name = "HollinStone"
	var v := VBox.new(0.25); var st := Color8(160, 152, 138); var st_d := Color8(128, 122, 112)
	for i in range(-12, 13):
		for k in range(-12, 13):
			var r := Vector2(i + 0.5, k + 0.5).length()
			if r > 12.0: continue
			v.put(Vector3i(i, 0, k), st if (i + k) % 2 else st_d, 0.04)
			if r < 8.0: v.put(Vector3i(i, 1, k), st, 0.04)
	var step := v.node(Vector3.ZERO, "StoneSteps"); root.add_child(step); step.position = c
	VBox.collider(root, c + Vector3(0, 0.25, 0), Vector3(4.0, 0.5, 4.0))
	VBox.collider(root, c + Vector3(0, 0.12, 0), Vector3(6.0, 0.25, 6.0))
	var lamp := VoxelProps.flame(0.6, true); root.add_child(lamp); lamp.position = c + Vector3(0, 6.2, 0); lamp.name = "HollinLampGreat"
	var l := lamp.get_child(lamp.get_child_count() - 1)
	if l is OmniLight3D: (l as OmniLight3D).light_energy = 3.0; (l as OmniLight3D).omni_range = 18.0

## the quay's clutter: cargo, a cart, lamp posts, a crane
static func _dress(root: Node3D) -> void:
	var items := [["crate", 1.0, 0.9, Vector3(-20, 0, -9)], ["crate", 0.9, 0.8, Vector3(-19, 0, -10.2)], ["barrel", 0.6, 0.9, Vector3(-16.5, 0, -8)],
		["barrel", 0.6, 0.9, Vector3(-15.8, 0, -8.8)], ["sacks", 1.2, 0.6, Vector3(13, 0, -9)], ["sacks", 1.0, 0.5, Vector3(14.2, 0, -10)],
		["cart", 2.4, 1.4, Vector3(24, 0, -13)], ["crate", 1.0, 0.9, Vector3(26.5, 0, -9)], ["keg", 0.5, 0.6, Vector3(-27, 0, -12)],
		["lobster pots", 1.2, 0.7, Vector3(-36, 0, -8)], ["net rack", 3.0, 1.8, Vector3(36, 0, -15)], ["notice post", 0.8, 2.0, Vector3(6, 0, -24)]]
	for it in items:
		var m := VoxelProps.mesh(it[0], it[1], it[2])
		if m == null: continue
		var mi := MeshInstance3D.new(); mi.mesh = m; mi.material_override = Vox.grain_material(0.05); root.add_child(mi)
		mi.position = it[3] + Vector3(0, DECK, 0); mi.rotation.y = hash(it[3]) % 7 * 0.4
		VBox.collider(root, mi.position + Vector3(0, it[2] * 0.5, 0), Vector3(it[1], it[2], it[1]), mi.rotation.y)
	for x in [-30.0, -10.0, 10.0, 30.0]:   # lamp posts along the quay, lit
		var v := VBox.new(0.05)
		v.box(Vector3(-0.08, 0, -0.08), Vector3(0.08, 3.2, 0.08), Color8(46, 44, 44)); v.box(Vector3(-0.2, 3.2, -0.2), Vector3(0.2, 3.3, 0.2), Color8(60, 58, 56))
		var mi := v.node(Vector3.ZERO, "LampPost"); root.add_child(mi); mi.position = Vector3(x, DECK, QUAY_BACK + 1.0)
		var f := VoxelProps.flame(0.18, true); mi.add_child(f); f.position = Vector3(0, 3.35, 0)
		VBox.collider(root, mi.position + Vector3(0, 1.6, 0), Vector3(0.2, 3.2, 0.2))
	# a harbour crane: a timber mast and jib over the quay
	var cr := VBox.new(0.1); var oak := Color8(92, 70, 50)
	cr.box(Vector3(-0.25, 0, -0.25), Vector3(0.25, 7.0, 0.25), oak); cr.beam(Vector3(0, 6.6, 0), Vector3(0, 7.4, 6.0), 0.2, oak)
	cr.box(Vector3(-0.6, 0, -0.6), Vector3(0.6, 0.4, 0.6), Color8(70, 66, 60))
	var crm := cr.node(Vector3.ZERO, "Crane"); root.add_child(crm); crm.position = Vector3(-6, DECK, -14)
	VBox.collider(root, crm.position + Vector3(0, 3.5, 0), Vector3(0.6, 7.0, 0.6))

## Aldrath's glow over the northern horizon: a pale gold column into the sky, not lit by the fog (never solid)
static func _aldrath_glow(root: Node3D) -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.name = "AldrathGlow"; var cm := CylinderMesh.new(); cm.top_radius = 10.0; cm.bottom_radius = 40.0; cm.height = 500.0; cm.radial_segments = 16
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
	root.add_child(mi)
	return mi
