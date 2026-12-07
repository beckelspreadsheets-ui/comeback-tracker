# Ice Racer v2 ("Frozen top end"): an open-wheel formula racer cut from glacier
# ice. Long low faceted nose, wide front wing with shard endplates, side pods,
# a hexagonal air intake behind the seat, a two-element rear wing, dark slick
# tyres on ice-blue wheels, steel wishbones and chrome exhausts.
# Built from nothing by script (no imported meshes, no external images).
#
#   blender -b -P build_iceracer.py -- out/ice-racer-v2.glb [--preview renders/wip] [--nobake]
#
# Kart frame while building: +X nose, +Y left, +Z up, length about 1.0, ground z=0.
# At the end the file is turned nose to -X (the old ice-racer.glb's facing, so
# KART_NOSE_YAW.iceracer is unchanged), scaled to the old file's length (1.899)
# and put on the drop-in contract's origin: centre of the footprint, tyres on y = 0.
# The script prints SEAT_X, the value for `pack-glb.mjs --seat=`.
#
# Paint: every ice material is saturated blue and takes the racer's tint and
# bought paints (body, wings, pods, intake, wheel centres and tyre stripe).
# Frost white, tyres, steel, chrome, seat and trim are neutral and stay put.
# The lamps are protected (emissive).
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kart_lib import *
import kart_lib as L
import studio

argv = sys.argv[sys.argv.index('--') + 1:]
out_glb = os.path.abspath(argv[0])
preview = os.path.abspath(argv[argv.index('--preview') + 1]) if '--preview' in argv else None
NOBAKE = '--nobake' in argv
OLD_LENGTH = 1.899   # ice-racer.glb: mesh spans -1..1 at node scale 0.94936

reset_scene()

# ---------------------------------------------------------------- colours ---
C_DEEP = (0.020, 0.150, 0.560)    # thick ice: creases, undersides, the low flanks
C_MID = (0.110, 0.430, 0.900)
C_PALE = (0.380, 0.740, 1.000)    # thin ice: the facets that face the sky
C_GLOW = (0.560, 0.880, 1.000)
C_SHEEN = (0.700, 0.920, 1.000)   # the brightest clear ice: sky-facing facets, reflections
C_FROST = (0.900, 0.950, 1.000)   # nearly neutral: stays white under any paint
C_INK = (0.010, 0.050, 0.200)


def objvec(t):
    tc = nd(t, 'ShaderNodeTexCoord')
    return tc.outputs['Object']


def true_normal(t):
    """the flat face normal, so every facet gets one shade"""
    g = nd(t, 'ShaderNodeNewGeometry')
    sep = nd(t, 'ShaderNodeSeparateXYZ')
    t.links.new(g.outputs['True Normal'], sep.inputs[0])
    return sep.outputs[0], sep.outputs[1], sep.outputs[2]


def wide_edge(t, radius=0.018, gain=5.0):
    """0..1, high near any edge: where a widely rounded normal leaves the true one"""
    bev = nd(t, 'ShaderNodeBevel', samples=12)
    bev.inputs['Radius'].default_value = radius
    g = nd(t, 'ShaderNodeNewGeometry')
    dot = nd(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
    t.links.new(bev.outputs[0], dot.inputs[0]); t.links.new(g.outputs['Normal'], dot.inputs[1])
    # the low end is cut off: a shallow fold between two facets is not an edge
    # (and the bevel node's noise would speckle the whole facet)
    return smooth(t, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', 1.0, dot.outputs['Value']), gain, clamp=True), 0.30, 1.0)


def cells(t, scale):
    """one random value per crystal cell, and the distance to the cell wall"""
    v = nd(t, 'ShaderNodeTexVoronoi', feature='F1')
    t.links.new(objvec(t), v.inputs['Vector'])
    v.inputs['Scale'].default_value = scale
    sep = nd(t, 'ShaderNodeSeparateColor'); t.links.new(v.outputs['Color'], sep.inputs[0])
    w = nd(t, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    t.links.new(objvec(t), w.inputs['Vector'])
    w.inputs['Scale'].default_value = scale
    return sep.outputs[0], w.outputs['Distance']


def ice_base(t, lo, hi, lift=0.0):
    """cut ice: each facet one shade from how it faces the sky and the nose,
    deeper low on the car, broken into crystal cells with pale seams"""
    x, y, z = objcoord(t)
    nx, ny, nz = true_normal(t)
    g = smooth(t, z, lo, hi)
    f = smooth(t, mth(t, 'ADD', mth(t, 'MULTIPLY', nz, 0.85), mth(t, 'MULTIPLY', nx, 0.20)), -0.35, 0.92)
    cell, wall = cells(t, 8.0)
    v = mth(t, 'ADD', mth(t, 'MULTIPLY', g, 0.30), mth(t, 'MULTIPLY', f, 0.72))
    v = mth(t, 'ADD', v, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', cell, 0.5), 0.26))
    v = mth(t, 'ADD', v, lift)
    c = mixc(t, smooth(t, v, 0.05, 0.42), C_DEEP, C_MID)
    c = mixc(t, smooth(t, v, 0.42, 0.72), c, C_PALE)
    c = mixc(t, smooth(t, v, 0.80, 1.15), c, C_SHEEN)
    # light caught in the seams between crystals
    seam = mth(t, 'SUBTRACT', 1.0, smooth(t, wall, 0.0, 0.009))
    c = mixc(t, mth(t, 'MULTIPLY', seam, 0.38), c, C_GLOW)
    # polished ice: two slanted reflection bars, the same on both sides
    q = mth(t, 'ADD', mth(t, 'ADD', z, mth(t, 'MULTIPLY', mth(t, 'ABSOLUTE', y), 0.16)), mth(t, 'MULTIPLY', x, 0.62))
    fr = mth(t, 'FRACT', mth(t, 'MULTIPLY', q, 4.6))
    bar = mth(t, 'MAXIMUM', band(t, fr, 0.10, 0.22, soft=0.010), band(t, fr, 0.27, 0.305, soft=0.010))
    c = mixc(t, mth(t, 'MULTIPLY', bar, 0.20), c, C_SHEEN)
    return c


def frost_edges(t, c, k=0.8):
    return mixc(t, mth(t, 'MULTIPLY', wide_edge(t), k), c, C_FROST)


def ice_pattern(lo=0.04, hi=0.34, lift=0.0):
    def pattern(t, c):
        return frost_edges(t, ice_base(t, lo, hi, lift))
    return pattern


def hull_pattern(t, c):
    # frost stripe down the spine between two deep-blue pinstripes, panel lines
    x, y, z = objcoord(t)
    ay = mth(t, 'ABSOLUTE', y)
    nx, ny, nz = true_normal(t)
    top = smooth(t, nz, 0.45, 0.62)
    c = ice_base(t, 0.04, 0.30)
    # the flanks go deep toward the floor
    c = mixc(t, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', 1.0, smooth(t, z, 0.055, 0.115)), 0.75), c, C_DEEP)
    ahead = smooth(t, x, 0.045, 0.050)      # the stripe stops at the cowl
    c = mixc(t, mth(t, 'MULTIPLY', mth(t, 'MULTIPLY', band(t, ay, 0.024, 0.034), top), ahead), c, C_INK)
    c = mixc(t, mth(t, 'MULTIPLY', mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', 1.0, smooth(t, ay, 0.0225, 0.0245)), top), ahead), c, C_FROST)
    lines = None
    for gx in (0.205, 0.405, -0.335):
        gl = band(t, x, gx - 0.0022, gx + 0.0022, soft=0.001)
        lines = gl if lines is None else mth(t, 'MAXIMUM', lines, gl)
    c = mixc(t, mth(t, 'MULTIPLY', lines, 0.85), c, C_INK)
    # frost nose tip
    c = mixc(t, smooth(t, x, 0.470, 0.476), c, C_FROST)
    return frost_edges(t, c)


def spine_pattern(t, c):
    # the intake and its spine: the nose stripe carried on to the tail
    x, y, z = objcoord(t)
    ay = mth(t, 'ABSOLUTE', y)
    nx, ny, nz = true_normal(t)
    top = smooth(t, nz, 0.45, 0.62)
    c = ice_base(t, 0.20, 0.62)
    c = mixc(t, mth(t, 'MULTIPLY', band(t, ay, 0.0135, 0.0200), top), c, C_INK)
    c = mixc(t, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', 1.0, smooth(t, ay, 0.0120, 0.0135)), top), c, C_FROST)
    return frost_edges(t, c)


def pod_pattern(t, c):
    # deep lower half, pale top, split by a frost slash that climbs to the tail
    x, y, z = objcoord(t)
    zl = mth(t, 'ADD', z, mth(t, 'MULTIPLY', x, 0.22))
    hi_ = ice_base(t, 0.06, 0.24, lift=0.12)
    c = mixc(t, smooth(t, zl, 0.128, 0.131), C_DEEP, hi_)
    c = mixc(t, band(t, zl, 0.131, 0.142, soft=0.001), c, C_FROST)
    c = mixc(t, band(t, zl, 0.112, 0.118, soft=0.001), c, C_PALE)
    return frost_edges(t, c)


def wing_pattern(t, c):
    # pale plank, frost tips outboard, deep stripe across the middle
    x, y, z = objcoord(t)
    ay = mth(t, 'ABSOLUTE', y)
    c = ice_base(t, -1.0, 3.0, lift=0.0)
    c = mixc(t, band(t, ay, 0.318, 0.332, soft=0.001), c, C_FROST)
    c = mixc(t, band(t, ay, 0.296, 0.318, soft=0.001), c, C_DEEP)
    return frost_edges(t, c, 0.7)


def plate_pattern(t, c):
    # wing endplates: a shade deeper than the planks, frost on every cut edge
    c = ice_base(t, -1.0, 3.0, lift=-0.10)
    return frost_edges(t, c, 1.0)


ICE_HULL = mat('ice_hull', C_MID, rough=0.14, pattern=hull_pattern, edge=0.6, ao_floor=0.36)
ICE = mat('ice', C_MID, rough=0.14, pattern=ice_pattern(0.04, 0.34), edge=0.6, ao_floor=0.36)
ICE_HIGH = mat('ice_high', C_PALE, rough=0.12, pattern=ice_pattern(0.20, 0.62, lift=0.0), edge=0.6, ao_floor=0.40)
ICE_SPINE = mat('ice_spine', C_PALE, rough=0.12, pattern=spine_pattern, edge=0.6, ao_floor=0.40)
ICE_POD = mat('ice_pod', C_MID, rough=0.14, pattern=pod_pattern, edge=0.6, ao_floor=0.36)
ICE_WING = mat('ice_wing', C_PALE, rough=0.12, pattern=wing_pattern, edge=0.6, ao_floor=0.42)
ICE_PLATE = mat('ice_plate', C_MID, rough=0.12, pattern=plate_pattern, edge=0.6, ao_floor=0.42)
DEEP = mat('deep', C_DEEP, rough=0.2, edge=0.5)
FROST = mat('frost', C_FROST, rough=0.5, edge=0.3, ao_floor=0.5)
DARK = mat('dark', (0.024, 0.027, 0.036), rough=0.5)
SLOT = mat('slot', (0.008, 0.012, 0.022), rough=0.4, edge=0.15)
SEAT = mat('seat', (0.045, 0.048, 0.060), rough=0.75, edge=0.4)
CARBON = mat('carbon', (0.060, 0.064, 0.074), rough=0.45, edge=0.5)
STEEL = mat('steel', (0.42, 0.44, 0.48), rough=0.3, metal=0.65)
ENGINE = mat('engine', (0.13, 0.14, 0.16), rough=0.42, metal=0.5)
CHROME = mat('chrome', (0.66, 0.69, 0.74), rough=0.16, metal=0.85, edge=0.8)
GLASS = mat('glass', (0.035, 0.050, 0.070), rough=0.08, edge=0.6)
LAMP_F = mat('lamp_front', (0.8, 1.0, 1.0), rough=0.2, emit=(0.25, 0.90, 1.0), emit_strength=1.0)
LAMP_R = mat('lamp_rear', (1.0, 0.1, 0.12), rough=0.2, emit=(1.0, 0.05, 0.08), emit_strength=1.0)
# wheel materials: no top light, the wheel turns
RUBBER = mat('rubber', (0.034, 0.035, 0.040), rough=0.9, toplight=False, ao_floor=0.5, edge=0.5)
RUBBER_WORN = mat('rubber_worn', (0.075, 0.077, 0.085), rough=0.9, toplight=False, ao_floor=0.6, edge=0.2)
RIM = mat('rim', (0.60, 0.63, 0.68), rough=0.25, metal=0.7, toplight=False, edge=0.7)
RIM_DARK = mat('rim_dark', (0.022, 0.028, 0.045), rough=0.45, toplight=False)
W_ICE = mat('wheel_ice', C_MID, rough=0.2, toplight=False, edge=0.8, ao_floor=0.45)
W_PALE = mat('wheel_pale', C_PALE, rough=0.2, toplight=False, edge=0.8, ao_floor=0.5)
W_DEEP = mat('wheel_deep', C_DEEP, rough=0.3, toplight=False, edge=0.6)
W_FROST = mat('wheel_frost', C_FROST, rough=0.5, toplight=False, edge=0.2, ao_floor=0.6)

P = []
FACET = 22      # edges sharper than this stay hard: flat cut facets


def add(o):
    P.append(o); return o


def block(name, x0, x1, y0, y1, z0, z1, material=None, bevel=0.012, taper=None, rot=None):
    """a chiselled slab between two corners; flat chamfers, hard facets"""
    m4 = T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    if rot is not None:
        m4 = m4 @ rot
    return add(rbox(name, (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), material or ICE, m4, bevel=bevel, segs=1, taper=taper, sharp=FACET))


def prism(name, material, outline, y0, y1, bevel=0.004, pinch=1.0):
    """a blade: an (x, z) outline pulled across y. `pinch` thins the top edge
    (z above the outline's middle) so the blade reads as a cut shard"""
    n = len(outline)
    zs = [p[1] for p in outline]
    zm = (min(zs) + max(zs)) / 2
    yc = (y0 + y1) / 2
    verts = []
    for yy in (y0, y1):
        for (x, z) in outline:
            k = pinch if z > zm else 1.0
            verts.append(V((x, yc + (yy - yc) * k, z)))
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return add(make_obj(name, verts, faces, material, sharp=FACET, bevel=bevel, bevel_segs=1))


def shard(pos, direction, length, r, material=None, spin=0.0):
    """a crystal spike: five flat sides and a point, growing from pos along direction"""
    m4 = frame(pos, direction) @ R(spin, 'Z')
    return add(lathe('shard', material or ICE_HIGH, [(r * 0.85, -0.012), (r, length * 0.16), (r * 0.70, length * 0.62), (0, length)], segs=5, M4=m4, sharp=18))


def facet_loft(name, material, sections, N=8):
    return add(xloft(name, material, sections, N=N, sub=0, sharp=FACET))


SEAT_X0 = -0.165
FW = dict(R=0.125, W=0.140, x=0.290, y=0.318)
RW = dict(R=0.152, W=0.195, x=-0.300, y=0.322)

# ------------------------------------------------------------------- hull ---
HULL = [  # x, half width, top, bottom, exponent
    (0.505, 0.024, 0.106, 0.080, 2.4),
    (0.476, 0.043, 0.128, 0.066, 2.8),
    (0.405, 0.058, 0.156, 0.058, 3.2),
    (0.300, 0.078, 0.192, 0.054, 3.4),
    (0.205, 0.102, 0.224, 0.052, 3.6),
    (0.125, 0.150, 0.244, 0.050, 4.2),
    (0.050, 0.184, 0.252, 0.050, 5.0),
    (-0.280, 0.186, 0.252, 0.050, 5.0),
    (-0.335, 0.170, 0.262, 0.054, 4.2),
    (-0.420, 0.118, 0.226, 0.064, 3.4),
    (-0.482, 0.074, 0.184, 0.084, 3.0),
]


def hull_at(x):
    """(half width, top, slope of the top) of the hull at x"""
    for a, b in zip(HULL, HULL[1:]):
        if b[0] <= x <= a[0]:
            f = (x - a[0]) / (b[0] - a[0])
            return a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, (b[2] - a[2]) / (b[0] - a[0])
    return 0.15, 0.2, 0.0


facet_loft('hull', ICE_HULL, HULL)
add(rbox('floor', (0.80, 0.33, 0.022), DARK, T(-0.04, 0, 0.046), bevel=0.008, segs=1, sharp=50))
add(rbox('tray', (0.11, 0.20, 0.012), DARK, T(0.375, 0, 0.050), bevel=0.004, segs=1, sharp=50))

# crystal emblem on the nose: a deep hexagon in a frost ring, split by the stripe
hw_, zt_, sl_ = hull_at(0.262)
em = T(0.262, 0, zt_ - 0.0035) @ R(math.atan(-sl_), 'Y') @ R(pi / 6, 'Z')
add(lathe('emblem_ring', FROST, [(0, 0.004), (0.040, 0.004), (0.044, 0.0)], segs=6, M4=em, sharp=30))
add(lathe('emblem', DEEP, [(0, 0.0075), (0.020, 0.0075), (0.032, 0.0045)], segs=6, M4=em, sharp=20))
add(lathe('emblem_core', ICE_HIGH, [(0, 0.012), (0.012, 0.0080)], segs=6, M4=em, sharp=20))

# headlamps: hexagonal crystals let into the nose flanks
for s in (-1, 1):
    d = V((0.80, s * 0.58, 0.14)).normalized()
    m4 = frame(V((0.440, s * 0.0545, 0.112)), d)
    add(lathe('lamp_f', LAMP_F, [(0, 0.012), (0.011, 0.010), (0.019, 0.004), (0.021, -0.004)], segs=6, M4=m4, sharp=30))
    add(lathe('lamp_bezel', DARK, [(0.021, -0.002), (0.0265, 0.002), (0.028, -0.004), (0.028, -0.018)], segs=6, M4=m4, sharp=40))

for s in (-1, 1):
    hw_, zt_, sl_ = hull_at(0.372)
    add(rbox('canard', (0.050, 0.060, 0.008), ICE_HIGH, T(0.372, s * (hw_ + 0.024), 0.122) @ R(s * -0.22, 'X') @ R(0.22, 'Y'), bevel=0.003, segs=1, sharp=FACET,
             taper=lambda v: V((v.x - (0.012 if v.y * s > 0 else 0.0), v.y, v.z))))

# --------------------------------------------------------------- front wing ---
XW = 0.468
add(rbox('wing_main', (0.094, 0.752, 0.017), ICE_WING, T(XW, 0, 0.052) @ R(0.05, 'Y'), bevel=0.005, segs=1, sharp=FACET))
for s in (-1, 1):
    add(rbox('wing_flap', (0.050, 0.236, 0.012), ICE_WING, T(XW - 0.010, s * 0.246, 0.084) @ R(0.36, 'Y'), bevel=0.004, segs=1, sharp=FACET))
    add(rbox('wing_flap2', (0.034, 0.200, 0.010), ICE_HIGH, T(XW - 0.026, s * 0.262, 0.109) @ R(0.50, 'Y'), bevel=0.003, segs=1, sharp=FACET))
    # endplate: a cut shard, tall at the back
    prism('wing_end', ICE_PLATE, [(0.524, 0.038), (0.520, 0.070), (0.462, 0.142), (0.424, 0.150), (0.420, 0.038)], s * 0.372, s * 0.392, bevel=0.004, pinch=0.55)
    add(rbox('wing_pylon', (0.046, 0.012, 0.036), CARBON, T(0.455, s * 0.030, 0.074), bevel=0.003, segs=1, sharp=50))
    for bx, bz in ((0.500, 0.060), (0.440, 0.060)):
        add(bolt('bolt', CHROME, (bx, s * 0.3925, bz), (0, s, 0), 0.0055))
    for fy in (0.150, 0.330):
        add(rbox('wing_strake', (0.070, 0.006, 0.020), CARBON, T(XW - 0.004, s * fy, 0.040), bevel=0.0, sharp=50))

# ---------------------------------------------------------------- side pods ---
for s in (-1, 1):
    secs = [(0.152, 0.048, 0.172, 0.078, 3.0, s * 0.262), (0.140, 0.066, 0.192, 0.060, 3.6, s * 0.264),
            (0.070, 0.078, 0.210, 0.050, 4.2, s * 0.264), (-0.040, 0.078, 0.196, 0.050, 4.2, s * 0.262),
            (-0.112, 0.058, 0.166, 0.056, 3.4, s * 0.238), (-0.150, 0.030, 0.136, 0.072, 2.6, s * 0.206)]
    facet_loft('pod', ICE_POD, secs)
    ring = sup_ring((0.1535, s * 0.262, 0.1205), (0, 1, 0), (0, 0, 1), 0.040, 0.040, e=3.0, N=8, b_low=0.034)
    add(make_obj('pod_mouth', ring, [tuple(range(8))], SLOT, sharp=60, recalc=False))
    lip = sup_ring((0.153, s * 0.262, 0.1205), (0, 1, 0), (0, 0, 1), 0.045, 0.046, e=3.0, N=8, b_low=0.039)
    add(tube('pod_lip', FROST, lip, 0.0058, N=4, closed=True, up=(1, 0, 0), sharp=30))
    # cooling gills on the pod shoulder
    for i in range(3):
        add(rbox('pod_gill', (0.014, 0.070, 0.007), SLOT, T(0.060 - i * 0.030, s * 0.262, 0.2105 - i * 0.0035) @ R(-0.3, 'Y'), bevel=0.002, segs=1, sharp=50))
    # turning vane: a crystal blade standing on the pod's outer edge, rising to the tail
    prism('pod_fin', ICE_HIGH, [(0.050, 0.196), (-0.112, 0.300), (-0.126, 0.292), (-0.106, 0.160), (-0.010, 0.176)], s * 0.318, s * 0.338, bevel=0.003, pinch=0.4)
    add(rbox('sill', (0.270, 0.080, 0.012), ICE_HIGH, T(0.000, s * 0.312, 0.050), bevel=0.003, segs=1, sharp=50))
    add(rbox('pod_floor', (0.250, 0.150, 0.016), DARK, T(0.000, s * 0.240, 0.046), bevel=0.004, segs=1, sharp=50))

# ------------------------------------------------------------------ cockpit ---
COWL = [(0.215, 0.090, 0.226, 0.20, 3.2), (0.150, 0.140, 0.262, 0.20, 4.0), (0.085, 0.180, 0.298, 0.20, 4.6),
        (0.045, 0.190, 0.306, 0.20, 5.0), (0.036, 0.186, 0.298, 0.20, 5.0)]
facet_loft('cowl', ICE, COWL)
for s in (-1, 1):
    block('wall', -0.318, 0.060, s * 0.146, s * 0.196, 0.215, 0.292, ICE, bevel=0.014,
          taper=lambda v: V((v.x, v.y, v.z + (0.030 if (v.x < 0 and v.z > 0) else 0.0))))
ring = sup_ring((-0.125, 0, 0.2545), (1, 0, 0), (0, 1, 0), 0.185, 0.150, e=6.0, N=16)
add(make_obj('cockpit_floor', ring, [tuple(range(16))], DARK, sharp=60, recalc=False))
add(rbox('seat_base', (0.17, 0.215, 0.030), SEAT, T(SEAT_X0, 0, 0.266), bevel=0.012, sharp=50))
seat_m = T(-0.283, 0, 0.342) @ R(-0.16, 'Y')
add(rbox('seat_back', (0.046, 0.262, 0.165), SEAT, seat_m, bevel=0.016, sharp=50,
         taper=lambda v: V((v.x, v.y * (1.0 if v.z < 0 else 0.80), v.z))))
for i in range(3):
    add(rbox('seat_rib', (0.012, 0.17, 0.028), SEAT, seat_m @ T(0.023, 0, -0.045 + i * 0.042), bevel=0.006, segs=1, sharp=50))
add(rbox('seat_piping', (0.046, 0.15, 0.011), FROST, seat_m @ T(0, 0, 0.081), bevel=0.005, segs=1, sharp=50))
for s in (-1, 1):
    add(rbox('seat_bolster', (0.10, 0.028, 0.060), SEAT, T(-0.215, s * 0.116, 0.292) @ R(-0.10, 'Y'), bevel=0.012, sharp=50))
# padded collar round the back of the cockpit
col = [(-0.060, -0.171, 0.296), (-0.200, -0.171, 0.312), (-0.292, -0.160, 0.326), (-0.318, -0.100, 0.330), (-0.318, 0.100, 0.330),
       (-0.292, 0.160, 0.326), (-0.200, 0.171, 0.312), (-0.060, 0.171, 0.296)]
add(tube('collar', CARBON, col, 0.017, N=6, round_ends=True, up=(0, 0, 1), ell=0.8, sharp=40))
# low smoked screen on the cowl with a frost top edge
arc = [(-0.030 + 0.150 * math.cos(math.radians(a)), 0.172 * math.sin(math.radians(a)), 0.318 - 0.014 * abs(a) / 60) for a in range(-60, 61, 20)]
add(tube('screen', GLASS, arc, [0.012, 0.020, 0.024, 0.026, 0.024, 0.020, 0.012], N=6, ell=0.16, up=(0.4, 0, 1), sharp=40))
# formula steering wheel: a flat yoke
sw = T(0.030, 0, 0.330) @ R(-1.15, 'Y')
add(rbox('steer_yoke', (0.058, 0.104, 0.012), DARK, sw, bevel=0.006, segs=1, sharp=50))
for s in (-1, 1):
    add(rbox('steer_grip', (0.068, 0.020, 0.018), CARBON, sw @ T(0.0, s * 0.052, 0), bevel=0.006, segs=1, sharp=50))
add(rbox('steer_display', (0.022, 0.044, 0.004), LAMP_F, sw @ T(0.006, 0, 0.007), bevel=0.0, sharp=50))
add(tube('steer_column', ENGINE, [(0.033, 0, 0.327), (0.090, 0, 0.292)], 0.008, N=6))
# mirrors
for s in (-1, 1):
    add(tube('mirror_stalk', STEEL, [(0.100, s * 0.176, 0.286), (0.092, s * 0.222, 0.328)], 0.0060, N=5))
    add(rbox('mirror', (0.026, 0.060, 0.034), ICE_HIGH, T(0.090, s * 0.240, 0.336) @ R(s * 0.16, 'Z'), bevel=0.007, segs=1, sharp=FACET))
    add(rbox('mirror_glass', (0.003, 0.046, 0.022), CHROME, T(0.0765, s * 0.2422, 0.336) @ R(s * 0.16, 'Z'), bevel=0.0, sharp=50))

# ------------------------------------------------- engine cover and intake ---
COVER = [(-0.316, 0.170, 0.322, 0.21, 4.6), (-0.332, 0.172, 0.334, 0.21, 4.6), (-0.385, 0.128, 0.296, 0.19, 3.8),
         (-0.455, 0.078, 0.240, 0.16, 3.2), (-0.490, 0.050, 0.204, 0.15, 2.8)]
facet_loft('cover', ICE, COVER)
AIRBOX = [(-0.290, 0.060, 0.488, 0.372, 2.0), (-0.312, 0.070, 0.496, 0.300, 2.0), (-0.365, 0.060, 0.452, 0.275, 2.0),
          (-0.430, 0.040, 0.352, 0.225, 2.0), (-0.492, 0.016, 0.262, 0.190, 2.0)]
facet_loft('airbox', ICE_SPINE, AIRBOX, N=6)
ring = sup_ring((-0.2892, 0, 0.426), (0, 1, 0), (0, 0, 1), 0.046, 0.048, e=2.0, N=6, b_low=0.040)
add(make_obj('airbox_mouth', ring, [tuple(range(6))], SLOT, sharp=60, recalc=False))
lip = sup_ring((-0.289, 0, 0.426), (0, 1, 0), (0, 0, 1), 0.055, 0.058, e=2.0, N=6, b_low=0.049)
add(tube('airbox_lip', FROST, lip, 0.0065, N=4, closed=True, up=(1, 0, 0), sharp=30))
# cooling gills cut into the cover either side of the intake
for s in (-1, 1):
    for i in range(3):
        gx = -0.352 - i * 0.021
        add(rbox('cover_gill', (0.011, 0.056, 0.007), SLOT, T(gx, s * 0.104, 0.3305 + (gx + 0.332) * 0.72) @ R(math.atan(-0.72), 'Y'), bevel=0.002, segs=1, sharp=50))
# steel roll hoop stays down to the cockpit shoulders
for s in (-1, 1):
    add(tube('hoop_stay', CHROME, [(-0.300, s * 0.058, 0.420), (-0.312, s * 0.150, 0.300)], 0.009, N=6, sharp=70))
    # speed shards: crystals swept back off the cockpit shoulders
    shard((-0.318, s * 0.158, 0.300), (-0.80, s * 0.16, 0.58), 0.150, 0.026, spin=0.3)
    shard((-0.300, s * 0.182, 0.292), (-0.72, s * 0.42, 0.50), 0.100, 0.020, spin=0.9)

# ---------------------------------------------------------------- rear wing ---
for s in (-1, 1):
    prism('rwing_end', ICE_PLATE, [(-0.378, 0.330), (-0.372, 0.452), (-0.410, 0.500), (-0.520, 0.500), (-0.520, 0.385), (-0.468, 0.330)],
          s * 0.300, s * 0.318, bevel=0.004, pinch=0.6)
    # swan-neck pylons from the engine cover
    add(tube('rwing_pylon', STEEL, [(-0.392, s * 0.082, 0.262), (-0.428, s * 0.082, 0.360), (-0.448, s * 0.082, 0.418)], 0.0085, N=6, ell=1.8, up=(1, 0, 0), sharp=60))
    for i in range(3):
        add(rbox('rwing_slot', (0.050, 0.004, 0.007), SLOT, T(-0.440, s * 0.3195, 0.448 - i * 0.017) @ R(0.14, 'Y'), bevel=0.0, sharp=50))
    for bx, bz in ((-0.400, 0.352), (-0.500, 0.402)):
        add(bolt('bolt', CHROME, (bx, s * 0.3185, bz), (0, s, 0), 0.0055))
    add(rbox('rwing_stripe', (0.090, 0.004, 0.010), FROST, T(-0.462, s * 0.3195, 0.388) @ R(0.14, 'Y'), bevel=0.0, sharp=50))
add(rbox('rwing_main', (0.100, 0.610, 0.018), ICE_WING, T(-0.440, 0, 0.424) @ R(0.14, 'Y'), bevel=0.005, segs=1, sharp=FACET))
add(rbox('rwing_gurney', (0.006, 0.560, 0.012), CARBON, T(-0.5145, 0, 0.486), bevel=0.0, sharp=50))
add(rbox('rwing_flap', (0.052, 0.610, 0.012), ICE_HIGH, T(-0.492, 0, 0.468) @ R(0.50, 'Y'), bevel=0.004, segs=1, sharp=FACET))

# ----------------------------------------------------------------- the tail ---
for s in (-1, 1):
    # four tailpipes, two each side of the tail, low between the tail and the wheels
    for k, (yy, zz) in enumerate(((0.094, 0.112), (0.132, 0.104))):
        pts = [(-0.385, s * (yy + 0.012), zz + 0.006), (-0.450, s * yy, zz), (-0.506 + k * 0.010, s * yy, zz + 0.004)]
        add(tube('exhaust', CHROME, pts, [0.0155, 0.0165, 0.0195], N=8, sharp=70))
        a, b = V(pts[-2]), V(pts[-1]); d = (b - a).normalized()
        add(lathe('exhaust_bore', SLOT, [(0, 0.0), (0.0155, 0.0)], segs=8, M4=frame(b + d * 0.0006, d), sharp=60, recalc=False))
    for fy in (0.040, 0.105):
        add(rbox('diffuser_fin', (0.085, 0.008, 0.036), DARK, T(-0.452, s * fy, 0.062), bevel=0.002, segs=1, sharp=50))
# rain light: one upright bar on the end of the tail
add(rbox('lamp_bezel_r', (0.016, 0.046, 0.090), DARK, T(-0.482, 0, 0.134), bevel=0.006, segs=1, sharp=50))
add(rbox('lamp_r', (0.010, 0.026, 0.068), LAMP_R, T(-0.490, 0, 0.134), bevel=0.004, segs=1, sharp=50))

# --------------------------------------------------------------- suspension ---
for s in (-1, 1):
    yi = FW['y'] - FW['W'] / 2 + 0.012
    for zt, zh in ((0.170, 0.178), (0.084, 0.072)):
        for xh in (0.352, 0.232):
            hw_, _, _ = hull_at(xh)
            add(tube('arm_f', STEEL, [(xh, s * (hw_ - 0.012), zh), (FW['x'], s * yi, zt)], 0.0075, N=6, ell=0.5, up=(0, 0, 1)))
    add(tube('tie_rod', ENGINE, [(0.236, s * 0.090, 0.128), (0.262, s * yi, 0.126)], 0.005, N=5))
    add(tube('push_rod', CHROME, [(0.292, s * (yi - 0.008), 0.090), (0.286, s * 0.082, 0.186)], 0.0065, N=6))
    yr = RW['y'] - RW['W'] / 2 + 0.012
    add(tube('axle', ENGINE, [(RW['x'], s * 0.05, RW['R']), (RW['x'], s * yr, RW['R'])], 0.016, N=8, sharp=70))
    add(tube('arm_r_up', STEEL, [(-0.350, s * 0.150, 0.236), (RW['x'], s * yr, 0.212)], 0.008, N=6, ell=0.5, up=(0, 0, 1)))
    add(tube('arm_r_up', STEEL, [(-0.250, s * 0.175, 0.226), (RW['x'], s * yr, 0.212)], 0.008, N=6, ell=0.5, up=(0, 0, 1)))
    add(tube('arm_r_low', STEEL, [(-0.360, s * 0.130, 0.076), (RW['x'], s * yr, 0.094)], 0.008, N=6, ell=0.5, up=(0, 0, 1)))

body = join(P, 'iceracer_body')


# ------------------------------------------------------------------- wheels ---
def build_wheel(name, spec):
    """right-hand wheel: axle on local X, outer face on +X. A slick on an
    ice-blue wheel: six cut blades and a steel centre nut."""
    Rr, W = spec['R'], spec['W']; hw = W / 2
    A = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))
    parts = []
    prof = []

    def PT(r, a):
        prof.append((r * Rr, a * hw))
    PT(0.64, -0.80); PT(0.76, -0.98); PT(0.905, -0.96); PT(0.975, -0.83); PT(1.0, -0.62)
    PT(1.0, 0.62); PT(0.975, 0.83); PT(0.905, 0.96); PT(0.81, 1.0); PT(0.72, 0.975); PT(0.655, 0.86); PT(0.635, 0.74)
    segs = 36
    parts.append(lathe('tyre', RUBBER, prof, segs=segs, M4=A, sharp=30))
    # worn band round the tread: the only mark a slick has
    parts.append(lathe('tread_band', RUBBER_WORN, [(1.004 * Rr, -hw * 0.40), (1.004 * Rr, hw * 0.40)], segs=segs, M4=A, sharp=60))
    parts.append(lathe('stripe', W_PALE, [(0.835 * Rr, hw * 0.992), (0.845 * Rr, hw * 1.014), (0.880 * Rr, hw * 1.004), (0.890 * Rr, hw * 0.975)], segs=segs, M4=A, sharp=60))
    parts.append(lathe('rim', W_ICE, [(0.648 * Rr, hw * 0.70), (0.668 * Rr, hw * 0.80), (0.695 * Rr, hw * 0.90), (0.680 * Rr, hw * 0.965),
                                      (0.635 * Rr, hw * 0.93), (0.600 * Rr, hw * 0.80), (0.580 * Rr, hw * 0.34)], segs=24, M4=A, sharp=45))
    parts.append(lathe('rim_lip', W_FROST, [(0.682 * Rr, hw * 0.966), (0.660 * Rr, hw * 0.985), (0.638 * Rr, hw * 0.940)], segs=24, M4=A, sharp=60))
    parts.append(lathe('dish', RIM_DARK, [(0.582 * Rr, hw * 0.36), (0.52 * Rr, hw * 0.30), (0.0, hw * 0.30)], segs=24, M4=A, sharp=45))
    parts.append(lathe('disc', RIM, [(0.50 * Rr, hw * 0.36), (0.50 * Rr, hw * 0.42), (0.16 * Rr, hw * 0.42)], segs=24, M4=A, sharp=45))
    parts.append(lathe('back', RIM_DARK, [(0.0, -hw * 0.60), (0.40 * Rr, -hw * 0.60), (0.64 * Rr, -hw * 0.78)], segs=16, M4=A, sharp=45))
    zf = hw * 0.66
    for k in range(6):
        Rs = A @ R(2 * pi * k / 6 + 0.26, 'Z')
        parts.append(rbox('spoke', (0.44 * Rr, 0.105 * Rr, 0.080 * Rr), W_PALE if k % 2 else W_ICE, Rs @ T(0.395 * Rr, 0, zf) @ R(0.10, 'Y'), bevel=0.004, segs=1, sharp=FACET,
                          taper=lambda v: V((v.x, v.y * (1.25 if v.x < 0 else 0.55), v.z))))
    parts.append(lathe('hub', W_DEEP, [(0, zf + 0.070 * Rr), (0.19 * Rr, zf + 0.066 * Rr), (0.25 * Rr, zf + 0.030 * Rr), (0.26 * Rr, hw * 0.34)], segs=6, M4=A, sharp=30))
    parts.append(lathe('nut', RIM, [(0, zf + 0.125 * Rr), (0.085 * Rr, zf + 0.120 * Rr), (0.110 * Rr, zf + 0.095 * Rr), (0.110 * Rr, zf + 0.06 * Rr)], segs=6, M4=A, sharp=30))
    return join(parts, name)


wf = build_wheel('wheel_front_r', FW)
wr = build_wheel('wheel_rear_r', RW)
# park the two baked wheels where they sit on the kart so the body picks up
# their contact shade; they go under their hubs after the bake
wf.location = (FW['x'], -FW['y'], FW['R']); wf.rotation_euler = (0, 0, -pi / 2)
wr.location = (RW['x'], -RW['y'], RW['R']); wr.rotation_euler = (0, 0, -pi / 2)
stand_ins = []
for src, spec in ((wf, FW), (wr, RW)):
    c = src.copy(); L.coll.objects.link(c)
    c.location = (spec['x'], spec['y'], spec['R']); c.rotation_euler = (0, 0, pi / 2)
    stand_ins.append(c)
bpy.context.view_layer.update()

print('TRIS body', tri_count([body]), 'front wheel', tri_count([wf]), 'rear wheel', tri_count([wr]),
      'total', tri_count([body]) + 2 * tri_count([wf]) + 2 * tri_count([wr]))
mn, mx = bounds([body, wf, wr] + stand_ins); print('BOUNDS', [round(v, 3) for v in mn], [round(v, 3) for v in mx])

# ------------------------------------------------------------- bake + export ---
if not NOBAKE:
    unwrap([body, wf, wr])
    # the wheel groups are baked after the body; 3 px keeps their margin
    # inside the unwrap gap (dark rubber would bleed onto pale ice otherwise)
    images = bake_atlas([[body], [wf], [wr]], dict(color=1024, orm=256, emit=256), samples=64, margins=[12, 3, 3])
    final = final_material('iceracer_atlas', images, os.path.join(os.path.dirname(out_glb), '_bake'))
    for o in (body, wf, wr):
        assign_single(o, final)

for c in stand_ins:
    bpy.data.objects.remove(c)


def turned_copy(o, name):
    """the wheel turned half a turn about its upright axis, in mesh data: the
    outer face moves to -X, the UVs are shared. No negative scale, no flipped
    faces."""
    me = o.data.copy(); me.name = name
    me.transform(Matrix.Rotation(pi, 4, 'Z')); me.update()
    n = bpy.data.objects.new(name, me)
    L.coll.objects.link(n)
    return n


def place_wheels():
    """hubs carry the axle direction (wheel X = the kart's right on all four,
    so the game's one spin sign rolls them all forward)."""
    root = empty('ice_racer_v2')
    body.parent = root
    out = [root, body]
    for src, spec, tag in ((wf, FW, 'front'), (wr, RW, 'rear')):
        src.location = (0, 0, 0); src.rotation_euler = (0, 0, 0)
        left = turned_copy(src, f'wheel_{tag}_l')
        for w, side in ((src, -1), (left, 1)):
            hub = empty(w.name.replace('wheel', 'hub'), root, (spec['x'], side * spec['y'], spec['R']), (0, 0, -pi / 2))
            w.parent = hub
            out += [hub, w]
    return root, out


root, objs = place_wheels()
# nose to -X: turn the body's own data and the hubs, leave no rotated root
body.data.transform(Matrix.Rotation(pi, 4, 'Z'))
body.data.update()
for o in objs:
    if o.type == 'EMPTY' and o.parent is root:
        o.location = (-o.location.x, -o.location.y, o.location.z)
        o.rotation_euler = (0, 0, pi / 2)
bpy.context.view_layer.update()
meshes = [o for o in objs if o.type == 'MESH']

# the old file's length; origin at the centre of the footprint, on the ground
mn, mx = bounds(meshes)
S = OLD_LENGTH / (mx.x - mn.x)
shift = V((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)) * S
body.data.transform(Matrix.Translation(shift) @ Matrix.Scale(S, 4)); body.data.update()
for o in objs:
    if o.type == 'EMPTY' and o.parent is root:
        o.location = V(o.location) * S + shift
    elif o.type == 'MESH' and o is not body:
        o.data.transform(Matrix.Scale(S, 4)); o.data.update()
bpy.context.view_layer.update()
mn, mx = bounds(meshes)
print('FINAL TRIS', tri_count(meshes), 'VERTS', sum(len(o.data.vertices) for o in meshes),
      'SIZE', [round(v, 3) for v in (mx - mn)], 'MIN', [round(v, 3) for v in mn])
# seat centre (build frame x = SEAT_X0, nose +X) in file units (nose -X)
print('SEAT_X %.3f' % (-SEAT_X0 * S + shift.x))
os.makedirs(os.path.dirname(out_glb), exist_ok=True)
if not NOBAKE:
    raw = os.path.join(os.path.dirname(out_glb), '_bake', os.path.basename(out_glb).replace('.glb', '.raw.glb'))
    export_glb(raw, objs, jpeg_quality=int(os.environ.get('ICERACER_JPEG', '84')))
    print('RAW GLB', raw, os.path.getsize(raw), 'bytes (pack it with pack-glb.mjs)')

if preview:
    studio.setup()
    cam, lights = studio.add_rig()
    root.rotation_euler = (0, 0, pi)   # studio wants the nose on +X
    root.scale = (1 / S,) * 3
    for view in studio.VIEWS:
        studio.aim(cam, lights, view)
        studio.render(f'{preview}-{view[0]}.png')
