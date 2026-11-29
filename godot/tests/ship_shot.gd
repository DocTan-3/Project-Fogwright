## The last ship (scripts/voxel/ship_kit.gd) on its own in daylight, from the pier side, the bow, the stern and on deck:
##   xvfb-run godot --path . --rendering-driver opengl3 res://tests/ship_shot.tscn -- out=/tmp/ship
extends Node3D

var n := 0
var out := "/tmp/ship"
var views := [[Vector3(-3, 4, -16), Vector3(0, 2.5, 0)], [Vector3(15, 4, -6), Vector3(5, 2.5, 0)], [Vector3(-14, 5, 5), Vector3(-6, 2.5, 0)], [Vector3(4, 3.6, -1.2), Vector3(-5, 2.6, 0.5)], [Vector3(-1, 1.6, -7.5), Vector3(-0.3, 1.6, -2)]]

func _ready() -> void:
	for a in OS.get_cmdline_user_args(): if a.begins_with("out="): out = a.substr(4)
	var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-40, 35, 0); sun.shadow_enabled = true; add_child(sun)
	var env := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0.62, 0.7, 0.78)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(0.62, 0.64, 0.68); e.ambient_light_energy = 0.8; env.environment = e; add_child(env)
	var sea := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(80, 80); sea.mesh = pm
	var sm := StandardMaterial3D.new(); sm.albedo_color = Color(0.27, 0.38, 0.42, 0.85); sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; sea.material_override = sm; add_child(sea)
	var pier := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(6, 0.2, 3); pier.mesh = bm; pier.position = Vector3(-0.3, 0.9, -5.8); add_child(pier)
	add_child(ShipKit.build(1.0))
	var cam := Camera3D.new(); cam.name = "Cam"; cam.fov = 60; add_child(cam); cam.current = true

func _process(_d: float) -> void:
	n += 1
	var v := (n - 4) / 4
	if v >= views.size(): get_tree().quit(); return
	if (n - 4) % 4 == 0 and n >= 4: ($Cam as Camera3D).look_at_from_position(views[v][0], views[v][1])
	if (n - 4) % 4 == 3 and n >= 4: get_viewport().get_texture().get_image().save_png("%s_%d.png" % [out, v])
