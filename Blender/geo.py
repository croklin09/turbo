"""Utilidades de geometria compartidas por los scripts de modelado (motor y auto)."""
import json
import math
import os
import shutil
import subprocess

import bpy  # debe importarse antes que bmesh
import bmesh
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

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
    "pintura_blanca": ((0.90, 0.90, 0.90), 0.0, 0.35, {"barniz": 1.0}),
    "pintura_roja": ((0.70, 0.02, 0.03), 0.0, 0.35, {"barniz": 1.0}),
    "pintura_negra": ((0.02, 0.02, 0.022), 0.0, 0.30, {"barniz": 1.0}),
    "fibra_carbono": ((0.035, 0.035, 0.04), 0.3, 0.42),
    "vidrio": ((0.10, 0.14, 0.17), 0.0, 0.05, {"alpha": 0.38}),
    "interior": ((0.05, 0.05, 0.055), 0.0, 0.8),
    "neumatico": ((0.02, 0.02, 0.02), 0.0, 0.92),
    "llanta": ((0.93, 0.93, 0.93), 0.2, 0.35),
    "faro": ((1.0, 1.0, 0.95), 0.0, 0.2, {"emision": (1.0, 0.97, 0.88), "fuerza": 2.5}),
    "piloto": ((0.6, 0.02, 0.02), 0.0, 0.3, {"emision": (1.0, 0.05, 0.03), "fuerza": 1.5}),
    "tela": ((0.10, 0.10, 0.11), 0.0, 0.9),
    "amarillo": ((0.85, 0.62, 0.02), 0.0, 0.45),
    "guia": ((0.55, 0.36, 0.12), 0.0, 0.5),
    "bronce": ((0.62, 0.42, 0.18), 1.0, 0.4),
    "cobre": ((0.72, 0.38, 0.20), 1.0, 0.35),
    "ceramica": ((0.90, 0.89, 0.86), 0.0, 0.3),
    "carbon": ((0.16, 0.16, 0.17), 0.6, 0.6),
}
_mat_cache = {}


def get_mat(name):
    if name in _mat_cache:
        return _mat_cache[name]
    color, metallic, rough, *extra = MATS[name]
    opts = extra[0] if extra else {}
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    if "alpha" in opts:
        bsdf.inputs["Alpha"].default_value = opts["alpha"]
        m.surface_render_method = "BLENDED"
    if "emision" in opts:
        bsdf.inputs["Emission Color"].default_value = (*opts["emision"], 1.0)
        bsdf.inputs["Emission Strength"].default_value = opts.get("fuerza", 1.0)
    if "barniz" in opts:
        bsdf.inputs["Coat Weight"].default_value = opts["barniz"]
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    m.diffuse_color = (*color, opts.get("alpha", 1.0))
    _mat_cache[name] = m
    return m


def catmull(pts, per_seg=5):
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


def basis(t):
    ref = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0))
    n = (ref - t * ref.dot(t)).normalized()
    return n, t.cross(n)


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

    def box(self, center, size, m, rot=None):
        mat = Matrix.Translation(Vector(center))
        if rot is not None:
            mat = mat @ rot
        mat = mat @ Matrix.Diagonal((*size, 1.0))
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        idx = self._mi(m)
        for f in {f for v in ret["verts"] for f in v.link_faces}:
            f.material_index = idx

    def tube(self, pts, r, m, seg=16, cyclic=False, smooth=False):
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
        nrm, _ = basis(tans[0])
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

    def cyl(self, p0, p1, r, m, seg=28):
        self.tube([p0, p1], r, m, seg=seg)

    def xcyl(self, x0, x1, y, z, r, m, seg=28):
        self.cyl((x0, y, z), (x1, y, z), r, m, seg)

    def hollow(self, p0, p1, ro, ri, m, seg=28):
        p0, p1 = Vector(p0), Vector(p1)
        t = (p1 - p0).normalized()
        n, b = basis(t)
        idx = self._mi(m)

        def ring(c, r):
            return [self.bm.verts.new(c + (n * math.cos(2 * math.pi * k / seg)
                                           + b * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)]

        o0, o1, i0, i1 = ring(p0, ro), ring(p1, ro), ring(p0, ri), ring(p1, ri)
        for k in range(seg):
            k2 = (k + 1) % seg
            for quad in ((o0[k], o0[k2], o1[k2], o1[k]), (i0[k], i1[k], i1[k2], i0[k2]),
                         (o0[k], i0[k], i0[k2], o0[k2]), (o1[k], o1[k2], i1[k2], i1[k])):
                self.bm.faces.new(quad).material_index = idx

    def torus(self, center, axis, big_r, small_r, m, n=28, seg=8):
        c, t = Vector(center), Vector(axis).normalized()
        u, v = basis(t)
        pts = [c + (u * math.cos(2 * math.pi * i / n) + v * math.sin(2 * math.pi * i / n)) * big_r
               for i in range(n)]
        self.tube(pts, small_r, m, seg=seg, cyclic=True)

    def helix(self, p0, p1, rad, turns, wire, m):
        p0, p1 = Vector(p0), Vector(p1)
        t = p1 - p0
        u, v = basis(t.normalized())
        steps = int(turns * 9)
        pts = [p0 + t * (i / steps) + (u * math.cos(2 * math.pi * turns * i / steps)
                                       + v * math.sin(2 * math.pi * turns * i / steps)) * rad
               for i in range(steps + 1)]
        self.tube(pts, wire, m, seg=5)

    def prism_x(self, prof, x0, x1, m):
        idx = self._mi(m)
        v0 = [self.bm.verts.new((x0, y, z)) for (y, z) in prof]
        v1 = [self.bm.verts.new((x1, y, z)) for (y, z) in prof]
        n = len(prof)
        faces = [self.bm.faces.new((v0[i], v0[(i + 1) % n], v1[(i + 1) % n], v1[i])) for i in range(n)]
        faces.append(self.bm.faces.new(list(reversed(v0))))
        faces.append(self.bm.faces.new(v1))
        for f in faces:
            f.material_index = idx

    def bolt(self, pos, axis, m="acero_pulido", r=0.0045, h=0.004):
        pos, axis = Vector(pos), Vector(axis).normalized()
        self.cyl(pos, pos + axis * h, r, m, seg=6)

    def teeth_x(self, x0, x1, y, z, r, n, depth, width, m):
        for k in range(n):
            a = 2 * math.pi * k / n
            self.box(((x0 + x1) / 2, y - r * math.sin(a), z + r * math.cos(a)),
                     (abs(x1 - x0), width, depth), m, rot=Matrix.Rotation(a, 4, "X"))

    def volute_x(self, x, y, z, hub_r, r0, r1, mouth, direction, start_deg, m, n=30, seg=12):
        """Voluta en espiral (plano YZ) con boca tangencial de largo `mouth`."""
        pts, radii = [], []
        sweep = math.radians(325)
        for i in range(n + 1):
            s = i / n
            rr = r0 + (r1 - r0) * s
            a = math.radians(start_deg) + direction * sweep * s
            rho = hub_r + rr
            pts.append(Vector((x, y + rho * math.cos(a), z + rho * math.sin(a))))
            radii.append(rr)
        a0 = math.radians(start_deg)
        tan = Vector((0, -math.sin(a0), math.cos(a0))) * direction
        m0 = pts[0] - tan * mouth
        pts = [m0, m0.lerp(pts[0], 0.5)] + pts
        radii = [r0, r0] + radii
        self.tube(pts, radii, m, seg=seg)
        return m0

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
            mod.segments = 1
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
        bm2 = bmesh.new()
        bm2.from_mesh(obj.data)
        for f in bm2.faces:
            f.smooth = True
        lim = math.radians(35)
        for e in bm2.edges:
            e.smooth = len(e.link_faces) == 2 and e.calc_face_angle() < lim
        bm2.to_mesh(obj.data)
        bm2.free()
        return obj




def nueva_escena(fps=24, frames=1):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = fps
    scene.frame_start = 1
    scene.frame_end = frames
    scene.unit_settings.system = "METRIC"
    return scene


def exportar(nombre, meta, animaciones=True):
    """Guarda Blender/<nombre>.blend y Scene/models/<nombre>.glb (comprimido si hay gltf-transform)."""
    scene = bpy.context.scene
    scene["meta"] = json.dumps(meta)
    blend_path = os.path.join(HERE, nombre + ".blend")
    raw_path = os.path.join(HERE, nombre + ".raw.glb")
    glb_path = os.path.join(ROOT, "Scene", "models", nombre + ".glb")
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=raw_path, export_format="GLB", export_apply=True, export_extras=True, export_yup=True,
        export_animations=animaciones, export_animation_mode="SCENE")
    tris = 0
    for o in scene.objects:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            tris += len(o.data.loop_triangles)
    print(f"OK {nombre} objetos={len(scene.objects)} triangulos={tris}")
    # Compresion para la web (soldado + remuestreo + meshopt). Requiere `npm install` en la raiz;
    # si no esta disponible se publica el GLB sin comprimir, que el visor tambien carga.
    gt = os.path.join(ROOT, "node_modules", ".bin", "gltf-transform")
    try:
        tmp = raw_path.replace(".raw.glb", ".tmp.glb")
        subprocess.run([gt, "weld", raw_path, tmp], check=True, capture_output=True)
        subprocess.run([gt, "resample", tmp, tmp], check=True, capture_output=True)
        subprocess.run([gt, "meshopt", tmp, glb_path, "--level", "medium"], check=True, capture_output=True)
        os.remove(tmp)
        print("glb comprimido:", os.path.getsize(glb_path), "bytes")
    except (OSError, subprocess.CalledProcessError) as exc:
        shutil.copyfile(raw_path, glb_path)
        print("gltf-transform no disponible, se copia sin comprimir:", exc)
    print("blend:", blend_path)
    print("glb:", glb_path)
