# Hollin's Cross, top-down plan v1 (north up, plan metres: x east, y south, 260 x 220 m): stages 0-3 of the
# city-planning skill, laid out from the published continent map (/mnt/project-files/lore/main-continent-map.png):
#   - at the head of the south sea's bay, where it narrows to a point with land on both sides;
#   - the Aldwater comes down from Aldrath (2.6 km due north) and runs out into the bay here: the town on both banks;
#   - the lantern road runs north up the river's west bank across the Downs to Aldrath; the "Cross" is that road
#     meeting the coast tracks west to Hearthstead and east (over the bridge) to Brinewick, with the harbour south.
#   python3 hollins_plan.py out.png        (prints every clash; must print none)
import math, sys
from PIL import Image, ImageDraw, ImageFont
from building_types import T as TYPES, footprint, t

PW, PH = 260, 220; S = 5.0; GAP = 2.0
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

# ------------------------------------------------------------------ the land and the water (from the map)
SEA = [(0, 184), (38, 151), (142, 151), (142, 150), (158, 150), (158, 151), (217, 151), (260, 192), (260, 220), (0, 220)]
RIVER = [(142, 0), (158, 0), (158, 151), (142, 151)]
BRIDGE = (141, 95.5, 159, 101.5)
QUAYS = [((40, 131, 142, 150), 'west quay'), ((158, 131, 215, 150), 'east quay')]
PLAZA = (96, 100, 17.0)
WOODS = ((6, 10, 62, 62), "Hollin's woodlot: coppiced oak and ash (logging)")
MEADOW = ((162, 12, 204, 60), 'river meadow: herbs (herbalism)')
QUARRY = ((214, 18, 252, 50), 'old quarry: stone, copper, iron-stone (mining)')
FIELDS = ((4, 131, 30, 150), 'kitchen gardens')
WRECK = (22, 170, 'a wreck on the beach: scrap (salvage)')
ROADS = [([(100, 83.5), (104, 70), (112, 40), (124, 0)], 6.0, 'lantern road, north to Aldrath (2.6 km)'),
         ([(112, 99), (141, 98.5), (159, 98.5), (176, 98.5), (200, 103), (260, 112)], 5.0, 'bridge road, east to Brinewick'),
         ([(79.5, 97), (58, 101), (34, 110), (0, 116)], 4.0, 'coast road, west to Hearthstead'),
         ([(96, 116), (96, 131)], 8.0, 'harbour street: the quay to the plaza'),
         ([(200, 103), (206, 118), (212, 131)], 3.0, 'east quay lane')]
# ------------------------------------------------------------------ the buildings (type, x, y, angle: 0 faces north,
# pi/2 east, pi south, -pi/2 west; zone; number; name)
N, E, Sd, Wd = 0.0, math.pi / 2, math.pi, -math.pi / 2
RICH, MID, POOR, TRADE, PUB, CRAFT = (214, 170, 108), (166, 122, 84), (124, 100, 80), (112, 100, 96), (150, 96, 64), (196, 120, 60)
# (type, where, x, y, gap or angle, zone, number, name): where is a road's first word (set along it, the door side
# facing it, gap metres back from its edge, at the point nearest (x, y)), 'plaza' (on its rim at bearing x degrees,
# facing its centre, gap y), or None (placed by hand at x, y, angle)
B = [('warehouse', 'quay', 52, 125, 0, TRADE, 1, 'Warehouse'),
     ('store', 'quay', 66, 125, 0, TRADE, 2, 'Rope and sail store'),
     ('harbour_office', 'quay', 77, 125, 0, PUB, 3, "Harbourmaster's office (Ines)"),
     ('street_house', 'quay', 108, 125, 0, MID, 4, "Chandler's (lamp oil, lanterns: the merchant)"),
     ('street_house', 'quay', 117, 125, 0, MID, 5, "Fishmonger's"),
     ('warehouse', 'quay', 132, 125, 0, TRADE, 6, 'Warehouse'),
     ('inn', 'plaza', 243, 2.0, 0, PUB, 7, 'The Wayhouse, inn on the plaza (food: the cook)'),
     ('waylodge', 'plaza', 315, 2.0, 0, PUB, 8, "Hollin's waylodge (Sister Wenna)"),
     ('market_hall', 'plaza', 50, 2.0, 0, PUB, 9, 'Market hall (the market clerk)'),
     ('street_house', 'lantern', 114, 62, 1.5, MID, 10, 'Street houses'), ('street_house', 'lantern', 117, 50, 1.5, MID, 10, ''),
     ('street_house', 'lantern', 96, 62, 1.5, MID, 11, 'Street house'),
     ('merchant_house_small', 'lantern', 98, 46, 2.5, RICH, 12, 'Well-off house'),
     ('merchant_house', 'coast', 54, 95, 2.0, RICH, 13, 'Merchant house (ship owners)'),
     ('merchant_house_small', 'coast', 34, 102, 2.0, RICH, 14, 'Well-off house'),
     ('crafters_yard', 'bridge', 181, 88, 2.0, CRAFT, 15, "Hollin's Crafters' Yard: every craft's first station"),
     ('tannery', 'bridge', 170, 108, 2.0, CRAFT, 16, 'Tannery and loom shed'),
     ('slipway', None, 172, 141, Sd, CRAFT, 17, "Shipwright's slipway"),
     ('cottage', 'bridge', 222, 114, 1.5, POOR, 18, "Fishers' cottages"), ('cottage', 'bridge', 232, 116, 1.5, POOR, 18, ''),
     ('cottage', 'bridge', 216, 98, 1.5, POOR, 18, ''), ('cottage', 'bridge', 226, 100, 1.5, POOR, 18, ''),
     ('smokehouse', 'east', 214, 122, 1.5, TRADE, 19, 'Smokehouse'),
     ('cottage', 'coast', 40, 120, 1.5, MID, 20, 'Cottages on the coast road'), ('cottage', 'coast', 28, 122, 1.5, MID, 20, ''), ('cottage', 'coast', 16, 123, 1.5, MID, 20, ''),
     ]
WAYSTONE = (96, 100, 5, 5, 0.0)   # Hollin's great waystone, in the plaza's centre

# ------------------------------------------------------------------ geometry and checks
def corners(x, y, w, h, a):
    ca, sa = math.cos(a), math.sin(a); return [(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]]
def overlap(A, Bq, pad):
    for poly in (A, Bq):
        for i in range(4):
            x0, y0 = poly[i]; x1, y1 = poly[(i + 1) % 4]; nx, ny = y0 - y1, x1 - x0; L = math.hypot(nx, ny); nx /= L; ny /= L
            pa = [px * nx + py * ny for px, py in A]; pb = [px * nx + py * ny for px, py in Bq]
            if max(pa) + pad <= min(pb) or max(pb) + pad <= min(pa): return False
    return True
def outline(x, y, w, h, a, step=0.5):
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
    tt = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return math.hypot(px - ax - tt * dx, py - ay - tt * dy)
def in_rect(p, r, pad=0.0): return r[0] - pad <= p[0] <= r[2] + pad and r[1] - pad <= p[1] <= r[3] + pad

def front(road, x, y, w, h, gap):
    pts, rw = next((p, r) for p, r, nm in ROADS if nm.startswith(road)); best = None
    for a_, b_ in zip(pts, pts[1:]):
        dx, dy = b_[0] - a_[0], b_[1] - a_[1]; L2 = dx * dx + dy * dy; tt = max(0, min(1, ((x - a_[0]) * dx + (y - a_[1]) * dy) / L2))
        q = (a_[0] + tt * dx, a_[1] + tt * dy); dd = math.hypot(x - q[0], y - q[1])
        if best is None or dd < best[0]: best = (dd, q, (dx, dy))
    _, q, (dx, dy) = best; L = math.hypot(dx, dy); tx, ty_ = dx / L, dy / L; nx, ny = -ty_, tx
    if (x - q[0]) * nx + (y - q[1]) * ny < 0: nx, ny = -nx, -ny
    off = rw / 2 + gap + h / 2; return q[0] + nx * off, q[1] + ny * off, math.atan2(-nx, ny)
placed = []
for ty, where, x, y, g, c, n, name in B:
    w, h = footprint(ty)
    if where == 'quay': x, y, a = x, QUAYS[0][0][1] - 1.0 - h / 2, Sd
    elif where == 'plaza':
        b = math.radians(x); r_ = PLAZA[2] + y + h / 2; x, y = PLAZA[0] + math.sin(b) * r_, PLAZA[1] - math.cos(b) * r_; a = b + math.pi
    elif where: x, y, a = front(where, x, y, w, h, g)
    else: a = g
    placed.append((x, y, w, h, a, c, n, name, ty))
def local(k, u, v):
    x, y, w, h, a = placed[k][:5]; uu, vv = u - w / 2, v - h / 2; ca, sa = math.cos(a), math.sin(a); return (x + uu * ca - vv * sa, y + uu * sa + vv * ca)
def front_mid(k):
    x, y, w, h, a = placed[k][:5]; return local(k, w / 2, -1.2)

problems = []
for i in range(len(placed)):
    gi = placed[i][:5]; ci = corners(*gi); nm = '%d %s' % (placed[i][6], placed[i][8])
    for j in range(i + 1, len(placed)):
        if overlap(ci, corners(*placed[j][:5]), GAP): problems.append('BUILDING %s overlaps %d %s' % (nm, placed[j][6], placed[j][8]))
    if overlap(ci, corners(*WAYSTONE), GAP): problems.append('BUILDING %s on the waystone' % nm)
    hits = set()
    for p in outline(*gi):
        for pts, rw, rn in ROADS:
            if any(segd(p, a_, b_) < rw / 2 + 0.5 for a_, b_ in zip(pts, pts[1:])): hits.add('road "%s"' % rn.split(',')[0])
        if math.hypot(p[0] - PLAZA[0], p[1] - PLAZA[1]) < PLAZA[2] + 1.0: hits.add('the plaza')
        if inside(p, SEA): hits.add('the sea')
        if inside(p, RIVER) or in_rect(p, (140, 0, 160, 151)): hits.add('the river')
        for r, qn in QUAYS:
            if in_rect(p, r) and placed[i][8] != 'slipway': hits.add(qn)
        for r, rn in [WOODS, MEADOW, QUARRY, FIELDS]:
            if in_rect(p, r): hits.add(rn.split(':')[0])
        if not (0 <= p[0] <= PW and 0 <= p[1] <= PH): hits.add('the plan edge')
    for hname in sorted(hits): problems.append('BUILDING %s on %s' % (nm, hname))
    # its front door must open onto a road, the plaza or a quay within 4 m
    fx, fy = front_mid(i)
    near = any(segd((fx, fy), a_, b_) < rw / 2 + 4.0 for pts, rw, _ in ROADS for a_, b_ in zip(pts, pts[1:])) or \
        math.hypot(fx - PLAZA[0], fy - PLAZA[1]) < PLAZA[2] + 4.0 or any(in_rect((fx, fy), r, 4.0) for r, _ in QUAYS) or inside((fx, fy), SEA)
    if not near: problems.append('DOOR %s faces nothing (front at %.0f, %.0f)' % (nm, fx, fy))

# ------------------------------------------------------------------ draw
MW, MH = int(PW * S), int(PH * S); W = MW + 520
img = Image.new('RGB', (W, MH), (112, 146, 82)); d = ImageDraw.Draw(img)
F = lambda s, b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if b else ''), s)
P = lambda x, y: (x * S, y * S)
for k in range(1, 6):   # the Downs rise to the north: a contour every 2 m (the quay at 1 m)
    yk = 128 - k * 24
    d.line([P(x, yk + 6 * math.sin(x / 30.0) + (8 if 140 < x < 160 else 0)) for x in range(0, PW + 1, 4)], fill=(96, 130, 68), width=2)
    d.text(P(4, yk - 5), '%d m' % (1 + 2 * k), fill=(70, 100, 50), font=F(11))
def rect(r, fill, outline=None, w=2): d.rectangle([P(r[0], r[1]), P(r[2], r[3])], fill=fill, outline=outline, width=w)
rect(WOODS[0], (70, 112, 60)); rect(MEADOW[0], (138, 168, 92)); rect(QUARRY[0], (150, 142, 128), (110, 104, 96), 3); rect(FIELDS[0], (124, 104, 66), (100, 76, 50), 2)
for k in range(10, 60, 5):
    for kk in range(12, 62, 5): d.ellipse([P(k + (kk % 3), kk - 1.6), P(k + 3 + (kk % 3), kk + 1.6)], fill=(56, 96, 50))
for k in range(166, 204, 6):
    for kk in range(16, 60, 6): d.ellipse([P(k, kk), P(k + 1.2, kk + 1.2)], fill=(200, 120, 160) if (k + kk) % 4 else (230, 210, 90))
d.polygon([P(x, y) for x, y in [(0, 178), (38, 147), (40, 151), (0, 186)]], fill=(214, 196, 150))       # west beach
d.polygon([P(x, y) for x, y in [(215, 147), (260, 186), (260, 194), (217, 151)]], fill=(214, 196, 150))  # east beach
d.polygon([P(x, y) for x, y in SEA], fill=(64, 118, 146)); d.polygon([P(x, y) for x, y in RIVER], fill=(74, 132, 158))
for r, qn in QUAYS: rect(r, (158, 152, 140), (110, 104, 96), 3)
for pts, rw, rn in ROADS:
    d.line([P(x, y) for x, y in pts], fill=(176, 150, 112), width=int(rw * S), joint='curve')
    for x, y in pts: d.ellipse([P(x - rw / 2, y - rw / 2), P(x + rw / 2, y + rw / 2)], fill=(176, 150, 112))
cx, cy, r = PLAZA; d.ellipse([P(cx - r, cy - r), P(cx + r, cy + r)], fill=(168, 160, 146), outline=(120, 114, 104), width=3)
rect(BRIDGE, (150, 144, 132), (90, 86, 80), 3)
d.polygon([P(*q) for q in corners(*WAYSTONE)], fill=(214, 206, 186), outline=(90, 84, 70), width=3)
d.ellipse([P(cx - 1, cy - 1), P(cx + 1, cy + 1)], fill=(255, 210, 110))
d.text(P(WRECK[0] - 4, WRECK[1] - 2), 'x', fill=(80, 60, 40), font=F(30, True))
def kind_fill(kind, c):
    return {'yard': (186, 170, 136), 'out': tuple(int(v * 0.8) for v in c), 'shop': tuple(min(255, int(v * 1.12)) for v in c)}.get(kind, c)
for k, (x, y, w, h, a, c, n, name, ty) in enumerate(placed):
    for rr in TYPES[ty]['rooms']:
        cxr, cyr = local(k, rr[0] + rr[2] / 2, rr[1] + rr[3] / 2)
        d.polygon([P(*q) for q in corners(cxr, cyr, rr[2], rr[3], a)], fill=kind_fill(rr[5], c), outline=(50, 40, 30), width=2)
    for dx_, dy_, o, dw, dk in TYPES[ty]['doors']:
        if o == 'h': p0, p1 = local(k, dx_ - dw / 2, dy_), local(k, dx_ + dw / 2, dy_)
        else: p0, p1 = local(k, dx_, dy_ - dw / 2), local(k, dx_, dy_ + dw / 2)
        d.line([P(*p0), P(*p1)], fill=(250, 240, 200) if dk in 'sog' else (230, 60, 40), width=5)
    lx, ly = local(k, w / 2, h / 2); d.text(P(lx, ly), str(n), fill=(255, 255, 255), font=F(16, True), anchor='mm', stroke_width=2, stroke_fill=(30, 20, 10))
# the ship at the berth, the labels
def ship(x, y, l, wd):
    pts = [(-l / 2, 0), (-l / 2 + 2, -wd / 2), (l / 2 - 5, -wd / 2), (l / 2, 0), (l / 2 - 5, wd / 2), (-l / 2 + 2, wd / 2)]
    d.polygon([P(x + u, y + v) for u, v in pts], fill=(120, 84, 56), outline=(50, 34, 22), width=2)
ship(95, 155.5, 26, 7)
lab = [(95, 163, 'the last ship of Farhallow, berthed'), (150, 30, 'the Aldwater'), (96, 200, 'the bay of the south sea'),
       (118, 12, 'to Aldrath'), (14, 113, 'to Hearthstead'), (248, 106, 'to Brinewick'), (96, 104.5, "Hollin's stone"),
       (34, 36, 'woodlot'), (183, 36, 'herb meadow'), (233, 34, 'quarry'), (21, 136, 'gardens'), (150, 92, 'bridge'), (22, 176, 'wreck')]
for x, y, tx in lab: d.text(P(x, y), tx, fill=(250, 250, 240), font=F(15, True), anchor='mm', stroke_width=2, stroke_fill=(30, 40, 50))
d.text((10, 8), "HOLLIN'S CROSS  plan v1  (north up, grid 20 m)", fill=(255, 255, 255), font=F(20, True), stroke_width=2, stroke_fill=(0, 0, 0))
for k in range(0, PW + 1, 20): d.line([P(k, 0), P(k, 3)], fill=(255, 255, 255), width=2)
d.text((10, MH - 26), 'wind from the south-west, off the sea: smoke and smells drift north-east, over the crafters\' bank', fill=(255, 255, 240), font=F(14), stroke_width=2, stroke_fill=(0, 0, 0))
# the legend: every building
x0 = MW + 14; yy = 14; d.rectangle([MW, 0, W, MH], fill=(236, 230, 214))
d.text((x0, yy), 'Buildings', fill=(30, 30, 30), font=F(18, True)); yy += 28
seen = set()
for x, y, w, h, a, c, n, name, ty in placed:
    if n in seen: continue
    seen.add(n); d.rectangle([x0, yy + 2, x0 + 14, yy + 16], fill=c, outline=(40, 40, 40))
    for ln in [('%d  %s' % (n, name))[i:i + 52] for i in range(0, len('%d  %s' % (n, name)), 52)]:
        d.text((x0 + 22, yy), ln, fill=(30, 30, 30), font=F(13)); yy += 18
    yy += 2
yy += 10; d.text((x0, yy), 'Gathering', fill=(30, 30, 30), font=F(18, True)); yy += 26
for _, t_ in [WOODS, MEADOW, QUARRY] + [(None, WRECK[2]), (None, 'the quay: fishing')]:
    d.text((x0 + 4, yy), '- ' + t_, fill=(30, 30, 30), font=F(13)); yy += 18
yy += 10; d.text((x0, yy), 'Problems: %d' % len(problems), fill=(160, 30, 30) if problems else (30, 110, 40), font=F(16, True))
img.save(sys.argv[1] if len(sys.argv) > 1 else '/tmp/hollins_plan.png')
for p_ in problems: print(p_)
print('%d problems' % len(problems))
