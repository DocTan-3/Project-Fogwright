## A log stood on end for splitting (beat 1, Dunn's wood): the first thing the player swings at. One clean blow in reach
## and in the arc splits it, the halves falling apart; it knocks like wood, not flesh.
class_name ChopLog
extends Node3D

signal split
var radius := 0.2
var done := false
var halves: Array[Node3D] = []

func _ready() -> void:
	add_to_group("hittable")
	var bark := Color8(96, 74, 52); var bark_d := Color8(74, 58, 42); var grain := Color8(196, 160, 110)
	for side in [-1, 1]:   # two halves, side by side: split, they fall apart
		var v := VBox.new(0.025)
		for i in range(-6, 7):
			for k in range(-6, 7):
				if Vector2(i + 0.5, k + 0.5).length() > 6.3: continue
				if (i + 0.5) * side < 0: continue
				for j in 18:
					var rim := Vector2(i + 0.5, k + 0.5).length() > 5.2
					var c := (bark if (hash(Vector3i(i, j, k)) % 3) else bark_d) if rim else grain
					if j == 17 and not rim: c = grain.lightened(0.1) if (i + k) % 3 else grain.darkened(0.15)
					v.put(Vector3i(i, j, k), c, 0.04)
		var mi := MeshInstance3D.new(); mi.mesh = v.mesh(); mi.material_override = Vox.grain_material(0.025)
		var h := Node3D.new(); h.add_child(mi); add_child(h); halves.append(h)

func hit_sound() -> String: return "guard_wood"

func take_hit(_amount: float, from_dir: Vector3) -> void:
	if done: return
	done = true; remove_from_group("hittable")
	# the log turns to take the blow along its split, and the halves fall away to either side
	if from_dir.length() > 0.1: rotation.y = atan2(from_dir.x, from_dir.z)
	for k in 2:
		var h := halves[k]; var s := -1.0 if k == 0 else 1.0
		var t := create_tween().set_parallel().set_trans(Tween.TRANS_QUAD)
		t.tween_property(h, "position", h.position + Vector3(s * 0.16, 0, 0), 0.25)
		t.tween_property(h, "rotation", Vector3(0, 0, s * 1.45), 0.3).set_ease(Tween.EASE_IN)
	split.emit()
