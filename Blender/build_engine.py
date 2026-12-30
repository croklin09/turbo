"""Construye el motor GM L3T 1.3 Turbo (3 cilindros) como geometria parametrica.

Uso (Blender 4.2+ o modulo bpy):
    blender --background --python Blender/build_engine.py
    python Blender/build_engine.py

Lee Ref/parametros.json, genera Blender/motor_L3T.blend y Scene/models/motor_L3T.glb.
Ejes: X = cigueñal (-X distribucion, +X volante), -Y admision, +Y escape, Z vertical.
"""
import json
import math
import os

import bpy  # debe importarse antes que bmesh
import bmesh
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
with open(os.path.join(ROOT, "Ref", "parametros.json"), encoding="utf-8") as fh:
    PRM = json.load(fh)

MM = 0.001
BORE = PRM["confirmado"]["diametro_mm"] * MM
STROKE = PRM["confirmado"]["carrera_mm"] * MM
A = PRM["asumido_para_modelado"]
S = A["distancia_entre_cilindros_mm"] * MM
L = A["longitud_biela_mm"] * MM
COMP = A["altura_compresion_piston_mm"] * MM
R_MAIN = A["radio_munon_bancada_mm"] * MM
R_PIN = A["radio_munon_biela_mm"] * MM
BLOCK_LEN = A["largo_bloque_mm"] * MM
R = STROKE / 2
DECK = R + L + COMP
HALF = BLOCK_LEN / 2

CYL_X = [-S, 0.0, S]
ORDER = PRM["no_confirmado"]["orden_encendido"]
# fase del munon: el cilindro que enciende k-esimo llega a PMS a theta = k*240 grados
PHASE = [0.0, 0.0, 0.0]
for k, cyl in enumerate(ORDER):
    PHASE[cyl - 1] = -k * 2 * math.pi / 3

N_STEPS = 144  # 720 grados en pasos de 5
FPS = 24

MATS = {
    "aluminio": ((0.78, 0.79, 0.80), 1.0, 0.45),
    "aluminio_oscuro": ((0.42, 0.43, 0.45), 1.0, 0.5),
    "acero": ((0.60, 0.61, 0.63), 1.0, 0.32),
    "acero_pulido": ((0.88, 0.88, 0.89), 1.0, 0.14),
    "fundicion": ((0.22, 0.19, 0.17), 1.0, 0.7),
    "inox_escape": ((0.58, 0.52, 0.44), 1.0, 0.38),
    "plastico_negro": ((0.03, 0.03, 0.035), 0.0, 0.5),
    "goma": ((0.015, 0.015, 0.015), 0.0, 0.9),
    "filtro": ((0.04, 0.14, 0.45), 0.2, 0.4),
    "rojo": ((0.6, 0.05, 0.04), 0.0, 0.45),
}
_mat_cache = {}


def get_mat(name):
    if name in _mat_cache:
        return _mat_cache[name]
    color, metallic, rough = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1.0)
    _mat_cache[name] = m
    return m


def catmull(pts, per_seg=8):
    ext = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for k in range(per_seg):
            t = k / per_seg
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t
                              + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return out


def hull_loop(circles, x, n=40):
    """Contorno convexo (correa/cadena) alrededor de circulos (y, z, r) en el plano X = x."""
    pts = []
    for (cy, cz, r) in circles:
        for i in range(n):
            a = 2 * math.pi * i / n
            pts.append((cy + r * math.cos(a), cz + r * math.sin(a)))
    pts = sorted(set(pts))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    hull = lower[:-1] + upper[:-1]
    return [Vector((x, y, z)) for (y, z) in hull]


class Part:
    def __init__(self, name, group, origin=(0, 0, 0)):
        self.name = name
        self.group = group
        self.origin = Vector(origin)
        self.bm = bmesh.new()
        self.mats = []

    def _mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def box(self, center, size, m):
        mat = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((*size, 1.0))
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        idx = self._mi(m)
        for f in {f for v in ret["verts"] for f in v.link_faces}:
            f.material_index = idx

    def tube(self, pts, r, m, seg=20, cyclic=False, smooth=False):
        pts = [Vector(p) for p in pts]
        radii = list(r) if isinstance(r, (list, tuple)) else None
        if smooth:
            pts = catmull(pts)
        n = len(pts)
        idx = self._mi(m)
        tans = []
        for i in range(n):
            if cyclic:
                t = pts[(i + 1) % n] - pts[i - 1]
            else:
                t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
            tans.append(t.normalized())
        t0 = tans[0]
        ref = Vector((1, 0, 0)) if abs(t0.x) < 0.9 else Vector((0, 1, 0))
        nrm = (ref - t0 * ref.dot(t0)).normalized()
        rings = []
        for i in range(n):
            t = tans[i]
            nrm = (nrm - t * nrm.dot(t)).normalized()
            b = t.cross(nrm)
            rr = radii[i] if radii else r
            rings.append([
                self.bm.verts.new(pts[i] + (nrm * math.cos(2 * math.pi * k / seg)
                                            + b * math.sin(2 * math.pi * k / seg)) * rr)
                for k in range(seg)])
        faces = []
        for i in range(n if cyclic else n - 1):
            a, b_ = rings[i], rings[(i + 1) % n]
            for k in range(seg):
                k2 = (k + 1) % seg
                faces.append(self.bm.faces.new((a[k], a[k2], b_[k2], b_[k])))
        if not cyclic:
            faces.append(self.bm.faces.new(list(reversed(rings[0]))))
            faces.append(self.bm.faces.new(rings[-1]))
        for f in faces:
            f.material_index = idx

    def cyl(self, p0, p1, r, m, seg=40):
        self.tube([p0, p1], r, m, seg=seg)

    def xcyl(self, x0, x1, y, z, r, m, seg=40):
        self.cyl((x0, y, z), (x1, y, z), r, m, seg)

    def torus_x(self, center, big_r, small_r, m, n=40, seg=16):
        cx, cy, cz = center
        pts = [(cx, cy + big_r * math.cos(2 * math.pi * i / n), cz + big_r * math.sin(2 * math.pi * i / n))
               for i in range(n)]
        self.tube(pts, small_r, m, seg=seg, cyclic=True)

    def build(self, bevel=0.0):
        bm = self.bm
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bmesh.ops.translate(bm, verts=bm.verts[:], vec=-self.origin)
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        for m in self.mats:
            me.materials.append(get_mat(m))
        obj = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = self.origin
        obj["grupo"] = self.group
        if bevel > 0:
            mod = obj.modifiers.new("Bisel", "BEVEL")
            mod.width = bevel
            mod.segments = 2
            mod.limit_method = "ANGLE"
            mod.angle_limit = math.radians(40)
            bpy.context.view_layer.update()
            dg = bpy.context.evaluated_depsgraph_get()
            new = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
            obj.modifiers.clear()
            old = obj.data
            obj.data = new
            bpy.data.meshes.remove(old)
            new.name = self.name
        # sombreado suave con aristas vivas por angulo
        bm2 = bmesh.new()
        bm2.from_mesh(obj.data)
        for f in bm2.faces:
            f.smooth = True
        lim = math.radians(35)
        for e in bm2.edges:
            if len(e.link_faces) == 2:
                e.smooth = e.calc_face_angle() < lim
            else:
                e.smooth = False
        bm2.to_mesh(obj.data)
        bm2.free()
        return obj


def pin_dir(phi):
    return Vector((0.0, -math.sin(phi), math.cos(phi)))


# ----------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start = 1
scene.frame_end = N_STEPS + 1
scene.unit_settings.system = "METRIC"

X_CHAIN = -HALF - 0.012        # plano de la cadena
X_COVER0 = -HALF - 0.027       # cara frontal de la tapa de distribucion
X_BELT = X_COVER0 - 0.018      # plano de la correa de accesorios
CAM_Y, CAM_Z = 0.042, DECK + 0.129
HEAD_H = 0.110
HEAD_TOP = DECK + HEAD_H

# --- Bloque -------------------------------------------------------------------
p = Part("Bloque", "carcasa")
p.box((0, 0, 0.010), (BLOCK_LEN, 0.176, 0.150), "aluminio")
p.box((0, 0, (0.084 + DECK) / 2), (BLOCK_LEN, BORE + 0.037, DECK - 0.084), "aluminio")
p.xcyl(-HALF + 0.005, HALF - 0.005, -0.098, 0.020, 0.028, "aluminio")      # alojamiento eje de balanceo
p.box((HALF - 0.0045, 0, 0.020), (0.009, 0.270, 0.250), "aluminio")        # brida de campana
block = p.build()

# --- Carter ---------------------------------------------------------------------
p = Part("Carter", "carcasa")
p.box((0, 0, -0.1075), (BLOCK_LEN - 0.010, 0.170, 0.085), "aluminio_oscuro")
p.cyl((0.08, 0.0, -0.150), (0.08, 0.0, -0.158), 0.010, "acero", seg=6)     # tapon de drenaje
p.build(bevel=0.008)

# --- Culata -------------------------------------------------------------------
p = Part("Culata", "carcasa")
p.box((0, 0, DECK + HEAD_H / 2), (BLOCK_LEN, 0.170, HEAD_H), "aluminio")
p.box((0, 0.097, DECK + 0.055), (0.200, 0.026, 0.060), "aluminio")         # colector de escape compacto
p.build(bevel=0.004)

# --- Tapa de valvulas -----------------------------------------------------------
p = Part("Tapa_Valvulas", "carcasa")
p.box((0, 0, HEAD_TOP + 0.030), (BLOCK_LEN - 0.005, 0.165, 0.060), "plastico_negro")
p.cyl((-0.100, -0.035, HEAD_TOP + 0.060), (-0.100, -0.035, HEAD_TOP + 0.072), 0.020, "plastico_negro")
p.build(bevel=0.010)

# --- Tapa de distribucion ---------------------------------------------------------
p = Part("Tapa_Distribucion", "carcasa")
zc0, zc1 = -0.065, HEAD_TOP + 0.060
p.box(((X_COVER0 - HALF) / 2, 0, (zc0 + zc1) / 2), (0.027, 0.180, zc1 - zc0), "aluminio")
p.build(bevel=0.004)

# --- Cigueñal (con polea, piñon y volante) ----------------------------------------
p = Part("Ciguenal", "interno")
web0, web1 = 0.011, 0.026
for i, x in enumerate(CYL_X):
    u = pin_dir(PHASE[i])
    pc = u * R
    p.xcyl(x - web0, x + web0, pc.y, pc.z, R_PIN, "acero_pulido")
    for sx in (-1, 1):
        xa, xb = sorted((x + sx * web0, x + sx * web1))
        p.xcyl(xa, xb, pc.y, pc.z, 0.029, "acero")
        p.xcyl(xa, xb, 0, 0, 0.030, "acero")
        cw = -u * 0.012
        p.xcyl(xa, xb, cw.y, cw.z, 0.052, "acero")
for i in range(2):
    p.xcyl(CYL_X[i] + web1, CYL_X[i + 1] - web1, 0, 0, R_MAIN, "acero_pulido")
p.xcyl(-HALF, CYL_X[0] - web1, 0, 0, R_MAIN, "acero_pulido")
p.xcyl(CYL_X[2] + web1, HALF + 0.005, 0, 0, R_MAIN, "acero_pulido")
p.xcyl(X_BELT - 0.014, -HALF, 0, 0, 0.016, "acero")                           # punta de cigueñal
p.xcyl(X_CHAIN - 0.006, X_CHAIN + 0.006, 0, 0, 0.019, "acero")                # piñon de distribucion
p.xcyl(X_BELT - 0.014, X_BELT + 0.013, 0, 0, 0.068, "acero")                  # polea / damper
p.xcyl(X_BELT - 0.016, X_BELT - 0.014, 0, 0, 0.052, "goma")
for k in range(3):
    a = 2 * math.pi * k / 3
    p.xcyl(X_BELT - 0.020, X_BELT - 0.014, 0.034 * math.cos(a), 0.034 * math.sin(a), 0.010, "acero_pulido")
p.xcyl(HALF + 0.005, HALF + 0.013, 0, 0, 0.040, "acero")                      # brida trasera
p.xcyl(HALF + 0.013, HALF + 0.035, 0, 0, 0.125, "fundicion")                  # volante
p.xcyl(HALF + 0.016, HALF + 0.028, 0, 0, 0.132, "acero")                      # corona de arranque
for k in range(6):
    a = 2 * math.pi * k / 6
    p.xcyl(HALF + 0.035, HALF + 0.040, 0.030 * math.cos(a), 0.030 * math.sin(a), 0.006, "acero_pulido", seg=6)
    p.xcyl(HALF + 0.035, HALF + 0.038, 0.095 * math.cos(a), 0.095 * math.sin(a), 0.010, "acero")
crank = p.build()

# --- Pistones y bielas ------------------------------------------------------------
Z_REF = R + L
pistons, rods = [], []
for i, x in enumerate(CYL_X):
    o = (x, 0, Z_REF)
    p = Part(f"Piston_{i + 1}", "interno", origin=o)
    p.cyl((x, 0, Z_REF - 0.022), (x, 0, Z_REF + COMP), BORE / 2 - 0.0005, "aluminio", seg=48)
    for dz in (0.024, 0.019, 0.013):
        p.cyl((x, 0, Z_REF + dz - 0.0008), (x, 0, Z_REF + dz + 0.0008), BORE / 2 - 0.0001, "acero", seg=48)
    p.xcyl(x - 0.030, x + 0.030, 0, Z_REF, 0.009, "acero_pulido")
    pistons.append(p.build())

    p = Part(f"Biela_{i + 1}", "interno", origin=o)
    p.xcyl(x - 0.010, x + 0.010, 0, Z_REF, 0.014, "acero")
    p.xcyl(x - 0.010, x + 0.010, 0, Z_REF - L, 0.030, "acero")
    p.box((x, 0, Z_REF - L / 2 + 0.008), (0.012, 0.022, L - 0.040), "acero")
    rods.append(p.build())

# --- Eje de balanceo ----------------------------------------------------------------
BAL = (0, -0.098, 0.020)
p = Part("Eje_Balanceo", "interno", origin=BAL)
p.xcyl(-HALF + 0.010, HALF - 0.010, BAL[1], BAL[2], 0.009, "acero")
p.xcyl(-0.125, -0.095, BAL[1], BAL[2] + 0.008, 0.017, "acero")
p.xcyl(0.095, 0.125, BAL[1], BAL[2] - 0.008, 0.017, "acero")
balance = p.build()

# --- Arboles de levas -------------------------------------------------------------
def lobe_angle(i, peak_deg):
    fire = (-PHASE[i]) % (2 * math.pi)
    return math.pi - (fire + math.radians(peak_deg)) / 2


cams = []
for name, ysign, peak in (("Arbol_Admision", -1, 470.0), ("Arbol_Escape", 1, 250.0)):
    cy = ysign * CAM_Y
    p = Part(name, "interno", origin=(0, cy, CAM_Z))
    p.xcyl(X_CHAIN - 0.006, HALF - 0.005, cy, CAM_Z, 0.011, "acero")
    p.xcyl(X_CHAIN - 0.006, X_CHAIN + 0.006, cy, CAM_Z, 0.038, "acero")             # piñon 2:1
    p.xcyl(X_CHAIN - 0.014, X_CHAIN - 0.006, cy, CAM_Z, 0.030, "aluminio_oscuro")  # variador de fase
    for i, x in enumerate(CYL_X):
        d = pin_dir(lobe_angle(i, peak))
        for sx in (-1, 1):
            xl = x + sx * 0.019
            p.xcyl(xl - 0.006, xl + 0.006, cy, CAM_Z, 0.015, "acero_pulido")
            p.xcyl(xl - 0.006, xl + 0.006, cy + d.y * 0.009, CAM_Z + d.z * 0.009, 0.010, "acero_pulido")
    cams.append(p.build())

# --- Valvulas (estaticas) ------------------------------------------------------------
p = Part("Valvulas", "interno")
for x in CYL_X:
    for sx in (-1, 1):
        for ysign, rh in ((-1, 0.0150), (1, 0.0130)):
            head = Vector((x + sx * 0.019, ysign * 0.019, DECK + 0.003))
            top = Vector((x + sx * 0.019, ysign * CAM_Y, CAM_Z - 0.030))
            d = (top - head).normalized()
            p.cyl(head, head + d * 0.003, rh, "acero", seg=24)
            p.cyl(head, top, 0.003, "acero_pulido", seg=10)
            p.cyl(top - d * 0.032, top, 0.010, "acero", seg=16)                     # resorte
            p.cyl(top, top + d * 0.012, 0.012, "acero_pulido", seg=16)              # botador
p.build()

# --- Cadena de distribucion ------------------------------------------------------------
p = Part("Cadena", "interno")
loop = hull_loop([(0, 0, 0.021), (-CAM_Y, CAM_Z, 0.040), (CAM_Y, CAM_Z, 0.040)], X_CHAIN)
p.tube(loop, 0.0035, "acero", seg=8, cyclic=True)
p.build()

# --- Bobinas y bujias -----------------------------------------------------------------
p = Part("Bobinas", "auxiliar")
for x in CYL_X:
    p.cyl((x, 0, DECK + 0.002), (x, 0, DECK + 0.085), 0.006, "acero_pulido", seg=12)
    p.cyl((x, 0, DECK + 0.085), (x, 0, HEAD_TOP + 0.066), 0.012, "plastico_negro", seg=20)
    p.box((x, 0.012, HEAD_TOP + 0.074), (0.030, 0.056, 0.020), "plastico_negro")
    p.box((x, 0.046, HEAD_TOP + 0.074), (0.018, 0.012, 0.012), "rojo")
p.build()

# --- Inyeccion directa ------------------------------------------------------------------
p = Part("Inyeccion", "auxiliar")
p.xcyl(-0.115, 0.115, -0.092, DECK + 0.030, 0.008, "acero")
for x in CYL_X:
    p.cyl((x, -0.092, DECK + 0.030), (x, -0.060, DECK + 0.012), 0.006, "acero_pulido", seg=12)
p.box((0.112, -CAM_Y, HEAD_TOP + 0.078), (0.045, 0.045, 0.036), "acero")              # bomba de alta
p.tube([(0.112, -0.066, HEAD_TOP + 0.075), (0.128, -0.105, HEAD_TOP + 0.030),
        (0.122, -0.098, DECK + 0.050), (0.112, -0.092, DECK + 0.030)], 0.003, "acero_pulido", seg=8, smooth=True)
p.build()

# --- Admision ---------------------------------------------------------------------
PLN_Y, PLN_Z = -0.205, DECK + 0.060
p = Part("Admision", "auxiliar")
p.xcyl(-0.125, 0.125, PLN_Y, PLN_Z, 0.038, "plastico_negro")
for x in CYL_X:
    p.tube([(x, PLN_Y + 0.010, PLN_Z + 0.022), (x, -0.165, PLN_Z + 0.060),
            (x, -0.120, PLN_Z + 0.058), (x, -0.083, DECK + 0.070)], 0.019, "plastico_negro", seg=20, smooth=True)
p.xcyl(0.125, 0.178, PLN_Y, PLN_Z, 0.032, "aluminio")                                 # cuerpo de mariposa
p.box((0.150, PLN_Y, PLN_Z), (0.012, 0.080, 0.080), "aluminio")
p.box((0.150, PLN_Y, PLN_Z + 0.050), (0.040, 0.045, 0.030), "plastico_negro")
p.build()

# --- Turbocompresor ----------------------------------------------------------------
TY, TZ = 0.185, DECK + 0.060
p = Part("Turbo", "auxiliar")
p.cyl((-0.030, 0.108, DECK + 0.055), (-0.030, TY - 0.030, DECK + 0.055), 0.024, "fundicion")
p.torus_x((-0.030, TY, TZ), 0.040, 0.026, "fundicion")                                # voluta de turbina
p.xcyl(-0.055, -0.005, TY, TZ, 0.042, "fundicion")
p.xcyl(-0.078, -0.055, TY, TZ, 0.030, "fundicion")
p.xcyl(-0.005, 0.048, TY, TZ, 0.027, "acero")                                         # cuerpo central
p.torus_x((0.070, TY, TZ), 0.048, 0.020, "aluminio")                                  # voluta de compresor
p.xcyl(0.048, 0.086, TY, TZ, 0.050, "aluminio")
p.xcyl(0.086, 0.140, TY, TZ, 0.027, "aluminio")                                       # entrada de aire
p.tube([(0.070, TY + 0.050, TZ), (0.070, TY + 0.056, TZ - 0.055),
        (0.090, TY + 0.050, TZ - 0.105), (0.140, TY + 0.040, TZ - 0.125)], 0.019, "aluminio", seg=20, smooth=True)
p.box((0.030, TY + 0.015, TZ + 0.070), (0.050, 0.045, 0.040), "plastico_negro")       # actuador de wastegate
p.cyl((0.005, TY + 0.015, TZ + 0.065), (-0.040, TY + 0.015, TZ + 0.040), 0.003, "acero_pulido", seg=8)
p.tube([(0.020, TY, TZ + 0.027), (0.020, 0.150, TZ + 0.055), (0.020, 0.105, TZ + 0.035),
        (0.020, 0.085, TZ + 0.025)], 0.004, "acero_pulido", seg=8, smooth=True)       # alimentacion de aceite
p.build()

# --- Escape -----------------------------------------------------------------------
p = Part("Escape", "auxiliar")
p.tube([(-0.078, TY, TZ), (-0.105, TY, TZ - 0.003), (-0.125, TY + 0.003, TZ - 0.035),
        (-0.125, TY + 0.005, TZ - 0.085)], 0.028, "inox_escape", seg=24, smooth=True)
p.cyl((-0.125, TY + 0.005, TZ - 0.085), (-0.125, TY + 0.005, 0.020), 0.050, "inox_escape")
p.tube([(-0.125, TY + 0.005, 0.020), (-0.125, TY + 0.005, -0.020)], [0.050, 0.028], "inox_escape", seg=40)
p.build()

# --- Accesorios y correa ------------------------------------------------------------
ALT = (-0.165, 0.120)
AC = (0.130, -0.090)
p = Part("Accesorios", "auxiliar")
p.xcyl(-0.130, -0.045, ALT[0], ALT[1], 0.052, "aluminio")                              # alternador
p.xcyl(X_BELT + 0.010, -0.130, ALT[0], ALT[1], 0.008, "acero")
p.xcyl(X_BELT - 0.010, X_BELT + 0.010, ALT[0], ALT[1], 0.026, "acero")
p.box((-0.088, -0.089, 0.120), (0.060, 0.062, 0.040), "aluminio_oscuro")
p.xcyl(-0.130, -0.030, AC[0], AC[1], 0.045, "aluminio")                                # compresor A/C
p.xcyl(X_BELT + 0.010, -0.130, AC[0], AC[1], 0.010, "acero")
p.xcyl(X_BELT - 0.010, X_BELT + 0.010, AC[0], AC[1], 0.050, "acero")
p.box((-0.080, 0.092, -0.075), (0.080, 0.030, 0.050), "aluminio_oscuro")
p.cyl((0.070, 0.088, -0.010), (0.070, 0.160, -0.010), 0.034, "filtro")                 # filtro de aceite
p.box((HALF + 0.015, 0.020, DECK + 0.055), (0.030, 0.070, 0.060), "plastico_negro")    # termostato
p.xcyl(HALF + 0.030, HALF + 0.070, 0.020, DECK + 0.055, 0.016, "plastico_negro")
p.build()

p = Part("Correa", "auxiliar")
loop = hull_loop([(0, 0, 0.071), (ALT[0], ALT[1], 0.029), (AC[0], AC[1], 0.053)], X_BELT)
p.tube(loop, 0.004, "goma", seg=8, cyclic=True)
p.build()

# --- Animacion: 720 grados de cigueñal ------------------------------------------------
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
for step in range(N_STEPS + 1):
    frame = step + 1
    th = 4 * math.pi * step / N_STEPS
    crank.rotation_euler = (th, 0, 0)
    crank.keyframe_insert("rotation_euler", frame=frame)
    balance.rotation_euler = (-th, 0, 0)
    balance.keyframe_insert("rotation_euler", frame=frame)
    for cam in cams:
        cam.rotation_euler = (th / 2, 0, 0)
        cam.keyframe_insert("rotation_euler", frame=frame)
    for i in range(3):
        a = th + PHASE[i]
        zp = R * math.cos(a) + math.sqrt(L * L - (R * math.sin(a)) ** 2)
        pistons[i].location = (CYL_X[i], 0, zp)
        pistons[i].keyframe_insert("location", frame=frame)
        rods[i].location = (CYL_X[i], 0, zp)
        rods[i].rotation_euler = (math.asin(-R * math.sin(a) / L), 0, 0)
        rods[i].keyframe_insert("location", frame=frame)
        rods[i].keyframe_insert("rotation_euler", frame=frame)
scene.frame_set(1)

# --- Guardar y exportar ----------------------------------------------------------------
blend_path = os.path.join(HERE, "motor_L3T.blend")
glb_path = os.path.join(ROOT, "Scene", "models", "motor_L3T.glb")
os.makedirs(os.path.dirname(glb_path), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
bpy.ops.export_scene.gltf(
    filepath=glb_path,
    export_format="GLB",
    export_apply=True,
    export_extras=True,
    export_yup=True,
    export_animations=True,
    export_animation_mode="SCENE",
)
tris = sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles))
           for o in scene.objects if o.type == "MESH")
print(f"OK objetos={len(scene.objects)} triangulos={tris} deck={DECK * 1000:.1f}mm")
print("blend:", blend_path)
print("glb:", glb_path)
