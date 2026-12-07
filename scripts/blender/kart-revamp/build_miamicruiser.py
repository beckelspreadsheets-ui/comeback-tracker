# Miami Cruiser v2 ("Grips the neon"): an 80s Miami beach cruiser go-kart, low
# and wide. A slab-sided hot pink body with the wheels under arches cut into
# two long side pontoons, small tail fins with twin lamps, aqua coves on the
# flanks and through the fins, an aqua band down the hood and the rear deck,
# a striped sunset badge on the hood and another on the back of the seat, a
# split wrap-round windscreen in a chrome frame, chrome bumpers with
# over-riders, lake pipes, a luggage rack, a white tuck-and-roll seat and
# whitewall tyres on chrome moon caps. Built from nothing by script (no
# imported meshes, no external images).
#
#   blender -b -P build_miamicruiser.py -- out/miami-cruiser-v2.glb [--preview renders/wip] [--nobake]
#
# Kart frame while building: +X nose, +Y left, +Z up, length about 1.0. The
# file is flipped at the end so the nose is on -X, the facing the game has on
# record for this kart (KART_NOSE_YAW.miamicruiser), which makes it a drop-in
# for miami-cruiser.glb. Pack with `--seat=0.14 --join-rear`.
#
# Paint: the game recolours texels whose linear chroma is over about 0.1.
# Only the pink body (hull, pontoons, fins) takes it. The aqua accents are
# flagged protect=True so the kart stays two-tone under any racer wash or
# bought paint (unprotected they would turn into a darker shade of the body
# and the kart would lose the look that names it); the sunset badges, the
# glass and the lamps are protected too. Chrome, white, rubber and charcoal
# are grey and stay put anyway.
import bpy, sys, os, math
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
C_PINK = (1.00, 0.10, 0.30)
C_AQUA = (0.015, 0.70, 0.60)
C_AQUA_D = (0.008, 0.30, 0.27)
C_WHITE = (0.84, 0.83, 0.80)
C_INK = (0.030, 0.008, 0.020)
C_CHAR = (0.030, 0.030, 0.034)
C_NAVY = (0.012, 0.016, 0.060)
C_SUN_HI = (1.00, 0.72, 0.05)
C_SUN_MID = (1.00, 0.26, 0.03)
C_SUN_LO = (0.86, 0.03, 0.30)

FW = dict(R=0.116, W=0.130, x=0.292, y=0.335)
RW = dict(R=0.130, W=0.150, x=-0.285, y=0.337)
ARCH = 0.013           # gap between tyre and arch
PY, PHW = 0.286, 0.092  # pontoon centre line and half width
SILL = 0.068
FLANK = PY + PHW      # y of the slab side


def hull_pattern(t, c):
    x, y, z = objcoord(t)
    top = smooth(t, normal_z(t), 0.5, 0.72)
    lines = None
    for gx in (0.2180, -0.2640):          # hood and boot shut lines
        g = band(t, x, gx - 0.0020, gx + 0.0020, soft=0.001)
        lines = g if lines is None else mth(t, 'MAXIMUM', lines, g)
    return mixc(t, mth(t, 'MULTIPLY', lines, 0.8), c, C_INK)


def pontoon_pattern(t, c):
    x, y, z = objcoord(t)
    top = smooth(t, normal_z(t), 0.5, 0.72)
    flank = mth(t, 'SUBTRACT', 1.0, top)
    # door cuts on the flanks, a white coach line just under the shoulder
    lines = None
    for gx in (0.1560, -0.1420):
        g = mth(t, 'MULTIPLY', band(t, x, gx - 0.0020, gx + 0.0020, soft=0.001), flank)
        lines = g if lines is None else mth(t, 'MAXIMUM', lines, g)
    c = mixc(t, mth(t, 'MULTIPLY', lines, 0.8), c, C_INK)
    # charcoal rocker under a white coach line: the slab reads lower
    c = mixc(t, mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', 1.0, smooth(t, z, 0.0985, 0.1015)), flank), c, C_CHAR)
    return mixc(t, mth(t, 'MULTIPLY', band(t, z, 0.1040, 0.1105, soft=0.001), flank), c, C_WHITE)


def chrome_pattern(t, c):
    # toon chrome: bright sky above, a dark horizon band, grey ground below
    nz = normal_z(t)
    c = mixc(t, smooth(t, nz, -0.50, -0.22), (0.26, 0.26, 0.275), (0.045, 0.047, 0.055))
    return mixc(t, smooth(t, nz, 0.00, 0.14), c, (0.66, 0.68, 0.72))


def tyre_pattern(t, c):
    # fine slanted sipes round the tread (wheel axle = local X)
    x, y, z = objcoord(t)
    g = nd(t, 'ShaderNodeNewGeometry')
    tc = nd(t, 'ShaderNodeVectorTransform', vector_type='NORMAL', convert_from='WORLD', convert_to='OBJECT')
    t.links.new(g.outputs['Normal'], tc.inputs[0])
    sep = nd(t, 'ShaderNodeSeparateXYZ'); t.links.new(tc.outputs[0], sep.inputs[0])
    tread = mth(t, 'SUBTRACT', 1.0, smooth(t, mth(t, 'ABSOLUTE', sep.outputs[0]), 0.55, 0.8))
    ang = mth(t, 'ARCTAN2', z, y)
    v = mth(t, 'ADD', mth(t, 'MULTIPLY', ang, 26 / (2 * pi)), mth(t, 'MULTIPLY', mth(t, 'ABSOLUTE', x), 9.0))
    bar = mth(t, 'LESS_THAN', mth(t, 'FRACT', v), 0.22)
    edge = smooth(t, mth(t, 'ABSOLUTE', x), 0.010, 0.018)
    return mixc(t, mth(t, 'MULTIPLY', mth(t, 'MULTIPLY', bar, tread), mth(t, 'MULTIPLY', edge, 0.7)), c, (0.006, 0.006, 0.008))


def sunset(C, U, Rs):
    """80s sun on a disc centred C: yellow at the top (direction U) through
    orange to magenta, the lower half cut by navy bars that widen downward"""
    def pattern(t, c):
        x, y, z = objcoord(t)
        u = mth(t, 'ADD', mth(t, 'ADD', mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', x, C[0]), U[0] / Rs),
                              mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', y, C[1]), U[1] / Rs)),
                mth(t, 'MULTIPLY', mth(t, 'SUBTRACT', z, C[2]), U[2] / Rs))
        c = mixc(t, smooth(t, u, -0.95, -0.05), C_SUN_LO, C_SUN_MID)
        c = mixc(t, smooth(t, u, -0.05, 0.85), c, C_SUN_HI)
        bars = None
        for lo, hi in ((-0.16, -0.07), (-0.42, -0.29), (-0.70, -0.54), (-1.2, -0.82)):
            b = band(t, u, lo, hi, soft=0.012)
            bars = b if bars is None else mth(t, 'MAXIMUM', bars, b)
        return mixc(t, bars, c, C_NAVY)
    return pattern


PAINT_HULL = mat('paint_hull', C_PINK, rough=0.3, pattern=hull_pattern, edge=0.45)
PAINT_PONT = mat('paint_pontoon', C_PINK, rough=0.3, pattern=pontoon_pattern, edge=0.45)
PAINT = mat('paint', C_PINK, rough=0.3, edge=0.45)
AQUA = mat('aqua', C_AQUA, rough=0.34, edge=0.4, protect=True)
AQUA_D = mat('aqua_dark', C_AQUA_D, rough=0.4, edge=0.3, protect=True)
WHITE = mat('white', C_WHITE, rough=0.5, edge=0.3, ao_floor=0.5)
SEAT = mat('seat', (0.80, 0.79, 0.76), rough=0.7, edge=0.25, ao_floor=0.42)
CHAR = mat('charcoal', C_CHAR, rough=0.5, edge=0.5)
DARK = mat('dark', (0.016, 0.016, 0.018), rough=0.5)
IRON = mat('iron', (0.085, 0.085, 0.090), rough=0.45, metal=0.5, edge=0.6)
# metal kept low: the setup stage has no reflections to light a true metal
CHROME = mat('chrome', (0.60, 0.62, 0.66), rough=0.22, metal=0.4, edge=0.5, pattern=chrome_pattern, ao_floor=0.45)
# thin trim strips: plain bright metal (the horizon band turns to beads on a
# tube a few texels wide)
TRIM = mat('trim', (0.56, 0.58, 0.62), rough=0.25, metal=0.4, edge=0.7, ao_floor=0.55)
GLASS = mat('glass', (0.10, 0.20, 0.24), rough=0.06, edge=0.5, ao_floor=0.7, protect=True)
NAVY = mat('navy', C_NAVY, rough=0.4, edge=0.3, protect=True)
LAMP_F = mat('lamp_front', (1.0, 0.95, 0.85), rough=0.2, emit=(1.0, 0.92, 0.78), emit_strength=1.0)
# painted, not emissive: the bake turns an emissive red pale pink
LAMP_R = mat('lamp_rear', (0.85, 0.035, 0.03), rough=0.2, ao_floor=0.75, edge=0.6, protect=True)
# wheel materials: no top light, the wheel turns
RUBBER = mat('rubber', (0.034, 0.034, 0.036), rough=0.9, toplight=False, ao_floor=0.45, edge=0.4, pattern=tyre_pattern)
W_WHITE = mat('whitewall', (0.86, 0.85, 0.82), rough=0.6, toplight=False, ao_floor=0.62, edge=0.2)
W_DARK = mat('wheel_dark', (0.030, 0.030, 0.034), rough=0.5, toplight=False)
W_AQUA = mat('wheel_aqua', C_AQUA, rough=0.34, toplight=False, ao_floor=0.6, protect=True)

P = []


def add(o):
    P.append(o); return o


# ------------------------------------------------------------------- hull ---
HULL = [  # x, half width, top, bottom, exponent
    (0.488, 0.150, 0.218, 0.112, 4.0),
    (0.478, 0.180, 0.242, 0.088, 4.5),
    (0.450, 0.192, 0.254, 0.072, 5.0),
    (0.330, 0.197, 0.270, 0.060, 5.0),
    (0.222, 0.198, 0.282, 0.056, 5.0),
    (0.185, 0.198, 0.285, 0.056, 5.0),
    (0.135, 0.198, 0.254, 0.056, 5.0),
    (-0.100, 0.198, 0.250, 0.056, 5.0),
    (-0.215, 0.198, 0.254, 0.056, 5.0),
    (-0.262, 0.198, 0.294, 0.058, 5.0),
    (-0.300, 0.198, 0.302, 0.060, 5.0),
    (-0.420, 0.196, 0.298, 0.066, 5.0),
    (-0.468, 0.190, 0.282, 0.080, 4.4),
    (-0.484, 0.168, 0.258, 0.100, 3.6),
]
PT_TOP = [(0.50, 0.250), (0.45, 0.264), (0.30, 0.284), (0.18, 0.284), (0.0, 0.274), (-0.15, 0.282), (-0.285, 0.314), (-0.40, 0.322), (-0.47, 0.320), (-0.51, 0.312)]


def interp(table, x):
    for a, b in zip(table, table[1:]):
        if b[0] <= x <= a[0]:
            return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
    return table[0][1] if x > table[0][0] else table[-1][1]


def ptop(x):
    return interp(PT_TOP, x)


def hull_at(x):
    """(half width, top, slope of the top, bottom) of the hull at x"""
    for a, b in zip(HULL, HULL[1:]):
        if b[0] <= x <= a[0]:
            f = (x - a[0]) / (b[0] - a[0])
            return a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, (b[2] - a[2]) / (b[0] - a[0]), a[3] + (b[3] - a[3]) * f
    return 0.15, 0.2, 0.0, 0.05


add(xloft('hull', PAINT_HULL, HULL, N=20, sub=1, sharp=60))
add(rbox('floor', (0.84, 0.30, 0.022), DARK, T(0.0, 0, 0.047), bevel=0.008, segs=1, sharp=50))


# --------------------------------------------------------------- pontoons ---
def pontoon(s):
    """one long side body: flat shoulder, slab flank, a wheel arch cut into
    its underside at each axle"""
    secs = [(0.492, PHW - 0.026, ptop(0.492) - 0.010, 0.128, 3.8), (0.484, PHW - 0.007, ptop(0.484) - 0.003, 0.108, 4.2), (0.466, PHW, ptop(0.466), 0.092, 4.5)]

    def arch(spec, sill_front, sill_rear):
        Ra = spec['R'] + ARCH
        secs.append((spec['x'] + Ra + 0.007, PHW, ptop(spec['x'] + Ra + 0.007), sill_front, 4.5))
        for k in range(13):
            a = math.radians(180 * k / 12)
            x = spec['x'] + Ra * math.cos(a)
            lift = spec['R'] + Ra * math.sin(a)
            if k in (0, 12):
                lift = spec['R'] * 0.80
            secs.append((x, PHW, ptop(x), lift, 4.5))
        secs.append((spec['x'] - Ra - 0.007, PHW, ptop(spec['x'] - Ra - 0.007), sill_rear, 4.5))
    arch(FW, 0.092, SILL)
    secs.append((0.0, PHW, ptop(0.0), SILL, 4.5))
    arch(RW, SILL, 0.094)
    secs += [(-0.474, PHW, ptop(-0.474), 0.100, 4.5), (-0.494, PHW - 0.007, ptop(-0.494) - 0.004, 0.122, 4.2), (-0.503, PHW - 0.026, ptop(-0.503) - 0.022, 0.148, 3.8)]
    # the shoulder is the same tight round at every station (only the
    # underside moves), so the top and the flank shade as one clean surface
    SH = 0.030
    rings = [sup_ring((x, s * PY, top - SH), (0, 1, 0), (0, 0, 1), hw, SH, e=ex, N=24, b_low=top - SH - bot) for x, hw, top, bot, ex in secs]
    v, f = loft(rings)
    return make_obj('pontoon', v, f, PAINT_PONT, sharp=50)


def cove(s):
    """the aqua flash on the flank: straight along the top, its lower edge
    sweeping up to a point at the rear arch"""
    lower = [(0.136, 0.122), (0.080, 0.125), (0.020, 0.138), (-0.040, 0.160), (-0.090, 0.192), (-0.124, 0.224)]
    upper = [(-0.124, 0.236), (0.136, 0.236)]
    poly = lower + upper
    n = len(poly)
    y0, y1 = s * (FLANK - 0.010), s * (FLANK + 0.0048)
    verts = [V((x, y0, z)) for x, z in poly] + [V((x, y1, z)) for x, z in poly]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    add(make_obj('cove', verts, faces, AQUA, sharp=40))
    yt = s * (FLANK + 0.0065)
    add(tube('cove_trim', TRIM, [(x, yt, z - 0.001) for x, z in lower], 0.0062, N=6, round_ends=True, sharp=70))
    add(tube('cove_trim', TRIM, [(0.150, yt, 0.2385), (-0.136, yt, 0.2385)], 0.0062, N=6, round_ends=True, sharp=70))
    # three chrome gills at the front of the flash
    for i in range(3):
        add(rbox('gill', (0.010, 0.006, 0.044), TRIM, T(0.112 - i * 0.024, s * (FLANK + 0.006), 0.190) @ R(0.30, 'Y'), bevel=0.002, segs=1, sharp=50))


for s in (-1, 1):
    add(pontoon(s))
    cove(s)
    # lake pipe along the sill
    yp = s * (FLANK + 0.010)
    pts = [(0.150, yp - s * 0.016, 0.090), (0.128, yp, 0.080), (-0.085, yp, 0.080), (-0.128, yp, 0.080)]
    add(tube('lake_pipe', CHROME, pts, [0.013, 0.015, 0.015, 0.019], N=8, sharp=70))
    add(lathe('lake_bore', DARK, [(0, 0.0), (0.0145, 0.0)], segs=8, M4=frame((-0.1285, yp, 0.080), (-1, 0, 0)), sharp=60, recalc=False))

# -------------------------------------------- centre band and sunset badges ---
BAND = 0.080


def band_strip(name, material, x0, x1, hw, lift, yc=0.0, n=7):
    xs = sorted({x0, x1} | {h[0] for h in HULL if x1 < h[0] < x0}, reverse=True)
    secs = []
    for x in xs:
        top = hull_at(x)[1] + lift
        secs.append((x, hw, top, top - 0.014, 7.0, yc))
    return add(xloft(name, material, secs, N=12, sub=0, sharp=40))


def badge(tag, C, n, up, Rs=0.066):
    """a sunset disc in a chrome ring, lying on the plane through C with
    normal n; `up` is where the top of the sun points"""
    M = frame(C, n, (0, 1, 0))
    add(lathe('badge_ring', CHROME, [(Rs * 1.21, 0.0), (Rs * 1.21, 0.0075), (Rs * 1.14, 0.0105), (Rs * 1.03, 0.0105), (Rs, 0.0075)], segs=28, M4=M, sharp=45))
    sun = mat(f'sun_{tag}', C_SUN_MID, rough=0.4, ao_floor=0.85, edge=0.0, protect=True, pattern=sunset(C, up, Rs))
    add(lathe('badge_sun', sun, [(Rs, 0.0075), (0, 0.0075)], segs=28, M4=M, sharp=45))


for x0, x1 in ((0.462, 0.226), (-0.272, -0.462)):
    band_strip('band', AQUA, x0, x1, BAND, 0.0030)
    for s in (-1, 1):
        band_strip('band_pin', WHITE, x0, x1, 0.0055, 0.0045, yc=s * (BAND + 0.0085))
# hood badge, read from the front (the second sun stands on the back of the
# seat, where the chase camera looks: flat on the deck it was a sliver)
hw, top, slope, bot = hull_at(0.345)
badge('hood', (0.345, 0, top), V((-slope, 0, 1)).normalized(), (-1, 0, 0))
# boot: a chrome luggage rack over the band
for s in (-1, 1):
    add(tube('rack_rail', TRIM, [(-0.312, s * 0.062, 0.3060), (-0.322, s * 0.062, 0.3150), (-0.428, s * 0.062, 0.3130), (-0.438, s * 0.062, 0.3030)], 0.0065, N=6, sharp=70))
for x in (-0.345, -0.375, -0.405):
    add(tube('rack_bar', TRIM, [(x, -0.070, 0.3145), (x, 0.070, 0.3145)], 0.0055, N=6, round_ends=True, sharp=70))

# ------------------------------------------------------------ nose, grille ---
GX = 0.4885
ring = sup_ring((GX + 0.003, 0, 0.164), (0, 1, 0), (0, 0, 1), 0.122, 0.036, e=4.0, N=16)
add(make_obj('grille_face', ring, [tuple(range(16))], DARK, sharp=60, recalc=False))
shell = sup_ring((GX + 0.002, 0, 0.164), (0, 1, 0), (0, 0, 1), 0.126, 0.040, e=4.0, N=24)
add(tube('grille_shell', CHROME, shell, 0.0075, N=6, closed=True, up=(1, 0, 0), sharp=70))
for i in range(3):
    add(rbox('grille_bar', (0.007, 0.236, 0.0085), TRIM, T(GX + 0.007, 0, 0.144 + i * 0.020), bevel=0.0, segs=1, sharp=50))
for i in range(7):
    add(rbox('grille_tooth', (0.0085, 0.008, 0.066), TRIM, T(GX + 0.0075, (i - 3) * 0.034, 0.164), bevel=0.0, segs=1, sharp=50))
add(lathe('hood_spear', CHROME, [(0, 0.030), (0.006, 0.020), (0.0095, 0.0), (0.008, -0.022), (0, -0.030)], segs=8, M4=frame((0.462, 0, 0.262), (1, 0, 0.12)), sharp=50))
for s in (-1, 1):
    m4 = frame((0.4900, s * PY, 0.190), (1.0, 0.0, 0.0))
    add(lathe('lamp_bezel', CHROME, [(0.046, -0.010), (0.046, 0.010), (0.042, 0.015), (0.036, 0.015)], segs=18, M4=m4, sharp=45))
    add(lathe('lamp_f', LAMP_F, [(0.036, 0.013), (0.027, 0.019), (0.013, 0.0225), (0, 0.023)], segs=18, M4=m4, sharp=60))
# full-width chrome bumper with two over-riders
add(rbox('bumper_f', (0.036, 0.790, 0.042), CHROME, T(0.4990, 0, 0.096), bevel=0.013, segs=2, sharp=50,
         taper=lambda v: V((v.x - (0.030 if abs(v.y) > 0.3 else 0.0), v.y, v.z))))
for s in (-1, 1):
    add(lathe('over_rider', CHROME, [(0, 0.040), (0.010, 0.034), (0.019, 0.018), (0.022, 0.0), (0.022, -0.02)], segs=10, M4=frame((0.494, s * 0.118, 0.100), (1, 0, 0.1)), sharp=50))
    add(rbox('bumper_arm', (0.050, 0.020, 0.022), IRON, T(0.470, s * 0.118, 0.094), bevel=0.0, segs=1, sharp=50))

# ------------------------------------------------------------------- axles ---
yi = FW['y'] - FW['W'] / 2 + 0.012
add(tube('axle_f', IRON, [(FW['x'], -yi, FW['R']), (FW['x'], yi, FW['R'])], 0.014, N=8, sharp=70))
yr = RW['y'] - RW['W'] / 2 + 0.012
add(tube('axle_r', IRON, [(RW['x'], -yr, RW['R']), (RW['x'], yr, RW['R'])], 0.017, N=8, sharp=70))

# ------------------------------------------------------------------ cockpit ---
path = []
for k in range(26):
    th = 2 * pi * k / 26
    x = -0.050 + 0.218 * sgnpow(math.cos(th), 2 / 4.2)
    y = 0.160 * sgnpow(math.sin(th), 2 / 4.2)
    z = 0.262 + 0.030 * max(0.0, math.cos(th)) ** 2 + 0.040 * max(0.0, -math.cos(th)) ** 2
    path.append((x, y, z))
add(tube('coaming', WHITE, path, 0.020, N=8, closed=True, up=(0, 0, 1), ell=1.35, sharp=70))
ring = sup_ring((-0.050, 0, 0.2600), (1, 0, 0), (0, 1, 0), 0.212, 0.153, e=4.0, N=24)
add(make_obj('cockpit_floor', ring, [tuple(range(24))], DARK, sharp=60, recalc=False))
add(rbox('seat_base', (0.175, 0.230, 0.034), SEAT, T(-0.150, 0, 0.262), bevel=0.013, sharp=50))
for i in range(5):
    add(rbox('seat_roll', (0.150, 0.034, 0.014), SEAT, T(-0.146, (i - 2) * 0.042, 0.280), bevel=0.006, segs=1, sharp=50))
seat_m = T(-0.262, 0, 0.338) @ R(-0.17, 'Y')
add(rbox('seat_back', (0.054, 0.280, 0.156), SEAT, seat_m, bevel=0.018, sharp=50,
         taper=lambda v: V((v.x, v.y * (1.0 if v.z < 0 else 0.86), v.z))))
for i in range(5):
    add(rbox('seat_pleat', (0.014, 0.036, 0.112), SEAT, seat_m @ T(0.026, (i - 2) * 0.044, -0.006), bevel=0.006, segs=1, sharp=50))
add(rbox('seat_piping', (0.060, 0.215, 0.014), AQUA, seat_m @ T(0, 0, 0.074), bevel=0.005, segs=1, sharp=50))
# the back of the seat faces the chase camera: an aqua panel in a chrome strip
add(rbox('seat_rear_panel', (0.010, 0.226, 0.112), AQUA, seat_m @ T(-0.028, 0, -0.004), bevel=0.004, segs=1, sharp=50))
rot = seat_m.to_3x3()
badge('seat', tuple(seat_m @ V((-0.033, 0, 0.016))), rot @ V((-1, 0, 0)), tuple(rot @ V((0, 0, 1))), Rs=0.040)
for s in (-1, 1):
    add(rbox('seat_bolster', (0.10, 0.03, 0.07), SEAT, T(-0.205, s * 0.126, 0.292) @ R(-0.12, 'Y'), bevel=0.012, sharp=50))
# dash and steering wheel
add(rbox('dash', (0.034, 0.236, 0.034), AQUA, T(0.166, 0, 0.296) @ R(-0.25, 'Y'), bevel=0.012, segs=2, sharp=50))
sw = T(0.108, 0, 0.330) @ R(-1.08, 'Y')
add(torus('steer_ring', WHITE, 0.052, 0.0105, M4=sw, segs=18, rsegs=6))
for k in range(3):
    add(rbox('steer_spoke', (0.052, 0.0115, 0.006), TRIM, sw @ R(2 * pi * k / 3 + pi, 'Z') @ T(0.026, 0, 0), bevel=0.002, segs=1, sharp=50))
add(lathe('steer_hub', AQUA, [(0, 0.010), (0.012, 0.009), (0.017, 0.004), (0.017, -0.004)], segs=12, M4=sw, sharp=40))
add(tube('steer_column', IRON, [(0.111, 0, 0.327), (0.180, 0, 0.292)], 0.008, N=6))

# ------------------------------------------------- split wrap-round screen ---
SC, SR, SH, RAKE = 0.045, 0.178, 0.100, 0.046


def screen_pt(a, f, thick=0.0):
    """a: degrees round the cowl, f: 0 at the foot, 1 at the top rail"""
    r = SR - f * 0.012 + thick
    x = SC + r * math.cos(math.radians(a)) - f * RAKE
    base = hull_at(max(min(SC + SR * math.cos(math.radians(a)), 0.222), 0.136))[1]
    base = max(base, 0.276) - 0.004 * (abs(a) / 62.0) ** 2
    return V((x, r * math.sin(math.radians(a)), base + f * SH * (1.0 - 0.16 * (abs(a) / 62.0) ** 2)))


AS = list(range(-62, 63, 124 // 12))
for a0, a1 in ((-62, -2), (2, 62)):
    rings = []
    for k in range(9):
        a = a0 + (a1 - a0) * k / 8
        rings.append([screen_pt(a, 0.0, 0.003), screen_pt(a, 1.0, 0.003), screen_pt(a, 1.0, -0.003), screen_pt(a, 0.0, -0.003)])
    v, f = loft(rings)
    add(make_obj('screen_glass', v, f, GLASS, sharp=40))
arc = [a for a in range(-62, 63, 124 // 16)] + [62]
arc = sorted(set(arc))
add(tube('screen_rail', TRIM, [screen_pt(a, 1.0) for a in arc], 0.0085, N=6, round_ends=True, up=(0, 0, 1), sharp=70))
add(tube('screen_foot', TRIM, [screen_pt(a, 0.0) for a in arc], 0.0075, N=6, round_ends=True, up=(0, 0, 1), sharp=70))
for a in (-62, 0, 62):
    add(tube('screen_post', TRIM, [screen_pt(a, 0.0), screen_pt(a, 1.0)], 0.0075 if a else 0.006, N=6, sharp=70))

# ------------------------------------------------------------ fins, lamps ---
for s in (-1, 1):
    fy = s * (FLANK - 0.050)
    fin = [(-0.130, 0.008, ptop(-0.130) + 0.002, ptop(-0.130) - 0.012, 4.0, fy),
           (-0.230, 0.013, ptop(-0.230) + 0.026, ptop(-0.230) - 0.012, 4.0, fy),
           (-0.330, 0.016, ptop(-0.330) + 0.060, ptop(-0.330) - 0.012, 4.0, fy),
           (-0.420, 0.017, ptop(-0.420) + 0.092, ptop(-0.420) - 0.012, 4.0, fy),
           (-0.478, 0.017, 0.428, ptop(-0.478) - 0.012, 4.0, fy),
           (-0.502, 0.015, 0.432, 0.292, 4.0, fy),
           (-0.512, 0.010, 0.430, 0.330, 3.0, fy)]
    add(xloft('fin', PAINT, fin, N=12, sub=1, sharp=60))
    # aqua flash through the fin, proud of both faces
    poly = [(-0.292, 0.3260), (-0.476, 0.3400), (-0.476, 0.4040), (-0.420, 0.3900), (-0.345, 0.3560)]
    n = len(poly)
    verts = [V((x, fy - 0.0185, z)) for x, z in poly] + [V((x, fy + 0.0185, z)) for x, z in poly]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    add(make_obj('fin_flash', verts, faces, AQUA, sharp=40))
    add(tube('fin_trim', TRIM, [(sec[0], fy, sec[2] + 0.001) for sec in fin[:-1]] + [(-0.5135, fy, 0.4285)], 0.0068, N=6, round_ends=True, sharp=70))
    # twin lamps a side: a red capsule down the fin's trailing edge, a round one on the tail
    add(tube('fin_lamp', LAMP_R, [(-0.5135, fy, 0.346), (-0.5165, fy, 0.404)], 0.0125, N=8, round_ends=True, sharp=70))
    m4 = frame((-0.5020, s * PY, 0.214), (-1, 0, 0))
    add(lathe('lamp_r_bezel', CHROME, [(0.041, -0.010), (0.041, 0.008), (0.037, 0.012), (0.031, 0.012)], segs=16, M4=m4, sharp=45))
    add(lathe('lamp_r', LAMP_R, [(0.031, 0.010), (0.022, 0.016), (0.010, 0.019), (0, 0.0195)], segs=16, M4=m4, sharp=60))
    # chrome exhaust tips under the tail
    add(tube('exhaust', CHROME, [(-0.440, s * 0.085, 0.092), (-0.512, s * 0.085, 0.092)], 0.0165, N=10, sharp=70))
    add(lathe('exhaust_bore', DARK, [(0, 0.0), (0.0125, 0.0)], segs=10, M4=frame((-0.5125, s * 0.085, 0.092), (-1, 0, 0)), sharp=60, recalc=False))

# ----------------------------------------------------------------- tail ---
TX = -0.4850
add(rbox('tail_panel', (0.012, 0.300, 0.076), AQUA, T(TX, 0, 0.202), bevel=0.005, segs=1, sharp=50))
shell = sup_ring((TX - 0.006, 0, 0.202), (0, 1, 0), (0, 0, 1), 0.150, 0.038, e=5.0, N=20)
add(tube('tail_shell', CHROME, shell, 0.0065, N=6, closed=True, up=(1, 0, 0), sharp=70))
add(rbox('plate', (0.006, 0.100, 0.044), WHITE, T(TX - 0.008, 0, 0.202), bevel=0.002, segs=1, sharp=50))
for i in range(3):
    for s in (-1, 1):
        add(rbox('tail_rib', (0.006, 0.070, 0.0075), TRIM, T(TX - 0.0075, s * 0.098, 0.184 + i * 0.018), bevel=0.0, segs=1, sharp=50))
add(rbox('bumper_r', (0.034, 0.780, 0.040), CHROME, T(-0.4975, 0, 0.110), bevel=0.012, segs=2, sharp=50,
         taper=lambda v: V((v.x + (0.026 if abs(v.y) > 0.3 else 0.0), v.y, v.z))))
add(rbox('chassis_r', (0.150, 0.300, 0.050), DARK, T(-0.400, 0, 0.092), bevel=0.012, segs=1, sharp=50))

body = join(P, 'miamicruiser_body')


# ------------------------------------------------------------------- wheels ---
def build_wheel(name, spec):
    """right-hand wheel: axle on local X, outer face on +X. A whitewall tyre
    on a chrome moon cap with ring grooves, a three-blade spinner and an
    aqua centre."""
    Rr, W = spec['R'], spec['W']; hw = W / 2
    A = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))
    parts = []
    prof = []

    def PT(r, a):
        prof.append((r * Rr, a * hw))
    PT(0.62, -0.80); PT(0.74, -0.98); PT(0.90, -0.96); PT(0.972, -0.83); PT(1.0, -0.64)
    for g in (-0.27, 0.27):
        PT(1.0, g - 0.085); PT(0.955, g - 0.05); PT(0.955, g + 0.05); PT(1.0, g + 0.085)
    PT(1.0, 0.64); PT(0.972, 0.83); PT(0.91, 0.955); PT(0.80, 1.0); PT(0.70, 0.975); PT(0.64, 0.86); PT(0.62, 0.74)
    segs = 28
    parts.append(lathe('tyre', RUBBER, prof, segs=segs, M4=A, sharp=30))
    parts.append(lathe('whitewall', W_WHITE, [(0.672 * Rr, hw * 0.955), (0.690 * Rr, hw * 1.008), (0.780 * Rr, hw * 1.030), (0.842 * Rr, hw * 1.012), (0.856 * Rr, hw * 0.975)],
                       segs=segs, M4=A, sharp=50))

    def cap_pattern(t, c):
        x, y, z = objcoord(t)
        r = mth(t, 'SQRT', mth(t, 'ADD', mth(t, 'MULTIPLY', y, y), mth(t, 'MULTIPLY', z, z)))
        # brushed dish: brighter toward the rim, two dark ring grooves
        c = mixc(t, smooth(t, r, 0.18 * Rr, 0.62 * Rr), (0.30, 0.31, 0.34), (0.62, 0.64, 0.68))
        c = mixc(t, band(t, r, 0.415 * Rr, 0.455 * Rr, soft=0.0012), c, (0.10, 0.10, 0.115))
        return mixc(t, band(t, r, 0.555 * Rr, 0.585 * Rr, soft=0.0012), c, (0.16, 0.16, 0.18))
    w_chrome = mat(f'{name}_chrome', (0.62, 0.64, 0.67), rough=0.25, metal=0.4, toplight=False, edge=0.6, ao_floor=0.55, pattern=cap_pattern)
    w_bright = mat(f'{name}_bright', (0.70, 0.72, 0.76), rough=0.25, metal=0.4, toplight=False, edge=0.6, ao_floor=0.6)
    parts.append(lathe('rim', w_chrome, [(0.625 * Rr, hw * 0.74), (0.645 * Rr, hw * 0.86), (0.665 * Rr, hw * 0.955), (0.640 * Rr, hw * 0.985), (0.600 * Rr, hw * 0.95),
                                         (0.560 * Rr, hw * 0.88), (0.500 * Rr, hw * 0.925), (0.360 * Rr, hw * 0.965), (0.200 * Rr, hw * 0.985), (0.0, hw * 0.985)], segs=segs, M4=A, sharp=45))
    zf = hw * 0.985
    for k in range(3):
        Rs = A @ R(2 * pi * k / 3 + 0.5, 'Z')
        parts.append(rbox('spinner', (0.34 * Rr, 0.105 * Rr, 0.050 * Rr), w_bright, Rs @ T(0.215 * Rr, 0, zf + 0.020 * Rr), bevel=0.004, segs=1, sharp=50,
                          taper=lambda v: V((v.x, v.y * (1.25 if v.x < 0 else 0.45), v.z))))
    parts.append(lathe('cap', W_AQUA, [(0, zf + 0.085 * Rr), (0.085 * Rr, zf + 0.078 * Rr), (0.125 * Rr, zf + 0.045 * Rr), (0.13 * Rr, zf)], segs=12, M4=A, sharp=40))
    parts.append(lathe('back', W_DARK, [(0.0, -hw * 0.60), (0.40 * Rr, -hw * 0.60), (0.62 * Rr, -hw * 0.78)], segs=16, M4=A, sharp=45))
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
    # the wheels are baked after the body; a 12 px margin would carry the
    # whitewalls over body islands, 3 px stays inside the unwrap gap
    images = bake_atlas([[body], [wf], [wr]], dict(color=1024, orm=256, emit=256), samples=24, margins=[12, 3, 3])
    final = final_material('miamicruiser_atlas', images, os.path.join(os.path.dirname(out_glb), '_bake'))
    for o in (body, wf, wr):
        assign_single(o, final)


for c in stand_ins:
    bpy.data.objects.remove(c)


def place_wheels():
    """hubs carry the axle direction (wheel X = the kart's right on all four,
    so the game's one spin sign rolls them all forward); left wheels are
    mirrored meshes that share the right wheels' texture space (nothing on
    the wheel reads one way round)."""
    root = empty('miami_cruiser_v2')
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
# nose to -X: turn the body's own data and the hubs, leave no rotated root
body.data.transform(Matrix.Rotation(pi, 4, 'Z'))
body.data.update()
for o in objs:
    if o.type == 'EMPTY' and o.parent is root:
        o.location = (-o.location.x, -o.location.y, o.location.z)
        o.rotation_euler = (0, 0, pi / 2)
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
    root.rotation_euler = (0, 0, pi)   # studio wants the nose on +X
    for view in studio.VIEWS:
        studio.aim(cam, lights, view)
        studio.render(f'{preview}-{view[0]}.png')
