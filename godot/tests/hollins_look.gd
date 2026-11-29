## Hollin's Cross on its own (scripts/prologue/hollins_cross.gd, built round the last ship), from the views that matter:
##   xvfb-run godot --path . --rendering-driver opengl3 res://tests/hollins_look.tscn -- out=/tmp/hc [bake] [only=3,4]
## (bake: the kit buildings are baked to assets/voxel/baked/hollins_NN.scn as they are built)
extends Node3D

var n := 0
var out := "/tmp/hc"
var only := []
var views := []   # [name, eye (plan x, plan y, height above ground), target (plan x, plan y, height above ground)]
var hc: Node3D

func P(v: Vector3) -> Vector3: return HollinsCross.L(Vector2(v.x, v.y), v.z)

func _ready() -> void:
	var bake := false
	for a in OS.get_cmdline_user_args():
		if a.begins_with("out="): out = a.substr(4)
		if a == "bake": bake = true
		if a.begins_with("only="): for s in a.substr(5).split(","): only.append(int(s))
	var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-38, -35, 0); sun.shadow_enabled = true; sun.light_color = Color(1.0, 0.92, 0.8); add_child(sun)
	var env := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0.62, 0.72, 0.82)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(0.62, 0.64, 0.68); e.ambient_light_energy = 0.8
	e.fog_enabled = true; e.fog_density = 0.0025; e.fog_light_color = Color(0.8, 0.82, 0.86); env.environment = e; add_child(env)
	var sea := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(900, 900); sea.mesh = pm
	var sm := StandardMaterial3D.new(); sm.albedo_color = Color(0.27, 0.38, 0.42, 0.85); sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; sm.roughness = 0.15; sea.material_override = sm; add_child(sea)
	var ship := ShipKit.build(1.0); add_child(ship)
	var t0 := Time.get_ticks_msec()
	hc = HollinsCross.build(self, ship, bake); hc.visible = true
	print("HOLLINS-LOOK built in %d ms" % (Time.get_ticks_msec() - t0))
	(hc.get_meta("glow") as Node3D).visible = true
	views = [["top", Vector3(110, 175, 150), Vector3(112, 85, 0)], ["harbour", Vector3(95, 150.5, 1.7), Vector3(97, 100, 3)],
		["plaza", Vector3(84, 112, 1.7), Vector3(110, 88, 3)], ["bridge", Vector3(124, 96.5, 2.2), Vector3(178, 90, 2)],
		["yard_forge", Vector3(178, 77, 1.8), Vector3(181, 90, 1.2)], ["yard_back", Vector3(180, 86, 2.4), Vector3(178, 70, 1)],
		["woodlot", Vector3(46, 70, 1.7), Vector3(34, 50, 3)], ["meadow", Vector3(186, 58, 2.0), Vector3(178, 32, 1)],
		["quarry", Vector3(216, 40, 2.5), Vector3(233, 24, 0)], ["wreck", Vector3(28, 158, 2.5), Vector3(15, 168, 0.5)],
		["arrival", Vector3(100, 215, 6), Vector3(100, 120, 4)], ["lantern_road", Vector3(104, 78, 1.7), Vector3(115, 20, 6)]]
	var cam := Camera3D.new(); cam.name = "Cam"; cam.fov = 62; cam.far = 3000; add_child(cam); cam.current = true

func _process(_d: float) -> void:
	n += 1
	var i := (n - 6) / 5
	if n < 6: return
	if i >= views.size(): print("HOLLINS-LOOK done"); get_tree().quit(); return
	if not only.is_empty() and not i in only: n += 4; return
	var v: Array = views[i]
	if (n - 6) % 5 == 0: ($Cam as Camera3D).look_at_from_position(P(v[1]), P(v[2]))
	if (n - 6) % 5 == 4: get_viewport().get_texture().get_image().save_png("%s_%02d_%s.png" % [out, i, v[0]]); print("SHOT ", v[0])
