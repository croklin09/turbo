"""Construye un Toyota GR Yaris en configuracion de rally como geometria parametrica.

Uso:
    blender --background --python Blender/build_car.py
    python Blender/build_car.py

Lee Ref/auto_parametros.json, genera Blender/gr_yaris_rally.blend y Scene/models/gr_yaris_rally.glb.
Ejes: X longitudinal (-X frente), Y transversal, Z vertical. Origen en el piso, centro de la batalla.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import ROOT, Matrix, Part, Vector, exportar, nueva_escena  # noqa: E402

import bpy  # noqa: E402

with open(os.path.join(ROOT, "Ref", "auto_parametros.json"), encoding="utf-8") as fh:
    PRM = json.load(fh)
C = PRM["confirmado"]
A = PRM["asumido_para_modelado"]
MM = 0.001
LARGO, ANCHO, ALTO = C["largo_mm"] * MM, C["ancho_mm"] * MM, C["alto_mm"] * MM
BATALLA = C["batalla_mm"] * MM
VIA_D, VIA_T = C["via_delantera_mm"] * MM, C["via_trasera_mm"] * MM
VOL_D = A["voladizo_delantero_mm"] * MM
R_RUEDA = A["diametro_rueda_mm"] * MM / 2
ANCHO_RUEDA = A["ancho_neumatico_mm"] * MM
R_LLANTA = A["diametro_llanta_mm"] * MM / 2
DESPEJE = A["despeje_mm"] * MM

XD, XT = -BATALLA / 2, BATALLA / 2              # ejes delantero y trasero
X0 = XD - VOL_D                                 # frente
X1 = X0 + LARGO                                 # cola
HW = ANCHO / 2
UPX, UPY, UPZ = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

scene = nueva_escena()


def interp(tabla, x):
    if x <= tabla[0][0]:
        return tabla[0][1]
    for (xa, va), (xb, vb) in zip(tabla, tabla[1:]):
        if x <= xb:
            return va + (vb - va) * (x - xa) / (xb - xa)
    return tabla[-1][1]


def perfil(tabla, xs, pasadas=2):
    v = [interp(tabla, x) for x in xs]
    for _ in range(pasadas):
        v = [v[0]] + [(v[i - 1] + 2 * v[i] + v[i + 1]) / 4 for i in range(1, len(v) - 1)] + [v[-1]]
    return v


def estaciones(x0, x1, paso, claves=()):
    xs = set(round(x0 + (x1 - x0) * i / max(1, round((x1 - x0) / paso)), 4)
             for i in range(max(1, round((x1 - x0) / paso)) + 1))
    for k in claves:
        xs = {x for x in xs if abs(x - k) > paso * 0.35}
        xs.add(round(k, 4))
    return sorted(xs)


# --- Perfiles longitudinales (m) ------------------------------------------------------
T_ZB = [(X0, 0.34), (X0 + 0.10, 0.24), (XD + 0.45, DESPEJE), (XT - 0.40, DESPEJE), (XT + 0.35, 0.27), (X1, 0.40)]
T_ZT = [(X0, 0.62), (X0 + 0.10, 0.71), (XD + 0.10, 0.84), (-0.98, 0.945), (0.0, 0.985), (XT, 1.045),
        (X1 - 0.12, 1.03), (X1, 0.96)]
T_WB = [(X0, 0.60), (X0 + 0.07, 0.76), (X0 + 0.22, 0.85), (XD, HW), (XD + 0.50, 0.872), (0.0, 0.865),
        (XT - 0.45, 0.878), (XT, HW), (X1 - 0.20, 0.86), (X1 - 0.05, 0.76), (X1, 0.64)]
X_CAP0, X_TECHO0, X_TECHO1, X_CAP1 = -1.02, -0.30, 1.40, X1 - 0.10   # parabrisas, techo, luneta
T_ZG = [(X_CAP0, 0.0), (X_TECHO0, ALTO - 0.035), (0.20, ALTO), (X_TECHO1, ALTO - 0.065), (X_CAP1, 0.0)]
X_PILAR_B = (0.12, 0.21)
X_PILAR_C = 0.93
HOMBRO = 0.10        # retranqueo del hombro, donde apoya la cabina
N_H = 24             # puntos por media seccion de la carroceria baja


def seccion_baja(zb, zt, wb, es_cabina):
    """Media seccion (y >= 0) desde el centro del piso hasta el centro del capo/cintura."""
    rc, sh = 0.06, 0.09
    ws = wb - 0.035
    wi = ws - rc
    zsh = zt - sh
    pts = [(wi * k / 3, zb) for k in range(4)]
    pts += [(wi + rc * math.sin(a), zb + rc * (1 - math.cos(a))) for a in (math.pi / 6, math.pi / 3, math.pi / 2)]
    pts += [(ws + (wb - ws) * (k / 7) + 0.012 * math.sin(math.pi * k / 7), zb + rc + (zsh - zb - rc) * k / 7)
            for k in range(1, 8)]
    pts += [(wb - HOMBRO * (1 - math.cos(a)), zsh + sh * math.sin(a))
            for a in (math.pi / 8, math.pi / 4, 3 * math.pi / 8, math.pi / 2)]
    wt = wb - HOMBRO
    corona = 0.0 if es_cabina else 0.035
    pts += [(wt * (1 - k / 6), zt + corona * (1 - (1 - k / 6) ** 2)) for k in range(1, 7)]
    assert len(pts) == N_H
    return pts


def loft(part, xs, secciones, material, cerrado, tapas=()):
    """secciones[i] = media seccion; se refleja en Y. material(i, hs) -> nombre."""
    anillos = []
    for x, sec in zip(xs, secciones):
        medio = [part.bm.verts.new((x, y, z)) for (y, z) in sec]
        if cerrado:
            espejo = [part.bm.verts.new((x, -y, z)) for (y, z) in sec[-2:0:-1]]
        else:
            espejo = [part.bm.verts.new((x, -y, z)) for (y, z) in sec[-2::-1]]
        anillos.append(medio + espejo)
    n = len(anillos[0])
    nh = len(secciones[0])
    for i in range(len(xs) - 1):
        a, b = anillos[i], anillos[i + 1]
        for j in range(n if cerrado else n - 1):
            j2 = (j + 1) % n
            hs = min(j, (n - 1 if cerrado else n - 2) - j) if j >= nh - 1 else j
            try:
                f = part.bm.faces.new((a[j], a[j2], b[j2], b[j]))
            except ValueError:
                continue
            f.material_index = part._mi(material(i, hs))
    for idx, mat in tapas:
        f = part.bm.faces.new(anillos[idx] if idx else list(reversed(anillos[idx])))
        f.material_index = part._mi(mat)


def booleana(obj, cortador):
    mod = obj.modifiers.new("Paso", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.object = cortador
    if hasattr(mod, "material_mode"):
        mod.material_mode = "TRANSFER"
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    nuevo = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    viejo = obj.data
    obj.data = nuevo
    bpy.data.meshes.remove(viejo)
    nuevo.name = obj.name
    bpy.data.objects.remove(cortador)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle() < math.radians(35)
    bm.to_mesh(obj.data)
    bm.free()


# --- Carroceria baja --------------------------------------------------------------------
xs = estaciones(X0, X1, 0.05, claves=(X_CAP0, X_CAP1))
zb, zt, wb = perfil(T_ZB, xs), perfil(T_ZT, xs), perfil(T_WB, xs)
en_cabina = [X_CAP0 <= (xs[i] + xs[min(i + 1, len(xs) - 1)]) / 2 <= X_CAP1 for i in range(len(xs))]


def mat_baja(i, hs):
    xm = (xs[i] + xs[i + 1]) / 2
    if hs <= 5:
        return "plastico_negro"
    if hs >= 17:
        if en_cabina[i]:
            return "interior"
        return "pintura_negra" if hs >= 21 else "pintura_blanca"       # franja central del capo
    if hs in (6, 7) and XD + 0.42 < xm < XT - 0.42:
        return "pintura_negra"                                           # zocalo
    if hs == 10 and xm > XD - 0.30:
        return "pintura_roja"                                            # franja lateral
    if hs == 9 and xm > XD + 0.45:
        return "pintura_negra"
    return "pintura_blanca"


p = Part("Carroceria", "carcasa")
loft(p, xs, [seccion_baja(zb[i], zt[i], wb[i], X_CAP0 <= xs[i] <= X_CAP1) for i in range(len(xs))],
     mat_baja, cerrado=True, tapas=((0, "plastico_negro"), (len(xs) - 1, "pintura_blanca")))
carroceria = p.build()

Z_EJE = R_RUEDA
R_PASO = R_RUEDA + 0.055
cut = Part("Cortador", "carcasa")
for xe in (XD, XT):
    for sy in (-1, 1):
        cut.cyl((xe, sy * 0.52, Z_EJE + 0.015), (xe, sy * 1.05, Z_EJE + 0.015), R_PASO, "plastico_negro", seg=40)
booleana(carroceria, cut.build())

# --- Cabina (vidrios, techo y pilares) ----------------------------------------------------
xg = estaciones(X_CAP0, X_CAP1, 0.06, claves=(X_TECHO0, X_PILAR_B[0], X_PILAR_B[1], X_PILAR_C, X_TECHO1))
zt_g = [interp(list(zip(xs, zt)), x) for x in xg]
wb_g = [interp(list(zip(xs, wb)), x) for x in xg]
zg_abs = perfil([(x, v if v else interp(list(zip(xs, zt)), x)) for x, v in T_ZG], xg, pasadas=1)


def seccion_cabina(zt_, wb_, zg):
    h = max(zg - zt_, 0.0)
    wgb = wb_ - HOMBRO
    wtop = wgb - 0.27 * min(1.0, h / 0.46)
    rr = min(0.075, h * 0.4)
    pts = [(wgb - (wgb - wtop) * (k / 6) ** 1.15, zt_ + (h - rr) * k / 6) for k in range(7)]
    pts += [(wtop - rr * (1 - math.cos(a)), zt_ + h - rr + rr * math.sin(a))
            for a in (math.pi / 6, math.pi / 3, math.pi / 2)]
    wr = wtop - rr
    pts += [(wr * (1 - k / 6), zt_ + h + 0.022 * min(1.0, h / 0.3) * (1 - (1 - k / 6) ** 2)) for k in range(1, 7)]
    return pts


def mat_cabina(i, hs):
    xm = (xg[i] + xg[i + 1]) / 2
    if hs <= 5:
        if X_PILAR_B[0] < xm < X_PILAR_B[1]:
            return "pintura_negra"
        return "pintura_blanca" if xm > X_PILAR_C else "vidrio"
    if hs <= 8:
        return "pintura_blanca"
    if xm < X_TECHO0 or xm > X_TECHO1:
        return "vidrio"
    return "fibra_carbono"


p = Part("Cabina", "carcasa")
loft(p, xg, [seccion_cabina(zt_g[i], wb_g[i], zg_abs[i]) for i in range(len(xg))], mat_cabina, cerrado=False)
p.build()


def z_capo(x):
    return interp(list(zip(xs, zt)), x)


def w_lado(x):
    return interp(list(zip(xs, wb)), x)


# --- Detalles de carroceria -----------------------------------------------------------------
p = Part("Detalles_Carroceria", "carcasa")
for xe in (XD, XT):                                            # aletines de paso de rueda
    for sy in (-1, 1):
        arco = [Vector((xe + (R_PASO + 0.005) * math.cos(a), sy * (w_lado(xe) + 0.004),
                        Z_EJE + 0.015 + (R_PASO + 0.005) * math.sin(a)))
                for a in [math.radians(-12 + 204 * k / 24) for k in range(25)]]
        p.tube(arco, 0.026, "plastico_negro", seg=10)
for sy in (-1, 1):
    p.box((0, sy * (w_lado(0) - 0.02), DESPEJE + 0.035), (XT - XD - 2 * R_PASO - 0.06, 0.07, 0.07), "plastico_negro")  # estribo
    # faros delanteros y pilotos
    p.box((X0 + 0.20, sy * 0.66, 0.735), (0.26, 0.26, 0.085), "faro", rot=Matrix.Rotation(sy * math.radians(-24), 4, "Z"))
    p.box((X0 + 0.20, sy * 0.66, 0.690), (0.27, 0.27, 0.012), "plastico_negro", rot=Matrix.Rotation(sy * math.radians(-24), 4, "Z"))
    p.box((X1 - 0.075, sy * 0.57, 0.885), (0.14, 0.36, 0.10), "piloto", rot=Matrix.Rotation(sy * math.radians(20), 4, "Z"))
    p.box((X0 + 0.09, sy * 0.62, 0.40), (0.14, 0.24, 0.12), "plastico_negro", rot=Matrix.Rotation(sy * math.radians(-30), 4, "Z"))  # toma lateral
    p.box((-0.30, sy * (w_lado(-0.3) + 0.004), 0.80), (0.16, 0.012, 0.022), "plastico_negro")          # manija
    p.box((XD + 0.36, sy * 0.52, z_capo(XD + 0.36) + 0.02), (0.26, 0.16, 0.02), "plastico_negro")      # salidas de aire del capo
p.box((X1 - 0.02, 0, 0.900), (0.03, 0.92, 0.035), "piloto")                                          # barra de luz trasera
p.box((X0 + 0.08, 0, 0.262), (0.26, 1.46, 0.03), "plastico_negro")                                    # splitter
p.box((X0 - 0.004, 0, 0.47), (0.02, 0.50, 0.11), "pintura_blanca")                                    # portapatente
p.box((X1 + 0.004, 0, 0.72), (0.02, 0.50, 0.11), "pintura_blanca")
p.box((X1 - 0.10, 0, 0.36), (0.30, 1.20, 0.10), "plastico_negro")
p.box((X1 - 0.03, 0, 0.50), (0.08, 1.22, 0.16), "plastico_negro")                                     # paragolpes trasero                                     # difusor
for sy in (-1, 1):
    p.hollow((X1 - 0.16, sy * 0.36, 0.385), (X1 + 0.03, sy * 0.36, 0.385), 0.048, 0.040, "acero_pulido", seg=20)  # escapes
    p.torus((X0 - 0.01, sy * 0.30, 0.34), UPX, 0.03, 0.008, "rojo", n=16, seg=6)                    # ganchos de remolque
p.torus((X1 + 0.01, 0.34, 0.50), UPX, 0.03, 0.008, "rojo", n=16, seg=6)
p.build(bevel=0.004)

# --- Accesorios de rally -------------------------------------------------------------------
p = Part("Aleron", "auxiliar")
ZA = ALTO + 0.075
for k, (dx, dz, cuerda) in enumerate(((0.0, 0.0, 0.30), (0.10, 0.075, 0.16))):
    p.box((X_TECHO1 + 0.36 + dx, 0, ZA + dz), (cuerda, 1.36, 0.018), "fibra_carbono",
          rot=Matrix.Rotation(math.radians(-9 - 14 * k), 4, "Y"))
for sy in (-1, 1):
    p.box((X_TECHO1 + 0.38, sy * 0.685, ZA + 0.01), (0.42, 0.012, 0.26), "fibra_carbono")               # derivas
    p.box((X_TECHO1 + 0.30, sy * 0.30, ZA - 0.11), (0.20, 0.014, 0.22), "fibra_carbono",
          rot=Matrix.Rotation(math.radians(22), 4, "Y"))                                               # soportes
p.build(bevel=0.003)

p = Part("Toma_Techo", "auxiliar")
p.box((X_TECHO0 + 0.24, 0, ALTO + 0.028), (0.34, 0.26, 0.06), "fibra_carbono")
p.box((X_TECHO0 + 0.068, 0, ALTO + 0.028), (0.006, 0.22, 0.04), "plastico_negro")
p.cyl((0.75, 0.0, ALTO - 0.02), (0.83, 0.0, ALTO + 0.33), 0.004, "plastico_negro", seg=6)             # antena
p.build(bevel=0.006)

p = Part("Faros_Rally", "auxiliar")
XF = X0 + 0.26
zf = z_capo(XF) + 0.075
p.box((XF + 0.05, 0, zf - 0.01), (0.20, 0.92, 0.17), "fibra_carbono", rot=Matrix.Rotation(math.radians(-10), 4, "Y"))
for y in (-0.33, -0.11, 0.11, 0.33):
    p.cyl((XF - 0.035, y, zf), (XF - 0.075, y, zf + 0.006), 0.095, "plastico_negro", seg=28)
    p.cyl((XF - 0.075, y, zf + 0.006), (XF - 0.082, y, zf + 0.007), 0.084, "faro", seg=28)
p.build(bevel=0.004)

p = Part("Espejos", "auxiliar")
for sy in (-1, 1):
    ym = w_lado(-0.74) - 0.03
    p.box((-0.74, sy * (ym + 0.05), 1.035), (0.05, 0.11, 0.022), "plastico_negro")
    p.box((-0.72, sy * (ym + 0.145), 1.065), (0.085, 0.16, 0.095), "pintura_negra")
p.build(bevel=0.008)

p = Part("Faldillas", "auxiliar")
for xe in (XD, XT):
    for sy in (-1, 1):
        p.box((xe + R_PASO + 0.012, sy * (w_lado(xe) - 0.125), 0.215), (0.012, 0.25, 0.30), "pintura_roja")
p.build()

# --- Ruedas (objetos separados para poder girarlas) ----------------------------------------
RUEDAS = []
for nombre, xe, via in (("DI", XD, VIA_D), ("DD", XD, VIA_D), ("TI", XT, VIA_T), ("TD", XT, VIA_T)):
    sy = 1 if nombre[1] == "I" else -1
    yc = sy * via / 2
    o = Vector((xe, yc, Z_EJE))
    h = ANCHO_RUEDA / 2
    p = Part(f"Rueda_{nombre}", "interno", origin=o)
    p.hollow((xe, yc - h, Z_EJE), (xe, yc + h, Z_EJE), R_RUEDA - 0.016, R_LLANTA - 0.004, "neumatico", seg=40)
    p.hollow((xe, yc - h * 0.84, Z_EJE), (xe, yc + h * 0.84, Z_EJE), R_RUEDA - 0.004, R_LLANTA, "neumatico", seg=40)
    for fila in (-0.5, 0.5):                                                    # tacos de tierra
        for k in range(30):
            a = 2 * math.pi * (k + (0.5 if fila > 0 else 0)) / 30
            p.box((xe + (R_RUEDA - 0.002) * math.sin(a), yc + fila * h * 0.62, Z_EJE + (R_RUEDA - 0.002) * math.cos(a)),
                  (0.040, h * 0.52, 0.012), "neumatico", rot=Matrix.Rotation(a, 4, "Y"))
    ye = yc + sy * (h - 0.012)                                                  # cara exterior
    p.hollow((xe, yc - sy * h * 0.9, Z_EJE), (xe, yc + sy * (h + 0.004), Z_EJE), R_LLANTA, R_LLANTA - 0.014, "llanta", seg=40)
    p.cyl((xe, ye - sy * 0.050, Z_EJE), (xe, ye - sy * 0.020, Z_EJE), 0.060, "llanta", seg=24)
    for k in range(10):                                                         # rayos
        a = 2 * math.pi * k / 10
        rm = (0.055 + R_LLANTA - 0.008) / 2
        p.box((xe + rm * math.sin(a), ye - sy * 0.030, Z_EJE + rm * math.cos(a)),
              (0.024, 0.018, R_LLANTA - 0.055), "llanta", rot=Matrix.Rotation(a, 4, "Y"))
    for k in range(5):
        a = 2 * math.pi * k / 5
        p.bolt((xe + 0.036 * math.sin(a), ye - sy * 0.020, Z_EJE + 0.036 * math.cos(a)), (0, sy, 0), r=0.008, h=0.010)
    p.build()
    RUEDAS.append(f"Rueda_{nombre}")

# --- Frenos, suspension y transmision (visibles en rayos X y corte) --------------------------
p = Part("Frenos_Suspension", "interno")
for xe, via in ((XD, VIA_D), (XT, VIA_T)):
    for sy in (-1, 1):
        yc = sy * via / 2
        yi = yc - sy * 0.085
        p.cyl((xe, yi - sy * 0.012, Z_EJE), (xe, yi + sy * 0.012, Z_EJE), R_LLANTA - 0.035, "acero", seg=32)       # disco
        p.box((xe + 0.02, yi, Z_EJE + R_LLANTA - 0.075), (0.15, 0.065, 0.075), "rojo")                               # pinza
        base = Vector((xe, yi - sy * 0.07, Z_EJE + 0.06))
        tope = Vector((xe + (0.03 if xe < 0 else -0.03), yc - sy * 0.19, 0.86))
        p.cyl(base, tope, 0.024, "acero", seg=14)                                                                    # amortiguador
        p.helix(base.lerp(tope, 0.42), base.lerp(tope, 0.97), 0.058, 7, 0.008, "rojo")                              # resorte
        p.cyl((xe - 0.16, yc - sy * 0.40, Z_EJE - 0.10), (xe, yi - sy * 0.04, Z_EJE - 0.11), 0.016, "acero", seg=10)  # brazo
        p.cyl((xe + 0.16, yc - sy * 0.40, Z_EJE - 0.10), (xe, yi - sy * 0.04, Z_EJE - 0.11), 0.016, "acero", seg=10)
        p.cyl((xe, sy * 0.12, Z_EJE), (xe, yi, Z_EJE), 0.017, "acero_pulido", seg=12)                              # palier
p.build()

p = Part("Tren_Motriz", "interno")
XM = XD - 0.06
p.box((XM, -0.10, 0.60), (0.40, 0.50, 0.42), "aluminio")                                   # motor 3 cilindros transversal
p.box((XM, -0.10, 0.835), (0.34, 0.46, 0.05), "plastico_negro")
for k in range(3):
    p.cyl((XM, -0.26 + 0.16 * k, 0.86), (XM, -0.26 + 0.16 * k, 0.90), 0.022, "rojo", seg=12)
p.box((XM + 0.02, 0.27, 0.52), (0.34, 0.24, 0.30), "aluminio_oscuro")                      # caja de cambios
p.cyl((XM + 0.24, -0.20, 0.66), (XM + 0.24, -0.06, 0.66), 0.075, "fundicion", seg=20)       # turbo
p.cyl((XM + 0.24, -0.06, 0.66), (XM + 0.24, 0.04, 0.66), 0.065, "aluminio", seg=20)
p.box((XD + 0.10, 0.10, Z_EJE), (0.22, 0.26, 0.20), "aluminio_oscuro")                     # transferencia
p.cyl((XD + 0.20, 0.0, Z_EJE - 0.03), (XT - 0.16, 0.0, Z_EJE - 0.03), 0.032, "acero", seg=16)  # arbol de transmision
p.box((XT - 0.02, 0.0, Z_EJE), (0.30, 0.26, 0.22), "aluminio_oscuro")                      # diferencial trasero con acople
p.box((X0 + 0.24, 0, 0.50), (0.05, 0.86, 0.34), "aluminio")                                # radiador
p.box((X0 + 0.17, 0, 0.47), (0.05, 0.70, 0.18), "aluminio_oscuro")                         # intercooler
p.tube([(XM + 0.26, -0.13, 0.56), (XM + 0.40, -0.22, 0.34), (0.0, -0.26, DESPEJE + 0.07), (XT - 0.35, -0.26, DESPEJE + 0.07),
        (XT + 0.25, -0.30, 0.34)], 0.036, "inox_escape", seg=12, smooth=True)                # escape
p.box((XT + 0.36, 0, 0.385), (0.24, 0.86, 0.13), "inox_escape")                            # silenciador
p.box((XT - 0.55, 0, DESPEJE + 0.16), (0.50, 0.90, 0.20), "plastico_negro")                # tanque de combustible
p.build(bevel=0.006)

p = Part("Habitaculo", "interno")
for sy in (-1, 1):                                                                          # butacas
    ys = sy * 0.36
    p.box((0.02, ys, 0.47), (0.50, 0.44, 0.12), "tela")
    p.box((0.30, ys, 0.80), (0.14, 0.44, 0.70), "tela", rot=Matrix.Rotation(math.radians(-12), 4, "Y"))
    p.box((0.385, ys, 1.19), (0.10, 0.26, 0.20), "tela", rot=Matrix.Rotation(math.radians(-12), 4, "Y"))
    for d in (-0.20, 0.20):
        p.box((0.24, ys + d, 0.86), (0.20, 0.05, 0.42), "tela", rot=Matrix.Rotation(math.radians(-12), 4, "Y"))
    p.box((0.22, ys - 0.07, 0.86), (0.02, 0.045, 0.52), "rojo", rot=Matrix.Rotation(math.radians(-12), 4, "Y"))   # arnes
    p.box((0.22, ys + 0.07, 0.86), (0.02, 0.045, 0.52), "rojo", rot=Matrix.Rotation(math.radians(-12), 4, "Y"))
p.box((-0.72, 0, 0.84), (0.30, 1.36, 0.20), "interior")                                      # tablero
p.torus((-0.42, 0.36, 0.93), Vector((1, 0, 0.35)), 0.165, 0.014, "tela", n=24, seg=8)        # volante
p.cyl((-0.60, 0.36, 0.87), (-0.42, 0.36, 0.93), 0.016, "plastico_negro", seg=8)
p.cyl((-0.20, 0.02, 0.50), (-0.30, 0.02, 0.92), 0.012, "acero_pulido", seg=8)                # palanca secuencial
p.cyl((-0.02, 0.06, 0.50), (-0.14, 0.06, 0.88), 0.010, "acero_pulido", seg=8)                # freno de mano hidraulico
p.box((0.02, 0, 0.36), (2.10, 1.40, 0.02), "interior")                                       # piso
p.build(bevel=0.01)

p = Part("Jaula", "interno")
R_T = 0.022


def zc(x, dy=0.0):
    return interp(list(zip(xg, zg_abs)), x) - 0.07


for sy in (-1, 1):
    y_b, y_t = sy * 0.66, sy * 0.47
    p.tube([(-0.80, y_b, 0.40), (-0.62, sy * 0.60, 1.00), (X_TECHO0 + 0.06, y_t, zc(X_TECHO0 + 0.06)),
            (0.34, y_t, zc(0.34))], R_T, "acero", seg=8)                                     # arco lateral
    p.tube([(0.34, y_t, zc(0.34)), (1.02, sy * 0.44, zc(1.02) - 0.02), (XT + 0.02, sy * 0.50, 0.78)], R_T, "acero", seg=8)
    p.cyl((0.34, y_b, 0.40), (0.34, y_t, zc(0.34)), R_T, "acero", seg=8)                    # arco principal
    p.cyl((-0.78, y_b, 0.52), (0.34, y_b, 0.74), R_T, "acero", seg=8)                       # cruz de puerta
    p.cyl((-0.74, y_b, 0.78), (0.34, y_b, 0.48), R_T, "acero", seg=8)
p.cyl((0.34, -0.47, zc(0.34)), (0.34, 0.47, zc(0.34)), R_T, "acero", seg=8)
p.cyl((X_TECHO0 + 0.06, -0.47, zc(X_TECHO0 + 0.06)), (X_TECHO0 + 0.06, 0.47, zc(X_TECHO0 + 0.06)), R_T, "acero", seg=8)
p.cyl((0.34, -0.66, 0.40), (0.34, 0.47, zc(0.34)), R_T, "acero", seg=8)                     # diagonal
p.cyl((0.34, -0.60, 0.92), (0.34, 0.60, 0.92), R_T, "acero", seg=8)                         # barra de arneses
p.cyl((X_TECHO0 + 0.06, -0.47, zc(X_TECHO0 + 0.06)), (0.34, 0.47, zc(0.34)), R_T, "acero", seg=8)
p.build()

exportar("gr_yaris_rally", {
    "tipo": "auto", "ruedas": RUEDAS, "radio_rueda": R_RUEDA, "largo": LARGO, "ancho": ANCHO, "alto": ALTO,
    "batalla": BATALLA}, animaciones=False)
