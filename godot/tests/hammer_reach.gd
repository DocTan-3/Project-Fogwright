## Where Dunn's hammer head is at the moment of the strike, in his own frame (forward +Z): searched over the strike pose so
## the head lands flat at the anvil face's height; the forge then puts the anvil under it.
extends Node3D

var v: PrologueVillager
var cfgs: Array = []
var i := -1
var wait := 0
var best := []; var best_s := 1e9

func _ready() -> void:
	v = PrologueVillager.make("ferrin", "m", ["hammer"], 2, "Dunn")
	add_child(v); v.working = "hammer"; v.set_physics_process(false)
	for up in [30.0, 45.0, 60.0, 75.0]:
		for lo in [0.0, 20.0, 40.0]:
			for lean in [10.0, 20.0, 30.0]:
				for wr in [-90.0, -60.0, -30.0, 0.0, 30.0, 60.0, 90.0]:
					cfgs.append([up, lo, 14.0, lean, wr])

func _head() -> Array:
	var w := v.find_child("weapon_hand_r", true, false) as MeshInstance3D
	var hand := (v.find_child("hand_r", true, false) as Node3D).global_position
	var pts: Array = []; var far := 0.0
	for f in w.mesh.get_faces():
		var q: Vector3 = w.global_transform * f; pts.append(q); far = maxf(far, q.distance_to(hand))
	var head := Vector3.ZERO; var k := 0
	for q in pts:
		if q.distance_to(hand) > far * 0.8: head += q; k += 1
	return [head / k - v.global_position, hand - v.global_position]

func _process(_d: float) -> void:
	if wait > 0:
		wait -= 1; v._t = 0.7 * 1.15 + 0.001; v._pose(0.0); return
	if i >= 0:
		var r := _head(); var h: Vector3 = r[0]; var hd: Vector3 = r[1]
		var s := absf(h.y - 0.84) * 3.0 + absf(h.y - hd.y) * 0.6 + maxf(0.0, 0.5 - h.z) * 3.0 + absf(h.x) * 0.4
		if s < best_s: best_s = s; best = [cfgs[i], h, hd]
	i += 1
	if i >= cfgs.size():
		print("BEST ", best, " score ", best_s); get_tree().quit(); return
	v.ham = cfgs[i]; wait = 3
