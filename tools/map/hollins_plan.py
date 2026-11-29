# Hollin's Cross, top-down plan v2 (north up, plan metres: x east, y south, 260 x 220 m): stages 0-3 of the
# city-planning skill, laid out from the published continent map (/mnt/project-files/lore/main-continent-map.png):
#   - at the head of the south sea's bay, where it narrows to a point with land on both sides;
#   - the Aldwater comes down from Aldrath (2.6 km due north) and runs out into the bay here: the town on both banks;
#   - the lantern road runs north up the river's west bank across the Downs to Aldrath; the "Cross" is that road
#     meeting the coast tracks west to Hearthstead and east (over the bridge) to Brinewick, with the harbour south.
# v2 (Doc Tan, 2026-11-29: "more organic"): streets are curves that bend with the ground and the river, the plaza is the
# ragged open ground where they meet, houses stand in rows along the streets (dense by the plaza and the quay, looser
# outward), each with its yard behind, and back lanes join the streets into blocks.
#   python3 hollins_plan.py out.png        (prints every clash; must print none; writes godot/data/hollins_cross.json)
import math, sys, json, os, random
from PIL import Image, ImageDraw, ImageFont
from building_types import T as TYPES, footprint, t
# ------------------------------------------------------------------ new building types for the port
t('crafters_yard', people='any', name="Hollin's Crafters' Yard", size="36 x 24 m: open sheds round a yard, waterwheel on the river",
  rooms=[(0, 0, 8, 8, 'alchemy\ntable', 'shop'), (8, 0, 7, 8, 'kitchen\nhearth', 'shop'), (15, 0, 6, 8, "yard master,\nrecipe board", 'room'),
         (21, 0, 4, 8, 'gate', 'yard'), (25, 0, 11, 8, 'forge shed:\nforge, anvil,\nplate forge', 'shop'),
         (0, 8, 8, 8, 'relic bench,\nrendering still', 'shop'), (8, 8, 20, 8, 'the yard:\nworking floor', 'yard'), (28, 8, 8, 8, 'smelter,\ncharcoal', 'out'),
         (0, 16, 16, 8, 'bench shed:\nworkbench, gun bench', 'shop'), (16, 16, 10, 8, 'sawpit,\ntimber', 'out'), (26, 16, 10, 8, 'wheel house:\nbellows, grindstone,\nlathe', 'out')],
  doors=[(23, 0, 'h', 4, 'g'), (11.5, 8, 'h', 7, 's'), (18, 8, 'h', 6, 's'), (30.5, 8, 'h', 11, 's'), (4, 8, 'v', 6, 's'), (28, 12, 'v', 6, 's'),
         (8, 20, 'v', 6, 's'), (21, 16, 'h', 10, 's'), (26, 20, 'v', 4, 'o')],
  hearths=[(25, 2), (32, 16)], interior=True,
  note="Hollin's public workyard: a station for every craft's first recipes, shared by anyone who comes ashore; open sheds face the yard, the gate faces the bridge road; the wheel turns in the river")
t('tannery', people='any', name="Tannery and loom shed", size="10 x 8 m with tan pits", interior=True,
  rooms=[(0, 0, 10, 5, 'tanning racks,\nloom', 'shop'), (0, 5, 10, 3, 'tan pits', 'yard')], doors=[(5, 0, 'h', 4, 's'), (5, 5, 'h', 2, 'o')],
  note="downstream of the bridge and downwind of the town, its pits draining to the river mouth: hide to leather, fibre to cloth")
t('slipway', people='any', name="Shipwright's slipway", size="10 x 18 m, roofed, down into the basin", interior=True,
  rooms=[(0, 0, 10, 18, 'slipway\n(a hull on the ways)', 'out')], doors=[(5, 0, 'h', 8, 's')],
  note="the town's shipwright: an open shed over the ways, its foot in the water")
t('market_hall', name="Market hall", size="16 x 10 m, open arcade on posts, stalls inside, hall over",
  rooms=[(0, 0, 16, 10, 'market hall:\nstalls, the market clerk', 'shop')], doors=[(8, 0, 'h', 14, 's'), (0, 5, 'v', 8, 's'), (16, 5, 'v', 8, 's')],
  note="ground floor open on three sides on posts (the stalls; the clerk's desk for the player market); the town hall above")
t('harbour_office', name="Harbourmaster's office", size="6 x 6 m", rooms=[(0, 0, 6, 6, "harbour-\nmaster", 'room')], doors=[(3, 0, 'h', 1.2, 'd')],
  note="Ines's office on the quay by the berth: the ships' book, the tide board")
t('warehouse', people='any', name="Warehouse", size="12 x 8 m, hoist over the doors", rooms=[(0, 0, 12, 8, 'warehouse', 'out')], doors=[(6, 0, 'h', 3, 'd')],
  note="wide doors to the quay, a hoist beam over them")


PW, PH = 260, 220; GAP = 2.0; rng = random.Random(11)
def spline(ctrl, step=0.5):   # Catmull-Rom through the control points: streets bend, they don't corner
    pts = [ctrl[0]] + list(ctrl) + [ctrl[-1]]; out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]; n = max(2, int(math.dist(p1, p2) / step))
        for k in range(n):
            u = k / n; u2 = u * u; u3 = u2 * u
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u3) for j in (0, 1)))
    out.append(tuple(ctrl[-1])); return out
def blob(cx, cy, rx, ry, seed, n=28, j=0.18):   # a ragged round area (woods, meadow, quarry)
    r_ = random.Random(seed); return [(cx + rx * math.cos(a) * (1 + r_.uniform(-j, j)), cy + ry * math.sin(a) * (1 + r_.uniform(-j, j))) for a in [k * math.tau / n for k in range(n)]]

# ------------------------------------------------------------------ the water (the bay's head and the Aldwater's mouth)
RIVER_C = spline([(149, -4), (146, 22), (151.5, 50), (150, 76), (149.5, 100), (149.5, 151)])
def river_hw(y): return 7.5 if y > 70 else 7.5 + min(2.5, (70 - y) * 0.08)   # embanked in the town, wider and reedy above it
QUAY_W = spline([(56, 152.0), (64, 151.2), (128, 151.2), (136, 150.6), (142, 149.5)], 1.0)
QUAY_E = spline([(157, 149.5), (166, 151.0), (184, 152.0), (200, 153.6), (214, 156.5)], 1.0)
SHORE_W = spline([(-2, 186), (12, 175), (25, 165), (36, 157), (48, 153.2), (56, 152.0)], 1.0)
SHORE_E = spline([(214, 156.5), (226, 163), (240, 172), (252, 180), (262, 186)], 1.0)
SEA = SHORE_W + QUAY_W + QUAY_E + SHORE_E + [(262, 222), (-2, 222)]
QUAY_BACK = 137.5                                    # the paved apron runs from the edge back to here
BERTH = (95.0, 155.5)                                # the last ship's centre, lying along the quay (Hollin's Cross is built round it)
BRIDGE_Y = 96.2
# ------------------------------------------------------------------ the streets: (control points, width, name, purpose)
STREETS = [
    ([(101, 84), (103, 70), (108, 52), (113, 34), (118, 16), (123, -4)], 6.0, 'lantern road', 'the plaza north up the Aldwater to Aldrath, 2.6 km'),
    ([(114, 95.5), (128, 95.6), (141, BRIDGE_Y), (159, BRIDGE_Y), (174, 97.5), (192, 101), (212, 105), (234, 110), (264, 113)], 5.0, 'bridge road', 'the plaza east over the bridge, past the crafters\' yard, to Brinewick'),
    ([(81, 99), (66, 101.5), (50, 106), (33, 111), (15, 115), (-4, 116)], 4.5, 'coast road', 'the plaza west along the shore to Hearthstead'),
    ([(97, 115), (96.6, 126), (96, 138)], 9.0, 'harbour street', 'the quay up to the plaza: everyone off the ships'),
    ([(136.5, 97.5), (137.2, 112), (137, 124), (136.6, 138)], 3.5, 'river walk', 'the bridge down the west bank to the quay'),
    ([(103.5, 62), (92, 63.5), (80, 69), (68, 76), (56, 88), (49, 106.5)], 3.0, 'back lane', 'the lantern road round behind the waylodge and inn to the coast road'),
    ([(194, 102), (202, 88), (203, 68), (193, 52)], 3.0, 'mill lane', 'the bridge road north past the yard to the herb meadow'),
    ([(193, 52), (204, 42), (216, 37)], 2.6, 'quarry track', 'the meadow up to the old quarry'),
    ([(36, 110), (33, 95), (30, 78), (31, 64)], 2.6, 'woodlot track', 'the coast road north to the woodlot'),
    ([(212, 105), (210.5, 120), (207, 141)], 3.0, 'east quay lane', 'the bridge road down to the east quay and the slipway'),
    ([(118, 30), (128, 33), (138, 31)], 2.2, 'ford path', 'the lantern road to the stepping stones (the herb meadow from the west bank)'),
]
ROADS = [(spline(c), w, n, why) for c, w, n, why in STREETS]
PLAZA = spline([(80, 93), (85, 86), (96, 82), (106, 81.5), (114, 87.5), (117.5, 96), (113, 106), (105, 113), (96.5, 116), (87, 113), (80.5, 104.5), (80, 93)], 1.0)
WAYSTONE = (97.0, 98.0, 5.0, 5.0, 0.0)
WOODS = (blob(34, 36, 30, 26, 3), "Hollin's woodlot: coppiced oak and ash (logging)")
MEADOW = (blob(176, 34, 22, 20, 5), 'river meadow: herbs (herbalism)')
QUARRY = (blob(232, 30, 17, 13, 7, j=0.1), 'old quarry: stone, copper, iron-stone (mining)')
GARDENS = (blob(14, 140, 11, 8, 9, j=0.08), 'allotments: the coast-road cottages\' kitchen gardens')
AREAS = [WOODS, MEADOW, QUARRY, GARDENS]
WRECK = (15, 168, 'a wreck on the beach: scrap (salvage)')

# ------------------------------------------------------------------ geometry
def corners(x, y, w, h, a):
    ca, sa = math.cos(a), math.sin(a); return [(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]]
def overlap(A, Bq, pad):
    for poly in (A, Bq):
        for i in range(4):
            x0, y0 = poly[i]; x1, y1 = poly[(i + 1) % 4]; nx, ny = y0 - y1, x1 - x0; L = math.hypot(nx, ny); nx /= L; ny /= L
            pa = [px * nx + py * ny for px, py in A]; pb = [px * nx + py * ny for px, py in Bq]
            if max(pa) + pad <= min(pb) or max(pb) + pad <= min(pa): return False
    return True
def outline(x, y, w, h, a, step=0.7):
    cs = corners(x, y, w, h, a); out = [(x, y)]
    for i in range(4):
        (x0, y0), (x1, y1) = cs[i], cs[(i + 1) % 4]; n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        out += [(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(n)]
    return out
def inside(p, poly):
    x, y = p; c = False
    for i in range(len(poly)):
        x0, y0 = poly[i]; x1, y1 = poly[i - 1]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0): c = not c
    return c
def segd(p, a, b):
    ax, ay = a; bx, by = b; px, py = p; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
    if L == 0: return math.dist(p, a)
    tt = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return math.hypot(px - ax - tt * dx, py - ay - tt * dy)
def pdist(p, pts): return min(segd(p, a, b) for a, b in zip(pts, pts[1:]))
def river_d(p):   # metres outside the river's water (negative in it)
    best = 1e9
    for a, b in zip(RIVER_C, RIVER_C[1:]):
        dd = segd(p, a, b)
        if dd < best: best = dd; yy = a[1]
    return best - river_hw(yy)
def on_quay(p):
    if p[1] < QUAY_BACK: return False
    return (56 <= p[0] <= 142) or (157 <= p[0] <= 214)
def arc(pts):
    s = [0.0]
    for a, b in zip(pts, pts[1:]): s.append(s[-1] + math.dist(a, b))
    return s
def at_arc(pts, S_, s):   # point and unit tangent at arc length s
    s = max(0.0, min(S_[-1] - 1e-6, s))
    for i in range(len(S_) - 1):
        if S_[i + 1] >= s:
            a, b = pts[i], pts[i + 1]; L = S_[i + 1] - S_[i] or 1e-6; u = (s - S_[i]) / L
            return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u), ((b[0] - a[0]) / L, (b[1] - a[1]) / L)

placed = []   # [x, y, w, h, a, colour, number, name, type, plot or None]
def plot_geo(ty, x, y, w, h, a):   # the yard behind: the type's plot at its least depth (it reaches farther where there's room)
    pl = TYPES[ty]['plot']
    if not pl: return None
    px, pw, dmin, dmax, lab = pl; dep = dmin
    ca, sa = math.cos(a), math.sin(a); u, v = px + pw / 2 - w / 2, h + dep / 2 - h / 2
    return (x + u * ca - v * sa, y + u * sa + v * ca, pw, dep, a, lab)
def problems_for(geo, plot, ty, skip=-1):
    out = []; ci = corners(*geo)
    for j, q in enumerate(placed):
        if j == skip: continue
        cj = corners(*q[:5])
        if overlap(ci, cj, GAP): out.append('overlaps %d %s' % (q[6], q[8]))
        if q[9] and overlap(ci, corners(*q[9][:5]), 0.5): out.append('on the yard of %d %s' % (q[6], q[8]))
        if plot and overlap(corners(*plot[:5]), cj, 0.5): out.append('its yard on %d %s' % (q[6], q[8]))
        if plot and q[9] and overlap(corners(*plot[:5]), corners(*q[9][:5]), 0.0): out.append('its yard on the yard of %d %s' % (q[6], q[8]))
    if overlap(ci, corners(*WAYSTONE), GAP): out.append('on the waystone')
    hits = set()
    for k, shape in enumerate([geo] + ([plot[:5]] if plot else [])):
        for p in outline(*shape):
            for pts, rw, rn, _ in ROADS:
                if pdist(p, pts) < rw / 2 + (0.6 if k == 0 else 0.2): hits.add('the ' + rn)
            if inside(p, PLAZA): hits.add('the plaza')
            if inside(p, SEA) and ty != 'slipway': hits.add('the sea')
            if river_d(p) < (2.0 if ty != 'crafters_yard' else 0.6): hits.add('the river')
            if on_quay(p) and ty != 'slipway': hits.add('the quay')
            for poly, an in AREAS:
                if inside(p, poly): hits.add(an.split(':')[0])
            if not (0 <= p[0] <= PW and 0 <= p[1] <= PH): hits.add('the plan edge')
    return out + ['on ' + h_ for h_ in sorted(hits)]
def local(geo, u, v):
    x, y, w, h, a = geo[:5]; uu, vv = u - w / 2, v - h / 2; ca, sa = math.cos(a), math.sin(a); return (x + uu * ca - vv * sa, y + uu * sa + vv * ca)
def road_named(n): return next(r for r in ROADS if r[2] == n)
def front_at(street, s, side, w, h, setback):   # a building centred at arc s, on side (+1 left of travel, -1 right), facing the street
    if street == 'plaza': pts, rw = PLAZA, 0.0
    else: pts, rw = road_named(street)[:2]
    S_ = arc(pts); (qx, qy), (tx, ty_) = at_arc(pts, S_, s); nx, ny = ty_ * side, -tx * side
    off = rw / 2 + setback + h / 2; return qx + nx * off, qy + ny * off, math.atan2(-nx, ny)
def side_of(street, ref):
    pts = PLAZA if street == 'plaza' else road_named(street)[0]; S_ = arc(pts)
    best = min(range(len(pts)), key=lambda i: math.dist(pts[i], ref)); (qx, qy), (tx, ty_) = at_arc(pts, S_, S_[best])
    return (1 if (ref[0] - qx) * ty_ - (ref[1] - qy) * tx > 0 else -1), S_[best]
def put(ty, street, ref, setback, zone, n, name, jitter=0.0, search=14):
    """A landmark: on the street's side that ref is on, as near ref as it fits."""
    w, h = footprint(ty); side, s0 = side_of(street, ref)
    if street == 'plaza': side = -1 if inside(ref, PLAZA) else side
    for k in range(0, search * 2 + 1):
        s = s0 + (k // 2 + 1) * (1 if k % 2 else -1) * 0.5 if k else s0
        x, y, a = front_at(street, s, side, w, h, setback); a += jitter
        pl = plot_geo(ty, x, y, w, h, a)
        if not problems_for((x, y, w, h, a), pl, ty):
            placed.append([x, y, w, h, a, zone, n, name, ty, pl]); return True
    x, y, a = front_at(street, s0, side, w, h, setback); a += jitter
    placed.append([x, y, w, h, a, zone, n, name, ty, plot_geo(ty, x, y, w, h, a)]); return False
def row(street, ref, s_from, s_to, types, setback, spacing, zone, n, name):
    """Houses in a row along a stretch of street, each as soon as the last one leaves room: dense where spacing is small."""
    side, _ = side_of(street, ref); pts = road_named(street)[0]; S_ = arc(pts); s = s_from; k = 0
    s_to = min(s_to, S_[-1])
    while s < s_to:
        ty = types[k % len(types)]; w, h = footprint(ty)
        jit = rng.uniform(-0.06, 0.06); sb = setback + rng.uniform(-0.3, 0.6)
        x, y, a = front_at(street, s + w / 2, side, w, h, sb); a += jit
        pl = plot_geo(ty, x, y, w, h, a)
        if problems_for((x, y, w, h, a), pl, ty): s += 1.0; continue
        placed.append([x, y, w, h, a, zone, n, name if k == 0 else '', ty, pl]); s += w + spacing + rng.uniform(0, spacing * 0.6); k += 1

N_, E_, S_d, W_ = 0.0, math.pi / 2, math.pi, -math.pi / 2
RICH, MID, POOR, TRADE, PUB, CRAFT = (214, 170, 108), (166, 122, 84), (124, 100, 80), (112, 100, 96), (150, 96, 64), (196, 120, 60)
def quay_put(ty, x, zone, n, name, back=QUAY_BACK - 1.2):
    w, h = footprint(ty); y = back - h / 2; a = S_d + rng.uniform(-0.03, 0.03)
    pl = plot_geo(ty, x, y, w, h, a)
    placed.append([x, y, w, h, a, zone, n, name, ty, pl])
# the landmarks first, where the town's life puts them (stage 2, logistics)
quay_put('warehouse', 64, TRADE, 1, 'Warehouse')
quay_put('store', 78, TRADE, 2, 'Rope and sail store')
quay_put('harbour_office', 87.5, PUB, 3, "Harbourmaster's office (Ines)")
put('inn', 'coast road', (72, 94), 1.0, PUB, 7, 'The Wayhouse: inn on the plaza (food, the cook)', search=40)
put('waylodge', 'plaza', (86, 76), 1.0, PUB, 8, "Hollin's waylodge (Sister Wenna)")
put('market_hall', 'plaza', (122, 86), 1.2, PUB, 9, 'Market hall (the market clerk)')
put('street_house', 'plaza', (112, 116), 1.0, MID, 4, "Chandler's: lamp oil and lanterns (the merchant)")
put('crafters_yard', 'bridge road', (182, 84), 2.0, CRAFT, 15, "Hollin's Crafters' Yard: a first station for every craft")
put('tannery', 'bridge road', (168, 112), 2.0, CRAFT, 16, 'Tannery and loom shed (downstream, downwind)')
put('smokehouse', 'east quay lane', (200, 126), 1.2, TRADE, 19, 'Smokehouse')
placed.append([172.0, 141.5] + list(footprint('slipway')) + [S_d, CRAFT, 17, "Shipwright's slipway", 'slipway', None])
# then the rows: dense round the plaza and the quay, looser out along the roads
row('harbour street', (88, 126), 0, 30, ['street_house'], 0.6, 2.2, MID, 5, "Fishmonger's and the quay-side houses")
row('harbour street', (106, 126), 0, 30, ['street_house', 'street_house'], 0.6, 2.2, MID, 5, '')
row('river walk', (130, 120), 0, 45, ['street_house', 'store'], 0.8, 2.4, TRADE, 6, 'Chandlery stores and houses on the river walk')
row('lantern road', (96, 60), 6, 80, ['street_house', 'street_house', 'merchant_house_small'], 1.0, 2.4, MID, 10, 'Houses up the lantern road (west)')
row('lantern road', (114, 60), 6, 70, ['street_house', 'merchant_house_small', 'street_house'], 1.0, 2.6, MID, 11, 'Houses up the lantern road (east)')
row('coast road', (60, 96), 6, 60, ['merchant_house', 'merchant_house_small'], 2.2, 3.0, RICH, 13, 'Merchants and ship owners (upwind, on the rise)')
row('coast road', (60, 112), 4, 90, ['cottage'], 1.4, 3.6, MID, 20, 'Cottages on the coast road')
row('back lane', (88, 72), 4, 50, ['cottage', 'street_house'], 1.0, 3.0, MID, 12, 'Cottages on the back lane')
row('bridge road', (200, 112), 22, 120, ['cottage'], 1.2, 3.4, POOR, 18, "Fishers' cottages (downwind, by the east quay)")
row('bridge road', (220, 100), 50, 120, ['cottage'], 1.2, 3.8, POOR, 18, '')
row('east quay lane', (216, 122), 0, 40, ['cottage'], 1.0, 3.0, POOR, 18, '')

# ------------------------------------------------------------------ checks: every building against everything
problems = []
for i, q in enumerate(placed):
    for pr in problems_for(q[:5], q[9], q[8], skip=i): problems.append('BUILDING %d %s %s' % (q[6], q[8], pr))
    fx, fy = local(q, q[2] / 2, -1.5)   # the front must open onto a street, the plaza or the quay
    ok = any(pdist((fx, fy), pts) < rw / 2 + 3.5 for pts, rw, _, _ in ROADS) or inside((fx, fy), PLAZA) or pdist((fx, fy), PLAZA) < 3.5 \
        or on_quay((fx, fy + 2.0)) or inside((fx, fy), SEA)
    if not ok: problems.append('DOOR %d %s faces nothing (front at %.0f, %.0f)' % (q[6], q[8], fx, fy))
for pts, rw, rn, why in ROADS:
    if not why: problems.append('PATH-WHY ' + rn)
problems = sorted(set(problems))

# ------------------------------------------------------------------ draw
S = 5.0; MW, MH = int(PW * S), int(PH * S); W = MW + 540
img = Image.new('RGB', (W, MH), (112, 146, 82)); d = ImageDraw.Draw(img)
F = lambda s, b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if b else ''), s)
P = lambda x, y: (x * S, y * S)
def height(x, y):   # the land: the quay at 1 m, the Downs rising north, a little lift on the east bank (shared with the game)
    return 1.0 + max(0.0, 137.5 - y) * 0.075 + 1.2 * math.sin(x / 37.0) * min(1.0, max(0.0, 137.5 - y) / 40.0)
for lvl in range(3, 14, 2):   # contours every 2 m
    pts = []
    for x in range(0, PW + 1, 2):
        lo, hi = 0.0, 140.0
        for _ in range(30):
            m = (lo + hi) / 2
            if height(x, m) > lvl: lo = m
            else: hi = m
        pts.append(P(x, lo))
    d.line(pts, fill=(98, 132, 70), width=2); d.text((4, pts[0][1] - 14), '%d m' % lvl, fill=(70, 100, 50), font=F(11))
for poly, an in AREAS:
    c = {'Hollin': (70, 112, 60), 'river': (140, 170, 94), 'old': (150, 142, 128), 'allotments': (124, 104, 66)}[an.split()[0].rstrip("'s")] if an.split()[0].rstrip("'s") in ('Hollin', 'river', 'old', 'allotments') else (120, 120, 120)
    d.polygon([P(*q) for q in poly], fill=c, outline=tuple(int(v * 0.8) for v in c))
for _ in range(700):   # the woodlot's trees, the meadow's flowers
    x, y = rng.uniform(0, PW), rng.uniform(0, PH)
    if inside((x, y), WOODS[0]): d.ellipse([P(x - 1.6, y - 1.6), P(x + 1.6, y + 1.6)], fill=(52, 92, 48))
    elif inside((x, y), MEADOW[0]): d.ellipse([P(x - 0.6, y - 0.6), P(x + 0.6, y + 0.6)], fill=(210, 130, 170) if x % 2 < 1 else (230, 210, 90))
    elif inside((x, y), QUARRY[0]): d.rectangle([P(x - 0.8, y - 0.6), P(x + 0.8, y + 0.6)], fill=(120, 114, 106))
d.polygon([P(*q) for q in SHORE_W[:-1] + [(56, 147), (36, 152), (-2, 180)]], fill=(214, 196, 150))
d.polygon([P(*q) for q in SHORE_E + [(262, 180), (226, 157), (214, 151)]], fill=(214, 196, 150))
d.polygon([P(*q) for q in SEA], fill=(64, 118, 146))
rv = [(x - river_hw(y), y) for x, y in RIVER_C] + [(x + river_hw(y), y) for x, y in reversed(RIVER_C)]
d.polygon([P(*q) for q in rv], fill=(74, 132, 158))
for x, y in RIVER_C[::6]:
    if y < 70: d.line([P(x - river_hw(y) - 0.8, y), P(x - river_hw(y) + 0.6, y - 1.5)], fill=(90, 120, 70), width=2); d.line([P(x + river_hw(y) + 0.8, y), P(x + river_hw(y) - 0.6, y - 1.5)], fill=(90, 120, 70), width=2)
d.polygon([P(*q) for q in [(56, QUAY_BACK)] + QUAY_W + [(142, QUAY_BACK)]], fill=(158, 152, 140), outline=(110, 104, 96))
d.polygon([P(*q) for q in [(157, QUAY_BACK)] + QUAY_E + [(212, QUAY_BACK)]], fill=(158, 152, 140), outline=(110, 104, 96))
d.line([P(*q) for q in QUAY_W], fill=(96, 92, 86), width=4); d.line([P(*q) for q in QUAY_E], fill=(96, 92, 86), width=4)
d.line([P(x - river_hw(y), y) for x, y in RIVER_C if y > 70], fill=(120, 116, 108), width=3); d.line([P(x + river_hw(y), y) for x, y in RIVER_C if y > 70], fill=(120, 116, 108), width=3)
ROADC = (178, 152, 114)
for pts, rw, rn, _ in sorted(ROADS, key=lambda r: r[1]):
    d.line([P(*q) for q in pts], fill=ROADC if rw >= 4 else (184, 162, 124), width=int(rw * S), joint='curve')
    for q in (pts[0], pts[-1]): d.ellipse([P(q[0] - rw / 2, q[1] - rw / 2), P(q[0] + rw / 2, q[1] + rw / 2)], fill=ROADC)
d.polygon([P(*q) for q in PLAZA], fill=(170, 162, 146), outline=(130, 122, 110))
d.rectangle([P(141, BRIDGE_Y - 3.2), P(159, BRIDGE_Y + 3.2)], fill=(150, 144, 132), outline=(90, 86, 80), width=3)
for k in range(5): d.ellipse([P(140 + k * 4.2, 31 + (k % 2) * 0.8), P(141.2 + k * 4.2, 32.2 + (k % 2) * 0.8)], fill=(150, 144, 132))   # stepping stones
d.polygon([P(*q) for q in corners(*WAYSTONE)], fill=(214, 206, 186), outline=(90, 84, 70), width=3)
d.ellipse([P(WAYSTONE[0] - 1, WAYSTONE[1] - 1), P(WAYSTONE[0] + 1, WAYSTONE[1] + 1)], fill=(255, 210, 110))
d.text(P(WRECK[0] - 3, WRECK[1] - 3), 'x', fill=(80, 60, 40), font=F(30, True))
def kind_fill(kind, c): return {'yard': (186, 170, 136), 'out': tuple(int(v * 0.8) for v in c), 'shop': tuple(min(255, int(v * 1.12)) for v in c), 'garden': (120, 150, 80)}.get(kind, c)
for q in placed:
    x, y, w, h, a, c, n, name, ty, pl = q
    if pl: d.polygon([P(*z) for z in corners(*pl[:5])], fill=(138, 156, 92), outline=(110, 90, 60), width=2)
    for rr in TYPES[ty]['rooms']:
        cxr, cyr = local(q, rr[0] + rr[2] / 2, rr[1] + rr[3] / 2)
        d.polygon([P(*z) for z in corners(cxr, cyr, rr[2], rr[3], a)], fill=kind_fill(rr[5], c), outline=(50, 40, 30), width=2)
    for dx_, dy_, o, dw, dk in TYPES[ty]['doors']:
        p0, p1 = (local(q, dx_ - dw / 2, dy_), local(q, dx_ + dw / 2, dy_)) if o == 'h' else (local(q, dx_, dy_ - dw / 2), local(q, dx_, dy_ + dw / 2))
        d.line([P(*p0), P(*p1)], fill=(250, 240, 200) if dk in 'sog' else (230, 60, 40), width=4)
    if name: lx, ly = local(q, w / 2, h / 2); d.text(P(lx, ly), str(n), fill=(255, 255, 255), font=F(16, True), anchor='mm', stroke_width=2, stroke_fill=(30, 20, 10))
def ship(x, y, l, wd):
    pts = [(-l / 2, 0), (-l / 2 + 2, -wd / 2), (l / 2 - 5, -wd / 2), (l / 2, 0), (l / 2 - 5, wd / 2), (-l / 2 + 2, wd / 2)]
    d.polygon([P(x + u, y + v) for u, v in pts], fill=(120, 84, 56), outline=(50, 34, 22), width=2)
ship(BERTH[0], BERTH[1], 26, 7)
lab = [(95, 163, 'the last ship of Farhallow, berthed'), (149, 60, 'the Aldwater'), (96, 200, 'the bay of the south sea'),
       (126, 6, 'to Aldrath'), (16, 120, 'to Hearthstead'), (246, 106, 'to Brinewick'), (97, 104, "Hollin's stone"),
       (34, 36, 'woodlot'), (176, 26, 'herb meadow'), (232, 30, 'quarry'), (14, 140, 'allotments'), (150, 90, 'bridge'), (24, 178, 'wreck'), (138, 36, 'ford')]
for x, y, tx in lab: d.text(P(x, y), tx, fill=(250, 250, 240), font=F(15, True), anchor='mm', stroke_width=2, stroke_fill=(30, 40, 50))
d.text((10, 8), "HOLLIN'S CROSS  plan v2  (north up, ticks 20 m)", fill=(255, 255, 255), font=F(20, True), stroke_width=2, stroke_fill=(0, 0, 0))
for k in range(0, PW + 1, 20): d.line([P(k, 0), P(k, 3)], fill=(255, 255, 255), width=2)
d.text((10, MH - 26), 'wind from the south-west, off the sea: smoke and smells drift north-east, over the crafters\' bank', fill=(255, 255, 240), font=F(14), stroke_width=2, stroke_fill=(0, 0, 0))
x0 = MW + 14; yy = 14; d.rectangle([MW, 0, W, MH], fill=(236, 230, 214))
d.text((x0, yy), 'Buildings (%d)' % len(placed), fill=(30, 30, 30), font=F(18, True)); yy += 28
for q in placed:
    if not q[7]: continue
    d.rectangle([x0, yy + 2, x0 + 14, yy + 16], fill=q[5], outline=(40, 40, 40)); txt = '%d  %s' % (q[6], q[7])
    for ln in [txt[i:i + 56] for i in range(0, len(txt), 56)]: d.text((x0 + 22, yy), ln, fill=(30, 30, 30), font=F(13)); yy += 18
    yy += 2
yy += 8; d.text((x0, yy), 'Gathering', fill=(30, 30, 30), font=F(18, True)); yy += 26
for t_ in [a_[1] for a_ in AREAS[:3]] + [WRECK[2], 'the quay: fishing']: d.text((x0 + 4, yy), '- ' + t_, fill=(30, 30, 30), font=F(13)); yy += 18
yy += 8; d.text((x0, yy), 'Crafters\' Yard (15): forge and anvil (Smith), plate forge', fill=(30, 30, 30), font=F(13)); yy += 18
for ln in ['(Armourer), gun bench (Gunwright), workbench (Tinkerer),', 'alchemy table (Alchemist), kitchen hearth (Cook), relic', 'bench and rendering still (Relicwright), smelter, sawpit,', 'waterwheel; tanning racks and loom at 16 (Leatherworker);', 'the slipway at 17 (Shipwright)']:
    d.text((x0, yy), ln, fill=(30, 30, 30), font=F(13)); yy += 18
yy += 10; d.text((x0, yy), 'Problems: %d' % len(problems), fill=(160, 30, 30) if problems else (30, 110, 40), font=F(16, True))
img.save(sys.argv[1] if len(sys.argv) > 1 else '/tmp/hollins_plan.png')
for p_ in problems: print(p_)
print('%d buildings, %d problems' % (len(placed), len(problems)))

# ------------------------------------------------------------------ the plan for the game (godot/data/hollins_cross.json)
def street_doors(q):
    return [list(local(q, dx_, dy_)) + [o, dw, dk] for dx_, dy_, o, dw, dk in TYPES[q[8]]['doors']]
data = {'size': [PW, PH], 'berth': list(BERTH), 'quay_back': QUAY_BACK, 'bridge_y': BRIDGE_Y,
        'buildings': [dict(type=q[8], x=q[0], y=q[1], w=q[2], h=q[3], a=q[4], n=q[6], name=q[7], zone={RICH: 'rich', MID: 'middling', POOR: 'poor', TRADE: 'trade', PUB: 'public', CRAFT: 'craft'}[q[5]],
                           doors=street_doors(q), plot=(dict(x=q[9][0], y=q[9][1], w=q[9][2], h=q[9][3], a=q[9][4], label=q[9][5]) if q[9] else None)) for q in placed],
        'roads': [dict(name=rn, width=rw, purpose=why, pts=[list(p) for p in pts[::2]] + [list(pts[-1])]) for pts, rw, rn, why in ROADS],
        'plaza': [list(p) for p in PLAZA], 'waystone': list(WAYSTONE[:2]),
        'river': [[x, y, river_hw(y)] for x, y in RIVER_C[::2]], 'quay_w': [list(p) for p in QUAY_W], 'quay_e': [list(p) for p in QUAY_E],
        'shore_w': [list(p) for p in SHORE_W], 'shore_e': [list(p) for p in SHORE_E],
        'areas': {an.split(':')[0]: [list(p) for p in poly] for poly, an in AREAS}, 'wreck': list(WRECK[:2])}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'godot', 'data', 'hollins_cross.json')
json.dump(data, open(out, 'w'), indent=0); print('wrote', os.path.relpath(out))

# ------------------------------------------------------------------ the ground for the game: heights every metre (float32,
# godot/data/hollins_ground.bin) and what the ground is every 25 cm (godot/data/hollins_kinds.png: red path, green sand,
# blue dirt), so the game reads them instead of working them out cell by cell
import numpy as np
from PIL import Image as _Im, ImageDraw as _Dr
GX0, GY0, GW, GH_ = -30.0, -30.0, 320, 236          # the ground's rectangle in plan metres
DECK = 1.0
def dist_to(xs, ys, pts, maxd):   # distance from every grid point to a polyline, capped (vectorised per segment, in a window)
    D = np.full(xs.shape, maxd, dtype=np.float32)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        x0, x1 = min(ax, bx) - maxd, max(ax, bx) + maxd; y0, y1 = min(ay, by) - maxd, max(ay, by) + maxd
        m = (xs >= x0) & (xs <= x1) & (ys >= y0) & (ys <= y1)
        if not m.any(): continue
        px, py = xs[m], ys[m]; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy or 1e-9
        u = np.clip(((px - ax) * dx + (py - ay) * dy) / L, 0, 1); dd = np.hypot(px - ax - u * dx, py - ay - u * dy)
        D[m] = np.minimum(D[m], dd)
    return D
def poly_mask(poly, x0, y0, res, w, h):
    im = _Im.new('L', (w, h), 0); _Dr.Draw(im).polygon([((x - x0) / res, (y - y0) / res) for x, y in poly], fill=1)
    return np.array(im, dtype=bool)
def base_h(xs, ys):
    up = np.maximum(0.0, QUAY_BACK - ys)
    return 1.0 + up * 0.075 + 1.2 * np.sin(xs / 37.0) * np.clip(up / 40.0, 0, 1)
# heights at the 1 m corners
gx, gy = np.meshgrid(GX0 + np.arange(GW + 1), GY0 + np.arange(GH_ + 1)); gx = gx.astype(np.float32); gy = gy.astype(np.float32)
Hh = base_h(gx, gy)
shore_d = dist_to(gx, gy, SHORE_W + QUAY_W + QUAY_E + SHORE_E, 30.0)
sea_m = poly_mask(SEA, GX0 - 0.5, GY0 - 0.5, 1.0, GW + 1, GH_ + 1)
quay_m = (gy >= QUAY_BACK) & (((gx >= 56) & (gx <= 142)) | ((gx >= 157) & (gx <= 214))) & ~sea_m
south = (gy > QUAY_BACK - 2) & ~quay_m & ~sea_m        # the beaches beyond the quays: down to the waterline
Hh = np.where(south, np.minimum(Hh, 0.15 + 0.16 * shore_d), Hh)
Hh = np.where(quay_m, 0.3, Hh)
Hh = np.where(sea_m, np.maximum(-4.0, -0.5 - 0.22 * shore_d), Hh)
riv = np.full(gx.shape, 30.0, dtype=np.float32)
for (ax, ay), (bx, by) in zip(RIVER_C, RIVER_C[1:]):
    hw = river_hw((ay + by) / 2); seg = dist_to(gx, gy, [(ax, ay), (bx, by)], 30.0) - hw; riv = np.minimum(riv, seg)
town = gy >= 70
Hh = np.where(riv < 0, np.where(town, -2.2, -1.6), Hh)
bank = (riv >= 0) & (riv < 9) & ~town                  # above the town, natural banks down to the water, reeds
Hh = np.where(bank, -0.2 + (Hh + 0.2) * (np.clip(riv, 0, 9) / 9.0) ** 0.8, Hh)
# the old quarry: dug into the Downs, its worked face on the north, a ramp out on the south-west where the track comes in
qm = poly_mask(QUARRY[0], GX0 - 0.5, GY0 - 0.5, 1.0, GW + 1, GH_ + 1)
qc = (232.0, 30.0); qd = np.hypot((gx - qc[0]) / 17.0, (gy - qc[1]) / 13.0)
dig = np.clip((1.05 - qd) / 0.12, 0, 1) * np.where(gy < qc[1] + 4, 4.0, 2.2)
ramp = np.clip(((gx - 218) * -0.6 + (gy - 36) * 0.8) / 6.0, 0, 1)
Hh = Hh - dig * (1 - ramp)
# each building on its own level pad (snapped to the ground kit's 0.5 m step), the ground eased round it
pads = []
for q in placed:
    x, y, w, h, a = q[:5]; fx, fy = local(q, w / 2, -1.0)
    lvl = round(float(base_h(np.float32(fx), np.float32(fy))) * 2) / 2; pads.append(lvl)
    ca, sa = math.cos(a), math.sin(a); dx_, dy_ = gx - x, gy - y; u = dx_ * ca + dy_ * sa; v = -dx_ * sa + dy_ * ca
    od = np.sqrt(np.maximum(np.abs(u) - (w / 2 + 0.6), 0) ** 2 + np.maximum(np.abs(v) - (h / 2 + 0.6), 0) ** 2)
    k = np.clip(1.0 - od / 3.0, 0, 1); k = k * k * (3 - 2 * k)
    Hh = np.where((od < 3.0) & ~sea_m & (riv > 0.5), Hh * (1 - k) + lvl * k, Hh)
wsx, wsy = WAYSTONE[:2]; wl = round(float(base_h(np.float32(wsx), np.float32(wsy))) * 2) / 2
hdr = np.array([GX0, GY0, GW + 1, GH_ + 1], dtype=np.float32)
gd = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'godot', 'data')
with open(os.path.join(gd, 'hollins_ground.bin'), 'wb') as fo: fo.write(hdr.tobytes()); fo.write(Hh.astype(np.float32).tobytes())
# what the ground is, every 25 cm
R = 0.25; KW, KH = int((GW) / R), int((GH_) / R)
kx, ky = np.meshgrid(GX0 + (np.arange(KW) + 0.5) * R, GY0 + (np.arange(KH) + 0.5) * R); kx = kx.astype(np.float32); ky = ky.astype(np.float32)
nz = (np.sin(kx * 1.7) * np.cos(ky * 1.3) + np.sin(kx * 0.6 + ky * 0.9)) * 0.5
_pm = _Im.new('L', (KW, KH), 0); _pd = _Dr.Draw(_pm)
for pts, rw, rn, _ in ROADS:   # each road drawn round, a little wider and narrower along its length
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        wv = rw * (1.0 + 0.12 * math.sin(ax * 0.7 + ay * 0.5)); c0 = ((ax - GX0) / R, (ay - GY0) / R)
        _pd.line([c0, ((bx - GX0) / R, (by - GY0) / R)], fill=1, width=int(wv / R)); r_ = wv / 2 / R
        _pd.ellipse([c0[0] - r_, c0[1] - r_, c0[0] + r_, c0[1] + r_], fill=1)
path = np.array(_pm, dtype=bool) | poly_mask(PLAZA, GX0, GY0, R, KW, KH)
sand = poly_mask(SEA, GX0, GY0, R, KW, KH) | ((dist_to(kx, ky, SHORE_W + SHORE_E, 8.0) < 5.0 + 1.5 * nz) & (ky > QUAY_BACK - 4))
dirt = np.zeros(kx.shape, bool)
for q in placed:
    if not q[9]: continue
    x, y, w, h, a = q[9][:5]; ca, sa = math.cos(a), math.sin(a); dx_, dy_ = kx - x, ky - y
    dirt |= (np.abs(dx_ * ca + dy_ * sa) < w / 2) & (np.abs(-dx_ * sa + dy_ * ca) < h / 2)
dirt |= poly_mask(QUARRY[0], GX0, GY0, R, KW, KH)
_rn = np.random.RandomState(5).rand(KH // 24 + 2, KW // 24 + 2).astype(np.float32)   # soft random patches
patch = np.array(_Im.fromarray((_rn * 255).astype(np.uint8)).resize((KW, KH), _Im.BICUBIC), dtype=np.float32) / 255.0
dirt |= poly_mask(WOODS[0], GX0, GY0, R, KW, KH) & (patch > 0.55)          # leaf litter in the woodlot's shade
paved = poly_mask(PLAZA, GX0, GY0, R, KW, KH)
_hs = _Im.new('L', (KW, KH), 0); _hd = _Dr.Draw(_hs); _hp = road_named('harbour street')[0]
_hd.line([((x - GX0) / R, (y - GY0) / R) for x, y in _hp], fill=1, width=int(9.0 / R))
paved |= np.array(_hs, dtype=bool)
for q in placed:
    if q[8] not in ('crafters_yard', 'market_hall', 'tannery'): continue
    x, y, w, h, a = q[:5]; ca, sa = math.cos(a), math.sin(a); dx_, dy_ = kx - x, ky - y
    inb = (np.abs(dx_ * ca + dy_ * sa) < w / 2 + 0.3) & (np.abs(-dx_ * sa + dy_ * ca) < h / 2 + 0.3)
    if q[8] == 'tannery': dirt |= inb
    else: paved |= inb
path |= paved
img_k = np.zeros((KH, KW, 4), np.uint8); img_k[..., 3] = np.where(paved, 0, 255)
img_k[..., 2] = np.where(dirt & ~path, 255, 0); img_k[..., 1] = np.where(sand & ~path, 255, 0); img_k[..., 0] = np.where(path, 255, 0)
_Im.fromarray(img_k, 'RGBA').save(os.path.join(gd, 'hollins_kinds.png'))
data['ground'] = dict(x0=GX0, y0=GY0, w=GW, h=GH_, kmap=R); data['pads'] = pads; data['waystone_level'] = wl
json.dump(data, open(out, 'w'), indent=0); print('wrote the ground: %dx%d heights, %dx%d kinds' % (GW + 1, GH_ + 1, KW, KH))
