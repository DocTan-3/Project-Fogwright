extends Node
## which ground-kit pieces the roads and paths are made of (before and after the saddles are undone), and the odd ones
## near Hew's door: godot --headless --path . res://tests/road_pieces.tscn
func _ready() -> void:
	var s: Node = load("res://scenes/farhallow_voxel.tscn").instantiate(); add_child(s)
	for k in 2: await get_tree().physics_frame
	var lv := s.find_child("Level", true, false); if lv == null: lv = s
	var fh = lv.get("fh"); var o: Vector2 = fh.ORIGIN; var M: float = fh.MARGIN
	var rect := Rect2(-M - o.x, -M - o.y, 140 + 2 * M, 110 + 2 * M)
	var hf := Callable(lv, "_height"); var kf := Callable(lv, "_kind")
	var nx := int(rect.size.x); var nz := int(rect.size.y)
	var H := PackedFloat32Array(); H.resize((nx + 1) * (nz + 1))
	for j in nz + 1:
		for i in nx + 1: H[j * (nx + 1) + i] = snappedf(hf.call(rect.position + Vector2(i, j)), 0.5)
	for stage in ["before", "after"]:
		if stage == "after": print("SMOOTHED ", GroundKit._smooth_paths(H, nx, nz, hf, rect, kf))
		var counts := {}; var near := []
		for j in nz:
			for i in nx:
				var c := rect.position + Vector2(i + 0.5, j + 0.5)
				if kf.call(c, 0.0) != "path": continue
				var h := [H[j * (nx + 1) + i], H[j * (nx + 1) + i + 1], H[(j + 1) * (nx + 1) + i + 1], H[(j + 1) * (nx + 1) + i]]
				var pn := GroundKit._piece_name(h); counts[pn] = counts.get(pn, 0) + 1
				var pl := c + o
				if pl.x > 54 and pl.x < 74 and pl.y > 60 and pl.y < 80 and pn != "flat" and pn != "slope": near.append("%s@(%.1f,%.1f)" % [pn, pl.x, pl.y])
		print("PIECES ", stage, " ", counts)
		print("NEAR HEW ", stage, " ", near)
	get_tree().quit()
