## A Farhallow villager in the prologue: a voxel person of their people (Equipment.dress), walking with VoxelWalk,
## standing at their work, turning their head to the player nearby, and, when told, walking or running a route
## (go). `greyed` is the half-changed look of beat 5: grey veins over the skin, the colour going out of them, and
## a body that moves wrongly (twitches, a dragged step, the head at an angle).
class_name PrologueVillager
extends CharacterBody3D

signal arrived
signal struck                 # the hammer came down (the smith at the anvil): sparks and a ring
var display_name := ""
var model: Node3D
var walk: VoxelWalk
var route: Array = []        # Vector3 points still to walk
var speed := 1.6
var player: Node3D
var working := ""            # "hammer", "mend", "": an idle motion at their work
var greyed := 0.0            # 0..1
var _t := 0.0
var _twitch := 0.0
var _sidesteps := 0
var _stuck := 0.0; var _last := Vector3.ZERO; var _side := 1.0   # walking into something: step round it
var _head: Node3D
const GRAVITY := 14.0
var ham := [45.0, 0.0, 14.0, 10.0, 90.0]   # the strike pose in degrees: arm forward, elbow, arm in, lean, wrist (tests/hammer_reach.gd searched it)
var _tool: Node3D; var _tool_rest := Basis()

static func make(people: String, sex: String, worn: Array, face: int, name_: String, look := {}) -> PrologueVillager:
	var v := PrologueVillager.new(); v.name = name_.replace(" ", ""); v.display_name = name_
	var cs := CollisionShape3D.new(); var cap := CapsuleShape3D.new(); cap.radius = 0.28; cap.height = 1.6; cs.shape = cap; cs.position.y = 0.8; v.add_child(cs)
	var holder := Node3D.new(); holder.name = "Model"; v.add_child(holder)
	var m := Equipment.dress(people, sex, worn, true, true, face, 0.0, 0.0, look)
	if m: holder.add_child(m)
	v.model = holder
	v.walk = VoxelWalk.new(); v.walk.name = "Walk"; v.add_child(v.walk)
	v.collision_layer = 2; v.collision_mask = 1   # on their own layer: they walk round the world, not into each other or you
	return v

func _ready() -> void:
	_head = model.find_child("head", true, false) as Node3D
	_t = randf() * 10.0

func go(points: Array, spd := 1.6) -> void:
	route = points.duplicate(); speed = spd

func face(p: Vector3) -> void:
	var d := p - global_position; if Vector2(d.x, d.z).length() > 0.05: model.rotation.y = atan2(d.x, d.z)

func _physics_process(delta: float) -> void:
	_t += delta
	var v := Vector3.ZERO
	if not route.is_empty():
		var to: Vector3 = route[0] - global_position; to.y = 0
		if to.length() < 0.4:
			route.pop_front(); _sidesteps = maxi(0, _sidesteps - 1)
			if route.is_empty(): arrived.emit()
		else:
			var sp := speed
			if greyed > 0.5: sp *= 0.55 + 0.45 * absf(sin(_t * 2.1))   # a dragged, uneven step
			v = to.normalized() * sp
			# no headway for a moment: something is in the way, so step aside round it (alternating sides) and go on
			_stuck += delta
			if _stuck > 0.6:
				if global_position.distance_to(_last) < 0.25 * sp * 0.6:
					# step aside round it, alternating sides; a full stride where there is ground to step onto, a short one
					# where there is not (on a pier, the edge is a drop into the sea)
					var side := Vector3(-to.z, 0, to.x).normalized() * _side
					var d := 1.4
					var space := get_world_3d().direct_space_state
					var probe := global_position + side * d + Vector3(0, 1.0, 0)
					var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(probe, probe + Vector3(0, -2.5, 0), 1))
					if hit.is_empty() or hit.position.y < global_position.y - 0.5: d = 0.5
					if _sidesteps >= 6:   # going round in circles: give up the detours and go straight on
						for k in _sidesteps: if route.size() > 1: route.pop_front()
						_sidesteps = 0
					route.push_front(global_position + side * d + to.normalized() * 0.6); _side = -_side; _sidesteps += 1
				_stuck = 0.0; _last = global_position
			model.rotation.y = lerp_angle(model.rotation.y, atan2(v.x, v.z), 1.0 - exp(-8.0 * delta))
	velocity.x = lerpf(velocity.x, v.x, 1.0 - exp(-10.0 * delta)); velocity.z = lerpf(velocity.z, v.z, 1.0 - exp(-10.0 * delta))
	velocity.y = 0.0 if is_on_floor() else velocity.y - GRAVITY * delta
	move_and_slide()
	_pose(delta)

func _pose(delta: float) -> void:
	var ex := {}
	if route.is_empty() and player and greyed < 0.5 and _head:   # turn the head toward the player close by
		var d := player.global_position - global_position
		if d.length() < 4.5:
			var local := wrapf(atan2(d.x, d.z) - model.rotation.y, -PI, PI)
			ex["head"] = Vector3(0, clampf(rad_to_deg(local), -60, 60), 0)
	match working:
		"hammer":   # at the anvil: the hammer lifted high over the shoulder, a beat, brought down hard, a bounce, again
			var c := fmod(_t, 1.15) / 1.15; var prev := fmod(_t - delta, 1.15) / 1.15
			var up := smoothstep(0.0, 0.55, c) * (1.0 - smoothstep(0.62, 0.7, c))
			var rest := smoothstep(0.7, 1.0, c) * 0.25
			# at the strike (up 0) the arm reaches forward and in, the forearm level, so the head lands on the anvil's face
			ex["arm_upper_r"] = Vector3(-ham[0] - 95.0 * up + 10.0 * rest, 0, ham[2] - 20.0 * up); ex["arm_lower_r"] = Vector3(-ham[1] - 80.0 * up, 0, 0)
			ex["arm_upper_l"] = Vector3(-55, 0, 14); ex["arm_lower_l"] = Vector3(-40, 0, 0)   # the tongs, holding the work on the anvil
			ex["torso"] = Vector3(ham[3] - 14.0 * up, 0, 0)
			# the wrist: cocked back on the lift, snapped over at the strike so the head comes down flat on the face
			if _tool == null:
				_tool = model.find_child("weapon_hand_r", true, false) as Node3D
				if _tool: _tool_rest = _tool.transform.basis
			if _tool: _tool.transform.basis = _tool_rest * Basis(Vector3.RIGHT, deg_to_rad(float(ham[4]) * (1.0 - up)))
			if prev < 0.7 and c >= 0.7: struck.emit()
		"mend":
			ex["arm_upper_r"] = Vector3(-35 + 8 * sin(_t * 3.0), 0, -8); ex["arm_upper_l"] = Vector3(-35 + 8 * sin(_t * 3.0 + 1.5), 0, 8)
			ex["arm_lower_r"] = Vector3(-50, 0, 0); ex["arm_lower_l"] = Vector3(-50, 0, 0)
		"haul":   # both hands on the rope, leaning back on it, the pull coming in waves
			var k := 0.5 + 0.5 * sin(_t * 3.9)
			ex["arm_upper_r"] = Vector3(-75 + 25 * k, 0, 6); ex["arm_upper_l"] = Vector3(-75 + 25 * k, 0, -6)
			ex["arm_lower_r"] = Vector3(-20 - 30 * k, 0, 0); ex["arm_lower_l"] = Vector3(-20 - 30 * k, 0, 0)
			ex["torso"] = Vector3(-10.0 * k, 0, 0)
		"wave":
			ex["arm_upper_r"] = Vector3(-150, 0, -10 + 25 * sin(_t * 7.0)); ex["arm_lower_r"] = Vector3(-30, 0, 0)
		"ring":
			var k := sin(_t * 5.0); ex["arm_upper_r"] = Vector3(-140 + 30 * k, 0, 0); ex["arm_upper_l"] = Vector3(-140 + 30 * k, 0, 0)
	if greyed > 0.5:   # moving wrongly: the head lolls, then jerks; an arm hangs; now and then the whole body twitches
		_twitch -= delta
		if _twitch <= 0.0: _twitch = randf_range(0.25, 1.1)
		var j := 1.0 if _twitch < 0.12 else 0.0
		ex["head"] = Vector3(10 + 25 * j, 18 * sin(_t * 0.7) + 40 * j * signf(sin(_t * 13.0)), 28 + 10 * sin(_t * 1.3))
		ex["arm_upper_l"] = Vector3(-15 + 70 * j, 0, 4); ex["arm_lower_l"] = Vector3(-5, 0, 0)
		ex["arm_upper_r"] = Vector3(-50 - 40 * absf(sin(_t * 0.9)), 0, -10); ex["arm_lower_r"] = Vector3(-60, 0, 0)
		ex["torso"] = Vector3(15 + 10 * j, 0, 8 * sin(_t * 0.6))
	walk.extra = ex

## the Fog's mark: grey veins spreading over the body and the colour draining out (an overlay on every voxel mesh)
func set_greyed(a: float) -> void:
	greyed = a
	var sh := Shader.new(); sh.code = """
shader_type spatial;
render_mode blend_mix, depth_draw_never;
uniform float amount = 0.0;
varying vec3 wp;
float h(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9, 78.2, 37.7))) * 43758.5); }
float n(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
		mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	float v = abs(n(wp * 9.0) - 0.5) + abs(n(wp * 21.0) - 0.5) * 0.5;
	float vein = 1.0 - smoothstep(0.03, 0.09, v);
	ALBEDO = mix(vec3(0.34, 0.35, 0.37), vec3(0.12, 0.12, 0.14), vein);
	ALPHA = clamp(amount * (0.55 + vein * 0.45), 0.0, 1.0);
	EMISSION = vec3(0.35, 0.38, 0.42) * vein * amount * 0.4;
	ROUGHNESS = 1.0;
}
"""
	var m := ShaderMaterial.new(); m.shader = sh; m.set_shader_parameter("amount", a)
	for mi in model.find_children("*", "MeshInstance3D", true, false): (mi as MeshInstance3D).material_overlay = m
