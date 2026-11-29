extends Node3D
## armour sets side by side, front row and back row, with labels; prints GROUND FAIL for anything below the ground
##   godot --path . --rendering-driver opengl3 res://tests/armour_sets.tscn -- sets=light_t3,medium_t1 out=<png prefix> [people=] [sex=]
func _ready() -> void:
	var out := "/tmp/armour"; var people := "hrimfolk"; var sex := "m"; var sets := ["light_t3"]
	for a in OS.get_cmdline_user_args():
		var kv := a.split("=")
		match kv[0]:
			"out": out = kv[1]
			"people": people = kv[1]
			"sex": sex = kv[1]
			"sets": sets = Array(kv[1].split(","))
	var env := WorldEnvironment.new(); env.environment = Environment.new(); var e := env.environment
	var sky := Sky.new(); var sm := ProceduralSkyMaterial.new(); sky.sky_material = sm
	sm.sky_top_color = Color(0.42, 0.56, 0.74); sm.sky_horizon_color = Color(0.93, 0.78, 0.6); sm.ground_horizon_color = Color(0.93, 0.78, 0.6)
	e.background_mode = Environment.BG_SKY; e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; e.ambient_light_energy = 0.5; e.ambient_light_sky_contribution = 0.6
	e.tonemap_mode = Environment.TONE_MAPPER_ACES; e.tonemap_exposure = 0.9; add_child(env)
	var g := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(200, 200); g.mesh = pm
	var gm := StandardMaterial3D.new(); gm.albedo_color = Color(0.36, 0.42, 0.26); g.material_override = gm; add_child(g)
	var n := sets.size()
	for r in 2:
		var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-35, -25 + 180 * r, 0); sun.light_color = Color(1.0, 0.82, 0.62)
		sun.light_energy = 0.6; sun.shadow_enabled = r == 0; add_child(sun)
		for i in n:
			var m := Equipment.dress(people, sex, Equipment.set_items(sets[i]), true, true); add_child(m)
			m.position = Vector3(i * 1.2, 0, r * 30.0)
			var low := INF
			for mi in m.find_children("*", "MeshInstance3D", true, false):
				if not (mi as MeshInstance3D).is_visible_in_tree(): continue
				var bb: AABB = (mi as MeshInstance3D).global_transform * (mi as MeshInstance3D).get_aabb()
				for k in 8: low = minf(low, bb.get_endpoint(k).y)
			if low < -0.01: print("GROUND FAIL %s: %.3f m below" % [sets[i], -low])
			var l := Label3D.new(); l.text = String(sets[i]).replace("_t", " T"); l.font_size = 40; l.pixel_size = 0.0025; l.outline_size = 8
			l.position = m.position + Vector3(0, 0.05, 0.7 if r == 0 else -0.7)
			if r == 1: l.rotation_degrees.y = 180.0
			add_child(l)
	var cam := Camera3D.new(); add_child(cam); get_viewport().size = Vector2i(2400, 1000); cam.fov = 36.0
	var cx := (n - 1) * 0.6; var dist := maxf(4.0, n * 1.05)
	for sh in [["front", Vector3(cx, 1.2, dist), Vector3(cx, 0.95, 0)], ["back", Vector3(cx, 1.2, 30.0 - dist), Vector3(cx, 0.95, 30.0)]]:
		cam.position = sh[1]; cam.look_at(sh[2])
		for k in 6: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s_%s.png" % [out, sh[0]])
	print("ARMOUR done")
	get_tree().quit()
