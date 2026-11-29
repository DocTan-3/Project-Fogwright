## The prologue: the fall of Farhallow (lore.md, "The start"; docs/design.md, "The opening"), played in voxel
## Farhallow. Each beat teaches by doing, with a hint at the side for a new control, never a wall of text:
##   1. the calm afternoon: Maren at the well asks for oil for Hollin's waystone lamp (moving, the camera, talking,
##      taking things), then sends bread down to Hew the net-mender;
##   2. the Fog: the gate bell, the colour going out of the world, villagers running for the ship (running);
##   3. the first weapon: Dunn the smith's hatchet in the chopping block, taken and equipped (the equipment screen);
##   4. the first fight: a Fog-warped dog (attack where you look, guard and parry, dodge);
##   5. Hew, half-changed (the grimdark moment, once);
##   6. the Wrought tearing down the gate, seen from the square (never fought: everyone runs);
##   7. the escape through the burning lower town to the last ship;
##   8. the crossing: night at sea, where the compass and Merrith's gold thread first appear; dawn and Aldrath's glow;
##   9. Hollin's Cross, the starter port (the hub; claiming comes later, at a shrine in Aldrath).
##   then the crossing and Hollin's Cross, as a card: the end of the demo.
## Merrith's touch: the first time the player falls, a warmth lifts them up again.
## For tests: -- auto=1 plays itself (teleporting between beats) and shots=<prefix> saves a frame at each beat.
extends Node

const FHV := preload("res://scripts/voxel/village_dress.gd")
var level: Node3D
var player: CharacterBody3D
var rig: Node3D
var cam: Camera3D
var hud: PrologueHUD
var eq: EquipmentScreen
var fighter: VoxelFighter
var walk: VoxelWalk
var env: Environment
var sun: DirectionalLight3D
var npcs := {}
var pickups := {}             # id -> {"node", "label", "taken"}
var talkable := {}            # npc name -> prompt label, while they have something to say
var _interacted := ""
var _skip := false
var auto := false
var shots := ""
var touched := false
var checkpoint := Vector3.ZERO
var people := "hrimfolk"; var sex := "m"; var face := 1
var dog: FogDog
var beat := 0
var from_beat := 1          # tests: start at a later beat

func O() -> Vector2: return level.fh.ORIGIN
## a spot `d` metres out from building i's door k, past everything the kit built on that side (porch, steps, yard)
func _door_out(i: int, k := 0, d := 1.6, side := 0.0) -> Vector3:
	var b: Dictionary = level.fh.BUILDINGS[i]; var c := Vector2(b.x, b.y); var a: float = b.a
	var dr: Array = b.doors[mini(k, b.doors.size() - 1)]; var l := (Vector2(dr[0], dr[1]) - c).rotated(-a)
	var f: Array = b.get("foot", [-b.w * 0.5, -b.h * 0.5, b.w * 0.5, b.h * 0.5])
	var q: Vector2
	if absf(l.x) / (b.w * 0.5) > absf(l.y) / (b.h * 0.5): q = Vector2((f[2] if l.x > 0 else f[0]) + signf(l.x) * d, l.y + side)
	else: q = Vector2(l.x + side, (f[3] if l.y > 0 else f[1]) + signf(l.y) * d)
	var w := c + q.rotated(a); return P(w.x, w.y)
func P(x: float, y: float) -> Vector3:   # plan metres -> the drawn ground there
	var p := Vector2(x, y); return Vector3(x - O().x, _ground(p), y - O().y)
func _ground(p: Vector2) -> float:
	var top: float = maxf(level.fh.height(p) + 2.5, 3.2)   # from just above the ground: never onto a roof or a porch
	var hit := player.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(p.x - O().x, top, p.y - O().y), Vector3(p.x - O().x, top - 8.0, p.y - O().y), 1))
	return hit.position.y if hit else level.fh.height(p)

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		var kv := a.split("=", true, 1)
		if kv.size() < 2: continue
		match kv[0]:
			"auto": auto = kv[1] == "1"
			"shots": shots = kv[1]
			"people": people = kv[1]
			"sex": sex = kv[1]
			"face": face = int(kv[1])
			"from": from_beat = int(kv[1])
	for act in [["interact", KEY_E], ["inventory", KEY_I], ["dodge", KEY_C]]:
		if not InputMap.has_action(act[0]): InputMap.add_action(act[0])
		var ev := InputEventKey.new(); ev.physical_keycode = act[1]; InputMap.action_add_event(act[0], ev)
	if InputMap.has_action("skill_8"): InputMap.erase_action("skill_8")   # E talks and takes in the prologue
	var root := get_parent()
	level = root.get_node("Level"); player = root.get_node("Player"); rig = root.get_node("CameraRig"); cam = rig.get_node("SpringArm3D/Camera3D")
	env = (root.get_node("WorldEnvironment") as WorldEnvironment).environment; sun = root.get_node("Sun")
	walk = player.get_node("Walk")
	_dress_player(false)
	fighter = VoxelFighter.new(); fighter.name = "Fighter"; player.add_child(fighter)
	fighter.downed.connect(_on_downed); fighter.hurt.connect(func(_a): hud.flash_hurt(0.8))
	hud = PrologueHUD.new(); hud.camera = cam; root.add_child.call_deferred(hud)
	eq = EquipmentScreen.new(); root.add_child.call_deferred(eq)
	await get_tree().process_frame
	await get_tree().physics_frame; await get_tree().physics_frame
	eq.add_item("oil", "Jug of lamp oil", "", Color8(150, 110, 60), "Rendered from fish fat. Hollin's lamp burns it.")
	eq.add_item("bread", "Loaf of barley bread", "", Color8(170, 140, 90), "Still warm from Maren's oven.")
	eq.add_item("hatchet", "Woodsman's hatchet", "main_hand", Color8(110, 110, 120), "Dunn's hatchet, an iron head on an ash haft.\nMain hand. A light, quick weapon.")
	eq.equipped.connect(_on_equipped)
	eq.closed.connect(func(): player.frozen = false)
	_afternoon()
	_villagers()
	for id in ["Maren", "Brann", "Hew", "Dunn", "Garr", "Kesk"]: hud.set_tag(id, npcs[id], id)
	_world_items()
	_run()

# ---------------------------------------------------------------- the player
func _dress_player(armed: bool) -> void:
	var holder: Node3D = player.get_node("Model")
	for c in holder.get_children(): holder.remove_child(c); c.queue_free()
	holder.set_script(null)
	var worn := ["hatchet"] if armed else []
	var m := Equipment.dress(people, sex, worn, true, armed, face)
	if m == null: m = Equipment.dress("hrimfolk", "m", worn, true, armed, 1)
	holder.add_child(m)
	walk.model = holder
	walk.call_deferred("_ready")

func _on_equipped(id: String) -> void:
	fighter.weapon = id if id == "hatchet" else (fighter.weapon if id != "" else "")
	if id == "": fighter.weapon = "hatchet" if eq.worn.get("main_hand", "") == "hatchet" else ""
	_dress_player(fighter.weapon != "")
	hud.dot.visible = fighter.weapon != ""

# ---------------------------------------------------------------- light: late afternoon, then the Fog
func _afternoon() -> void:
	sun.rotation_degrees = Vector3(-24, -50, 0); sun.light_color = Color(1.0, 0.84, 0.64); sun.light_energy = 1.1
	env.fog_density = 0.006; env.fog_light_color = Color(0.86, 0.8, 0.72)
	env.adjustment_enabled = true; env.adjustment_saturation = 0.88; env.adjustment_brightness = 1.0; env.adjustment_contrast = 1.0
	var sky := env.sky.sky_material as ProceduralSkyMaterial
	sky.sky_top_color = Color(0.44, 0.56, 0.72); sky.sky_horizon_color = Color(0.9, 0.78, 0.62); sky.ground_horizon_color = Color(0.9, 0.78, 0.62)

func _fog_rolls_in(secs: float) -> void:
	var t := create_tween().set_parallel().set_trans(Tween.TRANS_SINE)
	t.tween_property(env, "fog_density", 0.032, secs)
	t.tween_property(env, "fog_light_color", Color(0.5, 0.53, 0.56), secs)
	t.tween_property(env, "adjustment_saturation", 0.3, secs)
	t.tween_property(env, "adjustment_brightness", 0.82, secs)
	t.tween_property(sun, "light_energy", 0.28, secs)
	t.tween_property(sun, "light_color", Color(0.75, 0.78, 0.82), secs)
	t.tween_property(env, "ambient_light_energy", 0.35, secs)
	var sky := env.sky.sky_material as ProceduralSkyMaterial
	t.tween_property(sky, "sky_top_color", Color(0.32, 0.34, 0.37), secs)
	t.tween_property(sky, "sky_horizon_color", Color(0.45, 0.47, 0.5), secs)
	t.tween_property(sky, "ground_horizon_color", Color(0.45, 0.47, 0.5), secs)
	var lh := level.find_child("LighthouseLamp", true, false) as OmniLight3D
	if lh: t.tween_property(lh, "light_energy", 2.5, secs)
	var gl := level.find_child("LighthouseGlass", true, false) as MeshInstance3D
	if gl: t.tween_property(gl.material_override, "emission_energy_multiplier", 2.0, secs)
	# mist drifting low through the streets round the player (not voxels: fog is never solid)
	var mist := CPUParticles3D.new(); mist.name = "Mist"; mist.amount = 90; mist.lifetime = 9.0; mist.preprocess = 9.0
	mist.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX; mist.emission_box_extents = Vector3(22, 0.8, 22)
	mist.direction = Vector3(-1, 0, -0.6); mist.spread = 15; mist.initial_velocity_min = 0.4; mist.initial_velocity_max = 1.1; mist.gravity = Vector3.ZERO
	mist.scale_amount_min = 3.0; mist.scale_amount_max = 6.0
	var qm := QuadMesh.new(); qm.size = Vector2(1, 1)
	var sh := Shader.new(); sh.code = """
shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled;
void vertex() { MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
	MODELVIEW_MATRIX = MODELVIEW_MATRIX * mat4(vec4(length(MODEL_MATRIX[0].xyz), 0, 0, 0), vec4(0, length(MODEL_MATRIX[1].xyz), 0, 0), vec4(0, 0, length(MODEL_MATRIX[2].xyz), 0), vec4(0, 0, 0, 1)); }
void fragment() { float d = distance(UV, vec2(0.5)); ALBEDO = vec3(0.62, 0.64, 0.66); ALPHA = smoothstep(0.5, 0.05, d) * 0.22 * COLOR.a; }
"""
	var mm := ShaderMaterial.new(); mm.shader = sh; qm.material = mm; mist.mesh = qm
	var grad := Gradient.new(); grad.set_color(0, Color(1, 1, 1, 0)); grad.add_point(0.3, Color(1, 1, 1, 1)); grad.add_point(0.7, Color(1, 1, 1, 1)); grad.set_color(grad.get_point_count() - 1, Color(1, 1, 1, 0))
	mist.color_ramp = grad
	player.add_child(mist); mist.position = Vector3(0, 0.8, 0); mist.local_coords = false

# ---------------------------------------------------------------- the villagers
func _npc(id: String, people_: String, sex_: String, worn: Array, face_: int, at: Vector3, facing: float, work := "") -> PrologueVillager:
	var v := PrologueVillager.make(people_, sex_, worn, face_, id)
	level.add_child(v); v.global_position = at + Vector3(0, 0.05, 0); v.model.rotation.y = facing; v.player = player; v.working = work
	npcs[id] = v
	return v

## Dunn the smith at his anvil outside the smithy door: a bar of iron glowing on it, sparks and a ring at every blow
const ANVIL_AT := Vector3(-0.28, 0, 0.88)
func _forge() -> void:
	var at := _door_out(4, 0, 2.0); var along := (_door_out(4, 0, 2.0, 1.0) - at).normalized()
	# Dunn stands beside the door facing back along the wall; the anvil goes where his hammer head comes down at the
	# strike (tests/hammer_reach.gd: 0.88 m in front of him and 0.28 m to his right, at the face's height), across his front
	var stand := at + along * 0.85
	var yaw := atan2(-along.x, -along.z)
	at = stand + Basis(Vector3.UP, yaw) * ANVIL_AT; at.y = stand.y   # the terrace in front of the door is level
	var anvil := MeshInstance3D.new(); anvil.mesh = VoxelProps.mesh("anvil", 0.6, 0.4); anvil.name = "Anvil"; anvil.material_override = Vox.grain_material(0.05)
	level.add_child(anvil); anvil.global_position = at; anvil.rotation.y = yaw
	var bar := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(0.36, 0.035, 0.05); bar.mesh = bm
	var hot := StandardMaterial3D.new(); hot.albedo_color = Color(1.0, 0.55, 0.2); hot.emission_enabled = true; hot.emission = Color(1.0, 0.45, 0.12); hot.emission_energy_multiplier = 3.0
	bar.material_override = hot; anvil.add_child(bar); bar.position = Vector3(0, 0.77, 0)
	var glow := OmniLight3D.new(); glow.light_color = Color(1.0, 0.55, 0.25); glow.light_energy = 1.2; glow.omni_range = 2.5; anvil.add_child(glow); glow.position = Vector3(0, 0.9, 0)
	var dunn := _npc("Dunn", "ferrin", "m", ["hammer"], 2, stand, 0.0, "hammer")
	dunn.model.rotation.y = yaw
	var sparks := CPUParticles3D.new(); sparks.emitting = false; sparks.one_shot = true; sparks.amount = 18; sparks.lifetime = 0.45; sparks.explosiveness = 1.0
	sparks.direction = Vector3.UP; sparks.spread = 70.0; sparks.initial_velocity_min = 2.0; sparks.initial_velocity_max = 4.0; sparks.gravity = Vector3(0, -9.8, 0)
	var sm := SphereMesh.new(); sm.radius = 0.012; sm.height = 0.024; sm.radial_segments = 4; sm.rings = 2; sparks.mesh = sm
	var spm := StandardMaterial3D.new(); spm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; spm.albedo_color = Color(1.0, 0.75, 0.3); sparks.material_override = spm
	anvil.add_child(sparks); sparks.position = Vector3(0, 0.8, 0)
	var ring := PackedFloat32Array(); ring.resize(int(22050 * 0.6))   # iron on iron: a bright ping that dies fast
	for i in ring.size():
		var t := float(i) / 22050.0
		ring[i] = (0.5 * sin(TAU * 1180.0 * t) + 0.3 * sin(TAU * 2650.0 * t) + 0.2 * sin(TAU * 4100.0 * t)) * exp(-t * 9.0) * 0.5 + (randf() - 0.5) * exp(-t * 60.0) * 0.4
	var blows := [0]
	dunn.struck.connect(func():
		if dunn.working != "hammer": return
		blows[0] += 1
		if blows[0] % 7 == 0 and player.global_position.distance_to(at) < 30.0:   # the bar into the slack tub: a hiss of steam
			Sfx.at("steam", at + Vector3(0, 0.6, 0), -6.0); _puff(at + Vector3(0, 0.8, 0), 0.6)
		sparks.restart(); sparks.emitting = true
		if player.global_position.distance_to(at) < 30.0: _play(ring, at + Vector3(0, 0.8, 0), -6.0))
	if beat >= 2: hot.emission_energy_multiplier = 0.6

## the gate's brazier, lit for the wardens on the gate at night: iron, on three legs. The Wrought knocks it into the town
var brazier: Node3D
func _gate_brazier() -> void:
	var v := VBox.new(0.05); var iron := Color8(52, 50, 50); var iron_l := Color8(82, 78, 74); var coal := Color8(40, 26, 20)
	for k in 3:
		var a := k * TAU / 3.0
		v.beam(Vector3(cos(a) * 0.32, 0.0, sin(a) * 0.32), Vector3(cos(a) * 0.18, 0.75, sin(a) * 0.18), 0.05, iron)
	for i in range(-6, 7):
		for k in range(-6, 7):
			var r := Vector2(i, k).length()
			if r > 6.4: continue
			v.put(Vector3i(i, 15, k), iron)
			if r > 5.0: v.put(Vector3i(i, 16, k), iron_l); v.put(Vector3i(i, 17, k), iron)
			else: v.put(Vector3i(i, 16, k), coal)
	brazier = _vbox_node(v); brazier.name = "GateBrazier"; level.add_child(brazier)
	brazier.global_position = P(59.6, 7.2)
	var f := VoxelProps.flame(0.45, true); brazier.add_child(f); f.position = Vector3(0, 0.85, 0)

func _villagers() -> void:
	_npc("Maren", "wayfolk", "f", [], 2, P(61.6, 48.2), 0.9)
	_npc("Brann", "hrimfolk", "m", [], 3, _door_out(0, 0, 1.4), 1.6)
	_npc("Hew", "ruadhan", "m", [], 4, _door_out(10, 0, 1.4, 1.5), 2.4, "mend")
	_forge()
	# Farhallow's two wardens (design.md: the Warden path, scouts and Fog-pushers): Garr on the gate and its bell in the
	# warden's light leathers; Kesk, a Ferrin tinker-warden, in a brigandine and goggles with a canister gauntlet, a
	# halberd on her back - the steam gear the villages beyond Aldrath's circle can just afford
	_npc("Garr", "hrimfolk", "f", ["warden_hood", "warden_jerkin", "warden_bracers", "warden_boots", "warden_belt", "iron_spear"], 1, P(64.6, 8.2), 0.0)
	_npc("Kesk", "ferrin", "f", ["tinker_goggles", "tinker_brigandine", "tinker_pauldron", "canister_gauntlet", "tinker_belt", "work_trousers", "shoes", "iron_halberd"], 3, P(59.4, 53.6), 0.6)
	_gate_brazier()
	_npc("Ysolde", "ilvari", "f", [], 3, P(87.5, 90.0), PI * 0.5, "mend")
	_npc("Tamsin", "zarhim", "f", [], 2, P(66.5, 47.0), -2.3)
	_npc("Oro", "aurelan", "m", [], 1, P(57.5, 52.2), 2.0)

## the way down to the harbour along the roads, from the square (plan metres), then out along the pier to the ship
# the way to the ship: from the square (beside the well, not through it) down the harbour road, along the pier, over the
# gangplank onto the deck; each villager then takes their own place on deck
const TO_SHIP := [Vector2(66.5, 52.5), Vector2(72, 58), Vector2(80, 66), Vector2(84, 74), Vector2(86.6, 79.5), Vector2(87.5, 90), Vector2(87.6, 100.6), Vector2(91.2, 100.6), Vector2(91.2, 102.0), Vector2(91.2, 104.6)]
const DECK_SPOTS := [Vector2(88.5, 105.4), Vector2(94.5, 105.4), Vector2(90.0, 106.6), Vector2(93.0, 106.6), Vector2(87.0, 106.2), Vector2(96.0, 106.2), Vector2(91.5, 107.0)]
var _aboard := 0
func _flee(id: String, from_index := 0, spd := 4.6, first := []) -> void:
	var pts := first.duplicate()
	if id == "Brann": pts.append(_door_out(0, 0, 3.0))   # out from his door first, clear of the inn's porch
	for k in range(from_index, TO_SHIP.size()): pts.append(P(TO_SHIP[k].x, TO_SHIP[k].y))
	var spot: Vector2 = DECK_SPOTS[_aboard % DECK_SPOTS.size()]; _aboard += 1; pts.append(P(spot.x, spot.y))
	var v: PrologueVillager = npcs[id]; v.working = ""; v.go(pts, spd)

# ---------------------------------------------------------------- things to take
func _vbox_node(v: VBox) -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.mesh = v.mesh(); mi.material_override = Vox.grain_material(v.size); return mi

func _world_items() -> void:
	var jug := VBox.new(0.025)   # a clay jug with a stopper and a rope handle
	jug.blob(Vector3(0, 0.14, 0), Vector3(0.1, 0.14, 0.1), Color8(150, 104, 70), 0.06); jug.box(Vector3(-0.035, 0.26, -0.035), Vector3(0.035, 0.33, 0.035), Color8(130, 90, 60))
	jug.box(Vector3(-0.025, 0.33, -0.025), Vector3(0.025, 0.36, 0.025), Color8(160, 130, 90)); jug.beam(Vector3(0.05, 0.3, 0), Vector3(0.1, 0.18, 0), 0.025, Color8(156, 138, 106))
	_pickup("oil", "Take the jug of lamp oil", _vbox_node(jug), _door_out(0, 0, 1.0, 1.2))
	var ws: Dictionary = level.fh.PLAN.waystone
	var lamp := Node3D.new(); lamp.name = "HollinLamp"
	_pickup("lamp", "Fill Hollin's lamp", lamp, P(ws.x, ws.y) + Vector3(0, 1.5, 0))
	var hat := VBox.new(0.025)   # the hatchet, its head bitten into the block
	hat.box(Vector3(-0.015, 0, -0.015), Vector3(0.015, 0.42, 0.015), Color8(150, 120, 80)); hat.box(Vector3(-0.02, 0.0, -0.06), Vector3(0.02, 0.1, 0.05), Color8(90, 92, 96))
	hat.box(Vector3(-0.012, -0.02, -0.08), Vector3(0.012, 0.11, -0.06), Color8(150, 152, 156))
	var hn := _vbox_node(hat)
	var block := level.find_child("ChoppingBlock", true, false) as Node3D
	var at := block.global_position + Vector3(0, 0.48, 0) if block else _door_out(4, 0, 2.6) + Vector3(0, 0.48, 0)
	_pickup("hatchet", "Take the hatchet", hn, at)
	hn.rotation = Vector3(0.0, 0.5, -0.6)

func _pickup(id: String, label: String, n: Node3D, at: Vector3) -> void:
	level.add_child(n); n.global_position = at
	pickups[id] = {"node": n, "label": label, "taken": false, "live": false}

# ---------------------------------------------------------------- interaction
func _process(_d: float) -> void:
	if hud == null or not is_instance_valid(hud) or hud.prompt == null: return
	var best := ""; var bd := 2.3; var label := ""
	var me := player.global_position
	for id in npcs: hud.tag_quest(id, talkable.has(id))
	if is_instance_valid(dog) and dog.state != "dead":
		hud.tag_hp("dog", dog.hp / FogDog.MAX_HP); hud.tag_cast("dog", dog.windup_frac())
	for id in talkable:
		var v: Node3D = npcs[id]; var d := v.global_position.distance_to(me)
		if d < bd: bd = d; best = id; label = talkable[id]
	for id in pickups:
		var pk: Dictionary = pickups[id]
		if pk.taken or not pk.live: continue
		var d: float = (pk.node as Node3D).global_position.distance_to(me)
		if d < bd: bd = d; best = id; label = pk.label
	hud.show_prompt(("[E]  " + label) if best != "" and not player.frozen else "")
	if best != "" and not player.frozen and Input.is_action_just_pressed("interact"):
		_interacted = best
		if chatter.has(best): _chat(best)
		elif hub and hub.handles(best): hub.use(best)
	if Input.is_action_just_pressed("interact"): _skip = true

## people with something to say that is not a chore: talked to once, whenever the player likes
var chatter := {}
func _chat(id: String) -> void:
	var lines: Array = chatter[id]; chatter.erase(id); talkable.erase(id); _interacted = ""
	if id == "Kesk" and beat == 1:   # she vents the gauntlet's canister to show you
		get_tree().create_timer(4.0).timeout.connect(func(): Sfx.at("steam", npcs.Kesk.global_position + Vector3(0, 1.0, 0), -3.0); _puff(npcs.Kesk.global_position + Vector3(0.3, 1.0, 0), 0.8))
	await _say(lines)
	talked += 1

func _wait(secs: float) -> void:
	if auto: secs = minf(secs, 0.6)
	await get_tree().create_timer(secs).timeout

func _until(cond: Callable) -> void:
	while not cond.call(): await get_tree().process_frame

## the player comes within r of a point (auto: they are put there)
func _reach(at: Vector3, r := 2.5) -> void:
	if auto:
		await _wait(0.3)
		player.global_position = at + Vector3(0, 0.4, 0); player.velocity = Vector3.ZERO
		await get_tree().physics_frame; await get_tree().physics_frame
	await _until(func():
		var d := player.global_position - at; d.y = 0
		return d.length() < r)

## the player uses E on a villager or a thing (auto: done for them)
func _interact(id: String) -> void:
	_interacted = ""
	if auto:
		var n: Node3D = npcs[id] if npcs.has(id) else pickups[id].node
		# put beside them, not on top: a body dropped onto someone's head carries them off when it next moves
		var side := player.global_position - n.global_position; side.y = 0
		side = side.normalized() * 1.2 if side.length() > 0.1 else Vector3(1.2, 0, 0)
		await _reach(n.global_position + (side if npcs.has(id) else Vector3.ZERO), 1.8); _interacted = id
	await _until(func(): return _interacted == id)
	_interacted = ""

## lines of speech, [who, line]; each holds long enough to read, E moves on
func _say(lines: Array) -> void:
	for l in lines:
		hud.say(l[0], l[1]); _skip = false
		if npcs.has(l[0]): (npcs[l[0]] as PrologueVillager).face(player.global_position)
		var t := 0.0; var need := clampf(String(l[1]).length() * 0.055, 2.0, 7.0) if not auto else 0.25
		while t < need and not (_skip and t > 0.3): await get_tree().process_frame; t += get_process_delta_time()
	hud.say("", "")

func _objective(text: String, at: Variant = null, label := "") -> void:
	hud.set_objective(text)
	if at is Vector3: hud.set_marker("objective", at, Color(0.95, 0.92, 0.82), label)
	else: hud.clear_marker("objective")

## a test frame: the game's own camera, or (looking at something) a camera behind and above the player framing both
func _shot(name_: String, look_at: Variant = null) -> void:
	if shots == "": return
	var sc: Camera3D = null
	if look_at is Vector3:
		_face_camera(look_at)
		sc = Camera3D.new(); sc.fov = 60.0; player.get_parent().add_child(sc)
		var at: Vector3 = look_at; var me := player.global_position + Vector3(0, 1.2, 0)
		var d := at - me; d.y = 0; d = d.normalized() if d.length() > 0.1 else Vector3.FORWARD
		var want := me - d * 4.5 + Vector3(0, 2.2, 0) + d.cross(Vector3.UP) * 1.2
		var hit := player.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(me, want, 1, [player.get_rid()]))
		if not hit.is_empty(): want = me.lerp(hit.position, 0.85)   # not inside a wall
		sc.global_position = want
		sc.look_at(me.lerp(at, 0.35)); sc.current = true
	for k in 12: await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s_%s.png" % [shots, name_])
	if sc: sc.queue_free(); cam.current = true
	print("SHOT ", name_)

func _face_camera(at: Vector3) -> void:
	var d := at - player.global_position; d.y = 0
	rig.yaw = atan2(-d.x, -d.z); rig.pitch = deg_to_rad(-14.0); rig.distance = 5.5
	rig.global_position = player.global_position + Vector3(0, 1.55, 0)

# ---------------------------------------------------------------- the beats
func _run() -> void:
	player.frozen = true
	hud.fade.color.a = 1.0
	hud.card("Farhallow", "The far coast, outside any god's circle.\nThe last afternoon of the year 312.")
	await _wait(3.5); hud.clear_card(); hud.fade_to(0.0, 2.0); await _wait(1.0)
	player.frozen = false
	checkpoint = player.global_position
	if from_beat <= 1: await _beat1()
	if from_beat <= 2: await _beat2()
	else: _fog_rolls_in(0.5); _shut_gate(0.05); pickups.hatchet.live = true; npcs.Kesk.global_position = P(61.4, 9.0) + Vector3(0, 0.05, 0)
	if from_beat <= 3: await _beat3()
	else: pickups.hatchet.taken = true; pickups.hatchet.node.visible = false; eq.give("hatchet"); eq.equip("hatchet"); player.global_position = pickups.hatchet.node.global_position + Vector3(2, 0.3, 0)
	if from_beat <= 4: await _beat4()
	if from_beat <= 5: await _beat5()
	if from_beat <= 6: await _beat6()
	if from_beat <= 7: await _beat7()
	else: player.global_position = P(91.2, 105.0) + Vector3(0, 0.5, 0)
	await _ending()

func _beat1() -> void:
	# the chores teach by doing, and only the first has a marker: the rest you find from what people tell you
	beat = 1
	talkable["Kesk"] = "Talk to Kesk"
	chatter["Kesk"] = [["Kesk", "Mind the goggles, they're dearer than my boots. Warden's kit, what Farhallow can stretch to."],
		["Kesk", "Canister on the gauntlet's steam: one good shove, enough to put a wolf on its back. We're two wardens and a bell, here."],
		["Kesk", "The Fog's been closer every week. Aldrath's glow doesn't reach this far, whatever the priests say."]]
	hud.show_hint("Move with W A S D.  The mouse turns the view; the wheel zooms.")
	_objective("Talk to Maren at the well", npcs.Maren.global_position + Vector3(0, 2, 0), "Maren")
	talkable["Maren"] = "Talk to Maren"
	await _shot("1a_start", npcs.Maren.global_position)
	await _interact("Maren"); hud.show_hint("")
	await _say([["Maren", "There you are. Hollin's lamp on the waystone has burned dry again, and the ship's due in tonight."],
		["Maren", "Brann keeps a jug of oil by his door at the Gull & Lantern, the big inn west of the square. Fill the lamp for me?"]])
	talkable.erase("Maren")
	pickups.oil.live = true
	_objective("Fetch the lamp oil from the Gull & Lantern, west of the square")
	hud.show_hint("E talks and takes.  Hold Shift to run, Ctrl walks.")
	talkable["Brann"] = "Talk to Brann"
	await _interact("oil"); hud.show_hint("")
	pickups.oil.taken = true; pickups.oil.node.visible = false; eq.give("oil"); talkable.erase("Brann")
	await _say([["Brann", "Mind you don't spill it. Fresh from the rendering still: fish fat in, lamp oil out, and only smells half as bad."]])
	await _shot("1b_oil", pickups.lamp.node.global_position)
	pickups.lamp.live = true
	_objective("Fill Hollin's lamp on the old waystone, at the edge of the square")
	await _interact("lamp")
	pickups.lamp.taken = true; eq.take("oil"); _light_waystone()
	await _wait(1.0)
	talkable["Maren"] = "Talk to Maren"
	_objective("Tell Maren the lamp is lit")
	await _interact("Maren"); talkable.erase("Maren")
	await _say([["Maren", "Bless you. There. Hollin keeps the road, and the road keeps us."],
		["Maren", "Two more things, then you're free. Dunn's after wood split for his forge: he's at the smithy, east of the square."],
		["Maren", "And take this loaf down to Hew, by the nets past the fishers' cottages. He forgets to eat when he's mending."]])
	eq.give("bread")
	# Dunn's wood: the first swing of the game, at something that cannot hit back
	talkable["Dunn"] = "Talk to Dunn"
	_objective("Find Dunn the smith, east of the square")
	await _interact("Dunn"); talkable.erase("Dunn")
	npcs.Dunn.working = ""
	await _say([["Dunn", "Wood? Bless Maren. My hatchet's in the block there. Three logs: split them, and I'll have heat till morning."],
		["Dunn", "Look at what you mean to hit, then swing. And mind your feet."]])
	await _chop()
	talkable["Dunn"] = "Give Dunn the wood"
	_objective("Bring Dunn the split wood")
	await _interact("Dunn"); talkable.erase("Dunn")
	await _say([["Dunn", "Good arm. You'd make a smith. Or a warden, gods help you - ask Kesk what that pays."]])
	_forge_up()
	npcs.Dunn.working = "hammer"
	# Hew's net: the rhythm of the guard, before anything is trying to bite you
	var hew: PrologueVillager = npcs.Hew
	_objective("Take the bread to Hew, down by the nets")
	talkable["Hew"] = "Give Hew the bread"
	await _interact("Hew")
	eq.take("bread"); talkable.erase("Hew")
	await _say([["Hew", "Barley bread. Maren spoils me."],
		["Hew", "Lend us your back a moment? The net's snagged on the slip. When the rope goes tight, pull - hold RIGHT MOUSE. Not before."]])
	await _haul(hew)
	await _say([["Hew", "That's it in. You've the knack: wait for it to come to you, then meet it. Same as anything worth doing."],
		["Hew", "Listen to the gulls. They've gone quiet. They do that, lately, at dusk."]])
	await _shot("1c_hew", hew.global_position)

## three logs by the chopping block, split with Dunn's hatchet (taken from the block and put back after): left click
func _chop() -> void:
	var block := level.find_child("ChoppingBlock", true, false) as Node3D
	var c: Vector3 = block.global_position if block else _door_out(4, 0, 2.6)
	var hat: Node3D = pickups.hatchet.node; hat.visible = false
	fighter.weapon = "hatchet"; _dress_player(true)
	var logs: Array[ChopLog] = []
	var left := [3]
	for k in 3:
		var lg := ChopLog.new(); lg.name = "Log%d" % k; level.add_child(lg)
		var off := Vector3(cos(k * 2.1 + 0.4), 0, sin(k * 2.1 + 0.4)) * 1.5
		var at := c + off; at.y = _ground(Vector2(at.x, at.z) + O())
		lg.global_position = at; logs.append(lg)
		lg.split.connect(func():
			left[0] -= 1
			_objective("Split three logs for Dunn (%d of 3)" % (3 - left[0])))
	_objective("Split three logs for Dunn (0 of 3)", logs[0].global_position + Vector3(0, 0.9, 0), "")
	hud.show_hint("Left click swings where you look. Turn the view onto a log, get close, and swing.")
	while left[0] > 0:
		var next: ChopLog = null
		for lg in logs: if not lg.done: next = lg; break
		if next: hud.set_marker("objective", next.global_position + Vector3(0, 0.9, 0))
		if auto and next:
			var d := next.global_position - player.global_position; d.y = 0
			if d.length() > 1.4: player.global_position = next.global_position - d.normalized() * 1.2 + Vector3(0, 0.3, 0)
			rig.yaw = atan2(-d.x, -d.z)
			if fighter._swing < 0.0: fighter.start_swing()
		await get_tree().process_frame
	hud.show_hint(""); hud.clear_marker("objective")
	await _shot("1_chop", c)
	await _wait(0.8)
	fighter.weapon = ""; _dress_player(false); hat.visible = true
	for lg in logs: create_tween().tween_interval(30.0); lg.remove_from_group("hittable")

## Hew's net: the rope pulls taut (a bar over Hew fills); hold the guard just as it is full, three times
func _haul(hew: PrologueVillager) -> void:
	hew.working = "haul"; hew.face(player.global_position + Vector3(0, 0, 3))
	hud.show_hint("Hold RIGHT MOUSE as the bar over Hew fills: not before.")
	var good := 0; var t := 0.0; const FILL := 1.6; const WINDOW := 0.5
	var pressed_early := false
	while good < 3:
		await get_tree().process_frame
		t += get_process_delta_time()
		hud.tag_cast("Hew", clampf(t / FILL, 0.0, 1.0))
		var pull := Input.is_action_just_pressed("block") or (auto and t > FILL + 0.1)
		if pull and t < FILL - 0.15 and not pressed_early:
			pressed_early = true; hud.show_hint("Too soon: it's still slack. Wait for the bar to fill.")
		elif pull and t >= FILL - 0.15 and not pressed_early:
			good += 1; Sfx.at("guard_wood", hew.global_position + Vector3(0, 1, 0))
			hud.show_hint(["Heave!", "Heave! One more.", "That's it!"][good - 1]); t = -0.4; pressed_early = false
		elif t > FILL + WINDOW:
			hud.show_hint("Too late: it's gone slack again. Wait for it..."); t = -0.3; pressed_early = false
		elif t < 0.0: pressed_early = false
	hud.tag_cast("Hew", -1.0); hew.working = "mend"
	await _wait(1.0); hud.show_hint("")

## the oil poured: the lamp on Hollin's waystone burns up bright
func _light_waystone() -> void:
	var l: Node3D = pickups.lamp.node
	var f := VoxelProps.flame(0.22, true); l.add_child(f)
	Sfx.at("guard_wood", l.global_position, -10.0)

## the split wood in: Dunn's forge glows hotter
func _forge_up() -> void:
	var a := level.find_child("Anvil", true, false)
	if a == null: return
	for c in a.get_children():
		if c is OmniLight3D: create_tween().tween_property(c, "light_energy", 2.2, 1.5)

func _beat2() -> void:
	beat = 2
	var garr: PrologueVillager = npcs.Garr; garr.working = "ring"
	_bell(); _fog_rolls_in(22.0); _shut_gate(4.0)   # the bell, and the gate swung shut and barred against the Fog
	await _say([["", "(A bell. The gate bell, ringing and ringing.)"], ["Hew", "That's Garr on the bell. That's the Fog."],
		["Hew", "Dunn keeps a hatchet in the block by the smithy. Take it. Then get to the ship - don't wait for me."]])
	var hew: PrologueVillager = npcs.Hew; hew.go([_door_out(10, 0, 0.6), _door_out(10, 0, -1.0)], 1.4)   # inside, to bar his door
	for id in ["Ysolde", "Tamsin", "Oro", "Brann"]: _flee(id, 0 if id != "Ysolde" else 6, 4.2)
	npcs.Dunn.working = ""; npcs.Maren.go([P(64.0, 51.6)], 1.2)
	chatter.erase("Kesk"); talkable.erase("Kesk")
	npcs.Kesk.go([P(62.5, 40.0), P(62.2, 22.0), P(61.4, 9.0)], 4.8)   # Kesk to the gate, to hold it with Garr
	pickups.hatchet.live = true
	_objective("Take the hatchet from the chopping block", pickups.hatchet.node.global_position + Vector3(0, 1, 0), "Hatchet")
	hud.show_hint("Hold Shift to run.")
	await _wait(6.0)
	await _shot("2a_fog", P(62, 20))

func _beat3() -> void:
	beat = 3
	await _interact("hatchet"); hud.show_hint("")
	pickups.hatchet.taken = true; pickups.hatchet.node.visible = false; eq.give("hatchet")
	_objective("Equip the hatchet (I)")
	hud.show_hint("Press I to open your equipment, then click the hatchet to take it in hand.")
	if auto:
		eq.open(); await _shot("3a_equipment"); eq.equip("hatchet"); eq.close()
	await _until(func(): return fighter.weapon == "hatchet")
	if eq.is_open: await _until(func(): return not eq.is_open)
	hud.show_hint("")
	await _shot("3b_armed", player.global_position + Vector3(4, 0, -4))

func _beat4() -> void:
	# the first fight is the combat lesson: it can hurt you but not down you, it will not die before the lessons are
	# done, and at each new thing the world stops while the game shows you what to press
	beat = 4
	hud.bars.visible = true
	dog = FogDog.new(); dog.name = "FogDog"; level.add_child(dog)
	hud.set_tag("dog", dog, "Fog-warped dog", 1.35, true); hud.tag_hp("dog", 1.0)
	dog.died.connect(func(): hud.clear_tag("dog"))
	# it comes in along a road out of the Fog, far enough off to be a shape first, then a dog
	dog.global_position = _open_spot(17.0, 26.0) + Vector3(0, 0.3, 0); dog.target = player; dog.fighter = fighter
	dog.hold = true; dog.min_hp = 50.0; fighter.min_hp = 30.0
	_objective("Survive", dog.global_position + Vector3(0, 1, 0), "")
	await _say([["", "(Something comes out of the mist, low to the ground, along the road. It was a dog, once.)"]])
	checkpoint = player.global_position
	var alive := [true]; dog.died.connect(func(): alive[0] = false)
	var lunged := [0]; dog.lunging.connect(func(): lunged[0] += 1)
	var t_fight := Time.get_ticks_msec()
	# 1. the strike
	hud.show_hint("STRIKE\nLeft click swings the hatchet where you look. Turn the view onto it and hit it.")
	var full := dog.hp
	while dog.hp >= full: await _fight_frame(t_fight, true)
	await _shot("4a_fight", dog.global_position)
	# 2. the guard and the parry: the next lunge stops in the air
	hud.show_hint("It's going to lunge. Watch for the red mark on the ground: that is where it will leap.")
	dog.hold = false
	var n: int = lunged[0]
	while lunged[0] == n: await _fight_frame(t_fight, false)
	await _lesson("GUARD", "Hold RIGHT MOUSE to raise your guard.\nRaised just as it leaps, that is a parry: it costs nothing and throws it off its feet. Held early, it is a block: you take a little, and it costs stamina.", "block")
	await _settle(t_fight)
	# 3. the dodge
	hud.show_hint("Again. This time, get out of its way.")
	n = lunged[0]
	while lunged[0] == n: await _fight_frame(t_fight, false)
	await _lesson("DODGE", "Press C (or Alt) with a direction to roll out of the way. For a moment nothing can touch you. It costs stamina; resting brings it back.", "dodge")
	await _settle(t_fight)
	# 4. now the fight is yours
	hud.show_hint("Now finish it. Strike, guard, dodge.")
	dog.min_hp = 0.0
	while alive[0]: await _fight_frame(t_fight, false)
	fighter.min_hp = 0.0
	hud.show_hint(""); player.auto_dir = Vector3.ZERO
	await _wait(1.0)
	await _shot("4b_dead")
	await _say([["", "(It does not get up. Under the matted grey there is a collar.)"]])

## one frame of the first fight (auto: the autopilot closes in and swings, or keeps its distance)
func _fight_frame(t_fight: int, strike: bool) -> void:
	if is_instance_valid(dog): hud.set_marker("objective", dog.global_position + Vector3(0, 1, 0))
	if auto and is_instance_valid(dog):
		if Time.get_ticks_msec() - t_fight > 240000: dog.min_hp = 0.0; dog.take_hit(999.0, Vector3.FORWARD)
		var d := dog.global_position - player.global_position
		rig.yaw = atan2(-d.x, -d.z)
		var go_in := strike or (dog.min_hp == 0.0)
		if go_in and d.length() < 2.2 and fighter._swing < 0.0: fighter.start_swing()
		d.y = 0; player.auto_dir = d.normalized() if go_in and d.length() > 1.6 else Vector3.ZERO
	hud.hp_bar.value = fighter.hp; hud.st_bar.value = fighter.stamina
	await get_tree().process_frame

## the world stops; the lesson shows; it goes on when the player does the thing (held guard, or dodge)
func _lesson(title_: String, text: String, action: String) -> void:
	player.auto_dir = Vector3.ZERO
	Engine.time_scale = 0.0
	hud.show_hint(""); hud.lesson(title_, text, "Hold RIGHT MOUSE" if action == "block" else "Press C or Alt")
	await _shot("4_lesson_" + action, dog.global_position)
	var t0 := Time.get_ticks_msec()
	while true:
		await get_tree().process_frame
		if auto and Time.get_ticks_msec() - t0 > 600: break
		if action == "block" and Input.is_action_pressed("block"): break
		if action == "dodge" and Input.is_action_just_pressed("dodge"): break
	hud.lesson("", "", "")
	Engine.time_scale = 1.0
	if action == "dodge": fighter.dodge()
	elif auto: fighter.auto_guard = 0.5

## after a lesson: the lunge plays out, then a word on how it went
func _settle(t_fight: int) -> void:
	var was := fighter.hp
	var t := 0.0
	while t < 1.4: await _fight_frame(t_fight, false); t += get_process_delta_time()
	var how := "Parried! It's down for a moment: hit it now." if dog.state == "stagger" else ("You took it on the guard." if fighter.hp < was and fighter.hp > was - 10.0 else ("Out of its reach." if fighter.hp >= was else "It caught you. Watch for the red mark."))
	hud.show_hint(how)
	t = 0.0
	while t < 2.5: await _fight_frame(t_fight, dog.state == "stagger"); t += get_process_delta_time()

func _beat5() -> void:
	beat = 5
	var hew: PrologueVillager = npcs.Hew
	hew.route.clear(); hew.global_position = _door_out(4, 0, 5.0, -2.0) + Vector3(0, 0.1, 0); hew.set_greyed(1.0); hew.working = ""
	hew.face(player.global_position)
	await _wait(0.5)
	await _say([["Hew", "...lad?"], ["Hew", "It's so quiet in here. Go home, lad. Go home. Home. Home."]])
	await _shot("5a_hew", hew.global_position)
	hew.go([player.global_position], 0.9)
	_objective("Get away. Find Maren in the square", P(64, 50) + Vector3(0, 2, 0), "Square")
	hud.show_hint("")
	await _reach(P(64.0, 50.0), 9.0)
	hew.route.clear()

func _beat6() -> void:
	# a cutscene: the game takes the camera, and you watch it break the gate
	beat = 6
	var w := Wrought.new(); w.name = "Wrought"; level.add_child(w)
	w.global_position = P(62.0, 0.5); w.rotation.y = 0.0; w.scale = Vector3.ONE * 1.5   # facing south, into the village: 16 m, over the roofs
	w.position.y -= 3.0; w.visible = false
	player.frozen = true; player.auto_dir = Vector3.ZERO
	hud.cinema(true)
	var cc := Camera3D.new(); cc.fov = 55.0; level.add_child(cc)
	var gate := P(62, 4.3); var from := P(60.5, 27.0) + Vector3(0, 2.6, 0); var to := P(61.0, 19.0) + Vector3(0, 3.2, 0)
	cc.global_position = from; cc.look_at(gate + Vector3(0, 6.0, 0)); cc.current = true
	var push := create_tween(); push.tween_property(cc, "global_position", to, 9.0).set_trans(Tween.TRANS_SINE)
	var ft := create_tween(); ft.tween_property(env, "fog_density", 0.011, 2.0)   # the mist parts enough to see it
	await _wait(1.0)
	w.visible = true; create_tween().tween_property(w, "position:y", w.position.y + 3.0, 2.5).set_trans(Tween.TRANS_SINE)
	await _say([["Maren", "Gods. Oh, gods, look at it."]])
	w.smash()
	await w.smashed
	_gate_falls(); _crash(); _shake(0.8)
	_brazier_flung(); _kesk_thrown()
	await _wait(0.5)
	await _shot("6a_wrought")
	await _wait(1.5)
	await _say([["Maren", "The ship! Run, child! Don't look back!"]])
	push.kill(); cc.queue_free(); cam.current = true; hud.cinema(false)
	create_tween().tween_property(env, "fog_density", 0.03, 3.0)
	_flee("Maren", 0, 4.4); _flee("Dunn", 1, 4.4); _flee("Kesk", 0, 4.6, [P(62.2, 22.0), P(62.5, 40.0)])
	player.frozen = false

func _shut_gate(secs: float) -> void:
	if secs > 1.0: Sfx.at("gears", P(62, 4.3) + Vector3(0, 2, 0), 2.0)   # the gate's winch, cranked round
	for k in 2:
		var h := level.find_child("Hinge%d" % k, true, false) as Node3D
		if h: create_tween().tween_property(h, "rotation:y", 0.0, secs).set_trans(Tween.TRANS_SINE)

func _beat7() -> void:
	beat = 7
	_oil_store_blows()
	var ship_at := P(91.2, 105.0)
	_objective("Get to the last ship", ship_at + Vector3(0, 3, 0), "The ship")
	hud.show_hint("Follow the others down the harbour road to the pier.")
	checkpoint = player.global_position
	if auto:
		await _reach(P(65, 57), 3.0); await _shot("7a_fires", P(level.fh.BUILDINGS[10].x, level.fh.BUILDINGS[10].y) + Vector3(0, 4, 0))
		await _reach(P(87.5, 92), 3.0); await _shot("7b_pier", ship_at)
	await _reach(ship_at, 2.2)
	hud.show_hint(""); hud.clear_marker("objective"); hud.clear_marker("thread")

# ---------------------------------------------------------------- the crossing, and Hollin's Cross
const SEA_OFFSET := Vector3(170.0, 0.0, 250.0)   # where the ship lies at sea (and Hollin's Cross is built round it)
var ship: Node3D
var hollins: Node3D
var wake: MeshInstance3D
var talked := 0
var hub: PrologueHub

func _ending() -> void:
	await _beat8()
	await _beat9()
	await hud.fade_to(1.0, 2.5).finished
	hud.card("The lantern road", "North to Aldrath, and a god to claim you.\n\nEnd of the demo. Thank you for playing.\n(Esc quits)")
	await _shot("9_end")
	if auto:
		await _wait(1.0); get_tree().quit(); return
	await _until(func(): return Input.is_key_pressed(KEY_ESCAPE))
	get_tree().quit()

func _beat8() -> void:
	# the crossing: night on the open sea. Talk to the others; rest; wake to the dawn and the colour coming back
	beat = 8
	player.frozen = true
	await _say([["", "(Hands pull you aboard. Ropes are cut. The last ship of Farhallow pulls away from a village on fire.)"]])
	if auto:   # tests: give the fleeing villagers time to get aboard, then say where they are
		await get_tree().create_timer(25.0).timeout
		for id in npcs:
			var v: PrologueVillager = npcs[id]
			print("NPC %s %s, %d waypoints left at (%.1f, %.1f)" % [id, "aboard" if v.route.is_empty() and v.global_position.z + O().y > 104.0 else "NOT aboard", v.route.size(), v.global_position.x + O().x, v.global_position.z + O().y])
	await hud.fade_to(1.0, 2.0).finished
	hud.card("The crossing", "Night, on the open sea.")
	ship = level.find_child("LastShip", true, false) as Node3D
	var aboard := []
	for id in npcs:
		var v: PrologueVillager = npcs[id]
		if v.global_position.distance_to(ship.global_position) < 14.0 and v.greyed < 0.5: aboard.append(id)
	Sfx.at("gears", ship.global_position + Vector3(6.6, 2, 0), 0.0)   # the capstan heaving the anchor up as she casts off
	ship.global_position += SEA_OFFSET
	_gangplank(false)
	for id in aboard:
		var v: PrologueVillager = npcs[id]; v.route.clear(); v.velocity = Vector3.ZERO; v.global_position += SEA_OFFSET; v.working = ""
	for k in aboard.size():
		var v: PrologueVillager = npcs[aboard[k]]; v.face(ship.global_position + Vector3(0, 0, 0))
	player.global_position = ship.global_position + Vector3(1.0, 1.9, 0.6); player.velocity = Vector3.ZERO
	checkpoint = player.global_position
	_night_at_sea()
	hollins = HollinsCross.build(level, ship)
	# Farhallow is far behind now, under the Fog: nothing of it is drawn from the open sea (the sea itself stays)
	ship.reparent(level, true)
	for f in level.get_children():
		if f == ship or f == hollins or f is PrologueVillager or not (f is Node3D): continue
		if f is MeshInstance3D and (f as MeshInstance3D).mesh is PlaneMesh: continue
		(f as Node3D).visible = false
	await _wait(3.0); hud.clear_card(); hud.fade_to(0.0, 2.0)
	player.frozen = false
	# the survivors, each with something to say about the night
	var lines := {
		"Maren": [["Maren", "Farhallow. Forty years I drew water from that well."], ["Maren", "I saw you go down by the smithy, and get up again with a light on you. Don't tell me it was nothing. Merrith's touch, my mother would've called it."]],
		"Dunn": [["Dunn", "Left my anvil. Left the forge lit."], ["Dunn", "That thing at the gate... it had a cart wheel in it. And a door. The Fog makes what it's touched, they say. Badly."]],
		"Kesk": [["Kesk", "Garr stayed on the bell. Someone has to, so the rest can run. That's the whole of being a warden."], ["Kesk", "Hollin's Cross by dawn, if the wind holds. Inside Aldrath's circle. The Fog doesn't come that far in. Not yet."]]}
	talked = 0
	for id in lines:
		if npcs.has(id) and aboard.has(id): chatter[id] = lines[id]; talkable[id] = "Talk to " + id
		else: talked += 1
	_objective("Talk to the survivors (%d of 3)" % talked)
	hud.show_hint("")
	await _shot("8a_night", ship.global_position + Vector3(4, 2, 0))
	while talked < 3:
		if auto:
			for id in chatter.keys():
				await _reach(npcs[id].global_position + Vector3(1.2, 0, 0), 1.8); await _chat(id)
		await get_tree().process_frame
		_objective("Talk to the survivors (%d of 3)" % talked)
	# the thread: for the first time, a strip of bearings at the edge of sight, and a gold mark on it, thin as a hair
	await _say([["", "(Somewhere ahead in the dark, something pulls at you: a warmth, the same as when you got up from the ground by the smithy.)"],
		["", "(You know, without knowing how, which way is north. And which way it wants you to go.)"]])
	hud.compass_on = true; hud.compass.visible = true
	hud.set_marker("thread", hollins.global_position + Vector3(0, 6, -60), PrologueHUD.GOLD)
	hud.show_hint("The compass at the top shows your bearings. The gold mark is Merrith's thread: it leads where you are meant to go.")
	await _wait(5.0); hud.show_hint("")
	# rest by the mast
	var mast := Node3D.new(); mast.name = "MastRest"
	_pickup("mast", "Rest by the mast", mast, ship.global_position + Vector3(-1.5, 1.6, 0.6)); pickups.mast.live = true
	_objective("Rest by the mast until morning")
	await _interact("mast"); pickups.mast.taken = true
	player.frozen = true
	await hud.fade_to(1.0, 2.0).finished
	_dawn()
	await _wait(2.0)
	await hud.fade_to(0.0, 3.0).finished
	_face_camera(ship.global_position + Vector3(0, 30, -400))
	await _wait(1.5)
	await _say([["Maren", "Look. There, over the sea: that's Aldrath's glow. We're inside the circle."]])
	await _shot("8b_dawn", ship.global_position + Vector3(0, 30, -400))
	player.frozen = false

## the ship at sea in the night: the colour still gone, a cold moon, mist on the water, the sea running past the hull
func _night_at_sea() -> void:
	env.fog_density = 0.022; env.fog_light_color = Color(0.32, 0.36, 0.44)
	env.adjustment_saturation = 0.35; env.adjustment_brightness = 0.78
	sun.light_color = Color(0.6, 0.68, 0.85); sun.light_energy = 0.35; sun.rotation_degrees = Vector3(-38, 120, 0)
	var sky := env.sky.sky_material as ProceduralSkyMaterial
	sky.sky_top_color = Color(0.08, 0.1, 0.16); sky.sky_horizon_color = Color(0.22, 0.25, 0.32); sky.ground_horizon_color = Color(0.22, 0.25, 0.32)
	var lh := level.find_child("Mist", true, false)
	if lh: (lh as Node3D).visible = true
	wake = MeshInstance3D.new(); wake.name = "SeaRunning"; var pm := PlaneMesh.new(); pm.size = Vector2(240, 240); pm.subdivide_width = 60; pm.subdivide_depth = 60; wake.mesh = pm
	var sh := Shader.new(); sh.code = """
shader_type spatial;
render_mode cull_disabled;
uniform float speed = 3.0;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
varying vec2 wp;
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz + vec2(TIME * speed, 0.0);
	VERTEX.y += (n(wp * 0.15) - 0.5) * 0.5 + sin(wp.x * 0.4 + TIME) * 0.08; }
void fragment() {
	float foam = smoothstep(0.72, 0.9, n(wp * vec2(0.35, 1.4))) * 0.6;
	ALBEDO = mix(vec3(0.06, 0.1, 0.13), vec3(0.6, 0.66, 0.7), foam); ROUGHNESS = 0.15; METALLIC = 0.2; SPECULAR = 0.7;
	ALPHA = 0.92; }
"""
	var m := ShaderMaterial.new(); m.shader = sh; wake.material_override = m
	level.add_child(wake); wake.global_position = Vector3(ship.global_position.x, 0.06, ship.global_position.z)

## the dawn: the Fog thinned behind, the sun up over the sea, the colour come back into the world
func _dawn() -> void:
	env.fog_density = 0.0035; env.fog_light_color = Color(0.95, 0.86, 0.74)
	env.adjustment_saturation = 1.0; env.adjustment_brightness = 1.02
	sun.light_color = Color(1.0, 0.82, 0.62); sun.light_energy = 1.15; sun.rotation_degrees = Vector3(-14, -95, 0)
	env.ambient_light_energy = 0.8
	var sky := env.sky.sky_material as ProceduralSkyMaterial
	sky.sky_top_color = Color(0.42, 0.58, 0.8); sky.sky_horizon_color = Color(1.0, 0.8, 0.6); sky.ground_horizon_color = Color(0.95, 0.78, 0.6)
	var mist := player.find_child("Mist", true, false)
	if mist: (mist as Node3D).visible = false
	if wake: (wake.material_override as ShaderMaterial).set_shader_parameter("speed", 2.0)
	var glow: Node3D = hollins.get_meta("glow")
	if glow: glow.visible = true

func _gangplank(on: bool) -> void:
	var g := ship.find_child("Gangplank", true, false) as Node3D
	if g == null: return
	g.visible = on
	for b in g.find_children("*", "StaticBody3D", true, false): (b as StaticBody3D).collision_layer = 1 if on else 0

func _beat9() -> void:
	# Hollin's Cross: ashore at the starter port, where all peoples meet. The hub teaches the everyday systems (gathering,
	# crafting, a job, food, the market, the lantern: scripts/prologue/hub.gd); then Hollin's waystone, and the thread north
	beat = 9
	_objective("")
	await _wait(4.0)
	player.frozen = true
	await hud.fade_to(1.0, 2.0).finished
	hud.card("Hollin's Cross", "The starter port, where all the roads meet.")
	hollins.visible = true
	if wake: wake.visible = false
	_gangplank(true)
	var hc := hollins.global_position
	var at := func(p: Vector2) -> Vector3: return hc + HollinsCross.L(p, 0.05)
	var ws: Vector3 = hc + hollins.get_meta("waystone")
	# the harbour's people, of every people, on the quay and in the plaza; Ines the harbourmaster at the foot of the plank
	var crowd := [["wayfolk", "m", Vector2(81, 146), "mend"], ["aurelan", "f", Vector2(86, 141), ""], ["zarhim", "m", Vector2(106, 144), ""],
		["ilvari", "f", Vector2(111, 140), ""], ["ruadhan", "m", Vector2(118, 146), "mend"], ["hrimfolk", "f", Vector2(72, 141), ""],
		["ferrin", "m", Vector2(92, 104), ""], ["wayfolk", "f", Vector2(104, 92), ""], ["aurelan", "m", Vector2(89, 95), ""]]
	for k in crowd.size():
		var c: Array = crowd[k]
		_npc("Dock%d" % k, c[0], c[1], ["cloth_cap", "work_trousers", "shoes"] if k % 3 == 0 else ["gambeson", "work_trousers", "shoes"], k % 4 + 1, at.call(c[2]), randf() * TAU, c[3])
	var ines := _npc("Ines", "wayfolk", "f", ["long_coat", "plain_belt", "work_trousers", "shoes", "spectacles"], 2, hc + Vector3(-1.0, HollinsCross.DECK + 0.05, -7.0), 0.0)
	var wenna := _npc("Wenna", "wayfolk", "f", ["long_coat", "wool_scarf", "shoes"], 3, ws + Vector3(0, 0.05, 4.6), 0.0)
	wenna.face(ws)
	hud.set_tag("Ines", ines, "Ines, harbourmaster"); hud.set_tag("Wenna", wenna, "Sister Wenna")
	for id in ["Maren", "Dunn", "Kesk"]:
		if npcs.has(id) and npcs[id].global_position.distance_to(ship.global_position) < 14.0:
			npcs[id].go([ship.global_position + Vector3(-0.3, 1.6, -1.2), hc + Vector3(-0.3, HollinsCross.DECK, -6.0), hc + Vector3(-4.0 + randf() * 8.0, HollinsCross.DECK, -11.0)], 1.4)
	player.global_position = ship.global_position + Vector3(-0.3, 1.9, 0.4)
	_face_camera(hc + Vector3(0, 2, -20))
	await _wait(3.0); hud.clear_card(); await hud.fade_to(0.0, 2.0).finished
	player.frozen = false
	_objective("Go ashore", hc + Vector3(-0.3, HollinsCross.DECK + 1.5, -7.5), "The quay")
	hud.show_hint("")
	await _reach(hc + Vector3(-0.3, HollinsCross.DECK, -8.0), 2.5)
	checkpoint = player.global_position
	await _shot("9a_quay", hc + Vector3(0, 3, -30))
	# the hub's lessons
	hub = PrologueHub.new(); hub.name = "Hub"; add_child(hub)
	hub.setup(self, hollins)
	await hub.run()
	# Hollin's waystone: where you wake if you fall; Wenna sees the thread on you, and it points north
	talkable["Wenna"] = "Talk to Sister Wenna"
	_objective("Go to Hollin's waystone in the plaza", ws + Vector3(0, 7.5, 0), "Hollin's stone")
	await _interact("Wenna"); talkable.erase("Wenna")
	await _say([["Wenna", "Welcome to the Cross, traveller. Hollin keeps the road, and the welcome at its end. You're at the end of one."],
		["Wenna", "Put your hand on the stone. Everyone does, the first night. If the road goes badly, it's here you'll wake."]])
	var touch := Node3D.new(); touch.name = "StoneTouch"; level.add_child(touch); touch.global_position = ws + Vector3(0, 1.0, 2.6)
	pickups["stone"] = {"node": touch, "label": "Touch Hollin's waystone", "taken": false, "live": true}
	_objective("Touch Hollin's waystone", ws + Vector3(0, 7.5, 0), "Hollin's stone")
	await _interact("stone"); pickups.stone.taken = true
	checkpoint = ws + Vector3(0, 0.3, 5.5)
	hud.flash_glow(1.2); Sfx.ui("gears")
	hud.toast("Hollin's waystone: you will wake here", PrologueHUD.GOLD)
	hud.show_hint("Touch a waystone to wake there if you fall. Each town has one.")
	await _say([["Wenna", "...You've a thread on you. Gold, thin as a hair. I've seen it twice in my life."],
		["Wenna", "That's Merrith's mercy, what's left of it in the world. It finds the ones a god is looking for."],
		["Wenna", "Every people's god keeps a shrine in Aldrath's outer city, up the lantern road. Follow the thread there. One of them will claim you."],
		["Wenna", "Keep that lantern lit on the road. The lamps are Hollin's work, but the Fog's been testing them."]])
	hud.set_marker("thread", at.call(Vector2(123, -4)) + Vector3(0, 6, 0), PrologueHUD.GOLD)
	hud.show_hint("A thread of gold in the compass: north, up the lantern road to Aldrath.")
	await _shot("9b_wenna", wenna.global_position)
	_objective("Follow the thread north, up the lantern road", at.call(Vector2(108, 50)) + Vector3(0, 2, 0), "The lantern road")
	await _reach(at.call(Vector2(104, 66)), 4.0)
	await _shot("9g_road", at.call(Vector2(115, 20)))

# ---------------------------------------------------------------- set pieces
func _on_downed() -> void:
	player.frozen = true
	if not touched:   # Merrith's touch: once, a warmth lifts them
		touched = true
		await _wait(1.2)
		hud.flash_glow(1.6)
		var l := OmniLight3D.new(); l.light_color = Color(1.0, 0.85, 0.5); l.light_energy = 3.0; l.omni_range = 5.0; player.add_child(l); l.position.y = 1.2
		create_tween().tween_property(l, "light_energy", 0.0, 3.0).finished.connect(l.queue_free)
		await _say([["", "(A warmth, out of nowhere, like a hand under your arm. You are lifted to your feet.)"]])
		fighter.revive(100.0); player.frozen = false
		return
	await hud.fade_to(1.0, 1.0).finished
	player.global_position = checkpoint + Vector3(0, 0.5, 0); fighter.revive(100.0)
	if is_instance_valid(dog): dog.global_position = checkpoint + Vector3(8, 0.5, 0)
	await hud.fade_to(0.0, 1.0).finished
	player.frozen = false

## somewhere on the roads between `lo` and `hi` metres from the player that it can see (nothing solid between): where
## something comes at them from
func _open_spot(lo: float, hi: float) -> Vector3:
	var space := player.get_world_3d().direct_space_state
	var eye := player.global_position + Vector3(0, 1.0, 0)
	var best := player.global_position + Vector3(lo, 0, 0); var found := false
	for path in level.fh.PATHS:
		for q in path[0]:
			for k in 5:
				var p := (q as Vector2) + Vector2(randf_range(-1, 1), randf_range(-1, 1))
				var at := P(p.x, p.y); var d := at.distance_to(player.global_position)
				if d < lo or d > hi: continue
				var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(eye, at + Vector3(0, 0.6, 0), 1, [player.get_rid()]))
				if hit.is_empty(): return at
	for a in 16:   # else round the player, the first clear line
		var at := player.global_position + Vector3(cos(a * TAU / 16.0), 0, sin(a * TAU / 16.0)) * lo
		at = P(at.x + O().x, at.z + O().y)
		if space.intersect_ray(PhysicsRayQueryParameters3D.create(eye, at + Vector3(0, 0.6, 0), 1, [player.get_rid()])).is_empty(): return at
	return best

func _gate_falls() -> void:
	for k in 2:
		var h := level.find_child("Hinge%d" % k, true, false) as Node3D
		if h == null: continue
		var t := create_tween().set_parallel()
		t.tween_property(h, "rotation", Vector3(-1.45, h.rotation.y + (0.6 if k else -0.6), 0.3 * (1 if k else -1)), 0.6).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		t.tween_property(h, "position", h.position + Vector3(0, 0, 4.0), 0.6)
	for k in 14:   # splinters and stones flung
		var b := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(randf_range(0.2, 0.6), randf_range(0.1, 0.3), randf_range(0.6, 1.6)); b.mesh = bm
		var m := StandardMaterial3D.new(); m.albedo_color = Color8(72, 62, 54); b.material_override = m
		level.add_child(b); b.global_position = P(62, 4.3) + Vector3(randf_range(-3, 3), 2.0, 0)
		var to := b.global_position + Vector3(randf_range(-6, 6), 0, randf_range(3, 12)); to.y = _ground(Vector2(to.x, to.z) + O()) + 0.1
		var t2 := create_tween(); t2.tween_property(b, "global_position", to, randf_range(0.6, 1.1)).set_trans(Tween.TRANS_QUAD)
		create_tween().tween_property(b, "rotation", Vector3(randf() * 6, randf() * 6, randf() * 6), 1.0)

## the Wrought's smash flings the gate brazier and burning timbers over the roofs, down into the lower town: you see
## them go, and the granary by the gate catches at once
func _brazier_flung() -> void:
	if brazier:
		var t := create_tween().set_parallel().set_trans(Tween.TRANS_QUAD)
		t.tween_property(brazier, "rotation", Vector3(1.4, 0.3, 0.6), 0.5)
		t.tween_property(brazier, "global_position", brazier.global_position + Vector3(-1.2, -0.3, 2.4), 0.5)
	_burn(13, 1)
	for k in 5:   # burning brands thrown high, south over the roofs toward the harbour
		var f := VoxelProps.flame(randf_range(0.25, 0.4), k == 0); level.add_child(f)
		var a := P(62 + randf_range(-3, 3), 4.5) + Vector3(0, 6.0, 0)
		var b := P([75.5, 62.5, 56.1, 51.3, 98.9][k] + randf_range(-2, 2), [77.0, 67.6, 91.2, 74.6, 54.5][k]) + Vector3(0, 4.0, 0)
		f.global_position = a
		var arc := func(u: float): f.global_position = a.lerp(b, u) + Vector3(0, sin(u * PI) * 26.0, 0)
		var t2 := create_tween(); t2.tween_interval(k * 0.15); t2.tween_method(arc, 0.0, 1.0, 3.2)
		t2.tween_callback(f.queue_free)

func _kesk_thrown() -> void:
	var k: PrologueVillager = npcs.Kesk; k.route.clear(); k.working = ""
	Sfx.at("steam", k.global_position + Vector3(0, 1.2, 0)); _puff(k.global_position + Vector3(0.3, 1.1, 0), 1.2)   # the gauntlet's canister, fired at it
	var t := create_tween().set_parallel().set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	t.tween_property(k, "global_position", k.global_position + Vector3(1.5, 0, 4.0), 0.5)
	t.tween_property(k.model, "rotation:x", -1.4, 0.4)
	var up := create_tween(); up.tween_interval(2.2); up.tween_property(k.model, "rotation:x", 0.0, 0.6)

## the burning brands come down on the salt house, where the rendering still's oil is barrelled: it goes up with a
## flash and a roar, and the fire runs through the thatch of the lower town
func _oil_store_blows() -> void:
	await _wait(3.0)
	var b := level.get_node_or_null("Building6") as Node3D
	var c := P(75.5, 77.0) + Vector3(0, 3, 0)
	if b: c = _top_of(b).get_center()
	var flash := OmniLight3D.new(); flash.light_color = Color(1.0, 0.6, 0.25); flash.light_energy = 16.0; flash.omni_range = 40.0; level.add_child(flash); flash.global_position = c
	create_tween().tween_property(flash, "light_energy", 0.0, 1.6).finished.connect(flash.queue_free)
	_crash(); _shake(0.5)
	await _say([["Maren", "The salt house - the oil! Keep to the middle of the road, and don't stop!"]])
	for i in [6, 10, 11, 9, 12]:
		_burn(i, 3); await _wait(0.7)

## a puff of steam (not voxels): white, rising and spreading, gone in a moment
func _puff(at: Vector3, size := 1.0) -> void:
	var p := CPUParticles3D.new(); p.one_shot = true; p.amount = 14; p.lifetime = 1.4; p.explosiveness = 0.85
	p.direction = Vector3.UP; p.spread = 35.0; p.initial_velocity_min = 0.8 * size; p.initial_velocity_max = 1.6 * size; p.gravity = Vector3(0, 0.4, 0)
	p.scale_amount_min = 0.5 * size; p.scale_amount_max = 1.1 * size
	var qm := QuadMesh.new(); var sh := Shader.new(); sh.code = """
shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled;
void vertex() { MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
	MODELVIEW_MATRIX = MODELVIEW_MATRIX * mat4(vec4(length(MODEL_MATRIX[0].xyz), 0, 0, 0), vec4(0, length(MODEL_MATRIX[1].xyz), 0, 0), vec4(0, 0, length(MODEL_MATRIX[2].xyz), 0), vec4(0, 0, 0, 1)); }
void fragment() { float d = distance(UV, vec2(0.5)); ALBEDO = vec3(0.93, 0.94, 0.95); ALPHA = smoothstep(0.5, 0.1, d) * 0.5 * COLOR.a; }
"""
	var m := ShaderMaterial.new(); m.shader = sh; qm.material = m; p.mesh = qm   # soft round puffs, not squares
	var g := Gradient.new(); g.set_color(0, Color(1, 1, 1, 0.9)); g.set_color(1, Color(1, 1, 1, 0)); p.color_ramp = g
	level.add_child(p); p.global_position = at; p.emitting = true
	get_tree().create_timer(2.0).timeout.connect(p.queue_free)

func _top_of(b: Node3D) -> AABB:
	var box := AABB(); var first := true
	for mi in b.find_children("*", "MeshInstance3D", true, false):
		var a := (mi as MeshInstance3D).global_transform * (mi as MeshInstance3D).get_aabb()
		box = a if first else box.merge(a); first = false
	return box

func _fires() -> void:
	for i in [9, 10, 11, 6, 12]: _burn(i, 3)

## flames on building i's roof (n of them) and a column of smoke (fire and smoke: not voxels)
func _burn(i: int, n: int) -> void:
	var b := level.get_node_or_null("Building%d" % i) as Node3D
	if b == null: return
	var box := _top_of(b)
	for k in n:
		var f := VoxelProps.flame(randf_range(0.9, 1.5), k == 0)
		level.add_child(f); f.global_position = Vector3(box.get_center().x + randf_range(-1.5, 1.5), box.end.y - randf_range(0.6, 1.4), box.get_center().z + randf_range(-1.5, 1.5))
		if k == 0: (f.get_child(f.get_child_count() - 1) as OmniLight3D).light_energy = 4.0; (f.get_child(f.get_child_count() - 1) as OmniLight3D).omni_range = 14.0
	var smoke := CPUParticles3D.new(); smoke.amount = 40; smoke.lifetime = 6.0; smoke.preprocess = 6.0
	smoke.direction = Vector3(-0.4, 1, -0.3); smoke.spread = 12; smoke.initial_velocity_min = 1.5; smoke.initial_velocity_max = 2.5; smoke.gravity = Vector3(-0.3, 0.2, -0.2)
	smoke.scale_amount_min = 1.5; smoke.scale_amount_max = 3.5
	var qm := QuadMesh.new(); var sm := StandardMaterial3D.new(); sm.albedo_color = Color(0.16, 0.15, 0.15, 0.35); sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED; sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; qm.material = sm; smoke.mesh = qm
	level.add_child(smoke); smoke.global_position = Vector3(box.get_center().x, box.end.y, box.get_center().z)

func _shake(secs: float) -> void:
	var t := 0.0
	while t < secs:
		cam.h_offset = randf_range(-0.12, 0.12) * (1.0 - t / secs); cam.v_offset = randf_range(-0.1, 0.1) * (1.0 - t / secs)
		await get_tree().process_frame; t += get_process_delta_time()
	cam.h_offset = 0.0; cam.v_offset = 0.0

# ---------------------------------------------------------------- sound, made here (no recordings yet)
func _play(samples: PackedFloat32Array, at: Vector3, db := 0.0) -> void:
	var wav := AudioStreamWAV.new(); wav.format = AudioStreamWAV.FORMAT_16_BITS; wav.mix_rate = 22050; wav.stereo = false
	var bytes := PackedByteArray(); bytes.resize(samples.size() * 2)
	for i in samples.size(): bytes.encode_s16(i * 2, int(clampf(samples[i], -1.0, 1.0) * 30000.0))
	wav.data = bytes
	var p := AudioStreamPlayer3D.new(); p.stream = wav; p.volume_db = db; p.unit_size = 25.0; level.add_child(p); p.global_position = at; p.play()
	p.finished.connect(p.queue_free)

func _bell() -> void:   # a bronze bell: a struck tone with its partials, ringing on, struck again and again
	var sr := 22050; var n := sr * 14; var s := PackedFloat32Array(); s.resize(n)
	var partials := [[1.0, 1.0], [2.0, 0.5], [2.4, 0.35], [3.0, 0.25], [4.2, 0.15]]
	for strike in 9:
		var t0 := int(strike * 1.4 * sr)
		for i in range(t0, mini(n, t0 + sr * 4)):
			var t := float(i - t0) / sr; var v := 0.0
			for p in partials: v += p[1] * sin(TAU * 440.0 * 0.75 * p[0] * t) * exp(-t * (1.2 + p[0] * 0.6))
			s[i] += v * 0.22
	_play(s, P(65.7, 7.1) + Vector3(0, 3, 0), 6.0)

func _crash() -> void:   # timber breaking and stone falling: noise, low and loud, with a few cracks in it
	var sr := 22050; var n := sr * 3; var s := PackedFloat32Array(); s.resize(n); var lp := 0.0
	for i in n:
		var t := float(i) / sr; lp = lerpf(lp, randf_range(-1, 1), 0.08)
		s[i] = lp * 2.2 * exp(-t * 1.6) + (randf_range(-1, 1) * exp(-fmod(t, 0.37) * 30.0) * 0.4 if t < 1.5 else 0.0)
	_play(s, P(62, 4.3) + Vector3(0, 2, 0), 10.0)
