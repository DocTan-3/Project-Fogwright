## The hybrid look (sample): the voxel body stays the base, and the machinery on it (pipes, elbows, flanges, pistons,
## gears, rivets) is smooth low-poly geometry made here in code - no stored meshes, a few dozen to a few hundred
## triangles a part, so it stays browser-light.
## Every builder returns an ArrayMesh in its own frame: round parts run along +Y from y = 0 (their socket) with their
## axis on Y, so a part is placed by its socket point and the direction it points (MechKit.put).
## hybrid_arm(): the sample, a veteran's cyborg right arm fitted to a dressed character's own joints (Doc Tan, 2026-12-01).
class_name MechKit
extends RefCounted

# ---------------------------------------------------------------------------------------------------------------------
# materials
static var _mats := {}
## each material's tile from the gear sheet and the metres one repeat covers (the creator's EQ_MAT_SCALE, finer here: a
## cyborg arm is small)
## (polished brass and steel stay plain: grain on them reads as sandpaper; the gears are worn, tarnished brass)
const TILES := {"perf": ["perf", 0.045], "gear_brass": ["rusty", 0.07], "iron": ["rusty", 0.12], "iron_d": ["rusty", 0.14], "rubber": ["pebbled", 0.05], "leather": ["leather", 0.12]}
## each material: [colour, metallic, roughness]
const SPEC := {
	"iron":   [Color(0.42, 0.42, 0.44), 0.55, 0.45],
	"iron_d": [Color(0.28, 0.28, 0.30), 0.50, 0.50],
	"brass":  [Color(0.80, 0.58, 0.26), 0.90, 0.35],
	"gear_brass": [Color(0.74, 0.53, 0.24), 0.85, 0.45],
	"copper": [Color(0.72, 0.38, 0.22), 0.90, 0.40],
	"steel":  [Color(0.82, 0.83, 0.86), 1.00, 0.18],
	"rubber": [Color(0.10, 0.09, 0.08), 0.00, 0.80],
	"leather":[Color(0.36, 0.21, 0.12), 0.00, 0.75],
	"perf":   [Color(0.70, 0.70, 0.72), 0.90, 0.35],
	"hose":   [Color(0.46, 0.46, 0.48), 0.80, 0.40],
	"lamp":   [Color(0.85, 0.08, 0.05), 0.00, 0.20]}
static func mat(kind: String) -> StandardMaterial3D:
	if _mats.has(kind): return _mats[kind]
	var m := StandardMaterial3D.new()
	var spec: Array = SPEC[kind]
	m.albedo_color = spec[0]; m.metallic = spec[1]; m.roughness = spec[2]; m.metallic_specular = 0.6
	if kind == "lamp": m.emission_enabled = true; m.emission = Color(1.0, 0.15, 0.05); m.emission_energy_multiplier = 1.5
	# the creator's gear sheet (tools/textures/gearsheet.py, creator/tex/gear.jpg): greyscale grain with mean 0.5, tinted
	# by the palette colour at twice its value, laid on triplanar in metres so the parts need no UVs
	if not TILES.has(kind): _mats[kind] = m; return m
	var tile: Array = TILES[kind]
	m.albedo_texture = load("res://assets/tex/gear_%s.jpg" % tile[0])
	m.albedo_color = Color(spec[0].r * 2.0, spec[0].g * 2.0, spec[0].b * 2.0)
	m.uv1_triplanar = true; m.uv1_scale = Vector3.ONE / float(tile[1]); m.uv1_triplanar_sharpness = 4.0
	_mats[kind] = m
	return m

# ---------------------------------------------------------------------------------------------------------------------
# builders
## a turned part: profile points (radius, y), listed from the bottom up, revolved round Y in seg steps; each profile step is its own band, so a
## change of slope is a hard edge while the round stays smooth. Radius 0 at an end closes it.
static func lathe(profile: Array, seg := 12) -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in profile.size() - 1:
		var a: Vector2 = profile[i]; var b: Vector2 = profile[i + 1]
		if a == b: continue
		var t := (b - a).normalized(); var n2 := Vector2(t.y, -t.x)   # outward in (r, y): profiles run bottom to top
		for k in seg:
			var c0 := TAU * k / seg; var c1 := TAU * (k + 1) / seg
			var d0 := Vector3(cos(c0), 0, sin(c0)); var d1 := Vector3(cos(c1), 0, sin(c1))
			var p := [d0 * a.x + Vector3(0, a.y, 0), d1 * a.x + Vector3(0, a.y, 0), d1 * b.x + Vector3(0, b.y, 0), d0 * b.x + Vector3(0, b.y, 0)]
			var nn := [d0 * n2.x + Vector3(0, n2.y, 0), d1 * n2.x + Vector3(0, n2.y, 0), d1 * n2.x + Vector3(0, n2.y, 0), d0 * n2.x + Vector3(0, n2.y, 0)]
			for q in [0, 1, 2, 0, 2, 3]:   # Godot's front faces wind clockwise seen from outside
				st.set_normal(nn[q]); st.add_vertex(p[q])
	return st.commit()

## a tube along a curve (points in order), radius r; rib > 0 makes it corrugated (every other ring that much thinner,
## a ring every step metres) - a ribbed hose or a flexible conduit
static func curve_tube(pts: Array, r: float, seg := 8, rib := 0.0, step := 0.006) -> ArrayMesh:
	var P := [pts[0]]; var acc := 0.0   # resample by length
	for i in range(1, pts.size()):
		var a: Vector3 = pts[i - 1]; var b: Vector3 = pts[i]; var l := a.distance_to(b); var t := 0.0
		while acc + (l - t) >= step:
			t += step - acc; acc = 0.0; P.append(a.lerp(b, t / l))
		acc += l - t
	if (P[-1] as Vector3).distance_to(pts[-1]) > step * 0.3: P.append(pts[-1])
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rings := []; var nrm := Vector3.ZERO
	for i in P.size():
		var tan: Vector3 = ((P[mini(i + 1, P.size() - 1)] as Vector3) - (P[maxi(i - 1, 0)] as Vector3)).normalized()
		if i == 0: nrm = (Vector3.UP if absf(tan.y) < 0.9 else Vector3.RIGHT).cross(tan).normalized()
		nrm = (nrm - tan * nrm.dot(tan)).normalized()            # carried along, so the tube does not twist
		var bn := tan.cross(nrm)
		var rr := r * (1.0 - rib if (i % 2 == 1 and i < P.size() - 1) else 1.0)
		var ring := []
		for k in seg: var c := TAU * k / seg; ring.append([P[i] + (nrm * cos(c) + bn * sin(c)) * rr, nrm * cos(c) + bn * sin(c)])
		rings.append(ring)
	for i in rings.size() - 1:
		for k in seg:
			var q := [rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]]
			for o in [0, 1, 2, 0, 2, 3]:
				st.set_normal(q[o][1]); st.add_vertex(q[o][0])
	var m := st.commit()
	# the triangles above wind one way; flip them if they face inward
	var arr := m.surface_get_arrays(0); var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]; var n: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	if (v[1] - v[0]).cross(v[2] - v[0]).dot(n[0]) > 0:
		for i in range(0, v.size(), 3):
			var tv := v[i + 1]; v[i + 1] = v[i + 2]; v[i + 2] = tv
			var tn := n[i + 1]; n[i + 1] = n[i + 2]; n[i + 2] = tn
		arr[Mesh.ARRAY_VERTEX] = v; arr[Mesh.ARRAY_NORMAL] = n
		m = ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m

## a cubic Bezier from a to d through the pulls of b and c, as n + 1 points
static func bezier(a: Vector3, b: Vector3, c: Vector3, d: Vector3, n := 16) -> Array:
	var out := []
	for i in n + 1:
		var t := float(i) / n; var u := 1.0 - t
		out.append(a * u * u * u + b * 3.0 * u * u * t + c * 3.0 * u * t * t + d * t * t * t)
	return out

## a straight pipe of radius r and length len, capped
static func pipe(r: float, len: float, seg := 8) -> ArrayMesh:
	return lathe([Vector2(0, 0), Vector2(r, 0), Vector2(r, len), Vector2(0, len)], seg)

## a flange: a disc of radius r and thickness t with a short neck, its face at y = 0 (the neck runs up into the pipe)
static func flange(r: float, t: float, neck_r: float, seg := 14) -> ArrayMesh:
	return lathe([Vector2(0, 0), Vector2(r, 0), Vector2(r, t), Vector2(neck_r * 1.15, t), Vector2(neck_r, t * 2.2), Vector2(0, t * 2.2)], seg)

## a dome rivet head, radius r, its base at y = 0
static func rivet(r: float) -> ArrayMesh:
	return lathe([Vector2(r, 0), Vector2(r * 0.7, r * 0.55), Vector2(0, r * 0.75)], 5)

## a pipe elbow: a pipe of radius r bent through ang radians on a bend of radius R. It starts at the origin heading +Y
## and turns toward +X; out_point/out_dir give where it ends.
static func elbow(r: float, R: float, ang: float, ring := 8, steps := 5) -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var centre := Vector3(R, 0, 0)
	var frame := func(s: float) -> Array:   # centre of the pipe at bend angle s, and its two cross axes
		var c := centre + Vector3(-R * cos(s), R * sin(s), 0)
		var radial := (c - centre).normalized()
		return [c, radial, Vector3(0, 0, 1)]
	for i in steps:
		var f0: Array = frame.call(ang * i / steps); var f1: Array = frame.call(ang * (i + 1) / steps)
		for k in ring:
			var c0 := TAU * k / ring; var c1 := TAU * (k + 1) / ring
			var n := [f0[1] * cos(c0) + f0[2] * sin(c0), f0[1] * cos(c1) + f0[2] * sin(c1), f1[1] * cos(c1) + f1[2] * sin(c1), f1[1] * cos(c0) + f1[2] * sin(c0)]
			var p := [f0[0] + n[0] * r, f0[0] + n[1] * r, f1[0] + n[2] * r, f1[0] + n[3] * r]
			for q in [0, 2, 1, 0, 3, 2]:
				st.set_normal(n[q]); st.add_vertex(p[q])
	return st.commit()
static func elbow_out(R: float, ang: float) -> Array:   # [end point, end direction] of elbow() in its own frame
	return [Vector3(R - R * cos(ang), R * sin(ang), 0), Vector3(sin(ang), cos(ang), 0)]

## a flat plate: a 2D outline (x, y -> the part's X and Z) extruded t thick about y = 0, faces flat, rim flat-shaded
static func extrude(poly: PackedVector2Array, t: float) -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var h := t * 0.5
	var tri := Geometry2D.triangulate_polygon(poly)
	for side: float in [1.0, -1.0]:   # the two faces
		var nf := Vector3(0, side, 0)
		for i in range(0, tri.size(), 3):
			var v := [Vector3(poly[tri[i]].x, h * side, poly[tri[i]].y), Vector3(poly[tri[i + 1]].x, h * side, poly[tri[i + 1]].y), Vector3(poly[tri[i + 2]].x, h * side, poly[tri[i + 2]].y)]
			var order := [0, 1, 2] if (v[1] - v[0]).cross(v[2] - v[0]).dot(nf) < 0 else [0, 2, 1]   # clockwise from outside
			for q in order:
				st.set_normal(nf); st.add_vertex(v[q])
	for i in poly.size():   # the rim
		var a := poly[i]; var b := poly[(i + 1) % poly.size()]
		var nn := Vector3(b.y - a.y, 0, -(b.x - a.x)).normalized()
		var mid := Vector3(a.x + b.x, 0, a.y + b.y) * 0.5
		var cen := Vector3.ZERO
		for q in poly: cen += Vector3(q.x, 0, q.y)
		cen /= poly.size()
		if nn.dot(mid - cen) < 0: nn = -nn
		var p := [Vector3(a.x, -h, a.y), Vector3(b.x, -h, b.y), Vector3(b.x, h, b.y), Vector3(a.x, h, a.y)]
		var order := [0, 1, 2, 0, 2, 3] if (p[1] - p[0]).cross(p[2] - p[0]).dot(nn) < 0 else [0, 2, 1, 0, 3, 2]
		for q in order:
			st.set_normal(nn); st.add_vertex(p[q])
	return st.commit()

## a stadium outline round two centres a and b with radius r (a plate with rounded ends, a link, a cheek)
static func stadium(a: Vector2, b: Vector2, r: float, seg := 6) -> PackedVector2Array:
	var d := (b - a).normalized(); var n := Vector2(-d.y, d.x); var out := PackedVector2Array()
	for i in seg + 1: out.append(b + (-n * cos(PI * i / seg) + d * sin(PI * i / seg)) * r)
	for i in seg + 1: out.append(a + (n * cos(PI * i / seg) - d * sin(PI * i / seg)) * r)
	return out

## a box of size sz centred on its origin
static func box(sz: Vector3) -> ArrayMesh:
	var bm := BoxMesh.new(); bm.size = sz
	var st := SurfaceTool.new(); st.create_from(bm, 0); return st.commit()

## a spur gear: teeth round a pitch radius r, thickness t, centred on its axle (Y) with a raised hub; the same module
## (tooth size) for any r, so two gears mesh when their centres are r1 + r2 apart and their teeth counts follow r
const GEAR_MODULE := 0.0065
const TOOTH_MID := 0.5   # where a tooth's centre sits in its pitch step (a gap is at 0)
static func gear_teeth(r: float) -> int: return maxi(6, int(round(2.0 * r / GEAR_MODULE)))
static func gear_r(teeth: int) -> float: return teeth * GEAR_MODULE * 0.5   # the pitch radius for a tooth count
static func gear(r: float, t: float, hub_r: float) -> ArrayMesh:
	var n := gear_teeth(r); var m := 2.0 * r / n
	var ro := r + m * 0.8; var rr := r - m * 1.0
	var poly := PackedVector2Array()
	for i in n:   # root, flank up, tip, flank down
		var a := TAU * i / n; var w := TAU / n
		for e in [[0.0, rr], [0.2, rr], [0.34, ro], [0.66, ro], [0.8, rr]]:
			poly.append(Vector2(cos(a + w * e[0]), sin(a + w * e[0])) * e[1])
	var body := extrude(poly, t)
	var h := t * 0.5
	# the hub: a boss on each face, as part of the same mesh
	var hub := lathe([Vector2(0, -h - t * 0.45), Vector2(hub_r, -h - t * 0.45), Vector2(hub_r, h + t * 0.45), Vector2(0, h + t * 0.45)], 10)
	var st2 := SurfaceTool.new(); st2.append_from(body, 0, Transform3D.IDENTITY); st2.append_from(hub, 0, Transform3D.IDENTITY)
	return st2.commit()

# ---------------------------------------------------------------------------------------------------------------------
# placing
## a basis whose Y points along dir (X and Z picked steadily, X kept near `side` when given)
static func aim(dir: Vector3, side := Vector3.RIGHT) -> Basis:
	var y := dir.normalized()
	var x := (side - y * side.dot(y))
	if x.length() < 0.01: x = Vector3.FORWARD - y * Vector3.FORWARD.dot(y)
	x = x.normalized()
	return Basis(x, y, x.cross(y)).orthonormalized()

## add a mesh under parent with its socket at `at` and its Y along dir
static func put(parent: Node3D, mesh: Mesh, kind: String, at: Vector3, dir := Vector3.UP, side := Vector3.RIGHT, nm := "") -> MeshInstance3D:
	var mi := MeshInstance3D.new(); mi.mesh = mesh; mi.material_override = mat(kind); mi.set_meta("kind", kind)
	if nm != "": mi.name = nm
	mi.transform = Transform3D(aim(dir, side), at)
	parent.add_child(mi)
	return mi

## a pipe from a to b
static func pipe_ab(parent: Node3D, a: Vector3, b: Vector3, r: float, kind: String, seg := 10, nm := "") -> MeshInstance3D:
	return put(parent, pipe(r, a.distance_to(b), seg), kind, a, b - a, Vector3.RIGHT, nm)

## a ring of rivets on a face: centre c, face normal n, ring radius rr
static func rivet_ring(parent: Node3D, c: Vector3, n: Vector3, rr: float, count: int, r: float, kind := "brass") -> void:
	var b := aim(n)
	for i in count:
		var a := TAU * (i + 0.5) / count
		put(parent, rivet(r), kind, c + (b.x * cos(a) + b.z * sin(a)) * rr, n)

## every triangle under a node (the budget check)
static func tris(node: Node) -> int:
	var t := 0; var all := node.find_children("*", "MeshInstance3D", true, false)
	if node is MeshInstance3D: all.append(node)
	for mi in all:
		var mesh: Mesh = (mi as MeshInstance3D).mesh
		if mesh == null: continue
		for s in mesh.get_surface_count(): t += mesh.surface_get_arrays(s)[Mesh.ARRAY_VERTEX].size() / 3
	return t

# ---------------------------------------------------------------------------------------------------------------------
# the sample: a veteran's hybrid cyborg arm
## Fits a smooth cyborg right arm to a character dressed with the voxel veteran_iron_arm: the voxel fist stays (it grips
## weapons), the voxel struts and housings go, and the machinery is rebuilt smooth on the character's own joint nodes
## (arm_upper_r, arm_lower_r), sized from the flesh arm (w, d: its width and depth). Parts that turn with the forearm
## hang on arm_lower_r and are centred on the elbow axle, so they swing true when the arm bends.
## Returns the new parts' root nodes [upper, lower].
static func hybrid_arm(root: Node3D, w: float, d: float, merged := true) -> Array:
	var up: Node3D = root.find_child("arm_upper_r", true, false)
	var lo: Node3D = up.find_child("arm_lower_r", true, false)
	var hand: Node3D = lo.find_child("hand_r", true, false)
	for n in root.find_children("*", "MeshInstance3D", true, false):   # the voxel arm's frame goes, its fist stays
		var p := String(n.get_meta("piece", ""))
		if p in ["cyber@arm_upper_r", "cyber@arm_lower_r", "arm_upper_r", "arm_lower_r"]: (n as MeshInstance3D).mesh = null   # the mesh only: its node keeps the joint and what hangs on it
	var U := Node3D.new(); U.name = "mech_upper"; up.add_child(U)
	var L := Node3D.new(); L.name = "mech_lower"; lo.add_child(L)
	var E: Vector3 = lo.position                  # the elbow axle, in the upper arm's frame (its pivot is the shoulder)
	var H: Vector3 = hand.position                # the wrist, in the forearm's frame (its pivot is the elbow)
	var down := E.normalized(); var fdown := H.normalized()
	var OUT := Vector3(-1, 0, 0)                  # the character's right, outward from the body
	var FR := Vector3(0, 0, 1)                    # its front
	var hw := w * 0.5; var hd := d * 0.5
	var UPv := -down                              # up the upper arm
	# ---- the shoulder socket: an iron cup over the stump, a brass flange under it, bolted round
	var cup_h := E.length() * 0.2
	put(U, lathe([Vector2(0, -cup_h), Vector2(hw * 0.95, -cup_h), Vector2(hw * 1.1, -cup_h * 0.85), Vector2(hw * 1.15, -cup_h * 0.15),
		Vector2(hw * 1.05, 0.012), Vector2(0, 0.012)], 14), "iron_d", Vector3.ZERO, Vector3.UP, Vector3.RIGHT, "socket")
	var fl_y := -cup_h
	put(U, flange(hw * 1.2, 0.011, hw * 0.6), "brass", Vector3(0, fl_y, 0), Vector3.DOWN, Vector3.RIGHT, "socket_flange")
	rivet_ring(U, Vector3(0, fl_y - 0.011, 0), Vector3.DOWN, hw * 1.02, 8, 0.0055)
	for i in 6:   # rivets round the cup's side, facing out
		var a := TAU * i / 6.0
		var nrm := Vector3(cos(a), 0, sin(a))
		put(U, rivet(0.0055), "brass", Vector3(0, -cup_h * 0.5, 0) + nrm * hw * 1.13, nrm)
	# ---- the elbow crosshead: a heavy iron block across the arm above the axle; the struts land on it and the cheek
	#      plates hang from it down to the axle
	var dr := hd * 0.72                           # the drum's radius
	var top := Vector3(0, fl_y - 0.022, 0)
	var xh := E + UPv * (dr * 1.35)               # the crosshead's centre
	put(U, box(Vector3(w * 1.0, 0.026, d * 0.95)), "iron_d", xh, UPv, Vector3.RIGHT, "crosshead")
	# ---- the upper frame: four iron struts at the corners, flange to crosshead, braced by two square brass bands
	var sx := hw * 0.62; var sz := hd * 0.62
	for ax: float in [-1.0, 1.0]:
		for az: float in [-1.0, 1.0]:
			var o := OUT * sx * ax + FR * sz * az
			pipe_ab(U, top + o, xh + o, 0.0105, "iron", 8, "strut")
			put(U, flange(0.017, 0.005, 0.011, 8), "iron_d", xh + o + UPv * 0.013, UPv)                # its foot on the crosshead
			put(U, flange(0.017, 0.005, 0.011, 8), "iron_d", top + o + Vector3(0, 0.011, 0), Vector3.DOWN)   # its head under the flange
	for t: float in [0.33, 0.68]:
		var c := top.lerp(xh, t)
		for az: float in [-1.0, 1.0]: put(U, box(Vector3(2 * sx + 0.026, 0.016, 0.01)), "brass", c + FR * (sz + 0.011) * az, UPv)
		for ax: float in [-1.0, 1.0]: put(U, box(Vector3(0.01, 0.016, 2 * sz + 0.032)), "brass", c + OUT * (sx + 0.011) * ax, UPv)
		for ax: float in [-1.0, 1.0]:
			for az: float in [-1.0, 1.0]: put(U, rivet(0.0042), "steel", c + OUT * (sx + 0.016) * ax + FR * sz * az, OUT * ax)
	# ---- the piston: a heavy ram in the middle of the frame, a clevis under the flange to a clevis on the crosshead;
	#      both ends on the upper arm, so it stays whole in any pose
	var lug_top := top - Vector3(0, 0.004, 0); var lug_bot := xh + UPv * 0.013
	put(U, box(Vector3(0.03, 0.014, 0.022)), "iron_d", lug_top - Vector3(0, 0.003, 0), UPv)
	put(U, box(Vector3(0.03, 0.014, 0.022)), "iron_d", lug_bot + UPv * 0.007, UPv)
	var ram := lug_top.distance_to(lug_bot); var bl := ram * 0.58
	put(U, lathe([Vector2(0, 0), Vector2(0.017, 0), Vector2(0.017, 0.008), Vector2(0.021, 0.008), Vector2(0.021, 0.016), Vector2(0.019, 0.016),
		Vector2(0.019, bl - 0.016), Vector2(0.021, bl - 0.016), Vector2(0.021, bl), Vector2(0.01, bl), Vector2(0, bl)], 10), "iron_d", lug_top, down, Vector3.RIGHT, "ram_barrel")
	put(U, pipe(0.0085, ram - bl + 0.01, 10), "steel", lug_top + down * (bl - 0.01), down, Vector3.RIGHT, "ram_rod")
	put(U, pipe(0.022, 0.01, 12), "brass", lug_top + down * (bl * 0.5 - 0.005), down)
	for at: Vector3 in [lug_top + Vector3(0, -0.003, 0), lug_bot + UPv * 0.007]:   # clevis pins, across
		put(U, pipe(0.0045, 0.038, 8), "steel", at - OUT * 0.019, OUT, UPv)
	# ---- the elbow: cheek plates from the crosshead down round the axle, a drum between them, a steel axle through
	var cheek := extrude(stadium(Vector2(dr * 1.35, 0), Vector2(0, 0), dr * 1.08), 0.009)
	for xs: float in [-1.0, 1.0]:
		var px := OUT * xs * (hw * 0.95)
		put(U, cheek, "iron", E + px, OUT, UPv, "cheek_plate")
		for az: float in [-1.0, 1.0]: put(U, rivet(0.005), "brass", xh + px + OUT * xs * 0.0045 + FR * az * dr * 0.6, OUT * xs)
	put(U, lathe([Vector2(0, -hw * 0.68), Vector2(dr * 0.85, -hw * 0.68), Vector2(dr, -hw * 0.6), Vector2(dr, hw * 0.6), Vector2(dr * 0.85, hw * 0.68),
		Vector2(0, hw * 0.68)], 16), "iron_d", E, OUT, UPv, "elbow_drum")
	put(U, pipe(0.0075, w * 1.12, 10), "steel", E - OUT * w * 0.56, OUT, UPv, "elbow_axle")
	# the drive: a big gear on the forearm (it turns with it) and a pinion on the upper arm meshing with it, outside the
	# outer cheek plate. Sizes come from whole tooth counts on one module; the pinion sits up and forward of the axle at
	# exactly the sum of the pitch radii, both turned so a pinion tooth sits in a gap of the big gear.
	var Rg := gear_r(14); var np := 8; var rp := gear_r(np)
	var gx := hw * 0.95 + 0.0045 + 0.010
	var line := Vector2(0.6, 0.8)                 # the centre line, (up, front): the gears' own (x, z) as put() lays them
	var al := atan2(line.y, line.x)
	put(L, gear(Rg, 0.009, 0.01), "gear_brass", OUT * gx, OUT, Vector3.UP, "elbow_gear").rotate_object_local(Vector3.UP, -al + lo.rotation.x)
	var pin_c := E + OUT * gx + (Vector3.UP * line.x + FR * line.y) * (Rg + rp)
	var pn := put(U, gear(rp, 0.009, 0.007), "gear_brass", pin_c, OUT, Vector3.UP, "pinion"); pn.set_meta("moving", true); pn.set_meta("ratio", 14.0 / np); pn.set_meta("base", lo.rotation.x); pn.rotate_object_local(Vector3.UP, -(al + PI - TOOTH_MID * TAU / np))
	put(U, pipe(0.0055, gx - hw * 0.95 + 0.01, 8), "steel", pin_c - OUT * (gx - hw * 0.95), OUT, Vector3.UP, "pinion_axle")
	# the pinion's axle stands on a bracket bolted to the outer cheek plate
	put(U, extrude(stadium(Vector2(0, 0), Vector2(-(pin_c - E).dot(Vector3.UP), -(pin_c - E).dot(FR)), 0.011), 0.008), "iron_d", pin_c - OUT * (gx - hw * 0.95 - 0.008), OUT, Vector3.UP, "pinion_bracket")
	put(U, rivet(0.0075), "steel", E + OUT * (gx + 0.01), OUT)   # the axle's cap nut
	# ---- the shoulder's extras: a domed pauldron over the socket with a brass rim, three smokestacks fanned up and back
	#      from it (perforated heat shields, flared brass lips), two ribbed hoses from the pauldron's back down to the
	#      crosshead, and copper wiring from a junction box with a red lamp on the socket's front down to the crosshead
	var pd := (Vector3.UP + OUT * 0.6).normalized(); var pc := OUT * 0.012 - Vector3(0, 0.006, 0)
	var PR := hw * 1.38
	put(U, lathe([Vector2(0, 0), Vector2(PR, 0), Vector2(PR * 0.97, 0.022), Vector2(PR * 0.84, 0.048), Vector2(PR * 0.55, 0.068), Vector2(0, 0.075)], 16), "iron_d", pc, pd, Vector3.RIGHT, "pauldron")
	put(U, lathe([Vector2(0, -0.006), Vector2(PR + 0.005, -0.006), Vector2(PR + 0.005, 0.008), Vector2(0, 0.008)], 16), "brass", pc, pd, Vector3.RIGHT, "pauldron_rim")
	var pdb := aim(pd)
	for i in 10:   # rivets round the dome
		var a := TAU * (i + 0.5) / 10.0; var rdir := pdb.x * cos(a) + pdb.z * sin(a)
		put(U, rivet(0.005), "brass", pc + pd * 0.024 + rdir * PR * 0.955, (rdir + pd * 0.25).normalized())
	for i in 3:
		var base := pc + pd * 0.04 - FR * (0.045 + 0.006 * i) + OUT * (0.0 + 0.026 * i)
		var sd := (Vector3.UP * 0.7 + OUT * (0.1 + 0.28 * i) - FR * 0.62).normalized()
		var sl := 0.2 - 0.025 * i
		put(U, flange(0.019, 0.005, 0.013, 10), "brass", base, sd, Vector3.RIGHT, "stack_collar")
		put(U, pipe(0.0115, sl, 10), "iron_d", base, sd, Vector3.RIGHT, "smokestack")
		put(U, lathe([Vector2(0, 0), Vector2(0.0165, 0), Vector2(0.0165, sl * 0.42), Vector2(0, sl * 0.42)], 12), "perf", base + sd * sl * 0.3, sd, Vector3.RIGHT, "heat_shield")
		for e: float in [0.3, 0.72]: put(U, pipe(0.018, 0.006, 12), "brass", base + sd * (sl * e - 0.003), sd)
		put(U, lathe([Vector2(0.0115, 0), Vector2(0.016, 0.012), Vector2(0.0125, 0.014), Vector2(0.0095, 0.002)], 10), "brass", base + sd * (sl - 0.004), sd, Vector3.RIGHT, "stack_lip")
	for xs: float in [-1.0, 1.0]:   # the ribbed hoses
		var h0 := pc + pd * 0.01 - FR * PR * 0.8 + OUT * (0.022 * xs + 0.01)
		var h3 := xh - FR * (d * 0.475 + 0.004) + OUT * (0.026 * xs) + UPv * 0.004
		var hp := bezier(h0, h0 - FR * 0.07 + OUT * 0.03 - UPv * 0.02, h3 - FR * 0.08 + UPv * 0.07, h3, 20)
		put(U, curve_tube(hp, 0.0085, 8, 0.22, 0.0055), "hose", Vector3.ZERO, Vector3.UP, Vector3.RIGHT, "ribbed_hose")
		put(U, pipe(0.0115, 0.01, 10), "brass", h3 - FR * 0.002, -FR)            # its coupling on the crosshead
	var jb := FR * (hw * 1.12 + 0.012) - Vector3(0, cup_h * 0.45, 0) + OUT * 0.01
	put(U, box(Vector3(0.034, 0.026, 0.016)), "iron", jb, Vector3.UP, Vector3.RIGHT, "junction_box")
	put(U, lathe([Vector2(0, 0), Vector2(0.008, 0), Vector2(0.008, 0.004), Vector2(0.0055, 0.009), Vector2(0, 0.010)], 10), "lamp", jb + FR * 0.008, FR, Vector3.RIGHT, "lamp")
	put(U, pipe(0.0095, 0.004, 10), "brass", jb + FR * 0.007, FR)
	for xs: float in [-1.0, 1.0]:   # copper wiring
		var w0 := jb + Vector3(0, -0.013, 0) + OUT * 0.01 * xs
		var w3 := xh + FR * (d * 0.475) + OUT * (0.02 * xs) + UPv * 0.008
		put(U, curve_tube(bezier(w0, w0 + FR * 0.045 - UPv * 0.04 + OUT * 0.02 * xs, w3 + FR * 0.05 + UPv * 0.05, w3, 18), 0.0025, 6, 0.0, 0.01), "copper", Vector3.ZERO, Vector3.UP, Vector3.RIGHT, "wire")
	# ---- the forearm: fork plates off the axle inside the cheeks, bolted to a solid tapered iron casing
	var fup := -fdown
	var fork := extrude(stadium(Vector2(0, 0), Vector2(-dr * 1.5, 0), dr * 0.85), 0.009)
	for xs: float in [-1.0, 1.0]:
		var px := OUT * xs * (hw * 0.95 - 0.0105)
		put(L, fork, "iron", px, OUT, fup, "fork_plate")
		for k in 2: put(L, rivet(0.005), "brass", px + OUT * xs * 0.0045 + fdown * (dr * (0.9 + 0.55 * k)), OUT * xs)
	var wrist := H * 0.94
	var s0 := dr * 0.8; var Lc := wrist.length() - s0
	var prof := [Vector2(0, 0), Vector2(hw * 0.72, 0), Vector2(hw * 0.84, Lc * 0.1), Vector2(hw * 0.88, Lc * 0.36), Vector2(hw * 0.7, Lc * 0.9), Vector2(hw * 0.64, Lc), Vector2(0, Lc)]
	var rad := func(y: float) -> float:          # the casing's radius at y along it
		for i in range(1, prof.size() - 1):
			if y <= prof[i + 1].y: return lerpf(prof[i].x, prof[i + 1].x, (y - prof[i].y) / maxf(0.0001, prof[i + 1].y - prof[i].y))
		return prof[prof.size() - 2].x
	put(L, lathe(prof, 14), "iron", fdown * s0, fdown, Vector3.RIGHT, "fore_casing")
	for y: float in [Lc * 0.22, Lc * 0.62]:       # brass bands round it
		var rr: float = rad.call(y)
		put(L, lathe([Vector2(0, 0), Vector2(rr + 0.004, 0), Vector2(rr + 0.004, 0.012), Vector2(0, 0.012)], 14), "brass", fdown * (s0 + y - 0.006), fdown)
	for y: float in [Lc * 0.36, Lc * 0.5, Lc * 0.75, Lc * 0.85]:   # a row of rivets down the outer side
		put(L, rivet(0.0048), "steel", fdown * (s0 + y) + OUT * (rad.call(y) - 0.001), OUT)
	# the wrist ram on the back of the forearm: clevis lugs welded to the casing, a barrel and rod between them
	var ya := Lc * 0.2; var yb := Lc * 0.86
	var pa := fdown * (s0 + ya) - FR * (float(rad.call(ya)) + 0.014); var pb := fdown * (s0 + yb) - FR * (float(rad.call(yb)) + 0.014)
	for q: Array in [[pa, ya], [pb, yb]]:
		var lug: Vector3 = q[0]
		put(L, box(Vector3(0.022, 0.016, 0.02)), "iron_d", lug + FR * 0.008, fdown)
		put(L, pipe(0.004, 0.03, 8), "steel", lug - OUT * 0.015, OUT, fdown)
	var bl2 := pa.distance_to(pb) * 0.55
	put(L, lathe([Vector2(0, 0), Vector2(0.011, 0), Vector2(0.013, 0.006), Vector2(0.013, bl2 - 0.006), Vector2(0.011, bl2), Vector2(0, bl2)], 10), "iron_d", pa, pb - pa, Vector3.RIGHT, "wrist_ram")
	put(L, pipe(0.0055, pa.distance_to(pb) - bl2 + 0.008, 8), "steel", pa + (pb - pa).normalized() * (bl2 - 0.008), pb - pa, Vector3.RIGHT, "wrist_ram_rod")
	# a rubber hydraulic hose down the front: out of a fitting near the top, an elbow turns it down, a second turns it
	# back into the casing above the wrist
	var hr := 0.0068; var bend := 0.016
	var y0 := Lc * 0.16; var y1 := Lc * 0.88
	var f0 := fdown * (s0 + y0) + FR * (float(rad.call(y0)) - 0.002)
	put(L, pipe(0.0095, 0.009), "brass", f0, FR, fdown)                           # the fitting
	var e1 := put(L, elbow(hr, bend, PI / 2), "rubber", f0 + FR * 0.009, FR, fdown, "hose_elbow")
	var o1 := elbow_out(bend, PI / 2); var p1: Vector3 = e1.transform * o1[0]
	var end := fdown * (s0 + y1) + FR * (float(rad.call(y1)) + 0.006)            # where the hose meets the casing
	var p2 := end + FR * bend - fdown * bend; var d1 := (p2 - p1).normalized()
	for k in 2: p2 = end + FR * bend - d1 * bend; d1 = (p2 - p1).normalized()
	pipe_ab(L, p1, p2, hr, "rubber", 8, "hose")
	put(L, pipe(0.0095, 0.009), "brass", p2 - d1 * 0.0045, d1)                    # a crimp collar
	put(L, elbow(hr, bend, PI / 2), "rubber", p2, d1, -FR, "hose_elbow")
	put(L, pipe(0.0095, 0.008), "brass", end - FR * 0.004, -FR)                   # its port
	# ---- the wrist: a collar and a flange the fist bolts to
	put(L, flange(hw * 1.0, 0.009, hw * 0.55), "brass", wrist + fdown * 0.012, -fdown, Vector3.RIGHT, "wrist_flange")
	put(L, pipe(hw * 0.74, 0.016, 14), "iron_d", wrist - fdown * 0.004, fdown, Vector3.RIGHT, "wrist_collar")
	rivet_ring(L, wrist + fdown * 0.012 - fdown * 0.018, -fdown, hw * 0.86, 8, 0.0048)
	# ---- the hand: a jointed iron fist in place of the voxel one, the fingers wrapped round the grip (where a weapon's haft
	#      runs, front to back along the hand's Z); every finger joint is its own node, so the hand can open and close
	for n in hand.get_children():
		if n is MeshInstance3D and String(n.get_meta("piece", "")) in ["hand_r", "cyber@hand_r"]: (n as MeshInstance3D).mesh = null
	if hand is MeshInstance3D: (hand as MeshInstance3D).mesh = null
	var Hd := Node3D.new(); Hd.name = "mech_hand"; hand.add_child(Hd)
	var cy := -0.1; var sq := 0.029; var fr := 0.0105    # the grip's centre (y), the half-size of the finger wrap, finger radius
	put(Hd, lathe([Vector2(0, -0.026), Vector2(0.016, -0.022), Vector2(0.026, -0.008), Vector2(0.026, 0.008), Vector2(0.016, 0.022), Vector2(0, 0.026)], 12), "brass", Vector3(0, 0.002, 0), Vector3.UP, Vector3.RIGHT, "wrist_ball")
	var top_y := -0.004; var kn_y := cy + sq * 0.9
	# the back of the hand: a rounded iron shield over a narrower palm block, a brass plate on top
	put(Hd, box(Vector3(2 * sq, kn_y - top_y + 0.006, 0.15)), "iron_d", Vector3(sq * 0.15, (top_y + kn_y) * 0.5, 0), Vector3.UP, Vector3.RIGHT, "palm")
	put(Hd, extrude(stadium(Vector2(0, 0.05), Vector2(0, -0.05), absf(kn_y - top_y) * 0.5 + 0.004, 6), 0.01), "iron", Vector3(-sq - 0.004, (top_y + kn_y) * 0.5, 0), OUT, Vector3.UP, "back_plate")
	put(Hd, box(Vector3(2 * sq + 0.01, 0.006, 0.132)), "brass", Vector3(0, top_y + 0.001, 0), Vector3.UP, Vector3.RIGHT, "hand_plate")
	for az: float in [-1.0, 0.0, 1.0]: put(Hd, rivet(0.0045), "brass", Vector3(-sq - 0.0105, (top_y + kn_y) * 0.5 + 0.006, az * 0.05), OUT)
	put(Hd, pipe(fr * 0.55, 0.16, 8), "steel", Vector3(-sq, kn_y, -0.08), FR, Vector3.UP, "knuckle_axle")
	# a finger, as a robot hand's is built: links on clevis hinges. The first and last links are forks (two side plates
	# bridged across the back), the middle one a solid tongue that sits between their plates; a steel pin runs through
	# each hinge. A tendon (a steel cable) runs down the palm side of every link over a brass pulley on each hinge pin, up
	# into the palm where the drive pulls it - so pulling the tendons curls the finger. Index at the front.
	var seg_dir := [0.0, 90.0, 90.0]              # each joint's bend (about Z) from the one before
	var fingers := [[-0.066, 0.8], [-0.022, 0.95], [0.022, 1.0], [0.066, 0.92]]   # z, the tip's length
	for f: Array in fingers:
		var z: float = f[0]
		var seg_len := [sq * 1.9, sq * 2.0, sq * 1.3 * float(f[1])]
		var parent: Node3D = Hd; var at := Vector3(-sq, kn_y, z)
		for k in 3:
			var j := Node3D.new(); j.name = "finger_joint"; j.set_meta("finger", true); j.position = at; j.rotation.z = deg_to_rad(seg_dir[k])
			j.set_meta("rest_z", j.rotation.z); parent.add_child(j)
			finger_link(j, seg_len[k], fr, k != 1, k == 2, k == 0)
			parent = j; at = Vector3(0, -seg_len[k], 0)
		put(Hd, pipe(0.0042, 0.008, 6), "brass", Vector3(-sq + fr * 1.05, kn_y + 0.016, z), Vector3.DOWN)   # the tendon's bushing in the palm
	# the thumb: two links (a fork, then a tongue with its pad) from the front of the palm's inner side, down and across in
	# front of the index finger
	var tj := Node3D.new(); tj.name = "thumb"; tj.position = Vector3(sq * 0.9, kn_y + 0.004, 0.088); tj.rotation.z = deg_to_rad(-48)
	Hd.add_child(tj)
	finger_link(tj, 0.044, fr, true, false, true)
	var tj2 := Node3D.new(); tj2.position = Vector3(0, -0.044, 0); tj2.rotation.z = deg_to_rad(-38); tj.add_child(tj2)
	finger_link(tj2, 0.032, fr, false, true, false)
	if merged:
		for n: Node3D in [U, L, Hd]: merge(n)
	return [U, L, Hd]

## one finger link in its joint's frame: the hinge pin at the origin, the link running down -Y to the next pin at
## (0, -len, 0), bending about Z; the palm side is +X. fork: two side plates bridged across the back (else a solid tongue
## that fits between a fork's plates); tip: a rubber pad on the end; base: the tendon runs on up into the palm.
static func finger_link(j: Node3D, len: float, fr: float, fork: bool, tip: bool, base: bool) -> void:
	var tp := fr * 0.36; var pz := fr * 0.8        # a fork plate's thickness and its centre's distance from the middle
	var outline := stadium(Vector2(0, 0), Vector2(0, len if not tip else len * 0.75), fr)
	if fork:
		for zs: float in [-1.0, 1.0]: put(j, extrude(outline, tp), "iron", Vector3(0, 0, pz * zs), Vector3.BACK, Vector3.RIGHT, "link_plate")
		put(j, box(Vector3(fr * 0.55, len * 0.55, 2 * pz + tp)), "iron_d", Vector3(-fr * 0.7, -len * 0.5, 0), Vector3.UP, Vector3.RIGHT, "link_bridge")
	else:
		put(j, extrude(stadium(Vector2(0, 0), Vector2(0, len if not tip else len * 0.75), fr * 0.92), 2 * pz - tp - 0.001), "iron_d", Vector3.ZERO, Vector3.BACK, Vector3.RIGHT, "link_tongue")
	# the hinge pin, capped both sides, and the tendon's pulley on it
	put(j, pipe(fr * 0.3, 2 * (pz + tp) + 0.004, 6), "steel", Vector3(0, 0, -(pz + tp) - 0.002), Vector3.BACK, Vector3.UP, "hinge_pin")
	for zs: float in [-1.0, 1.0]: put(j, rivet(fr * 0.42), "brass", Vector3(0, 0, (pz + tp * 0.5) * zs), Vector3.BACK * zs)
	put(j, lathe([Vector2(0, -fr * 0.22), Vector2(fr * 1.05, -fr * 0.22), Vector2(fr * 1.05, fr * 0.22), Vector2(0, fr * 0.22)], 8), "brass", Vector3.ZERO, Vector3.BACK, Vector3.RIGHT, "pulley")
	# the tendon down the palm side, through an eyelet halfway
	var tx := fr * 1.08
	pipe_ab(j, Vector3(tx, 0.022 if base else 0.0, 0), Vector3(tx, -len * (0.75 if tip else 1.0) + (fr * 0.3 if tip else 0.0), 0), 0.0016, "steel", 5, "tendon")
	put(j, box(Vector3(fr * 0.35, fr * 0.5, fr * 0.7)), "brass", Vector3(fr * 1.02, -len * 0.45, 0), Vector3.UP, Vector3.RIGHT, "eyelet")
	if tip:   # the rubber pad, where the tendon is anchored
		put(j, lathe([Vector2(0, 0), Vector2(fr * 0.95, 0), Vector2(fr * 0.95, len * 0.2), Vector2(fr * 0.6, len * 0.34), Vector2(0, len * 0.38)], 8), "rubber", Vector3(0, -len * 0.62, 0), Vector3.DOWN, Vector3.RIGHT, "fingertip")

## bend the hybrid arm's elbow to deg (forward, added to its rest) and turn the pinion with the big gear, tooth for tooth
static func bend_elbow(root: Node3D, deg: float) -> void:
	var lo: Node3D = root.find_child("arm_lower_r", true, false)
	var rest: Vector3 = lo.get_meta("rest", lo.rotation_degrees)
	lo.rotation_degrees.x = rest.x - deg
	var pn: Node3D = root.find_child("pinion", true, false)
	if pn == null: return
	if not pn.has_meta("rest_basis"): pn.set_meta("rest_basis", pn.basis)
	var d: float = lo.rotation.x - float(pn.get_meta("base"))
	pn.basis = (pn.get_meta("rest_basis") as Basis) * Basis(Vector3.UP, d * float(pn.get_meta("ratio")))

## open (0) or close (1, the rest grip) the hybrid hand's fingers
static func curl(root: Node3D, amount: float) -> void:
	for j in root.find_children("*", "Node3D", true, false):
		if j.has_meta("finger"): j.rotation.z = float(j.get_meta("rest_z")) * amount

## the grain code each material carries into a merged mesh (mech_merged.gdshader)
const GRAIN := {"rusty": 1.0 / 3.0, "perf": 2.0 / 3.0, "pebbled": 1.0}
static var _merged_mat: ShaderMaterial
## weld every part hanging directly on node, and on each node below it that moves on its own (finger joints), into one
## mesh per node with one material: the parts' looks go into the vertices (colour, grain, metal, roughness). Parts marked
## "moving" (the pinion) stay their own. Same look, a draw call per moving joint instead of one per part.
static func merge(node: Node3D) -> void:
	if _merged_mat == null:
		_merged_mat = ShaderMaterial.new(); _merged_mat.shader = load("res://scripts/voxel/mech_merged.gdshader")
		for t in ["rusty", "perf", "pebbled"]: _merged_mat.set_shader_parameter(t, load("res://assets/tex/gear_%s.jpg" % t))
	for c in node.get_children():
		if c is Node3D and not c is MeshInstance3D: merge(c)
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var any := false
	for c in node.get_children():
		if not (c is MeshInstance3D and c.has_meta("kind")) or c.has_meta("moving"): continue
		var mi := c as MeshInstance3D; var kind: String = mi.get_meta("kind"); var sp: Array = SPEC[kind]
		var code: float = GRAIN.get(TILES[kind][0], 0.0) if TILES.has(kind) else 0.0
		var col: Color = sp[0]; col.a = code
		var glow := 1.5 if kind == "lamp" else 0.0
		var xf := mi.transform
		for s in mi.mesh.get_surface_count():
			var arr := mi.mesh.surface_get_arrays(s)
			var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]; var n: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
			var idx = arr[Mesh.ARRAY_INDEX]
			var order: Array = Array(idx) if idx != null and (idx as PackedInt32Array).size() > 0 else range(v.size())
			for i in order:
				st.set_color(col); st.set_uv(Vector2(sp[1], sp[2])); st.set_uv2(Vector2(glow, 0))
				st.set_normal((xf.basis * n[i]).normalized()); st.add_vertex(xf * v[i])
		node.remove_child(mi); mi.free(); any = true
	if not any: return
	var out := MeshInstance3D.new(); out.name = "merged"; out.mesh = st.commit(); out.material_override = _merged_mat
	node.add_child(out)
