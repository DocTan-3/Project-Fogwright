# Fogwright's voxel equipment: items are recipes, not models (docs/design.md, Equipment). Each item is a function that
# reads a body's measurements (make_character.py's build.frame) and builds itself to fit that body, so one item fits
# every people and both sexes. Written per body as a layer file the importer stacks on the character
# (godot/scripts/voxel/vox.gd, Vox.character(..., layers); godot/scripts/voxel/equipment.gd dresses a character):
#   - parts named "<piece>@<part>" ride on that body part (pauldrons on the upper arms, a helm on the head, a boiler on
#     the torso);
#   - parts that take a body part's own name replace it, as WoW's geosets swap body sections for armour-shaped ones:
#     nothing is left underneath to poke through (a breastplate replaces the torso, boots the feet and shins);
#   - an item lists what it hides (a helm hides the hair and hanging beard, a hood tucks the hair in).
# The five armour tiers of the design doc, each a set: light (Warden's leathers), medium (the Tinkerer's brigandine,
# asymmetric), heavy (the Steamwright's brass and boiler), plate (Ironclad, exposed mechanical joints) and the rig (an
# arcane-engine exosuit you climb into, which replaces the body).
#   python3 tools/voxel/make_equipment.py   -> godot/assets/voxel/gear/<item>/<people>_<sex>.vox, godot/data/equipment.json
# Base parts are in 2.5 cm voxels, head pieces ("@head#2") in the head's 1.25 cm voxels. MagicaVoxel axes: x across
# (0 = the character's right as you face it), y front (small) to back, z up.
import json, math, os, importlib.util
HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('mc', os.path.join(HERE, 'make_character.py')); mc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mc)
mb = mc.mb
ROOT = os.path.join(HERE, '..', '..', 'godot')

MAT = {   # kept within real reflectance, like the skins: metals read by their tones, not by brightness
    'iron': (112, 116, 122), 'iron_d': (72, 76, 82), 'iron_l': (150, 154, 160), 'brass': (176, 134, 60), 'brass_d': (128, 94, 40),
    'brass_l': (208, 170, 96), 'copper': (160, 90, 56), 'copper_d': (112, 60, 38), 'rubber': (40, 36, 34), 'glass': (96, 160, 168),
    'glass_l': (176, 214, 216), 'glow': (255, 168, 64), 'arc': (110, 200, 255), 'arc_d': (50, 110, 170), 'leather': (96, 60, 38),
    'leather_d': (66, 42, 26), 'leather_l': (128, 86, 56), 'wool': (78, 86, 60), 'wool_d': (58, 64, 44), 'fur': (150, 132, 108),
    'fur_d': (112, 96, 76), 'canvas': (120, 100, 72), 'red': (120, 42, 36), 'red_d': (86, 30, 26), 'cord': (170, 150, 110), 'bronze': (138, 88, 54), 'bronze_d': (90, 56, 34), 'bronze_l': (182, 128, 82), 'hose': (150, 44, 40), 'potion': (80, 168, 96), 'blued': (50, 62, 100), 'quilt': (150, 134, 104), 'quilt_d': (116, 100, 74), 'cloth_b': (66, 76, 92), 'cloth_b_d': (46, 54, 66), 'wood': (132, 96, 62), 'wood_d': (100, 70, 44), 'blued_d': (34, 42, 70), 'blued_l': (76, 92, 136), 'hose_d': (104, 30, 28),
    'ash': (164, 128, 86), 'ash_d': (128, 96, 62),
    # the higher tiers' steels: bright steel (uncommon, rare), blackened (epic), blued with arcane light (legendary)
    'steel': (138, 146, 156), 'steel_l': (184, 192, 200), 'steel_d': (92, 100, 110), 'black': (52, 52, 58), 'black_d': (34, 34, 40),
    'scar': (176, 112, 96), 'scar_d': (140, 84, 72),
    # Adam's ages: old iron gone dark, rust, verdigris on the bronze, a lantern lens burnt low
    'oldiron': (78, 76, 74), 'oldiron_l': (104, 100, 96), 'rust': (122, 66, 40), 'rust_d': (86, 46, 30), 'rust_l': (150, 92, 58),
    'verd': (80, 124, 106), 'verd_d': (56, 90, 76), 'lens_dim': (178, 112, 48),
    'oldbrass': (120, 98, 62), 'oldbrass_d': (84, 70, 46), 'oldbrass_l': (150, 126, 82),
    'gilt': (214, 176, 84), 'ivory': (206, 200, 184), 'ivory_d': (170, 160, 138), 'teal': (64, 150, 138),
}
SIDES = ('l', 'r')
def out_side(F, s): return 1 if s == 'l' else -1      # the left arm is at large x: its outer side faces +x

# ---------------------------------------------------------------- helpers
def grow(vox, n=1, zs=None):
    """the part thickened outward by n voxels across (x and y), as armour over it; zs limits which rows grow"""
    out = dict(vox)
    for _ in range(n):
        add = {}
        for (x, y, z), c in out.items():
            if zs is not None and z not in zs: continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy, z)
                if q not in out: add[q] = c
        out.update(add)
    return out
def paint(vox, f):
    """recolour every voxel by f(x, y, z, front, back, xmin, xmax) - the part's extent in that row, so patterns follow it"""
    rows = {}
    for (x, y, z) in vox:
        r = rows.setdefault(z, [99, -99, 99, -99]); r[0] = min(r[0], y); r[1] = max(r[1], y); r[2] = min(r[2], x); r[3] = max(r[3], x)
    return {(x, y, z): f(x, y, z, *rows[z]) for (x, y, z) in vox}
def box(P, part, x0, x1, y0, y1, z0, z1, c, bev=0):
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            for z in range(z0, z1 + 1):
                if bev and ((x - x0 < bev) + (x1 - x < bev)) and ((y - y0 < bev) + (y1 - y < bev)): continue
                P.setdefault(part, {})[(x, y, z)] = c(x, y, z) if callable(c) else c
class Head:
    """the head's frame in its own 1.25 cm voxels: c column as you face it, d depth from the face, v row from the top"""
    def __init__(self, F):
        self.X0, self.Y0, self.Z0, self.W, self.D, self.H = F['head']; self.mid = F['mid']
        gap = 2 * (self.W // 8) + 2; self.eyes = (self.mid - gap // 2 - 6, self.mid + gap // 2)
    def xyz(self, c, d, v): return (self.X0 + self.W - 1 - c, self.Y0 + d, self.Z0 + self.H - 1 - v)
    def put(self, P, part, c, d, v, col): P.setdefault(part, {})[self.xyz(c, d, v)] = col

# ---------------------------------------------------------------- shared pieces
def pauldron(F, P, s, mat, lames=3, cog=False):
    """a shoulder piece riding on the upper arm: a domed cap and stepped lames down the outer side"""
    x0, x1, ay0, au0, al0, h0 = F['arms'][s]; AW = F['AW']; top = F['top']; o = out_side(F, s)
    part = 'pauldron_%s@arm_upper_%s' % (s, s)
    m, md, ml = mat, mat + '_d', mat + '_l'
    box(P, part, x0 - 1, x1 + 1, ay0 - 1, ay0 + AW, top + 1, top + 2, lambda x, y, z: ml if z == top + 2 else m, bev=1)
    for k in range(lames):         # each lame a little lower and further out
        zt = top - k * 2; xo = (x1 + 1 + k // 2) if o > 0 else (x0 - 1 - k // 2)
        for x in ((xo, xo + 1) if o > 0 else (xo - 1, xo)):
            for y in range(ay0 - 1, ay0 + AW + 1):
                for z in (zt, zt - 1): P.setdefault(part, {})[(x, y, z)] = md if z == zt - 1 else m
    for y in (ay0, ay0 + AW - 1): P[part][((x1 + 2) if o > 0 else (x0 - 2), y, top)] = 'brass_l'      # rivets
    if cog:                        # a cog turning on the outer plate
        cx = (x1 + 3) if o > 0 else (x0 - 3); cy = ay0 + AW // 2; cz = top - 2
        for dy in range(-2, 3):
            for dz in range(-2, 3):
                r = abs(dy) + abs(dz)
                if r <= 2 or (abs(dy) == 2 and abs(dz) == 2 and False): P[part][(cx, cy + dy, cz + dz)] = 'brass_l' if r == 0 else ('iron_d' if r == 2 else 'iron')
        for dy, dz in ((-3, 0), (3, 0), (0, -3), (0, 3)): P[part][(cx, cy + dy, cz + dz)] = 'iron'
def belt(F, P, Pc, mat='leather_d', buckle='brass'):
    """a belt over the hips: a band one voxel out from the torso's lowest rows, a buckle at the front"""
    hip = F['hip']; cx = F['cx']
    rows = {z for (_, _, z) in Pc['torso'] if z in (hip + 1, hip + 2)}
    band = {k: c for k, c in grow({k: c for k, c in Pc['torso'].items() if k[2] in rows}).items() if k not in Pc['torso']}
    P['belt@torso'] = {k: mat for k in band}
    fy = min(y for (x, y, z) in band if z == hip + 1)
    for x in range(cx - 1, cx + 1):
        for z in (hip + 1, hip + 2): P['belt@torso'][(x, fy - 1, z)] = buckle
    return fy
def pouch(P, part, x0, y0, z0, w=3, d=2, h=4, mat='leather'):
    box(P, part, x0, x0 + w - 1, y0, y0 + d - 1, z0, z0 + h - 1, lambda x, y, z: mat + '_d' if z == z0 + h - 1 else mat)
    P[part][(x0 + w // 2, y0 - 1, z0 + h - 2)] = 'brass'

# ---------------------------------------------------------------- light: Warden's leathers (rope and timber)
def hood(F, Pb, Pc):
    """a deep hood: a shell round the head two voxels thick, the face framed by its rim; hair tucked inside"""
    h = Head(F); P = {}; X0, Y0, Z0, W, D, H = h.X0, h.Y0, h.Z0, h.W, h.D, h.H
    for x in range(X0 - 2, X0 + W + 2):
        for y in range(Y0 - 1, Y0 + D + 2):
            for z in range(Z0 + 3, Z0 + H + 2):
                inside = X0 <= x < X0 + W and y < Y0 + D and z < Z0 + H
                rim = y < Y0 + 1 and (x < X0 + 2 or x >= X0 + W - 2 or z >= Z0 + H - 4)
                if inside and not rim: continue
                if y < Y0 and not (x < X0 or x >= X0 + W or z >= Z0 + H or rim): continue
                edge = (x in (X0 - 2, X0 + W + 1)) + (y == Y0 + D + 1) + (z == Z0 + H + 1)
                if edge >= 2: continue             # rounded
                P.setdefault('hood@head#2', {})[(x, y, z)] = 'wool_d' if (y == Y0 - 1 or y == Y0) and rim else 'wool'
    for x in range(X0, X0 + W):              # the hood falls down the back of the neck
        for y in (Y0 + D, Y0 + D + 1):
            for z in range(Z0 - 4, Z0 + 3): P['hood@head#2'][(x, y, z)] = 'wool'
    # a short capelet round the shoulders
    top = F['top']
    sh = {k: c for k, c in grow({k: c for k, c in Pc['torso'].items() if k[2] >= top - 2}, 2).items() if k not in Pc['torso']}
    P['capelet@torso'] = {k: ('wool_d' if k[2] == top - 2 else 'wool') for k in sh}
    for (x, y, z) in list(P['capelet@torso']):
        if z == top: P['capelet@torso'][(x, y, z + 1)] = 'wool'
    return P
def jerkin(F, Pb, Pc):
    """a leather jerkin: replaces the torso, laced up the front, a fur collar"""
    top, cx = F['top'], F['cx']
    def col(x, y, z, front, back, xmin, xmax):
        if z >= top - 1: return 'fur_d' if (x + y) % 3 == 0 else 'fur'
        if y == front and cx - 1 <= x <= cx: return 'cord' if z % 2 else 'leather_d'
        if x in (xmin, xmax) and z % 2 == 0: return 'leather_d'
        return 'leather'
    t = paint(grow(Pc['torso']), col)
    for (x, y, z) in [k for k in t if k[2] == top]:                    # the collar stands out
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy, z) not in t: t[(x + dx, y + dy, z)] = 'fur'
    return {'torso': t}
def bracers(F, Pb, Pc):
    """leather bracers: replace the forearms (the bare forearm inside, with its marks), a buckle on each"""
    P = {}; AW = F['AW']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        P['arm_lower_' + s] = dict(Pb['arm_lower_' + s])
        box(P, 'arm_lower_' + s, x0 - 1, x1 + 1, ay0 - 1, ay0 + AW, al0, al0 + 6, lambda x, y, z: 'leather_d' if z in (al0, al0 + 6) else 'leather', bev=1)
        P['arm_lower_' + s][((x0 + x1) // 2, ay0 - 2, al0 + 3)] = 'brass'
    return P
def tall_boots(F, Pb, Pc):
    """tall boots to the knee: replace the feet and shins, a turned-down top and a strap"""
    P = {}; LL = F['LL']
    for s in SIDES:
        x0, x1, yc = F['legs'][s]
        P['foot_' + s] = {k: {'boots': 'leather', 'boots_d': 'leather_d'}.get(c, c) for k, c in Pc['foot_' + s].items()}
        box(P, 'leg_lower_' + s, x0 - 1, x1 + 1, yc - 1, yc + 8, 7, 8 + LL,
            lambda x, y, z: 'leather_l' if z >= 7 + LL else ('leather_d' if z == 10 else 'leather'), bev=1)
        P['leg_lower_' + s][((x0 + x1) // 2, yc - 2, 10)] = 'brass'
    return P
def warden_belt(F, Pb, Pc):
    """a belt with a pouch on the right hip and the Warden's lantern on the left"""
    P = {}; hip, TW = F['hip'], F['TW']
    fy = belt(F, P, Pc)
    pouch(P, 'belt@torso', 1, fy - 1, hip - 2, w=4, d=2, h=4)
    lx = TW - 6; ly = fy - 4                     # the lantern hangs from a hook at the front of the left hip
    box(P, 'lantern@torso', lx, lx + 3, ly, ly + 3, hip - 6, hip - 1, lambda x, y, z: 'brass_d' if z in (hip - 6, hip - 1) or (x in (lx, lx + 3) and y in (ly, ly + 3)) else 'glow')
    P['lantern@torso'][(lx + 1, ly + 1, hip)] = 'brass'; P['lantern@torso'][(lx + 2, ly + 2, hip)] = 'brass'
    return P

# ---------------------------------------------------------------- medium: the Tinkerer's brigandine (gear and water)
def goggles(F, Pb, Pc):
    """goggles pushed up on the brow: brass rims, glass with a highlight, a leather strap round the head"""
    h = Head(F); P = {}; part = 'goggles@head#2'
    for c0 in h.eyes:
        for c in range(c0, c0 + 6):
            for v in range(3, 9):
                rim = c in (c0, c0 + 5) or v in (3, 8)
                h.put(P, part, c, -3, v, 'brass' if rim else ('glass_l' if (c - c0, v) == (1, 4) else 'glass'))
                h.put(P, part, c, -2, v, 'brass_d'); h.put(P, part, c, -1, v, 'brass_d')
    for c in range(h.eyes[0] + 6, h.eyes[1]): h.put(P, part, c, -2, 5, 'brass'); h.put(P, part, c, -2, 6, 'brass')
    for v in (5, 6):                       # the strap
        for d in range(-1, h.D + 1):
            h.put(P, part, -1, d, v, 'leather_d'); h.put(P, part, h.W, d, v, 'leather_d')
        for c in range(-1, h.W + 1): h.put(P, part, c, h.D, v, 'leather_d')
    return P
def brigandine(F, Pb, Pc):
    """a brigandine: replaces the torso; canvas over small brass plates, their rivets in rows"""
    hip = F['hip']
    def col(x, y, z, front, back, xmin, xmax):
        if z <= hip + 2: return 'leather_d'
        if (z - hip) % 3 == 0: return 'red_d'
        if (y == front or y == back or x in (xmin, xmax)) and (x + y) % 3 == 1 and (z - hip) % 3 == 1: return 'brass_l'
        return 'red'
    return {'torso': paint(grow(Pc['torso']), col)}
def mech_pauldron(F, Pb, Pc):
    """one mechanical pauldron on the left shoulder, with a cog and a pipe: medium armour's asymmetry"""
    P = {}; pauldron(F, P, 'l', 'brass', lames=3, cog=True)
    x0, x1, ay0, au0, al0, h0 = F['arms']['l']; AW = F['AW']; top = F['top']
    for z in range(top - 4, top + 2): P['pauldron_l@arm_upper_l'][(x0, ay0 + AW + 1, z)] = 'copper'
    return P
def canister_gauntlet(F, Pb, Pc):
    """the canister gauntlet on the right arm: replaces forearm and hand; a glowing glass canister on the outer side"""
    P = {}; s = 'r'; x0, x1, ay0, au0, al0, h0 = F['arms'][s]; AW = F['AW']
    P['arm_lower_r'] = {}
    box(P, 'arm_lower_r', x0 - 1, x1 + 1, ay0 - 1, ay0 + AW, al0, au0 - 2, lambda x, y, z: 'brass_d' if z in (al0, au0 - 2) else ('leather' if z > al0 + 6 else 'brass'), bev=1)
    box(P, 'arm_lower_r', x0, x1, ay0, ay0 + AW - 1, au0 - 1, au0 - 1, 'tunic')
    cy = ay0 + AW // 2 - 1
    box(P, 'arm_lower_r', x0 - 3, x0 - 2, cy, cy + 2, al0 + 1, al0 + 7, lambda x, y, z: 'brass' if z in (al0 + 1, al0 + 7) else ('glow' if x == x0 - 3 and y == cy + 1 else 'glass'))
    P['hand_r'] = paint(grow(Pb['hand_r']), lambda x, y, z, f, b, a, m: 'brass_l' if y == f and z % 2 else 'leather_d')
    return P
def tool_belt(F, Pb, Pc):
    """the Tinkerer's tool belt: pouches on both hips, a wrench, an oil can at the back"""
    P = {}; hip, TW, TD = F['hip'], F['TW'], F['TD']
    fy = belt(F, P, Pc, mat='leather', buckle='brass_l')
    pouch(P, 'belt@torso', 0, fy - 1, hip - 2, w=3, d=2, h=4)
    pouch(P, 'belt@torso', TW - 3, fy - 1, hip - 2, w=3, d=2, h=4, mat='leather')
    for z in range(hip - 6, hip + 1): P['belt@torso'][(4, fy - 1, z)] = 'iron'            # the wrench
    for x in (3, 5): P['belt@torso'][(x, fy - 1, hip - 6)] = 'iron'
    box(P, 'belt@torso', F['cx'] - 1, F['cx'] + 1, TD + 1, TD + 2, hip - 3, hip, lambda x, y, z: 'copper_d' if z == hip else 'copper')   # oil can
    return P

# ---------------------------------------------------------------- heavy: the Steamwright's brass and boiler (steam)
def respirator(F, Pb, Pc):
    """a respirator over nose and mouth: a rubber plate with a brass rim, a filter canister either side, a strap"""
    h = Head(F); P = {}; part = 'mask@head#2'; m = h.mid
    for c in range(m - 6, m + 6):
        for v in range(18, 29):
            rim = c in (m - 6, m + 5) or v in (18, 28)
            h.put(P, part, c, -4, v, 'brass' if rim else ('iron_d' if (v % 2 == 0 and m - 2 <= c <= m + 1) else 'rubber'))
            h.put(P, part, c, -3, v, 'rubber')
            if rim: h.put(P, part, c, -2, v, 'rubber'); h.put(P, part, c, -1, v, 'rubber')
    for c0 in (m - 10, m + 6):
        for c in range(c0, c0 + 4):
            for v in range(22, 29):
                for d in (-5, -4, -3, -2): h.put(P, part, c, d, v, 'brass' if v in (22, 28) else ('iron_d' if d == -5 and v % 2 else 'iron'))
    for d in range(-1, h.D):
        h.put(P, part, -1, d, 21, 'leather_d'); h.put(P, part, h.W, d, 21, 'leather_d')
    for c in range(-1, h.W + 1): h.put(P, part, c, h.D, 21, 'leather_d')
    return P
def cuirass(F, Pb, Pc):
    """a brass cuirass: replaces the torso; breast and back plates over leather, lames over the belly, a pressure gauge"""
    hip, top, cx = F['hip'], F['top'], F['cx']
    def col(x, y, z, front, back, xmin, xmax):
        if z <= hip + 2: return 'leather_d'
        if z <= hip + 7: return 'brass_d' if (z - hip) % 2 == 0 else 'brass'
        if y == front or y == back: return 'brass_l' if x in (cx - 1, cx) else 'brass'
        return 'leather'
    t = paint(grow(Pc['torso']), col)
    fy = min(y for (x, y, z) in t if z == top - 4)
    for x in range(cx + 2, cx + 6):
        for z in range(top - 6, top - 2):
            ring = x in (cx + 2, cx + 5) or z in (top - 6, top - 3)
            t[(x, fy - 1, z)] = 'brass_d' if ring else ('rubber' if (x, z) == (cx + 3, top - 4) else 'glass_l')
    return {'torso': t}
def brass_pauldrons(F, Pb, Pc):
    """brass pauldrons on fur, a pressure gauge on the left one and a pipe rising from it (the brawler reference)"""
    P = {}; AW = F['AW']; top = F['top']
    for s in SIDES:
        pauldron(F, P, s, 'brass', lames=3)
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        for x in range(x0 - 1, x1 + 2):          # a ring of fur where the pauldron meets the arm
            for y in range(ay0 - 1, ay0 + AW + 1):
                if x in (x0 - 1, x1 + 1) or y in (ay0 - 1, ay0 + AW): P['pauldron_%s@arm_upper_%s' % (s, s)][(x, y, top - 6)] = 'fur' if (x + y) % 2 else 'fur_d'
    x0, x1, ay0, au0, al0, h0 = F['arms']['l']; gy = ay0 - 2; gx = (x0 + x1) // 2
    for dx in range(-2, 3):                      # the gauge, facing forward on the left pauldron's cap
        for dz in range(-2, 3):
            if abs(dx) + abs(dz) <= 3: P['pauldron_l@arm_upper_l'][(gx + dx, gy, top + dz)] = 'brass_d' if abs(dx) + abs(dz) == 3 or abs(dx) == 2 or abs(dz) == 2 else ('rubber' if (dx, dz) in ((0, 0), (1, 1)) else 'glass_l')
    for z in range(top + 2, top + 7): P['pauldron_l@arm_upper_l'][(x0 + 1, ay0 + AW - 1, z)] = 'copper'
    return P
def boiler(F, Pb, Pc):
    """a boiler on the back: a copper drum in iron bands, a firebox glowing below, a chimney, pipes over the shoulders"""
    P = {}; hip, top, TW, TD, cx = F['hip'], F['top'], F['TW'], F['TD'], F['cx']; part = 'boiler@torso'
    r = min(5, TW // 4 + 1); cy = TD + 1 + r
    for z in range(hip + 1, top + 4):
        for x in range(cx - r - 1, cx + r + 1):
            for y in range(cy - r - 1, cy + r + 1):
                dd = (x - cx + 0.5) ** 2 + (y - cy + 0.5) ** 2
                if dd <= r * r:
                    band = (z - hip) % 5 == 0
                    fire = z <= hip + 4 and y >= cy + r - 1 and abs(x - cx + 0.5) < r - 1
                    P.setdefault(part, {})[(x, y, z)] = 'glow' if fire and z > hip + 1 else ('iron_d' if band else ('copper_d' if dd > (r - 1) ** 2 and (x + z) % 4 == 0 else 'copper'))
    for z in range(top + 4, top + 12):          # the chimney, with a cap
        for x in (cx + 1, cx + 2):
            for y in (cy + 1, cy + 2): P[part][(x, y, z)] = 'iron_d' if z == top + 11 else 'iron'
    for x in (cx, cx + 3):
        for y in (cy, cy + 3): P[part][(x, y, top + 11)] = 'iron_d'
    for px in (2, TW - 3):                      # pipes from the drum over each shoulder
        for y in range(1, cy - r + 1): P[part][(px, y, top + 1)] = 'copper'
        P[part][(px, 0, top)] = 'brass'
    for px in (3, TW - 4):                      # straps down the front
        for z in range(hip + 3, top + 1): P[part][(px, -2, z)] = 'leather_d'
    return P
def greaves(F, Pb, Pc):
    """brass greaves over the boots: replace the shins, a knee cop with a rivet"""
    P = {}; LL = F['LL']
    for s in SIDES:
        x0, x1, yc = F['legs'][s]
        box(P, 'leg_lower_' + s, x0 - 1, x1 + 1, yc - 1, yc + 8, 7, 8 + LL, lambda x, y, z: 'brass_d' if z == 7 else ('brass' if y <= yc + 1 else 'leather'), bev=1)
        box(P, 'leg_lower_' + s, x0, x1, yc - 3, yc - 2, 6 + LL, 9 + LL, lambda x, y, z: 'glow' if (z in (7 + LL, 8 + LL) and x in ((x0 + x1) // 2, (x0 + x1) // 2 + 1) and y == yc - 3) else 'brass', bev=1)
    return P
def work_gloves(F, Pb, Pc):
    """heavy leather gloves with flared cuffs: replace the hands"""
    P = {}; AW = F['AW']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        P['hand_' + s] = paint(grow(Pb['hand_' + s]), lambda x, y, z, f, b, a, m: 'leather_d' if z == h0 else 'leather')
        box(P, 'hand_' + s, x0 - 1, x1 + 1, ay0 - 2, ay0 + AW + 1, al0 - 2, al0 - 1, 'leather_l', bev=1)
    return P

# ---------------------------------------------------------------- plate: Ironclad (steam), exposed mechanical joints
def full_helm(F, Pb, Pc):
    """a full helm: a shell round the whole head, an eye slit, breaths, a brass crest; it hides hair and beard"""
    h = Head(F); P = {}; X0, Y0, Z0, W, D, H = h.X0, h.Y0, h.Z0, h.W, h.D, h.H; part = 'helm@head#2'
    x0, x1, y0, y1, z0, z1 = X0 - 2, X0 + W + 1, Y0 - 4, Y0 + D + 1, Z0 - 1, Z0 + H + 2
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            for z in range(z0, z1 + 1):
                shell = x < x0 + 2 or x > x1 - 2 or y < y0 + 2 or y > y1 - 2 or z > z1 - 2
                if not shell: continue
                if ((x in (x0, x1)) + (y in (y0, y1)) + (z == z1)) >= 2: continue      # rounded edges
                c, d, v = X0 + W - 1 - x, y - Y0, Z0 + H - 1 - z
                col = 'iron'
                if y < y0 + 2:          # the face plate
                    if 12 <= v <= 14 and h.eyes[0] - 1 <= c <= h.eyes[1] + 6: col = 'rubber' if not (c == h.mid - 1 or c == h.mid) else 'iron_d'
                    elif 19 <= v <= 25 and abs(c - h.mid + 0.5) < 5 and (c + v) % 2 == 0: col = 'iron_d'
                    elif c in (h.mid - 1, h.mid): col = 'iron_l'
                if v == 4 and (x + y) % 3 == 0: col = 'brass_l'      # a band of rivets
                if z <= z0 + 1: col = 'iron_d'                      # the gorget rim
                P.setdefault(part, {})[(x, y, z)] = col
    for y in range(y0 + 1, y1):                                     # the crest
        for x in (X0 + W // 2 - 1, X0 + W // 2):
            for z in (z1 + 1, z1 + 2): P[part][(x, y, z)] = 'brass' if z == z1 + 1 else 'brass_l'
    return P
def breastplate(F, Pb, Pc):
    """a breastplate: replaces the torso; a ridged plastron, a fauld of lames at the hips, a gorget, rivets at the sides"""
    hip, top, cx = F['hip'], F['top'], F['cx']
    chest = set(range(hip + 8, top + 1))
    def col(x, y, z, front, back, xmin, xmax):
        if z >= top - 1: return 'iron_d'
        if z <= hip + 6: return 'iron_d' if (z - hip) % 2 == 1 else 'iron'
        if y == front and x in (cx - 1, cx): return 'iron_l'
        if x in (xmin, xmax) and z % 3 == 0: return 'brass_l'
        return 'iron'
    return {'torso': paint(grow(grow(Pc['torso']), 1, zs=chest), col)}
def plate_arms(F, Pb, Pc):
    """plate arms: replace the upper and lower arms; round pauldrons, elbow cops and exposed pistons at the joints"""
    P = {}; AW = F['AW']; top = F['top']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]; o = out_side(F, s)
        P['arm_upper_' + s] = paint(grow(Pb['arm_upper_' + s]), lambda x, y, z, f, b, a, m: 'iron_d' if z % 3 == 0 else 'iron')
        P['arm_lower_' + s] = paint(grow(Pb['arm_lower_' + s]), lambda x, y, z, f, b, a, m: 'iron_d' if z in (al0, al0 + 1) else 'iron')
        box(P, 'arm_lower_' + s, x0, x1, ay0 + AW + 1, ay0 + AW + 2, au0 - 3, au0 - 1, 'iron_l')         # elbow cop
        pauldron(F, P, s, 'iron', lames=4)
        px = (x1 + 2) if o > 0 else (x0 - 2); py = ay0 + AW // 2
        for z in range(au0 + 1, top - 3):        # the piston from shoulder to elbow, on the outer side
            P.setdefault('piston_%s@arm_upper_%s' % (s, s), {})[(px, py, z)] = 'iron_l' if z < (au0 + top) // 2 else 'copper'
            if z >= (au0 + top) // 2: P['piston_%s@arm_upper_%s' % (s, s)][(px, py + 1, z)] = 'copper_d'
        for z in range(al0 + 2, au0 - 2):        # and down the back of the forearm
            P['arm_lower_' + s][((x0 + x1) // 2, ay0 + AW + 1, z)] = 'brass' if z % 4 else 'brass_d'
    return P
def gauntlets(F, Pb, Pc):
    P = {}; AW = F['AW']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        P['hand_' + s] = paint(grow(Pb['hand_' + s]), lambda x, y, z, f, b, a, m: 'iron_d' if (y == f and z % 2 == 0) else 'iron')
        box(P, 'hand_' + s, x0 - 1, x1 + 1, ay0 - 2, ay0 + AW + 1, al0 - 2, al0 - 1, 'iron_l', bev=1)
    return P
def plate_legs(F, Pb, Pc):
    """plate legs: replace thighs and shins; tassets hang from the hips, knee cops (poleyns) with a rivet"""
    P = {}; LL, hip = F['LL'], F['hip']
    for s in SIDES:
        x0, x1, yc = F['legs'][s]
        box(P, 'leg_upper_' + s, x0 - 1, x1 + 1, yc - 1, yc + 8, 9 + LL, hip, lambda x, y, z: 'iron_d' if z % 3 == 0 else 'iron', bev=1)
        box(P, 'leg_lower_' + s, x0 - 1, x1 + 1, yc - 1, yc + 8, 7, 8 + LL, lambda x, y, z: 'iron_d' if z == 7 else 'iron', bev=1)
        box(P, 'leg_lower_' + s, x0, x1, yc - 3, yc - 2, 6 + LL, 9 + LL, lambda x, y, z: 'brass_l' if (z == 8 + LL and x == (x0 + x1) // 2) else 'iron_l', bev=1)
        for k in range(3):                       # tassets: three lames over the front of the thigh
            z = hip - k * 2
            for x in range(x0 - 1, x1 + 2):
                for zz in (z, z - 1): P.setdefault('tasset_%s@leg_upper_%s' % (s, s), {})[(x, yc - 2 - (k == 0), zz)] = 'iron_d' if zz == z - 1 else 'iron_l'
    return P
def sabatons(F, Pb, Pc):
    P = {}
    for s in SIDES:
        P['foot_' + s] = paint(grow(Pc['foot_' + s], 1, zs={4, 5, 6}), lambda x, y, z, f, b, a, m: 'iron_d' if (z == 0 or (y == f and z % 2)) else 'iron')
    return P

# ---------------------------------------------------------------- the rig: an arcane-engine exosuit (arcane engine era)
RL = 10     # the rig lifts its pilot this many voxels (25 cm) off the ground
def rig(F, Pb, Pc):
    """a powered suit the pilot climbs into: it replaces the torso, arms, hands, legs and feet with its own frame, and
    lifts the pilot; a glowing arcane core, an engine on the back with exhaust stacks, a roll cage over the head.
    Kept inside the standard door: under 2.2 m tall and 1.4 m wide."""
    P = {}; hip, top, TW, TD, cx = F['hip'], F['top'], F['TW'], F['TD'], F['cx']
    # the chassis: the pilot's clothed torso held in a frame, a pelvis block below, the engine behind
    P['torso'] = dict(Pc['torso'])
    box(P, 'torso', -3, TW + 2, -3, TD + 2, hip - 3, hip, lambda x, y, z: 'iron_d' if z == hip - 3 else 'iron', bev=1)
    for (x, y) in ((-3, -3), (TW + 2, -3), (-3, TD + 2), (TW + 2, TD + 2)):    # corner posts
        for z in range(hip + 1, top + 2): P['torso'][(x, y, z)] = 'iron_l' if z % 4 else 'brass'
    for x in range(-3, TW + 3):
        for y in (-3, TD + 2): P['torso'][(x, y, top + 1)] = 'iron'
    for y in range(-3, TD + 3):
        for x in (-3, TW + 2): P['torso'][(x, y, top + 1)] = 'iron'
    for x in range(cx - 2, cx + 2):             # the arcane core, on the pelvis block
        for z in range(hip - 2, hip + 1): P['torso'][(x, -4, z)] = 'arc' if 0 <= x - cx + 1 <= 1 else 'brass'
    box(P, 'torso', 1, TW - 2, TD + 3, TD + 8, hip - 2, top + 3, lambda x, y, z: 'arc' if (y == TD + 8 and z % 3 == 0 and 3 <= x <= TW - 4) else 'iron_d', bev=1)
    for ex in (2, TW - 3):                      # exhaust stacks
        for z in range(top + 4, top + 11):
            for x in (ex - 1, ex):
                for y in (TD + 6, TD + 7): P['torso'][(x, y, z)] = 'copper' if z >= top + 9 else 'iron'
    for x in range(-2, TW + 2):                 # the roll cage over the pilot's head
        P.setdefault('cage@torso', {})[(x, TD + 2, top + 19)] = 'iron'
        P['cage@torso'][(x, TD + 2, top + 20)] = 'iron_d'
    for x in (-2, TW + 1):
        for z in range(top + 2, top + 21): P['cage@torso'][(x, TD + 2, z)] = 'iron'
    for y in range(-2, TD + 2): P['cage@torso'][(cx, y, top + 20)] = 'iron'
    P['cage@torso'][(cx, -3, top + 19)] = 'arc'; P['cage@torso'][(cx - 1, -3, top + 19)] = 'arc'
    # legs: thick frames with pistons, the knee forward, big clawed feet below the pilot
    knee = (hip - 4 - RL) // 2
    for s in SIDES:
        x0, x1, yc = F['legs'][s]
        box(P, 'leg_upper_' + s, x0 - 1, x1 + 1, yc - 2, yc + 8, knee + 1, hip - 4, lambda x, y, z: 'iron_d' if z % 4 == 0 else 'iron', bev=1)
        for z in range(knee + 2, hip - 4): P['leg_upper_' + s][((x0 + x1) // 2, yc - 3, z)] = 'iron_l' if z < (knee + hip) // 2 else 'copper'
        box(P, 'leg_lower_' + s, x0, x1, yc - 1, yc + 7, -RL + 5, knee, 'iron', bev=1)
        box(P, 'leg_lower_' + s, x0, x1, yc - 4, yc - 2, knee - 2, knee + 1, 'brass', bev=1)
        for z in range(-RL + 5, knee - 2): P['leg_lower_' + s][((x0 + x1) // 2, yc + 8, z)] = 'copper'
        box(P, 'foot_' + s, x0 - 2, x1 + 2, yc - 2, yc + 9, -RL, -RL + 4, lambda x, y, z: 'iron_d' if z == -RL else 'iron', bev=1)
        for k in range(3):                      # three toes
            tx = x0 - 2 + k * (x1 - x0 + 4) // 2
            box(P, 'foot_' + s, tx, tx + 1, yc - 6, yc - 3, -RL, -RL + 2, 'iron_d')
    # arms: a ball joint at each shoulder, a heavy upper arm, a forearm with an arcane strip, a three-fingered clamp
    elbow = (top + hip) // 2
    for s in SIDES:
        o = out_side(F, s); ax0 = TW + 3 if o > 0 else -12; ax1 = ax0 + 9
        box(P, 'arm_upper_' + s, ax0, ax1, -2, TD + 1, elbow, top + 2, lambda x, y, z: 'iron_d' if z % 4 == 0 else 'iron', bev=2)
        box(P, 'arm_upper_' + s, ax0 + 2, ax1 - 2, 0, TD - 1, top + 3, top + 5, 'brass', bev=1)
        box(P, 'arm_lower_' + s, ax0 - 1, ax1 + 1, -3, TD + 2, hip - 2, elbow - 1, lambda x, y, z: 'arc' if (y == -3 and x in (ax0 + 4, ax0 + 5)) else 'iron', bev=2)
        for fx in (ax0, ax0 + 4, ax0 + 8):      # the clamp: two fingers forward, one thumb behind
            fy = -3 if fx != ax0 + 4 else TD - 1
            box(P, 'hand_' + s, fx, fx + 1, fy, fy + 3, hip - 9, hip - 3, lambda x, y, z: 'iron_d' if z == hip - 9 else 'iron_l')
    return P

# ---------------------------------------------------------------- colossus arms: the heaviest mechanical arms
def colossus_arms(F, Pb, Pc):
    """the heaviest mechanical arms, worn over anything (the user's reference: huge bronze arms over a light uniform).
    They replace both whole arms: a domed shoulder with a round port in its side and a gear rim behind, a thick upper
    arm, a ball elbow, a forearm swelling toward a huge fist with brass-capped knuckles hanging to the knees, a red hose
    from shoulder to forearm; corrugated cables run from the back of the neck to each shoulder. Within the door's width."""
    P = {}; top, TW, TD, cx, LL = F['top'], F['TW'], F['TD'], F['cx'], F['LL']
    r = 6; sz = top - 1; sy = TD // 2
    h0 = 7 + LL; elbow = sz - (sz - (h0 + 10)) * 9 // 20
    for s in SIDES:
        o = out_side(F, s); sx = TW + 5 if o > 0 else -6
        U, L, Hd = 'arm_upper_' + s, 'arm_lower_' + s, 'hand_' + s
        for x in range(sx - r, sx + r + 1):        # the shoulder dome
            for y in range(sy - r, sy + r + 1):
                for z in range(sz - r, sz + r + 1):
                    d2 = (x - sx) ** 2 + (y - sy) ** 2 + (z - sz) ** 2
                    if d2 > r * r + r: continue
                    pr = ((y - sy) ** 2 + (z - sz) ** 2) ** 0.5
                    if (x - sx) * o >= r - 1 and pr <= 3: c = 'rubber' if pr <= 1.5 else 'iron_d'       # the round port
                    elif y >= sy + r - 1 and (x + z) % 2 == 0: c = 'iron'                                 # the gear rim behind
                    elif abs(z - sz) == 2 or abs((x - sx) * o - 2) == 0 and z > sz: c = 'bronze_d'         # plate seams
                    elif z >= sz + r - 2: c = 'bronze_l'
                    else: c = 'bronze'
                    P.setdefault(U, {})[(x, y, z)] = c
        box(P, U, sx - 3, sx + 3, sy - 3, sy + 3, elbow + 1, sz - r, lambda x, y, z: 'bronze_d' if z % 4 == 0 else ('bronze_l' if (x - sx) * o == 3 else 'bronze'), bev=1)
        for x in range(sx - 4, sx + 5):             # the elbow ball
            for y in range(sy - 4, sy + 5):
                for z in range(elbow - 4, elbow + 1):
                    if (x - sx) ** 2 + (y - sy) ** 2 + (z - elbow + 2) ** 2 <= 17: P.setdefault(L, {})[(x, y, z)] = 'brass_d' if z == elbow - 2 else 'iron'
        for z in range(h0 + 10, elbow - 3):         # the forearm, swelling toward the fist
            w = 3 + (elbow - 3 - z) * 3 // max(1, elbow - h0 - 13)
            for x in range(sx - w, sx + w + 1):
                for y in range(sy - w, sy + w + 1):
                    edge = abs(x - sx) == w and abs(y - sy) == w
                    if edge: continue
                    P[L][(x, y, z)] = 'bronze_d' if z % 5 == 0 else ('bronze_l' if y == sy - w and abs(x - sx) <= 1 else 'bronze')
        box(P, Hd, sx - 6, sx + 5, sy - 6, sy + 5, h0, h0 + 9, lambda x, y, z: 'bronze_d' if (y == sy - 6 and (x - sx) % 3 == 0) or z == h0 else 'bronze', bev=2)
        for k in range(4):                          # brass caps on the knuckles
            kx = sx - 5 + k * 3
            for x in (kx, kx + 1):
                for z in (h0 + 6, h0 + 7): P[Hd][(x, sy - 7, z)] = 'brass_l'
        tx = sx - 7 * o if True else 0              # the thumb, on the inner side
        box(P, Hd, min(tx, tx + o), max(tx, tx + o), sy - 4, sy - 1, h0 + 3, h0 + 7, 'bronze_d')
        for z in range(elbow - 2, sz - 2):          # the red hose: shoulder to elbow...
            P[U if z > elbow else L][(sx + 3 * o, sy - 5, z)] = 'hose' if z % 3 else 'hose_d'
        for z in range(h0 + 12, elbow - 1):         # ...and on down the forearm's outer side
            P[L][(sx + 6 * o, sy - 2, z)] = 'hose' if z % 3 else 'hose_d'
        for k in range(abs(sx - cx) - r):           # corrugated cables from the back of the neck
            x = cx + k * o if o > 0 else cx - 1 + k * o
            for y in (TD - 3, TD - 2):
                P.setdefault('cables@torso', {})[(x, y, top + 1)] = 'rubber' if k % 2 else 'iron_d'
                P['cables@torso'][(x, y, top + 2)] = 'rubber' if k % 2 else 'iron_d'
    return P

# ---------------------------------------------------------------- back arms: a third arm on a pack (back slot)
# The references: an arm that rises from the upper back well above the head and arcs forward like a scorpion's tail,
# its joints glowing; a buckled leather pack with a cog at every joint, the claw holding a potion; a mast on the pack
# with two arms spread wide, each ending in a triple-barrelled cannon. Our own design in brass, iron and leather.
def beam(P, part, a, b, w, col):
    """a thick straight segment from a to b (any angle, stepped on the grid), w voxels across"""
    n = max(abs(b[i] - a[i]) for i in range(3)) * 2 or 1; h = w // 2
    for i in range(n + 1):
        p = tuple(round(a[k] + (b[k] - a[k]) * i / n) for k in range(3))
        for dx in range(-h, w - h):
            for dy in range(-h, w - h):
                for dz in range(-h, w - h):
                    P.setdefault(part, {})[(p[0] + dx, p[1] + dy, p[2] + dz)] = col(i, n) if callable(col) else col
def cog(P, part, c, r=3, side=1, core='glow'):
    """a brass cog turned to face sideways, teeth round its rim and a glowing core: a joint"""
    import math
    for dy in range(-r - 1, r + 2):
        for dz in range(-r - 1, r + 2):
            d = (dy * dy + dz * dz) ** 0.5
            tooth = r < d <= r + 1 and int(round(math.atan2(dz, dy) * 8 / math.pi)) % 2 == 0
            if d <= r or tooth:
                for dx in (0, side):
                    P.setdefault(part, {})[(c[0] + dx, c[1] + dy, c[2] + dz)] = core if d < 1.2 else ('brass_d' if d > r - 0.6 and not tooth else 'brass')
def pack(F, P):
    """a buckled leather pack on the back, straps over the shoulders, a cog on its side"""
    top, TW, TD = F['top'], F['TW'], F['TD']; part = 'pack@torso'
    box(P, part, 3, TW - 4, TD, TD + 4, top - 12, top - 1, lambda x, y, z: 'leather_l' if z >= top - 3 else ('leather_d' if z == top - 12 else 'leather'), bev=1)
    for x in (6, TW - 7):                       # buckled straps down the back of the pack
        for z in range(top - 11, top - 1): P[part][(x, TD + 5, z)] = 'leather_d'
        P[part][(x, TD + 6, top - 6)] = 'brass'
    for x in (4, TW - 5):                       # shoulder straps
        for y in range(-1, TD): P[part][(x, y, top + 1)] = 'leather_d'
        for z in range(top - 7, top + 1): P[part][(x, -1, z)] = 'leather_d'
        P[part][(x, -2, top - 4)] = 'brass'
    cog(P, part, (2, TD + 2, top - 7), r=2, side=-1, core='brass_l')
def spine(F, P):
    """an iron spine down the back, its vertebrae plated, a glowing core between the shoulder blades, straps over the
    shoulders: the other way to carry an arm (or two)"""
    top, hip, TD, cx = F['top'], F['hip'], F['TD'], F['cx']; part = 'spine@torso'
    for z in range(hip + 2, top + 1):
        wide = (z - hip) % 3 == 0
        for x in range(cx - (3 if wide else 1), cx + (3 if wide else 1)):
            for y in (TD, TD + 1) if not wide else (TD, TD + 1, TD + 2): P.setdefault(part, {})[(x, y, z)] = 'iron_l' if wide and y == TD + 2 else ('iron_d' if wide else 'iron')
    for x in range(cx - 2, cx + 2):
        for z in range(top - 6, top - 2): P[part][(x, TD + 3, z)] = 'glow' if 0 <= x - cx + 1 <= 1 and top - 5 <= z <= top - 4 else 'brass'
    for x in (4, F['TW'] - 5):
        for y in range(-1, TD): P[part][(x, y, top + 1)] = 'leather_d'
        for z in range(top - 7, top + 1): P[part][(x, -1, z)] = 'leather_d'

def harpoon_cannon(F, Pb, Pc):
    """the whaler's swivel gun (cybernetic, right shoulder; skill: harpoon a foe and reel it in, or be reeled to a big
    one): a squat iron barrel on a swivel yoke bolted to a shoulder plate, a barbed harpoon loaded in the muzzle, a rope
    drum with a brass crank on the shoulder blade behind, the rope running from the drum along the barrel to the
    harpoon's eye, and a harness strapped across the chest and back to the left hip. Finer voxels (#2) on the torso."""
    P = {}; top, hip, TW, TD = F['top'], F['hip'], F['TW'], F['TD']; part = 'harpoon@torso#2'; P[part] = {}; V = P[part]
    def put(x, y, z, c): V[(x, y, z)] = c
    zt = 2 * top + 2                                  # the shoulder's top, in fine voxels
    sx = -4                                           # out over the right shoulder, clear of the head (low x is the wearer's right)
    for x in range(-10, 4):                           # the shoulder plate, riveted, its edges turned down
        for y in range(-1, 2 * TD + 1):
            edge = x in (-10, 3) or y in (-1, 2 * TD)
            put(x, y, zt, 'iron_d' if edge else ('brass_l' if (x + y) % 5 == 0 and x in (-8, 1) else 'iron'))
            if edge: put(x, y, zt - 1, 'iron_d'); put(x, y, zt - 2, 'iron_d')
    yc = TD                                           # the swivel: a ring, a post and a yoke
    for dx in range(-3, 4):
        for dy in range(-3, 4):
            if 4 <= dx * dx + dy * dy <= 10: put(sx + dx, yc + dy, zt + 1, 'brass')
    for z in range(zt + 1, zt + 4):
        for dx in (0, 1):
            for dy in (0, 1): put(sx + dx, yc + dy, z, 'iron_d')
    for side in (-4, 5):
        for z in range(zt + 3, zt + 8): put(sx + side, yc, z, 'iron'); put(sx + side, yc + 1, z, 'iron')
    for x in range(sx - 4, sx + 6): put(x, yc, zt + 3, 'iron_d'); put(x, yc + 1, zt + 3, 'iron_d')
    bz = zt + 7; L0, L1 = -2 * TD // 2 - 14, yc + 8      # the barrel: along y, forward (-y) to the muzzle
    for y in range(L0, L1 + 1):
        r = 3.2 if y > L0 + 3 else 3.8                    # a flared muzzle ring
        for x in range(sx - 4, sx + 6):
            for z in range(bz - 4, bz + 5):
                d = ((x - sx - 0.5) ** 2 + (z - bz) ** 2) ** 0.5
                if d > r: continue
                if y <= L0 + 1 and d < 1.6: put(x, y, z, 'black_d'); continue
                band = (y - L0) % 9 == 0 or y > L1 - 2
                put(x, y, z, 'brass' if band and d > r - 1.2 else ('iron_d' if (x + y) % 7 == 0 else 'iron'))
    for y in range(L1 - 1, L1 + 3):                   # the breech knob and a sight on top
        put(sx, y, bz, 'iron_d'); put(sx + 1, y, bz, 'iron_d')
    put(sx, L0 + 4, bz + 4, 'brass_l'); put(sx + 1, L0 + 4, bz + 4, 'brass_l'); put(sx, L1 - 6, bz + 4, 'brass'); put(sx + 1, L1 - 6, bz + 4, 'brass')
    for y in range(L0 - 18, L0 + 2):                  # the harpoon: a shaft out of the muzzle, a barbed head
        put(sx, y, bz, 'ash'); put(sx + 1, y, bz, 'ash')
    hy = L0 - 18
    for k in range(7):                                # the head: a point and two swept barbs
        w = max(0, 3 - k // 2)
        for dx in range(-w, w + 2): put(sx + dx, hy - k, bz, 'steel_l' if k > 4 else 'steel')
        put(sx, hy - k, bz + 1, 'steel'); put(sx + 1, hy - k, bz + 1, 'steel')
    for side in (-1, 1):
        for k in range(5): put(sx + (5 + k // 2 if side > 0 else -4 - k // 2), hy + k, bz, 'steel_d')
    for dx in (-1, 2): put(sx + dx, hy + 3, bz + 1, 'iron_d')      # the eye the rope ties to
    # the rope drum on the shoulder blade, its axle across, a brass crank on the outer side
    dy0, dz0 = 2 * TD + 3, zt - 8
    for x in range(sx - 4, sx + 6):
        for y in range(dy0 - 5, dy0 + 6):
            for z in range(dz0 - 5, dz0 + 6):
                d = ((y - dy0) ** 2 + (z - dz0) ** 2) ** 0.5
                if x in (sx - 4, sx + 5):
                    if d <= 5.2: put(x, y, z, 'iron_d' if d > 4.2 else 'iron')
                elif d <= 3.6: put(x, y, z, 'cord' if (x + round(d * 3)) % 3 else 'canvas')
    for x in range(sx + 6, sx + 9): put(x, dy0, dz0, 'brass')               # the crank
    for z in range(dz0, dz0 + 5): put(sx + 8, dy0, z, 'brass')
    put(sx + 9, dy0, dz0 + 4, 'wood_d'); put(sx + 10, dy0, dz0 + 4, 'wood_d')
    for y in range(dy0 - 2, L1 + 1):                  # the rope up from the drum to the breech
        put(sx - 3, y, round(dz0 + 3 + (y - dy0 + 2) * (bz - dz0 - 3) / max(1, L1 - dy0 + 2)), 'cord')
    for y in range(L0, L1): put(sx - 4 if (y % 6) < 3 else sx - 5, y, bz - 1, 'cord')   # along the barrel
    for y in range(hy + 3, L0): put(sx - 2, y, bz - 1 + (1 if y > L0 - 6 else 0), 'cord')  # to the harpoon's eye
    # the harness: a strap from the plate across the chest to the left hip, and the same down the back
    for k in range(40):
        x = 1 + round(k * (2 * TW - 7) / 39); z = zt - 2 - round(k * (2 * (top - hip) - 6) / 39)
        for dz in (0, 1):
            put(x, -2, z - dz, 'leather_d'); put(x, 2 * TD + 1, z - dz, 'leather_d')
        if k in (12, 28): put(x, -3, z, 'brass')
    return P
def grapple_bracer(F, Pb, Pc):
    """the climber's claw bracer (cybernetic, left wrist; skill: hook a ledge or beam and swing or climb to it, let go
    mid-swing to fling): a bulky iron bracer over the forearm in two riveted bands, a launch tube down its outer side
    with a three-claw hook folded at the wrist end, a cable spool with a crank above it, the cable wound and run down to
    the hook, a trigger ring under the wrist. Finer voxels (#2) on the forearm; the bare forearm stays inside."""
    s = 'l'; x0, x1, ay0, au0, al0, h0 = F['arms'][s]; AW = F['AW']; o = out_side(F, s)
    P = {'arm_lower_' + s: dict(Pb['arm_lower_' + s])}; part = 'grapple@arm_lower_%s#2' % s; P[part] = {}; V = P[part]
    X0, X1, Y0, Y1 = 2 * x0 - 2, 2 * x1 + 3, 2 * ay0 - 2, 2 * (ay0 + AW) + 1
    Z0, Z1 = 2 * al0, 2 * au0 - 5
    for x in range(X0, X1 + 1):                       # the bracer: a shell round the forearm
        for y in range(Y0, Y1 + 1):
            if X0 < x < X1 and Y0 < y < Y1: continue
            if x in (X0, X1) and y in (Y0, Y1): continue
            for z in range(Z0, Z1 + 1):
                band = z in (Z0, Z0 + 1, Z1 - 1, Z1) or z == (Z0 + Z1) // 2
                seam = (x - X0) % 4 == 0 if y in (Y0, Y1) else (y - Y0) % 4 == 0      # the plates' seams
                c = 'iron_d' if band else ('iron_d' if seam else ('iron_l' if (z - Z0) % 7 == 3 and (x + y) % 2 else 'iron'))
                if band and (x + y) % 4 == 0: c = 'brass_l'           # rivets in the bands
                V[(x, y, z)] = c
    ox = X1 + 1 if o > 0 else X0 - 1; d = 1 if o > 0 else -1        # the outer side
    yc = (Y0 + Y1) // 2
    for z in range(Z0 - 2, Z1 - 3):                   # the launch tube, down the outer side to the wrist
        for dx in range(0, 4):
            for dy in range(-2, 3):
                if (dx - 1.5) ** 2 + dy * dy <= 4.5: V[(ox + d * dx, yc + dy, z)] = 'black_d' if z == Z0 - 2 and abs(dy) < 1 and 1 <= dx <= 2 else ('brass' if z in (Z0 - 2, Z0 - 1) else 'iron_d')
    hx = ox + d * 1                                  # the hook, folded, its three claws reaching down past the wrist
    for z in range(Z0 - 8, Z0 - 2): V[(hx, yc, z)] = 'steel'; V[(hx + d, yc, z)] = 'steel'
    for k, (dy, dx) in enumerate(((-3, 0), (3, 0), (0, 3))):
        for t in range(6):
            zz = Z0 - 8 - t // 2; yy = yc + round(dy * min(t, 3) / 3); xx = hx + d * round(dx * min(t, 3) / 3)
            V[(xx, yy, zz)] = 'steel_l' if t >= 4 else 'steel'
        V[(hx + d * round(dx * 0.4), yc + round(dy * 0.4), Z0 - 12 + (1 if dx else 0))] = 'steel_l'   # the curled tips
    sz = (Z0 + Z1) // 2 + 4                           # the spool: a drum on its side, the cable wound on it, a crank
    for dy in range(-5, 6):
        for dz in range(-5, 6):
            r = (dy * dy + dz * dz) ** 0.5
            if r > 5.2: continue
            for dx in range(1, 5):
                rim = dx in (1, 4)
                if rim: V[(ox + d * dx, yc + dy, sz + dz)] = 'brass' if r > 4.2 else 'iron'
                elif r <= 3.8: V[(ox + d * dx, yc + dy, sz + dz)] = 'cord' if (dy + dz) % 2 else 'canvas'
    for dx in range(5, 7): V[(ox + d * dx, yc, sz)] = 'brass_d'
    for dz in range(0, 4): V[(ox + d * 6, yc, sz + dz)] = 'brass'
    V[(ox + d * 7, yc, sz + 3)] = 'wood_d'
    for z in range(Z0, sz - 4): V[(ox + d * 4, yc - 2, z)] = 'cord'       # the cable down to the tube
    for x in range(X0 - 1, X1 + 2):                   # a padded leather cuff above the bracer, buckled at the front
        for y in range(Y0 - 1, Y1 + 2):
            if X0 - 1 < x < X1 + 1 and Y0 - 1 < y < Y1 + 1: continue
            for z in (Z1 + 1, Z1 + 2): V[(x, y, z)] = 'leather' if z == Z1 + 1 else 'leather_d'
    V[((X0 + X1) // 2, Y0 - 2, Z1 + 1)] = 'brass'; V[((X0 + X1) // 2 + 1, Y0 - 2, Z1 + 1)] = 'brass'
    for dy in range(-3, 4):                          # a ratchet gear on the spool's outer face
        for dz in range(-3, 4):
            if 4 <= dy * dy + dz * dz <= 10 or (dy, dz) == (0, 0): V[(ox + d * 5, yc + dy, sz + dz)] = 'brass_l' if (dy + dz) % 2 else 'brass_d'
    for x in range(X0 + 2, X1 - 1):                   # a trigger ring under the wrist, inside, toward the palm
        if (x - X0) % 2: V[(x, Y0 - 1, Z0 + 2)] = 'brass'
    V[((X0 + X1) // 2, Y0 - 2, Z0 + 2)] = 'red'
    return P
def spyglass_eye(F, Pb, Pc):
    """the spyglass eye (cybernetic, right eye; skill: spot - zoom while aiming and mark a target so allies deal more
    damage to it): an iron plate bolted over the eye socket and up onto the temple, a brass telescope of three sections
    stepping out from it with a lens at the end, a focusing wheel on the side, a red marking lamp on top and a cable
    back to the ear. In the head's 1.25 cm voxels."""
    h = Head(F); P = {}; n = 'spyglass@head#2'
    c0 = h.eyes[1]; cc, vc = c0 + 2.5, 14.5                     # the eye's centre (column, row)
    ce = min(c0 + 8, h.W - 1)
    for c in range(c0 - 2, ce + 1):                             # the socket plate, over the eye and back toward the temple
        for v in range(10, 20):
            if c > c0 + 6 and v > 17: continue
            if c < c0 - 1 and v in (10, 19): continue
            edge = c in (c0 - 2, ce) or v in (10, 19)
            h.put(P, n, c, -1, v, 'iron_d' if edge else 'iron')
    for (c, v) in ((c0 - 1, 11), (ce - 1, 11), (c0 - 1, 18), (ce - 1, 17)): h.put(P, n, c, -2, v, 'brass_l')   # bolts
    for d in range(-1, h.D // 2):                               # the plate wraps the side of the head
        for v in range(12, 16): h.put(P, n, h.W, d, v, 'iron_d' if v in (12, 15) else 'iron')    # a band round to the ear
    for k, (r, d0, d1, col) in enumerate(((4.2, -2, -4, 'brass_d'), (3.3, -5, -7, 'brass'), (2.5, -8, -10, 'brass_l'))):
        for c in range(int(cc - 5), int(cc + 6)):              # the telescope's three sections, each narrower
            for v in range(int(vc - 5), int(vc + 6)):
                q = ((c + 0.5 - cc - 0.5) ** 2 + (v + 0.5 - vc - 0.5) ** 2) ** 0.5
                if q > r: continue
                for d in range(d1, d0 + 1):
                    rim = d == d1 and q > r - 1.2
                    h.put(P, n, c, d, v, 'brass_l' if rim else col)
    for c in range(int(cc - 2), int(cc + 3)):                  # the lens at the end
        for v in range(int(vc - 2), int(vc + 3)):
            q = ((c - cc) ** 2 + (v - vc) ** 2) ** 0.5
            if q <= 1.8: h.put(P, n, c, -11, v, 'glass_l' if (c, v) == (int(cc) - 1, int(vc) - 1) else 'glass')
    for d in (-3, -4):                                          # the focusing wheel on the outer side, knurled
        for v in range(int(vc - 2), int(vc + 3)):
            h.put(P, n, int(cc + 5), d, v, 'steel_l' if v % 2 else 'steel_d')
    h.put(P, n, int(cc), -6, int(vc - 4), 'red'); h.put(P, n, int(cc), -6, int(vc - 5), 'red'); h.put(P, n, int(cc) + 1, -6, int(vc - 4), 'brass_d')   # the marking lamp
    for d in range(-1, h.D // 2 + 2): h.put(P, n, h.W + 1, d, 16, 'rubber')    # a cable back toward the ear
    return P
def cyber_jaw(style):
    """an iron jaw with a respirator (cybernetic, the mouth; it replaces chin and beard). One jaw, three builds:
      filter  - the fog-filter jaw (skill: purge - clear poison, gas and Fog effects and resist them a while): twin
                copper filter canisters at the cheeks, a slotted mouth grille;
      bellows - the bellows jaw (skill: war cry - a shout that taunts nearby enemies): a brass speaking horn flaring
                from the mouth, small leather bellows under the cheeks;
      furnace - the furnace jaw (skill: flame breath - a short cone of fire ahead): blackened, a vented grille with fire
                behind it, a blue pilot light under the chin, a fuel pipe back to the neck.
    A lower-jaw plate narrowing to the chin, hinged under the ears with bolts, wrapping back along the jawline.
    In the head's 1.25 cm voxels."""
    mat, mat_d, trim = {'filter': ('iron', 'iron_d', 'brass'), 'bellows': ('iron_l', 'iron_d', 'brass_l'),
                        'furnace': ('black', 'black_d', 'copper')}[style]
    def fn(F, Pb, Pc):
        h = Head(F); P = {}; n = 'jaw@head#2'; W, D, m = h.W, h.D, h.mid
        hd = max(4, D // 3)                                     # the hinge's depth, under the ear
        for v in range(20, 31):                                 # the plate over mouth and chin, narrowing below
            k = max(0, v - 24) + max(0, v - 28)
            for c in range(k, W - k):
                edge = c in (k, W - 1 - k) or v in (20, 30)
                col = mat_d if edge or v == 24 else mat           # v 24: the seam where the jaw closes
                h.put(P, n, c, -1, v, col)
            for side in ((k - 1) if k else -1, W - k if k else W):   # the jaw's sides, sweeping from the chin back to the hinge
                for d in range(-1, hd + 1 - max(0, v - 25) * 2):
                    h.put(P, n, side, d, v, mat_d if v in (20, 30) or d == hd - max(0, v - 25) * 2 else mat)
        for side, o in ((-1, -1), (W, 1)):                      # hinge bolts under the ears
            for dd in (-1, 0, 1):
                for dv in (-1, 0, 1):
                    if abs(dd) + abs(dv) < 2: h.put(P, n, side + o, hd + dd, 22 + dv, trim if (dd, dv) != (0, 0) else 'steel_l')
        for c in range(2, W - 2, 4): h.put(P, n, c, -2, 21, 'brass_l' if style != 'furnace' else 'steel_d')   # rivets
        if style == 'filter':
            for c in range(m - 4, m + 4):                       # the mouth grille: slots
                for v in range(25, 29): h.put(P, n, c, -2, v, 'black_d' if v % 2 else 'iron_d')
            for cc in (3.5, W - 3.5):                            # the canisters, out and forward from the cheeks
                for c in range(int(cc) - 4, int(cc) + 4):
                    for v in range(21, 30):
                        q = ((c + 0.5 - cc) ** 2 + (v + 0.5 - 25.5) ** 2) ** 0.5
                        if q > 3.3: continue
                        for d in range(-6, -1):
                            if d == -6: col = 'canvas' if q < 2.3 and (c + v) % 2 else ('potion' if q < 2.3 else 'brass')
                            else: col = 'brass' if d in (-2, -5) else ('copper' if q > 1 else 'copper_d')
                            h.put(P, n, c, d, v, col)
        elif style == 'bellows':
            for d in range(-2, -8, -1):                         # the speaking horn, flaring forward
                r = 2.2 + (-2 - d) * 0.55
                for c in range(m - 6, m + 6):
                    for v in range(20, 32):
                        q = ((c + 0.5 - m) ** 2 + (v + 0.5 - 26) ** 2) ** 0.5
                        if q <= r and (q > r - 1.2 or d == -2): h.put(P, n, c, d, v, 'brass_d' if d == -2 else ('brass_l' if d == -7 else 'brass'))
            for c0 in (1, W - 5):                               # the bellows under the cheeks, pleated leather
                for c in range(c0, c0 + 4):
                    for v in range(26, 30):
                        for d in (-2, -3): h.put(P, n, c, d, v, 'leather' if v % 2 else 'leather_d')
                for c in range(c0, c0 + 4): h.put(P, n, c, -4, 26, 'wood_d')
        else:   # furnace
            for c in range(m - 5, m + 5):                       # the vented grille, fire showing between the slats
                for v in range(24, 30):
                    h.put(P, n, c, -1, v, 'glow' if v % 2 == 0 and m - 4 <= c < m + 4 else 'black_d')
                    if v % 2: h.put(P, n, c, -2, v, 'steel_d')
            for c in range(m - 1, m + 1):                       # the pilot light under the chin
                h.put(P, n, c, -2, 31, 'steel'); h.put(P, n, c, -3, 31, 'arc')
            for d in range(-1, hd + 2): h.put(P, n, W, d, 23, 'copper'); h.put(P, n, W + 1, d, 23, 'copper_d')   # the fuel pipe, back to the hinge
        return P
    return fn
def skull_plate(style):
    """a skull plate with a lens array (cybernetic, the head; a passive buff, no skill). In the head's 1.25 cm voxels:
      survey   - the survey crown (accuracy): a brass cap over the whole crown, a riveted band, lenses all round it and a
                 ring track on top carrying six more;
      seer     - the seer's lattice (critical rate): an ivory circlet with gilt lattice, gilt strips crossing over the
                 crown, a great arc-lit lens over the brow;
      surgeon  - the surgeon's plate (armour): bolted iron over the right half of the scalp, stitched scars along its
                 edge, a cluster of three small lenses at the temple"""
    def fn(F, Pb, Pc):
        h = Head(F); P = {}; n = 'skull@head#2'; W, D, m = h.W, h.D, h.mid
        def lens(c, d, v, out, rim='brass_l', glass='glass'):
            """a small lens facing out of the face (out = (dc, dd)), its rim one voxel behind"""
            h.put(P, n, c, d, v, rim); h.put(P, n, c + out[0], d + out[1], v, glass)
        if style == 'survey':
            for c in range(-1, W + 1):
                for d in range(-1, D + 1):
                    ring = int(((c - m + 0.5) ** 2 + (d - D / 2 + 0.5) ** 2) ** 0.5)
                    h.put(P, n, c, d, -1, 'brass_d' if ring % 4 == 3 else 'brass')
                    if c in (-1, W) or d in (-1, D):
                        for v in range(0, 6): h.put(P, n, c, d, v, 'brass_d' if v == 5 else ('brass_l' if v == 4 and (c + d) % 3 == 0 else 'brass'))
            for c in (m - 7, m - 1, m + 5):                              # lenses in the band: front, sides, back
                lens(c, -2, 2, (0, -1)); lens(c + 1, -2, 2, (0, -1)); lens(c, D + 1, 2, (0, 1))
            for d in range(2, D - 2, max(4, D // 4)): lens(-2, d, 2, (-1, 0)); lens(W + 1, d, 2, (1, 0))
            r = min(W, D) / 2 - 2                                        # the ring track on top, six lenses on it
            for k in range(48):
                a = k * math.pi / 24
                h.put(P, n, int(m + r * math.cos(a)), int(D / 2 + r * math.sin(a)), -2, 'steel')
            for k in range(6):
                a = k * math.pi / 3
                c, d = int(m + r * math.cos(a)), int(D / 2 + r * math.sin(a))
                h.put(P, n, c, d, -3, 'brass_l'); h.put(P, n, c, d, -4, 'glass_l' if k % 2 else 'glass')
        elif style == 'seer':
            for c in range(-1, W + 1):                                   # the circlet: ivory with a gilt lattice
                for d in range(-1, D + 1):
                    if not (c in (-1, W) or d in (-1, D)): continue
                    for v in range(3, 8):
                        t = (c + d + v) % 4 == 0 or (c - d + v) % 4 == 0
                        h.put(P, n, c, d, v, 'gilt' if v in (3, 7) or t else 'ivory')
            for d in range(-1, D + 1):                                   # gilt strips over the crown, front to back ...
                for c in (m - 1, m): h.put(P, n, c, d, -1, 'gilt')
                if d in (-1, D):
                    for v in range(0, 3):
                        for c in (m - 1, m): h.put(P, n, c, d, v, 'gilt')
            for c in range(-1, W + 1):                                   # ... and side to side
                h.put(P, n, c, D // 2, -1, 'gilt')
                if c in (-1, W):
                    for v in range(0, 3): h.put(P, n, c, D // 2, v, 'gilt')
            for (c, d) in ((m - 1, D // 2), (m, D // 2)): h.put(P, n, c, d, -2, 'ivory'); h.put(P, n, c, d, -3, 'arc')
            for c in range(m - 4, m + 4):                                # the great lens over the brow
                for v in range(1, 10):
                    q = ((c + 0.5 - m) ** 2 + (v + 0.5 - 5.5) ** 2) ** 0.5
                    if q <= 3.6:
                        h.put(P, n, c, -2, v, 'gilt' if q > 2.6 else 'arc_d'); 
                        if q <= 2.6: h.put(P, n, c, -3, v, 'arc' if q > 1.2 else 'glass_l')
        else:   # surgeon
            c0 = m - 1
            for c in range(c0, W + 1):                                   # the plate over the right half of the scalp
                for d in range(0, D):
                    edge = c == c0 or d in (0, D - 1)
                    h.put(P, n, c, d, -1, 'iron_d' if edge else 'iron')
                    if edge and (c + d) % 4 == 0: h.put(P, n, c, d, -2, 'brass_l')     # bolts
                for d in range(0, D) if c == W else ():
                    for v in range(0, 8): h.put(P, n, c, d, v, 'iron_d' if v == 7 or d in (0, D - 1) else 'iron')
            for d in range(0, D, 2):                                     # the stitched scar along its edge
                h.put(P, n, c0 - 1, d, -1, 'scar'); h.put(P, n, c0 - 2, d, -1, 'black_d' if d % 4 == 0 else 'scar_d')
            for (dc, v) in ((0, 2), (2, 3), (1, 5)):                     # three small lenses at the temple
                c = W - 3 + dc
                h.put(P, n, c, -1, v, 'iron_d'); h.put(P, n, c, -2, v, 'glass' if dc != 2 else 'red')
            for c in range(W - 5, W + 1): h.put(P, n, c, -1, 0, 'iron_d')
            for v in range(0, 2):
                for c in range(W - 5, W + 1): h.put(P, n, c, -1, v, 'iron')
        return P
    return fn
def furnace_heart(style):
    """a furnace heart: a core set in a chest plate over the heart, the plate following the chest's own surface
    (finer voxels, #2, on the torso). Styles:
      steam - the steam heart (skill: vent - scalding steam blasts round you and knocks enemies back): a riveted copper
              boiler plate, a round boiler drum in brass bands, a pressure gauge, two release valves with red wheels;
      arc   - the arc heart (skill: second wind - once per long cooldown, survive a killing blow or rise from downed):
              blued plate in a gilt rim, an arc-blue crystal standing out of it in a gilt cage, rune lines;
      ember - the ember heart (cosmetic): a small brass plate, a softly glowing core, pipes curving over the ribs"""
    def fn(F, Pb, Pc):
        P = {}; n = 'heart@torso#2'; V = P.setdefault(n, {})
        top, hip, TW, cx = F['top'], F['hip'], F['TW'], F['cx']
        surf = {}
        for src in (Pb['torso'], Pc['torso']):
            for (x, y, z) in src: surf[(x, z)] = min(surf.get((x, z), 99), y)
        def front(X, Z):                                    # the fine y just in front of the chest at fine (X, Z)
            ys = [surf.get((X // 2 + dx, Z // 2 + dz), 99) for dx in (-1, 0, 1) for dz in (-1, 0, 1)]
            return 2 * min(ys) - 1
        XC = 2 * cx + TW // 2; ZC = 2 * top - (top - hip) * 2 * 3 // 10
        hw = max(6, TW * 2 // 5) if style != 'ember' else max(4, TW // 4); hh = hw + 1
        def put(X, Z, out, c): V[(X, front(X, Z) - out, Z)] = c
        for X in range(XC - hw, XC + hw + 1):               # the plate
            for Z in range(ZC - hh, ZC + hh + 1):
                if abs(X - XC) + abs(Z - ZC) > hw + hh - 3: continue        # corners cut
                edge = abs(X - XC) + abs(Z - ZC) > hw + hh - 5 or abs(X - XC) == hw or abs(Z - ZC) == hh
                if style == 'steam': c = 'copper_d' if edge else 'copper'
                elif style == 'arc': c = 'gilt' if edge else ('arc' if (X - XC) == (Z - ZC) * 2 and abs(X - XC) > 3 else 'blued')
                else: c = 'brass_d' if edge else 'brass'
                put(X, Z, 0, c)
                if edge and (X + Z) % 4 == 0 and style != 'arc': put(X, Z, 1, 'brass_l' if style == 'steam' else 'copper')   # rivets
        if style == 'steam':
            for X in range(XC - 5, XC + 6):                 # the boiler drum, banded
                for Z in range(ZC - 5, ZC + 6):
                    q = ((X - XC) ** 2 + (Z - ZC) ** 2) ** 0.5
                    if q > 4.6: continue
                    for o in range(1, 4 if q < 3 else 3):
                        put(X, Z, o, 'brass' if abs(Z - ZC) == 2 and o < 3 else ('copper' if q > 1.5 else 'brass_l'))
            gx, gz = XC + hw - 3, ZC + hh - 3               # the gauge, top corner
            for dX in range(-2, 3):
                for dZ in range(-2, 3):
                    q = (dX * dX + dZ * dZ) ** 0.5
                    if q <= 2.4: put(gx + dX, gz + dZ, 1, 'brass_l' if q > 1.5 else ('red' if (dX, dZ) in ((0, 0), (1, 1)) else 'glass_l'))
            for vx in (XC - hw + 2, XC + 1):                 # two release valves up top with red wheels
                for dz in range(0, 4): put(vx, ZC + hh - 1 + dz, 1, 'steel')
                for dX in (-1, 0, 1): put(vx + dX, ZC + hh + 3, 1, 'red'); put(vx + dX, ZC + hh + 3, 2, 'red_d' if dX else 'steel_l')
        elif style == 'arc':
            for X in range(XC - 3, XC + 4):                 # the crystal: a diamond standing out of the plate
                for Z in range(ZC - 5, ZC + 6):
                    k = abs(X - XC) + abs(Z - ZC) * 0.6
                    if k > 3.2: continue
                    for o in range(1, int(5 - k) + 1): put(X, Z, o, 'glass_l' if (X < XC and Z > ZC) else 'arc')
            for X in (XC - 4, XC + 4):                      # the cage: gilt bars
                for Z in range(ZC - 5, ZC + 6): put(X, Z, 1, 'gilt'); put(X, Z, 2, 'gilt')
            for X in range(XC - 4, XC + 5):
                for Z in (ZC - 6, ZC + 6): put(X, Z, 1, 'gilt')
                put(X, ZC + 6, 2, 'gilt'); put(X, ZC - 6, 2, 'gilt')
            for X in range(XC - 4, XC + 5): put(X, ZC, 5 if abs(X - XC) > 1 else 6, 'gilt')        # a band across the front
        else:   # ember
            for X in range(XC - 2, XC + 3):
                for Z in range(ZC - 2, ZC + 3):
                    q = (( X - XC) ** 2 + (Z - ZC) ** 2) ** 0.5
                    if q <= 2.3: put(X, Z, 1, 'glow' if q < 1.3 else 'copper')
            for k, Z in enumerate((ZC - hh - 2, ZC - hh - 5, ZC - hh - 8)):   # pipes curving over the ribs, toward the side
                for X in range(XC - hw + k, XC + hw + 6 - k):
                    put(X, Z + (X - XC) // 4, 0, 'brass_d' if (X + k) % 5 == 0 else 'brass')
        return P
    return fn
def cyber_legs(style):
    """cybernetic legs, both (they take the legs and feet slots). Each base leg part is replaced by two hidden voxels at
    its top corners inside a joint housing, which keep the joint where the body's is; the legs are built round them in
    finer voxels (#2) to the body's own legs. Boots worn over them hide the mechanical feet ("cyberfoot") and, when
    they come up the shin, the shins ("cybershin"). Styles:
      sprinter - sprinter's legs (skill: dash - a quick dash any way that passes through attacks): slim steel struts, a
                 coil spring and a piston behind each knee, narrow blade feet;
      stomper  - stomper legs (skill: quake - a ground slam that staggers enemies round you): heavy plated iron, a big
                 hydraulic ram down each shin with red hoses, wide flat feet;
      strider  - strider legs (passive: run faster, and you can't be knocked down or slowed): brass jointed struts with a
                 gyroscope of crossed rings at each knee, clawed brass feet"""
    M = {'sprinter': dict(fr='steel', frd='steel_d', ac='brass', acl='steel_l', pi='steel_l', foot='steel'),
         'stomper':  dict(fr='iron', frd='iron_d', ac='red_d', acl='brass_l', pi='steel_l', foot='iron_d'),
         'strider':  dict(fr='brass', frd='brass_d', ac='copper', acl='brass_l', pi='steel', foot='brass')}[style]
    def fn(F, Pb, Pc):
        P = {}
        for s in SIDES:
            u, l, f = 'cyber@leg_upper_%s#2' % s, 'cybershin@leg_lower_%s#2' % s, 'cyberfoot@foot_%s#2' % s
            P[u] = {}; P[l] = {}; P[f] = {}
            def put(n, x, y, z, c): P[n][(x, y, z)] = c
            def bounds(part):
                v = Pb[part]; return (min(p[0] for p in v), max(p[0] for p in v), min(p[1] for p in v), max(p[1] for p in v), min(p[2] for p in v), max(p[2] for p in v))
            for seg, n in (('leg_upper', u), ('leg_lower', l)):
                x0, x1, y0, y1, z0, z1 = bounds(seg + '_' + s)
                P[seg + '_' + s] = {(x0, y0, z1): M['frd'], (x1, y1, z1): M['frd']}      # the hidden joint voxels
                FX0, FX1, FY0, FY1, ZB, ZT = 2 * x0, 2 * x1 + 1, 2 * y0, 2 * y1 + 1, 2 * z0, 2 * z1 + 1
                cx, cy = (FX0 + FX1 + 1) / 2.0, (FY0 + FY1 + 1) / 2.0; hw = (FX1 - FX0 + 1) / 2.0
                def fill(test, col, zr):
                    for x in range(FX0 - 4, FX1 + 5):
                        for y in range(FY0 - 5, FY1 + 5):
                            for z in zr:
                                if test(x + 0.5, y + 0.5, z + 0.5): put(n, x, y, z, col(x, y, z) if callable(col) else col)
                # the socket housing at the top, as wide as the flesh leg plus one, corners cut
                fill(lambda x, y, z: FX0 - 1 <= x - 0.5 <= FX1 + 1 and FY0 - 1 <= y - 0.5 <= FY1 + 1 and not ((x < FX0 + 0.5 or x > FX1 + 0.5) and (y < FY0 + 0.5 or y > FY1 + 0.5)),
                     lambda x, y, z: M['ac'] if z == ZT - 2 else M['frd'], range(ZT - 2, ZT + 2))
                if style == 'stomper':   # heavy: the leg's whole volume in riveted plate, a size bigger
                    fill(lambda x, y, z: FX0 - 1 <= x - 0.5 <= FX1 + 1 and FY0 - 1 <= y - 0.5 <= FY1 + 1,
                         lambda x, y, z: M['frd'] if (z - ZB) % 6 == 0 else (M['acl'] if (z - ZB) % 6 == 1 and (x + y) % 4 == 0 else M['fr']), range(ZB + 1, ZT - 2))
                    if seg == 'leg_upper':                 # the knee cap
                        fill(lambda x, y, z: abs(x - cx) < hw * 0.7 and FY0 - 3 <= y - 0.5 <= FY0 - 2, M['frd'], range(ZB, ZB + 6))
                    else:                                  # the hydraulic ram down the front of the shin, red hoses
                        rc_ = lambda r: (lambda x, y, z: (x - cx) ** 2 + (y - (FY0 - 2.5)) ** 2 <= r * r)
                        fill(rc_(2.2), M['frd'], range((ZB + ZT) // 2, ZT - 3)); fill(rc_(1.2), M['pi'], range(ZB + 3, (ZB + ZT) // 2))
                        fill(rc_(2.4), 'brass', ((ZB + ZT) // 2,))
                        for side in (-1, 1):
                            for z in range(ZB + 4, ZT - 3): put(n, int(cx + side * (hw + 1.5)) - (1 if side < 0 else 0), int(cy), z, 'hose' if z % 6 else 'hose_d')
                    continue
                k = 1.0 if style == 'sprinter' else 1.3
                ky = max(1.6, (FY1 - FY0 + 1) / 2.0 * 0.5)
                for yc in (cy - ky, cy + ky):              # struts, front and back
                    fill(lambda x, y, z, yc=yc: abs(x - cx) < k and abs(y - yc) < k, M['fr'], range(ZB + 4, ZT - 2))
                fill(lambda x, y, z: (x - cx) ** 2 + (y - cy) ** 2 <= 1.0, M['frd'], range(ZB + 4, ZT - 2))   # a core rod
                for z in range(ZB + 7, ZT - 4, 7):         # clamps
                    fill(lambda x, y, z_: abs(x - cx) < 1.8 and abs(y - cy) < ky + 1.6, M['ac'], (z,))
                if seg == 'leg_upper':                     # the knee: a drum, its axle across
                    er = min(3.2, hw * 0.7); ez = ZB + 1 + er
                    fill(lambda x, y, z: (y - cy) ** 2 + (z - ez) ** 2 <= er * er and abs(x - cx) < max(2.5, hw * 0.75),
                         lambda x, y, z: M['acl'] if abs(x + 0.5 - cx) > max(2.5, hw * 0.75) - 1 else M['frd'], range(ZB, ZB + 8))
                    if style == 'strider':                 # the gyroscope: two crossed rings round the knee
                        for a in range(40):
                            t = a * math.pi / 20; R = er + 2
                            put(n, int(cx + R * math.cos(t)), int(cy), int(ez + R * math.sin(t)), 'brass_l')
                            put(n, int(cx), int(cy + R * math.cos(t)), int(ez + R * math.sin(t)), 'copper')
                        put(n, int(cx), int(cy - er - 2), int(ez), 'steel_l')
                else:                                      # the ankle collar
                    fill(lambda x, y, z: abs(x - cx) < hw * 0.8 and abs(y - cy) < hw * 0.8, M['frd'], range(ZB, ZB + 3))
                    if style == 'sprinter':                # the coil spring and piston behind the knee, down the calf
                        yb = FY1 + 1
                        for z in range(ZT - 14, ZT - 2):
                            for x in range(int(cx) - 2, int(cx) + 2):
                                if (z + (x - int(cx))) % 4 < 2: put(n, x, yb + (z % 2), z, 'brass_l')
                        for z in range(ZB + 4, ZT - 14): put(n, int(cx) - 1, yb, z, M['pi']); put(n, int(cx), yb, z, M['pi'])
            # the foot: the flesh foot's volume, shaped per style, mechanical
            base = Pb['foot_' + s]
            hx = [p[0] for p in base]; hy = [p[1] for p in base]; mx = (min(hx) + max(hx)) / 2.0; my = (min(hy) + max(hy)) / 2.0
            P['foot_' + s] = {p: 'black_d' for p in base if abs(p[0] - mx) < 1 and abs(p[1] - my) < 1}
            V = {(2 * x + i, 2 * y + j, 2 * z + k): 1 for (x, y, z) in base for i in (0, 1) for j in (0, 1) for k in (0, 1)}
            X0, X1 = min(p[0] for p in V), max(p[0] for p in V); Y0, Y1 = min(p[1] for p in V), max(p[1] for p in V)
            Z1 = max(p[2] for p in V)
            if style == 'sprinter':
                V = {p: 1 for p in V if X0 < p[0] < X1}; X0 += 1; X1 -= 1
            elif style == 'stomper':
                V = grow(V, 1, zs=range(0, 5))
                for x in range(X0 - 1, X1 + 2):
                    for y in range(Y0 - 3, Y0 - 1):
                        for z in range(0, 4): V[(x, y, z)] = 1                # the wide toe
                X0, X1, Y0 = X0 - 1, X1 + 1, Y0 - 3
            for (x, y, z) in V:
                c = M['foot']
                if z == 0: c = 'rubber' if style == 'stomper' else M['frd']    # the sole
                elif z >= Z1 - 1: c = M['frd']
                elif y <= Y0 + 1 and (x - X0) % 3 == 2: c = M['frd']           # toe seams
                elif z == 3 and (x + y) % 3 == 0: c = M['acl']
                put(f, x, y, z, c)
            if style == 'strider':                         # three claws at the toe
                for x in (X0 + 1, (X0 + X1) // 2, X1 - 1):
                    put(f, x, Y0 - 1, 1, 'brass_l'); put(f, x, Y0 - 2, 0, 'steel_l')
        return P
    return fn
def spring_heels(style):
    """spring heels (cybernetic, the heels slot: they bolt onto whatever foot is there - flesh, boot or cyber foot - so
    they are worn with boots and cyber legs). A cage behind each heel standing a little out from the foot, its spring
    inside, a strap round the ankle. Finer voxels (#2) riding on the feet. Styles:
      jumper    - jumper's heels (skill: double jump): an iron cage, a long open copper coil;
      pouncer   - pouncer's heels (skill: charged jump - hold to crouch and wind the spring, release to leap high; fall
                  damage much reduced): steel, a tight-wound spring held by a brass catch, a ratchet wheel;
      feather   - featherfall heels (passive: no fall damage): brass plates with a pleated leather bellows damper and a
                  little valve between them"""
    M = {'jumper': ('iron', 'iron_d', 'copper', 'leather_d'), 'pouncer': ('steel', 'steel_d', 'steel_l', 'black_d'),
         'feather': ('brass', 'brass_d', 'leather', 'leather_d')}[style]
    fr, frd, spring, strap = M
    def fn(F, Pb, Pc):
        P = {}
        for s in SIDES:
            n = 'heels@foot_%s#2' % s; V = P.setdefault(n, {})
            base = Pb['foot_' + s]
            X0, X1 = 2 * min(p[0] for p in base), 2 * max(p[0] for p in base) + 1
            Y1 = 2 * max(p[1] for p in base) + 1; Z1 = 2 * max(p[2] for p in base) + 1
            cx = (X0 + X1) // 2; yb = Y1 + 3                       # the cage's centre line, behind the heel
            top = min(Z1 + 1, 12)
            for z in range(0, top + 1):                           # the cage's side rods, a plate at top and bottom
                for x in (cx - 3, cx + 2): V[(x, yb, z)] = frd
            for z in (0, top):
                for x in range(cx - 3, cx + 3):
                    for y in range(Y1 + 1, yb + 2): V[(x, y, z)] = fr
            for z in range(1, top):                               # the spring inside
                if style == 'jumper':
                    k = z % 4
                    for (dx, dy) in (((-2, 0), (-1, -1)), ((0, -1), (1, 0)), ((1, 1), (0, 1)), ((-1, 1), (-2, 1)))[k]:
                        V[(cx + dx, yb + dy, z)] = spring
                elif style == 'pouncer':
                    if z < top // 2 + 1:
                        for dx in range(-2, 2):
                            for dy in (-1, 0, 1):
                                if (abs(dy) == 1 or dx in (-2, 1)) and (z + dx) % 2 == 0: V[(cx + dx, yb + dy, z)] = spring
                    else: V[(cx - 1, yb, z)] = fr; V[(cx, yb, z)] = fr                 # the rod up to the catch
                else:   # feather: the pleated bellows
                    for dx in range(-2, 2):
                        for dy in (-1, 0, 1): V[(cx + dx, yb + dy, z)] = spring if z % 2 else strap
            if style == 'pouncer':                                # the brass catch and a ratchet wheel on the outer side
                for z in range(top // 2 + 1, top // 2 + 4): V[(cx - 4, yb, z)] = 'brass'
                V[(cx - 4, yb - 1, top // 2 + 3)] = 'brass_l'
                o = 1 if s == 'l' else -1; wx = (X1 + 1) if o > 0 else (X0 - 1)
                for dy in range(-2, 3):
                    for dz in range(-2, 3):
                        if 1 <= dy * dy + dz * dz <= 5: V[(wx, Y1 - 1 + dy, 4 + dz)] = 'brass_l' if (dy + dz) % 2 else 'brass_d'
            if style == 'feather':
                V[(cx - 4, yb, top // 2)] = 'brass_l'; V[(cx - 5, yb, top // 2)] = 'red'      # the valve
            for x in range(X0 - 2, X1 + 3):                       # the strap round the ankle
                for y in range(Y1 - 5, Y1 + 3):
                    if X0 - 2 < x < X1 + 2 and y < Y1 + 2: continue
                    V[(x, y, top)] = strap
            V[(X0 - 2 if s == 'r' else X1 + 2, Y1 - 4, top)] = 'brass_l'                      # its buckle
        return P
    return fn
def auto_arm(head):
    """an automated back arm (cybernetic, the back slot): it works on its own in a fight. A riveted mount between the
    shoulder blades strapped over both shoulders, a slim jointed arm rising behind the left shoulder and reaching
    forward over it, and the arm's head. The mount and arm are the same for every head. Finer voxels (#2) on the torso.
    Heads:
      mender - the welder's arm (repairs your drones and sentries by itself): a welding torch with a blue flame, sparks
               and a small dark visor, a gas hose down the arm to a brass bottle on the mount;
      medic  - the mist sprayer arm (heals the most hurt ally near you by itself): a flared copper nozzle puffing green
               mist, fed from a tonic bottle on the mount;
      cleanser - the douser arm (clears burning and poison off you by itself): a brass shower rose spraying water, fed
               from a copper tank on the mount;
      gunloader  - the cartridge wheel (reloads your guns by itself): a turning brass drum with rounds round its rim, a
                   box of rounds on the mount;
      boltloader - the bolt crank (winds your crossbow by itself): a big brass gear and crank handle, a box of bolts;
      stinger - the scorpion tail (stabs the nearest enemy by itself, poisoning it): a curl of riveted brass segments,
                each a little smaller, a venom bulb and a long steel needle dripping green, fed from a venom flask;
      pepperbox - the gun arm (fires quick, light shots at the nearest enemy by itself): a turning cluster of six short
                  barrels on a brass breech drum, a hammer on top, a box of rounds on the mount"""
    def fn(F, Pb, Pc):
        P = {}; n = 'autoarm@torso#2'; V = P.setdefault(n, {})
        top, TW, TD, cx = F['top'], F['TW'], F['TD'], F['cx']
        fr, frd, ac, acl = 'steel', 'steel_d', 'brass', 'brass_l'     # one base for every arm: only the head changes
        surf = {}
        for src in (Pb['torso'], Pc['torso']):
            for (x, y, z) in src: surf[(x, z)] = (min(surf.get((x, z), (99, -99))[0], y), max(surf.get((x, z), (99, -99))[1], y))
        def ball(p, r, col):
            x0, y0, z0 = p
            for x in range(int(x0 - r) - 1, int(x0 + r) + 2):
                for y in range(int(y0 - r) - 1, int(y0 + r) + 2):
                    for z in range(int(z0 - r) - 1, int(z0 + r) + 2):
                        if (x + 0.5 - x0) ** 2 + (y + 0.5 - y0) ** 2 + (z + 0.5 - z0) ** 2 <= r * r: V[(x, y, z)] = col(x, y, z) if callable(col) else col
        def rod(a, b, r, cols, band=6):
            L = max(1, int(max(abs(b[k] - a[k]) for k in range(3)) * 2))
            for i in range(L + 1):
                t = i / L; p = tuple(a[k] + (b[k] - a[k]) * t for k in range(3))
                ball(p, r, cols[0] if (i // band) % 2 == 0 else cols[1])
        # the mount: a plate on the back, two straps over the shoulders
        X0, X1 = 2 * cx - 7, 2 * cx + 6; Zt = 2 * top + 1
        backy = 2 * max(surf.get((cx, top - 4), (0, TD - 1))[1], TD - 1) + 2
        for x in range(X0, X1 + 1):
            for z in range(Zt - 16, Zt - 1):
                edge = x in (X0, X1) or z in (Zt - 16, Zt - 2)
                V[(x, backy, z)] = frd if edge else fr
                if edge and (x + z) % 4 == 0: V[(x, backy + 1, z)] = acl
        for sx in (2 * cx - 8, 2 * cx + 6):                   # the straps: up the back, over the shoulder, down the front
            for x in (sx, sx + 1):
                for y in range(-1, backy + 1): V[(x, y, Zt + 1)] = 'leather_d'
                for z in range(Zt - 14, Zt + 1):
                    fy = 2 * surf.get((x // 2, z // 2), (0, 0))[0] - 1
                    V[(x, fy, z)] = 'leather' if z % 7 else 'brass'
        # the arm: from the mount, up behind the left shoulder, forward over it
        ax = 2 * TW + 4                                        # out past the left shoulder, clear of the head
        base = (2 * cx + 4, backy + 2, Zt - 6); j1 = (ax, backy + 6, Zt + 20); j2 = (ax + 2, TD, Zt + 36); tool = (ax, -10, Zt + 26)
        ball(base, 3.8, ac)
        rod(base, j1, 2.3, (fr, frd)); ball(j1, 3.2, ac)
        rod(j1, j2, 2.1, (fr, frd)); ball(j2, 2.9, ac)
        rod(j2, tool, 1.9, (fr, frd)); ball(tool, 2.6, acl)
        for i in range(2, 12):                                # a piston along the first segment
            t = i / 14; p = tuple(base[k] + (j1[k] - base[k]) * t for k in range(3))
            V[(int(p[0]) + 3, int(p[1]) + 1, int(p[2]))] = V[(int(p[0]) + 3, int(p[1]) + 2, int(p[2]))] = 'steel_l' if i < 7 else 'copper'
        tx, ty, tz = tool
        if head == 'mender':
            for k in range(1, 9):                             # the torch, forward and down
                ball((tx, ty - k, tz - k * 0.6), 1.5 if k < 6 else 1.0, 'brass' if k < 6 else 'copper')
            ex, ey, ez = tx, ty - 10, tz - 6
            V[(ex, ey, ez)] = 'arc'; V[(ex, ey - 1, ez - 1)] = 'arc'; V[(ex, ey - 1, ez)] = 'glass_l'; V[(ex, ey - 2, ez - 1)] = 'arc_d'
            for (dx, dy, dz) in ((2, -2, -2), (-2, -3, -1), (1, -4, -3), (-1, -1, -4), (3, -3, 0)):
                V[(ex + dx, ey + dy, ez + dz)] = 'glow' if (dx + dz) % 2 else 'gilt'   # sparks
            for x in range(tx - 3, tx + 4):                   # the little visor over it
                for z in range(tz - 2, tz + 2): V[(x, ty - 5, z)] = 'black' if abs(x - tx) < 3 else frd
        def feed(body, body_d, cap):
            """a bottle on the mount feeding the head, its hose up the arm"""
            by, bz = backy + 2, Zt - 12
            for z in range(bz, bz + 9): ball((2 * cx - 3, by + 1, z), 2.2, body if z % 4 else body_d)
            V[(2 * cx - 3, by + 1, bz + 10)] = cap; V[(2 * cx - 2, by + 1, bz + 10)] = cap
            hose = [(2 * cx - 3, by + 2, bz + 10), (2 * cx + 2, by + 4, Zt + 2), j1, (j1[0] + 1, (j1[1] + j2[1]) // 2, j2[2] - 2), j2, (tx + 2, ty + 2, tz)]
            for a, b in zip(hose, hose[1:]):
                L = int(max(abs(b[k] - a[k]) for k in range(3))) + 1
                for i in range(L + 1):
                    t = i / L; V[tuple(int(a[k] + (b[k] - a[k]) * t) + (2 if k == 0 else 0) for k in range(3))] = 'rubber'
        if head == 'mender': feed('brass', 'brass_d', 'red')               # the gas bottle, its red valve
        if head == 'medic':                                   # the mist sprayer: a copper nozzle flaring forward, a green mist
            for k in range(1, 9):
                r = 1.3 + (k - 1) * 0.28 if k > 3 else 1.6
                for x in range(int(tx - r) - 1, int(tx + r) + 2):
                    for z in range(int(tz - r) - 1, int(tz + r) + 2):
                        q = ((x + 0.5 - tx) ** 2 + (z + 0.5 - tz) ** 2) ** 0.5
                        if q <= r and (k <= 3 or q > r - 1.1 or k == 8):
                            V[(x, ty - k, z)] = ('copper_d' if k == 8 and q < r - 1 else ('brass' if k in (4, 8) else 'copper'))
            for (dx, dy, dz) in ((0, -10, 0), (1, -11, 1), (-1, -11, -1), (2, -12, 0), (-2, -12, 1), (0, -13, -1), (1, -13, 2), (-1, -14, 0), (3, -14, -1)):
                V[(tx + dx, ty + dy, tz + dz)] = 'potion' if (dx + dz) % 2 == 0 else 'glass_l'
            feed('potion', 'glass', 'brass_l')                # a green tonic bottle
        if head == 'cleanser':                                # the douser: a brass shower rose on a neck, water falling from it
            for k in range(1, 5): ball((tx, ty - k, tz - k * 0.5), 1.3, 'brass')
            rx, ry, rz = tx, ty - 6, tz - 3
            for x in range(rx - 4, rx + 5):
                for z in range(rz - 4, rz + 5):
                    q = ((x - rx) ** 2 + (z - rz) ** 2) ** 0.5
                    if q <= 4.3:
                        V[(x, ry, z)] = 'brass_d' if q > 3.4 else ('black_d' if (x + z) % 2 == 0 else 'brass_l')   # the holes
                        if q <= 3.2: V[(x, ry + 1, z)] = 'brass'
            for (dx, dy, dz) in ((-2, -2, -5), (1, -3, -6), (3, -2, -7), (-1, -4, -8), (2, -4, -9), (0, -2, -4), (-3, -3, -7), (1, -1, -10)):
                V[(rx + dx, ry + dy, rz + dz)] = 'glass_l' if (dx + dz) % 2 else 'glass'                     # the spray
            feed('copper', 'copper_d', 'glass_l')             # the water tank, a glass level cap
        def crate(fill):
            """a small wooden ammunition box on the mount, brass-cornered, its contents showing at the top"""
            bx0, by0, bz0 = 2 * cx - 7, backy + 1, Zt - 14
            for x in range(bx0, bx0 + 8):
                for y in range(by0, by0 + 5):
                    for z in range(bz0, bz0 + 8):
                        corner = (x in (bx0, bx0 + 7)) + (y in (by0, by0 + 4)) + (z in (bz0, bz0 + 7)) >= 2
                        V[(x, y, z)] = 'brass' if corner else ('wood_d' if (z - bz0) % 4 == 0 else 'wood')
            for x in range(bx0 + 1, bx0 + 7):
                for y in range(by0 + 1, by0 + 4): fill(x, y, bz0 + 8)
        if head == 'gunloader':                               # the cartridge wheel: a brass drum turning across, rounds round its rim
            wx, wy, wz = tx, ty - 4, tz - 2
            for x in range(wx - 2, wx + 3):
                for y in range(wy - 6, wy + 7):
                    for z in range(wz - 6, wz + 7):
                        q = ((y - wy) ** 2 + (z - wz) ** 2) ** 0.5
                        if q <= 4.4: V[(x, y, z)] = 'steel_l' if q < 1.2 else ('brass_d' if abs(x - wx) == 2 else 'brass')
            for k in range(10):                               # ten cartridges standing out of the rim
                a = k * math.pi / 5; cy_, cz_ = math.cos(a), math.sin(a)
                for r in (5, 6):
                    V[(wx, int(round(wy + cy_ * r)), int(round(wz + cz_ * r)))] = 'brass_l' if r == 5 else 'copper'
            for y in range(ty - 3, ty + 1): V[(tx, y, tz - 1)] = frd                       # the hub's axle bracket
            crate(lambda x, y, z: V.__setitem__((x, y, z), 'brass_l' if (x + y) % 2 else 'copper'))   # rounds in the box
        if head == 'boltloader':                              # the bolt crank: a big gear facing forward, a crank handle
            gx, gy, gz = tx, ty - 3, tz - 2
            for x in range(gx - 6, gx + 7):
                for z in range(gz - 6, gz + 7):
                    q = ((x - gx) ** 2 + (z - gz) ** 2) ** 0.5
                    if q <= 4.2 or (q <= 5.4 and (math.atan2(z - gz, x - gx) * 12 / math.pi) % 2 < 1):
                        V[(x, gy, z)] = 'steel_l' if q < 1.3 else ('brass_l' if q > 4.2 else 'brass')
                        if q <= 4.2: V[(x, gy + 1, z)] = 'brass_d'
            for y in range(gy - 4, gy): V[(gx, y, gz)] = 'steel'                            # the shaft out of the gear
            for z in range(gz - 4, gz + 1): V[(gx, gy - 4, z)] = 'steel'                    # the crank's arm
            V[(gx, gy - 5, gz - 4)] = 'wood_d'; V[(gx, gy - 6, gz - 4)] = 'wood_d'          # and its wooden grip
            crate(lambda x, y, z: [V.__setitem__((x, y, z + k), 'ash' if k < 2 else ('red' if (x + y) % 2 else 'canvas')) for k in range(4)] if (x + y) % 2 == 0 else None)   # bolts standing in the box
        if head == 'stinger':                                 # the scorpion tail: segments curling up and over, then a needle
            segs = [(0, -1, 2, 3.4), (0, -4, 6, 3.2), (0, -8, 8, 3.0), (0, -13, 9, 2.8), (0, -17, 7, 2.6), (0, -20, 4, 2.4), (0, -22, 0, 2.2)]
            for i, (dx, dy, dz, r) in enumerate(segs):        # overlapping plates: a dark ring where each meets the next
                c = (tx + dx, ty + dy, tz + dz)
                if i: rod(((tx + segs[i - 1][0]), ty + segs[i - 1][1], tz + segs[i - 1][2]), c, r - 1.0, ('steel_d', 'steel_d'))
                ball(c, r, lambda x, y, z, c=c, r=r: 'brass_l' if (z - c[2]) > r - 1.0 else ('brass' if i % 2 == 0 else 'brass_d'))
                for k in (0, 1): V[(int(c[0]), int(c[1]), int(c[2] + r - 0.5) + 1 + k)] = 'steel_l' if k else 'steel'   # a spine spike on each
            bx, by, bz = tx, ty - 24, tz - 2                  # the venom bulb: brass ribs over green glass
            ball((bx, by, bz), 2.8, lambda x, y, z: 'brass_d' if (y - by) % 2 == 0 else 'potion')
            rod((bx, by - 2, bz - 2), (bx, by - 6, bz - 7), 1.3, ('steel', 'steel'))   # the needle, thick at the root, curving down and back
            rod((bx, by - 6, bz - 7), (bx, by - 8, bz - 12), 0.8, ('steel_l', 'steel_l'))
            V[(bx, by - 8, bz - 13)] = 'potion'; V[(bx, by - 8, bz - 15)] = 'potion'
            feed('potion', 'glass', 'brass_d')                # the venom flask
        if head == 'pepperbox':                               # six barrels round an axis pointing forward
            gx, gz = tx, tz - 1; y0 = ty - 2
            for y in range(y0 - 4, y0 + 1):                   # the breech drum
                for x in range(gx - 4, gx + 5):
                    for z in range(gz - 4, gz + 5):
                        q = ((x - gx) ** 2 + (z - gz) ** 2) ** 0.5
                        if q <= 4.2: V[(x, y, z)] = 'brass_d' if y in (y0, y0 - 4) or q > 3.4 else 'brass'
            for k in range(6):                                # the barrels, each a hollow ring, dark at the muzzle
                a = k * math.pi / 3 + math.pi / 6; bx, bz = gx + 2.4 * math.cos(a), gz + 2.4 * math.sin(a)
                for y in range(y0 - 14, y0 - 4):
                    for x in range(int(bx) - 2, int(bx) + 3):
                        for z in range(int(bz) - 2, int(bz) + 3):
                            q = ((x + 0.5 - bx) ** 2 + (z + 0.5 - bz) ** 2) ** 0.5
                            if q <= 1.5: V[(x, y, z)] = 'black_d' if (y == y0 - 14 and q < 0.8) else ('steel_l' if y == y0 - 14 else 'steel_d' if (y - y0) % 5 == 0 else 'steel')
            for y in (y0 - 9, y0 - 13):                        # brass bands holding the cluster
                for x in range(gx - 4, gx + 5):
                    for z in range(gz - 4, gz + 5):
                        q = ((x - gx) ** 2 + (z - gz) ** 2) ** 0.5
                        if 3.4 < q <= 4.4: V[(x, y, z)] = 'brass_l'
            for y in range(y0 - 2, y0 + 2): V[(gx, y, gz + 5)] = 'steel'                     # the hammer
            V[(gx, y0 + 2, gz + 5)] = V[(gx, y0 + 2, gz + 6)] = 'steel_l'
            V[(gx, y0 - 14, gz)] = 'glow'                                                     # a muzzle flash in one bore
            crate(lambda x, y, z: V.__setitem__((x, y, z), 'brass_l' if (x + y) % 2 else 'copper'))
        return P
    return fn
def grafted_torso(weight):
    """a grafted torso (cybernetic, the chest slot like chest armour): metal set into the flesh, not a shell - skin shows
    between the plates and round their scarred edges. It repaints the body's own torso, so it fits every body. Weights:
      light  - the patchwork graft: an iron plate over the heart, iron vertebrae down the spine;
      medium - the ribcage graft: steel ribs along both sides with skin between them, brass collarbones, the heart
               plate with a gauge, a broader spine;
      heavy  - the ironbound graft: blackened plates over chest, belly and back, skin only along the breastbone, round
               the navel, between the shoulder blades and between the belly plates; pistons at the flanks"""
    mat, mat_d, trim = {'light': ('iron', 'iron_d', 'iron_l'), 'medium': ('steel', 'steel_d', 'brass'), 'heavy': ('black', 'black_d', 'steel_l')}[weight]
    def fn(F, Pb, Pc):
        T = Pb['torso']; top, hip = F['top'], F['hip']
        xs = [p[0] for p in T]; x0, x1 = min(xs), max(xs)
        ext = {}
        for (x, y, z) in T:
            e = ext.setdefault((x, z), [99, -99]); e[0] = min(e[0], y); e[1] = max(e[1], y)
        zs = [p[2] for p in T]; zb, zt = min(zs), max(zs)
        def metal(x, y, z):
            u = (x - x0) / max(1, x1 - x0); h = (z - zb) / max(1, zt - zb)
            fy, by = ext[(x, z)]; front, back = y == fy, y == by; side = not front and not back
            if weight == 'light':
                if front and u > 0.56 and 0.52 < h < 0.88: return mat if (z - zb) % 5 else mat_d
                if back and abs(u - 0.5) < 0.13 and 0.15 < h < 0.95: return mat if (z - zb) % 3 else None   # vertebrae
                return None
            if weight == 'medium':
                if front and u > 0.54 and 0.5 < h < 0.86: return mat if (z - zb) % 5 else mat_d
                if front and h >= 0.88 and abs(u - 0.5) > 0.1: return trim                               # collarbones
                if (side or u < 0.12 or u > 0.88) and 0.3 < h < 0.8 and (z - zb) % 3 != 2: return mat         # ribs
                if back and abs(u - 0.5) < 0.22 and 0.12 < h < 0.95: return mat if (z - zb) % 3 else mat_d
                return None
            # heavy
            if front:
                if abs(u - 0.5) < 0.07 and h > 0.3: return None                                           # the breastbone
                if h < 0.14 and abs(u - 0.5) < 0.2: return None                                           # the navel
                if h < 0.5 and (z - zb) % 4 == 3: return None                                             # between belly plates
                return mat_d if (z - zb) % 8 == 0 or abs(u - 0.5) < 0.12 else mat
            if back:
                if h > 0.68 and abs(u - 0.5) < 0.18: return None                                          # between the shoulder blades
                return mat_d if (z - zb) % 6 == 0 else mat
            return mat if (z - zb) % 3 != 2 else None
        P = {'torso': {}}; V = P['torso']; M = {}
        for p, c in T.items():
            m = metal(*p); M[p] = m is not None; V[p] = m if m else c
        for (x, y, z), c in T.items():                              # the scarred flesh round each graft
            if M[(x, y, z)]: continue
            up, dn = M.get((x, y, z + 1)), M.get((x, y, z - 1))
            beside = M.get((x + 1, y, z)) or M.get((x - 1, y, z))
            if (beside or up or dn) and not (up and dn) and (x, z) in ext and y in ext[(x, z)]:   # skin between ribs stays skin
                V[(x, y, z)] = 'scar'
        n = 'graft@torso#2'; G = P.setdefault(n, {})
        for (x, y, z) in T:                                         # rivets on the plates' edges, standing proud
            if not M[(x, y, z)] or (x + z) % 3: continue
            edge = any(not M.get(q, True) for q in ((x + 1, y, z), (x - 1, y, z), (x, y, z + 1), (x, y, z - 1)))
            if not edge: continue
            fy, by = ext[(x, z)]
            if y == fy: G[(2 * x, 2 * y - 1, 2 * z + 1)] = trim if weight != 'light' else 'brass_l'
            elif y == by: G[(2 * x + 1, 2 * y + 2, 2 * z + 1)] = trim if weight != 'light' else 'brass_l'
        if weight == 'medium':                                      # a gauge on the heart plate
            gx = round(x0 + (x1 - x0) * 0.72); gz = round(zb + (zt - zb) * 0.7); fy = ext.get((gx, gz), [0, 0])[0]
            for dx in range(-2, 3):
                for dz in range(-2, 3):
                    q = (dx * dx + dz * dz) ** 0.5
                    if q <= 2.4: G[(2 * gx + dx, 2 * fy - 1, 2 * gz + dz)] = 'brass_l' if q > 1.5 else ('red' if (dx, dz) == (0, 1) else 'glass_l')
        if weight == 'heavy':                                       # pistons at the flanks
            for side, X in ((-1, 2 * x0 - 2), (1, 2 * x1 + 3)):
                zmid = (zb + zt)
                for Z in range(2 * zb + 6, zmid + 8):
                    fy = ext.get((x0 + 1 if side < 0 else x1 - 1, Z // 2), [1, 1])[0]
                    for Y in (2 * fy + 6, 2 * fy + 7):
                        G[(X, Y, Z)] = 'steel_l' if Z < zmid - 2 else ('brass' if Z == zmid - 2 else 'black_d')
        return P
    return fn
def mirrored(fn):
    """an item built for one side, mirrored onto the other: across the body's centre, its left and right parts swapped"""
    def m(F, Pb, Pc):
        xs = [p[0] for p in Pb['torso']]; S = min(xs) + max(xs)
        def sw(n):
            out = []
            for tok in n.split('@'):
                core, sep, rest = tok.partition('#')
                if core.endswith('_r'): core = core[:-2] + '_l'
                elif core.endswith('_l'): core = core[:-2] + '_r'
                out.append(core + sep + rest)
            return '@'.join(out)
        return {sw(k): {((2 * S + 1 - x) if '#2' in k else (S - x), y, z): c for (x, y, z), c in v.items()} for k, v in fn(F, Pb, Pc).items()}
    return m
def cyber_arm(style):
    """a cybernetic right arm (cosmetic, no skill; it still grips any weapon), thinner than a flesh arm and openly
    mechanical: a socket housing at the shoulder, two struts and a piston for the upper arm, a drum joint at the elbow,
    twin rods for the forearm, a collar at the wrist and a jointed iron fist. Each base part is replaced by two hidden
    voxels at its top corners (they keep the part's joint where the body's is) inside the joint housings, and the arm is
    built round them in finer voxels (#2) to the body's own arm, so it fits every people. Styles:
      veteran   - iron struts, an exposed brass-collared piston, brass knuckle joints, a leather-strapped socket over a
                  scarred stump;
      clockwork - brass struts, a gear turning on the elbow, a wind-up key in the shoulder, a dial on the forearm;
      ferrin    - blackened steel, a heavy piston down the outer forearm, a glowing vent in the elbow;
      arcane    - a dark frame with thin ivory plates over it and arcane light in the seams and the elbow"""
    M = {'veteran':   dict(fr='iron', frd='iron_d', ac='brass', acl='brass_l', pi='steel_l', ca='rubber', hand='iron'),
         'clockwork': dict(fr='brass', frd='brass_d', ac='copper', acl='brass_l', pi='steel', ca='copper_d', hand='brass'),
         'ferrin':    dict(fr='black', frd='black_d', ac='steel', acl='steel_l', pi='steel_l', ca='hose_d', hand='black'),
         'arcane':    dict(fr='black_d', frd='black', ac='ivory_d', acl='arc', pi='ivory', ca='arc_d', hand='ivory')}[style]
    def fn(F, Pb, Pc):
        s = 'r'; P = {}
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]; AW = F['AW']
        ztop = max(p[2] for p in Pb['arm_upper_' + s])
        FX0, FX1, FY0, FY1 = 2 * x0, 2 * x1 + 1, 2 * ay0, 2 * (ay0 + AW) - 1
        cx, cy = (FX0 + FX1 + 1) / 2.0, (FY0 + FY1 + 1) / 2.0; hw = (FX1 - FX0 + 1) / 2.0
        u, l, h = 'cyber@arm_upper_%s#2' % s, 'cyber@arm_lower_%s#2' % s, 'cyber@hand_%s#2' % s
        P[u] = {}; P[l] = {}; P[h] = {}
        def put(n, x, y, z, c): P[n][(x, y, z)] = c
        def fill(n, test, xr, yr, zr, col):
            for x in xr:
                for y in yr:
                    for z in zr:
                        if test(x + 0.5, y + 0.5, z + 0.5): put(n, x, y, z, col(x, y, z) if callable(col) else col)
        XR = range(FX0 - 3, FX1 + 4); YR = range(FY0 - 3, FY1 + 4)
        def rod(n, xc, yc, r, z0, z1, col, round_=True):
            fill(n, (lambda x, y, z: (x - xc) ** 2 + (y - yc) ** 2 <= r * r) if round_ else (lambda x, y, z: abs(x - xc) < r and abs(y - yc) < r), XR, YR, range(z0, z1 + 1), col)
        def housing(n, zb, zt, col, pad=1):
            """a joint housing as wide as the flesh arm (plus pad), corners cut - it hides the part's two joint voxels"""
            fill(n, lambda x, y, z: not ((x < FX0 - pad + 1.5 or x > FX1 + pad - 0.5) and (y < FY0 - pad + 1.5 or y > FY1 + pad - 0.5)),
                 range(FX0 - pad, FX1 + pad + 1), range(FY0 - pad, FY1 + pad + 1), range(zb, zt + 1), col)
        # the base parts: two voxels at the top corners, the same box centre and top as the flesh arm's
        for seg, top in (('arm_upper', ztop), ('arm_lower', au0 - 1)):
            P[seg + '_' + s] = {(x0, ay0, top): M['frd'], (x1, ay0 + AW - 1, top): M['frd']}
        # ---- the upper arm
        ZT, ZB = 2 * ztop + 1, 2 * au0
        housing(u, ZT - 2, ZT + 1, lambda x, y, z: M['ac'] if z == ZT - 2 else M['frd'])            # the shoulder socket
        rod(u, cx, cy, hw * 0.75, ZT - 4, ZT - 3, M['fr'])                                           # its collar
        ky = max(1.6, hw * 0.55)
        for yc in (cy - ky, cy + ky): rod(u, cx, yc, 1.0, ZB + 4, ZT - 5, M['fr'], False)          # the struts, front and back
        mid = (ZB + ZT) // 2
        rod(u, cx, cy, 1.6, mid, ZT - 5, M['frd']); rod(u, cx, cy, 0.9, ZB + 5, mid - 1, M['pi'])  # the piston and its rod
        rod(u, cx, cy, 1.6, mid, mid, M['ac'])
        for z in range(ZB + 8, ZT - 6, 7):                                                            # clamp bands round the struts
            fill(u, lambda x, y, z_: abs(x - cx) < 1.6 and abs(y - cy) < ky + 1.6 and not (abs(x - cx) < 0.6 and abs(y - cy) < ky - 1.4), XR, YR, (z,), M['ac'])
        er = min(3.2, hw * 0.75); ez = ZB + 1 + er                                                     # the elbow drum, its axle across
        ex = max(2.5, hw * 0.7)
        fill(u, lambda x, y, z: (y - cy) ** 2 + (z - ez) ** 2 <= er * er and abs(x - cx) < ex, XR, YR, range(ZB + 1, ZB + 8),
             lambda x, y, z: M['ac'] if abs(x + 0.5 - cx) > ex - 1 else M['frd'])
        for z in range(ZB + 4, ZB + 6): put(u, int(cx - ex) - 1, int(cy), z, M['acl']); put(u, int(cx + ex), int(cy), z, M['acl'])   # axle ends
        # ---- the forearm
        ZT2, ZB2 = 2 * au0 - 1, 2 * al0
        housing(l, ZT2 - 2, ZT2 + 1, lambda x, y, z: M['ac'] if z == ZT2 - 2 else M['frd'], pad=1)  # the elbow socket
        kx = max(1.6, hw * 0.5)
        for xc in (cx - kx, cx + kx): rod(l, xc, cy, 1.0, ZB2 + 3, ZT2 - 3, M['fr'], False)        # twin rods
        rod(l, cx, cy, 1.3, ZB2 + 3, ZT2 - 3, M['ca'])                                                # a cable bundle between them
        for z in (ZB2 + 4, (ZB2 + ZT2) // 2):
            fill(l, lambda x, y, z_: abs(x - cx) < kx + 1.6 and abs(y - cy) < 1.6, XR, YR, (z, z + 1), M['ac'])
        fill(l, lambda x, y, z: abs(x - cx) < hw * 0.8 and abs(y - cy) < hw * 0.8, XR, YR, range(ZB2, ZB2 + 3),   # the wrist collar
             lambda x, y, z: M['acl'] if z == ZB2 + 1 and (x + y) % 3 == 0 and style != 'arcane' else M['frd'])
        # ---- the hand: the fist kept to its grip, as jointed finger blocks with gaps, knuckle joints, a back plate
        base = Pb['hand_' + s]
        hx = [p[0] for p in base]; hy = [p[1] for p in base]; mx = (min(hx) + max(hx)) / 2.0; my = (min(hy) + max(hy)) / 2.0
        P['hand_' + s] = {p: 'black_d' for p in base if abs(p[0] - mx) < 1 and abs(p[1] - my) < 1}   # a hidden core, the joint kept
        V = {(2 * x + i, 2 * y + j, 2 * z + k): 1 for (x, y, z) in base for i in (0, 1) for j in (0, 1) for k in (0, 1)}
        X0, X1 = min(p[0] for p in V), max(p[0] for p in V); Y0, Y1 = min(p[1] for p in V), max(p[1] for p in V)
        Z0, Z1 = min(p[2] for p in V), max(p[2] for p in V)
        V = {p: 1 for p in V if X0 < p[0] < X1 and Y0 < p[1] < Y1}               # a size slimmer than the flesh hand
        X0, X1, Y0, Y1 = X0 + 1, X1 - 1, Y0 + 1, Y1 - 1
        for (x, y, z) in V:
            fx = (x - X0) % 3
            if y == Y0 and fx == 2 and z < Z1 - 2: continue                         # gaps between the fingers
            if z == Z0 and fx == 2: continue
            c = M['hand']
            if (z - Z0) in (1, 4) and y <= Y0 + 1: c = M['acl'] if style != 'arcane' else 'black_d'   # knuckle joints
            if z >= Z1 - 1: c = M['frd']
            if y == Y1 and z < Z1 - 1 and fx == 1: c = M['frd']                     # tendons down the back
            if style == 'arcane' and (z - Z0) % 3 == 0: c = 'black_d'
            put(h, x, y, z, c)
        # ---- each style's own pieces
        if style == 'veteran':
            housing(u, ZT + 1, ZT + 1, lambda x, y, z: 'scar_d' if (x + y) % 3 == 0 else 'scar', pad=2)      # the scarred stump
            housing(u, ZT - 1, ZT - 1, lambda x, y, z: 'leather_d' if (x + y) % 5 else 'brass_l', pad=2)    # the strap
            for z in range(ZB + 9, ZT - 6, 7):
                put(u, int(cx) - 2, int(cy - ky) - 1, z, 'brass_l'); put(u, int(cx) + 1, int(cy + ky) + 1, z, 'brass_l')
            for z in range(ZB2 + 5, ZT2 - 4): put(l, int(cx - kx) - 1, int(cy) + 1, z, 'rubber')      # a hose down the outside
        elif style == 'clockwork':
            gx = int(cx - ex) - 2                                                    # a gear on the outer face of the elbow
            for dy in range(-5, 6):
                for dz in range(-5, 6):
                    d = (dy * dy + dz * dz) ** 0.5
                    if d <= 1: c = 'steel_l'
                    elif d <= 3.4: c = 'brass_l' if (dy + dz) % 3 else 'brass_d'
                    elif d <= 4.6 and (math.atan2(dz, dy) * 9 / math.pi) % 2 < 1: c = 'copper'
                    else: continue
                    put(u, gx, int(cy) + dy, int(ez) + dz, c)
            put(u, gx + 1, int(cy), int(ez), 'steel')
            kz = ZT - 3                                                               # the wind-up key out of the back
            for y in range(FY1 + 2, FY1 + 5): put(u, int(cx), y, kz, 'steel')
            for dx in range(-3, 4):
                for dz in range(-3, 4):
                    if 1.8 <= (dx * dx + dz * dz) ** 0.5 <= 3.2: put(u, int(cx) + dx, FY1 + 5, kz + dz, 'brass_l')
            dz0 = (ZB2 + ZT2) // 2 + 4                                               # a dial on the front of the forearm
            for dx in range(-2, 3):
                for dz in range(-2, 3):
                    d = (dx * dx + dz * dz) ** 0.5
                    if d <= 2.5: put(l, int(cx) + dx, int(cy) - 2, dz0 + dz, 'brass_l' if d > 1.6 else ('black_d' if (dx, dz) in ((0, 0), (0, 1)) else 'ivory'))
        elif style == 'ferrin':
            for z in range(ZB2 + 3, ZT2 - 2):                                       # the heavy piston down the outer forearm
                hous = z > (ZB2 + ZT2) // 2
                rod(l, cx - kx - 2.2, cy, 1.6 if hous else 0.9, z, z, (M['frd'] if (z - ZB2) % 4 else 'steel') if hous else 'steel_l')
            rod(l, cx - kx - 2.2, cy, 1.8, (ZB2 + ZT2) // 2 + 1, (ZB2 + ZT2) // 2 + 1, 'steel')
            for z in range(ZB + 2, ZB + 7):                                          # the glowing vent at the back of the elbow
                for x in range(int(cx) - 1, int(cx) + 1): put(u, x, int(cy + er) + (1 if z % 2 else 0), z, 'glow' if z % 2 else 'black_d')
            put(l, int(cx), int(cy - hw * 0.8) - 1, ZB2 + 1, 'red')
            rod(u, cx - 2.2, cy, 0.8, mid, ZT - 5, 'hose')                          # a feed hose to the shoulder
        else:   # arcane
            for z in range(ZB + 8, ZT - 4):                                          # thin ivory plates on the outer face
                if (z - ZB) % 6 == 0: c = 'arc'
                else: c = 'ivory' if (z - ZB) % 6 != 5 else 'ivory_d'
                for y in range(int(cy - ky) - 1, int(cy + ky) + 1): put(u, int(cx) - 3, y, z, c)
            for z in range(ZB2 + 6, ZT2 - 3):
                c = 'arc' if (z - ZB2) % 6 == 0 else 'ivory'
                for x in range(int(cx - kx) - 1, int(cx + kx) + 1): put(l, x, int(cy) - 2, z, c)
            rod(u, cx, cy, 0.9, int(ez) - 1, int(ez) + 1, 'arc')                    # light in the elbow
            for (y, z) in ((int(cy - er) - 1, int(ez)), (int(cy + er), int(ez))): put(u, int(cx), y, z, 'arc')
        return P
    return fn
def colossus_gauntlets(F, Pb, Pc):
    """the colossus arms as gauntlets only (the Vi reference): huge plated forearms and fists from the elbow down, blued
    steel panels in brass frames, a glowing gem at the wrist, segmented fingers; the upper arm and sleeve stay"""
    P = {}; AW = F['AW']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]; o = out_side(F, s)
        X0, X1, Y0, Y1 = x0 - 3, x1 + 3, ay0 - 3, ay0 + AW + 2
        def plate(x, y, z, zb, zt):
            edge = x in (X0, X1) or y in (Y0, Y1)
            if z in (zb, zt) or (edge and (z - zb) % 4 == 0): return 'brass'
            if y == Y0 and abs(x - (X0 + X1) / 2) < 2: return 'brass_l'
            return 'blued' if not edge or (x + z) % 5 else 'blued_d'
        box(P, 'arm_lower_' + s, X0, X1, Y0, Y1, al0, au0 - 1, lambda x, y, z: plate(x, y, z, al0, au0 - 1), bev=2)
        gx = X1 + 1 if o > 0 else X0 - 1         # the gem on the outer side of the wrist
        for y in range(ay0, ay0 + 3):
            for z in range(al0 + 2, al0 + 5): P['arm_lower_' + s][(gx, y, z)] = 'arc' if (y - ay0, z - al0) in ((1, 3), (1, 2)) else 'brass'
        hz0 = h0 - 4
        box(P, 'hand_' + s, X0, X1, Y0 - 1, Y1, hz0, al0 - 1, lambda x, y, z: 'brass' if z == al0 - 1 else ('blued_d' if (y == Y0 - 1 and (x - X0) % 3 == 0) or z == hz0 else 'blued'), bev=2)
        for x in range(X0 + 1, X1):              # the knuckle row
            P['hand_' + s][(x, Y0 - 2, hz0 + 5)] = 'brass_l' if (x - X0) % 3 else 'brass_d'
            P['hand_' + s][(x, Y0 - 2, hz0 + 4)] = 'brass_d'
    return P

def power_gauntlets(F, Pb, Pc, t):
    """the power gauntlets at tiers 1-5 (docs/weapons.md, Fist weapons): the weapon worn on both hands, replacing the
    forearm and hand; each tier bigger and more machine. T1 iron-splinted leather with a knuckle bar, T2 steel with a
    brass-trimmed piston down the forearm, T3 riveted steel lames, twin pistons, brass knuckle spikes and a gauge, T4 a
    Ferrin steam gauntlet (copper boiler canister, pipes to the knuckles, glowing vents), T5 an arcane gauntlet of blued
    plate in gilt frames with a crystal core and glowing knuckles"""
    P = {}; AW = F['AW']
    g = {1: 1, 2: 1, 3: 2, 4: 2, 5: 3}[t]               # how far the gauntlet stands out of the arm
    plate, plate_d, trim = {1: ('iron', 'iron_d', 'iron_l'), 2: ('steel', 'steel_d', 'brass'), 3: ('steel_d', 'black_d', 'brass'),
                            4: ('black', 'black_d', 'copper'), 5: ('blued', 'blued_d', 'gilt')}[t]
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]; o = out_side(F, s)
        X0, X1, Y0, Y1 = x0 - g, x1 + g, ay0 - g, ay0 + AW - 1 + g
        ox = X1 if o > 0 else X0                     # the outer face of the forearm
        A, H = 'arm_lower_' + s, 'hand_' + s
        P[A] = {}
        def fore(x, y, z):
            edge = x in (X0, X1) or y in (Y0, Y1)
            if t == 1:
                if z > au0 - 4: return 'leather_d' if z == au0 - 1 else 'leather'
                if edge and (x + y) % 3 == 0: return 'iron'          # iron splints over the leather
                return 'leather_d' if (z - al0) % 5 == 0 else 'leather'
            if z in (al0, au0 - 1): return trim
            if t == 3 and (z - al0) % 4 == 0: return plate_d          # lames
            if t == 3 and edge and (z - al0) % 4 == 2 and (x + y) % 3 == 0: return 'brass_l'   # rivets
            if t == 5 and edge and (z - al0) % 5 == 0: return trim
            return plate_d if edge and (x + z) % 6 == 0 else plate
        box(P, A, X0, X1, Y0, Y1, al0, au0 - 1, fore, bev=1)
        box(P, A, x0, x1, ay0, ay0 + AW - 1, au0, au0, 'tunic')
        # the fist: a block over the hand, the knuckles to the front (-y)
        hz0 = h0 - (1 if t < 3 else 2)
        def fist(x, y, z):
            if z == al0 - 1: return trim
            if y == Y0 - 1 and (x - X0) % 3 == 0: return plate_d      # the fingers' seams
            if z == hz0: return plate_d
            return plate
        box(P, H, X0, X1, Y0 - 1, Y1, hz0, al0 - 1, fist, bev=1)
        kc = {1: 'iron_l', 2: 'steel_l', 3: 'brass', 4: 'copper', 5: 'gilt'}[t]
        for x in range(X0 + 1, X1):                  # the knuckle plate on the striking face, the end of the fist
            for y in (Y0, Y0 + 1, Y0 + 2): P[H][(x, y, hz0 - 1)] = kc
        if t >= 3:                                    # spikes or studs on the knuckles
            for x in range(X0 + 1, X1, 2):
                P[H][(x, Y0, hz0 - 2)] = P[H][(x, Y0 + 1, hz0 - 2)] = {3: 'brass_l', 4: 'steel_l', 5: 'arc'}[t]
                if t == 3: P[H][(x, Y0, hz0 - 3)] = 'brass_l'
        if t == 2:      # one piston down the outer forearm, its rod into the back of the fist
            for z in range(al0 + 2, au0 - 2):
                for y in range(Y0 + 1, Y0 + 3): P[A][(ox + o, y, z)] = 'brass' if z in (al0 + 2, au0 - 3) else 'steel_d'
            for z in range(al0 - 2, al0 + 2): P[A if z >= al0 else H][(ox + o, Y0 + 1, z)] = 'steel_l'
        if t == 3:      # twin pistons on the outer side, a small gauge on top of the wrist
            for dy in (Y0 + 1, Y1 - 2):
                for z in range(al0 + 1, au0 - 2):
                    P[A][(ox + o, dy, z)] = P[A][(ox + o, dy + 1, z)] = 'brass' if z == al0 + 1 else ('steel_l' if z < al0 + 4 else 'steel_d')
            cy = (Y0 + Y1) // 2; cx = (X0 + X1) // 2
            for dx in (-1, 0, 1):
                for dz in (-1, 0, 1): P[A][(cx + dx, Y1 + 1, al0 + 4 + dz)] = 'glass_l' if dx == dz == 0 else 'brass'
        if t == 4:      # a copper boiler canister on the back of the forearm, pipes to the knuckles, vents, a gauge
            cx = (X0 + X1) // 2
            for z in range(al0 + 2, au0 - 1):
                for x in range(cx - 2, cx + 3):
                    for y in (Y1 + 1, Y1 + 2, Y1 + 3):
                        if abs(x - cx) == 2 and y == Y1 + 3: continue
                        P[A][(x, y, z)] = 'copper_d' if (z - al0) % 4 == 0 else 'copper'
            for z in range(al0 + 3, au0 - 2, 3): P[A][(ox + o, (Y0 + Y1) // 2, z)] = 'glow'     # glowing vents
            for z in range(hz0 + 2, al0 + 3):                 # pipes from the canister down to the knuckles
                P[A if z >= al0 else H][(ox, Y1 + 1, z)] = 'brass'
            for y in range(Y0 - 1, Y1 + 2): P[H][(ox, y, hz0 + 2)] = 'brass'
            for dx in (-1, 0, 1):
                for dz in (-1, 0, 1): P[A][(cx + dx, Y0 - 1, au0 - 4 + dz)] = 'glass_l' if dx == dz == 0 else 'brass'
            P[A][(cx, Y0 - 2, au0 - 4)] = 'red'
            for x in (X0, X1): P[A][(x, Y1 + 1, au0 - 2)] = 'steel_l'      # canister straps
        if t == 5:      # a crystal core on the outer forearm, rune strips, glowing knuckles, a gilt cuff flange
            cy = (Y0 + Y1) // 2; cz = (al0 + au0) // 2
            for dy in range(-2, 3):
                for dz in range(-3, 4):
                    if dy * dy + dz * dz * 0.5 <= 5: P[A][(ox + o, cy + dy, cz + dz)] = 'arc' if dy * dy + dz * dz * 0.5 <= 2 else 'gilt'
            P[A][(ox + 2 * o, cy, cz)] = 'arc'
            for z in range(al0 + 2, au0 - 2, 2): P[A][((X0 + X1) // 2, Y0 - 1, z)] = 'arc'; P[A][((X0 + X1) // 2, Y1 + 1, z)] = 'arc_d'
            box(P, A, X0 - 1, X1 + 1, Y0 - 1, Y1 + 1, au0 - 2, au0 - 1, lambda x, y, z: 'gilt' if z == au0 - 1 else 'blued_d', bev=1)
            for x in range(X0 + 1, X1): P[H][(x, Y0 + 3, hz0 - 1)] = 'arc_d'
    return P

# ---------------------------------------------------------------- the basics: one common item in every slot
# Plain, everyday gear for the start: wool, canvas, quilting and leather, simple stitching (common rarity, design.md).
def cap(F, Pb, Pc):
    """a flat cloth cap with a short brim; long hair falls below it"""
    h = Head(F); P = {}; X0, Y0, Z0, W, D, H = h.X0, h.Y0, h.Z0, h.W, h.D, h.H; part = 'cap@head#2'
    for x in range(X0 - 1, X0 + W + 1):
        for y in range(Y0 - 1, Y0 + D + 1):
            for z in range(Z0 + H - 6, Z0 + H + 2):
                if X0 <= x < X0 + W and Y0 <= y < Y0 + D and z < Z0 + H: continue
                if (x in (X0 - 1, X0 + W)) and (y in (Y0 - 1, Y0 + D)): continue
                P.setdefault(part, {})[(x, y, z)] = 'wool_d' if z == Z0 + H - 6 else ('wool' if (x + y) % 5 else 'wool_d')
    for x in range(X0 + 1, X0 + W - 1):
        for y in range(Y0 - 5, Y0 - 1):
            for z in (Z0 + H - 6, Z0 + H - 5): P[part][(x, y, z)] = 'wool_d'
    return P
def spectacles(F, Pb, Pc):
    """round wire spectacles: rims round each eye, a bridge, arms back to the ears"""
    h = Head(F); P = {}; part = 'specs@head#2'
    for c0 in h.eyes:
        for c in range(c0 - 1, c0 + 7):
            for v in range(12, 18):
                if (c in (c0 - 1, c0 + 6) or v in (12, 17)) and not ((c in (c0 - 1, c0 + 6)) and (v in (12, 17))): h.put(P, part, c, -2, v, 'iron_d')
    for c in range(h.eyes[0] + 7, h.eyes[1] - 1): h.put(P, part, c, -2, 13, 'iron_d')
    for d in range(-2, h.D // 2): h.put(P, part, -1, d, 14, 'iron_d'); h.put(P, part, h.W, d, 14, 'iron_d')
    return P
def scarf(F, Pb, Pc):
    """a wool scarf wound round the neck and pulled up over mouth and nose, its tail hanging down the back"""
    h = Head(F); P = {}; part = 'scarf@head#2'
    for v in range(19, 31):
        for c in range(-1, h.W + 1):
            h.put(P, part, c, -3, v, 'red_d' if v % 3 == 0 else 'red')
        for d in range(-3, h.D + 1):
            h.put(P, part, -1, d, v, 'red'); h.put(P, part, h.W, d, v, 'red')
        for c in range(-1, h.W + 1): h.put(P, part, c, h.D, v, 'red')
    top, TD, cx = F['top'], F['TD'], F['cx']
    for z in range(top - 10, top + 1):
        for x in (cx + 1, cx + 2, cx + 3): P.setdefault('scarf@torso', {})[(x, TD, z)] = 'red_d' if z == top - 10 or x == cx + 3 else 'red'
    return P
def shoulder_pads(F, Pb, Pc):
    """quilted shoulder pads, stitched in rows"""
    P = {}; AW = F['AW']; top = F['top']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        box(P, 'pad_%s@arm_upper_%s' % (s, s), x0 - 1, x1 + 1, ay0 - 1, ay0 + AW, top - 3, top + 1, lambda x, y, z: 'quilt_d' if (z - top) % 2 == 0 else 'quilt', bev=1)
    return P
def armbands(F, Pb, Pc):
    """a leather band round each upper arm, buckled"""
    P = {}; AW = F['AW']; top = F['top']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]; part = 'band_%s@arm_upper_%s' % (s, s)
        for x in range(x0 - 1, x1 + 2):
            for y in range(ay0 - 1, ay0 + AW + 1):
                if x in (x0 - 1, x1 + 1) or y in (ay0 - 1, ay0 + AW):
                    for z in (top - 7, top - 6): P.setdefault(part, {})[(x, y, z)] = 'leather_d'
        P[part][((x0 + x1) // 2, ay0 - 2, top - 7)] = 'brass'
    return P
def gambeson(F, Pb, Pc):
    """a quilted gambeson: replaces the torso; diamond stitching, a standing collar, ties down the front"""
    top, cx = F['top'], F['cx']
    def col(x, y, z, front, back, xmin, xmax):
        if z >= top - 1: return 'quilt_d'
        if y == front and cx - 1 <= x <= cx and z % 3 == 0: return 'cord'
        return 'quilt_d' if (x + z) % 4 == 0 or (x - z) % 4 == 0 else 'quilt'
    return {'torso': paint(grow(Pc['torso']), col)}
def long_coat(F, Pb, Pc):
    """a long travelling coat: a shell outside the chest, open down the front with brass buttons, a raised collar, and a
    skirt riding each thigh down to the knee (as WoW skins its coat skirts to the thighs)"""
    P = {}; top, hip, cx, LL = F['top'], F['hip'], F['cx'], F['LL']
    t = Pc['torso']; outer = grow(t, 2)
    fy = {}
    for (x, y, z) in outer: fy[(x, z)] = min(fy.get((x, z), 99), y)
    for (x, y, z) in outer:
        if (x, y, z) in grow(t, 1): continue
        if y == fy[(x, z)] and cx - 2 <= x <= cx + 1 and z < top: continue          # open at the front
        col = 'cloth_b'
        if y == fy[(x, z)] and x in (cx - 3, cx + 2) and z % 4 == 0: col = 'brass'
        if z >= top - 1: col = 'cloth_b_d'
        P.setdefault('coat@torso', {})[(x, y, z)] = col
    for (x, y, z) in list(P['coat@torso']):
        if z == top: P['coat@torso'][(x, y, z + 1)] = 'cloth_b_d'; P['coat@torso'][(x, y, z + 2)] = 'cloth_b_d'
    for s in SIDES:
        x0, x1, yc = F['legs'][s]; inner = x0 if s == 'l' else x1
        for z in range(9 + LL - 1, hip + 1):
            for x in range(x0 - 2, x1 + 3):
                for y in range(yc - 2, yc + 10):
                    edge = x in (x0 - 2, x1 + 2) or y in (yc - 2, yc + 9)
                    if not edge: continue
                    if x == (x0 - 2 if s == 'l' else x1 + 2): continue                 # open on the inner side
                    if y == yc - 2 and (x <= x0 if s == 'l' else x >= x1): continue    # and at the front
                    P.setdefault('coatskirt_%s@leg_upper_%s' % (s, s), {})[(x, y, z)] = 'cloth_b_d' if z == 9 + LL - 1 else 'cloth_b'
    return P
def wrist_wraps(F, Pb, Pc):
    """cloth wraps round the wrists: replace the forearms (bare inside, with their marks)"""
    P = {}; AW = F['AW']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        P['arm_lower_' + s] = dict(Pb['arm_lower_' + s])
        box(P, 'arm_lower_' + s, x0 - 1, x1 + 1, ay0 - 1, ay0 + AW, al0, al0 + 4, lambda x, y, z: 'canvas' if (x + z) % 3 else 'linen_d')
    return P
def leather_gloves(F, Pb, Pc):
    P = {}; AW = F['AW']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        P['hand_' + s] = paint(grow(Pb['hand_' + s], 1, zs={al0 - 1}), lambda x, y, z, f, b, a, m: 'leather_d' if z == al0 - 1 or (y == f and z % 2) else 'leather')
    return P
def plain_belt(F, Pb, Pc):
    P = {}; hip = F['hip']; fy = belt(F, P, Pc, mat='leather', buckle='iron_l')
    pouch(P, 'belt@torso', 1, fy - 1, hip - 2, w=3, d=2, h=3)
    return P
def work_trousers(F, Pb, Pc):
    """reinforced work trousers: replace the legs; leather knee patches, seams; no boot cuff"""
    P = {}; LL, hip = F['LL'], F['hip']
    for s in SIDES:
        x0, x1, yc = F['legs'][s]
        box(P, 'leg_upper_' + s, x0, x1, yc, yc + 7, 9 + LL, hip, lambda x, y, z: 'trousers_d' if x in (x0, x1) and z % 3 == 0 else 'trousers')
        box(P, 'leg_lower_' + s, x0, x1, yc, yc + 7, 7, 8 + LL, lambda x, y, z: 'leather' if (y == yc and 6 + LL <= z and x0 < x < x1) else ('trousers_d' if z == 7 else 'trousers'))
    return P
def shoes(F, Pb, Pc):
    """low leather shoes, the trouser leg falling to them"""
    P = {}
    for s in SIDES:
        x0, x1, yc = F['legs'][s]
        box(P, 'foot_' + s, x0, x1, yc - 1, yc + 7, 0, 3, lambda x, y, z: 'leather_d' if z == 0 else ('leather_l' if z == 3 else 'leather'), bev=1)
        box(P, 'foot_' + s, x0, x1, yc, yc + 7, 4, 6, 'trousers')
    return P
def knapsack(F, Pb, Pc):
    """a canvas knapsack with a bedroll strapped on top and a tin cup"""
    P = {}; top, TW, TD, cx = F['top'], F['TW'], F['TD'], F['cx']; part = 'knapsack@torso'
    box(P, part, 3, TW - 4, TD, TD + 4, top - 11, top - 3, lambda x, y, z: 'canvas' if z > top - 10 else 'leather_d', bev=1)
    for x in range(2, TW - 2):                  # the bedroll
        for y in range(TD + 1, TD + 5):
            for z in (top - 2, top - 1, top):
                if (y - TD - 3) ** 2 + (z - top + 1) ** 2 <= 3: P[part][(x, y, z)] = 'wool_d' if x in (4, TW - 5) else 'wool'
    for x in (4, TW - 5):
        for y in range(-1, TD): P[part][(x, y, top + 1)] = 'leather_d'
        for z in range(top - 7, top + 1): P[part][(x, -1, z)] = 'leather_d'
    box(P, part, cx - 1, cx + 1, TD + 5, TD + 6, top - 9, top - 7, 'iron_l')
    return P

# ---------------------------------------------------------------- ammunition (the ammunition slot, on the belt)
# Worn on the belt (the quiver at the right hip, the others behind) so a knapsack or anything on the back can still be worn. Finer voxels (#2): the torso's back face
# is at y = 2 * TD, the belt at z = 2 * hip + 2 .. 2 * hip + 5; low x is the wearer's right, y below 0 is in front.
def _rod(P, part, a, b, c, r=0.0):
    """voxels along the line a -> b (r: a thicker rod)"""
    n = max(abs(b[i] - a[i]) for i in range(3)) or 1
    for t in range(n + 1):
        q = tuple(round(a[i] + (b[i] - a[i]) * t / n) for i in range(3))
        P[part][q] = c
def quiver(F, Pb, Pc):
    """a side quiver for bows (Doc Tan's references), worn on the body: strapped tight to the belt at the right hip, just
    behind the hanging arm; a flat leather case slanting from a wide laced mouth at the hip down and back past the seat
    to a narrow capped foot; brass studs round the mouth and along the top, a tooled panel; the arrows stand up out of
    the mouth behind the arm, where the drawing hand reaches back for them"""
    P = {}; hip = F['hip']; part = 'ammo@torso#2'; P[part] = {}
    TD = F['TD']
    sl = math.radians(52); L = 42
    m = (-3, 2 * TD + 1, 2 * hip - 1)                   # the mouth's centre: at the hip, behind the arm, against the body
    ay, az = math.cos(sl), -math.sin(sl)                # mouth -> foot: back and down
    for x in range(m[0] - 4, m[0] + 5):
        for y in range(m[1] - 6, m[1] + L + 6):
            for z in range(m[2] - L // 2 - 8, m[2] + 8):
                dy, dz = y - m[1], z - m[2]; t = dy * ay + dz * az
                if not (0 <= t <= L): continue
                n = -dy * az + dz * ay                 # up the case's side, across the axis
                hz = 5.0 - 2.4 * t / L; hx = 3.2 - 1.0 * t / L    # wide at the mouth, narrow at the foot
                ex, ez = (x - m[0]) / hx, n / hz
                if ex * ex + ez * ez > 1.0: continue
                if t < 1.5 and ex * ex + ez * ez < 0.5: c = 'wood_d'       # the dark mouth the arrows stand in
                elif t < 2.5: c = 'leather_d'                              # the laced rim
                elif t > L - 3: c = 'leather_d'                            # the capped foot
                elif ez > 0.75 and round(t) % 4 == 0: c = 'brass'          # studs along the top
                elif t < 3.5 and round(n) % 2 == 0: c = 'brass'            # studs round the mouth
                elif 5 <= t <= 15 and ex < -0.7 and (round(t) + round(n)) % 3 == 0: c = 'leather_l'   # the tooled panel
                elif ez < -0.8 and round(t) % 3 == 0: c = 'cord'           # the lacing along the bottom seam
                else: c = 'leather'
                P[part][(x, y, z)] = c
    for tt in (3, 13):                                  # the two straps, short and tight to the belt
        y = round(m[1] + tt * ay); ztop = round(m[2] + tt * az + 5.0 - 2.4 * tt / L)
        for z in range(ztop - 1, 2 * hip + 4):
            for yy in (y, y + 1): P[part][(-1, yy, z)] = 'leather_d'
        P[part][(-2, y, 2 * hip + 1)] = 'brass'         # the strap's buckle
    dy_, dz_ = math.sin(math.radians(8)), math.cos(math.radians(8))       # the arrows: up, leaning a little back
    for i, (dx, dn) in enumerate(((0, 0), (-1, 2), (1, -1), (0, -2), (-1, 1))):
        base = (m[0] + dx, round(m[1] + 3 * ay - dn * az), round(m[2] + 3 * az + dn * ay)); ln = 18 + (i % 3) * 3
        top_ = (base[0], round(base[1] + dy_ * ln), round(base[2] + dz_ * ln))
        _rod(P, part, base, top_, 'ash')
        fl = ('red', 'wool', 'canvas')[i % 3]
        for k in range(1, 6):
            q = (top_[0], round(top_[1] - dy_ * k), round(top_[2] - dz_ * k))
            for o in ((1, 0, 0), (-1, 0, 0), (0, 0, 1)): P[part].setdefault((q[0] + o[0], q[1] + o[1], q[2] + o[2]), fl)
        P[part][top_] = 'cord'                         # the nock
    return P
def bolt_case(F, Pb, Pc):
    """a bolt case for crossbows at the back of the belt, right side: a stiff box, iron-cornered, its lid hinged back,
    the bolts' short fletching standing in a row"""
    P = {}; TD, hip = F['TD'], F['hip']; part = 'ammo@torso#2'
    x0, x1, y0, y1, z0, z1 = 3, 14, 2 * TD + 1, 2 * TD + 8, 2 * hip - 12, 2 * hip + 6
    box(P, part, x0, x1, y0, y1, z0, z1, lambda x, y, z: 'iron' if (x in (x0, x1) and z in (z0, z0 + 1, z1)) else ('leather_d' if x in (x0, x1) or z == z0 else 'leather'))
    for x in range(x0 + 1, x1):                        # hollow at the top, so the bolts sit in it
        for y in range(y0 + 1, y1):
            for z in (z1,): P[part].pop((x, y, z), None)
    box(P, part, x0, x1, y1 + 1, y1 + 1, z1 - 2, z1 + 5, 'leather_d')     # the lid, hinged back and hanging open
    for i, x in enumerate(range(x0 + 2, x1 - 1, 3)):
        for y in (y0 + 2, y0 + 5):
            for z in range(z1 - 4, z1 + 5): P[part][(x, y, z)] = 'ash'
            for z in range(z1 + 1, z1 + 5): P[part][(x + 1, y, z)] = 'wood' if (i + y) % 2 else 'leather_l'   # vanes
    P[part][(x0 + 6, y1 + 2, z1 + 1)] = 'brass'                           # the lid's catch
    return P
def warp_pouch(F, Pb, Pc):
    """the warp pouch (everyone's inventory, its own slot at the right hip): a small leather satchel that opens into warp
    space - why anyone can carry what they gather. A domed flap with a brass clasp shaped like a gate, two posts and an
    arch with a blue keyhole, its seams glowing faintly blue where warp space leaks out, two loops up to the belt"""
    P = {}; hip, TD = F['hip'], F['TD']; part = 'pouch@torso#2'; V = P.setdefault(part, {})
    fy = 2 * min((y for (x, y, z) in Pc['torso'] if z == hip + 1), default=0)      # the hips' front, in fine voxels
    x0, x1 = 2, 13; y0, y1 = fy - 7, fy - 1; z0, z1 = 2 * hip - 9, 2 * hip + 3
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            for z in range(z0, z1 + 1):
                if ((x in (x0, x1)) + (y == y0) + (z == z0)) >= 2: continue       # rounded at the front and bottom
                seam = (x in (x0, x1) or z == z0) and y == y0 + 1
                V[(x, y, z)] = ('arc_d' if (x + z) % 2 else 'arc') if seam and (x + y + z) % 3 else ('leather_d' if z == z0 else 'leather')
    for x in range(x0 - 1, x1 + 2):                      # the flap, over the top and down the front
        for z in range(z1 - 5, z1 + 2):
            V[(x, y0 - 1, z)] = 'leather_d' if (x in (x0 - 1, x1 + 1) or z == z1 - 5) else 'leather_l'
        for y in range(y0 - 1, y1 + 1): V[(x, y, z1 + 1)] = 'leather_d' if x in (x0 - 1, x1 + 1) else 'leather_l'
        if (x - x0) % 2 == 0: V[(x, y0 - 1, z1 - 6)] = 'arc'                          # light leaking under the flap
    cx = (x0 + x1) // 2; cz = z1 - 5
    for z in range(cz - 3, cz + 3):                      # the gate clasp: two posts, an arch, a blue keyhole
        V[(cx - 2, y0 - 2, z)] = V[(cx + 2, y0 - 2, z)] = 'brass'
    for x in range(cx - 2, cx + 3): V[(x, y0 - 2, cz + 3)] = 'brass_l'
    V[(cx - 1, y0 - 2, cz + 2)] = V[(cx + 1, y0 - 2, cz + 2)] = 'brass'
    for z in range(cz - 3, cz + 2): V[(cx - 1, y0 - 2, z)] = V[(cx + 1, y0 - 2, z)] = 'brass_d'
    for z in (cz - 1, cz): V[(cx, y0 - 2, z)] = 'arc'
    V[(cx, y0 - 2, cz - 3)] = 'brass_d'
    for lx in (x0 + 1, x1 - 1):                          # the two loops up to the belt
        for z in range(z1 + 2, 2 * hip + 7): V[(lx, y1, z)] = 'leather_d'
        V[(lx, y1, 2 * hip + 5)] = 'brass'
    return P
BELT_TOOLS = ['tonic_injector', 'smelling_salts', 'antidote_atomiser', 'smoke_bomb']   # the starter set (Doc Tan)
def belt_tool(kind, i=0):
    """a belt tool (one active skill each). The tool belt has two sockets at the front of the left hip (i 0 or 1), so two
    tool types at a time; each is a stack of consumables, and the two can't be changed during a fight (Doc Tan). Each
    hangs in its own small leather loop. Finer voxels (#2) on the torso.
      tonic_injector    - heal yourself over a few seconds: a brass syringe of red tonic, needle down in a sleeve
      smelling_salts    - revive a downed ally faster, from a short way off: a round tin with a brass lid and a label
      antidote_atomiser - clear poison and Fog sickness off allies in a cone: a green glass bottle, a brass nozzle and a
                          red squeeze bulb
      smoke_bomb        - a cloud that makes enemies lose track of you and your allies: a black iron ball, a brass band
                          and a short fuse"""
    def fn(F, Pb, Pc):
        P = {}; hip, cx = F['hip'], F['cx']; part = 'belttool%d@torso#2' % (i + 1); V = P.setdefault(part, {})
        fy = 2 * min((y for (x, y, z) in Pc['torso'] if z == hip + 1), default=0)
        x0 = 2 * cx + 4 + 7 * i; xm = x0 + 1; y = fy - 2; zt = 2 * hip + 3      # the socket's centre column and the belt's top
        for x in range(x0, x0 + 3):                      # the leather loop round the belt
            for z in (zt, zt - 1, zt - 2): V[(x, y - 1, z)] = 'leather_d'
        V[(xm, y - 2, zt - 1)] = 'brass'                 # its stud
        def put(dx, dy, z, c): V[(xm + dx, y + dy, z)] = c
        if kind == 'tonic_injector':
            for z in range(zt - 12, zt + 3):
                for dx in (-1, 0, 1):
                    for dy in (-3, -2):
                        if z < zt - 7: c = 'leather' if dx or dy == -3 else 'leather_d'        # the sleeve over the needle
                        elif z in (zt - 7, zt + 1): c = 'brass'
                        else: c = 'red' if dx == 0 and dy == -3 else ('glass_l' if (dx, z % 3) == (-1, 0) else 'glass')
                        put(dx, dy, z, c)
            for z in (zt + 2, zt + 3): put(0, -2, z, 'brass_l')                               # the plunger
            for dx in (-2, 2): put(dx, -2, zt + 3, 'brass_l')                                 # its finger ring
        if kind == 'smelling_salts':
            for z in range(zt - 7, zt - 1):
                for dx in (-1, 0, 1):
                    for dy in (-4, -3, -2):
                        put(dx, dy, z, 'brass_l' if z >= zt - 3 else ('ivory' if z in (zt - 5, zt - 6) and dy == -4 else 'iron'))
            put(0, -4, zt - 5, 'red')                                                         # the label's mark
        if kind == 'antidote_atomiser':
            for z in range(zt - 9, zt - 2):
                for dx in (-1, 0, 1):
                    for dy in (-4, -3, -2):
                        if (abs(dx) + (dy in (-4, -2))) == 2 and z in (zt - 9, zt - 3): continue  # rounded shoulders
                        put(dx, dy, z, 'glass_l' if (dx, dy) == (-1, -4) else 'potion')
            for z in (zt - 2, zt - 1): put(0, -3, z, 'brass')                                 # the neck and nozzle
            put(0, -4, zt - 1, 'brass_l'); put(0, -5, zt - 1, 'brass_d')
            for dz in (0, 1): put(1, -3, zt - 1 + dz, 'hose'); put(2, -3, zt - 1 + dz, 'hose_d')   # the squeeze bulb
        if kind == 'smoke_bomb':
            cz = zt - 6
            for dx in range(-2, 3):
                for dy in range(-5, 0):
                    for z in range(cz - 2, cz + 3):
                        r = dx * dx + (dy + 3) ** 2 + (z - cz) ** 2
                        if r <= 5: put(dx, dy, z, 'brass' if z == cz else ('black' if (dx + z) % 3 else 'black_d'))
            for z in (cz + 3, cz + 4): put(0, -3, z, 'cord')                                    # the fuse
            put(0, -3, cz + 5, 'glow')
        return P
    return fn
def bullet_pouch(F, Pb, Pc):
    """bullet pouches for guns at the back of the belt: a stiff cartridge box with a flap and a brass badge, a round
    shot bag on a drawstring beside it, and a small brass powder flask"""
    P = {}; TD, hip, cx = F['TD'], F['hip'], F['cx']; part = 'ammo@torso#2'
    X0 = 2 * cx - 7; y0, y1 = 2 * TD + 1, 2 * TD + 6; z0, z1 = 2 * hip - 6, 2 * hip + 5
    box(P, part, X0, X0 + 13, y0, y1, z0, z1, lambda x, y, z: 'leather_d' if z in (z0, z1) else 'leather')
    box(P, part, X0 - 1, X0 + 14, y1 + 1, y1 + 1, z0 + 3, z1 + 1, 'leather_d')     # the flap
    for x in range(X0 + 4, X0 + 10):
        for z in range(z0 + 5, z0 + 9):
            if (x - X0 - 6.5) ** 2 / 9 + (z - z0 - 6.5) ** 2 / 4 <= 1: P[part][(x, y1 + 2, z)] = 'brass_l' if z == z0 + 7 else 'brass'
    sx, sz = 6, 2 * hip - 4                               # the shot bag, on the right
    for x in range(sx - 4, sx + 5):
        for y in range(y0, y0 + 8):
            for z in range(sz - 5, sz + 6):
                r = ((x - sx) / 4.2) ** 2 + ((y - y0 - 4) / 3.6) ** 2 + ((z - sz) / 5.2) ** 2
                if r <= 1: P[part][(x, y, z)] = 'canvas' if z < sz + 3 else 'leather_d'
    for z in range(sz + 5, 2 * hip + 4): P[part][(sx, y0 + 4, z)] = 'cord'
    fx = X0 + 18                                          # the powder flask, on the left
    for z in range(2 * hip - 9, 2 * hip + 2):
        w = 2 if z < 2 * hip - 1 else 1
        for x in range(fx - w, fx + w + 1):
            for y in range(y0 + 1, y0 + 2 * w + 2): P[part][(x, y, z)] = 'brass_d' if z == 2 * hip - 9 else 'brass'
    P[part][(fx, y0 + 2, 2 * hip + 2)] = 'iron'
    return P

def ammo_tier(kind, t):
    """the ammunition holders at T2 (uncommon) and T3 (rare), built on the T1 piece: T2 adds contrast trim and brass or
    steel fittings, T3 tooled dark leather, gilt studs and an extra working part (weapons.md tiers)"""
    def fn(F, Pb, Pc):
        P = {'quiver': quiver, 'bolt_case': bolt_case, 'bullet_pouch': bullet_pouch}[kind](F, Pb, Pc)
        part = 'ammo@torso#2'; V = P[part]; TD, hip, cx = F['TD'], F['hip'], F['cx']
        recol = {2: {'leather': 'leather_l', 'leather_d': 'leather', 'iron': 'steel', 'cord': 'brass'},
                 3: {'leather': 'leather_d', 'leather_d': 'black_d', 'leather_l': 'gilt', 'brass': 'gilt', 'iron': 'steel_d', 'cord': 'red'}}[t]
        if kind == 'quiver':
            for k, c in list(V.items()):
                if c in recol and c not in ('ash',): V[k] = recol[c]
            m = (-3, 2 * TD + 1, 2 * hip - 1)
            if t == 2:     # a steel-capped foot and a red-dyed band round the middle
                for k, c in list(V.items()):
                    d = ((k[1] - m[1]) * math.cos(math.radians(52)) - (k[2] - m[2]) * math.sin(math.radians(52)))
                    if d > 39 and c != 'ash': V[k] = 'steel_l' if (k[0] + k[2]) % 2 else 'steel'
                    elif 18 <= d <= 20 and c not in ('ash', 'wool', 'canvas', 'red'): V[k] = 'red'
            if t == 3:     # a fur trim round the mouth and a gilt-tipped foot, a side pocket for a spare string
                for k, c in list(V.items()):
                    d = ((k[1] - m[1]) * math.cos(math.radians(52)) - (k[2] - m[2]) * math.sin(math.radians(52)))
                    if d < 2.5 and c not in ('ash', 'wood_d', 'red', 'wool', 'canvas'): V[k] = 'fur' if (k[0] + k[2]) % 3 else 'fur_d'
                    elif d > 39: V[k] = 'gilt'
                for x in range(m[0] - 6, m[0] - 3):
                    for d in range(10, 22):
                        y = round(m[1] + d * math.cos(math.radians(52))); z = round(m[2] - d * math.sin(math.radians(52)))
                        for dz in range(-1, 3): V[(x, y, z + dz)] = 'leather' if x > m[0] - 6 else ('gilt' if d in (10, 21) else 'leather_d')
        if kind == 'bolt_case':
            x0, x1, y0, y1, z0, z1 = 3, 14, 2 * TD + 1, 2 * TD + 8, 2 * hip - 12, 2 * hip + 6
            for k, c in list(V.items()):
                if c in recol: V[k] = recol[c]
            if t == 2:     # steel bands round the box and a brass tally plate
                for z in (z0 + 5, z0 + 11):
                    for x in range(x0, x1 + 1): V[(x, y1 + 1 if x0 < x < x1 else y1, z)] = 'steel'
                    for y in range(y0, y1 + 1): V[(x0 - 1, y, z)] = V[(x1 + 1, y, z)] = 'steel'
                for x in range(x0 + 4, x0 + 9):
                    for z in range(z0 + 7, z0 + 10): V[(x, y1 + 1, z)] = 'brass' if z != z0 + 8 else 'brass_l'
            if t == 3:     # plated in blackened steel with gilt rivets, a second rank of bolts, a cocking hook
                for x in range(x0, x1 + 1):
                    for z in range(z0, z1):
                        if (x, y1, z) in V: V[(x, y1, z)] = 'black' if (x + z) % 6 else 'gilt'
                for x in range(x0 + 2, x1 - 1, 3):
                    y = y0 + 3
                    for z in range(z1 - 4, z1 + 7): V[(x, y, z)] = 'ash'
                    for z in range(z1 + 3, z1 + 7): V[(x + 1, y, z)] = 'red' if x % 2 else 'ivory'
                for z in range(z0 - 4, z0 + 2): V[(x1 + 2, y0 + 3, z)] = 'steel_d'           # the belt hook, hanging
                V[(x1 + 3, y0 + 3, z0 - 4)] = V[(x1 + 3, y0 + 3, z0 - 3)] = 'steel_d'
        if kind == 'bullet_pouch':
            X0 = 2 * cx - 7; y0, y1 = 2 * TD + 1, 2 * TD + 6; z0, z1 = 2 * hip - 6, 2 * hip + 5
            for k, c in list(V.items()):
                if c in recol and c != 'cord': V[k] = recol[c]
                elif c == 'cord': V[k] = 'cord' if t == 2 else 'red'
            if t == 2:     # a second cartridge box, a steel-capped flask, a priming wire on a chain
                box(P, part, X0 - 14, X0 - 5, y0, y1 - 1, z0 + 1, z1 - 1, lambda x, y, z: 'leather' if z in (z0 + 1, z1 - 1) else 'leather_l')
                box(P, part, X0 - 15, X0 - 4, y1, y1, z0 + 4, z1, 'leather')
                P[part][(X0 - 9, y1 + 1, z0 + 6)] = P[part][(X0 - 10, y1 + 1, z0 + 6)] = 'brass_l'
                for k, c in list(V.items()):
                    if c == 'brass' and k[0] >= X0 + 16 and k[2] >= 2 * hip - 1: V[k] = 'steel_l'
                for z in range(2 * hip - 10, 2 * hip + 2): V[(X0 + 15, y0 + 1, z)] = 'steel' if z % 2 else 'steel_d'
            if t == 3:     # a bandolier of brass-capped cartridges along the belt, gilt badge, tooled flap
                for x in range(-2, 2 * F['TW'] + 2, 2):
                    if X0 - 2 <= x <= X0 + 20 or 2 <= x <= 10: continue
                    for z in (2 * hip + 2, 2 * hip + 3, 2 * hip + 4): V[(x, 2 * TD + 1, z)] = 'leather_d'
                    V[(x, 2 * TD + 1, 2 * hip + 5)] = 'gilt'
                for x in range(X0, X0 + 14):
                    if x % 3 == 0: V[(x, y1 + 2, z1)] = 'gilt'
        return P
    return fn

# ---------------------------------------------------------------- the Farhallow tools (the prologue's weapons)
# Chunky and about 1.3x real size (weapons.md), at the head's finer voxels (1.25 cm). Each is drawn in its own frame -
# u across, w forward (negative) and back, h up the haft from the grip - then placed in the right fist (head up) or
# carried where it belongs: hatchets, hammers, blades and cleavers at the back of the left hip, long tools across the back.
def tool_shape(kind, floor):
    """the tool's voxels in its own frame; floor: how far below the grip the haft may reach (the ground)"""
    V = {}
    def b(u0, u1, w0, w1, h0, h1, c):
        for u in range(u0, u1 + 1):
            for w in range(w0, w1 + 1):
                for h in range(h0, h1 + 1): V[(u, w, h)] = c(u, w, h) if callable(c) else c
    def haft(h0, h1, wrap=(-6, 6)):
        b(-1, 1, -1, 1, max(h0, -floor), h1, lambda u, w, h: ('cord' if (h % 2) else 'leather_d') if wrap[0] <= h <= wrap[1] else ('wood_d' if (u + w + h) % 7 == 0 else 'wood'))
    if kind == 'hatchet':
        haft(-12, 36)
        for h in range(26, 38):                 # a bearded head: wider toward the edge
            reach = 12 + max(0, 33 - h) // 2 if h < 33 else 12
            b(-1, 1, -reach + 3, 3, h, h, lambda u, w, hh: 'iron_d' if w >= 2 else 'iron')
            b(0, 0, -reach, -reach + 2, h, h, 'iron_l')          # the edge: one voxel thin
    if kind == 'spear':                         # the fisher's spear: a barbed head on a long haft
        haft(-70, 78, (-8, 8))
        b(-1, 1, -1, 1, 74, 78, 'cord')
        for h in range(79, 100):
            r = max(0, 2 - (h - 79) // 8)
            b(-r, r, -r, r, h, h, 'iron_l' if h > 94 else 'iron')
        for side in (-1, 1):                    # two barbs
            for k in range(5): V[(side * (2 + k // 2), 0, 84 - k)] = 'iron'
    if kind == 'hammer':                        # the smith's hammer
        haft(-10, 32)
        b(-4, 4, -10, 8, 32, 42, lambda u, w, h: 'iron_l' if w in (-10, 8) else ('iron_d' if h in (32, 42) else 'iron'))
    if kind == 'blade':                         # the old blade from above the smithy door: worn, a little rust
        b(-1, 1, -1, 1, -8, 8, lambda u, w, h: 'leather_d' if h % 3 else 'cord')
        b(-2, 2, -2, 2, -11, -9, 'brass_d')
        b(-2, 2, -11, 11, 9, 11, lambda u, w, h: 'iron_d' if abs(w) < 10 else 'brass_d')
        for h in range(12, 80):      # the flat runs front to back, so the edge faces whoever the wielder faces
            hw = 4 if h < 72 else max(0, 4 - (h - 72) // 2)
            b(-1, 1, -hw, hw, h, h, lambda u, w, hh: 'copper_d' if (w * 5 + hh * 3) % 23 == 0 else ('iron_d' if w == 0 else ('iron_l' if abs(w) == hw else 'iron')))
    if kind == 'boathook':
        haft(-70, 70, (-8, 8))
        b(-1, 1, -1, 1, 70, 84, lambda u, w, h: 'iron_l' if h > 80 else 'iron')
        for k in range(9):                      # the hook, curling back and down
            w = 2 + min(k, 5); h = 74 - max(0, k - 5) * 2
            b(-1, 1, w, w + 1, h, h + 1, 'iron')
    if kind == 'cleaver':
        b(-1, 1, -1, 1, -8, 8, lambda u, w, h: 'brass' if h in (-4, 2) else 'wood')
        b(-1, 1, -18, 3, 9, 26, lambda u, w, h: 'iron_l' if w <= -17 else ('rubber' if (w, h) in ((0, 23), (-1, 23), (0, 22), (-1, 22)) else 'iron'))
    if kind == 'pitchfork':
        haft(-70, 62, (-8, 8))
        b(-9, 9, -1, 1, 62, 64, 'iron_d')
        for u in (-8, 0, 8):
            b(u - 1, u + 1, -1, 1, 65, 84, lambda uu, w, h: 'iron_l' if h > 81 else 'iron')
    if kind == 'pickaxe':                       # the miner's pick: a curved iron head, a point forward and a chisel back
        haft(-12, 40)
        for w in range(-17, 13):
            hc = 40 - (abs(w) // 4 if w < 0 else abs(w) // 5)   # the head droops toward both ends
            r = 1 if abs(w) < 11 else 0
            col = 'iron_l' if w <= -15 or w >= 11 else ('iron_d' if abs(w) <= 2 else 'iron')
            b(-r, r, w, w, hc - 1, hc + (1 if abs(w) < 8 else 0), col)
        b(-2, 2, -2, 2, 36, 43, lambda u, w, h: 'iron_d' if h in (36, 43) else 'iron')   # the eye's collar round the haft
        V[(0, 0, 44)] = 'brass'                                                          # the wedge
    if kind == 'sickle':                        # the herb sickle: a short grip and a crescent blade, sharp on the inside
        b(-1, 1, -1, 1, -8, 8, lambda u, w, h: 'wood_d' if h % 4 == 0 else 'wood')
        b(-2, 2, -2, 2, 9, 10, 'brass')
        for i in range(60):
            a = math.radians(-15 + i * 3.6); t = i / 59
            for dr in range(0, 3 if t < 0.6 else (2 if t < 0.85 else 1)):
                r = 11 - dr; w, h = int(round(-9 + r * math.cos(a))), int(round(13 + r * math.sin(a)))
                c = 'iron_l' if dr == (2 if t < 0.6 else (1 if t < 0.85 else 0)) else ('iron_d' if dr == 0 else 'iron')
                V[(0, w, h)] = c
                if t < 0.3: V[(1, w, h)] = V[(-1, w, h)] = 'iron_d' if dr == 0 else 'iron'
    if kind == 'skinning_knife':                # the skinning knife: a bone grip, brass bolsters, a curved belly to the blade
        b(-1, 1, -2, 1, -7, 6, lambda u, w, h: 'brass' if h in (-7, 6) else ('ivory_d' if (h + w) % 3 == 0 else 'ivory'))
        b(-1, 1, -4, 2, 7, 7, 'brass_d')
        for h in range(8, 27):
            front = -3 - (2 if 13 <= h <= 20 else (1 if 11 <= h <= 22 else 0)) + max(0, h - 22)   # the belly, then up to the tip
            back = 1 if h < 23 else 1 - (h - 22) // 2
            if front > back: front = back
            for w in range(front, back + 1):
                V[(0, w, h)] = 'iron_l' if w == front else ('iron_d' if w == back else 'iron')
    return V
def tool_item(kind, carry):
    def fn(F, Pb, Pc):
        P = {}; x0, x1, ay0, au0, al0, h0 = F['arms']['r']; AW = F['AW']
        gx, gy, gz = x0 + x1 + 1, 2 * ay0 + AW, h0 + al0        # the fist's centre, in fine voxels
        if carry == 'back':     # polearm stance: the forearm forward, the haft drawn through the fist front to back as fingers
            # wrap a haft; equipment.gd turns the wrist to aim it
            V = tool_shape(kind, 52)         # gripped a third of the way up from the butt, as a spear is carried
            P['weapon@hand_r#2'] = {(gx + u, gy - h, gz + w): c for (u, w, h), c in V.items()}   # through the fist, front to back; the wrist aims it (equipment.gd)
        else:                   # one-handers point forward from the fist, the edge or face down (raised by the stance)
            V = tool_shape(kind, gz - 2)
            P['weapon@hand_r#2'] = {(gx + u, gy - h, gz + w): c for (u, w, h), c in V.items()}
        return P
    def fn_carried(F, Pb, Pc):
        P = {}; top, hip, TW, TD, cx = F['top'], F['hip'], F['TW'], F['TD'], F['cx']
        V = tool_shape(kind, 999)
        where = carry
        if kind == 'blade' and 2 * (hip + 4) - 80 < 6: where = 'back'   # too long for this hip: across the back
        if where == 'hip':                      # hanging at the back of the left hip
            if kind == 'blade':                 # sheathed, hilt up
                V = {k: c for k, c in V.items() if k[2] < 9}
                for h in range(9, 80):
                    for w in range(-5, 6):
                        for u in (-2, -1, 0, 1, 2):
                            if abs(w) == 5 or abs(u) == 2: V[(u, w, h)] = 'leather_d' if h > 76 or h < 12 else 'leather'
                part = {(2 * TW - 4 + u, 2 * TD + 4 + w, 2 * (hip + 4) - h): c for (u, w, h), c in V.items()}
            else:                               # through a belt loop, head up
                part = {(2 * TW - 4 + u, 2 * TD + 4 + w, 2 * hip - 22 + h): c for (u, w, h), c in V.items()}
            P['weapon@torso#2'] = part
        else:                                   # across the back, tilted
            P['weapon@torso#2~z35'] = {(2 * cx + u, 2 * TD + 8 + w, 2 * (hip + 10) + h): c for (u, w, h), c in V.items()}
        return P
    return fn, fn_carried
TOOLS = {'hatchet': 'hip', 'spear': 'back', 'hammer': 'hip', 'blade': 'hip', 'boathook': 'back', 'cleaver': 'hip', 'pitchfork': 'back',
         'pickaxe': 'hip', 'sickle': 'hip', 'skinning_knife': 'hip'}     # the gathering tools beside the hatchet (Doc Tan: no fishing rod for now)

# ---------------------------------------------------------------- the Wayfolk common iron set (weapons.md, set 2)
# The starter weapons bought and looted around Hollin's Cross and Aldrath: every type, in plain forged iron, ash wood,
# leather grips, round pommels and nail heads. Common: the normal attack only. The same frame as the tools: u across,
# w forward (negative) and back, h along the weapon from the grip. Chunky, about 1.3x real size.
IRON = {   # kind: (where it is carried, the hands it takes, its stance when drawn)
    'sword': ('hip', 1, 'one_hand'), 'axe': ('hip', 1, 'one_hand'), 'mace': ('hip', 1, 'one_hand'),
    'hammer': ('hip', 1, 'one_hand'), 'dagger': ('hip', 1, 'one_hand'),
    'greatsword': ('back', 2, 'one_hand'), 'greataxe': ('back', 2, 'one_hand'), 'warhammer': ('back', 2, 'one_hand'),
    'spear': ('back', 2, 'polearm'),
    'bow': ('back', 2, 'bow'),       # one bow; its damage to speed ratio is a stat, not a model
    'heavy_crossbow': ('back', 2, 'crossbow'),
    'pistol': ('holster', 1, 'pistol'),
    'rifle': ('back', 2, 'longgun'),
    'blunderbuss': ('back', 2, 'longgun'),
    'parrying_dagger': ('hip_r', 0, 'parry'),     # the off-hand blade, sheathed at the right hip
    'shield': ('shield', 0, 'shield'), 'tower_shield': ('tower', 0, 'shield'),
}
# ---------------------------------------------------------------- tiers (one version per tier, by rarity: weapons.md)
# T1 common is the Wayfolk iron set above. T2 uncommon: contrast trim, brass fittings. T3 rare: tooled leather, rivets,
# small brass fittings. T4 epic: working parts (gauges, pipes, a glowing vial). T5 legendary: glows (and later moves).
TIERS = {2: 'uncommon', 3: 'rare', 4: 'epic', 5: 'legendary'}
BLADES = {'sword': (8, 80, 4, 10), 'dagger': (6, 34, 3, 6), 'greatsword': (16, 124, 5, 15)}   # grip half, blade end, half width, guard
def blade_tier(V, b, t, kind):
    """a sword, dagger or greatsword at tiers 2-5, in the same frame as the iron one: u thickness, w across the flat,
    h along the blade from the middle of the grip (the fist); the sword's design, scaled to each blade"""
    g, bl, hw, gw = BLADES[kind]
    L = lambda n: round(n * bl / 80)                      # lengths along the blade scale with it
    pr = {'sword': 5, 'dagger': 4, 'greatsword': 6}[kind]  # the wheel pommel's radius
    def blade(h0, h1, hw, body, edge, fuller=None, fw=0, tip=None, profile=None):
        tip = tip or 3 * hw
        for h in range(h0, h1 + 1):
            w_ = profile(h) if profile else hw
            if h >= h1 - tip: w_ = min(w_, round(hw * (h1 - h) / tip))
            for w in range(-w_, w_ + 1):
                thick = abs(w) < max(1, w_ - 1) and h < h1 - 2
                col = edge if abs(w) == w_ else body
                if fuller and abs(w) <= fw and h0 + 3 <= h < h1 - tip - 2: col = fuller(h, w) if callable(fuller) else fuller
                b(-1 if thick else 0, 1 if thick else 0, w, w, h, h, col)
    def ball(h, r, c):
        for du in range(-r, r + 1):
            for dw in range(-r, r + 1):
                for dh in range(-r, r + 1):
                    if du * du + dw * dw + dh * dh <= r * r + 1: V[(du, dw, h + dh)] = c(du, dw, dh) if callable(c) else c
    if t == 2:      # uncommon: bright steel, a brass guard with down-swept tips, brass wire round the grip, brass pommel
        b(-1, 1, -1, 1, -g, g, lambda u, w, h: 'brass' if h % 4 == 0 else 'leather_d')
        ball(-g - 3, 2 if kind != 'greatsword' else 3, lambda du, dw, dh: 'brass_l' if dh == 1 else 'brass')
        b(-2, 2, -gw, gw, g + 1, g + 3, lambda u, w, h: 'brass_d' if abs(w) < 3 else 'brass')
        for k in range(3): b(-1, 1, gw + k, gw + k, g + 1 - k, g + 2 - k, 'brass_l'); b(-1, 1, -gw - k, -gw - k, g + 1 - k, g + 2 - k, 'brass_l')
        b(-1, 1, -hw, hw, g + 4, g + 5, 'brass')                        # a brass collar at the blade's root
        blade(g + 6, L(86), hw, 'steel', 'steel_l', 'steel_d', 0)
    if t == 3:      # rare: a broader blade with a wide fuller, a riveted guard with langets, a tooled grip, a wheel pommel
        b(-2, 2, -2, 2, -g, g, lambda u, w, h: 'leather_l' if (h + w) % 3 == 0 else 'leather')
        b(-2, 2, -2, 2, -g, -g, 'leather_d'); b(-2, 2, -2, 2, g, g, 'leather_d')
        pc = -g - pr - 1
        for dw in range(-pr, pr + 1):                                       # the wheel pommel, flat to the blade's face
            for dh in range(-pr, pr + 1):
                r2 = dw * dw + dh * dh
                if r2 <= pr * pr + 1: b(-2, 2, dw, dw, pc + dh, pc + dh, 'iron_d' if r2 > (pr - 1) ** 2 else 'steel')
        V[(2, 0, pc)] = V[(-2, 0, pc)] = 'brass_l'; V[(-3, 0, pc)] = V[(3, 0, pc)] = 'brass'   # its rivet
        b(-2, 2, -gw - 2, gw + 2, g + 1, g + 4, lambda u, w, h: 'brass' if (abs(w) % 4 == 2 and abs(u) == 2 and h == g + 2) else ('iron_d' if abs(w) > gw else 'steel_d'))
        b(-2, 2, -3, 3, g + 5, g + 9, lambda u, w, h: 'brass' if (abs(u) == 2 and w == 0 and h == g + 7) else 'steel_d')   # langets
        blade(g + 5, L(90), hw + 1, 'steel', 'steel_l', 'iron_d', 1, tip=L(13))
    if t == 4:      # epic: a blackened blade with bright edges; a glowing vial set in the guard feeds a copper pipe up the
        # fuller; a little gauge on the guard; a valve on the pommel cap
        b(-1, 1, -1, 1, -g, g, lambda u, w, h: 'rubber' if h % 2 else 'black')
        b(-2, 2, -2, 2, -g - 4, -g - 1, lambda u, w, h: 'brass_d' if h == -g - 1 else 'brass')
        b(0, 0, -1, 1, -g - 6, -g - 5, 'copper'); b(-1, 1, 0, 0, -g - 6, -g - 6, 'copper')     # the valve wheel
        b(-3, 3, -gw - 1, gw + 1, g + 1, g + 4, lambda u, w, h: 'black_d' if abs(w) > gw - 2 else 'black')
        b(-3, 3, -2, 2, g + 1, g + 6, lambda u, w, h: 'glass_l' if abs(u) == 3 or abs(w) == 2 else 'potion')   # the vial
        b(-3, 3, -2, 2, g + 7, g + 7, 'brass')
        gc = gw - 2 if gw >= 9 else None                                    # the gauge, on the guard's arm (not on a dagger)
        if gc:
            for dw in range(-3, 4):
                for dh in range(-3, 4):
                    if dw * dw + dh * dh <= 10: V[(-4, gc + dw, g + 3 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
            V[(-5, gc, g + 3)] = V[(-5, gc + 1, g + 4)] = 'red'               # its needle
        blade(g + 8, L(88), hw, 'black', 'steel_l', lambda h, w: 'copper' if h % 9 else 'copper_d', 1, tip=L(12))
        for h in range(g + 10, L(66), 8): V[(0, 0, h)] = 'potion'          # the vial's light seen through the pipe's ports
    if t == 5:      # legendary: blued steel with glowing runes down the fuller, gilt wings for a guard round an arcane
        # crystal, a crystal pommel; the blade swells a little before the point
        b(-1, 1, -1, 1, -g, g, lambda u, w, h: 'gilt' if h % 3 == 0 else 'blued_d')
        for dh in range(-4, 5):                                             # the pommel crystal, a long diamond
            r = 3 - abs(dh) * 3 // 4
            b(-r, r, -r, r, -g - 5 + dh, -g - 5 + dh, 'arc' if abs(dh) < 3 else 'arc_d')
        n = gw + 4
        for k in range(n):                                                  # gilt wings sweeping up and out
            lift = (k * k) * 14 // (28 * n)
            b(-2, 2, k, k, g + 1 + lift, g + 3 + lift, 'gilt' if k < n - 2 else 'brass_l'); b(-2, 2, -k, -k, g + 1 + lift, g + 3 + lift, 'gilt' if k < n - 2 else 'brass_l')
        for dh in range(-3, 4):                                             # the crystal in the guard
            r = 2 - abs(dh) * 2 // 3
            b(-3, 3, -r, r, g + 5 + dh, g + 5 + dh, 'arc')
        rune = {0: (0,), 1: (-1, 1), 2: (0,), 3: (-1, 0, 1), 4: ()}
        blade(g + 9, L(96), hw + 1, 'blued', 'blued_l', lambda h, w: 'arc' if w in rune[h % 5] else 'arc_d', 1, tip=L(14),
              profile=lambda h: hw + 1 if h < L(66) else (hw + 2 if h < L(80) else hw + 1))
    return V

AXES = {   # haft from, haft to, grip half, head's lowest and highest rows, reach of the bit, double-bitted
    'axe': (-12, 42, 7, 28, 45, 11, False), 'greataxe': (-60, 74, 10, 52, 77, 14, True)}
def axe_tier(V, b, t, kind, floor=999):
    """an axe or greataxe at tiers 2-5, in the iron axe's frame: the haft along h, the bit out along -w (both ways
    when double), u its thickness; the sword's tier steps in an axe's terms"""
    a0, a1, gh, r0, r1, R, double = AXES[kind]
    a0 = max(a0, -floor + 3)                             # the butt stays clear of the ground when held
    hc = (r0 + r1) // 2
    def haft(wood, wood_d, grip, rings=()):
        for h in range(a0, top):
            if -gh <= h <= gh: c = grip(h) if callable(grip) else grip
            elif h in rings: c = rings[h]
            else: c = wood_d if h % 11 == 0 else wood
            b(-1, 1, -1, 1, h, h, c)
    def bit(body, edge, eye, extra=0, rune=None, spike=None):
        # a flaring bit: a narrow neck at the eye widening toward a convex edge, horns at its ends; a single axe drops a
        # beard below; the eye a short socket round the haft
        H = (r1 - r0) // 2 + (1 if t >= 3 else 0); he = max(4, H // 2 - 1); Rm = R + extra + 2
        for h in range(hc - he, hc + he + 1):
            b(-2, 2, -3, 3, h, h, lambda u, w, hh: eye(u, w, hh) if callable(eye) else eye)
        for o in ((-1, 1) if double else (-1,)):
            for w in range(4, Rm + 1):
                f = (w - 4) / max(1, Rm - 4)
                up = he + round((H - he) * f ** 0.8); dn = up + (round(4 * f) if not double else 0)     # the beard
                for h in range(hc - dn, hc + up + 1):
                    d = (h - hc) / (dn if h < hc else up or 1)
                    reach = Rm - round(2.5 * d * d)                      # the edge bulges out at the middle
                    if w > reach: continue
                    if w >= reach - 1: c = edge
                    elif rune and rune(w, h): c = rune(w, h)
                    else: c = body
                    thick = w < 4 + (Rm - 4) // 3 and t >= 3          # a thicker cheek near the eye on the better tiers
                    b(-1 if thick else 0, 1 if thick else 0, o * w, o * w, h, h, c)
        if spike and not double:                             # a back spike behind the eye
            for k in range(8):
                r = 1 if k < 6 else 0
                b(-r, r, 4 + k, 4 + k, hc - r, hc + r, spike)
    top = hc + max(4, (r1 - r0) // 2 - 1) + 1
    if t == 2:      # uncommon: a bright steel head, brass langets down the haft, brass-wired grip, a brass butt cap
        haft('ash', 'ash_d', lambda h: 'brass' if h % 4 == 0 else 'leather_d')
        bit('steel', 'steel_l', 'steel_d')
        b(-2, 2, -2, 2, top, top + 1, 'brass_l')
        el = hc - max(4, (r1 - r0) // 2 - 1)
        for h in range(el - 8, el): V[(2, 0, h)] = V[(-2, 0, h)] = 'brass'           # the langets
        b(-2, 2, -2, 2, el - 2, el - 1, 'brass')
        b(-2, 2, -2, 2, a0 - 2, a0 - 1, 'brass')
    if t == 3:      # rare: a dark haft ringed in iron, a broad riveted bit with a back spike, a tooled grip, a riveted cap
        rings = {h: 'iron_d' for h in range(a0 + 4, a1, 14)}
        haft('wood', 'wood_d', lambda h: 'leather_l' if (h % 3 == 0) else 'leather', rings)
        bit('steel', 'steel_l', lambda u, w, h: 'brass' if (abs(u) == 2 and w in (-2, 2) and h in (hc - 3, hc + 3)) else 'iron_d', 3, spike='iron_d')
        b(-2, 2, -2, 2, top, top + 2, 'iron_d'); b(-2, 2, -2, 2, a0 - 3, a0 - 1, lambda u, w, h: 'brass' if abs(u) == 2 and w == 0 else 'iron_d')
    if t == 4:      # epic: a blackened head with a bright edge, a glowing vial in the eye, a copper pipe down the haft to a
        # gauge above the grip
        haft('black', 'black_d', lambda h: 'rubber' if h % 2 else 'black')
        bit('black', 'steel_l', lambda u, w, h: ('glass_l' if abs(w) == 2 or abs(h - hc) == 3 else 'potion') if (abs(u) == 2 and abs(w) <= 2 and abs(h - hc) <= 3) else 'black_d', 2)
        for h in range(gh + 6, hc - 4): V[(0, 2, h)] = 'copper' if h % 6 else 'copper_d'   # the pipe
        for dw in range(-3, 4):                                                          # the gauge
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(-2, dw, gh + 4 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(-3, 0, gh + 4)] = V[(-3, 1, gh + 5)] = 'red'
        b(-2, 2, -2, 2, a0 - 3, a0 - 1, lambda u, w, h: 'copper' if h == a0 - 2 else 'brass')
    if t == 5:      # legendary: a blued head with glowing runes along the bit, an arcane crystal in the eye and on top,
        # gilt bands down the haft, a crystal butt
        haft('blued_d', 'blued_d', lambda h: 'gilt' if h % 3 == 0 else 'blued_d', {h: 'gilt' for h in range(a0 + 3, a1, 9)})
        rune = lambda w, h: ('arc' if (w + h) % 4 == 0 else 'arc_d') if 8 <= w <= R + 1 and abs(h - hc) <= (r1 - r0) // 2 - 2 else None
        bit('blued', 'blued_l', lambda u, w, h: 'arc' if (abs(u) == 2 and abs(w) <= 1 and abs(h - hc) <= 2) else 'gilt', 3, rune=rune, spike='gilt')
        for dh in range(0, 7):                                                           # the crystal on top
            r = 2 - dh // 3
            b(-r, r, -r, r, top + dh, top + dh, 'arc' if dh < 5 else 'arc_d')
        for dh in range(-4, 1):                                                          # the butt crystal
            r = 2 - (abs(dh + 2) + 1) // 2
            b(-r, r, -r, r, a0 - 1 + dh, a0 - 1 + dh, 'arc')
    return V

BLUNT = {   # haft from, the head's centre height, head half-length along w (hammers), head half-size
    'mace': (-12, 42, 0, 5), 'hammer': (-12, 38, 8, 4), 'warhammer': (-60, 70, 11, 6)}
def blunt_tier(V, b, t, kind, floor=999):
    """a mace, hammer or warhammer at tiers 2-5, in the iron one's frame: the haft along h, a hammer's face toward -w
    and its spike toward +w, u the thickness; the sword's tier steps in a blunt weapon's terms"""
    a0, hc, hl, hd = BLUNT[kind]
    a0 = max(a0, -floor + 3)
    gh = 7 if kind != 'warhammer' else 10
    mace = kind == 'mace'
    def haft(top, wood, wood_d, grip, rings=()):
        for h in range(a0, top):
            if -gh <= h <= gh: c = grip(h) if callable(grip) else grip
            elif h in rings: c = rings[h]
            else: c = wood_d if h % 11 == 0 else wood
            b(-1, 1, -1, 1, h, h, c)
    def flanges(n, body, edge, reach=hd + 1, core=None, h0=hc - 7, h1=hc + 7):
        dirs = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)][:n]
        b(-2, 2, -2, 2, h0 - 2, h1 + 1, core or body)                    # the socket
        for du, dw in dirs:
            rr = reach if du == 0 or dw == 0 else reach - 1
            for r in range(3, rr + 1):
                span = 7 - (2 if r == rr else 0) - (1 if r == rr - 1 else 0)
                b(du * r, du * r, dw * r, dw * r, hc - span, hc + span, edge if r == rr else body)
    def head(body, face, band=None, spike=None, beak=0):
        b(-hd, hd, -hl, 2, hc - hd, hc + hd, lambda u, w, h: face(u, w, h) if w == -hl else (band if band and abs(w + hl // 2) <= 1 else body))
        for k in range(hl + beak):                                        # the back spike or beak
            r = max(0, 2 - k // 3)
            drop = (k * k) // 40 if beak else 0                           # a beak curves down
            b(-r, r, 3 + k, 3 + k, hc - r - drop, hc + r - drop, spike or body)
    def gauge(h):
        for dw in range(-3, 4):
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(-2, dw, h + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(-3, 0, h)] = V[(-3, 1, h + 1)] = 'red'
    def crystal(h, up, n=6):
        for dh in range(n):
            r = 2 - dh // 3
            b(-r, r, -r, r, h + (dh if up else -dh), h + (dh if up else -dh), 'arc' if dh < n - 1 else 'arc_d')
    top = hc - (7 if mace else hd)                                         # where the haft meets the head
    if t == 2:      # uncommon: bright steel, brass collar, band and butt cap, brass-wired grip
        haft(top, 'ash', 'ash_d', lambda h: 'brass' if h % 4 == 0 else 'leather_d')
        if mace: flanges(6, 'steel', 'steel_l'); b(-1, 1, -1, 1, hc + 8, hc + 9, 'brass_l')
        else: head('steel', lambda u, w, h: 'steel_l', band='brass')
        b(-2, 2, -2, 2, top - 2, top - 1, 'brass'); b(-2, 2, -2, 2, a0 - 2, a0 - 1, 'brass')
    if t == 3:      # rare: an iron-ringed dark haft, a tooled grip; the mace grows 8 flanges and a top spike, the hammer
        # a waffled face, a riveted band and a curved beak
        rings = {h: 'iron_d' for h in range(a0 + 4, top, 14)}
        haft(top, 'wood', 'wood_d', lambda h: 'leather_l' if h % 3 == 0 else 'leather', rings)
        if mace:
            flanges(8, 'steel', 'steel_l', hd + 2)
            for k in range(6): r = 1 if k < 4 else 0; b(-r, r, -r, r, hc + 9 + k, hc + 9 + k, 'steel_l')
        else:
            head('steel', lambda u, w, h: 'iron_d' if (u + h) % 2 else 'steel_l', band='iron_d', spike='steel_d', beak=3)
            for u in (-hd, hd): V[(u, -hl // 2, hc - hd + 1)] = V[(u, -hl // 2, hc + hd - 1)] = 'brass'
        b(-2, 2, -2, 2, top - 3, top - 1, 'iron_d'); b(-2, 2, -2, 2, a0 - 3, a0 - 1, lambda u, w, h: 'brass' if abs(u) == 2 and w == 0 else 'iron_d')
    if t == 4:      # epic: blackened; the mace a cage of flanges round a glowing vial, the hammer a piston face and a vial
        # in its cheek; a copper pipe down the haft to a gauge
        haft(top, 'black', 'black_d', lambda h: 'rubber' if h % 2 else 'black')
        if mace:
            flanges(8, 'black', 'steel_l', hd + 2, core='potion')
            b(-1, 1, -1, 1, hc + 8, hc + 10, 'brass')
        else:
            head('black', lambda u, w, h: 'brass' if max(abs(u), abs(h - hc)) < hd - 1 else 'black_d', band='copper')
            b(-hd + 1, hd - 1, -hl - 2, -hl - 1, hc - hd + 1, hc + hd - 1, lambda u, w, h: 'steel_l' if w == -hl - 2 else 'steel_d')   # the piston plate
            for dw in range(-2, 1):
                for dh in range(-2, 3): V[(-hd - 1, -hl // 2 + dw, hc + dh)] = 'potion' if abs(dh) < 2 and dw == -1 else 'glass_l'
        for h in range(gh + 6, top - 1): V[(0, 2, h)] = 'copper' if h % 6 else 'copper_d'
        gauge(gh + 4)
        b(-2, 2, -2, 2, a0 - 3, a0 - 1, lambda u, w, h: 'copper' if h == a0 - 2 else 'brass')
    if t == 5:      # legendary: blued and gilt; the mace a star of gilt flanges round an arcane core, the hammer runes and a
        # crystal set in its face; crystals on top and at the butt
        haft(top, 'blued_d', 'blued_d', lambda h: 'gilt' if h % 3 == 0 else 'blued_d', {h: 'gilt' for h in range(a0 + 3, top, 9)})
        if mace:
            flanges(8, 'gilt', 'brass_l', hd + 3, core='arc')
            crystal(hc + 9, True)
        else:
            head('blued', lambda u, w, h: 'arc' if max(abs(u), abs(h - hc)) <= 1 else 'blued_l', band='gilt', spike='gilt')
            for u in (-hd, hd):
                for w in range(-hl + 2, 1):
                    for h in range(hc - hd + 2, hc + hd - 1):
                        if (w + h) % 3 == 0: V[(u, w, h)] = 'arc'
            crystal(hc + hd + 1, True)
        crystal(a0 - 1, False, 5)
    return V

def spear_tier(V, b, t, floor=999):
    """the spear at tiers 2-5, in the iron one's frame: haft along h, the leaf head flat across w, u the thickness"""
    a0 = max(-70, -floor + 3)
    s0, h0, top = 76, 83, {2: 106, 3: 110, 4: 110, 5: 114}[t]       # socket, head start, point
    hw = {2: 4, 3: 4, 4: 5, 5: 5}[t]
    mid = h0 + (top - h0) * 2 // 5                                    # widest point of the leaf
    def width(h):
        if h <= mid: return min(hw, 1 + (h - h0) * hw // max(1, mid - h0))
        return max(0, round(hw * (top - h) / (top - mid)))
    def head(body, edge, rib, fuller=None, rune=None):
        for h in range(h0, top + 1):
            w_ = width(h)
            for w in range(-w_, w_ + 1):
                c = edge if abs(w) == w_ else body
                if fuller and w == 0 and h < top - 4: c = fuller
                if rune and abs(w) == 1 and h < top - 6 and h % 3 == 0: c = rune
                V[(0, w, h)] = c
            if h < top - 2: b(-1, 1, 0, 0, h, h, rib if not (fuller and h < top - 4) else fuller)
    def haft(wood, wood_d, grip, rings={}):
        for h in range(a0, s0):
            if -8 <= h <= 8: c = grip(h)
            elif h in rings: c = rings[h]
            else: c = wood_d if h % 11 == 0 else wood
            b(-1, 1, -1, 1, h, h, c)
    def wings(c, reach=5):                                            # parrying lugs below the head
        for k in range(1, reach + 1):
            b(0, 0, -1 - k, -1 - k, s0 + 3 - k // 2, s0 + 4 - k // 2, c); b(0, 0, 1 + k, 1 + k, s0 + 3 - k // 2, s0 + 4 - k // 2, c)
    def crystal(h, up, n=6):
        for dh in range(n):
            r = 2 - dh // 3
            b(-r, r, -r, r, h + (dh if up else -dh), h + (dh if up else -dh), 'arc' if dh < n - 1 else 'arc_d')
    if t == 2:      # uncommon: a bright steel leaf, a brass socket and collar, brass rings and a wired grip
        haft('ash', 'ash_d', lambda h: 'brass' if h % 4 == 0 else 'leather_d', {h: 'brass' for h in (a0 + 10, 40)})
        b(-2, 2, -2, 2, s0, h0 - 1, lambda u, w, h: 'brass_l' if h == h0 - 1 else 'brass')
        head('steel', 'steel_l', 'steel_d')
        b(-2, 2, -2, 2, a0 - 3, a0 - 1, 'brass')
    if t == 3:      # rare: a longer leaf with a dark fuller, parrying wings, an iron-ringed dark haft, a butt spike
        haft('wood', 'wood_d', lambda h: 'leather_l' if h % 3 == 0 else 'leather', {h: 'iron_d' for h in range(a0 + 4, s0, 14)})
        b(-2, 2, -2, 2, s0, h0 - 1, lambda u, w, h: 'brass' if abs(u) == 2 and w == 0 and h % 3 == 0 else 'iron_d')
        wings('steel_d', 4)
        head('steel', 'steel_l', 'steel', fuller='iron_d')
        for k in range(6): r = 1 if k < 3 else 0; b(-r, r, -r, r, a0 - 1 - k, a0 - 1 - k, 'iron_d')
    if t == 4:      # epic: a blackened leaf with steel edges, a glowing vial in the socket, a copper pipe to a gauge
        haft('black', 'black_d', lambda h: 'rubber' if h % 2 else 'black')
        b(-2, 2, -2, 2, s0 - 6, h0 - 1, lambda u, w, h: 'potion' if abs(w) < 2 and abs(u) == 2 and s0 - 5 <= h <= s0 - 1 else ('brass' if h in (s0 - 6, h0 - 1) else 'black_d'))
        wings('steel_l', 4)
        head('black', 'steel_l', 'black_d', fuller='copper')
        for h in range(14, s0 - 6): V[(0, 2, h)] = 'copper' if h % 6 else 'copper_d'
        for dw in range(-3, 4):
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(-2, dw, 12 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(-3, 0, 12)] = V[(-3, 1, 13)] = 'red'
        b(-2, 2, -2, 2, a0 - 3, a0 - 1, lambda u, w, h: 'copper' if h == a0 - 2 else 'brass')
    if t == 5:      # legendary: a blued leaf with arc runes, gilt wings and socket, crystals at the socket and the butt
        haft('blued_d', 'blued_d', lambda h: 'gilt' if h % 3 == 0 else 'blued_d', {h: 'gilt' for h in range(a0 + 3, s0, 9)})
        b(-2, 2, -2, 2, s0, h0 - 1, lambda u, w, h: 'arc' if abs(u) == 2 and abs(w) < 1 and h == s0 + 3 else 'gilt')
        wings('gilt', 6)
        head('blued', 'blued_l', 'blued_d', fuller='blued_d', rune='arc')
        crystal(a0 - 1, False, 5)
    return V

def hammer_line(V, b, t, kind, floor=999):
    """the hammer and warhammer at every tier, after Doc Tan's T4 reference: a long double-faced head with vented
    ends, a strap round its middle, a bracket under it; haft along h, the head long along w, u the thickness"""
    big = kind == 'warhammer'
    a0, hc = (-60, 70) if big else (-12, 38)
    a0 = max(a0, -floor + 3)
    L, hd, hh, gh, D, S = (15, 6, 7, 10, 16, 6) if big else (10, 4, 5, 7, 10, 4)
    P = {1: dict(body='iron', face='iron_l', vent=None, n=0, band='iron_d', inlay=None, rivet='iron_l', wood='ash', wood_d='ash_d', grip=lambda h: 'leather', rings={}, trim='iron_d', br=None),
         2: dict(body='steel', face='steel_l', vent=None, n=0, band='brass', inlay=None, rivet='brass_l', wood='ash', wood_d='ash_d', grip=lambda h: 'brass' if h % 4 == 0 else 'leather_d', rings={}, trim='brass', br='langet'),
         3: dict(body='steel', face='steel_l', vent='iron_d', n=2, band='bronze', inlay=None, rivet='brass', wood='wood', wood_d='wood_d', grip=lambda h: 'leather_l' if h % 3 == 0 else 'leather', rings={h: 'iron_d' for h in range(a0 + 4, hc - hh - 4, 14)}, trim='iron_d', br='iron_d'),
         4: dict(body='ivory', face='ivory_d', vent='black', n=4, band='copper', inlay='teal', rivet='gilt', wood='black', wood_d='black_d', grip=lambda h: 'rubber' if h % 2 else 'black', rings={h: 'gilt' for h in (0 + gh + 2, (gh + hc) // 2)}, trim='gilt', br='gilt'),
         5: dict(body='ivory', face='ivory_d', vent='arc', n=4, band='blued', inlay='arc', rivet='gilt', wood='blued_d', wood_d='blued_d', grip=lambda h: 'gilt' if h % 3 == 0 else 'blued_d', rings={h: 'gilt' for h in range(a0 + 3, hc - hh - 4, 9)}, trim='gilt', br='gilt')}[t]
    hb = hc - hh                                                       # the head's underside
    for h in range(a0, hb):                                            # the haft
        c = P['grip'](h) if -gh <= h <= gh else P['rings'].get(h, P['wood_d'] if h % 11 == 0 else P['wood'])
        b(-1, 1, -1, 1, h, h, c)
    vents = {L - 2 - 2 * k for k in range(P['n'])}
    for w in range(-L, L + 1):                                         # the head, bevelled, its ends chamfered
        for u in range(-hd, hd + 1):
            for h in range(hb, hc + hh + 1):
                eu, eh, ew = abs(u) == hd, abs(h - hc) == hh, abs(w) == L
                if eu and eh or ew and (eu or eh): continue
                c = P['face'] if ew else P['body']
                if t == 5 and ((abs(u) >= hd - 1 and abs(h - hc) >= hh - 1) or (abs(w) >= L - 1 and (abs(u) >= hd - 1 or abs(h - hc) >= hh - 1))): c = 'gilt'
                V[(u, w, h)] = c
    for w0 in vents:                                                   # vent slots cut into the sides and top
        for w in (w0, -w0):
            for h in range(hb + 2, hc + hh - 1):
                for u in (-hd, hd): V.pop((u, w, h), None); V[(u - (1 if u > 0 else -1), w, h)] = P['vent']
            for u in range(-hd + 2, hd - 1):
                for h in (hb, hc + hh): V.pop((u, w, h), None); V[(u, w, h + (1 if h == hb else -1))] = P['vent']
    for w in range(-2, 3):                                             # the strap round the middle
        for u in range(-hd - 1, hd + 2):
            for h in range(hb - 1, hc + hh + 2):
                eu, eh = abs(u) == hd + 1, abs(h - hc) == hh + 1
                if eu and eh or not (eu or eh): continue
                c = P['inlay'] if P['inlay'] and w == 0 else P['band']
                if abs(w) == 2 and ((eu and abs(h - hc) == hh - 1) or (eh and abs(u) == hd - 1)): c = P['rivet']
                V[(u, w, h)] = c
    b(-2, 2, -2, 2, hb - 3, hb - 1, P['trim'])                         # the collar
    def line(w0, h0, w1, h1, c, us=(0,)):
        n = max(abs(w1 - w0), abs(h1 - h0))
        for k in range(n + 1):
            for u in us: V[(u, round(w0 + (w1 - w0) * k / n), round(h0 + (h1 - h0) * k / n))] = c
    if P['br'] == 'langet':                                            # T2: two brass straps down the haft
        for w in (-2, 2): b(-1, 1, w, w, hb - 9, hb - 4, 'brass')
    elif P['br']:                                                      # T3+: a diamond bracket under the head
        c, top, bot = P['br'], hb - 2, hb - 2 - D
        mid = (top + bot) // 2
        for sg in (-1, 1):
            line(0, bot, sg * S, mid, c); line(sg * S, mid, sg * 2, top, c)
            if t >= 4:                                                 # curls and knobs off the corners
                line(sg * S, mid, sg * (S + 2), mid - 1, c); V[(0, sg * (S + 3), mid - 2)] = c; V[(0, sg * (S + 2), mid - 3)] = c
                b(-1, 1, sg * S, sg * S, mid, mid, c)
                V[(0, sg * (S - 1), top)] = c
                for k in range(1, 3): V[(0, sg * (L - 3 - k), hb - k)] = c   # spurs up into the head's belly
            if t == 5:                                                 # an outer wing
                line(0, bot - 3, sg * (S + 4), mid + 1, c); line(sg * (S + 4), mid + 1, sg * (L - 2), hb - 1, c)
        b(-1, 1, -1, 1, bot - 1, bot, c)
    if t == 1: b(-2, 2, -2, 2, a0 - 2, a0 - 1, 'iron_d')
    if t == 2: b(-2, 2, -2, 2, a0 - 2, a0 - 1, 'brass')
    if t == 3: b(-2, 2, -2, 2, a0 - 3, a0 - 1, lambda u, w, h: 'brass' if abs(u) == 2 and w == 0 else 'iron_d')
    if t == 4:                                                         # a gilt pommel with a teal stone and a tassel
        b(-2, 2, -2, 2, a0 - 4, a0 - 1, lambda u, w, h: 'teal' if h == a0 - 2 and (abs(u) == 2) != (abs(w) == 2) and min(abs(u), abs(w)) == 0 else 'gilt')
        b(-1, 1, -1, 1, a0 - 5, a0 - 5, 'gilt')
        for k in range(4): V[(0, 0, a0 - 6 - k)] = 'teal' if k < 3 else 'gilt'
    if t == 5:
        b(-2, 2, -2, 2, a0 - 2, a0 - 1, 'gilt')
        for dh in range(5):
            r = 2 - dh // 2
            b(-r, r, -r, r, a0 - 3 - dh, a0 - 3 - dh, 'arc' if dh < 4 else 'arc_d')
        for dh in range(5):
            r = 2 - dh // 2
            b(-r, r, -r, r, hc + hh + 1 + dh, hc + hh + 1 + dh, 'arc' if dh < 4 else 'arc_d')
    return V

def bow_tier(V, b, t):
    """the bow at tiers 2-5, in the iron one's frame: limbs along h bending back toward the archer (+w), the string
    behind at +w, u the limbs' width. T2 a brass-fitted recurve, T3 a horn-and-sinew composite with ivory tips,
    T4 a compound bow with cams and cables on a black riser, T5 a blued recurve with gilt inlay and an arc string"""
    L = {2: 56, 3: 58, 4: 46, 5: 60}[t]
    sg = lambda h: 1 if h > 0 else -1
    R = {2: 7, 3: 8, 4: 18, 5: 10}[t]                                  # the riser's half-length
    curl = t != 4                                                      # recurve tips curling forward (-w)
    knee = L - 10
    Wk = 10 if t != 4 else 8
    def bend(h):                                                       # back toward the archer, then a forward flick
        a = abs(h)
        if a <= R: return 0
        if a <= knee: return round(Wk * ((a - R) / (knee - R)) ** 1.7)
        return Wk - ((a - knee) ** 2 // 25 if curl else -((a - knee) // 4))
    lim = {2: ('ash', 'ash_d'), 3: ('wood', 'wood_d'), 4: ('steel_d', 'steel'), 5: ('blued', 'blued_d')}[t]
    for h in range(-L, L + 1):
        a = abs(h); w = bend(h)
        if a <= R:                                                     # the riser: deeper, bellied toward -w
            depth = 4 if t == 4 else 3
            for ww in range(w - depth, w + 1):
                for u in range(-1, 2):
                    if a <= 5: c = {2: 'brass' if h % 4 == 0 else 'leather_d', 3: 'leather_l' if h % 3 == 0 else 'leather',
                                    4: 'rubber' if h % 2 else 'black', 5: 'gilt' if h % 3 == 0 else 'blued_d'}[t]
                    else: c = {2: 'ash_d', 3: 'wood_d' if ww > w - depth else 'iron_d', 4: 'black', 5: 'gilt' if ww == w - depth else 'blued_d'}[t]
                    V[(u, ww, h)] = c
            continue
        th = 2 if a < L * 0.7 else 1
        wp = bend(h - sg(h))                                           # fill the step from the voxel row before
        for ww in range(min(w - th + 1, wp + 1), max(w, wp - 1) + 1):
            for u in range(-1, 2):
                c = lim[0]
                if t == 3 and th == 2 and ww == w: c = 'black_d'       # the horn belly
                if t == 5 and u == 0 and ww == w - th + 1 and a % 4 == 0: c = 'arc'
                if t == 5 and abs(u) == 1 and a % 8 == 2: c = 'gilt'
                if t == 2 and a in (R + 1, R + 2): c = 'brass'
                if t == 3 and a in (R + 1, R + 2, knee - 1): c = 'iron_d'
                V[(u, ww, h)] = c
    sg = lambda h: 1 if h > 0 else -1
    tips = [L, -L]
    for h in tips:                                                     # the tips
        w = bend(h)
        if t == 2: b(-1, 1, w - 1, w, h - sg(h), h + sg(h), 'brass')
        if t == 3: b(-1, 1, w - 1, w + 1, h - sg(h) * 2, h + sg(h), 'ivory')
        if t == 5:
            for k in range(4): r = 1 if k < 2 else 0; b(-r, r, w - r, w + r, h + sg(h) * (1 + k), h + sg(h) * (1 + k), 'arc' if k < 3 else 'arc_d')
    if t == 4:                                                         # cams, cables, a sight and a short stabiliser
        for h in tips:
            w = bend(h)
            for dw in range(-3, 4):
                for dh in range(-3, 4):
                    if dw * dw + dh * dh <= 10: V[(0, w + 2 + dw, h + dh)] = 'brass' if dw * dw + dh * dh > 3 else 'steel_l'
            V[(1, w + 2, h)] = V[(-1, w + 2, h)] = 'steel_l'
        ws = bend(L) + 4
        for h in range(-L, L + 1): V[(0, ws, h)] = 'cord'; V[(1, ws - 2, h)] = 'black_d'
        b(0, 0, -4, -4, 8, 13, 'brass'); V[(0, -5, 12)] = 'red'         # the sight pin
        for k in range(1, 6): V[(0, -4 - k, -7)] = 'steel'
        b(-1, 1, -11, -10, -8, -6, 'black_d')
        V[(-2, -2, 9)] = V[(-2, -2, 10)] = 'potion'; V[(-2, -2, 11)] = 'glass_l'
        return V
    ws = Wk + 1
    for h in range(-L + 4, L - 3): V[(0, ws, h)] = 'arc' if t == 5 else 'cord'
    if t == 2: V[(-2, 0, 5)] = V[(2, 0, 5)] = 'brass_l'
    if t == 3:
        for h in (-R, R): V[(-2, -1, h)] = V[(2, -1, h)] = 'brass'
        b(0, 0, -4, -4, 5, 6, 'leather_l')                             # an arrow shelf
    if t == 5:
        for dh in range(-1, 2): b(-2, 2, -4, -2, dh * 8, dh * 8, 'gilt')
        b(-1, 1, -5, -5, -1, 1, 'arc')
    return V

def crossbow_tier(V, b, t):
    """the crossbow at tiers 2-5, in the iron one's frame: the stock along h forward from the grip, the prod across u,
    the pistol grip hanging toward +w, the bolt groove on top (-w). T2 a brass-fitted steel prod with a stirrup,
    T3 a riveted stock, a windlass and a loaded bolt, T4 a black skeleton stock with pulley wheels, a steam cylinder and
    a scope, T5 a blued and gilt stock with a recurved gilt prod, crystal tips and a glowing bolt"""
    n, pw, back = {2: (62, 27, 14), 3: (64, 28, 16), 4: (64, 26, 16), 5: (66, 30, 16)}[t]
    wood, wood_d = {2: ('ash', 'ash_d'), 3: ('wood', 'wood_d'), 4: ('black', 'black_d'), 5: ('blued', 'blued_d')}[t]
    def stock(h0, h1):
        for h in range(h0, h1 + 1):
            for u in range(-1, 2):
                for w in range(-2, 3 + (1 if 8 < h < n - 6 else 0)):
                    if t == 4 and abs(u) < 1 and abs(w) < 2 and 6 < h < n - 8: continue     # the skeleton frame's hollow
                    c = wood_d if (h < 0 or h % 7 == 0) else wood
                    if w == -2 and u == 0 and h > 2: c = wood_d                            # the bolt groove
                    if t == 5 and abs(u) == 1 and w == 0 and h % 5 == 0 and h > 4: c = 'arc'
                    if t == 5 and w == 2 and h % 6 == 0: c = 'gilt'
                    V[(u, w, h)] = c
    stock(-back, n)
    b(-2, 2, -2, 3, n - 10, n, lambda u, w, h: {2: 'ash_d', 3: 'iron_d', 4: 'black_d', 5: 'gilt'}[t] if abs(u) == 2 else wood)   # the nose block
    b(-1, 1, 3, 6, -4, 2, lambda u, w, h: {2: 'brass' if h % 3 == 0 else 'leather_d', 3: 'leather_l' if h % 2 else 'leather',
                                            4: 'rubber' if h % 2 else 'black', 5: 'gilt' if h % 3 == 0 else 'blued_d'}[t])
    for k in range(3): V[(0, 3 + k, 4 + k // 2)] = {2: 'brass', 3: 'iron_d', 4: 'steel_l', 5: 'gilt'}[t]   # the trigger lever
    b(-2, 2, -3, 3, -back - 2, -back - 1, {2: 'brass', 3: 'iron_d', 4: 'steel_d', 5: 'gilt'}[t])         # the butt plate
    prod, tipc = {2: ('steel', 'steel_l'), 3: ('steel', 'steel_l'), 4: ('steel_d', 'steel_l'), 5: ('gilt', 'brass_l')}[t]
    curl = t in (3, 5)
    def ph(u):                                                         # the prod's h at u: bowed forward, recurved tips
        a = abs(u); hh = n - 4 + round(4 * (1 - (a / pw) ** 2))
        if curl and a > pw - 5: hh += (a - (pw - 5)) ** 2 // 4
        return hh
    for u in range(-pw, pw + 1):
        th = 3 if abs(u) < pw * 0.4 else (2 if abs(u) < pw * 0.75 else 1)
        ww = 2 if abs(u) < pw * 0.5 else 1
        b(u, u, -ww, ww, ph(u), ph(u) + th, lambda uu, w, hh: tipc if abs(uu) >= pw - 1 else (
            {2: 'brass', 3: 'iron_d', 4: 'copper', 5: 'arc'}[t] if (abs(w) == ww and hh == ph(uu) + th and abs(uu) % 6 == 3) else prod))
    b(-3, 3, -3, 3, n - 6, n - 2, {2: 'brass', 3: 'iron_d', 4: 'black_d', 5: 'gilt'}[t])                  # the prod's lath block
    draw = n - 14                                                      # where the string is spanned
    sc = 'arc' if t == 5 else 'cord'
    tips = [u for u in (-pw, pw)]
    for u in range(-pw + 1, pw):
        V[(u, 0, draw + round((ph(pw) - draw) * abs(u) / pw))] = sc    # spanned: straight from each tip to the nut
    b(-1, 1, -3, -3, draw - 2, draw, 'iron_d' if t < 5 else 'gilt')    # the nut
    if t in (2, 3):                                                    # the stirrup at the nose
        c = 'brass' if t == 2 else 'iron_d'
        for k in range(-4, 5): V[(k, 0, n + 7)] = c
        for k in range(1, 7): V[(-4, 0, n + k)] = V[(4, 0, n + k)] = c
    if t == 2:
        for h in (8, 24, 40): b(-2, 2, -2, 2, h, h, 'brass')
    if t >= 3 and t != 4:                                              # a loaded bolt in the groove
        bc = 'arc' if t == 5 else 'ash_d'
        for h in range(draw - 1, n + 4): V[(0, -3, h)] = bc
        b(-1, 1, -3, -3, n + 4, n + 5, 'arc_d' if t == 5 else 'iron_l'); V[(0, -3, n + 6)] = 'arc' if t == 5 else 'iron_l'
        V[(1, -3, draw)] = V[(-1, -3, draw)] = 'red' if t == 3 else 'arc'
    if t == 3:                                                         # a windlass at the butt, rivets on the stock
        b(-4, 4, -1, 1, -back - 5, -back - 3, 'iron_d')
        for sgn in (-1, 1): b(sgn * 5, sgn * 7, 0, 0, -back - 4, -back - 4, 'iron'); V[(sgn * 7, 1, -back - 4)] = V[(sgn * 7, 2, -back - 4)] = 'wood_d'
        for h in range(6, n - 8, 8): V[(2, 0, h)] = V[(-2, 0, h)] = 'brass'
    if t == 4:                                                         # pulley wheels, cables, a steam cylinder and a scope
        for sgn in (-1, 1):
            u0 = sgn * pw
            for du in range(-3, 4):
                for dh in range(-3, 4):
                    if du * du + dh * dh <= 10: V[(u0 + du, 0, ph(pw) + dh)] = 'brass' if du * du + dh * dh > 3 else 'steel_l'
            for u in range(1, pw): V[(sgn * u, 1, draw + 2 + round((ph(pw) - draw - 2) * u / pw))] = 'black_d'
        for h in range(4, 40): b(-1, 1, 3, 4, h, h, 'copper' if h % 8 else 'copper_d')             # the cylinder under the stock
        b(-2, 2, 3, 5, 40, 42, 'brass')
        for dw in range(-3, 4):
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(-2, 1 + dw, 22 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(-3, 1, 22)] = 'red'
        for h in range(4, 26): b(0, 0, -5, -5, h, h, 'brass')                                       # the scope
        b(-1, 1, -6, -4, 4, 6, 'brass'); b(-1, 1, -6, -4, 24, 26, 'brass'); V[(0, -5, 3)] = V[(0, -5, 27)] = 'glass_l'
        for h in range(draw - 1, n + 4): V[(0, -3, h)] = 'steel_l'
        b(-1, 1, -3, -3, n + 4, n + 5, 'potion')
    if t == 5:                                                         # crystal tips and a crystal at the nose
        for sgn in (-1, 1):
            for k in range(4): r = 1 if k < 2 else 0; b(sgn * (pw + 1 + k) - r, sgn * (pw + 1 + k) + r, -r, r, ph(pw), ph(pw), 'arc' if k < 3 else 'arc_d')
        for k in range(5): r = 2 - k // 2; b(-r, r, -r, r, n + 1 + k, n + 1 + k, 'arc' if k < 4 else 'arc_d')
        for dh in (-1, 0, 1): b(-2, 2, -2, 2, -back + 2 + dh * 0, -back + 2, 'gilt')
    return V

def pistol_shape(t):
    """the pistol at tiers 1-5 (docs/weapons.md, Guns): its own frame, h forward along the barrel, w up (the barrel
    above, the grip down from it), u across (+u the right side, where the lock sits). iron_shape turns it so the grip
    runs through the fist. T1 a scrap pipe pistol with a smouldering match, T2 a flintlock, T3 a pepperbox,
    T4 a Ferrin steam pistol, T5 an arcane pistol with a crystal cylinder"""
    import math
    V = {}
    def b(u0, u1, w0, w1, h0, h1, c):
        for u in range(u0, u1 + 1):
            for w in range(w0, w1 + 1):
                for h in range(h0, h1 + 1): V[(u, w, h)] = c(u, w, h) if callable(c) else c
    WC = 5                                                             # the barrel's axis
    def barrel(h0, h1, c, cd, r=2, bands=(), bc=None):                 # a round barrel, its bore dark at the muzzle
        for h in range(h0, h1 + 1):
            for u in range(-r, r + 1):
                for w in range(WC - r, WC + r + 1):
                    if abs(u) == r and abs(w - WC) == r: continue
                    V[(u, w, h)] = bc if h in bands else (cd if (u + w + h) % 5 == 0 else c)
        b(-1, 1, WC - 1, WC + 1, h1, h1, 'black_d') if r >= 2 else None
        V[(0, WC, h1)] = 'black_d'
    def grip(c, cd, top=2, bot=-12, lean=4, cap=None):                 # down from the barrel, its butt swept back
        for w in range(bot, top + 1):
            dh = (top - w) * lean // 12
            b(-1, 1, w, w, -6 - dh, 1 - dh, lambda u, ww, h: cd if (h + ww) % 4 == 0 else c)
        if cap: b(-2, 2, bot - 1, bot, -7 - (top - bot) * lean // 12, 2 - (top - bot) * lean // 12, cap)
    def guard(c):                                                      # the trigger and its guard
        for h in range(2, 10): V[(0, -3, h)] = c
        for w in (-2, -1, 0, 1): V[(0, w, 10)] = c
        V[(0, 1, 5)] = V[(0, 0, 5)] = V[(0, -1, 6)] = 'iron_d'
    if t == 1:      # a scrap pipe pistol: a pipe on a rough block, wire wraps, a match cord smouldering in its clamp
        barrel(-3, 32, 'iron_d', 'iron', bands=(8, 18, 27), bc='iron_l')
        b(-1, 1, 1, 2, -8, 14, 'wood_d')                                # the block it is lashed to
        for h in (4, 12):
            for u in range(-3, 4):
                for w in range(1, 9):
                    if abs(u) == 3 or w in (1, 8): V[(u, w, h)] = 'cord'
        grip('wood', 'wood_d', top=1, bot=-11, lean=3)
        guard('iron_d')
        b(3, 3, 5, 9, -5, -4, 'iron_d'); V[(3, 10, -4)] = 'cord'; V[(3, 10, -3)] = 'glow'; V[(3, 11, -3)] = 'glow'
    if t == 2:      # a flintlock: a walnut stock under a steel barrel, brass furniture, the lock on the right
        barrel(-4, 40, 'steel', 'steel_d', bands=(38, 39, 40), bc='brass')
        b(-1, 1, 1, 3, -8, 34, lambda u, w, h: 'wood_d' if h % 9 == 0 else 'wood')   # the fore-stock
        grip('wood', 'wood_d', top=2, bot=-12, lean=5, cap='brass')
        guard('brass')
        b(2, 2, 1, 6, -6, 4, lambda u, w, h: 'brass' if (w, h) in ((1, -6), (6, 4)) else 'steel_d')   # the lock plate
        b(3, 3, 6, 9, -4, -3, 'steel_l'); V[(3, 10, -2)] = V[(3, 10, -1)] = 'iron_d'     # the cock and its flint
        b(3, 3, 6, 8, 1, 2, 'steel'); V[(3, 6, 0)] = 'steel_d'           # frizzen and pan
        for h in range(4, 35): V[(0, 0, h)] = 'iron_d'                  # the ramrod
        V[(-2, 2, 24)] = V[(2, 2, 24)] = 'brass'
        for h in (16, 30): b(-2, 2, 1, 3, h, h, lambda u, w, hh: 'brass' if abs(u) == 2 or w == 1 else V.get((u, w, hh), 'brass'))
    if t == 3:      # a pepperbox: six barrels round a spindle, a brass frame, a bar hammer on top
        for k in range(6):
            a = k * math.pi / 3
            du, dw = round(2.6 * math.cos(a)), round(2.6 * math.sin(a))
            b(du - (1 if du > 0 else 0), du + (1 if du < 0 else 0), WC + dw, WC + dw, 2, 28, lambda u, w, h: 'steel_l' if h % 7 == 0 else 'steel')
            V[(du, WC + dw, 28)] = 'black_d'
        b(-1, 1, WC - 1, WC + 1, 2, 27, 'steel_d')                      # the spindle core
        for h in (1, 2, 15): b(-4, 4, WC - 4, WC + 4, h, h, lambda u, w, hh: 'brass' if u * u + (w - WC) ** 2 <= 17 else None)
        for k in list(V):
            if V[k] is None: del V[k]
        b(-2, 2, 1, 6, -7, 0, 'brass')                                  # the frame behind the barrels
        for h in range(-8, 10): V[(0, 10, h)] = 'steel_d'               # the bar hammer
        b(-1, 1, 9, 10, -9, -8, 'steel_l')
        grip('wood_d', 'black_d', top=1, bot=-12, lean=4, cap='brass')
        for w in (-3, -8): V[(2, w, -5 - (1 - w) * 4 // 12)] = V[(-2, w, -5 - (1 - w) * 4 // 12)] = 'brass'
        guard('brass')
    if t == 4:      # a Ferrin steam pistol: a finned black barrel, a copper pressure tank below it, a gauge and a valve
        barrel(-4, 42, 'black', 'black_d', bands=tuple(range(12, 34, 3)), bc='steel_l')
        for h in range(12, 34, 3): b(-3, 3, 2, 8, h, h, lambda u, w, hh: 'steel_l' if max(abs(u), abs(w - WC)) == 3 else V.get((u, w, hh), 'black'))
        for h in range(-2, 24): b(-2, 2, -1, 2, h, h, lambda u, w, hh: 'copper_d' if hh % 6 == 0 else ('copper' if abs(u) + abs(w - 0.5) < 4 else 'copper_d'))   # the tank
        b(-2, 2, -1, 2, 24, 25, 'brass')
        for dw in range(-3, 4):
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(3, WC + dw, -1 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(4, WC, -1)] = V[(4, WC + 1, 0)] = 'red'
        b(-1, 1, 8, 9, -6, -3, 'brass'); V[(0, 10, -5)] = V[(0, 10, -4)] = 'red'   # the valve wheel
        for dh in range(3): V[(-3, 0, 10 + dh)] = 'potion' if dh < 2 else 'glass_l'
        grip('rubber', 'black', top=2, bot=-12, lean=4, cap='steel_d')
        guard('steel_l')
    if t == 5:      # an arcane pistol: a blued barrel with gilt bands and glowing runes, a crystal cylinder, a gilt grip
        barrel(-4, 40, 'blued', 'blued_d', bands=(0, 14, 28, 39, 40), bc='gilt')
        for h in range(4, 38, 3): V[(0, WC + 2, h)] = 'arc'; V[(2, WC, h + 1)] = V[(-2, WC, h + 1)] = 'arc'
        for h in range(-3, 6):
            for u in range(-3, 4):
                for w in range(WC - 3, WC + 4):
                    if u * u + (w - WC) ** 2 <= 10: V[(u, w, h)] = 'arc' if (u + w + h) % 3 else 'arc_d'
        b(-1, 1, 1, 2, -6, 34, lambda u, w, h: 'gilt' if h % 6 == 0 else 'blued_d')
        grip('blued_d', 'gilt', top=2, bot=-12, lean=5, cap='gilt')
        for k in range(4): r = 1 if k < 2 else 0; b(-r, r, -14 - k, -14 - k, -12 - r, -12 + r, 'arc' if k < 3 else 'arc_d')
        guard('gilt')
        for dh in (41, 42): V[(0, WC, dh)] = 'arc'
    return V

def musket_shape(t):
    """the musket at tiers 1-5 (docs/weapons.md, Guns), in the weapon frame: h forward along the barrel from the fist at
    the stock's wrist, w up (the barrel on top), u across (+u the right side and its lock). The butt runs back and
    drops. T1 a cracked matchlock, T2 a flintlock musket, T3 a fine musket with a socket bayonet, T4 a Ferrin steam
    musket, T5 an arcane musket"""
    V = {}
    def b(u0, u1, w0, w1, h0, h1, c):
        for u in range(u0, u1 + 1):
            for w in range(w0, w1 + 1):
                for h in range(h0, h1 + 1): V[(u, w, h)] = c(u, w, h) if callable(c) else c
    WC, L, BUTT = 4, {1: 66, 2: 72, 3: 72, 4: 74, 5: 74}[t], -40
    wood, wood_d = {1: ('wood_d', 'black_d'), 2: ('wood', 'wood_d'), 3: ('wood_d', 'black_d'), 4: ('black', 'black_d'), 5: ('blued_d', 'blued')}[t]
    metal, metal_d = {1: ('iron_d', 'iron'), 2: ('steel', 'steel_d'), 3: ('steel_d', 'steel'), 4: ('black', 'black_d'), 5: ('blued', 'blued_d')}[t]
    trim = {1: 'iron_l', 2: 'brass', 3: 'brass', 4: 'copper', 5: 'gilt'}[t]
    for h in range(-6, L + 1):                                         # the barrel
        for u in range(-2, 3):
            for w in range(WC - 2, WC + 3):
                if abs(u) == 2 and abs(w - WC) == 2: continue
                if t == 3 and abs(u) == 2 and abs(w - WC) == 1: continue   # an octagonal barrel
                V[(u, w, h)] = metal_d if (h + u + w) % 7 == 0 else metal
    b(-1, 1, WC - 1, WC + 1, L, L, 'black_d')
    for h in range(-12, L - 12):                                       # the fore-stock under the barrel
        b(-2, 2, 0, WC - 2, h, h, lambda u, w, hh: wood_d if (hh % 11 == 0 or (abs(u) == 2 and w == 0)) else wood)
    for h in range(BUTT, -11):                                         # the wrist and butt, dropping as they run back
        k = (-12 - h) / (-12 - BUTT)
        top = WC + 1 - round(2 * k); bot = -1 - round(9 * k ** 1.2)
        for w in range(bot, top + 1):
            for u in range(-2, 3):
                if abs(u) == 2 and w in (bot, top): continue
                V[(u, w, h)] = wood_d if ((h + w) % 9 == 0) else wood
    b(-2, 2, -11, WC - 1, BUTT - 1, BUTT, trim if t > 1 else 'wood_d')  # the butt plate
    for h in range(-6, 6): V[(0, -1, h)] = trim                        # the trigger guard
    V[(0, 0, 6)] = V[(0, 0, -6)] = trim; V[(0, 0, 0)] = V[(0, 1, 0)] = 'iron_d'
    for h in range(-4, L - 14): V[(0, -1, h + 8)] = V.get((0, -1, h + 8), 'iron_d') if h + 8 < 6 else 'iron_d'   # the ramrod
    for h in (L - 14, 30, 8):                                          # barrel bands
        if t == 1: b(-3, 3, -1, WC + 3, h, h, lambda u, w, hh: 'cord' if abs(u) == 3 or w in (-1, WC + 3) else V.get((u, w, hh), 'cord'))
        else: b(-3, 3, -1, WC + 3, h, h, lambda u, w, hh: trim if abs(u) == 3 or w in (-1, WC + 3) else V.get((u, w, hh), trim))
    if t == 1:      # a cracked matchlock: a serpentine holding a smouldering match, a mended crack in the butt
        b(3, 3, 2, 5, -8, 0, 'iron_d')
        for k in range(5): V[(4, 4 + k // 2, -6 + k)] = 'iron_d'
        V[(4, 7, -1)] = 'cord'; V[(4, 8, 0)] = V[(4, 8, 1)] = 'glow'
        for h in range(-34, -20): V[(2, -3 - (h + 34) // 4, h)] = 'black_d'        # the crack
        for h in (-30, -24): b(-3, 3, -7, 3, h, h, lambda u, w, hh: 'cord' if abs(u) == 3 else V.get((u, w, hh), None) or 'cord')
        for k in list(V):
            if V[k] is None: del V[k]
    if t in (2, 3):  # the flintlock: a lock plate, the cock with its flint, the frizzen and pan
        b(3, 3, 0, 5, -10, 2, lambda u, w, h: trim if (w, h) in ((0, -10), (5, 2)) else metal_d)
        b(4, 4, 5, 8, -7, -6, 'steel_l'); V[(4, 9, -5)] = V[(4, 9, -4)] = 'iron_d'
        b(4, 4, 5, 7, -2, -1, 'steel'); V[(4, 5, -3)] = 'steel_d'
        b(0, 0, -2, -1, -20, -19, 'iron_d'); b(0, 0, -2, -1, 40, 41, 'iron_d')    # sling swivels
        for h in range(-19, 41): V[(0, -5 - round(3 * (1 - ((h - 10) / 30) ** 2)), h)] = 'leather'   # the sling, hanging
    if t == 3:      # brass inlay and patch box, and a socket bayonet under the muzzle
        b(3, 3, -6, -2, -34, -26, 'brass'); V[(3, -4, -30)] = 'brass_l'
        for h in range(-22, -14, 3): V[(-3, -1, h)] = 'brass'
        b(-1, 1, 0, 1, L - 6, L, 'steel_d')                              # the socket
        for h in range(L + 1, L + 34):
            hw = 1 if h < L + 28 else 0
            b(0, 0, -hw, hw + 1, h, h, lambda u, w, hh: 'steel_l' if w == -hw else 'steel')
    if t == 4:      # a Ferrin steam musket: a copper tank in the butt, a pipe to the breech, fins, a gauge and a scope
        for h in range(-36, -16): b(-3, 3, -6, 0, h, h, lambda u, w, hh: 'copper_d' if hh % 5 == 0 else ('copper' if abs(u) < 3 else 'copper_d'))
        for h in range(-16, -6): V[(3, 2 + (h + 16) // 4, h)] = 'copper'
        for h in range(10, 40, 3): b(-3, 3, WC - 3, WC + 3, h, h, lambda u, w, hh: 'steel_l' if max(abs(u), abs(w - WC)) == 3 else V.get((u, w, hh), 'black'))
        for dw in range(-3, 4):
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(3, WC + dw, -4 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(4, WC, -4)] = V[(4, WC + 1, -3)] = 'red'
        for h in range(-4, 22): V[(0, WC + 4, h)] = 'brass'
        b(-1, 1, WC + 4, WC + 6, -4, -2, 'brass'); b(-1, 1, WC + 4, WC + 6, 20, 22, 'brass')
        V[(0, WC + 5, -5)] = V[(0, WC + 5, 23)] = 'glass_l'
        for dh in range(3): V[(-3, 1, 12 + dh)] = 'potion' if dh < 2 else 'glass_l'
    if t == 5:      # an arcane musket: a crystal chamber at the breech, glowing runes, gilt fittings, a muzzle crystal
        for h in range(-8, 2):
            for u in range(-3, 4):
                for w in range(WC - 3, WC + 4):
                    if u * u + (w - WC) ** 2 <= 10: V[(u, w, h)] = 'arc' if (u + w + h) % 3 else 'arc_d'
        for h in range(4, L - 2, 4): V[(0, WC + 2, h)] = 'arc'; V[(2, WC, h + 2)] = V[(-2, WC, h + 2)] = 'arc'
        for h in range(-36, -14, 3): V[(2, -3, h)] = V[(-2, -3, h)] = 'arc'
        for k in range(5): r = 2 - k // 2; b(-r, r, WC - r, WC + r, L + 1 + k, L + 1 + k, 'arc' if k < 4 else 'arc_d')
    return V

def rifle_shape(t):
    """the rifle at tiers 1-5 (docs/weapons.md, Guns), in the musket's frame: a longer, slimmer, octagonal barrel and a
    stock with a cheek piece. T1 a rough hunting rifle, T2 a long rifle with a brass patch box, T3 a Ferrin breech-
    loader with a lever, T4 a Ferrin steam rifle with a coil, a pressure bottle and a long scope, T5 an arcane rifle
    with a crystal-lensed scope and a rune rail"""
    V = {}
    def b(u0, u1, w0, w1, h0, h1, c):
        for u in range(u0, u1 + 1):
            for w in range(w0, w1 + 1):
                for h in range(h0, h1 + 1): V[(u, w, h)] = c(u, w, h) if callable(c) else c
    WC, L, BUTT = 4, {1: 78, 2: 88, 3: 84, 4: 86, 5: 88}[t], -42
    wood, wood_d = {1: ('wood_d', 'black_d'), 2: ('wood', 'wood_d'), 3: ('black_d', 'wood_d'), 4: ('black', 'black_d'), 5: ('blued_d', 'blued')}[t]
    metal, metal_d = {1: ('iron_d', 'iron'), 2: ('steel_d', 'steel'), 3: ('steel', 'steel_d'), 4: ('black', 'black_d'), 5: ('blued', 'blued_d')}[t]
    trim = {1: 'iron_l', 2: 'brass', 3: 'steel_l', 4: 'brass', 5: 'gilt'}[t]
    for h in range(-8, L + 1):                                         # the octagonal barrel
        for u in range(-2, 3):
            for w in range(WC - 2, WC + 3):
                if abs(u) == 2 and abs(w - WC) >= 1 and not (abs(u) == 2 and w == WC): continue
                if abs(u) + abs(w - WC) > 3: continue
                V[(u, w, h)] = metal_d if (h + u) % 9 == 0 else metal
    b(-1, 1, WC - 1, WC + 1, L, L, 'black_d')
    for h in range(-12, L - 18):                                       # the slim fore-stock
        b(-1, 1, 0, WC - 2, h, h, lambda u, w, hh: wood_d if hh % 13 == 0 else wood)
    b(-2, 2, 0, WC - 2, L - 20, L - 18, trim)                          # the nose cap
    for h in range(BUTT, -11):                                         # the wrist, the butt with its cheek piece
        k = (-12 - h) / (-12 - BUTT)
        top = WC + 1 - round(1 * k); bot = -1 - round(8 * k ** 1.3)
        for w in range(bot, top + 1):
            for u in range(-2, 3):
                if abs(u) == 2 and (w in (bot, top) or (k < 0.35)): continue
                V[(u, w, h)] = wood_d if ((h + w) % 10 == 0) else wood
        if k > 0.45: b(-3, -3, top - 4, top - 1, h, h, wood_d)          # the cheek piece on the left
    b(-2, 2, -10, WC, BUTT - 1, BUTT, trim if t > 1 else 'wood_d')      # the butt plate
    for h in range(-6, 6): V[(0, -1, h)] = trim                        # the trigger guard
    V[(0, 0, 6)] = V[(0, 0, -6)] = trim; V[(0, 0, 0)] = V[(0, 1, 0)] = 'iron_d'
    b(0, 0, WC + 3, WC + 4, L - 3, L - 2, 'steel_l'); b(-1, 1, WC + 3, WC + 3, 6, 7, 'iron_d'); V[(0, WC + 3, 6)] = 'black_d'   # sights
    if t == 1:      # a rough hunting rifle: a rawhide-bound wrist, a simple flint lock, a powder-stained breech
        for h in range(-20, -12): b(-3, 3, -2, WC + 2, h, h, lambda u, w, hh: 'leather' if abs(u) == 3 or w in (-2, WC + 2) else V.get((u, w, hh)))
        for k in list(V):
            if V[k] is None: del V[k]
        b(3, 3, 1, 5, -9, 1, 'iron_d'); b(4, 4, 5, 8, -6, -5, 'iron'); V[(4, 9, -4)] = 'iron_d'
        b(-2, 2, WC - 2, WC + 2, -8, -5, 'black_d')
    if t == 2:      # a long rifle: brass patch box and inlays, double set triggers, a fine lock
        b(3, 3, -7, -2, -36, -24, 'brass'); V[(3, -5, -30)] = 'brass_l'; V[(3, -4, -27)] = 'brass_l'
        for h in range(-22, 30, 8): V[(-2, 1, h)] = V[(2, 1, h)] = 'brass' if h > -12 else V.get((2, 1, h), wood)
        V[(0, 0, -2)] = V[(0, 1, -2)] = 'iron_d'
        b(3, 3, 0, 5, -11, 2, lambda u, w, h: 'brass' if (w, h) in ((0, -11), (5, 2)) else 'steel_d')
        b(4, 4, 5, 8, -8, -7, 'steel_l'); V[(4, 9, -6)] = V[(4, 9, -5)] = 'iron_d'; b(4, 4, 5, 7, -2, -1, 'steel')
    if t == 3:      # a Ferrin breech-loader: a steel receiver, a loading lever under the wrist, a tall rear sight, a sling
        b(-3, 3, 0, WC + 2, -12, 0, lambda u, w, h: 'steel_d' if abs(u) == 3 or h in (-12, 0) else 'steel')
        for h in range(-12, -1): V[(0, -2 - (h + 12) // 5, h)] = 'steel_d'   # the lever
        b(0, 0, -5, -4, -2, -1, 'steel_d')
        b(-1, 1, WC + 3, WC + 5, 4, 5, 'steel_l')
        b(0, 0, -2, -1, -24, -23, 'iron_d'); b(0, 0, -2, -1, 50, 51, 'iron_d')
        for h in range(-23, 51): V[(0, -5 - round(4 * (1 - ((h - 14) / 37) ** 2)), h)] = 'leather'
    if t == 4:      # a Ferrin steam rifle: a black receiver, a copper coil round the barrel, a pressure bottle, a scope
        b(-3, 3, 0, WC + 2, -12, 0, lambda u, w, h: 'black_d' if abs(u) == 3 else 'black')
        import math
        for h in range(4, 50):                                         # the coil
            a = h * 0.9
            V[(round(3 * math.cos(a)), WC + round(3 * math.sin(a)), h)] = 'copper'
        for h in range(8, 40): b(-2, 2, -4, -1, h, h, lambda u, w, hh: 'copper_d' if hh % 8 == 0 or abs(u) == 2 else 'copper')   # the bottle
        b(-1, 1, -4, -1, 40, 41, 'brass'); for_ = None
        for dw in range(-3, 4):
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(4, WC + dw, -6 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(5, WC, -6)] = V[(5, WC + 1, -5)] = 'red'
        for h in range(-10, 30):                                       # the long scope
            for u in range(-1, 2):
                for w in range(WC + 5, WC + 8):
                    V[(u, w, h)] = 'brass' if (abs(u) == 1 or w != WC + 6) else 'brass_l'
        b(-2, 2, WC + 4, WC + 9, -12, -10, 'brass'); b(-2, 2, WC + 4, WC + 9, 28, 30, 'brass')
        V[(0, WC + 6, -13)] = V[(0, WC + 6, 31)] = 'glass_l'
        b(0, 0, WC + 3, WC + 4, 0, 1, 'brass'); b(0, 0, WC + 3, WC + 4, 20, 21, 'brass')
        for k in range(16): V[(2, -2 - k // 8, L - 22 - k)] = V[(-2, -2 - k // 8, L - 22 - k)] = 'black_d'   # the folded bipod
    if t == 5:      # an arcane rifle: a crystal chamber, a rune rail on top, a crystal-lensed scope, a muzzle crystal
        for h in range(-10, 2):
            for u in range(-3, 4):
                for w in range(WC - 3, WC + 4):
                    if u * u + (w - WC) ** 2 <= 10: V[(u, w, h)] = 'arc' if (u + w + h) % 3 else 'arc_d'
        for h in range(4, L - 4): V[(0, WC + 3, h)] = 'arc' if h % 4 == 0 else 'gilt'
        for h in range(-8, 26):
            for u in range(-1, 2):
                for w in range(WC + 5, WC + 8): V[(u, w, h)] = 'gilt' if (abs(u) == 1 or w != WC + 6) else 'blued_d'
        b(-2, 2, WC + 4, WC + 9, -10, -8, 'gilt'); b(-2, 2, WC + 4, WC + 9, 24, 26, 'gilt')
        b(-1, 1, WC + 5, WC + 7, -11, -11, 'arc'); b(-1, 1, WC + 5, WC + 7, 27, 27, 'arc')
        for h in range(-36, -14, 3): V[(2, -3, h)] = V[(-2, -3, h)] = 'arc'
        for k in range(5): r = 2 - k // 2; b(-r, r, WC - r, WC + r, L + 1 + k, L + 1 + k, 'arc' if k < 4 else 'arc_d')
    return V

def shield_tier(V, t):
    """the round shield at tiers 2-5 (T1 is the iron set's plank shield), its face forward (-w), the grip at the centre.
    T2 a painted round shield with a steel rim, brass boss and a ring of studs, T3 a steel-faced heater shield with a
    riveted border, a raised spine and a painted chevron, T4 a Ferrin steam shield (iris plates, a copper boiler boss
    with a gauge, glowing vents round the rim), T5 an arcane shield of blued steel, gilt rim, a ring of runes and a
    crystal boss"""
    import math
    def boss(Bs, c, c_l, c_d=None):
        for u in range(-Bs, Bs + 1):
            for h in range(-Bs, Bs + 1):
                d2 = u * u + h * h
                if d2 <= Bs * Bs: V[(u, -1, h)] = c_d or c; V[(u, -2, h)] = c_l if d2 <= (Bs - 3) ** 2 else c
                if d2 <= (Bs - 2) ** 2: V[(u, -3, h)] = c_l
    if t == 2:
        R = 26
        for u in range(-R, R + 1):
            for h in range(-R, R + 1):
                d2 = u * u + h * h
                if d2 > R * R: continue
                r = d2 ** 0.5; a = math.atan2(h, u)
                if r > R - 2.2: col = 'steel_l' if r > R - 1 else 'steel'
                elif (u > 0) == (h > 0): col = 'red' if u % 8 not in (0, 1) else 'red_d'       # quartered paint
                else: col = 'wood' if u % 8 not in (0, 1) else 'wood_d'
                V[(u, 0, h)] = col; V[(u, 1, h)] = 'wood_d'
                if R - 2.2 < r: V[(u, -1, h)] = 'steel'
        for k in range(12):                                      # a ring of brass studs
            a = k * math.pi / 6; u, h = round((R - 5) * math.cos(a)), round((R - 5) * math.sin(a))
            V[(u, -1, h)] = 'brass_l'
        boss(6, 'brass', 'brass_l', 'brass_d')
    if t == 3:      # a heater shield: flat top, sides curving to a point at the bottom
        HW, HT, HB = 22, 26, -36
        for h in range(HB, HT + 1):
            k = (HT - h) / (HT - HB)
            hw = HW if k < 0.45 else round(HW * (1 - ((k - 0.45) / 0.55) ** 1.6))
            for u in range(-hw, hw + 1):
                edge = abs(u) >= hw - 1 or h >= HT - 1
                inner = abs(u) >= hw - 3 or h >= HT - 3
                if edge: col = 'steel_d'
                elif (h - HB) * 0 + abs(u) <= 1: col = 'steel_l'                                # the raised spine
                elif abs(h - (6 - abs(u) * 0.9)) < 2.6: col = 'ivory'                          # the chevron
                elif inner: col = 'steel'
                else: col = 'blued_d' if h > 6 - abs(u) * 0.9 else 'steel'
                V[(u, 0, h)] = col; V[(u, 1, h)] = 'leather_d'
                if edge: V[(u, -1, h)] = 'steel_d'
                if abs(u) <= 1 and not edge: V[(u, -1, h)] = 'steel_l'
                if inner and not edge and (u + h) % 4 == 0: V[(u, -1, h)] = 'brass_l'        # rivets in the border
    if t == 4:      # the Ferrin steam shield: iris plates, a boiler boss, vents
        R = 28
        for u in range(-R, R + 1):
            for h in range(-R, R + 1):
                d2 = u * u + h * h
                if d2 > R * R: continue
                r = d2 ** 0.5; a = math.atan2(h, u) + r * 0.03
                seam = (a * 8 / math.pi) % 2 < 0.18
                col = 'copper' if r > R - 1.5 else ('black_d' if seam or abs(r - 18) < 0.6 else 'black')
                V[(u, 0, h)] = col; V[(u, 1, h)] = 'black_d'
                if r > R - 2: V[(u, -1, h)] = 'copper_d' if (u + h) % 3 == 0 else 'copper'
        for k in range(8):                                       # vents and radial pipes
            a = k * math.pi / 4 + math.pi / 8
            for rr in range(9, R - 3):
                u, h = round(rr * math.cos(a)), round(rr * math.sin(a))
                V[(u, -1, h)] = 'brass' if rr < R - 6 else 'glow'
        boss(8, 'copper', 'copper_d', 'copper_d')
        for u in range(-4, 5):
            for h in range(-4, 5):
                if u * u + h * h <= 16: V[(u, -4, h)] = 'brass' if u * u + h * h > 9 else 'glass_l'
        for k in range(3): V[(k, -5, k)] = 'red'                       # the needle
        V[(0, -5, 0)] = 'iron_d'
    if t == 5:      # arcane: blued steel, a gilt rim, a ring of runes, gilt rays, a crystal boss
        R = 28
        for u in range(-R, R + 1):
            for h in range(-R, R + 1):
                d2 = u * u + h * h
                if d2 > R * R: continue
                r = d2 ** 0.5; a = math.atan2(h, u)
                if r > R - 2.2: col = 'gilt'
                elif abs(r - 19) < 1.2 and (a * 12 / math.pi) % 2 > 0.4: col = 'arc'           # runes in a ring
                elif (a * 6 / math.pi) % 2 < 0.12 and r > 10: col = 'gilt'
                else: col = 'blued' if (u + h) % 7 else 'blued_l'
                V[(u, 0, h)] = col; V[(u, 1, h)] = 'blued_d'
                if r > R - 2.2: V[(u, -1, h)] = 'gilt'
                if col == 'arc': V[(u, -1, h)] = 'arc_d'
        boss(7, 'gilt', 'gilt')
        for k in range(5):
            r = 4 - k
            for u in range(-r, r + 1):
                for h in range(-r, r + 1):
                    if u * u + h * h <= r * r: V[(u, -3 - k, h)] = 'arc' if k % 2 == 0 else 'arc_d'
def tower_tier(V, t):
    """the tower shield at tiers 2-5, curved round its bearer, its face forward (-w), the grip at h 0. T2 planks faced
    with steel bands, brass studs and a painted stripe, T3 a riveted steel pavise with a vision slit and a spiked foot,
    T4 a Ferrin steam pavise (copper pipes, a gauge, glowing vents, folding side wings), T5 an arcane wall of blued steel
    in gilt, a column of runes and a crystal at the crown"""
    HW, HB, HT = {2: (20, -50, 42), 3: (21, -52, 44), 4: (22, -52, 44), 5: (22, -54, 46)}[t]
    face, face_d, rimc = {2: ('ash', 'ash_d', 'steel'), 3: ('steel', 'steel_d', 'steel_d'), 4: ('black', 'black_d', 'copper'), 5: ('blued', 'blued_d', 'gilt')}[t]
    for u in range(-HW, HW + 1):
        bend = round(4 * (u / HW) ** 2)
        for h in range(HB, HT + 1):
            peak = HT - round(abs(u) * 0.25) if t >= 3 else HT       # a peaked crown from T3
            if h > peak: continue
            cut = t == 2 and HT - h < 6 and abs(u) > HW - 6 and (abs(u) - (HW - 6)) ** 2 + (h - (HT - 6)) ** 2 > 36
            if cut: continue
            rim = abs(u) >= HW - 1 or h <= HB + 1 or peak - h <= 1
            if rim: col = rimc
            elif t == 2:
                col = 'steel' if h in (HB + 14, HB + 15, HT - 16, HT - 15) else ('red' if abs(u) <= 3 else (face_d if u % 7 in (0, 1) else face))
            elif t == 3:
                col = 'steel_d' if (h - HB) % 16 == 0 or abs(u) == HW // 2 else face
                if HT - 14 <= h <= HT - 12 and abs(u) <= 8: col = 'black_d'                       # the vision slit
            elif t == 4:
                col = 'black_d' if (h - HB) % 12 == 0 else face
                if (h - HB) % 12 == 6 and abs(u) <= 10 and u % 3 == 0: col = 'glow'               # vent slits
            else:
                col = 'gilt' if (h - HB) % 20 == 0 and abs(u) < HW - 2 else (face if (u + h) % 9 else 'blued_l')
                if abs(u) <= 1 and HB + 6 < h < HT - 10 and h % 3: col = 'arc'                    # the rune column
            V[(u, bend, h)] = col; V[(u, bend + 1, h)] = face_d
            if rim: V[(u, bend - 1, h)] = rimc
            if t == 3 and not rim and ((h - HB) % 16 in (2, 14)) and u % 4 == 0: V[(u, bend - 1, h)] = 'iron_l'   # rivets
            if t == 2 and col == 'steel' and u % 5 == 0: V[(u, bend - 1, h)] = 'brass_l'
    def boss(Bs, c, c_l):
        for u in range(-Bs, Bs + 1):
            for h in range(-Bs, Bs + 1):
                d2 = u * u + h * h
                if d2 <= Bs * Bs: V[(u, -1, h)] = c
                if d2 <= (Bs * 0.6) ** 2: V[(u, -2, h)] = c_l
    boss(4, {2: 'brass', 3: 'steel_d', 4: 'copper', 5: 'gilt'}[t], {2: 'brass_l', 3: 'steel_l', 4: 'glass_l', 5: 'arc'}[t])
    if t == 3:      # a spiked foot to plant it
        for h in range(HB - 8, HB):
            r = (h - HB + 8) // 3
            for u in range(-r, r + 1): V[(u, 1, h)] = 'steel_d'
    if t == 4:
        for su in (-HW + 4, HW - 4):          # copper pipes up both sides, a gauge
            for h in range(HB + 4, HT - 4): V[(su, round(4 * (su / HW) ** 2) - 1, h)] = 'copper' if h % 8 else 'brass'
        for u in range(-3, 4):
            for h in range(-3, 4):
                if u * u + h * h <= 9: V[(u, -3, h + 20)] = 'brass' if u * u + h * h > 4 else 'glass_l'
        V[(1, -4, 21)] = 'red'
        for su in (-1, 1):                    # folding side wings, swept back
            for k in range(1, 7):
                for h in range(HB + 10, HT - 10):
                    V[(su * (HW + k), 4 + k, h)] = 'black' if (h - HB) % 12 else 'copper'
    if t == 5:
        for k in range(5):                    # a crystal at the crown
            r = 3 - k // 2
            for u in range(-r, r + 1): V[(u, 0, HT + 1 + k)] = 'arc' if k % 2 == 0 else 'arc_d'
        for su in (-1, 1):                    # gilt filigree curls at the shoulders
            for k in range(8): V[(su * (HW - 4 - k // 2), -1, HT - 6 - k)] = 'gilt'
def parry_tier(V, b, t, blade, pommel):
    """the parrying dagger at tiers 1-5 (off hand), in the dagger's frame: h along the blade, the guard along w, u its
    thickness. T1 an iron main gauche with long straight quillons and a side ring, T2 steel with a brass shell guard and
    quillons swept toward the blade, T3 a sword-breaker with a comb of teeth on its back edge and a knuckle bow, T4 a
    Ferrin trident dagger whose sprung side blades stand open, T5 an arcane dagger of blued steel with a glowing
    fuller, a gilt sail guard and a crystal pommel"""
    g = 6; L = {1: 36, 2: 38, 3: 40, 4: 40, 5: 42}[t]
    grip = {1: 'leather', 2: 'leather', 3: 'leather_d', 4: 'black', 5: 'blued_d'}[t]
    wrap = {1: 'leather_d', 2: 'brass', 3: 'brass', 4: 'copper', 5: 'gilt'}[t]
    b(-1, 1, -1, 1, -g, g, lambda u, w, h: wrap if h % 3 == 0 else grip)
    if t == 5:
        for dh in range(-4, 0):
            r = 2 if dh in (-4, -1) else 3
            b(-r + 1, r - 1, -r, r, -g - 1 + dh + 1, -g - 1 + dh + 1, 'arc' if abs(dh + 2) < 2 else 'arc_d')
    else: pommel(-g - 1)
    if t > 1:
        for k in list(V):
            if V[k] == 'iron_d' and k[2] < -g: V[k] = {2: 'brass', 3: 'steel_d', 4: 'black_d'}[t]
    metal, metal_l, metal_d = {1: ('iron', 'iron_l', 'iron_d'), 2: ('steel', 'steel_l', 'steel_d'), 3: ('steel', 'steel_l', 'steel_d'), 4: ('black', 'steel_l', 'black_d'), 5: ('blued', 'blued_l', 'blued_d')}[t]
    hw = 3
    for h in range(g + 4, L + 1):              # the blade
        w_ = hw if h < L - 9 else round(hw * (L - h) / 9)
        for w in range(-w_, w_ + 1):
            thick = abs(w) < max(1, w_ - 1) and h < L - 2
            col = (('arc' if t == 5 else metal_d) if (w == 0 and h < L - 11) else (metal_l if abs(w) == w_ else metal))
            b(-1 if thick else 0, 1 if thick else 0, w, w, h, h, col)
    gw = {1: 11, 2: 10, 3: 9, 4: 8, 5: 10}[t]
    gc = {1: 'iron_d', 2: 'brass', 3: 'brass', 4: 'copper', 5: 'gilt'}[t]
    for w in range(-gw, gw + 1):               # the quillons: straight at T1, swept toward the blade above
        dh = 0 if t == 1 else round(((abs(w) - 3) / (gw - 3)) ** 2 * 4) if abs(w) > 3 else 0
        b(-1, 1, w, w, g + 1 + dh, g + 2 + dh, gc)
    for w in (-gw - 1, gw + 1): b(-1, 1, w, w, g + 1 + (0 if t == 1 else 4), g + 3 + (0 if t == 1 else 4), gc)
    if t == 1:                                 # a side ring
        for a in range(16):
            import math
            u_, h_ = round(4 * math.cos(a * math.pi / 8)), round(3 * math.sin(a * math.pi / 8))
            if u_ >= 0: V[(u_ + 1, 0, g + 2 + h_)] = 'iron_d'
    if t == 2:                                 # a brass shell guard round the ricasso
        for u in range(-5, 6):
            for w in range(-6, 7):
                if u * u / 25 + w * w / 36 <= 1 and not (abs(u) <= 1 and abs(w) <= 1): V[(u, w, g + 3)] = 'brass' if u * u / 25 + w * w / 36 < 0.7 else 'brass_l'
    if t == 3:                                 # the comb on the back edge, and a knuckle bow
        for h in range(g + 6, L - 10):
            if (h - g) % 3 == 0:
                for w in range(-hw - 4, -hw + 1): V[(0, w, h)] = metal
        for h in range(g + 6, L - 10): V[(0, -hw - 4, h)] = metal_d
        for h in range(-g - 2, g + 6): V[(0, gw, h)] = 'brass'           # the knuckle bow, from the quillon tip to the pommel
        for w in range(2, gw): V[(0, w, -g - 2)] = 'brass'
    if t == 4:                                 # two side blades sprung open, the release button on the grip
        for side in (-1, 1):
            for k in range(0, 22):
                w = side * (hw + 1 + round(k * 0.45)); h = g + 4 + k
                bw = 1 if k < 18 else 0
                b(0, 0, w - bw if side > 0 else w, w if side > 0 else w + bw, h, h, 'steel_l' if k > 15 else 'black')
            b(-1, 1, side * hw, side * (hw + 1), g + 3, g + 5, 'copper')
        V[(2, 0, 2)] = V[(2, 0, 3)] = 'red'
    if t == 5:                                 # a gilt sail guard, a plate on one side of the hand
        for w in range(-gw, gw + 1):
            for h in range(g - 4, g + 2):
                if abs(w) <= gw - (g + 1 - h): V[(2, w, h)] = 'gilt' if abs(w) > gw - (g + 1 - h) - 2 or h == g - 4 else 'blued_d'
        V[(3, 0, g - 1)] = 'arc'
def blunderbuss_shape(t):
    """the blunderbuss at tiers 1-5 (docs/weapons.md, Guns), in the long-gun frame: h forward along the barrel from the
    fist, w up (the barrel on top), u across. A short gun whose barrel flares to a wide bell. T1 a scrap nail blunderbuss,
    T2 a flintlock with a brass bell, T3 an all-brass blunderbuss with a folding spring bayonet, T4 a Ferrin steam
    scattergun, T5 an arcane blunderbuss with a crystal bell"""
    V = {}
    def b(u0, u1, w0, w1, h0, h1, c):
        for u in range(u0, u1 + 1):
            for w in range(w0, w1 + 1):
                for h in range(h0, h1 + 1): V[(u, w, h)] = c(u, w, h) if callable(c) else c
    WC, L, BUTT = 5, {1: 48, 2: 52, 3: 54, 4: 54, 5: 56}[t], -34
    wood, wood_d = {1: ('wood_d', 'black_d'), 2: ('wood', 'wood_d'), 3: ('wood_d', 'black_d'), 4: ('black', 'black_d'), 5: ('blued_d', 'blued')}[t]
    metal, metal_d = {1: ('iron_d', 'iron'), 2: ('steel', 'steel_d'), 3: ('brass', 'brass_l'), 4: ('black', 'black_d'), 5: ('blued', 'blued_d')}[t]
    bell, bell_d = {1: ('iron', 'iron_d'), 2: ('brass', 'brass_l'), 3: ('brass_l', 'brass'), 4: ('copper', 'copper_d'), 5: ('arc', 'arc_d')}[t]
    trim = {1: 'iron_l', 2: 'brass', 3: 'gilt', 4: 'copper', 5: 'gilt'}[t]
    FL = 14                                                            # the flare length
    for h in range(-6, L + 1):                                         # the barrel, round, widening into the bell
        k = max(0, (h - (L - FL)) / FL)
        r = 2.4 + 3.4 * k ** 1.8
        R = int(r) + 1
        for u in range(-R, R + 1):
            for w in range(WC - R, WC + R + 1):
                d = (u * u + (w - WC) ** 2) ** 0.5
                if d > r: continue
                if h >= L - 1 and d < r - 1.4: V[(u, w, h)] = 'black_d'; continue    # the open mouth
                if k > 0: V[(u, w, h)] = bell_d if d > r - 1 and (h + u) % 5 == 0 else bell
                else: V[(u, w, h)] = metal_d if (h + u + w) % 7 == 0 else metal
    for dh in range(2):                                                # a rolled lip on the bell
        r = 2.4 + 3.4 + 0.6
        for u in range(-6, 7):
            for w in range(WC - 6, WC + 7):
                d = (u * u + (w - WC) ** 2) ** 0.5
                if r - 1.2 < d <= r and dh == 0: V[(u, w, L)] = trim
    for h in range(-12, L - FL - 2):                                   # the fore-stock under the barrel
        b(-2, 2, 0, WC - 2, h, h, lambda u, w, hh: wood_d if (hh % 9 == 0 or (abs(u) == 2 and w == 0)) else wood)
    b(-2, 2, 0, WC - 2, L - FL - 2, L - FL - 1, trim)                  # the nose cap
    for h in range(BUTT, -11):                                         # the wrist and a short, deep butt
        k = (-12 - h) / (-12 - BUTT)
        top = WC + 1 - round(2 * k); bot = -1 - round(10 * k ** 1.1)
        for w in range(bot, top + 1):
            for u in range(-2, 3):
                if abs(u) == 2 and w in (bot, top): continue
                V[(u, w, h)] = wood_d if ((h + w) % 9 == 0) else wood
    b(-2, 2, -12, WC - 1, BUTT - 1, BUTT, trim if t > 1 else 'wood_d') # the butt plate
    for h in range(-6, 6): V[(0, -1, h)] = trim                        # the trigger guard
    V[(0, 0, 6)] = V[(0, 0, -6)] = trim; V[(0, 0, 0)] = V[(0, 1, 0)] = 'iron_d'
    if t == 1:      # scrap: a pipe bound to the stock with wire, a riveted bell with nails jutting from the mouth, a crude match
        for h in (2, 14, 26):
            b(-3, 3, -1, WC + 3, h, h, lambda u, w, hh: 'cord' if abs(u) == 3 or w in (-1, WC + 3) else V.get((u, w, hh), 'cord'))
        for h in range(L - FL, L, 4): V[(4, WC, h)] = V[(-4, WC, h)] = 'iron_l'   # rivets down the bell's seams
        for (u, w) in ((-2, WC + 1), (1, WC - 2), (2, WC + 2), (-1, WC - 1)): V[(u, w, L + 1)] = 'iron_l'; V[(u, w, L)] = 'iron_l'
        b(3, 3, 2, 6, -8, 0, 'iron_d')                                   # a serpentine and match
        for k in range(5): V[(4, 5 + k // 2, -6 + k)] = 'iron_d'
        V[(4, 8, -1)] = 'cord'; V[(4, 9, 0)] = 'glow'
        for h in range(-30, -18): V[(2, -3 - (h + 30) // 4, h)] = 'black_d'
    if t in (2, 3):  # a flintlock: lock plate, cock and flint, frizzen; barrel bands
        b(3, 3, 1, 6, -10, 2, lambda u, w, h: trim if (w, h) in ((1, -10), (6, 2)) else ('steel_d' if t == 2 else 'black'))
        b(4, 4, 6, 9, -7, -6, 'steel_l'); V[(4, 10, -5)] = V[(4, 10, -4)] = 'iron_d'
        b(4, 4, 6, 8, -2, -1, 'steel'); V[(4, 6, -3)] = 'steel_d'
        for h in (10, L - FL - 4):
            b(-3, 3, -1, WC + 3, h, h, lambda u, w, hh: trim if abs(u) == 3 or w in (-1, WC + 3) else V.get((u, w, hh), trim))
        if t == 2:
            for h in range(L - FL + 2, L - 1, 5):                        # bands round the brass bell
                for u in range(-6, 7):
                    for w in range(WC - 6, WC + 7):
                        if (u, w, h) in V and V[(u, w, h)] != 'black_d' and (u * u + (w - WC) ** 2) ** 0.5 > 2.4 + 3.4 * ((h - (L - FL)) / FL) ** 1.8 - 1: V[(u, w, h)] = 'brass_l'
    if t == 3:      # engraving on the brass barrel, a folding spring bayonet on top, a brass patch box
        for h in range(0, L - FL, 3): V[(0, WC + 3, h)] = 'brass_d'
        b(-1, 1, WC + 3, WC + 3, 4, 6, 'steel_d')                         # the hinge
        for h in range(6, 36): V[(0, WC + 3, h)] = 'steel_l' if h < 33 else 'steel'; V[(0, WC + 4, h)] = 'steel' if h < 30 else V.get((0, WC + 4, h), 'steel')
        V[(0, WC + 4, 33)] = None
        b(3, 3, -7, -2, -30, -22, 'brass'); V[(3, -4, -26)] = 'gilt'
    if t == 4:      # a Ferrin steam scattergun: a pressure bottle under the barrel, pipes, a gauge, cooling fins, a wide steel bell
        for h in range(-2, 22):
            for u in range(-3, 4):
                for w in range(-5, 1):
                    if u * u + (w + 2) ** 2 <= 9: V[(u, w, h)] = 'copper_d' if h % 6 == 0 else 'copper'
        for h in range(-12, -2): V[(3, 1 + (h + 12) // 4, h)] = 'brass'
        for h in range(4, L - FL, 3): b(-4, 4, WC - 4, WC + 4, h, h, lambda u, w, hh: 'steel_l' if (u * u + (w - WC) ** 2) ** 0.5 > 3 and (u * u + (w - WC) ** 2) ** 0.5 <= 4 else V.get((u, w, hh), None))
        for dw in range(-3, 4):
            for dh in range(-3, 4):
                if dw * dw + dh * dh <= 10: V[(4, WC + dw, -4 + dh)] = 'brass' if dw * dw + dh * dh > 5 else 'glass_l'
        V[(5, WC, -4)] = V[(5, WC + 1, -3)] = 'red'
        b(-1, 1, WC + 3, WC + 4, -6, -2, 'steel_d'); V[(0, WC + 5, -4)] = 'steel_l'   # a pressure valve
        for (u, w) in ((-3, WC), (3, WC), (0, WC + 3), (0, WC - 3)): V[(u, w, L)] = 'red'   # vent ports in the bell
    if t == 5:      # arcane: a crystal chamber at the breech, runes, a crystal bell glowing at the mouth
        for h in range(-8, 2):
            for u in range(-3, 4):
                for w in range(WC - 3, WC + 4):
                    if u * u + (w - WC) ** 2 <= 10: V[(u, w, h)] = 'arc' if (u + w + h) % 3 else 'arc_d'
        for h in range(4, L - FL, 4): V[(0, WC + 3, h)] = 'arc'; V[(3, WC, h + 2)] = V[(-3, WC, h + 2)] = 'arc'
        for h in range(-30, -14, 3): V[(2, -3, h)] = V[(-2, -3, h)] = 'arc'
        for (u, w) in ((-4, WC + 4), (4, WC + 4), (-4, WC - 4), (4, WC - 4), (0, WC + 6), (0, WC - 6)):
            V[(u, w, L - 1)] = V[(u, w, L)] = 'gilt'; V[(u, w, L + 1)] = 'arc'          # gilt prongs round the mouth
        b(-1, 1, WC - 1, WC + 1, L - 3, L - 1, 'glow')
    for k in [k for k in V if V[k] is None]: del V[k]
    return V

def iron_shape(kind, floor, tier=1):
    V = {}
    def b(u0, u1, w0, w1, h0, h1, c):
        for u in range(u0, u1 + 1):
            for w in range(w0, w1 + 1):
                for h in range(h0, h1 + 1): V[(u, w, h)] = c(u, w, h) if callable(c) else c
    def haft(h0, h1, grip=(-7, 7)):    # ash, a leather grip, iron nail heads where the head is fixed
        b(-1, 1, -1, 1, max(h0, -floor), h1, lambda u, w, h: 'leather' if grip[0] <= h <= grip[1] else ('ash_d' if (h % 11 == 0 or (u == 1 and h % 7 == 3)) else 'ash'))
    def pommel(h):                      # a round iron pommel
        for dh in range(-3, 1):
            r = 2 if dh in (-3, 0) else 3
            b(-r + 1, r - 1, -r, r, h + dh, h + dh, 'iron_d')
    def blade(h0, h1, hw, tip=None, fuller=True):     # a straight two-edged blade, its flat front to back: thick down the
        tip = tip or 3 * hw                             # middle, thinning to one-voxel edges, drawn out to a long point
        for h in range(h0, h1 + 1):
            w_ = hw if h < h1 - tip else round(hw * (h1 - h) / tip)
            for w in range(-w_, w_ + 1):
                thick = abs(w) < max(1, w_ - 1) and h < h1 - 2
                col = 'iron_d' if (fuller and w == 0 and h < h1 - tip - 2) else ('iron_l' if abs(w) == w_ else 'iron')
                b(-1 if thick else 0, 1 if thick else 0, w, w, h, h, col)
    if kind == 'musket':
        V.update(musket_shape(tier)); return V
    if kind == 'rifle':                 # the one long gun (muskets merged in): a matchlock and a flintlock musket at T1-T2,
        V.update(musket_shape(tier) if tier <= 2 else rifle_shape(tier)); return V   # Ferrin rifles from T3
    if kind == 'blunderbuss':
        V.update(blunderbuss_shape(tier)); return V
    if kind == 'shield' and tier > 1:
        shield_tier(V, tier); return V
    if kind == 'tower_shield' and tier > 1:
        tower_tier(V, tier); return V
    if kind == 'parrying_dagger':
        parry_tier(V, b, tier, blade, pommel); return V
    if kind == 'pistol':                # in the hand the grip runs through the fist (along h), the muzzle down (-w)
        P_ = pistol_shape(tier)
        if floor == 999: V.update(P_); return V
        V.update({(u, -h, w + 6): c for (u, w, h), c in P_.items()}); return V
    if kind in BLADES and tier > 1:
        blade_tier(V, b, tier, kind)
    elif kind in AXES and tier > 1:
        axe_tier(V, b, tier, kind, floor)
    elif kind in ('hammer', 'warhammer'):
        hammer_line(V, b, tier, kind, floor)
    elif kind in BLUNT and tier > 1:
        blunt_tier(V, b, tier, kind, floor)
    elif kind == 'heavy_crossbow' and tier > 1:
        crossbow_tier(V, b, tier)
    elif kind == 'bow' and tier > 1:
        bow_tier(V, b, tier)
    elif kind == 'spear' and tier > 1:
        spear_tier(V, b, tier, floor)
    elif kind in ('sword', 'dagger', 'greatsword'):
        g, bl, hw, gw = {'sword': (8, 80, 4, 10), 'dagger': (6, 34, 3, 6), 'greatsword': (16, 124, 5, 15)}[kind]
        b(-1, 1, -1, 1, -g, g, lambda u, w, h: 'leather_d' if h % 3 == 0 else 'leather')
        pommel(-g - 1)
        b(-2, 2, -gw, gw, g + 1, g + 3, lambda u, w, h: 'iron_d' if abs(w) < gw else 'iron_l')     # the cross guard
        blade(g + 4, bl, hw)
    if kind == 'axe' and tier == 1:
        haft(-12, 42)
        for h in range(28, 46):         # a bearded bit: thick at the eye, thinning to a flared one-voxel edge
            reach = 11 + abs(h - 39) // 2 + (2 if h < 32 else 0)
            b(-1, 1, -5, 3, h, h, lambda u, w, hh: 'iron_d' if w >= 2 else 'iron')
            b(0, 0, -reach + 2, -6, h, h, 'iron'); b(0, 0, -reach, -reach + 1, h, h, 'iron_l')
        V[(2, 0, 37)] = V[(-2, 0, 37)] = 'iron_l'     # nail heads through the eye
    if kind == 'greataxe' and tier == 1:
        haft(-60, 74, (-10, 10))
        for h in range(52, 78):         # a double bit, crescent edges flaring at the horns, one voxel thin
            reach = 14 + abs(h - 65) // 2
            b(-1, 1, -5, 5, h, h, lambda u, w, hh: 'iron_d' if abs(w) <= 2 else 'iron')
            b(0, 0, -reach + 2, -6, h, h, 'iron'); b(0, 0, 6, reach - 2, h, h, 'iron')
            b(0, 0, -reach, -reach + 1, h, h, 'iron_l'); b(0, 0, reach - 1, reach, h, h, 'iron_l')
        b(-2, 2, -2, 2, 75, 77, 'iron_d')
    if kind == 'mace' and tier == 1:
        haft(-12, 34)
        b(-2, 2, -2, 2, 34, 48, 'iron_d')
        for k in range(4):              # four flanges
            du, dw = ((1, 0), (-1, 0), (0, 1), (0, -1))[k]
            for r in range(3, 6):
                b(du * r, du * r, dw * r, dw * r, 36 + (r == 5), 46 - (r == 5), 'iron' if r < 5 else 'iron_l')
        b(-1, 1, -1, 1, 49, 50, 'iron_l')
    if False:   # the old iron hammer, superseded by hammer_line
        top, hl, hd = (38, 8, 4) if kind == 'hammer' else (70, 11, 6)
        haft(-12 if kind == 'hammer' else -60, top, (-7, 7) if kind == 'hammer' else (-10, 10))
        b(-hd, hd, -hl, 2, top - hd, top + hd, lambda u, w, h: 'iron_l' if w == -hl else ('iron_d' if h in (top - hd, top + hd) else 'iron'))   # the square face
        for k in range(hl):              # the back spike, tapering
            r = max(0, 2 - k // 3)
            b(-r, r, 3 + k, 3 + k, top - r, top + r, 'iron')
    if kind == 'spear' and tier == 1:
        haft(-70, 80, (-8, 8))
    if kind == 'spear' and tier == 1:                 # a leaf head and an iron socket
        b(-1, 1, -1, 1, 76, 82, 'iron_d')
        for h in range(83, 104):
            hw = min(3, (h - 82) // 2) if h < 94 else max(0, 3 - (h - 94) // 3)
            b(0, 0, -hw, hw, h, h, lambda u, w, hh: 'iron_l' if abs(w) == hw else 'iron'); b(-1, 1, 0, 0, h, h, 'iron_d')
    if kind == 'bow' and tier == 1:     # limbs along h, curving back toward the archer (+w), the string behind
        L = 54
        for h in range(-L, L + 1):
            bend = round(10 * (h / L) ** 2)
            th = 1 if abs(h) > L * 0.6 else 2
            b(-1, 1, bend - th + 1, bend, h, h, lambda u, w, hh: 'leather' if abs(hh) <= 5 else ('ash_d' if abs(hh) > L - 3 else 'ash'))
        for h in range(-L + 1, L): V[(0, 11, h)] = 'cord'
    if kind == 'heavy_crossbow' and tier == 1:     # the stock along h, pointing forward from the grip; the prod across
        n, pw, back = 60, 26, 14
        b(-1, 1, -2, 2, -back, n, lambda u, w, h: 'ash_d' if h < 0 or h % 7 == 0 else 'ash')
        b(-1, 1, 3, 6, -4, 2, 'ash_d')                       # the grip under the stock
        for u in range(-pw, pw + 1):                         # the prod, bowed forward
            hh = n - 4 + round(4 * (1 - (u / pw) ** 2))
            b(u, u, -1, 1, hh, hh + 1, 'iron' if abs(u) > 2 else 'iron_d')
        draw = n - 14                                        # spanned: straight from each prod tip back to the nut
        for u in range(-pw, pw + 1):
            for dw in (0, 1): V[(u, dw, draw + round((n - 4 - draw) * abs(u) / pw))] = 'cord'
        b(-1, 1, -3, -3, draw - 2, draw, 'iron_d')           # the nut
        for u in (-pw, pw): b(u - 1 if u > 0 else u, u if u > 0 else u + 1, -1, 1, n - 5, n - 3, 'iron_d')   # string loops at the tips
        if kind == 'heavy_crossbow':                         # the crank at the back
            b(-3, 3, -3, 3, -back - 3, -back - 1, 'iron_d'); b(4, 6, -1, 1, -back - 2, -back - 2, 'iron')
    if kind == 'tower_shield':          # a tall shield of planks, curved round its bearer, rounded at the top; iron rim,
        HW, HB, HT = 20, -50, 42        # two iron bands and a small boss. Its face is forward (-w), the grip at h 0.
        for u in range(-HW, HW + 1):
            bend = round(4 * (u / HW) ** 2)                  # the sides curve back round the bearer
            for h in range(HB, HT + 1):
                cut = HT - h < 6 and (abs(u) - (HW - 6)) ** 2 + (h - (HT - 6)) ** 2 > 36 and abs(u) > HW - 6
                if cut: continue
                rim = abs(u) >= HW - 1 or h <= HB + 1 or HT - h <= 1 or (HT - h < 7 and abs(u) > HW - 7 and (abs(u) - (HW - 6)) ** 2 + (h - (HT - 6)) ** 2 > 25)
                band = h in (HB + 14, HB + 15, HT - 16, HT - 15)
                col = 'iron_d' if rim else ('iron' if band else ('ash_d' if u % 7 in (0, 1) else 'ash'))
                V[(u, bend, h)] = col; V[(u, bend + 1, h)] = 'ash_d'
        for u in range(-4, 5):
            for h in range(-4, 5):
                d2 = u * u + h * h
                if d2 <= 16: V[(u, -1, h)] = 'iron'
                if d2 <= 6: V[(u, -2, h)] = 'iron_l'
    if kind == 'shield':               # a round shield: planks, an iron rim, an iron boss, facing forward (-w)
        R = 26
        for u in range(-R, R + 1):
            for h in range(-R, R + 1):
                d2 = u * u + h * h
                if d2 > R * R: continue
                rim = d2 > (R - 2) ** 2
                if kind == 'shield': col = 'iron_d' if rim else ('ash_d' if u % 8 in (0, 1) else 'ash')
                else: col = 'iron_d' if rim else 'iron'
                V[(u, 0, h)] = col; V[(u, 1, h)] = 'ash_d' if kind == 'shield' else 'iron_d'
        Bs = 6 if kind == 'shield' else 4
        for u in range(-Bs, Bs + 1):
            for h in range(-Bs, Bs + 1):
                d2 = u * u + h * h
                if d2 <= Bs * Bs: V[(u, -1, h)] = 'iron'; V[(u, -2, h)] = 'iron_l' if d2 <= (Bs - 3) ** 2 else 'iron'
                if d2 <= (Bs - 2) ** 2: V[(u, -3, h)] = 'iron_l'
    return V
def iron_item(kind, tier=1):
    carry, hands, stance = IRON[kind]
    def fn(F, Pb, Pc):
        P = {}
        if carry in ('shield', 'tower') or stance == 'bow':     # the off hand: held out in front by the stance
            x0, x1, ay0, au0, al0, h0 = F['arms']['l']; AW = F['AW']
            gx, gy, gz = x0 + x1 + 1, 2 * ay0 + AW, h0 + al0
            V = iron_shape(kind, 999, tier)
            if stance == 'bow':       # idle: the bow hangs upright in the lowered hand at the side, the string between
                o = 1 if gx < F['cx'] else -1          # the arm and the body
                P['weapon_off@hand_l#2'] = {(gx + o * w, gy + u, gz + h): c for (u, w, h), c in V.items()}
            else:                     # the shield on the forearm's front, facing forward once the forearm is raised
                P['weapon_off@hand_l#2'] = {(gx + u, gy - h, gz - AW - 2 + w): c for (u, w, h), c in V.items()}
            return P
        if carry == 'hip_r':          # the parrying dagger in the off hand, gripped like a main-hand blade
            x0, x1, ay0, au0, al0, h0 = F['arms']['l']; AW = F['AW']
            gx, gy, gz = x0 + x1 + 1, 2 * ay0 + AW, h0 + al0
            V = iron_shape(kind, gz - 2, tier)
            P['weapon_off@hand_l#2'] = {(gx + u, gy - h, gz + w): c for (u, w, h), c in V.items()}
            return P
        x0, x1, ay0, au0, al0, h0 = F['arms']['r']; AW = F['AW']
        gx, gy, gz = x0 + x1 + 1, 2 * ay0 + AW, h0 + al0
        V = iron_shape(kind, 52 if stance == 'polearm' else gz - 2, tier)
        P['weapon@hand_r#2'] = {(gx + u, gy - h, gz + w): c for (u, w, h), c in V.items()}
        return P
    def fn_carried(F, Pb, Pc):
        P = {}; top, hip, TW, TD, cx = F['top'], F['hip'], F['TW'], F['TD'], F['cx']
        V = iron_shape(kind, 999, tier)
        hl = max(h for (_, _, h) in V); lo = min(h for (_, _, h) in V)
        where = carry
        if where == 'hip' and kind in ('sword', 'dagger') and 2 * (hip + 4) - hl < 6: where = 'back'    # too long for this hip
        if where in ('hip', 'hip_r') and kind in ('sword', 'dagger', 'parrying_dagger'):     # sheathed at the left (or right) hip, hilt up
            g = {'sword': 8, 'dagger': 6, 'parrying_dagger': 6}[kind]
            hc = g + 3 + (4 if tier >= 4 else 2 if tier == 3 else 0)       # the hilt and guard stand out of the sheath
            sw = max(5, max(abs(k[1]) for k in V if k[2] > hc + 4) + 1)   # the sheath fits the blade's width
            W_ = {k: c for k, c in V.items() if k[2] <= hc}
            for h in range(hc + 1, hl + 1):
                for w in range(-sw, sw + 1):
                    for u in (-2, -1, 0, 1, 2):
                        if abs(w) == sw or abs(u) == 2: W_[(u, w, h)] = 'leather_d' if h > hl - 3 or h < g + 7 else 'leather'
            hx = 2 * TW - 4 if where == 'hip' else 4
            P['weapon_hip@torso#2' if where == 'hip' else 'weapon_hipr@torso#2'] = {(hx + u, 2 * TD + 4 + w, 2 * (hip + 4) - h): c for (u, w, h), c in W_.items()}
        elif where == 'holster':      # a leather holster at the right hip, the muzzle down, the grip up and forward
            W_ = dict(V); hl0 = max(h for (_, _, h) in V)
            for h in range(4, hl0 + 2):
                for u in (-2, -1, 0, 1, 2):
                    for w in range(1, 8):
                        if abs(u) == 2 or w in (1, 7) or h == hl0 + 1: W_[(u, w, h)] = 'leather_d' if h in (4, 5, hl0 + 1) else 'leather'
            P['weapon_hip@torso#2'] = {(-3 + u, TD - w, 2 * hip + 4 - h): c for (u, w, h), c in W_.items()}
        elif where == 'hip':          # through a belt loop at the left hip, head up
            P['weapon_hip@torso#2'] = {(2 * TW - 4 + u, 2 * TD + 4 + w, 2 * hip - 22 + h): c for (u, w, h), c in V.items()}
        elif where == 'shield':       # flat on the back, its face and boss outward
            P['weapon_offback@torso#2'] = {(2 * cx + u, 2 * TD + 4 - w, 2 * (top - 12) + h): c for (u, w, h), c in V.items()}
        elif where == 'tower':        # slung on the back, its foot a hand above the ground
            z0 = max(2 * top - 44, 6 - lo)
            P['weapon_offback@torso#2'] = {(2 * cx + u, 2 * TD + 4 - w, z0 + h): c for (u, w, h), c in V.items()}
        else:                         # across the back, tilted; long ones lifted so they clear the ground
            z0 = max(2 * (hip + 10), 4 - lo)
            P['weapon_back@torso#2~z35'] = {(2 * cx + u, 2 * TD + 10 + w, z0 + h): c for (u, w, h), c in V.items()}
        return P
    return fn, fn_carried

# ---------------------------------------------------------------- armour sets for the open tiers (design: one set per
# weight per tier). Light T3-T5, medium T1, T2, T4, T5, heavy T1, T2, T5; the five older sets keep their own tiers.
# Most pieces are the older pieces recoloured (rc) for the tier's materials, with the tier's own parts added on top.
def rc(P, m):
    """the pieces with their colours swapped by m"""
    return {part: {k: m.get(c, c) for k, c in v.items()} for part, v in P.items()}
def helm_shell(F, part, vmax, col, open_from=None, thick=2, tail=0):
    """a shell round the head from its crown down to row vmax (rows count from the top), thick voxels deep; the face
    left open from row open_from down; a flared tail at the back (a sallet's) of tail voxels"""
    h = Head(F); P = {part: {}}; W, D = h.W, h.D
    for c in range(-thick, W + thick):
        for d in range(-thick, D + thick):
            for v in range(-thick, vmax + 1):
                if 0 <= c < W and 0 <= d < D and v >= 0: continue
                if open_from is not None and d < 0 and v >= open_from: continue
                if ((c in (-thick, W + thick - 1)) + (d in (-thick, D + thick - 1)) + (v == -thick)) >= 2: continue
                h.put(P, part, c, d, v, col(c, d, v))
    for k in range(tail):                       # the tail flares out over the nape
        for c in range(-thick, W + thick):
            for v in (vmax - 1 + k, vmax + k):
                h.put(P, part, c, D + thick + k, v, col(c, D + thick + k, v))
    return P, h
def kettle_helm(F, mat, mat_d, mat_l, part='helm@head#2'):
    """a kettle hat: a round crown to the brow and a wide brim all round"""
    P, h = helm_shell(F, part, 9, lambda c, d, v: mat_l if v == -2 else (mat_d if v == 6 else mat))
    for c in range(-5, h.W + 5):
        for d in range(-5, h.D + 5):
            if -2 <= c < h.W + 2 and -2 <= d < h.D + 2: continue
            if ((c < -3 or c >= h.W + 3) and (d < -3 or d >= h.D + 3)): continue
            h.put(P, part, c, d, 9, mat_d if (c in (-5, h.W + 4) or d in (-5, h.D + 4)) else mat)
    return P
def sallet(F, mat, mat_d, mat_l, trim, part='helm@head#2'):
    """a sallet: a rounded helm down over the ears and nape, open from the brow, a ridge over the crown, a flared tail"""
    def col(c, d, v):
        if v == -2 and abs(c - Head(F).mid + 0.5) < 1.5: return mat_l
        if v == 8 and d < 0: return trim
        return mat_d if (v % 6 == 5) else mat
    P, h = helm_shell(F, part, Head(F).H - 6, col, open_from=9, tail=3)
    for d in range(-2, h.D + 2): h.put(P, part, h.mid - 1, d, -3, mat_l); h.put(P, part, h.mid, d, -3, mat_l)   # the ridge
    return P
def leather_cap(F, mat, mat_d, stud=None, part='cap@head#2'):
    """an arming cap of leather: a close crown, ear flaps, a band of studs"""
    P, h = helm_shell(F, part, 8, lambda c, d, v: (stud if stud and v == 6 and (c + d) % 3 == 0 else (mat_d if v in (6, 8) else mat)), thick=1)
    for c in (-1, h.W):
        for d in range(4, h.D - 3):
            for v in range(9, 19): h.put(P, part, c, d, v, mat_d if v == 18 else mat)
    return P
def half_mask(F, mat, mat_d, rivet, part='mask@head#2'):
    """a half mask over nose and mouth, strapped behind"""
    h = Head(F); P = {}; m = h.mid
    for c in range(m - 8, m + 8):
        for v in range(17, 29):
            edge = c in (m - 8, m + 7) or v in (17, 28)
            h.put(P, part, c, -2, v, mat_d if edge else mat); h.put(P, part, c, -1, v, mat_d)
            if not edge and v in (19, 26) and (c - m) % 4 == 0: h.put(P, part, c, -3, v, rivet)
    for d in range(-1, h.D): h.put(P, part, -1, d, 22, mat_d); h.put(P, part, h.W, d, 22, mat_d)
    for c in range(-1, h.W + 1): h.put(P, part, c, h.D, 22, mat_d)
    return P
def eye_goggles(F, rim, glass, part='goggles@head#2'):
    """goggles worn over the eyes (the Tinkerer's pushed-up goggles brought down nine rows)"""
    G = goggles(F, None, None)['goggles@head#2']
    G = {(x, y, z - 9): {'brass': rim, 'brass_d': rim, 'glass': glass}.get(c, c) for (x, y, z), c in G.items()}
    return {part: G}
def studded(F, Pc, base, base_d, stud, collar=None):
    """a studded leather torso: rows of studs, darker seams, a collar band"""
    top, hip, cx = F['top'], F['hip'], F['cx']
    def col(x, y, z, front, back, xmin, xmax):
        if z >= top - 1: return collar or base_d
        if z <= hip + 2: return base_d
        if (y in (front, back) or x in (xmin, xmax)) and (x + y) % 4 == 0 and z % 4 == 0: return stud
        if y == front and x in (cx - 1, cx): return base_d
        return base
    return {'torso': paint(grow(Pc['torso']), col)}
def mail(F, Pc, ring, ring_d, belt_c):
    """a mail shirt: the rings in alternating rows, a leather belt over the hips"""
    top, hip = F['top'], F['hip']
    def col(x, y, z, front, back, xmin, xmax):
        if z in (hip + 1, hip + 2): return belt_c
        if z >= top - 1: return 'leather_d'
        return ring if (x + y + z) % 2 else ring_d
    return {'torso': paint(grow(Pc['torso']), col)}
def chest_core(F, P, core, rim):
    """a glowing core set in the chest's front"""
    t = P['torso']; top, cx = F['top'], F['cx']
    fy = min(y for (x, y, z) in t if z == top - 5)
    for dx in range(-3, 3):
        for dz in range(-3, 3):
            d = (dx + 0.5) ** 2 + (dz + 0.5) ** 2
            if d <= 9: t[(cx + dx, fy - 1, top - 6 + dz)] = core if d <= 3 else rim
def bracer_line(F, Pb, mat, mat_d, trim, long=True, extra=None):
    """bracers over the forearms (bare inside), long or short, a trim band and buckle; extra(P, s, frame) adds parts"""
    P = {}; AW = F['AW']
    for s in SIDES:
        x0, x1, ay0, au0, al0, h0 = F['arms'][s]
        P['arm_lower_' + s] = dict(Pb['arm_lower_' + s])
        zt = au0 - 2 if long else al0 + 6
        box(P, 'arm_lower_' + s, x0 - 1, x1 + 1, ay0 - 1, ay0 + AW, al0, zt, lambda x, y, z: trim if z in (al0, zt) else (mat_d if (x + z) % 5 == 0 else mat), bev=1)
        P['arm_lower_' + s][((x0 + x1) // 2, ay0 - 2, al0 + 3)] = trim
        if extra: extra(P, s, (x0, x1, ay0, au0, al0, h0, AW))
    return P
def armour_set(key, t):
    """the pieces of one new set: [(item name, function, slots, order, hides)]"""
    S = []
    def add(n, fn, slots, order, hides=()): S.append((n, fn, slots, order, list(hides)))
    if key == 'light' and t == 3:   # Ranger's tooled leathers
        add('ranger_cowl', lambda F, Pb, Pc: {**rc(hood(F, Pb, Pc), {'wool': 'leather_d', 'wool_d': 'leather'}), **half_mask(F, 'leather', 'leather_d', 'brass_l')}, ['head', 'mouth'], 8, ['hair*', 'beard*'])
        def tooled(F, Pb, Pc):
            P = rc(jerkin(F, Pb, Pc), {'fur': 'fur_d', 'fur_d': 'leather_d', 'cord': 'brass'})
            for (x, y, z), c in list(P['torso'].items()):
                if c == 'leather' and (x + z) % 4 == 0 and (x - z) % 4 == 0: P['torso'][(x, y, z)] = 'leather_l'   # tooling
            return P
        add('ranger_jerkin', tooled, ['chest'], 2)
        add('ranger_pads', lambda F, Pb, Pc: {k: ({kk: ('brass_l' if (kk[0] + kk[1]) % 3 == 0 and kk[2] == F['top'] + 1 else ('leather_d' if c == 'quilt_d' else 'leather')) for kk, c in v.items()}) for k, v in shoulder_pads(F, Pb, Pc).items()}, ['shoulder_l', 'shoulder_r'], 6)
        add('ranger_bracers', lambda F, Pb, Pc: {**bracer_line(F, Pb, 'leather', 'leather_d', 'brass'), **leather_gloves(F, Pb, Pc)}, ['wrists', 'hands'], 4)
        add('ranger_trousers', lambda F, Pb, Pc: rc(work_trousers(F, Pb, Pc), {'trousers': 'leather_d', 'trousers_d': 'black_d', 'leather': 'leather_l'}), ['legs'], 1)
        add('ranger_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather_l': 'fur_d', 'brass': 'brass_l'}), ['feet'], 1)
    if key == 'light' and t == 4:   # the Fogrunner's oilskins (Ferrin, epic: working parts)
        add('fogrunner_mask', lambda F, Pb, Pc: {**rc(respirator(F, Pb, Pc), {'brass': 'copper', 'rubber': 'black', 'iron': 'black_d', 'iron_d': 'glow'}), **eye_goggles(F, 'copper', 'glass')}, ['eyes', 'mouth'], 9)
        def oilskin(F, Pb, Pc):
            P = rc(long_coat(F, Pb, Pc), {'cloth_b': 'black', 'cloth_b_d': 'black_d', 'brass': 'copper'})
            top, hip, TW = F['top'], F['hip'], F['TW']; part = 'coat@torso'
            fy = {}
            for (x, y, z) in P[part]: fy[(x, z)] = min(fy.get((x, z), 99), y)
            for k in range(TW + 2):             # a bandolier of vials across the chest, right shoulder to left hip
                x = k - 1; z = top - 1 - round(k * (top - hip - 6) / (TW + 1))
                y = min([fy.get((x, zz), 99) for zz in (z - 1, z, z + 1)]) - 1
                if y > 50: continue
                for zz in (z, z - 1): P[part][(x, y, zz)] = 'leather_d'
                if k % 3 == 1: P[part][(x, y - 1, z + 1)] = 'potion' if k % 2 else 'glow'; P[part][(x, y - 1, z)] = 'glass_l'
            return P
        add('fogrunner_coat', oilskin, ['coat'], 3)
        def gauge_bracer(P, s, f):
            x0, x1, ay0, au0, al0, h0, AW = f
            if s != 'l': return
            for dx in range(-2, 3):
                for dz in range(-2, 3):
                    if abs(dx) + abs(dz) <= 3: P['arm_lower_' + s][((x0 + x1) // 2 + dx, ay0 - 2, al0 + 9 + dz)] = 'copper' if abs(dx) == 2 or abs(dz) == 2 or abs(dx) + abs(dz) == 3 else 'glass_l'
            P['arm_lower_' + s][((x0 + x1) // 2, ay0 - 3, al0 + 9)] = 'red'
        add('fogrunner_bracers', lambda F, Pb, Pc: {**bracer_line(F, Pb, 'black', 'black_d', 'copper', extra=gauge_bracer), **rc(leather_gloves(F, Pb, Pc), {'leather': 'black', 'leather_d': 'black_d'})}, ['wrists', 'hands'], 4)
        add('fogrunner_trousers', lambda F, Pb, Pc: rc(work_trousers(F, Pb, Pc), {'trousers': 'cloth_b_d', 'trousers_d': 'black_d', 'leather': 'copper'}), ['legs'], 1)
        add('fogrunner_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather': 'black', 'leather_d': 'black_d', 'leather_l': 'copper_d', 'brass': 'copper', 'boots': 'black', 'boots_d': 'black_d'}), ['feet'], 1)
    if key == 'light' and t == 5:   # Shadeweave (arcane, legendary: glows)
        def shade_hood(F, Pb, Pc):
            P = rc(hood(F, Pb, Pc), {'wool': 'blued', 'wool_d': 'blued_d'})
            for k, c in list(P['hood@head#2'].items()):
                if c == 'blued_d' and (k[0] + k[2]) % 4 == 0: P['hood@head#2'][k] = 'arc'      # runes round the rim
            for k, c in list(P['capelet@torso'].items()):
                if c == 'blued_d': P['capelet@torso'][k] = 'gilt'
            return P
        add('shadeweave_hood', shade_hood, ['head'], 8, ['hair*'])
        def shade_coat(F, Pb, Pc):
            P = rc(long_coat(F, Pb, Pc), {'cloth_b': 'blued', 'cloth_b_d': 'blued_d', 'brass': 'gilt'})
            for part, v in P.items():
                lo = min(z for (_, _, z) in v)
                for k, c in list(v.items()):
                    if k[2] == lo: v[k] = 'arc'                    # a glowing hem
            return P
        add('shadeweave_coat', shade_coat, ['coat'], 3)
        def rune(P, s, f):
            x0, x1, ay0, au0, al0, h0, AW = f
            for z in range(al0 + 2, au0 - 3, 2): P['arm_lower_' + s][((x0 + x1) // 2, ay0 - 2, z)] = 'arc'
        add('shadeweave_wraps', lambda F, Pb, Pc: {**bracer_line(F, Pb, 'blued_d', 'blued', 'gilt', extra=rune), **rc(leather_gloves(F, Pb, Pc), {'leather': 'blued_d', 'leather_d': 'black_d'})}, ['wrists', 'hands'], 4)
        add('shadeweave_trousers', lambda F, Pb, Pc: rc(work_trousers(F, Pb, Pc), {'trousers': 'blued_d', 'trousers_d': 'black_d', 'leather': 'gilt'}), ['legs'], 1)
        add('shadeweave_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather': 'blued_d', 'leather_d': 'black_d', 'leather_l': 'gilt', 'brass': 'arc', 'boots': 'blued_d', 'boots_d': 'black_d'}), ['feet'], 1)
    if key == 'medium' and t == 1:  # the militia jack (common)
        add('militia_cap', lambda F, Pb, Pc: leather_cap(F, 'leather', 'leather_d'), ['head'], 8)
        def jack(F, Pb, Pc):
            P = gambeson(F, Pb, Pc); top, hip, cx = F['top'], F['hip'], F['cx']
            for (x, y, z), c in list(P['torso'].items()):
                if z >= top - 6 and (x <= 3 or x >= F['TW'] - 4): P['torso'][(x, y, z)] = 'leather' if (x + z) % 3 else 'leather_d'   # leather on the shoulders
            return P
        add('militia_jack', jack, ['chest'], 2)
        add('militia_gloves', leather_gloves, ['hands'], 4)
        add('militia_trousers', lambda F, Pb, Pc: rc(work_trousers(F, Pb, Pc), {'leather': 'quilt'}), ['legs'], 1)
        add('militia_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather_l': 'leather_d', 'brass': 'iron'}), ['feet'], 1)
    if key == 'medium' and t == 2:  # studded leather (uncommon: contrast trim)
        add('studded_cap', lambda F, Pb, Pc: leather_cap(F, 'leather_d', 'black_d', stud='steel_l'), ['head'], 8)
        add('studded_jerkin', lambda F, Pb, Pc: studded(F, Pc, 'leather', 'leather_d', 'steel_l', collar='red_d'), ['chest'], 2)
        def spaulders(F, Pb, Pc):
            P = {}
            for s in SIDES: pauldron(F, P, s, 'leather', lames=2)
            return rc(P, {'brass_l': 'steel_l'})
        add('studded_spaulders', spaulders, ['shoulder_l', 'shoulder_r'], 6)
        add('studded_bracers', lambda F, Pb, Pc: {**bracer_line(F, Pb, 'leather', 'leather_d', 'steel'), **leather_gloves(F, Pb, Pc)}, ['wrists', 'hands'], 4)
        add('studded_leggings', lambda F, Pb, Pc: rc(greaves(F, Pb, Pc), {'brass': 'leather', 'brass_d': 'leather_d', 'leather': 'leather_d', 'glow': 'steel_l'}), ['legs'], 1)
        add('studded_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather_l': 'red_d', 'brass': 'steel_l'}), ['feet'], 1)
    if key == 'medium' and t == 4:  # the Ferrin mechanist's harness (epic)
        add('mechanist_mask', lambda F, Pb, Pc: {**eye_goggles(F, 'steel_d', 'glass'), **half_mask(F, 'black', 'black_d', 'copper')}, ['eyes', 'mouth'], 9)
        def mech_brig(F, Pb, Pc):
            P = rc(brigandine(F, Pb, Pc), {'red': 'black', 'red_d': 'black_d', 'brass_l': 'copper', 'leather_d': 'leather_d'})
            chest_core(F, P, 'glow', 'copper'); return P
        add('mechanist_brigandine', mech_brig, ['chest'], 2)
        def mech_pair(F, Pb, Pc):
            P = {}
            for s in SIDES: pauldron(F, P, s, 'steel', lames=3, cog=True)
            return rc(P, {'brass_l': 'glow'})
        add('mechanist_pauldrons', mech_pair, ['shoulder_l', 'shoulder_r'], 6)
        add('mechanist_gloves', lambda F, Pb, Pc: rc(work_gloves(F, Pb, Pc), {'leather': 'black', 'leather_d': 'black_d', 'leather_l': 'copper'}), ['hands'], 4)
        add('mechanist_greaves', lambda F, Pb, Pc: rc(greaves(F, Pb, Pc), {'brass': 'black', 'brass_d': 'copper', 'leather': 'leather_d'}), ['legs'], 1)
        add('mechanist_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather': 'black', 'leather_d': 'black_d', 'leather_l': 'copper', 'brass': 'copper', 'boots': 'black', 'boots_d': 'black_d'}), ['feet'], 1)
    if key == 'medium' and t == 5:  # the arcane brigandine (legendary)
        add('runeguard_sallet', lambda F, Pb, Pc: sallet(F, 'blued', 'blued_d', 'gilt', 'arc'), ['head'], 8, ['hair*'])
        def rune_brig(F, Pb, Pc):
            P = rc(brigandine(F, Pb, Pc), {'red': 'blued', 'red_d': 'blued_d', 'brass_l': 'gilt'})
            chest_core(F, P, 'arc', 'gilt'); return P
        add('runeguard_brigandine', rune_brig, ['chest'], 2)
        def rune_pair(F, Pb, Pc):
            P = {}
            for s in SIDES: pauldron(F, P, s, 'blued', lames=3, cog=True)
            return rc(P, {'brass_l': 'arc', 'iron': 'gilt', 'iron_d': 'blued_d'})
        add('runeguard_pauldrons', rune_pair, ['shoulder_l', 'shoulder_r'], 6)
        add('runeguard_gauntlets', lambda F, Pb, Pc: rc(gauntlets(F, Pb, Pc), {'iron': 'blued', 'iron_d': 'blued_d', 'iron_l': 'gilt'}), ['hands'], 4)
        add('runeguard_greaves', lambda F, Pb, Pc: rc(greaves(F, Pb, Pc), {'brass': 'blued', 'brass_d': 'gilt', 'leather': 'blued_d', 'glow': 'arc'}), ['legs'], 1)
        add('runeguard_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather': 'blued_d', 'leather_d': 'black_d', 'leather_l': 'gilt', 'brass': 'arc', 'boots': 'blued_d', 'boots_d': 'black_d'}), ['feet'], 1)
    if key == 'heavy' and t == 1:   # scrap mail (common)
        add('scrap_kettle', lambda F, Pb, Pc: kettle_helm(F, 'iron', 'iron_d', 'iron_l'), ['head'], 8)
        add('scrap_mail', lambda F, Pb, Pc: mail(F, Pc, 'iron', 'iron_d', 'leather_d'), ['chest'], 2)
        def mail_sleeves(F, Pb, Pc):
            P = {}
            for s in SIDES:
                P['arm_upper_' + s] = paint(grow(Pb['arm_upper_' + s]), lambda x, y, z, f, b, a, m: 'iron' if (x + y + z) % 2 else 'iron_d')
                pauldron(F, P, s, 'iron', lames=1)
            return P
        add('scrap_sleeves', mail_sleeves, ['shoulder_l', 'shoulder_r', 'arms'], 4)
        add('scrap_gloves', work_gloves, ['hands'], 4)
        add('scrap_splints', lambda F, Pb, Pc: rc(greaves(F, Pb, Pc), {'brass': 'iron', 'brass_d': 'iron_d', 'glow': 'iron_l'}), ['legs'], 1)
        add('scrap_boots', lambda F, Pb, Pc: rc(tall_boots(F, Pb, Pc), {'leather_l': 'leather_d', 'brass': 'iron'}), ['feet'], 1)
    if key == 'heavy' and t == 2:   # steel half-plate (uncommon)
        add('halfplate_sallet', lambda F, Pb, Pc: sallet(F, 'steel', 'steel_d', 'steel_l', 'brass'), ['head'], 8, ['hair*'])
        add('halfplate_breastplate', lambda F, Pb, Pc: rc(breastplate(F, Pb, Pc), {'iron': 'steel', 'iron_d': 'steel_d', 'iron_l': 'steel_l'}), ['chest'], 2)
        def half_arms(F, Pb, Pc):
            P = rc(plate_arms(F, Pb, Pc), {'iron': 'steel', 'iron_d': 'steel_d', 'iron_l': 'steel_l', 'copper': 'steel_d', 'copper_d': 'steel_d', 'brass': 'leather_d', 'brass_d': 'leather_d'})
            return {k: v for k, v in P.items() if not k.startswith('piston')}
        add('halfplate_arms', half_arms, ['shoulder_l', 'shoulder_r', 'arms'], 4)
        add('halfplate_gauntlets', lambda F, Pb, Pc: rc(gauntlets(F, Pb, Pc), {'iron': 'steel', 'iron_d': 'steel_d', 'iron_l': 'brass'}), ['hands'], 4)
        add('halfplate_legs', lambda F, Pb, Pc: rc(plate_legs(F, Pb, Pc), {'iron': 'steel', 'iron_d': 'steel_d', 'iron_l': 'steel_l', 'brass_l': 'brass'}), ['legs'], 1)
        add('halfplate_sabatons', lambda F, Pb, Pc: rc(sabatons(F, Pb, Pc), {'iron': 'steel', 'iron_d': 'steel_d'}), ['feet'], 1)
    if key == 'heavy' and t == 5:   # arcane full plate (legendary)
        def crown_helm(F, Pb, Pc):
            P = rc(full_helm(F, Pb, Pc), {'iron': 'blued', 'iron_d': 'blued_d', 'iron_l': 'gilt', 'rubber': 'arc', 'brass': 'gilt', 'brass_l': 'arc'})
            h = Head(F); part = 'helm@head#2'
            for i, c in enumerate(range(-2, h.W + 2, 3)):          # a crown of gilt points
                for k in range(2 + (i % 2) * 2): h.put(P, part, c, -2, -3 - k, 'gilt' if k < 3 else 'arc')
            return P
        add('arcplate_helm', crown_helm, ['head', 'eyes', 'mouth'], 8, ['hair*', 'beard*'])
        def arc_breast(F, Pb, Pc):
            P = rc(breastplate(F, Pb, Pc), {'iron': 'blued', 'iron_d': 'blued_d', 'iron_l': 'gilt', 'brass_l': 'gilt'})
            chest_core(F, P, 'arc', 'gilt'); return P
        add('arcplate_breastplate', arc_breast, ['chest', 'coat'], 2)
        add('arcplate_arms', lambda F, Pb, Pc: rc(plate_arms(F, Pb, Pc), {'iron': 'blued', 'iron_d': 'blued_d', 'iron_l': 'gilt', 'copper': 'arc', 'copper_d': 'arc_d', 'brass': 'gilt', 'brass_d': 'gilt', 'brass_l': 'arc'}), ['shoulder_l', 'shoulder_r', 'arms'], 4)
        add('arcplate_gauntlets', lambda F, Pb, Pc: rc(gauntlets(F, Pb, Pc), {'iron': 'blued', 'iron_d': 'blued_d', 'iron_l': 'gilt'}), ['hands'], 4)
        add('arcplate_legs', lambda F, Pb, Pc: rc(plate_legs(F, Pb, Pc), {'iron': 'blued', 'iron_d': 'blued_d', 'iron_l': 'gilt', 'brass_l': 'arc'}), ['legs'], 1)
        add('arcplate_sabatons', lambda F, Pb, Pc: rc(sabatons(F, Pb, Pc), {'iron': 'blued', 'iron_d': 'gilt'}), ['feet'], 1)
    return S
NEW_SETS = {('light', 3): "Ranger's tooled leathers", ('light', 4): "Fogrunner's oilskins", ('light', 5): 'Shadeweave',
            ('medium', 1): 'Militia jack', ('medium', 2): 'Studded leather', ('medium', 4): "Mechanist's harness", ('medium', 5): 'Runeguard brigandine',
            ('heavy', 1): 'Scrap mail', ('heavy', 2): 'Steel half-plate', ('heavy', 5): 'Arcane full plate'}

# ---------------------------------------------------------------- the catalogue
# order: the fixed layering from the inside out (design doc): wardrobe, legs and feet, chest, coat, arms, belt,
# shoulders, back, head; a later layer wins where two would take the same part.
# ---------------------------------------------------------------- Adam, the bridge warden (main-story NPC, never dropped)
def adam_helm(F, Pb, Pc):
    """Adam's helm: an iron face grown onto his skull over three wars, plates of every age riveted over one another
    (black iron, rust, dark bronze gone green). A slit across the eyes: his own left eye looks out of a ragged hole, a
    lantern lens burnt low sits where the right was. A breathing grille, side pipes, a heavy gorget, the broken spikes
    of a crown, votive tags the people he saved hung on him, and Merrith's bridge mark worn faint on the brow."""
    h = Head(F); W, D, H = h.W, h.D, h.H; part = 'helm@head#2'; mid = h.mid
    def plate(c, d, v):              # the patchwork: plates in blocks, staggered by row, their seams darker
        bi = (c + (v // 7) * 3) // 6 + (v // 7) * 5 + (d // 6) * 3
        col = ('oldiron', 'black', 'oldiron', 'oldbrass_d', 'oldiron', 'black', 'rust_d')[bi % 7]
        if (c + (v // 7) * 3) % 6 == 0 or v % 7 == 0: col = 'black_d'
        if ((c + (v // 7) * 3) % 6 == 1 or (c + (v // 7) * 3) % 6 == 5) and v % 7 == 1: col = 'oldiron_l'   # rivets by the seams
        if (c * 7 + v * 5 + d * 3) % 31 == 0: col = 'rust'                                                 # flecks of rust
        return col
    P, _ = helm_shell(F, part, H + 1, plate, thick=2)
    V = P[part]
    def put(c, d, v, col): V[h.xyz(c, d, v)] = col
    def cut(c, d, v): V.pop(h.xyz(c, d, v), None)
    e0, e1 = h.eyes
    for c in range(-2, W + 2):                       # the brow: a heavy ridge over the slit
        for v in (10, 11): put(c, -3, v, 'black_d' if v == 11 else 'oldiron')
    for c in range(e0 - 1, e1 + 7):                  # the slit, dark, across both eyes
        for v in (12, 17):
            if 0 <= c < W: put(c, -2, v, 'black_d')
    for c in range(e0, e0 + 6):                      # his own eye looks out through a ragged hole
        for v in range(12, 18):
            if (c in (e0, e0 + 5)) and v in (12, 17): continue
            if (c, v) == (e0 + 5, 16): continue
            cut(c, -2, v); cut(c, -1, v)
    for (c, v) in ((e0 - 1, 13), (e0 - 1, 16), (e0 + 6, 13), (e0 + 6, 15), (e0 + 2, 18), (e0 + 3, 11)): put(c, -2, v, 'rust_d')
    cc, vc = e1 + 2.5, 14.5                          # the lantern lens where his right eye was: a rim and a dull glow
    for c in range(e1 - 2, e1 + 8):
        for v in range(10, 20):
            q = ((c - cc) ** 2 + (v - vc) ** 2) ** 0.5
            if q <= 2.2: put(c, -3, v, 'lens_dim' if q > 1 else 'glow')
            elif q <= 3.6: put(c, -3, v, 'bronze_d'); put(c, -4, v, 'verd' if (c + v) % 3 == 0 else 'bronze_d') if q > 3 else None
    for c in range(mid - 5, mid + 5):                # the breathing grille: bars over dark slots
        for v in range(20, 27):
            if abs(c - mid + 0.5) + max(0, v - 24) * 1.5 > 5: continue
            put(c, -3, v, 'oldiron_l' if c % 2 else 'black_d'); put(c, -2, v, 'black_d')
    for c in range(mid - 6, mid + 6): put(c, -3, 19, 'oldiron'); put(c, -3, 27, 'oldiron')
    for sc in (mid - 7, mid + 6):                    # pipes from the grille back round the jaw to the gorget
        for k in range(0, D // 2):
            put(sc + (-1 if sc < mid else 1) * min(k, 3), -3 + k, 25 + k // 3, 'verd_d' if k % 3 == 0 else 'copper_d')
    for c in range(-3, W + 3):                       # the gorget: thick black-iron rings, a rusted lower lip
        for d in range(-4, D + 3):
            if 0 <= c < W and -1 <= d < D: continue
            for v in (H, H + 1, H + 2):
                if ((c in (-3, W + 2)) + (d in (-4, D + 2))) >= 2: continue
                put(c, d, v, 'rust_d' if v == H + 2 else ('black' if v == H else 'oldiron'))
    for c in range(-2, W + 2):                       # the crown's band, and its spikes, most snapped off long ago
        for d in range(-2, D + 2):
            ring = c in (-2, W + 1) or d in (-2, D + 1)
            if not ring or ((c in (-2, W + 1)) and (d in (-2, D + 1))): continue
            put(c, d, -2, 'bronze_d'); put(c, d, -3, 'verd_d' if (c + d) % 4 == 0 else 'bronze_d')
    spikes = [(mid - 1, -2, 7), (mid + 3, -2, 3), (mid - 5, -2, 4), (mid + 7, -2, 2), (mid - 9, -2, 2), (-2, D // 3, 3),
              (W + 1, D // 3, 5), (-2, 2 * D // 3, 2), (W + 1, 2 * D // 3, 2), (mid, D + 1, 3)]
    for (c, d, n) in spikes:
        for k in range(n):
            put(c, d, -4 - k, 'verd' if k == n - 1 and n < 4 else ('bronze_d' if k < n - 2 else 'rust_l' if n < 4 else 'bronze_l'))
            if k < n // 2: put(c + 1 if c < mid else c - 1, d, -4 - k, 'bronze_d')
    for (c, v) in ((mid - 1, 4), (mid, 4), (mid - 2, 5), (mid + 1, 5), (mid - 3, 6), (mid + 2, 6), (mid - 3, 7), (mid + 2, 7),
                   (mid - 1, 6), (mid, 6), (mid - 1, 7), (mid, 7)):       # Merrith's mark on the brow: a bridge, worn faint
        put(c, -2, v, 'gilt' if (c + v) % 3 else 'bronze_l')
    tags = [(-3, 2, 'ivory_d'), (-3, D - 5, 'bronze_l'), (W + 2, 4, 'ivory'), (W + 2, D - 3, 'verd'), (3, D + 2, 'ivory_d'), (W - 6, D + 2, 'bronze_l'), (mid, D + 2, 'ivory')]
    for (c, d, col) in tags:                         # votive tags on cords from the crown's band
        for v in range(-1, 3): put(c, d, v, 'cord')
        for v in range(3, 7):
            put(c, d, v, col if v < 6 else ('rust_d' if col != 'ivory' else 'ivory_d'))
            put(c + (0 if c in (-3, W + 2) else 1), d + (1 if c in (-3, W + 2) else 0), v, col)
    return P
AGED = {'steel': 'oldiron', 'steel_l': 'oldiron_l', 'steel_d': 'black_d', 'iron': 'oldiron', 'iron_l': 'oldiron_l', 'iron_d': 'black_d',
        'brass': 'oldbrass', 'brass_l': 'oldbrass_l', 'brass_d': 'oldbrass_d', 'bronze': 'oldbrass_d', 'bronze_d': 'oldbrass_d', 'bronze_l': 'oldbrass', 'copper': 'verd_d',
        'copper_d': 'rust_d', 'gilt': 'oldbrass_l', 'black': 'black_d', 'leather': 'leather_d', 'leather_l': 'leather', 'hose': 'red_d',
        'hose_d': 'black_d', 'glow': 'lens_dim', 'arc': 'lens_dim', 'glass': 'verd_d', 'glass_l': 'verd'}
def aged(fn):
    """the piece made old: its metals darkened (AGED), and blotches of rust over the iron and verdigris over the bronze,
    clumped so they read as weather rather than noise"""
    rusts = {'oldiron', 'oldiron_l'}; greens = {'oldbrass', 'oldbrass_d'}
    def out(F, Pb, Pc):
        P = fn(F, Pb, Pc); R = {}
        for part, vox in P.items():
            R[part] = {}
            for (x, y, z), c in vox.items():
                a = AGED.get(c, c); n = (x // 3 * 73 + y // 3 * 151 + z // 4 * 37) % 17; f = (x * 7 + y * 11 + z * 13) % 5
                if a in rusts and n < 2 and f < 3: a = 'rust_d' if f else 'rust'
                elif a in greens and n < 2 and f < 2: a = 'verd_d'
                R[part][(x, y, z)] = a
        return R
    return out

ITEMS = {
    'warden_hood':        (hood, 'light', ['head'], 8, ['hair*']),     # every hair piece ('hair*' matches hair, hair_bun, ...)
    'warden_jerkin':      (jerkin, 'light', ['chest'], 2, []),
    'warden_bracers':     (bracers, 'light', ['wrists'], 4, []),
    'warden_boots':       (tall_boots, 'light', ['feet'], 1, []),
    'warden_belt':        (warden_belt, 'light', ['waist'], 5, []),
    'tinker_goggles':     (goggles, 'medium', ['eyes'], 9, []),
    'tinker_brigandine':  (brigandine, 'medium', ['chest'], 2, []),
    'tinker_pauldron':    (mech_pauldron, 'medium', ['shoulder_l'], 6, []),
    'canister_gauntlet':  (canister_gauntlet, 'medium', ['hand_r', 'wrist_r'], 4, []),
    'tinker_belt':        (tool_belt, 'medium', ['waist'], 5, []),
    'steam_respirator':   (respirator, 'heavy', ['mouth'], 9, []),
    'steam_cuirass':      (cuirass, 'heavy', ['chest'], 2, []),
    'steam_pauldrons':    (brass_pauldrons, 'heavy', ['shoulder_l', 'shoulder_r'], 6, []),
    'steam_boiler':       (boiler, 'heavy', ['back'], 7, []),
    'steam_greaves':      (greaves, 'heavy', ['legs'], 1, []),
    'steam_gloves':       (work_gloves, 'heavy', ['hands'], 4, []),
    'iron_helm':          (full_helm, 'plate', ['head', 'eyes', 'mouth'], 8, ['hair*', 'beard*']),
    'iron_breastplate':   (breastplate, 'plate', ['chest', 'coat'], 2, []),
    'iron_arms':          (plate_arms, 'plate', ['shoulder_l', 'shoulder_r', 'arms'], 4, []),
    'iron_gauntlets':     (gauntlets, 'plate', ['hands'], 4, []),
    'iron_legs':          (plate_legs, 'plate', ['legs'], 1, []),
    'iron_sabatons':      (sabatons, 'plate', ['feet'], 1, []),
    'arcane_rig':         (rig, 'rig', ['rig'], 10, []),
    'harpoon_cannon':     (harpoon_cannon, 'cybernetic', ['shoulder_r'], 6, []),
    'grapple_bracer':     (grapple_bracer, 'cybernetic', ['wrist_l'], 4, []),
    'spyglass_eye':       (spyglass_eye, 'cybernetic', ['eye_r'], 9, []),
    'fog_filter_jaw':     (cyber_jaw('filter'), 'cybernetic', ['mouth'], 9, ['beard*']),
    'bellows_jaw':        (cyber_jaw('bellows'), 'cybernetic', ['mouth'], 9, ['beard*']),
    'furnace_jaw':        (cyber_jaw('furnace'), 'cybernetic', ['mouth'], 9, ['beard*']),
    'survey_crown':       (skull_plate('survey'), 'cybernetic', ['head'], 8, ['hair', 'hair_bun', 'hair_crown', 'hair_mane', 'hair_knot']),   # passive: accuracy
    'seers_lattice':      (skull_plate('seer'), 'cybernetic', ['head'], 8, ['hair', 'hair_bun', 'hair_crown', 'hair_mane', 'hair_knot']),    # passive: critical rate
    'surgeons_plate':     (skull_plate('surgeon'), 'cybernetic', ['head'], 8, ['hair*']),                                     # passive: armour
    'steam_heart':        (furnace_heart('steam'), 'cybernetic', ['chest'], 9, []),
    'arc_heart':          (furnace_heart('arc'), 'cybernetic', ['chest'], 9, []),
    'ember_heart':        (furnace_heart('ember'), 'cybernetic', ['chest'], 9, []),
    'sprinter_legs':      (cyber_legs('sprinter'), 'cybernetic', ['legs'], 0, []),
    'stomper_legs':       (cyber_legs('stomper'), 'cybernetic', ['legs'], 0, []),
    'strider_legs':       (cyber_legs('strider'), 'cybernetic', ['legs'], 0, []),
    'jumpers_heels':      (spring_heels('jumper'), 'cybernetic', ['heels'], 3, []),
    'pouncers_heels':     (spring_heels('pouncer'), 'cybernetic', ['heels'], 3, []),
    'featherfall_heels':  (spring_heels('feather'), 'cybernetic', ['heels'], 3, []),
    'welders_arm':        (auto_arm('mender'), 'cybernetic', ['back_arm_l'], 7, []),      # automated: repairs your summons
    'welders_arm_right':  (mirrored(auto_arm('mender')), 'cybernetic', ['back_arm_r'], 7, []),
    'mist_sprayer_arm':   (auto_arm('medic'), 'cybernetic', ['back_arm_l'], 7, []),      # automated: heals the most hurt ally
    'mist_sprayer_arm_right': (mirrored(auto_arm('medic')), 'cybernetic', ['back_arm_r'], 7, []),
    'patchwork_graft':    (grafted_torso('light'), 'cybernetic', ['chest'], 2, []),      # grafted torsos: light, medium, heavy
    'ribcage_graft':      (grafted_torso('medium'), 'cybernetic', ['chest'], 2, []),
    'ironbound_graft':    (grafted_torso('heavy'), 'cybernetic', ['chest'], 2, []),
    'douser_arm':         (auto_arm('cleanser'), 'cybernetic', ['back_arm_l'], 7, []),      # automated: clears burning, poison
    'douser_arm_right':   (mirrored(auto_arm('cleanser')), 'cybernetic', ['back_arm_r'], 7, []),
    'cartridge_wheel_arm': (auto_arm('gunloader'), 'cybernetic', ['back_arm_l'], 7, []),    # automated: reloads guns
    'cartridge_wheel_arm_right': (mirrored(auto_arm('gunloader')), 'cybernetic', ['back_arm_r'], 7, []),
    'bolt_crank_arm':     (auto_arm('boltloader'), 'cybernetic', ['back_arm_l'], 7, []),     # automated: winds crossbows
    'bolt_crank_arm_right': (mirrored(auto_arm('boltloader')), 'cybernetic', ['back_arm_r'], 7, []),
    'scorpion_tail':      (auto_arm('stinger'), 'cybernetic', ['back_arm_l'], 7, []),        # automated: stings and poisons the nearest enemy
    'scorpion_tail_right': (mirrored(auto_arm('stinger')), 'cybernetic', ['back_arm_r'], 7, []),
    'pepperbox_arm':      (auto_arm('pepperbox'), 'cybernetic', ['back_arm_l'], 7, []),      # automated: quick light shots at the nearest enemy
    'pepperbox_arm_right': (mirrored(auto_arm('pepperbox')), 'cybernetic', ['back_arm_r'], 7, []),
    'veteran_iron_arm':   (cyber_arm('veteran'), 'cybernetic', ['arm_r', 'wrist_r', 'hand_r'], 9, []),      # the cyber arms: cosmetic, one per arm slot
    'veteran_iron_arm_left': (mirrored(cyber_arm('veteran')), 'cybernetic', ['arm_l', 'wrist_l', 'hand_l'], 9, []),
    'clockwork_arm':      (cyber_arm('clockwork'), 'cybernetic', ['arm_r', 'wrist_r', 'hand_r'], 9, []),
    'clockwork_arm_left': (mirrored(cyber_arm('clockwork')), 'cybernetic', ['arm_l', 'wrist_l', 'hand_l'], 9, []),
    'ferrin_piston_arm':  (cyber_arm('ferrin'), 'cybernetic', ['arm_r', 'wrist_r', 'hand_r'], 9, []),
    'ferrin_piston_arm_left': (mirrored(cyber_arm('ferrin')), 'cybernetic', ['arm_l', 'wrist_l', 'hand_l'], 9, []),
    'arcane_bone_arm':    (cyber_arm('arcane'), 'cybernetic', ['arm_r', 'wrist_r', 'hand_r'], 9, []),
    'arcane_bone_arm_left': (mirrored(cyber_arm('arcane')), 'cybernetic', ['arm_l', 'wrist_l', 'hand_l'], 9, []),
    'colossus_gauntlets': (colossus_gauntlets, 'heavy', ['wrists', 'hands', 'main_hand', 'off_hand'], 4, []),
    'adam_helm':          (adam_helm, 'npc', ['head', 'eyes', 'mouth'], 8, ['hair*', 'beard*']),      # Adam only: aged copies of his gear
    **{'adam_' + _k: (aged(_f), 'npc', _sl, _o, _hd) for _k, (_f, _sl, _o, _hd) in {
        'colossus_arms': (colossus_arms, ['shoulder_l', 'shoulder_r', 'arms', 'wrists', 'hands', 'main_hand', 'off_hand'], 6, []),
        'ironbound_graft': (grafted_torso('heavy'), ['chest'], 2, []), 'stomper_legs': (cyber_legs('stomper'), ['legs'], 0, []),
        'pouncers_heels': (spring_heels('pouncer'), ['heels'], 3, []), 'welders_arm': (auto_arm('mender'), ['back_arm_l'], 7, []),
        'mist_sprayer_arm_right': (mirrored(auto_arm('medic')), ['back_arm_r'], 7, [])}.items()},
    'colossus_arms':      (colossus_arms, 'heavy', ['shoulder_l', 'shoulder_r', 'arms', 'wrists', 'hands', 'main_hand', 'off_hand'], 6, []),
}
ITEMS.update({
    'cloth_cap':      (cap, 'common', ['head'], 8, ['hair', 'hair_bun', 'hair_crown', 'hair_mane', 'hair_knot']),     # the hair on top; tails and locks hang out
    'spectacles':     (spectacles, 'common', ['eyes'], 9, []),
    'wool_scarf':     (scarf, 'common', ['mouth'], 9, ['beard*']),
    'shoulder_pads':  (shoulder_pads, 'common', ['shoulder_l', 'shoulder_r'], 6, []),
    'armbands':       (armbands, 'common', ['arms'], 4, []),
    'gambeson':       (gambeson, 'common', ['chest'], 2, []),
    'long_coat':      (long_coat, 'common', ['coat'], 3, []),
    'wrist_wraps':    (wrist_wraps, 'common', ['wrists'], 4, []),
    'leather_gloves': (leather_gloves, 'common', ['hands'], 4, []),
    'plain_belt':     (plain_belt, 'common', ['waist'], 5, []),
    'work_trousers':  (work_trousers, 'common', ['legs'], 1, []),
    'shoes':          (shoes, 'common', ['feet'], 1, []),
    'knapsack':       (knapsack, 'common', ['back'], 7, []),
    'quiver':         (quiver, 'common', ['ammo'], 6, []),
    'bolt_case':      (bolt_case, 'common', ['ammo'], 6, []),
    'bullet_pouch':   (bullet_pouch, 'common', ['ammo'], 6, []),
    'warp_pouch':     (warp_pouch, 'common', ['pouch'], 6, []),
    **{_k + ('_2' if _i else ''): (belt_tool(_k, _i), 'common', ['socket_%d' % (_i + 1)], 6, []) for _k in BELT_TOOLS for _i in (0, 1)},   # belt tools: two sockets
    **{'%s_t%d' % (k, t): (ammo_tier(k, t), TIERS[t], ['ammo'], 6, []) for k in ('quiver', 'bolt_case', 'bullet_pouch') for t in (2, 3)},
})
for _k, _c in TOOLS.items():
    _h, _cr = tool_item(_k, _c)
    ITEMS[_k] = (_h, 'common', ['main_hand'] + (['off_hand'] if _c == 'back' else []), 11, [], _cr)
for _k, (_c, _n, _st) in IRON.items():
    _h, _cr = iron_item(_k)
    _slots = {0: ['off_hand'], 1: ['main_hand'], 2: ['main_hand', 'off_hand']}[_n]
    ITEMS['iron_' + _k] = (_h, 'common', _slots, 11, [], _cr)
STANCE = {'iron_' + k: st for k, (_, _, st) in IRON.items()}
TIERED = ['sword', 'greatsword', 'dagger', 'axe', 'greataxe', 'mace', 'hammer', 'warhammer', 'spear', 'bow', 'heavy_crossbow', 'pistol', 'rifle', 'blunderbuss', 'shield', 'tower_shield', 'parrying_dagger']        # types built at tiers 2-5 so far (the item list)
for _k in TIERED:
    for _t, _r in TIERS.items():
        _h, _cr = iron_item(_k, _t)
        ITEMS['%s_t%d' % (_k, _t)] = (_h, _r, {0: ['off_hand'], 1: ['main_hand'], 2: ['main_hand', 'off_hand']}[IRON[_k][1]], 11, [], _cr)
        STANCE['%s_t%d' % (_k, _t)] = IRON[_k][2]
for _t in range(1, 6):     # power gauntlets: worn on both hands, the same drawn and carried
    _pg = (lambda t: lambda F, Pb, Pc: power_gauntlets(F, Pb, Pc, t))(_t)
    _nm = 'iron_power_gauntlets' if _t == 1 else 'power_gauntlets_t%d' % _t
    ITEMS[_nm] = (_pg, 'common' if _t == 1 else TIERS[_t], ['wrists', 'hands', 'main_hand', 'off_hand'], 4, [], _pg)
    STANCE[_nm] = 'fists'
SETS = {
    'light':  ("Warden's leathers", ['warden_hood', 'warden_jerkin', 'warden_bracers', 'warden_boots', 'warden_belt']),
    'medium': ("Tinkerer's brigandine", ['tinker_goggles', 'tinker_brigandine', 'tinker_pauldron', 'canister_gauntlet', 'tinker_belt']),
    'heavy':  ("Steamwright's brass", ['steam_respirator', 'steam_cuirass', 'steam_pauldrons', 'steam_boiler', 'steam_greaves', 'steam_gloves']),
    'plate':  ('Ironclad plate', ['iron_helm', 'iron_breastplate', 'iron_arms', 'iron_gauntlets', 'iron_legs', 'iron_sabatons']),
    'rig':    ('Arcane engine rig', ['tinker_goggles', 'arcane_rig']),
    'arm_utility': ('Tinkerer with a welder\'s arm (repairs summons)', ['tinker_goggles', 'tinker_brigandine', 'canister_gauntlet', 'tinker_belt', 'welders_arm']),
    'arm_combat': ('Warden with a scorpion tail (stings)', ['warden_jerkin', 'warden_bracers', 'warden_boots', 'warden_belt', 'scorpion_tail']),
    'arm_defence': ('Ironclad with a mist sprayer (heals allies)', ['iron_breastplate', 'iron_arms', 'iron_gauntlets', 'iron_legs', 'iron_sabatons', 'mist_sprayer_arm']),
    'arm_cannons': ('Steamwright with twin pepperbox arms', ['steam_respirator', 'steam_cuirass', 'steam_greaves', 'steam_gloves', 'pepperbox_arm', 'pepperbox_arm_right']),
    'gauntlets': ('Colossus gauntlets over light leathers', ['warden_hood', 'warden_jerkin', 'warden_boots', 'warden_belt', 'colossus_gauntlets']),
    'basics': ('Basics: one common item in every slot', ['cloth_cap', 'spectacles', 'wool_scarf', 'shoulder_pads', 'armbands', 'gambeson', 'long_coat', 'wrist_wraps', 'leather_gloves', 'plain_belt', 'work_trousers', 'shoes', 'knapsack', 'hatchet']),
    'colossus': ('Colossus arms over light leathers', ['warden_jerkin', 'warden_boots', 'warden_belt', 'colossus_arms']),
}
for (_key, _t), _name in NEW_SETS.items():
    _S = armour_set(_key, _t)
    for _n, _fn, _slots, _order, _hides in _S: ITEMS[_n] = (_fn, _key, _slots, _order, _hides)
    SETS['%s_t%d' % (_key, _t)] = (_name, [_n for _n, *_ in _S])

def _cover_cyber_legs():
    """boots and sabatons hide the cyber legs' feet, and their shins where the boot replaces the shin"""
    Pb, _ = mc.build('hrimfolk', 'm', dressed=False); F = mc.build.frame; Pc, _ = mc.build('hrimfolk', 'm', dressed=True)
    for name, (fn, tier, slots, order, hides, *rest) in list(ITEMS.items()):
        if 'feet' not in slots or tier == 'cybernetic': continue
        parts = fn(F, Pb, Pc); add = ['cyberfoot'] + (['cybershin'] if any(k.startswith('leg_lower') for k in parts) else [])
        ITEMS[name] = (fn, tier, slots, order, list(hides) + [h for h in add if h not in hides], *rest)
_cover_cyber_legs()

if __name__ == '__main__':
    db = {'items': {}, 'sets': {k: {'name': n, 'items': v} for k, (n, v) in SETS.items()}}
    for name, (fn, tier, slots, order, hides, *carried) in ITEMS.items():
        db['items'][name] = {'tier': tier, 'slots': slots, 'order': order, 'hides': hides, 'file': 'res://assets/voxel/gear/%s/%%s_%%s.vox' % name}
        os.makedirs(os.path.join(ROOT, 'assets', 'voxel', 'gear', name), exist_ok=True)
        if carried:
            db['items'][name]['carried'] = 'res://assets/voxel/gear/%s_carried/%%s_%%s.vox' % name
            db['items'][name]['stance'] = STANCE.get(name) or ('polearm' if TOOLS.get(name) == 'back' else 'one_hand')
            os.makedirs(os.path.join(ROOT, 'assets', 'voxel', 'gear', name + '_carried'), exist_ok=True)
    tall = {}
    for people in mc.PEOPLES:
        for sex in ('m', 'f'):
            Pb, PAL = mc.build(people, sex, dressed=False); F = mc.build.frame
            Pc, _ = mc.build(people, sex, dressed=True)
            pal = dict(PAL); pal.update(MAT); mb.COL = pal; mb.NAMES = list(pal)
            for name, (fn, *_r) in ITEMS.items():
                import contextlib, io
                for suffix, f_ in (('', fn),) + ((('_carried', _r[-1]),) if len(_r) == 5 else ()):
                    parts = {k: v for k, v in f_(F, Pb, Pc).items() if v}
                    path = os.path.join(ROOT, 'assets', 'voxel', 'gear', name + suffix, '%s_%s.vox' % (people, sex))
                    with contextlib.redirect_stdout(io.StringIO()): mb.write(path, parts)
                if name == 'arcane_rig':
                    z = [vz / (2 if '#2' in k else 1) for k, v in {**Pb, **parts}.items() for (_, _, vz) in v]
                    x = [vx for k, v in parts.items() for (vx, _, _) in v]
                    tall[(people, sex)] = ((max(z) - min(z) + 1) * 0.025, (max(x) - min(x) + 1) * 0.025)
    json.dump(db, open(os.path.join(ROOT, 'data', 'equipment.json'), 'w'), indent=1)
    print('%d items x %d bodies' % (len(ITEMS), 2 * len(mc.PEOPLES)))
    for k, (h, w) in tall.items(): print('rig on %s %s: %.2f m tall, %.2f m wide' % (k[0], k[1], h, w))
