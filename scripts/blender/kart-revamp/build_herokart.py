# Hero Kart v2, round two ("The all-rounder"): the shipped Tripo dune buggy
# rebuilt to the new standard, keeping its identity. A chunky, angular,
# FACETED buggy: hard chamfered red panels, a graphite zig-zag belt line along
# the sides, a faceted hood with twin white stripes, cyan lamp bars set in a
# dark front fascia, two chrome nozzles under them, a dark roll hoop, a wide
# bucket seat in an open cockpit, red tail pods with cyan lamps, fat tyres on
# graphite five-spoke wheels with a red rim ring. Round one (a slim rounded
# go-kart, build_herokart_round1.py) was rejected for its shape.
# Built from nothing by script (no imported meshes, no external images).
#
#   blender -b -P build_herokart.py -- out/hero-kart-v2.glb [--preview renders/wip] [--nobake]
#
# Kart frame while building: +X nose, +Y left, +Z up, length about 1.0.
# FACING: the file this replaces (src/assets/game/models/tripo/
# hero-kart-tripo.glb) has its nose on glTF +X (KART_NOSE_YAW.hero is
# -Math.PI / 2), the opposite of the other rebuilt karts. So this script does
# NOT turn the kart at the end: the building frame is the file's frame.
# Pack with `--seat=-0.108 --join-rear` (the seat is behind the origin, and
# with the nose on +X that is a negative x).
#
# Driver: the rear is kept low and open so the chase camera sees the racer:
# short seat back (0.31), engine under 0.27, a thin hoop with no stays.
#
# Paint: the game recolours texels whose linear chroma is over about 0.1.
# The red takes it: hood, bumper, cockpit rails, side pods, tail and the rim
# ring of each wheel. White stripes, graphite frame and belt, seat, hoop,
# tyres, wheels, engine and nozzles are grey and stay put. The cyan lamp bars
# are protected.
import bpy, bmesh, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kart_lib import *
import kart_lib as L
import studio

argv = sys.argv[sys.argv.index('--') + 1:]
out_glb = os.path.abspath(argv[0])
preview = os.path.abspath(argv[argv.index('--preview') + 1]) if '--preview' in argv else None
NOBAKE = '--nobake' in argv

reset_scene()

# ---------------------------------------------------------------- colours ---
C_RED = (0.86, 0.022, 0.016)
C_WHITE = (0.84, 0.84, 0.82)
C_GRAPH = (0.050, 0.052, 0.058)
C_INK = (0.020, 0.006, 0.006)

FW = dict(R=0.128, W=0.146, x=0.297, y=0.350)
RW = dict(R=0.136, W=0.150, x=-0.360, y=0.348)
SEAT_X = -0.100


def facet(t, c):
    """flat panels read by their tilt: the race keeps only the colour map, so
    each facet's shade is painted in (sky-facing bright, flanks a step down,
    faces that look forward a touch brighter than those that look back)"""
    g = nd(t, 'ShaderNodeNewGeometry')
    sep = nd(t, 'ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Normal'], sep.inputs[0])
    k = mth(t, 'ADD', mth(t, 'MULTIPLY', mth(t, 'MAXIMUM', sep.outputs[2], -0.3), 0.26), 0.78)
    k = mth(t, 'ADD', k, mth(t, 'MULTIPLY', sep.outputs[0], 0.05))
    k = mth(t, 'SUBTRACT', k, mth(t, 'MULTIPLY', mth(t, 'ABSOLUTE', sep.outputs[1]), 0.05))
    return mixc(t, 1.0, c, k, blend='MULTIPLY')


def panel_pattern(t, c):
    """shut lines across the rails and pods"""
    x, y, z = objcoord(t)
    cutl = None
    for xc in PANEL_X:
        b = band(t, x, xc - 0.0022, xc + 0.0022, soft=0.0008)
        cutl = b if cutl is None else mth(t, 'MAXIMUM', cutl, b)
    c = mixc(t, mth(t, 'MULTIPLY', cutl, 0.75), c, C_INK)
    return facet(t, c)


PANEL_X = (0.345, 0.020, -0.045, -0.275)


def nozzle_pattern(t, c):
    # bright faceted metal: sky faces near white, the rest a clear step down
    nz = normal_z(t)
    c = mixc(t, smooth(t, nz, -0.60, -0.30), (0.30, 0.31, 0.33), (0.50, 0.52, 0.55))
    return mixc(t, smooth(t, nz, 0.10, 0.30), c, (0.82, 0.84, 0.87))


def tyre_pattern(t, c):
    # slanted sipes round the tread (wheel axle = local X)
    x, y, z = objcoord(t)
    g = nd(t, 'ShaderNodeNewGeometry')
    tc = nd(t, 'ShaderNodeVectorTransform', vector_type='NORMAL', convert_from='WORLD', convert_to='OBJECT')
    t.links.new(g.outputs['Normal'], tc.inputs[0])
    sep = nd(t, 'ShaderNodeSeparateXYZ'); t.links.new(tc.outputs[0], sep.inputs[0])
    tread = mth(t, 'SUBTRACT', 1.0, smooth(t, mth(t, 'ABSOLUTE', sep.outputs[0]), 0.55, 0.8))
    ang = mth(t, 'ARCTAN2', z, y)
    v = mth(t, 'ADD', mth(t, 'MULTIPLY', ang, 22 / (2 * pi)), mth(t, 'MULTIPLY', mth(t, 'ABSOLUTE', x), 8.0))
    bar = mth(t, 'LESS_THAN', mth(t, 'FRACT', v), 0.22)
    edge = smooth(t, mth(t, 'ABSOLUTE', x), 0.010, 0.018)
    return mixc(t, mth(t, 'MULTIPLY', mth(t, 'MULTIPLY', bar, tread), mth(t, 'MULTIPLY', edge, 0.7)), c, (0.006, 0.006, 0.008))


def lamp_pattern(t, c):
    # a bright core along the middle of each bar (bars are level, so by height)
    x, y, z = objcoord(t)
    core = None
    for zc in LAMP_Z:
        b = band(t, z, zc - 0.0045, zc + 0.0045, soft=0.004)
        core = b if core is None else mth(t, 'MAXIMUM', core, b)
    return mixc(t, core, c, (0.45, 0.95, 1.0))


LAMP_Z = (0.152, 0.110, 0.168)
PAINT = mat('paint', C_RED, rough=0.34, pattern=panel_pattern, edge=0.42, ao_floor=0.62)
WHITE = mat('white', C_WHITE, rough=0.5, edge=0.3, ao_floor=0.55)
GRAPH = mat('graphite', (0.036, 0.038, 0.043), rough=0.55, edge=0.40, pattern=facet, ao_floor=0.42)
FRAME = mat('frame', (0.066, 0.068, 0.076), rough=0.45, metal=0.3, edge=0.8, ao_floor=0.45)
DARK = mat('dark', (0.016, 0.016, 0.018), rough=0.6)
SEAT = mat('seat', (0.036, 0.036, 0.040), rough=0.75, edge=0.6, ao_floor=0.42)
SEAT_PAD = mat('seat_pad', (0.095, 0.098, 0.108), rough=0.8, edge=0.3, ao_floor=0.45)
IRON = mat('iron', (0.115, 0.118, 0.128), rough=0.45, metal=0.5, edge=0.6)
STEEL = mat('steel', (0.42, 0.44, 0.47), rough=0.3, metal=0.4, edge=0.6, ao_floor=0.5)
CHROME = mat('chrome', (0.66, 0.68, 0.72), rough=0.22, metal=0.4, edge=0.3, pattern=nozzle_pattern, ao_floor=0.7, toplight=False)
# painted, not emissive: the bake turns an emissive colour pale. Protected.
LAMP = mat('lamp', (0.0, 0.42, 1.0), rough=0.2, ao_floor=0.9, edge=0.0, toplight=False, protect=True, glow=True, pattern=lamp_pattern)
# wheel materials: no top light, the wheel turns
RUBBER = mat('rubber', (0.034, 0.034, 0.036), rough=0.9, toplight=False, ao_floor=0.45, edge=0.4, pattern=tyre_pattern)
W_RED = mat('wheel_red', C_RED, rough=0.35, toplight=False, ao_floor=0.6, edge=0.5)
W_DARK = mat('wheel_dark', (0.022, 0.022, 0.026), rough=0.5, toplight=False)
W_SPOKE = mat('wheel_spoke', (0.060, 0.062, 0.070), rough=0.4, metal=0.4, toplight=False, edge=0.8, ao_floor=0.5)
W_STEEL = mat('wheel_steel', (0.50, 0.52, 0.56), rough=0.3, metal=0.4, toplight=False, edge=0.6, ao_floor=0.6)

# the shared bake draws a soft highlight 0.012 wide along every edge, which
# rounds a chamfered panel off; this kart wants a thin crisp one
_lib_bake_tree = L._bake_tree


def _crisp_bake_tree(m, mode, image, d):
    _lib_bake_tree(m, mode, image, d)
    for n in m.node_tree.nodes:
        if n.type == 'BEVEL':
            n.inputs['Radius'].default_value = 0.0055


L._bake_tree = _crisp_bake_tree

P = []
FACET = 7      # edges sharper than this stay hard: every panel is flat


def add(o):
    P.append(o); return o


def chull(name, pts, material, bevel=0.006):
    """a faceted solid: the convex hull of the points, edges chamfered"""
    bm = bmesh.new()
    for p in pts:
        bm.verts.new(p)
    r = bmesh.ops.convex_hull(bm, input=bm.verts)
    junk = list({g for g in r['geom_interior'] + r['geom_unused'] if isinstance(g, bmesh.types.BMVert)})
    if junk:
        bmesh.ops.delete(bm, geom=junk, context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.5), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); L.coll.objects.link(ob)
    me.materials.append(material)
    if bevel > 0:
        bv = ob.modifiers.new('bev', 'BEVEL')
        bv.width = bevel; bv.segments = 1; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(12)
    ob['sharp'] = FACET
    return add(ob)


def ploft(name, material, rings, bevel=0.006):
    """a faceted loft through rings of equal point count, edges chamfered"""
    v, f = loft([[V(p) for p in r] for r in rings])
    ob = make_obj(name, v, f, material, sharp=FACET)
    if bevel > 0:
        bv = ob.modifiers.new('bev', 'BEVEL')
        bv.width = bevel; bv.segments = 1; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(12)
    return add(ob)


def box_pts(x0, x1, y0, y1, z0, z1):
    return [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]


def face_frame(pos, n, up=(0, 0, 1)):
    """local x = the viewer's right, y = up, z = toward the viewer"""
    n = V(n).normalized(); u = V(up); u = (u - n * u.dot(n)).normalized(); r = u.cross(n)
    return Matrix(((r.x, u.x, n.x, pos[0]), (r.y, u.y, n.y, pos[1]), (r.z, u.z, n.z, pos[2]), (0, 0, 0, 1)))


def lamp_bar(pos, n, w=0.092, h=0.026, skew=0.0):
    """a cyan bar in a graphite bezel; skew slants the ends (a parallelogram)"""
    M = face_frame(pos, n)
    tp = lambda v: V((v.x + skew * v.y, v.y, v.z))
    add(rbox('lamp_bezel', (w + 0.018, h + 0.016, 0.018), GRAPH, M, bevel=0.005, segs=1, sharp=FACET, taper=tp))
    add(rbox('lamp', (w, h, 0.008), LAMP, M @ T(0, 0, 0.0085), bevel=0.003, segs=1, sharp=FACET, taper=tp))


def sym(pts, s):
    return [(x, s * y, z) for x, y, z in pts]


# ------------------------------------------------------------ tub and floor ---
chull('tub', box_pts(0.440, -0.432, -0.200, 0.200, 0.048, 0.105) + box_pts(0.452, -0.444, -0.170, 0.170, 0.060, 0.100), GRAPH)
add(rbox('floor_mat', (0.440, 0.390, 0.006), DARK, T(-0.020, 0, 0.1065), bevel=0.0, segs=1, sharp=FACET))
add(rbox('firewall', (0.012, 0.360, 0.110), DARK, T(0.262, 0, 0.155), bevel=0.0, segs=1, sharp=FACET))

# ------------------------------------------------------------------- hood ---
HOOD = [  # x, plate half width, plate z, shoulder half width, shoulder z, bottom z
    (0.490, 0.066, 0.186, 0.098, 0.180, 0.172),
    (0.468, 0.078, 0.206, 0.118, 0.188, 0.166),
    (0.400, 0.092, 0.250, 0.134, 0.216, 0.170),
    (0.310, 0.102, 0.292, 0.142, 0.254, 0.200),
    (0.268, 0.100, 0.296, 0.140, 0.256, 0.200),
]
ploft('hood', PAINT, [[(x, -b, bot), (x, -b, s), (x, -a, t), (x, a, t), (x, b, s), (x, b, bot)] for x, a, t, b, s, bot in HOOD], bevel=0.007)
# twin white stripes: their own strips of metal, proud of the plate, so no
# red bleeds into them in the texture (a bled stripe takes the paint)
for y0, y1 in ((-0.0230, -0.0075), (0.0075, 0.0230)):
    ploft('stripe', WHITE, [[(x + (0.004 if i == 0 else 0.0), y0, t - 0.004), (x + (0.004 if i == 0 else 0.0), y0, t + 0.0022),
                             (x + (0.004 if i == 0 else 0.0), y1, t + 0.0022), (x + (0.004 if i == 0 else 0.0), y1, t - 0.004)]
                            for i, (x, a, t, b, sh, bot) in enumerate(HOOD)], bevel=0.0)
chull('hood_bed', [(0.470, -0.186, 0.110), (0.470, 0.186, 0.110), (0.470, -0.186, 0.168), (0.470, 0.186, 0.168),
                   (0.262, -0.186, 0.110), (0.262, 0.186, 0.110), (0.262, -0.186, 0.236), (0.262, 0.186, 0.236)], GRAPH, bevel=0.004)
# ----------------------------------------------------------- front fascia ---
chull('fascia', [(0.480, -0.110, 0.060), (0.480, 0.110, 0.060), (0.480, -0.110, 0.176), (0.480, 0.110, 0.176),
                 (0.456, -0.264, 0.062), (0.456, 0.264, 0.062), (0.456, -0.264, 0.196), (0.456, 0.264, 0.196),
                 (0.390, -0.264, 0.062), (0.390, 0.264, 0.062), (0.390, -0.264, 0.196), (0.390, 0.264, 0.196)], GRAPH)
# the centre lamp in a dark six-sided frame under the hood's lip
chull('lamp_frame', [(x, y, z) for x in (0.470, 0.487) for y, z in ((-0.112, 0.152), (-0.092, 0.128), (0.092, 0.128), (0.112, 0.152), (0.096, 0.176), (-0.096, 0.176))], GRAPH, bevel=0.004)
lamp_bar((0.4840, 0, 0.152), (1, 0, 0.06), w=0.118, h=0.022)
# red bumper under the centre lamp
chull('bumper', [(0.500, -0.092, 0.070), (0.500, 0.092, 0.070), (0.500, -0.106, 0.120), (0.500, 0.106, 0.120),
                 (0.462, -0.132, 0.064), (0.462, 0.132, 0.064), (0.462, -0.140, 0.126), (0.462, 0.140, 0.126)], PAINT)
for s in (-1, 1):
    # red arm from the bumper up and out over the side lamp to the shoulder
    chull('cheek', sym([(0.496, 0.100, 0.096), (0.496, 0.106, 0.138), (0.489, 0.170, 0.174), (0.489, 0.178, 0.136),
                        (0.466, 0.270, 0.164), (0.466, 0.270, 0.204), (0.436, 0.274, 0.164), (0.436, 0.274, 0.208),
                        (0.456, 0.100, 0.096), (0.456, 0.106, 0.138)], s), PAINT)
    lamp_bar((0.4760, s * 0.210, 0.110), (1, s * 0.26, 0.04), w=0.092, h=0.036, skew=-0.32 * s)
    # red lower corner under the side lamp, the nozzle through it
    chull('corner', sym([(0.486, 0.150, 0.064), (0.486, 0.150, 0.082), (0.466, 0.270, 0.066), (0.466, 0.270, 0.084),
                         (0.440, 0.150, 0.064), (0.440, 0.150, 0.082), (0.440, 0.274, 0.066), (0.440, 0.274, 0.084)], s), PAINT, bevel=0.004)
    d = V((1, s * 0.26, -0.16)).normalized()
    p0 = V((0.438, s * 0.214, 0.086))
    m4 = frame(tuple(p0), tuple(d))
    add(lathe('nozzle', CHROME, [(0.017, 0.0), (0.019, 0.032), (0.029, 0.042), (0.031, 0.070), (0.024, 0.0705)], segs=6, M4=m4, sharp=FACET))
    add(lathe('nozzle_bore', DARK, [(0, 0.056), (0.024, 0.056)], segs=6, M4=m4, sharp=60, recalc=False))
add(rbox('splitter', (0.100, 0.540, 0.016), GRAPH, T(0.446, 0, 0.052), bevel=0.005, segs=1, sharp=FACET,
         taper=lambda v: V((v.x - (0.026 if (abs(v.y) > 0.2 and v.x > 0) else 0.0), v.y, v.z))))

# ------------------------------------------- cockpit rails, belt and walls ---
RAIL = [  # x, y centre, top, bottom, half width, belt height
    (0.470, 0.224, 0.194, 0.162, 0.038, 0.040),
    (0.418, 0.218, 0.262, 0.214, 0.034, 0.062),
    (0.300, 0.216, 0.304, 0.254, 0.034, 0.066),
    (0.165, 0.218, 0.300, 0.250, 0.034, 0.062),
    (0.122, 0.244, 0.296, 0.246, 0.034, 0.058),
    (0.074, 0.248, 0.246, 0.200, 0.034, 0.050),
    (-0.104, 0.248, 0.246, 0.200, 0.034, 0.050),
    (-0.152, 0.246, 0.310, 0.260, 0.034, 0.058),
    (-0.215, 0.220, 0.320, 0.266, 0.034, 0.064),
    (-0.350, 0.216, 0.320, 0.264, 0.034, 0.064),
    (-0.440, 0.212, 0.288, 0.238, 0.034, 0.050),
]
for s in (-1, 1):
    ploft('rail', PAINT, [sym([(x, yc - hw, bot), (x, yc - hw, top - 0.014), (x, yc - hw + 0.012, top), (x, yc + hw - 0.016, top),
                               (x, yc + hw, top - 0.022), (x, yc + hw, bot)], s) for x, yc, top, bot, hw, bh in RAIL], bevel=0.006)
    # the graphite zig-zag belt under the rail, proud of it
    ploft('belt', GRAPH, [sym([(x, yc - hw + 0.004, bot - bh), (x, yc - hw + 0.004, bot + 0.004), (x, yc + hw + 0.008, bot + 0.004),
                               (x, yc + hw + 0.019, bot - 0.010), (x, yc + hw + 0.019, bot - bh + 0.012), (x, yc + hw + 0.006, bot - bh)], s)
                          for x, yc, top, bot, hw, bh in RAIL], bevel=0.005)
    ploft('wall', GRAPH, [sym([(x, yc - hw + 0.002, 0.066), (x, yc - hw + 0.002, bot - 0.040), (x, yc + hw - 0.002, bot - 0.040), (x, yc + hw - 0.002, 0.066)], s)
                          for x, yc, top, bot, hw, bh in RAIL[1:]], bevel=0.0)
    # dark tower wrapped round the rail's tail, a red fin on it
    chull('tower', sym([(-0.296, 0.196, 0.222), (-0.296, 0.268, 0.222), (-0.300, 0.200, 0.336), (-0.300, 0.262, 0.328),
                        (-0.420, 0.196, 0.222), (-0.428, 0.268, 0.222), (-0.404, 0.200, 0.344), (-0.404, 0.262, 0.336),
                        (-0.446, 0.200, 0.262), (-0.446, 0.262, 0.262)], s), GRAPH)

# ---------------------------------------------------------------- side pods ---
for s in (-1, 1):
    pts = []
    for x in (0.106, -0.176):
        pts += [(x, 0.236, 0.094), (x, 0.236, 0.172), (x, 0.368, 0.172), (x, 0.394, 0.156), (x, 0.394, 0.094)]
    for x in (0.143, -0.209):
        pts += [(x, 0.236, 0.100), (x, 0.236, 0.160), (x, 0.352, 0.160), (x, 0.372, 0.146), (x, 0.372, 0.100)]
    chull('pod', sym(pts, s), PAINT, bevel=0.006)
    pts = []
    for x in (0.096, -0.170):
        pts += [(x, 0.230, 0.042), (x, 0.230, 0.092), (x, 0.400, 0.092), (x, 0.400, 0.054), (x, 0.388, 0.042)]
    for x in (0.128, -0.198):
        pts += [(x, 0.230, 0.052), (x, 0.230, 0.092), (x, 0.372, 0.092), (x, 0.372, 0.052)]
    chull('skid', sym(pts, s), GRAPH)
    for i in range(3):
        add(rbox('pod_louvre', (0.013, 0.078, 0.007), GRAPH, T(-0.092 - i * 0.022, s * 0.300, 0.1735), bevel=0.0025, segs=1, sharp=FACET))

# --------------------------------------------------------- axles, steering ---
yi = FW['y'] - FW['W'] / 2 + 0.012
add(tube('axle_f', IRON, [(FW['x'], -yi, FW['R']), (FW['x'], yi, FW['R'])], 0.013, N=6, sharp=FACET))
for s in (-1, 1):
    add(rbox('kingpin', (0.032, 0.022, 0.064), IRON, T(FW['x'], s * (yi - 0.014), FW['R']), bevel=0.005, segs=1, sharp=FACET))
    add(tube('wishbone', FRAME, [(FW['x'] + 0.052, s * 0.205, 0.170), (FW['x'], s * (yi - 0.014), 0.158), (FW['x'] - 0.052, s * 0.205, 0.170)], 0.0095, N=6, sharp=FACET))
yr = RW['y'] - RW['W'] / 2 + 0.012
add(tube('axle_r', STEEL, [(RW['x'], -yr, RW['R']), (RW['x'], yr, RW['R'])], 0.015, N=6, sharp=FACET))
for s in (-1, 1):
    add(rbox('axle_carrier', (0.050, 0.030, 0.070), IRON, T(RW['x'], s * 0.222, RW['R'] + 0.012), bevel=0.006, segs=1, sharp=FACET))

# ------------------------------------------------------------------ cockpit ---
chull('dash', [(0.274, -0.150, 0.196), (0.274, 0.150, 0.196), (0.186, -0.150, 0.196), (0.186, 0.150, 0.196),
               (0.274, -0.142, 0.306), (0.274, 0.142, 0.306), (0.196, -0.142, 0.286), (0.196, 0.142, 0.286),
               (0.268, -0.100, 0.352), (0.268, 0.100, 0.352), (0.218, -0.100, 0.352), (0.218, 0.100, 0.352)], SEAT, bevel=0.008)
add(rbox('dash_pad', (0.010, 0.150, 0.050), SEAT_PAD, T(0.2015, 0, 0.312) @ R(0.32, 'Y'), bevel=0.004, segs=1, sharp=FACET))
sw = T(0.142, 0, 0.330) @ R(-1.05, 'Y')
add(torus('steer_ring', SEAT, 0.063, 0.0135, M4=sw, segs=10, rsegs=5, sharp=FACET))
for k in range(3):
    add(rbox('steer_spoke', (0.060, 0.015, 0.007), IRON, sw @ R(2 * pi * k / 3 + pi, 'Z') @ T(0.030, 0, 0), bevel=0.002, segs=1, sharp=FACET))
add(lathe('steer_hub', STEEL, [(0, 0.011), (0.013, 0.010), (0.019, 0.004), (0.019, -0.004)], segs=6, M4=sw, sharp=FACET))
add(tube('steer_column', IRON, [(0.146, 0, 0.324), (0.200, 0, 0.286)], 0.010, N=6, sharp=FACET))

# wide bucket seat, short back (the chase camera looks over it at the driver)
add(rbox('seat_base', (0.220, 0.300, 0.052), SEAT, T(SEAT_X + 0.004, 0, 0.134), bevel=0.012, segs=1, sharp=FACET))
add(rbox('seat_pad', (0.165, 0.200, 0.012), SEAT_PAD, T(SEAT_X + 0.012, 0, 0.1635), bevel=0.005, segs=1, sharp=FACET))
seat_m = T(-0.252, 0, 0.222) @ R(-0.16, 'Y')
add(rbox('seat_back', (0.046, 0.300, 0.206), SEAT, seat_m, bevel=0.014, segs=1, sharp=FACET,
         taper=lambda v: V((v.x, v.y * (1.0 if v.z < 0 else 0.74), v.z))))
add(rbox('seat_back_pad', (0.012, 0.180, 0.110), SEAT_PAD, seat_m @ T(0.0245, 0, 0.004), bevel=0.005, segs=1, sharp=FACET,
         taper=lambda v: V((v.x, v.y * (1.0 if v.z < 0 else 0.80), v.z))))
for s in (-1, 1):
    add(rbox('seat_bolster', (0.200, 0.038, 0.078), SEAT, T(SEAT_X - 0.004, s * 0.150, 0.166) @ R(-0.08, 'Y'), bevel=0.012, segs=1, sharp=FACET,
             taper=lambda v: V((v.x, v.y, v.z * (0.55 if v.x > 0 and v.z > 0 else 1.0)))))

# ---------------------------------------------------------------- roll hoop ---
half = [(-0.300, 0.164, 0.286), (-0.305, 0.156, 0.404), (-0.308, 0.094, 0.4875)]
path = [(x, -y, z) for x, y, z in half] + [(x, y, z) for x, y, z in reversed(half)]
add(tube('roll_hoop', FRAME, path, 0.0320, N=6, ell=0.56, up=(1, 0, 0), sharp=FACET))
chull('hoop_base', [(-0.272, -0.186, 0.246), (-0.272, 0.186, 0.246), (-0.334, -0.186, 0.246), (-0.334, 0.186, 0.246),
                    (-0.278, -0.180, 0.294), (-0.278, 0.180, 0.294), (-0.328, -0.180, 0.294), (-0.328, 0.180, 0.294)], GRAPH)

# --------------------------------------------------- engine, low in the tail ---
add(rbox('engine_block', (0.070, 0.150, 0.100), IRON, T(-0.372, 0, 0.196), bevel=0.008, segs=1, sharp=FACET))
for i in range(5):
    add(rbox('engine_fin', (0.0055, 0.126, 0.026), STEEL, T(-0.346 - i * 0.013, 0, 0.255), bevel=0.0, segs=1, sharp=FACET))
for s in (-1, 1):
    add(lathe('engine_can', IRON, [(0.026, 0.0), (0.026, 0.050), (0.018, 0.058), (0, 0.058)], segs=8, M4=frame((-0.372, s * 0.080, 0.212), (0, s, 0)), sharp=FACET))

# ------------------------------------------------------------------- tail ---
chull('tail_bar', [(-0.410, -0.150, 0.268), (-0.410, 0.150, 0.268), (-0.414, -0.140, 0.322), (-0.414, 0.140, 0.322),
                   (-0.470, -0.150, 0.268), (-0.470, 0.150, 0.268), (-0.458, -0.140, 0.322), (-0.458, 0.140, 0.322)], GRAPH)
chull('tail_skid', [(-0.400, -0.245, 0.050), (-0.400, 0.245, 0.050), (-0.400, -0.245, 0.114), (-0.400, 0.245, 0.114),
                    (-0.470, -0.225, 0.062), (-0.470, 0.225, 0.062), (-0.480, -0.235, 0.114), (-0.480, 0.235, 0.114)], GRAPH)
chull('tail_panel', [(-0.440, -0.096, 0.112), (-0.440, 0.096, 0.112), (-0.440, -0.096, 0.214), (-0.440, 0.096, 0.214),
                     (-0.482, -0.086, 0.118), (-0.482, 0.086, 0.118), (-0.472, -0.086, 0.208), (-0.472, 0.086, 0.208)], PAINT)
for s in (-1, 1):
    chull('tail_post', sym([(-0.416, 0.096, 0.108), (-0.416, 0.136, 0.108), (-0.416, 0.100, 0.290), (-0.416, 0.150, 0.290),
                            (-0.472, 0.096, 0.108), (-0.472, 0.136, 0.108), (-0.462, 0.100, 0.290), (-0.462, 0.150, 0.290)], s), GRAPH, bevel=0.005)
    chull('tail_pod', sym([(-0.404, 0.136, 0.110), (-0.404, 0.136, 0.232), (-0.404, 0.268, 0.110), (-0.404, 0.268, 0.218),
                           (-0.488, 0.142, 0.116), (-0.488, 0.142, 0.226), (-0.456, 0.268, 0.120), (-0.456, 0.268, 0.210)], s), PAINT)
    lamp_bar((-0.4735, s * 0.204, 0.168), (-1, s * 0.254, 0.0), w=0.098, h=0.038)

body = join(P, 'herokart_body')


# ------------------------------------------------------------------- wheels ---
def build_wheel(name, spec):
    """right-hand wheel: axle on local X, outer face on +X. A slick with two
    grooves on a graphite five-spoke wheel with a red rim ring."""
    Rr, W = spec['R'], spec['W']; hw = W / 2
    A = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))
    parts = []
    prof = []

    def PT(r, a):
        prof.append((r * Rr, a * hw))
    PT(0.53, -0.80); PT(0.68, -0.98); PT(0.88, -0.96); PT(0.965, -0.84); PT(1.0, -0.66)
    for g in (-0.27, 0.27):
        PT(1.0, g - 0.085); PT(0.955, g - 0.05); PT(0.955, g + 0.05); PT(1.0, g + 0.085)
    PT(1.0, 0.66); PT(0.965, 0.84); PT(0.89, 0.955); PT(0.72, 1.0); PT(0.62, 0.975); PT(0.58, 0.90); PT(0.565, 0.78)
    segs = 28
    parts.append(lathe('tyre', RUBBER, prof, segs=segs, M4=A, sharp=30))
    # red rim ring, then the dark barrel behind the spokes
    parts.append(lathe('rim_ring', W_RED, [(0.570 * Rr, hw * 0.78), (0.592 * Rr, hw * 0.930), (0.580 * Rr, hw * 0.990), (0.535 * Rr, hw * 1.000), (0.508 * Rr, hw * 0.950), (0.500 * Rr, hw * 0.86)],
                       segs=segs, M4=A, sharp=45))
    parts.append(lathe('barrel', W_DARK, [(0.502 * Rr, hw * 0.87), (0.480 * Rr, hw * 0.50), (0.0, hw * 0.50)], segs=segs, M4=A, sharp=45))
    zf = hw * 0.84
    for k in range(5):
        Rs = A @ R(2 * pi * k / 5 + 0.3, 'Z')
        parts.append(rbox('spoke', (0.43 * Rr, 0.150 * Rr, 0.11 * Rr), W_SPOKE, Rs @ T(0.295 * Rr, 0, zf) @ R(0.10, 'Y'), bevel=0.004, segs=1, sharp=50,
                          taper=lambda v: V((v.x, v.y * (1.35 if v.x < 0 else 0.80), v.z))))
    parts.append(lathe('boss', W_SPOKE, [(0, zf + 0.085 * Rr), (0.150 * Rr, zf + 0.080 * Rr), (0.215 * Rr, zf + 0.030 * Rr), (0.225 * Rr, zf - 0.06 * Rr)], segs=15, M4=A, sharp=40))
    parts.append(lathe('nut', W_STEEL, [(0, zf + 0.150 * Rr), (0.070 * Rr, zf + 0.145 * Rr), (0.085 * Rr, zf + 0.080 * Rr)], segs=6, M4=A, sharp=30))
    parts.append(lathe('back', W_DARK, [(0.0, -hw * 0.60), (0.40 * Rr, -hw * 0.60), (0.60 * Rr, -hw * 0.80)], segs=16, M4=A, sharp=45))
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
print('SEAT_X (pack-glb --seat=)', SEAT_X - (mn.x + mx.x) / 2)

# ------------------------------------------------------------- bake + export ---
if not NOBAKE:
    unwrap([body, wf, wr])
    images = bake_atlas([[body], [wf], [wr]], dict(color=1024, orm=256, emit=256), samples=64, margins=[12, 3, 3])
    final = final_material('herokart_atlas', images, os.path.join(os.path.dirname(out_glb), '_bake'))
    for o in (body, wf, wr):
        assign_single(o, final)

for c in stand_ins:
    bpy.data.objects.remove(c)


def place_wheels():
    """hubs carry the axle direction (wheel X = the kart's right on all four,
    so the game's one spin sign rolls them all forward); left wheels are
    mirrored meshes that share the right wheels' texture space (nothing on
    the wheel reads one way round)."""
    root = empty('hero_kart_v2')
    body.parent = root
    out = [root, body]
    for src, spec, tag in ((wf, FW, 'front'), (wr, RW, 'rear')):
        src.location = (0, 0, 0); src.rotation_euler = (0, 0, 0)
        left = mirrored_copy(src, f'wheel_{tag}_l')
        for w, side in ((src, -1), (left, 1)):
            hub = empty(w.name.replace('wheel', 'hub'), root, (spec['x'], side * spec['y'], spec['R']), (0, 0, -pi / 2))
            w.parent = hub
            out += [hub, w]
    return root, out


root, objs = place_wheels()
# origin to the centre of the footprint. The nose STAYS on +X (see the header).
cx = (mn.x + mx.x) / 2
body.data.transform(Matrix.Translation((-cx, 0, 0)))
body.data.update()
for o in objs:
    if o.type == 'EMPTY' and o.parent is root:
        o.location = (o.location.x - cx, o.location.y, o.location.z)
bpy.context.view_layer.update()
meshes = [o for o in objs if o.type == 'MESH']
print('FINAL TRIS', tri_count(meshes), 'VERTS', sum(len(o.data.vertices) for o in meshes))
os.makedirs(os.path.dirname(out_glb), exist_ok=True)
if not NOBAKE:
    raw = os.path.join(os.path.dirname(out_glb), '_bake', os.path.basename(out_glb).replace('.glb', '.raw.glb'))
    export_glb(raw, objs, jpeg_quality=84)
    print('RAW GLB', raw, os.path.getsize(raw), 'bytes (pack it with pack-glb.mjs)')

if preview:
    studio.setup(res=(1400, 1050) if '--big' in argv else (800, 600))
    cam, lights = studio.add_rig()
    for view in studio.VIEWS:
        studio.aim(cam, lights, view)
        studio.render(f'{preview}-{view[0]}.png')
