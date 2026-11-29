## The Aurelans' eastern building parts (refs/ref_east_steam_*.jpg, ref_boiler_house.jpg), for BuildingKit: a curved
## hipped roof of green glazed barrel tiles with turned-up corners, a ridge with curled end ornaments and a gold finial,
## stepped brackets under the eave, and the steam works (a riveted copper boiler with a clock face, its iron stack and
## the pipes into the house). File space as BuildingKit: x along the front, y depth (0 the front), z up, 10 cm voxels.
class_name KitEast
extends RefCounted

const TILE := Color8(78, 128, 108); const TILE_L := Color8(108, 154, 130); const TILE_D := Color8(56, 98, 82)
const LACQ := Color8(150, 62, 48); const LACQ_D := Color8(118, 50, 40); const GOLD := Color8(206, 168, 82)
const COPPER := Color8(176, 116, 76); const COPPER_D := Color8(158, 102, 66); const VERDI := Color8(100, 146, 124)
const BRASS := Color8(184, 146, 74); const IRON := Color8(64, 64, 68); const PAPER := Color8(226, 214, 184)
const STONE := Color8(122, 121, 116); const EMBER := Color8(255, 140, 60)

## the roof, over a W x D footprint whose walls stop at z. ea: {"over": eave overhang in voxels, "rise": voxels from
## eave to ridge, "up": how far the corners turn up, "skirt": 0 for a full hipped roof, else how far in from the walls a
## skirt roof reaches (round a smaller storey set on top, as the Aurelans build in tiers)}
static func roof(vs: Dictionary, ramps: Array, W: int, D: int, z: int, ea: Dictionary) -> void:
	var ov: int = ea.get("over", 12); var skirt: int = ea.get("skirt", 0); var up: float = ea.get("up", 9.0)
	var rise: float = ea.get("rise", 30.0); var p := 1.8
	var x0 := -ov; var x1 := W + ov; var y0 := -ov; var y1 := D + ov
	var etop := (mini(W, D) + 2 * ov - 1) / 2
	var emax: float = float(etop) if skirt == 0 else float(ov + skirt)
	var base := z + 1 - rise * pow(float(ov) / emax, p)   # the curve passes just over the wall top on the wall line
	var hs := {}
	for x in range(x0, x1):
		for y in range(y0, y1):
			var dx := mini(x - x0, x1 - 1 - x); var dy := mini(y - y0, y1 - 1 - y); var e := mini(dx, dy)
			if skirt > 0 and e > ov + skirt: continue
			var t := minf(float(e) / emax, 1.0)
			var lift := up * pow(maxf(0.0, 1.0 - float(maxi(dx, dy)) / 30.0), 2.0)
			hs[Vector2i(x, y)] = roundi(base + rise * pow(t, p) + lift)
	for k in hs:
		var c: Vector2i = k; var h: int = hs[k]
		var dx := mini(c.x - x0, x1 - 1 - c.x); var dy := mini(c.y - y0, y1 - 1 - c.y); var e := mini(dx, dy)
		var lo := h - 2
		for nb in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			if hs.has(c + nb): lo = mini(lo, hs[c + nb] + 1)
		for zz in range(lo, h): vs[Vector3i(c.x, c.y, zz)] = LACQ_D if zz == lo else TILE_D
		var hip := absi(dx - dy) <= 0 and e < etop - 1
		var ridge := skirt == 0 and e >= etop - 1
		var roll := ((c.x - x0) % 3 == 0) if dy < dx else ((c.y - y0) % 3 == 0)
		vs[Vector3i(c.x, c.y, h)] = TILE_D if e == 0 else TILE
		if e == 0:   # the eave: tile end caps over a red fascia board
			vs[Vector3i(c.x, c.y, h - 1)] = LACQ; vs[Vector3i(c.x, c.y, h - 2)] = LACQ_D
			if roll: vs[Vector3i(c.x, c.y, h + 1)] = TILE_D
		elif ridge:
			for zz in range(h + 1, h + 4): vs[Vector3i(c.x, c.y, zz)] = TILE_D if zz < h + 3 else TILE_L
			vs[Vector3i(c.x, c.y, h + 2)] = LACQ if (c.x / 2) % 3 == 0 else TILE_D   # a red band set with tiles
		elif hip:
			vs[Vector3i(c.x, c.y, h + 1)] = TILE_D; vs[Vector3i(c.x, c.y, h + 2)] = TILE_L
		elif roll: vs[Vector3i(c.x, c.y, h + 1)] = TILE_L
		if skirt > 0 and e == ov + skirt:   # the skirt's top edge, a red beam against the storey above
			vs[Vector3i(c.x, c.y, h + 1)] = LACQ
	if skirt == 0:   # curled ornaments at the ridge's two ends, a gold gourd finial in its middle
		var ry := D / 2; var hx0 := x0 + etop - 1; var hx1 := x1 - etop
		var rz: int = hs.get(Vector2i(hx0, ry), z) + 3
		for s in [[hx0, -1], [hx1, 1]]:
			for k in 7:
				var cx: int = s[0] + s[1] * (k / 3 if k < 5 else 2 - (k - 5)); var cz := rz + k
				for yy in range(ry - 1, ry + 1): vs[Vector3i(cx, yy, cz)] = TILE_D if k < 4 else GOLD
		var mx := W / 2
		for k in 8:
			var r := 1 if k in [2, 3, 5] else 0
			for a in range(-r, r + 1):
				for b in range(-r, r + 1): vs[Vector3i(mx + a, ry - 1 + b, rz + 1 + k)] = GOLD if k > 0 else LACQ
		var top := float(D) / 2.0
		ramps.append([Vector3(W * 0.5, -ov, base), Vector3(W * 0.5, top, base + rise), W + 2 * ov])
		ramps.append([Vector3(W * 0.5, D + ov, base), Vector3(W * 0.5, top, base + rise), W + 2 * ov])
	# brackets under the eave over every post: three red and green blocks stepping out, holding the eave purlin
	var posts := []
	for x in range(0, W + 1, 20): posts.append([Vector2i(mini(x, W - 2), 0), Vector2i(0, -1)]); posts.append([Vector2i(mini(x, W - 2), D - 3), Vector2i(0, 1)])
	for y in range(0, D + 1, 20): posts.append([Vector2i(0, mini(y, D - 2)), Vector2i(-1, 0)]); posts.append([Vector2i(W - 3, mini(y, D - 2)), Vector2i(1, 0)])
	for pp in posts:
		var at: Vector2i = pp[0]; var d: Vector2i = pp[1]; var along := Vector2i(absi(d.y), absi(d.x))
		for k in 4:
			for o in range(0, 2 + k * 2):
				for w in range(-k / 2, 2 + k / 2):
					var q := at + d * (o if d.x + d.y < 0 else o + 2) + along * w
					for zz in range(z - 8 + k * 2, z - 6 + k * 2): vs[Vector3i(q.x, q.y, zz)] = LACQ if k % 2 == 0 else TILE_D

## a steam boiler standing on the ground at "at" (metres: x, depth), "r" voxels round and "h" tall: riveted copper
## courses with brass rivet bands and verdigris runs, a stone firebox with its door glowing, a dome, an iron stack
## "stack" voxels over the dome with smoke out of it, a clock face toward the front, and pipes into the house:
## "pipes": [{"z": voxels up, "to": Vector2i(x, y) where it meets the wall}]
static func boiler(vs: Dictionary, boxes: Array, root: Node3D, b: Dictionary, z0: int) -> void:
	var at: Vector2 = b.at; var cx := roundi(at.x * 10); var cy := roundi(at.y * 10)
	var r: int = b.get("r", 9); var h: int = b.get("h", 60); var sh: int = b.get("stack", 40)
	for x in range(-r - 3, r + 3):   # the firebox: dressed stone, an iron door glowing at the front
		for y in range(-r - 3, r + 3):
			for zz in range(z0, z0 + 7):
				var door := y == -r - 3 and absi(x) <= 2 and zz >= z0 + 1 and zz <= z0 + 4
				vs[Vector3i(cx + x, cy + y, zz)] = EMBER if door else (IRON if zz == z0 + 6 else (STONE if (x + zz / 2 * 3) % 5 else Color8(104, 103, 98)))
	var zb := z0 + 7
	for zz in range(zb, zb + h):
		var band := (zz - zb) % 12 < 2
		var rr := r + (1 if band else 0)
		for x in range(-rr - 1, rr + 2):
			for y in range(-rr - 1, rr + 2):
				var d := sqrt(float(x * x + y * y))
				if d > rr + 0.5 or d < rr - 1.5: continue
				var ang := atan2(float(y), float(x))
				var c := COPPER if (int((ang + PI) * 2.0) + (zz - zb) / 12) % 2 == 0 else COPPER_D   # a plate a quarter round, staggered per course
				if band: c = BRASS if (zz - zb) % 12 == 1 and int(round(ang * 12.0)) % 2 == 0 else IRON
				elif (zz - zb) % 12 < 6 and KitDress._h(int(ang * 9.0), (zz - zb) / 12, 41) > 0.72: c = VERDI   # verdigris runs under a band
				vs[Vector3i(cx + x, cy + y, zz)] = c
	var zd := zb + h; var rd := int(r * 0.8)
	for k in rd:   # the dome
		var rk := r * sqrt(1.0 - pow(float(k) / rd, 2.0))
		for x in range(-r, r + 1):
			for y in range(-r, r + 1):
				var d := sqrt(float(x * x + y * y))
				if d <= rk + 0.5 and d >= rk - 1.5 or (d <= rk and k == rd - 1): vs[Vector3i(cx + x, cy + y, zd + k)] = COPPER if k % 3 else COPPER_D
	for zz in range(zd + rd - 2, zd + rd + sh):   # the stack, ringed, flaring at the top
		var top := zz >= zd + rd + sh - 3
		var rs := 2 if not top else 3
		for x in range(-rs, rs + 1):
			for y in range(-rs, rs + 1):
				if x * x + y * y <= rs * rs + 1 and (x * x + y * y >= (rs - 1) * (rs - 1) or not top):
					vs[Vector3i(cx + x, cy + y, zz)] = BRASS if (zz % 10 == 0 or top and zz == zd + rd + sh - 3) else IRON
	var cz := zb + h - 14   # the clock, on the front, over the top band
	for x in range(-6, 7):
		for zz in range(-6, 7):
			var d := sqrt(float(x * x + zz * zz))
			if d > 6.5: continue
			var c := PAPER
			if d > 5.3: c = BRASS
			elif (x == 0 and zz >= 0 and zz <= 4) or (zz == 0 and x >= 0 and x <= 3): c = IRON   # ten past twelve, near enough
			elif d > 4.3 and (x == 0 or zz == 0): c = IRON
			vs[Vector3i(cx + x, cy - r - 2, cz + zz)] = c
			if d <= 5.3: vs[Vector3i(cx + x, cy - r - 1, cz + zz)] = BRASS
	for pp in b.get("pipes", []):   # pipes with flanges, out of the boiler's side and into the wall
		var pz: int = z0 + pp.z; var to: Vector2i = pp.to
		var path := []   # along x out of the boiler, then along y to the wall
		var sx := signi(to.x - cx); var sy := signi(to.y - cy)
		if sx != 0:
			for x in range(cx, to.x + sx, sx): path.append([Vector2i(x, cy), true])
		if sy != 0:
			for y in range(cy + sy, to.y + sy, sy): path.append([Vector2i(to.x, y), false])
		for n in path.size():
			var q: Vector2i = path[n][0]; var on_x: bool = path[n][1]
			if q.distance_to(Vector2i(cx, cy)) < r: continue
			var fl := n % 8 == 0
			var w := 2 if fl else 1
			for u in range(-w, w + 1):
				for v in range(-w, w + 1):
					if absi(u) + absi(v) > w + (1 if fl else 0): continue
					var cell := Vector3i(q.x + (0 if on_x else u), q.y + (u if on_x else 0), pz + v)
					vs[cell] = BRASS if fl else (COPPER if v > 0 else COPPER_D)
	boxes.append([Vector3(cx - r - 3, cy - r - 3, z0), Vector3(cx + r + 3, cy + r + 3, zd + rd)])
	var sm := smoke(Vector3(cx, cy, zd + rd + sh) * 0.1)   # file metres; set into Godot space below
	sm.position = BuildingKit._g(Vector3(cx, cy, zd + rd + sh)); root.add_child(sm)
	var glow := OmniLight3D.new(); glow.light_color = Color(1.0, 0.55, 0.25); glow.light_energy = 1.6; glow.omni_range = 4.0
	glow.position = BuildingKit._g(Vector3(cx, cy - r - 5, z0 + 3)); root.add_child(glow)

## smoke out of a stack: soft grey puffs that rise, spread and fade (not voxels, as the art direction keeps smoke)
static func smoke(_at: Vector3) -> CPUParticles3D:
	var p := CPUParticles3D.new(); p.name = "Smoke"
	p.amount = 24; p.lifetime = 5.0; p.preprocess = 5.0
	p.direction = Vector3(0.15, 1, 0); p.spread = 12.0; p.initial_velocity_min = 0.5; p.initial_velocity_max = 0.9
	p.gravity = Vector3(0.25, 0.12, 0); p.damping_min = 0.05; p.damping_max = 0.1
	p.scale_amount_min = 0.6; p.scale_amount_max = 1.0
	var cv := Curve.new(); cv.add_point(Vector2(0, 0.3)); cv.add_point(Vector2(1, 1.6)); p.scale_amount_curve = cv
	var gr := Gradient.new(); gr.set_color(0, Color(0.62, 0.61, 0.6, 0.85)); gr.set_color(1, Color(0.7, 0.7, 0.7, 0.0)); p.color_ramp = gr
	var q := QuadMesh.new(); q.size = Vector2(1.3, 1.3)
	var m := StandardMaterial3D.new(); m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES; m.vertex_color_use_as_albedo = true
	var img := Image.create(32, 32, false, Image.FORMAT_RGBA8)   # a soft round puff
	for x in 32:
		for y in 32:
			var d := Vector2(x - 15.5, y - 15.5).length() / 16.0
			img.set_pixel(x, y, Color(1, 1, 1, clampf(1.0 - d, 0.0, 1.0) ** 1.5))
	m.albedo_texture = ImageTexture.create_from_image(img)
	q.material = m; p.mesh = q
	return p
