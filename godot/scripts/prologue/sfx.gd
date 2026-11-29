## Sound effects for the prologue (Doc Tan's recordings in res://assets/sfx/). Each sound is a set of takes named
## <name>_1.wav, <name>_2.wav ...; a play picks one at random (never the same take twice running) with a small pitch
## shift, so repeated swings and hits do not sound like a machine.
##   Sfx.at("swing", pos)   a sound in the world, heard from where it happens
##   Sfx.ui("swing")        a sound with no place (the HUD, the lessons)
class_name Sfx
extends RefCounted

const DIR := "res://assets/sfx/"
static var _sets := {}          # name -> Array[AudioStream]
static var _last := {}          # name -> index of the take played last
static var muted := false       # tests run without sound

static func takes(name: String) -> Array:
	if _sets.has(name): return _sets[name]
	var out: Array = []
	for i in range(1, 10):
		var p := "%s%s_%d.wav" % [DIR, name, i]
		if not ResourceLoader.exists(p): break
		out.append(load(p))
	_sets[name] = out
	return out

static func _pick(name: String) -> AudioStream:
	var t := takes(name)
	if t.is_empty(): return null
	var i := randi() % t.size()
	if t.size() > 1 and i == int(_last.get(name, -1)): i = (i + 1) % t.size()
	_last[name] = i
	return t[i]

static func _root() -> Node:
	var tree := Engine.get_main_loop() as SceneTree
	return tree.current_scene if tree else null

## play one take of `name` at `pos`; returns the player (it frees itself when done)
static func at(name: String, pos: Vector3, db := 0.0, pitch_jitter := 0.07) -> AudioStreamPlayer3D:
	if muted: return null
	var s := _pick(name); var root := _root()
	if s == null or root == null: return null
	var p := AudioStreamPlayer3D.new(); p.stream = s
	p.volume_db = db; p.pitch_scale = 1.0 + randf_range(-pitch_jitter, pitch_jitter)
	p.unit_size = 6.0; p.max_distance = 60.0; p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
	root.add_child(p); p.global_position = pos
	p.finished.connect(p.queue_free); p.play()
	return p

static func ui(name: String, db := 0.0) -> AudioStreamPlayer:
	if muted: return null
	var s := _pick(name); var root := _root()
	if s == null or root == null: return null
	var p := AudioStreamPlayer.new(); p.stream = s; p.volume_db = db
	root.add_child(p); p.finished.connect(p.queue_free); p.play()
	return p
