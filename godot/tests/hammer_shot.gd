## A picture of Dunn's hammer at the strike, on the anvil the forge places (side and three-quarter views).
extends Node3D

var v: PrologueVillager
var n := 0

func _ready() -> void:
	var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-50, 30, 0); add_child(sun)
	var env := WorldEnvironment.new(); env.environment = Environment.new(); env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.55, 0.6, 0.65); env.environment.ambient_light_color = Color(0.6, 0.6, 0.6); env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; add_child(env)
	var g := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(6, 6); g.mesh = pm; add_child(g)
	v = PrologueVillager.make("ferrin", "m", ["hammer"], 2, "Dunn")
	add_child(v); v.working = "hammer"; v.set_physics_process(false)
	var anvil := MeshInstance3D.new(); anvil.mesh = VoxelProps.mesh("anvil", 0.6, 0.4); anvil.material_override = Vox.grain_material(0.05)
	add_child(anvil); anvil.position = Vector3(-0.28, 0, 0.88)   # prologue.gd ANVIL_AT
	var bar := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(0.36, 0.035, 0.05); bar.mesh = bm; anvil.add_child(bar); bar.position = Vector3(0, 0.77, 0)
	var cam := Camera3D.new(); cam.name = "Cam"; add_child(cam); cam.current = true

func _process(_d: float) -> void:
	v._t = 0.7 * 1.15 + 0.001; v._pose(0.0); n += 1
	var cam := $Cam as Camera3D
	if n == 8: cam.look_at_from_position(Vector3(2.4, 1.0, 0.6), Vector3(-0.2, 0.85, 0.5))
	if n == 12: get_viewport().get_texture().get_image().save_png("/tmp/claude-0/hammer_side.png")
	if n == 13: cam.look_at_from_position(Vector3(1.4, 1.6, 2.4), Vector3(-0.2, 0.85, 0.5))
	if n == 17: get_viewport().get_texture().get_image().save_png("/tmp/claude-0/hammer_front.png"); get_tree().quit()
