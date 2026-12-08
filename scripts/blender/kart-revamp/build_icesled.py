# Ice Sled v2 ("Fast & slippery"): a racing bobsled a penguin would own. One
# smooth ice-blue shell with a white belly and a bullet nose, an open padded
# cockpit, four steel-edged runners on struts (a sprung front pair, a long rear
# pair), push bars, a smoked screen, twin canted stabilisers and two jet
# nozzles in the transom.
# Built from nothing by script (no imported meshes, no external images).
#
#   blender -b -P build_icesled.py -- out/ice-sled-v2.glb [--preview renders/wip] [--nobake]
#
# Kart frame while building: +X nose, +Y left, +Z up, length about 1.0, ground z=0.
# The file it replaces (src/assets/game/models/tripo/ice-sled.glb) has its nose
# on glTF +X (KART_NOSE_YAW.icesled = -PI/2), so unlike the other rebuilds this
# one is NOT turned round at the end. It is scaled to the old file's length
# (1.0) and put on the contract's origin: centre of the footprint, runners on
# y = 0, nothing below them.
#
# No wheels: the race spins every node whose name contains wheel/tyre/tire and
# only steers nodes in that same list, so a sled has none and its runners are
# part of the one body mesh. The runners are the widest thing on the sled and
# are long, so the game's fused-body wheel finder (analyseFusedKartBody) finds
# no round hubs and adds no spin bands.
# The script prints SEAT_X, the value for `pack-glb.mjs --seat=`.
#
# Paint: the blue of the shell, the stabilisers, the strut fairings and the
# runner tips is saturated and takes the racer's tint and bought paints.
# The white belly, stripes, number disc and frost, the runners, steel, chrome,
# seat, liner, glass and trim are neutral and stay put. The lamps and the jet
# glow are protected (emissive).
import bpy, bmesh, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kart_lib import *
import kart_lib as L
import studio

argv = sys.argv[sys.argv.index('--') + 1:]
out_glb = os.path.abspath(argv[0])
preview = os.path.abspath(argv[argv.index('--preview') + 1]) if '--preview' in argv else None
NOBAKE = '--nobake' in argv
OLD_LENGTH = 1.0     # ice-sled.glb: mesh spans -1..1 at node scale 0.5

reset_scene()

# ---------------------------------------------------------------- colours ---
C_BLUE = (0.030, 0.330, 0.840)    # the shell
C_LIGHT = (0.220, 0.620, 1.000)   # sky-facing shell
C_NAVY = (0.010, 0.055, 0.260)    # pinstripes, number, panel lines
C_WHITE = (0.920, 0.950, 0.985)   # nearly neutral: stays white under any paint
C_SNOW = (0.960, 0.975, 0.990)


def objvec(t):
    return nd(t, 'ShaderNodeTexCoord').outputs['Object']


def true_normal(t):
    g = nd(t, 'ShaderNodeNewGeometry')
    sep = nd(t, 'ShaderNodeSeparateXYZ')
    t.links.new(g.outputs['True Normal'], sep.inputs[0])
    return sep.outputs[0], sep.outputs[1], sep.outputs[2]


def noise(t, scale, detail=3.0, rough=0.55):
    n = nd(t, 'ShaderNodeTexNoise')
    t.links.new(objvec(t), n.inputs['Vector'])
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    return n.outputs['Fac']


def mul(t, *vals):
    out = vals[0]
    for v in vals[1:]:
        out = mth(t, 'MULTIPLY', out, v)
    return out


def vmax(t, *vals):
    out = vals[0]
    for v in vals[1:]:
        out = mth(t, 'MAXIMUM', out, v)
    return out


def snow_dust(t, c, amount=1.0, lo=0.50, hi=0.62, scale=16.0):
    """snow lying on whatever faces the sky: soft drifts plus fine speckle"""
    nx, ny, nz = true_normal(t)
    up = smooth(t, nz, 0.35, 0.90)
    drift = smooth(t, noise(t, scale, 4.0), lo, hi)
    k = mth(t, 'MULTIPLY', mul(t, up, drift), amount, clamp=True)
    return mixc(t, k, c, C_SNOW)


def frost_rim(t, c, k=0.55, radius=0.012):
    """frost caught on edges"""
    bev = nd(t, 'ShaderNodeBevel', samples=8)
    bev.inputs['Radius'].default_value = radius
    g = nd(t, 'ShaderNodeNewGeometry')
    dot = nd(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
    t.links.new(bev.outputs[0], dot.inputs[0]); t.links.new(g.outputs['Normal'], dot.inputs[1])
    e = smooth(t, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', 1.0, dot.outputs['Value']), 6.0, clamp=True), 0.25, 1.0)
    return mixc(t, mth(t, 'MULTIPLY', e, k), c, C_WHITE)


BELLY = 0.142        # the white belly's edge at x = 0 (it climbs toward the tail)
NUM_X, NUM_Z, NUM_R = -0.005, 0.203, 0.040


def shell_pattern(t, c):
    x, y, z = objcoord(t)
    ay = mth(t, 'ABSOLUTE', y)
    nx, ny, nz = true_normal(t)
    top = smooth(t, nz, 0.50, 0.70)
    side = smooth(t, mth(t, 'ABSOLUTE', ny), 0.35, 0.60)
    # blue, lighter where it faces the sky and toward the nose
    v = mth(t, 'ADD', mth(t, 'MULTIPLY', smooth(t, nz, -0.2, 1.0), 0.62), mth(t, 'MULTIPLY', smooth(t, z, 0.10, 0.30), 0.30))
    v = mth(t, 'ADD', v, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', noise(t, 5.0, 2.0), 0.5), 0.10))
    c = mixc(t, smooth(t, v, 0.50, 1.30), C_BLUE, C_LIGHT)
    # navy anti-glare panel on the cowl ahead of the screen
    ag = mul(t, top, band(t, x, 0.128, 0.300, soft=0.0012), mth(t, 'SUBTRACT', 1.0, smooth(t, mth(t, 'ADD', ay, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', x, 0.128), 0.42)), 0.128, 0.130)))
    c = mixc(t, ag, c, C_NAVY)
    # two slanted gloss bars on the flanks, the same both sides
    q = mth(t, 'ADD', z, mth(t, 'MULTIPLY', x, 0.55))
    fr = mth(t, 'FRACT', mth(t, 'MULTIPLY', q, 3.1))
    bar = mth(t, 'MAXIMUM', band(t, fr, 0.10, 0.20, soft=0.012), band(t, fr, 0.25, 0.28, soft=0.008))
    c = mixc(t, mul(t, bar, side, 0.16), c, C_LIGHT)
    # white belly under a navy pinstripe; the line climbs toward the tail
    zl = mth(t, 'ADD', z, mth(t, 'MULTIPLY', x, 0.050))
    c = mixc(t, mth(t, 'SUBTRACT', 1.0, smooth(t, zl, BELLY + 0.0165, BELLY + 0.0185)), c, C_NAVY)
    c = mixc(t, mth(t, 'SUBTRACT', 1.0, smooth(t, zl, BELLY + 0.0085, BELLY + 0.0105)), c, C_WHITE)
    c = mixc(t, mth(t, 'SUBTRACT', 1.0, smooth(t, zl, BELLY - 0.001, BELLY + 0.001)), c, C_NAVY)
    c = mixc(t, mth(t, 'SUBTRACT', 1.0, smooth(t, zl, BELLY - 0.009, BELLY - 0.007)), c, C_WHITE)
    # twin racing stripes over the nose and the tail hump
    stripes = mul(t, band(t, ay, 0.016, 0.046, soft=0.0012), top)
    c = mixc(t, stripes, c, C_WHITE)
    c = mixc(t, mul(t, band(t, ay, 0.046, 0.052, soft=0.0012), top), c, C_NAVY)
    # white nose tip with a navy ring behind it
    c = mixc(t, band(t, x, 0.452, 0.460, soft=0.001), c, C_NAVY)
    c = mixc(t, smooth(t, x, 0.459, 0.461), c, C_WHITE)
    # panel lines
    lines = None
    for gx in (0.330, 0.182, -0.318, -0.405):
        gl = band(t, x, gx - 0.0018, gx + 0.0018, soft=0.0008)
        lines = gl if lines is None else mth(t, 'MAXIMUM', lines, gl)
    c = mixc(t, mth(t, 'MULTIPLY', lines, 0.80), c, C_NAVY)
    # race number on each flank: a navy 1 in a white disc with a navy ring.
    # u runs toward the nose as seen from outside on either side.
    u = mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', x, NUM_X), mth(t, 'SIGN', y))
    w = mth(t, 'SUBTRACT', z, NUM_Z)
    d = mth(t, 'SQRT', mth(t, 'ADD', mth(t, 'MULTIPLY', u, u), mth(t, 'MULTIPLY', w, w)))
    c = mixc(t, mul(t, mth(t, 'SUBTRACT', 1.0, smooth(t, d, NUM_R + 0.0075, NUM_R + 0.0095)), side), c, C_NAVY)
    c = mixc(t, mul(t, mth(t, 'SUBTRACT', 1.0, smooth(t, d, NUM_R - 0.001, NUM_R + 0.001)), side), c, C_WHITE)

    def rect(u0, u1, w0, w1):
        return mth(t, 'MULTIPLY', band(t, u, u0, u1, soft=0.0008), band(t, w, w0, w1, soft=0.0008))
    # from the left side u points to the viewer's left, so the flag is at +u
    one = vmax(t, rect(-0.0075, 0.0075, -0.027, 0.029), rect(-0.019, 0.019, -0.029, -0.020), rect(0.0075, 0.019, 0.013, 0.022))
    c = mixc(t, mul(t, one, side), c, C_NAVY)
    # frost on the edges, snow lying on the nose and the shoulders
    c = frost_rim(t, c, 0.45)
    c = snow_dust(t, c, amount=0.9, lo=0.60, hi=0.635, scale=9.0)
    return c


def fin_pattern(t, c):
    # stabilisers: blue, a white tip cut on the slant, a navy pinstripe under it
    x, y, z = objcoord(t)
    q = mth(t, 'ADD', z, mth(t, 'MULTIPLY', x, 0.30))
    c = mixc(t, smooth(t, z, 0.24, 0.44), C_BLUE, C_LIGHT)
    c = mixc(t, band(t, q, 0.262, 0.270, soft=0.001), c, C_NAVY)
    c = mixc(t, smooth(t, q, 0.2695, 0.2715), c, C_WHITE)
    # snowflake: six arms and a hub (a ring round it read as a ship's wheel)
    u = mth(t, 'SUBTRACT', x, -0.398); w = mth(t, 'SUBTRACT', z, 0.338)
    r = mth(t, 'SQRT', mth(t, 'ADD', mth(t, 'MULTIPLY', u, u), mth(t, 'MULTIPLY', w, w)))
    th = mth(t, 'ARCTAN2', w, u)
    arm = mth(t, 'SUBTRACT', 1.0, smooth(t, mth(t, 'MULTIPLY', mth(t, 'ABSOLUTE', mth(t, 'SINE', mth(t, 'MULTIPLY', th, 3.0))), r), 0.0050, 0.0062))
    flake = mth(t, 'MULTIPLY', arm, mth(t, 'SUBTRACT', 1.0, smooth(t, r, 0.036, 0.038)))
    flake = vmax(t, flake, mth(t, 'SUBTRACT', 1.0, smooth(t, r, 0.0085, 0.0100)))
    c = mixc(t, flake, c, C_WHITE)
    return frost_rim(t, c, 0.6, radius=0.008)


def blue_pattern(t, c):
    nx, ny, nz = true_normal(t)
    c = mixc(t, smooth(t, nz, -0.2, 1.0), C_BLUE, C_LIGHT)
    return snow_dust(t, frost_rim(t, c, 0.5, radius=0.008), amount=0.45, lo=0.58, hi=0.64)


def snowy(base, amount=0.75, rim=0.0):
    def pattern(t, c):
        if rim:
            c = frost_rim(t, c, rim, radius=0.006)
        return snow_dust(t, c, amount=amount)
    return pattern


def quilt_pattern(t, c):
    # padded seat: darker stitch lines across the cushion
    x, y, z = objcoord(t)
    fr = mth(t, 'FRACT', mth(t, 'MULTIPLY', mth(t, 'ADD', x, mth(t, 'MULTIPLY', z, 0.9)), 26.0))
    st = band(t, fr, 0.0, 0.12, soft=0.02)
    return mixc(t, mth(t, 'MULTIPLY', st, 0.55), c, (0.012, 0.013, 0.018))


def runner_pattern(t, c):
    # a white pinstripe along each side of the ski, a little snow on its top
    x, y, z = objcoord(t)
    nx, ny, nz = true_normal(t)
    side = smooth(t, mth(t, 'ABSOLUTE', ny), 0.6, 0.8)
    c = mixc(t, mul(t, band(t, z, 0.030, 0.038, soft=0.0008), side, smooth(t, mth(t, 'ABSOLUTE', x), 0.085, 0.090)), c, C_WHITE)
    return snow_dust(t, c, amount=0.55, lo=0.62, hi=0.66, scale=7.0)


SHELL = mat('shell', C_BLUE, rough=0.16, pattern=shell_pattern, edge=0.55, ao_floor=0.38)
FIN = mat('fin', C_BLUE, rough=0.16, pattern=fin_pattern, edge=0.6, ao_floor=0.45)
BLUE = mat('blue', C_BLUE, rough=0.18, pattern=blue_pattern, edge=0.6, ao_floor=0.40)
WHITE = mat('white', C_WHITE, rough=0.4, edge=0.3, ao_floor=0.5)
LINER = mat('liner', (0.030, 0.034, 0.045), rough=0.6, edge=0.3)
DARK = mat('dark', (0.024, 0.027, 0.036), rough=0.5)
SLOT = mat('slot', (0.008, 0.012, 0.022), rough=0.4, edge=0.15)
SEAT = mat('seat', (0.060, 0.064, 0.080), rough=0.75, edge=0.45, pattern=quilt_pattern, ao_floor=0.45)
PAD = mat('pad', (0.050, 0.054, 0.066), rough=0.7, edge=0.6, ao_floor=0.45)
RUNNER = mat('runner', (0.115, 0.125, 0.150), rough=0.4, metal=0.4, edge=0.7, pattern=runner_pattern, ao_floor=0.5)
ENGINE = mat('engine', (0.13, 0.14, 0.16), rough=0.42, metal=0.5, edge=0.6)
STEEL = mat('steel', (0.42, 0.44, 0.48), rough=0.3, metal=0.65)
CHROME = mat('chrome', (0.70, 0.73, 0.78), rough=0.14, metal=0.9, edge=0.8, ao_floor=0.5)
GLASS = mat('glass', (0.030, 0.050, 0.075), rough=0.08, edge=0.7)
LAMP_F = mat('lamp_front', (0.8, 1.0, 1.0), rough=0.2, emit=(0.25, 0.90, 1.0), emit_strength=1.0)
LAMP_R = mat('lamp_rear', (1.0, 0.1, 0.12), rough=0.2, emit=(1.0, 0.05, 0.08), emit_strength=1.0)
JET = mat('jet_glow', (0.6, 0.95, 1.0), rough=0.2, emit=(0.30, 0.85, 1.0), emit_strength=1.0)

P = []


def add(o):
    P.append(o); return o


def prism(name, material, outline, y0, y1, bevel=0.004, pinch=1.0, M4=None, segs=1, sharp=30):
    """an (x, z) outline pulled across y; `pinch` thins the upper half"""
    n = len(outline)
    zs = [p[1] for p in outline]
    zm = (min(zs) + max(zs)) / 2
    yc = (y0 + y1) / 2
    verts = []
    for yy in (y0, y1):
        for (x, z) in outline:
            k = pinch if z > zm else 1.0
            verts.append(V((x, yc + (yy - yc) * k, z)))
    if M4 is not None:
        verts = [M4 @ v for v in verts]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return add(make_obj(name, verts, faces, material, sharp=sharp, bevel=bevel, bevel_segs=segs))


# ------------------------------------------------------------------- shell ---
HULL = [  # x, half width, top (centre line), bottom, exponent
    (0.500, 0.008, 0.118, 0.104, 2.0),
    (0.492, 0.030, 0.136, 0.092, 2.1),
    (0.468, 0.064, 0.158, 0.078, 2.3),
    (0.420, 0.106, 0.188, 0.067, 2.5),
    (0.340, 0.156, 0.226, 0.061, 2.7),
    (0.240, 0.202, 0.264, 0.060, 2.9),
    (0.160, 0.226, 0.290, 0.060, 3.0),
    (0.080, 0.236, 0.296, 0.060, 3.0),
    (-0.040, 0.238, 0.276, 0.060, 3.0),
    (-0.160, 0.238, 0.284, 0.060, 3.0),
    (-0.260, 0.232, 0.312, 0.062, 3.0),
    (-0.330, 0.214, 0.316, 0.066, 2.9),
    (-0.395, 0.186, 0.290, 0.074, 2.8),
    (-0.440, 0.160, 0.262, 0.084, 2.7),
]
XC0, XC1 = 0.105, -0.262      # the cockpit opening, front and back
WIN, RIMW = 0.176, 0.027      # its inner half width; the rim's width
FLOOR = 0.158
NO = 24                       # ring points round the outside


def hull_at(x):
    """(half width, top, bottom, exponent, slope of the top): a smooth curve through HULL"""
    K = HULL
    x = max(min(x, K[0][0]), K[-1][0])
    for i in range(len(K) - 1):
        if K[i + 1][0] <= x <= K[i][0]:
            break
    h = K[i + 1][0] - K[i][0]
    s = (x - K[i][0]) / h

    def tan(j, c):
        a = K[max(j - 1, 0)]; b = K[min(j + 1, len(K) - 1)]
        return (b[c] - a[c]) / (b[0] - a[0])
    out = []
    for c in (1, 2, 3, 4):
        p0, p1 = K[i][c], K[i + 1][c]
        m0, m1 = tan(i, c) * h, tan(i + 1, c) * h
        out.append((2 * s ** 3 - 3 * s ** 2 + 1) * p0 + (s ** 3 - 2 * s ** 2 + s) * m0 + (-2 * s ** 3 + 3 * s ** 2) * p1 + (s ** 3 - s ** 2) * m1)
    return out


def cockpit(x):
    """(inner half width, open?) at x: a rounded-corner slot in plan"""
    xm, half = (XC0 + XC1) / 2, (XC0 - XC1) / 2
    u = abs(x - xm) / half
    if u > 1.0:
        return WIN * 0.62, 0.0
    return max(WIN * (1 - u ** 7) ** (1 / 7), WIN * 0.62), 1.0


def top_z(x, y):
    hw, top, bot, e = hull_at(x)
    zc = bot + 0.45 * (top - bot)
    return zc + (top - zc) * max(0.0, 1 - (min(abs(y), hw) / hw) ** e) ** (1 / e)


def hull_ring(x):
    hw, top, bot, e = hull_at(x)
    zc = bot + 0.45 * (top - bot)
    win, depth = cockpit(x)
    yr = min(win + RIMW, hw * 0.84)
    wi = yr * win / (win + RIMW)
    th0 = math.acos((yr / hw) ** (e / 2))
    pts = []
    for k in range(NO):
        th = th0 - (pi + 2 * th0) * k / (NO - 1)
        sy = sgnpow(math.sin(th), 2.0 / e)
        pts.append(V((x, hw * sgnpow(math.cos(th), 2.0 / e), zc + ((top - zc) if sy >= 0 else (zc - bot)) * sy)))
    for f, d in ((-1, 0), (-1, 1), (-0.5, 1), (0, 1), (0.5, 1), (1, 1), (1, 0)):
        zt = top_z(x, f * wi)
        pts.append(V((x, f * wi, zt + d * depth * (FLOOR - zt))))
    return pts, depth, yr, wi


xs = sorted(set([round(0.5 - 0.0195 * i, 4) for i in range(1, 49)] + [0.4995, 0.496, 0.489, XC0 + 0.004, XC0, XC1, XC1 - 0.004]), reverse=True)
xs = [x for x in xs if x >= HULL[-1][0]] + [HULL[-1][0]]
xs = sorted(set(xs), reverse=True)
rings = []; depths = []; rims = []
for x in xs:
    r, d, yr, wi = hull_ring(x)
    rings.append(r); depths.append(d); rims.append((x, (yr + wi) / 2))
hv, hf = loft(rings)
shell = make_obj('shell', hv, hf, SHELL, sharp=38)
shell.data.materials.append(LINER)
n_ring = NO + 7
for i in range(len(rings) - 1):
    if depths[i] > 0 or depths[i + 1] > 0:
        for j in range(NO, NO + 6):
            shell.data.polygons[i * n_ring + j].material_index = 1
bm = bmesh.new(); bm.from_mesh(shell.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(shell.data); bm.free()
add(shell)

# padded coaming round the cockpit rim
rim_pts = [(x, y, top_z(x, y) + 0.006) for x, y in rims if XC1 <= x <= XC0]
coam = [(x, y, z) for x, y, z in rim_pts] + [(x, -y, z) for x, y, z in reversed(rim_pts)]
add(tube('coaming', PAD, coam, 0.0155, N=8, closed=True, up=(0, 0, 1), sharp=50))

# ------------------------------------------------------------------- nose ---
# headlamp: one wide cyan lens in a dark housing on the nose, snowmobile style
# (two lamps on a round nose read as eyes; so did a thin light bar)
LX = 0.352
slope = (top_z(LX + 0.02, 0) - top_z(LX - 0.02, 0)) / 0.04
lm = T(LX, 0, top_z(LX, 0) + 0.006) @ R(math.atan(-slope), 'Y')
add(rbox('lamp_house', (0.120, 0.150, 0.046), DARK, lm, bevel=0.010, segs=2, sharp=45,
         taper=lambda v: V((v.x, v.y * (0.80 if v.x < 0 else 1.0), v.z * (0.25 if v.x < 0 else 1.0) - (0.010 if v.x < 0 else 0.0)))))
add(rbox('lamp_f', (0.010, 0.116, 0.024), LAMP_F, lm @ T(0.058, 0, 0.002), bevel=0.004, segs=1, sharp=50))
add(rbox('lamp_brow', (0.022, 0.136, 0.006), CHROME, lm @ T(0.054, 0, 0.0205), bevel=0.002, segs=1, sharp=50))
for s in (-1, 1):
    add(rbox('lamp_bar', (0.012, 0.004, 0.024), DARK, lm @ T(0.060, s * 0.020, 0.002), bevel=0.0, sharp=50))

# --------------------------------------------------------------- the cockpit ---
SEAT_X0 = -0.115
add(rbox('seat_base', (0.200, 0.296, 0.040), SEAT, T(-0.110, 0, FLOOR + 0.020), bevel=0.014, sharp=50))
seat_m = T(-0.236, 0, 0.270) @ R(-0.20, 'Y')
add(rbox('seat_back', (0.044, 0.300, 0.190), SEAT, seat_m, bevel=0.016, sharp=50,
         taper=lambda v: V((v.x, v.y * (1.0 if v.z < 0 else 0.78), v.z))))
add(rbox('seat_piping', (0.046, 0.170, 0.012), WHITE, seat_m @ T(0, 0, 0.094), bevel=0.005, segs=1, sharp=50))
for s in (-1, 1):
    add(rbox('seat_bolster', (0.150, 0.030, 0.050), PAD, T(-0.120, s * 0.146, FLOOR + 0.045), bevel=0.012, sharp=50))
# smoked screen on the cowl lip, chrome top edge
arc = []
for a in range(-80, 81, 16):
    ar = math.radians(a)
    sx = XC0 - 0.012 + 0.060 * math.cos(ar)
    sy = 0.198 * math.sin(ar)
    arc.append((sx, sy, top_z(sx, sy) + 0.022 - 0.004 * abs(a) / 80))
rad = [0.016, 0.022, 0.026, 0.028, 0.029, 0.030, 0.029, 0.028, 0.026, 0.022, 0.016]
add(tube('screen', GLASS, arc, rad, N=6, ell=0.14, up=(-0.34, 0, 1), sharp=40))
trim = []
for (sx, sy, sz), r in zip(arc, rad):
    trim.append((sx - 0.32 * r * 0.98, sy, sz + 0.947 * r * 0.98))
add(tube('screen_trim', CHROME, trim, 0.0046, N=5, round_ends=True, up=(0, 0, 1), sharp=60))
# handlebar on a column from the front wall
add(tube('bar_column', DARK, [(0.108, 0, 0.222), (0.078, 0, 0.296)], 0.011, N=8, sharp=60))
add(tube('handlebar', CHROME, [(0.064, -0.098, 0.296), (0.076, -0.050, 0.300), (0.078, 0, 0.301), (0.076, 0.050, 0.300), (0.064, 0.098, 0.296)], 0.0075, N=6, sharp=70))
for s in (-1, 1):
    add(tube('grip', DARK, [(0.067, s * 0.074, 0.2975), (0.060, s * 0.112, 0.294)], 0.0125, N=8, round_ends=True, sharp=50))
add(rbox('bar_clamp', (0.030, 0.040, 0.022), DARK, T(0.077, 0, 0.300) @ R(-0.6, 'Y'), bevel=0.005, segs=1, sharp=50))

# push bars: a steel rail along each rear shoulder
for s in (-1, 1):
    pts = []
    for x_, dz, dy in ((-0.075, -0.040, -0.006), (-0.095, 0.022, 0.016), (-0.170, 0.030, 0.018), (-0.250, 0.030, 0.018), (-0.318, 0.024, 0.016), (-0.345, -0.040, -0.006)):
        hw_, top_, bot_, e_ = hull_at(x_)
        yy = hw_ * 0.93
        pts.append((x_, s * (yy + dy), top_z(x_, yy) + dz + 0.012))
    add(tube('push_bar', CHROME, pts, 0.0085, N=6, sharp=70))
    for i in (0, -1):
        x_, y_, z_ = pts[i]
        add(lathe('bar_foot', DARK, [(0.017, -0.004), (0.017, 0.008), (0.011, 0.014)], segs=8, M4=frame((x_, y_, z_ + 0.012), (0, s * 0.5, 1)), sharp=40))

# ------------------------------------------------------------------ runners ---
RY = 0.352          # runner centre line
RW_ = 0.060         # runner width


def runner(tag, xa, xb, s):
    """a ski with an upturned tip, standing on a steel skate blade"""
    body = [(xa + 0.016, 0.014), (xb - 0.085, 0.014), (xb - 0.046, 0.022), (xb - 0.018, 0.044), (xb - 0.002, 0.078),
            (xb - 0.010, 0.094), (xb - 0.030, 0.072), (xb - 0.058, 0.055), (xb - 0.090, 0.050), (xa + 0.020, 0.050), (xa, 0.040), (xa, 0.024)]
    prism('runner_' + tag, RUNNER, body, s * (RY - RW_ / 2), s * (RY + RW_ / 2), bevel=0.006, segs=2, sharp=40)
    blade = [(xa + 0.030, 0.0), (xb - 0.090, 0.0), (xb - 0.052, 0.010), (xb - 0.030, 0.026), (xb - 0.040, 0.030), (xb - 0.090, 0.018), (xa + 0.012, 0.018), (xa + 0.012, 0.008)]
    prism('blade_' + tag, CHROME, blade, s * (RY - 0.010), s * (RY + 0.010), bevel=0.002, sharp=50)
    # blue tip cap and a top rail
    tip = [(xb - 0.034, 0.0725), (xb - 0.0115, 0.097), (xb + 0.0015, 0.079), (xb - 0.014, 0.047), (xb - 0.022, 0.050)]
    prism('runner_tip_' + tag, BLUE, tip, s * (RY - RW_ / 2 - 0.003), s * (RY + RW_ / 2 + 0.003), bevel=0.004, sharp=40)
    add(rbox('runner_rail_' + tag, (xb - xa - 0.150, 0.018, 0.008), STEEL, T((xa + xb) / 2 - 0.035, s * RY, 0.0525), bevel=0.003, segs=1, sharp=50))


FR = (0.150, 0.505)     # front runners
RR = (-0.500, -0.050)   # rear runners
for s in (-1, 1):
    runner('front', FR[0], FR[1], s)
    runner('rear', RR[0], RR[1], s)

    # front: a pivot block on the ski, two wishbone arms and a sprung damper
    px = 0.318
    add(rbox('pivot', (0.070, 0.040, 0.040), DARK, T(px, s * RY, 0.071), bevel=0.008, segs=1, sharp=50,
             taper=lambda v: V((v.x * (1.0 if v.z < 0 else 0.6), v.y, v.z))))
    add(bolt('pivot_bolt', CHROME, (px, s * (RY + 0.021), 0.073), (0, s, 0), 0.009))
    for xh in (0.375, 0.262):
        hw_, top_, bot_, e_ = hull_at(xh)
        add(tube('arm_f', STEEL, [(xh, s * (hw_ * 0.80), bot_ + 0.030), (px, s * (RY - 0.016), 0.077)], 0.0105, N=6, ell=0.55, up=(0, 0, 1)))
    hw_, top_, bot_, e_ = hull_at(px)
    d0 = V((px - 0.004, s * hw_ * 0.86, top_z(px, hw_ * 0.86) - 0.012)); d1 = V((px, s * (RY - 0.004), 0.089))
    add(tube('damper', CHROME, [d0, d1], 0.0065, N=6))
    dv = d1 - d0
    add(tube('damper_body', DARK, [d0 + dv * 0.04, d0 + dv * 0.46], 0.0135, N=8, sharp=60))
    for k in range(5):
        c = d0 + dv * (0.52 + 0.085 * k)
        add(torus('spring', STEEL, 0.0135, 0.0042, M4=frame(c, dv), segs=10, rsegs=5))
    add(lathe('damper_top', DARK, [(0, 0.012), (0.014, 0.010), (0.019, 0.002), (0.019, -0.008)], segs=8, M4=frame(d0, V((0, s * 0.6, 0.8))), sharp=40))

    # rear: two faired struts from the flank down to the runner
    for xh in (-0.150, -0.400):
        hw_, top_, bot_, e_ = hull_at(xh)
        a = V((xh, s * hw_ * 0.90, bot_ + 0.040)); b = V((xh - 0.012, s * (RY - 0.004), 0.053))
        add(tube('strut_r', BLUE, [a, (a + b) / 2 + V((0, 0, 0.006)), b], [0.034, 0.030, 0.026], N=8, ell=0.30, up=(1, 0, 0), sharp=40))
        add(rbox('strut_foot', (0.064, 0.044, 0.014), DARK, T(xh - 0.012, s * RY, 0.057), bevel=0.004, segs=1, sharp=50))
        add(bolt('strut_bolt', CHROME, (xh - 0.012, s * (RY + 0.010), 0.065), (0, 0, 1), 0.007))

# belly skid: a dark keel plate under the shell
add(rbox('keel', (0.700, 0.230, 0.014), DARK, T(-0.020, 0, 0.060), bevel=0.006, segs=1, sharp=50))

# ------------------------------------------------------------------ the tail ---
XT = HULL[-1][0]
JY, JZ = 0.104, 0.178
for s in (-1, 1):
    m4 = frame((XT + 0.004, s * JY, JZ), (-1, 0, 0), xhint=(0, 0, 1))
    add(lathe('jet', ENGINE, [(0.058, -0.010), (0.058, 0.012), (0.051, 0.030), (0.047, 0.058)], segs=18, M4=m4, sharp=40))
    add(lathe('jet_lip', STEEL, [(0.047, 0.058), (0.0495, 0.0625), (0.0465, 0.066), (0.0425, 0.064), (0.040, 0.050)], segs=18, M4=m4, sharp=40))
    add(lathe('jet_collar', DARK, [(0.062, -0.010), (0.062, 0.010), (0.058, 0.014)], segs=18, M4=m4, sharp=40))
    # dark bore with a turbine cone and one thin glow ring deep inside: a
    # bright disc in a chrome ring read as an eyeball from the chase camera
    add(lathe('jet_bore', SLOT, [(0.041, 0.050), (0.034, 0.020), (0.0, 0.020)], segs=18, M4=m4, sharp=60))
    add(lathe('jet_glow', JET, [(0.0335, 0.0215), (0.0300, 0.0245), (0.0265, 0.0215)], segs=18, M4=m4, sharp=60))
    add(lathe('jet_cone', ENGINE, [(0.020, 0.021), (0.017, 0.034), (0.008, 0.050), (0.0, 0.054)], segs=10, M4=m4, sharp=40))
    for k in range(8):
        add(rbox('jet_blade', (0.016, 0.003, 0.004), ENGINE, m4 @ R(2 * pi * k / 8, 'Z') @ T(0.0265, 0, 0.023) @ R(0.5, 'X'), bevel=0.0, sharp=50))
    for k in range(6):
        ang = 2 * pi * k / 6
        add(rbox('jet_vane', (0.006, 0.006, 0.036), DARK, m4 @ R(ang, 'Z') @ T(0.0535, 0, 0.036), bevel=0.0, sharp=50))

    # stabilisers: twin fins canted outward on the tail shoulders
    fy = 0.156
    cant = T(0, s * fy, 0.268) @ R(s * -0.16, 'X') @ T(0, -s * fy, -0.268)
    fin = [(-0.235, 0.262), (-0.330, 0.372), (-0.420, 0.452), (-0.492, 0.462), (-0.478, 0.380), (-0.452, 0.250)]
    prism('fin', FIN, fin, s * (fy - 0.011), s * (fy + 0.011), bevel=0.005, pinch=0.45, M4=cant, sharp=30)
    add(rbox('fin_root', (0.215, 0.036, 0.022), DARK, T(-0.348, s * (fy + 0.002), 0.262) @ R(0.06, 'Y'), bevel=0.008, segs=1, sharp=50))

    # intake scoop on each rear flank feeding the jet
    sc = [(-0.205, 0.030, 0.212, 0.168, 2.4, s * 0.218), (-0.215, 0.040, 0.226, 0.150, 2.6, s * 0.222),
          (-0.290, 0.036, 0.222, 0.146, 2.6, s * 0.212), (-0.372, 0.016, 0.200, 0.160, 2.4, s * 0.184)]
    add(xloft('scoop', BLUE, sc, N=12, sub=0, sharp=40))
    ring = sup_ring((-0.2035, s * 0.219, 0.190), (0, 1, 0), (0, 0, 1), 0.023, 0.016, e=2.4, N=12)
    add(make_obj('scoop_mouth', ring, [tuple(range(12))], SLOT, sharp=60, recalc=False))

# tail lamp bar between the stabilisers, over the nozzles
add(rbox('lamp_bezel_r', (0.016, 0.150, 0.030), DARK, T(XT - 0.002, 0, 0.250), bevel=0.006, segs=1, sharp=50))
add(rbox('lamp_r', (0.010, 0.128, 0.016), LAMP_R, T(XT - 0.009, 0, 0.250), bevel=0.004, segs=1, sharp=50))
# transom plate behind the nozzles
add(rbox('transom', (0.012, 0.290, 0.120), DARK, T(XT + 0.002, 0, 0.170), bevel=0.006, segs=1, sharp=50))

body = join(P, 'icesled_body')
print('TRIS body', tri_count([body]))
mn, mx = bounds([body]); print('BOUNDS', [round(v, 3) for v in mn], [round(v, 3) for v in mx])

# ------------------------------------------------------------- bake + export ---
if not NOBAKE:
    unwrap([body])
    images = bake_atlas([[body]], dict(color=1024, orm=256, emit=256), samples=int(os.environ.get('ICESLED_SAMPLES', '64')))
    final = final_material('icesled_atlas', images, os.path.join(os.path.dirname(out_glb), '_bake'))
    assign_single(body, final)

root = empty('ice_sled_v2')
body.parent = root
objs = [root, body]
meshes = [body]

# the old file's length; origin at the centre of the footprint, on the ground.
# The nose stays on +X: that is the old file's facing.
S = OLD_LENGTH / (mx.x - mn.x)
shift = V((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)) * S
body.data.transform(Matrix.Translation(shift) @ Matrix.Scale(S, 4)); body.data.update()
bpy.context.view_layer.update()
mn, mx = bounds(meshes)
print('FINAL TRIS', tri_count(meshes), 'VERTS', sum(len(o.data.vertices) for o in meshes),
      'SIZE', [round(v, 3) for v in (mx - mn)], 'MIN', [round(v, 3) for v in mn])
print('SEAT_X %.3f' % (SEAT_X0 * S + shift.x))
os.makedirs(os.path.dirname(out_glb), exist_ok=True)
if not NOBAKE:
    raw = os.path.join(os.path.dirname(out_glb), '_bake', os.path.basename(out_glb).replace('.glb', '.raw.glb'))
    export_glb(raw, objs, jpeg_quality=int(os.environ.get('ICESLED_JPEG', '84')))
    print('RAW GLB', raw, os.path.getsize(raw), 'bytes (pack it with pack-glb.mjs)')

if preview:
    studio.setup()
    cam, lights = studio.add_rig()
    root.scale = (1 / S,) * 3
    for view in studio.VIEWS:
        studio.aim(cam, lights, view)
        studio.render(f'{preview}-{view[0]}.png')
