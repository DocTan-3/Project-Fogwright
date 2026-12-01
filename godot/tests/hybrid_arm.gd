extends Node3D
## the hybrid art-style sample: a character wearing the voxel veteran_iron_arm with its frame rebuilt from MechKit's smooth
## parts (the voxel fist kept); front, outer side, back three-quarter and a close-up; prints the arm's triangle counts
##   godot --path . --rendering-driver opengl3 res://tests/hybrid_arm.tscn -- out=<png prefix> [people=] [sex=] [bend=deg] [clip=1: the elbow bending, frames] [merge=0: the parts unmerged]
func _ready() -> void:
	var out := "/tmp/hy/arm"; var people := "hrimfolk"; var sex := "m"; var bend := 0.0; var clip := false; var merged := true
	for a in OS.get_cmdline_user_args():
		var kv := a.split("=")
		match kv[0]:
			"out": out = kv[1]
			"people": people = kv[1]
			"sex": sex = kv[1]
			"bend": bend = float(kv[1])
			"clip": clip = true
			"merge": merged = kv[1] != "0"
	var env := WorldEnvironment.new(); env.environment = Environment.new(); var e := env.environment
	var sky := Sky.new(); var sm := ProceduralSkyMaterial.new(); sky.sky_material = sm
	sm.sky_top_color = Color(0.42, 0.56, 0.74); sm.sky_horizon_color = Color(0.93, 0.78, 0.6); sm.ground_horizon_color = Color(0.93, 0.78, 0.6)
	e.background_mode = Environment.BG_SKY; e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; e.ambient_light_energy = 0.6; e.ambient_light_sky_contribution = 0.6
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_mode = Environment.TONE_MAPPER_ACES; e.tonemap_exposure = 0.9; add_child(env)
	var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-40, -20, 0); sun.light_color = Color(1.0, 0.85, 0.66); sun.light_energy = 0.9
	sun.shadow_enabled = true; sun.shadow_bias = 0.25; sun.shadow_normal_bias = 3.0; add_child(sun)
	var g := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(200, 200); g.mesh = pm
	var gm := StandardMaterial3D.new(); gm.albedo_color = Color(0.36, 0.42, 0.26); g.material_override = gm; add_child(g)
	# the flesh arm's size, from the plain body
	var plain := Equipment.dress(people, sex, [], true, true)
	var ab: AABB = (plain.find_child("arm_upper_r", true, false) as MeshInstance3D).get_aabb()
	plain.free()
	var angles := [0.0, 90.0, 180.0, -40.0]
	for i in angles.size():
		var m := Equipment.dress(people, sex, ["veteran_iron_arm"], true, true); add_child(m)
		var parts := MechKit.hybrid_arm(m, ab.size.x, ab.size.z, merged)
		if i == 0: print("TRIS smooth parts: upper %d, forearm %d" % [MechKit.tris(parts[0]), MechKit.tris(parts[1])])
		if i == 0:
			print("TRIS smooth hand: %d" % MechKit.tris(parts[2]))
			var calls := 0
			for p in parts: calls += (p as Node).find_children("*", "MeshInstance3D", true, false).size()
			print("DRAW CALLS for the arm: %d meshes" % calls)
		if bend != 0.0: MechKit.bend_elbow(m, bend)
		m.position = Vector3(i * 1.4, 0, 0); m.rotation_degrees.y = angles[i]
	# a fifth, the elbow bent and the hand half open, to show the finger hinges and tendons from the palm side
	var m5 := Equipment.dress(people, sex, ["veteran_iron_arm"], true, true); add_child(m5)
	MechKit.hybrid_arm(m5, ab.size.x, ab.size.z); m5.position = Vector3(7.0, 0, 0)
	MechKit.bend_elbow(m5, 75.0); MechKit.curl(m5, 0.35)
	var vox := Equipment.dress(people, sex, ["veteran_iron_arm"], true, true)
	var vt := 0
	for n in vox.find_children("*", "MeshInstance3D", true, false):
		if String(n.get_meta("piece", "")) in ["cyber@arm_upper_r", "cyber@arm_lower_r"]: vt += MechKit.tris(n)
		if String(n.get_meta("piece", "")) == "cyber@hand_r": print("TRIS voxel fist (kept): %d" % MechKit.tris(n))
	print("TRIS voxel frame it replaces: %d" % vt)
	vox.free()
	var cam := Camera3D.new(); add_child(cam); get_viewport().size = Vector2i(2400, 1000); cam.fov = 34.0
	if clip:   # the elbow bending and the hand opening, from the outer side: frames <out>_clip_NN.png
		get_viewport().size = Vector2i(900, 1000)
		cam.position = Vector3(1.4, 1.0, 1.55); cam.look_at(Vector3(1.4, 0.86, 0.3))
		var n := 24
		for f in n:
			var t := 0.5 - 0.5 * cos(TAU * f / n)
			for ch in get_children():
				if ch is Node3D and ch.find_child("pinion", true, false) != null:
					MechKit.bend_elbow(ch, 85.0 * t); MechKit.curl(ch, 1.0 - 0.75 * t)
			for k in 3: await get_tree().process_frame
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png("%s_clip_%02d.png" % [out, f])
		print("CLIP done"); get_tree().quit(); return
	var hp: Vector3 = (m5.find_child("hand_r", true, false) as Node3D).global_position + Vector3(0, -0.06, 0.04)
	for sh in [["shoulder_back", Vector3(-0.95, 1.6, -0.75), Vector3(-0.33, 1.15, -0.05)], ["shoulder_front", Vector3(-1.0, 1.45, 0.75), Vector3(-0.33, 1.12, 0.0)], ["palm", hp + Vector3(-0.42, 0.12, 0.42), hp + Vector3(0, 0, 0.03)], ["views", Vector3(2.1, 1.0, 4.6), Vector3(2.1, 0.95, 0)], ["close", Vector3(-1.15, 1.05, 1.15), Vector3(-0.36, 0.84, 0)], ["hand", Vector3(-0.62, 0.72, 0.42), Vector3(-0.36, 0.6, 0.02)],
			["side", Vector3(1.4, 1.0, 1.65), Vector3(1.4, 0.84, 0.3)]]:
		cam.position = sh[1]; cam.look_at(sh[2])
		for k in 6: await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s_%s.png" % [out, sh[0]])
	print("VIEWS done")
	get_tree().quit()
