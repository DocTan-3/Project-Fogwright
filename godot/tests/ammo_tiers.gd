extends Node3D
## the ammunition holders at tiers 1-3 (quiver, bolt case, bullet pouch), one row each, seen from behind and to the right
##   godot --path . --rendering-driver opengl3 res://tests/ammo_tiers.tscn -- out=<png prefix>
func _ready() -> void:
	var out := "/tmp/ammo"
	for a in OS.get_cmdline_user_args():
		if a.begins_with("out="): out = a.substr(4)
	var env := WorldEnvironment.new(); env.environment = Environment.new(); var e := env.environment
	var sky := Sky.new(); var sm := ProceduralSkyMaterial.new(); sky.sky_material = sm
	sm.sky_top_color = Color(0.42, 0.56, 0.74); sm.sky_horizon_color = Color(0.93, 0.78, 0.6); sm.ground_horizon_color = Color(0.93, 0.78, 0.6)
	e.background_mode = Environment.BG_SKY; e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; e.ambient_light_energy = 0.5; e.ambient_light_sky_contribution = 0.6
	e.tonemap_mode = Environment.TONE_MAPPER_ACES; e.tonemap_exposure = 0.9; add_child(env)
	var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-35, 155, 0); sun.light_color = Color(1.0, 0.82, 0.62); sun.light_energy = 1.05
	sun.shadow_enabled = true; sun.shadow_bias = 0.25; sun.shadow_normal_bias = 3.0; add_child(sun)
	var g := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(200, 200); g.mesh = pm
	var gm := StandardMaterial3D.new(); gm.albedo_color = Color(0.36, 0.42, 0.26); g.material_override = gm; add_child(g)
	var kinds := ["quiver", "bolt_case", "bullet_pouch"]
	for r in kinds.size():
		for t in 3:
			var n: String = kinds[r] if t == 0 else "%s_t%d" % [kinds[r], t + 1]
			var m := Equipment.dress("hrimfolk", "m", [n], true, false); add_child(m)
			m.position = Vector3((2 - t) * 1.1, 0, r * 20.0); m.rotation_degrees.y = -30.0
			var l := Label3D.new(); l.text = "T%d" % (t + 1); l.font_size = 48; l.pixel_size = 0.0025; l.outline_size = 8; l.rotation_degrees.y = 180.0
			l.position = m.position + Vector3(0, 0.05, -0.6); add_child(l)
	var cam := Camera3D.new(); add_child(cam); get_viewport().size = Vector2i(2400, 1000); cam.fov = 32.0
	for r in kinds.size():
		cam.position = Vector3(1.1, 1.15, r * 20.0 - 3.6); cam.look_at(Vector3(1.1, 0.85, r * 20.0))
		for k in 6: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s_%s.png" % [out, kinds[r]])
	print("AMMO done")
	get_tree().quit()
