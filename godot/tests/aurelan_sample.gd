extends Node
## renders of the Aurelan sample building (KitLayouts.AURELAN_TEAHOUSE) on flat turf, the Hrimfolk by its door for scale.
##   godot --path . --rendering-driver opengl3 res://tests/aurelan_sample.tscn -- out=<png prefix>
var out := "/tmp/au"; var n := 0; var cam: Camera3D

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("out="): out = a.split("=")[1]
	var ps := load("res://scenes/kit_room.tscn") as PackedScene; var sc := ps.instantiate()
	sc.get_node("Level").layout_name = "none"; add_child(sc)
	var b := BuildingKit.build(KitLayouts.AURELAN_TEAHOUSE); add_child(b)
	print("AURELAN %d tris %d ms" % [b.get_meta("triangles"), b.get_meta("build_ms")])
	var pl := sc.get_node("Player") as Node3D; pl.global_position = Vector3(5.0, 0.1, 2.2)
	cam = Camera3D.new(); add_child(cam); cam.fov = 55; cam.current = true
	for k in 20: await get_tree().physics_frame
	await _shot("front", Vector3(-6.0, 4.0, 14.0), Vector3(7.0, 4.0, -3.0))
	await _shot("boiler", Vector3(19.0, 3.5, 9.0), Vector3(12.0, 4.0, -3.0))
	await _shot("close", Vector3(3.0, 1.8, 5.0), Vector3(6.0, 2.6, 0.0))
	await _shot("roof", Vector3(-3.0, 9.0, 6.0), Vector3(5.0, 6.0, -4.0))
	get_tree().quit()

func _shot(name: String, from: Vector3, at: Vector3) -> void:
	cam.global_position = from; cam.look_at(at)
	for k in 12: await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s_%02d_%s.png" % [out, n, name]); n += 1
