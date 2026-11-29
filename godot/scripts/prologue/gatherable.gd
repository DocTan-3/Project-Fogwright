## A gathering spot (docs/crafting.md: gathering is open to everyone; T1 needs no mastery): a log to split, a clump of
## herbs, a seam of ore, brass in a wreck, a fishing place, a pile of rawhide. The player holds E by it; a bar fills while
## they work (with the work's sound), then the item goes in the bag and the spot is spent for a while, as in any MMO.
##   var g := Gatherable.make("herb", plan_point, town_root)
class_name Gatherable
extends Node3D

## kind -> [item id, item name, how many, seconds of work, the verb, the sound]
const KINDS := {
	"log": ["log", "Oak log", 1, 2.2, "Split the log", "guard_wood"],
	"herb": ["balm", "Sweet balm", 1, 1.4, "Pick the sweet balm", ""],
	"ore": ["ironstone", "Iron-stone", 1, 2.6, "Break out the iron-stone", "parry"],
	"scrap": ["brass", "Brass scrap", 1, 2.0, "Prise out the brass", "crank_repair"],
	"fish": ["fish", "Mackerel", 1, 3.0, "Fish off the quay", ""],
	"hide": ["hide", "Rawhide offcut", 1, 1.2, "Take a rawhide offcut", ""],
}
const RESPAWN := 45.0
var kind := "herb"
var spent := false
var _visual: Node3D

static func make(kind_: String, p: Vector2, root: Node3D, y := -999.0) -> Gatherable:
	var g := Gatherable.new(); g.kind = kind_; g.name = "Gather_%s_%d" % [kind_, root.get_child_count()]
	root.add_child(g); g.position = HollinsCross.L(p) if y < -900.0 else HollinsCross.L0(p, y)
	g.rotation.y = float(hash(p) % 628) / 100.0
	g._visual = _model(kind_); g.add_child(g._visual)
	g.add_to_group("gatherable")
	return g

func item() -> String: return KINDS[kind][0]
func item_name() -> String: return KINDS[kind][1]
func work_secs() -> float: return KINDS[kind][3]
func label() -> String: return KINDS[kind][4]
func sound() -> String: return KINDS[kind][5]

func take() -> void:
	spent = true; _visual.visible = false
	get_tree().create_timer(RESPAWN).timeout.connect(func(): spent = false; _visual.visible = true)

static func _model(k: String) -> Node3D:
	var v := VBox.new(0.05); var C := VoxelProps.C
	match k:
		"log":   # a length of oak on the ground by the stack, bark and the pale cut ends
			for i in range(-14, 15):
				for j in range(0, 8):
					for z in range(-4, 4):
						var r := Vector2(j - 3.5, z + 0.5).length()
						if r > 4.0: continue
						var c: Color = Color8(196, 160, 110) if absi(i) == 14 and r <= 3.0 else C.bark
						v.put(Vector3i(i, j, z), c, 0.05)
		"herb":   # a clump of broad leaves, the yellow-white flower heads above
			v.blob(Vector3(0, 0.18, 0), Vector3(0.32, 0.2, 0.3), Color8(86, 126, 64), 0.12)
			for a in 5:
				var p := Vector3(cos(a * 1.3) * 0.18, 0.42 + (a % 2) * 0.08, sin(a * 1.3) * 0.16)
				v.box(p - Vector3(0.05, 0.05, 0.05), p + Vector3(0.05, 0.05, 0.05), Color8(236, 226, 150))
		"ore":   # a boulder of the quarry's grey stone, rust-red iron-stone and green copper in it
			v.blob(Vector3(0, 0.35, 0), Vector3(0.7, 0.5, 0.6), Color8(120, 116, 108), 0.08)
			for a in 9:
				var p := Vector3(cos(a * 2.1) * 0.55, 0.3 + (a % 3) * 0.15, sin(a * 2.1) * 0.45)
				v.box(p - Vector3(0.08, 0.05, 0.08), p + Vector3(0.08, 0.05, 0.08), Color8(150, 82, 52) if a % 3 else Color8(90, 150, 120))
		"scrap":   # a brass ring and plate showing in the broken planking
			v.box(Vector3(-0.3, 0, -0.2), Vector3(0.3, 0.1, 0.2), Color8(80, 66, 54))
			for a in 12:
				var p := Vector3(cos(a * TAU / 12) * 0.18, 0.3 + sin(a * TAU / 12) * 0.18, 0)
				v.box(p - Vector3(0.03, 0.03, 0.03), p + Vector3(0.03, 0.03, 0.03), C.bronze)
			v.box(Vector3(0.1, 0.1, 0.05), Vector3(0.35, 0.18, 0.2), C.bronze)
		"fish":   # a stool, a rod on its rest over the edge, the creel
			v.box(Vector3(-0.2, 0, -0.2), Vector3(0.2, 0.45, 0.2), C.board)
			v.beam(Vector3(0.3, 0.2, 0), Vector3(0.3, 0.9, 1.8), 0.04, C.oak)
			v.box(Vector3(-0.6, 0, -0.15), Vector3(-0.3, 0.35, 0.15), C.straw_d)
		"hide":   # rawhide offcuts heaped on a pallet
			v.box(Vector3(-0.5, 0, -0.4), Vector3(0.5, 0.1, 0.4), C.board_d)
			v.blob(Vector3(0, 0.2, 0), Vector3(0.45, 0.14, 0.35), Color8(168, 140, 110), 0.1)
	return v.node(Vector3.ZERO, "Look")
