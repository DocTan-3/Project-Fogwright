extends Node
## the ground along each road and lane, every metre: the plan height and the drawn (walked) ground, and the steepest
## steps, to find where a terrace or a hill stands across a street:  godot --headless --path . res://tests/road_profile.tscn
func _ready() -> void:
	var s: Node = load("res://scenes/farhallow_voxel.tscn").instantiate(); add_child(s)
	for k in 3: await get_tree().physics_frame
	var lv := s.find_child("Level", true, false); if lv == null: lv = s
	var fh = lv.get("fh"); var o: Vector2 = fh.ORIGIN
	var space := get_viewport().world_3d.direct_space_state
	for r in fh.PLAN.roads + fh.PLAN.lanes:
		var pts: Array = r.pts; var prev := NAN; var worst := 0.0; var at := Vector2.ZERO; var line := ""
		for k in pts.size() - 1:
			var a := Vector2(pts[k][0], pts[k][1]); var b := Vector2(pts[k + 1][0], pts[k + 1][1]); var n := int(a.distance_to(b))
			for t in n:
				var p := a.lerp(b, float(t) / n)
				var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(p.x - o.x, 40, p.y - o.y), Vector3(p.x - o.x, -10, p.y - o.y)))
				var y: float = hit.position.y if not hit.is_empty() else NAN
				if not is_nan(prev) and absf(y - prev) > worst: worst = absf(y - prev); at = p
				prev = y
				if t % 2 == 0:
					var nrm := (b - a).normalized().orthogonal() * (float(r.width) * 0.5 + 1.5); var side := ""
					for q in [p + nrm, p - nrm]:
						var h2 := space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(q.x - o.x, 40, q.y - o.y), Vector3(q.x - o.x, -10, q.y - o.y)))
						if not h2.is_empty() and absf(h2.position.y - y) > 0.9: side += "!"
					line += "%.1f%s " % [y, side]
		print("ROAD %s  steepest %.2f m/m at (%.0f, %.0f)\n   %s" % [r.name, worst, at.x, at.y, line])
	get_tree().quit()
