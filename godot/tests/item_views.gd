extends Node3D
## one character wearing the given items, from four sides (front, right, back, front-left three-quarter) and a close
## shot of the front-right; prints GROUND FAIL for anything below the ground
##   godot --path . --rendering-driver opengl3 res://tests/item_views.tscn -- items=a,b out=<png prefix> [people=] [sex=] [focus=1.5] [side=l|r] [clothes=1: the starter clothes under the items; default the bare body]
func _ready() -> void:
	var out := "/tmp/item"; var people := "hrimfolk"; var sex := "m"; var items := []; var focus := 1.4; var side := -1.0; var wardrobe := false
	for a in OS.get_cmdline_user_args():
		var kv := a.split("=")
		match kv[0]:
			"out": out = kv[1]
			"people": people = kv[1]
			"sex": sex = kv[1]
			"items": items = Array(kv[1].split(","))
			"focus": focus = float(kv[1])
			"side": side = 1.0 if kv[1] == "l" else -1.0
			"clothes": wardrobe = kv[1] == "1"
	var env := WorldEnvironment.new(); env.environment = Environment.new(); var e := env.environment
	var sky := Sky.new(); var sm := ProceduralSkyMaterial.new(); sky.sky_material = sm
	sm.sky_top_color = Color(0.42, 0.56, 0.74); sm.sky_horizon_color = Color(0.93, 0.78, 0.6); sm.ground_horizon_color = Color(0.93, 0.78, 0.6)
	e.background_mode = Environment.BG_SKY; e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; e.ambient_light_energy = 0.6; e.ambient_light_sky_contribution = 0.6
	e.tonemap_mode = Environment.TONE_MAPPER_ACES; e.tonemap_exposure = 0.9; add_child(env)
	var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-40, -20, 0); sun.light_color = Color(1.0, 0.85, 0.66); sun.light_energy = 0.9
	sun.shadow_enabled = true; sun.shadow_bias = 0.25; sun.shadow_normal_bias = 3.0; add_child(sun)
	var g := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(200, 200); g.mesh = pm
	var gm := StandardMaterial3D.new(); gm.albedo_color = Color(0.36, 0.42, 0.26); g.material_override = gm; add_child(g)
	var angles := [0.0, 90.0, 180.0, -40.0]
	for i in angles.size():
		var m := Equipment.dress(people, sex, items, wardrobe, true); add_child(m)
		m.position = Vector3(i * 1.4, 0, 0); m.rotation_degrees.y = angles[i]
		var low := INF
		for mi in m.find_children("*", "MeshInstance3D", true, false):
			if not (mi as MeshInstance3D).is_visible_in_tree(): continue
			var bb: AABB = (mi as MeshInstance3D).global_transform * (mi as MeshInstance3D).get_aabb()
			for k in 8: low = minf(low, bb.get_endpoint(k).y)
		if low < -0.01 and i == 0: print("GROUND FAIL: %.3f m below" % -low)
	var cam := Camera3D.new(); add_child(cam); get_viewport().size = Vector2i(2400, 1000); cam.fov = 34.0
	for sh in [["views", Vector3(2.1, 1.15, 5.6), Vector3(2.1, 0.95, 0)], ["close", Vector3(1.3 * side, focus + 0.2, 0.9), Vector3(0, focus, 0)]]:
		cam.position = sh[1]; cam.look_at(sh[2])
		for k in 6: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s_%s.png" % [out, sh[0]])
	print("VIEWS done")
	get_tree().quit()
