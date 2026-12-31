"""Construye un motor de 3 cilindros turbo como geometria parametrica (por defecto Toyota G16E-GTS).

Uso (Blender 4.2+ o modulo bpy):
    blender --background --python Blender/build_engine.py
    python Blender/build_engine.py            # Toyota G16E-GTS
    MOTOR=L3T python Blender/build_engine.py  # GM L3T 1.3

Lee Ref/parametros_<MOTOR>.json y genera Blender/<archivo>.blend y Scene/models/<archivo>.glb.
Ejes: X = cigueñal (-X distribucion, +X volante), -Y admision, +Y escape, Z vertical.
"""
import json
import math
import os

import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import ROOT, Matrix, Part, Vector, exportar, hull_loop, nueva_escena  # noqa: E402

with open(os.path.join(ROOT, "Ref", f"parametros_{os.environ.get('MOTOR', 'G16E')}.json"), encoding="utf-8") as fh:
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

def pin_dir(phi):
    return Vector((0.0, -math.sin(phi), math.cos(phi)))


def rect_bolts(part, x, y0, y1, z0, z1, ny, nz, axis, **kw):
    """Tornillos en el perimetro de un rectangulo del plano X = x."""
    for i in range(ny + 1):
        y = y0 + (y1 - y0) * i / ny
        part.bolt((x, y, z0), axis, **kw)
        part.bolt((x, y, z1), axis, **kw)
    for j in range(1, nz):
        z = z0 + (z1 - z0) * j / nz
        part.bolt((x, y0, z), axis, **kw)
        part.bolt((x, y1, z), axis, **kw)


# ----------------------------------------------------------------------------
scene = nueva_escena(FPS, N_STEPS + 1)

X_CHAIN = -HALF - 0.012        # plano de la cadena
X_COVER0 = -HALF - 0.027       # cara frontal de la tapa de distribucion
X_BELT = X_COVER0 - 0.018      # plano de la correa de accesorios
CAM_Y, CAM_Z = 0.042, DECK + 0.129
HEAD_H = 0.110
HEAD_TOP = DECK + HEAD_H
WALL_UP = BORE / 2 + 0.0185    # semiancho exterior del bloque superior
RB, RN, ECC = 0.015, 0.010, 0.011   # leva: radio base, radio de nariz, excentricidad
UPX, UPZ, DOWNX = Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((-1, 0, 0))

# --- Bloque (hueco: paredes laterales + tabiques de bancada) -----------------------
p = Part("Bloque", "carcasa")
for sy in (1, -1):
    prof = [(0.088, -0.065), (0.088, 0.066), (WALL_UP, 0.094), (WALL_UP, DECK),
            (BORE / 2 + 0.0008, DECK), (BORE / 2 + 0.0008, 0.082), (0.076, 0.058), (0.076, -0.065)]
    p.prism_x([(sy * y, z) for (y, z) in prof], -HALF, HALF, "aluminio")
    for x in (-1.5 * S, -S, -S / 2, 0.0, S / 2, S, 1.5 * S):                      # nervios
        p.box((x, sy * (WALL_UP + 0.003), (0.100 + DECK) / 2), (0.005, 0.006, DECK - 0.106), "aluminio")
    p.box((0, sy * 0.0905, 0.030), (BLOCK_LEN - 0.02, 0.005, 0.006), "aluminio")
    p.box((0, sy * 0.0905, -0.058), (BLOCK_LEN, 0.012, 0.012), "aluminio")             # brida de carter
for sx in (-1, 1):                                                                    # paredes de extremo
    p.box((sx * (HALF - 0.004), 0, -0.0035), (0.008, 0.152, 0.123), "aluminio")
    p.box((sx * (HALF - 0.004), 0, (0.058 + DECK) / 2), (0.008, BORE + 0.002, DECK - 0.058), "aluminio")
for x in (-S / 2, S / 2):                                                             # tabiques de bancada
    p.box((x, 0, -0.010), (0.012, 0.152, 0.110), "aluminio")
    for sy in (-1, 1):
        p.bolt((x, sy * 0.036, -0.065), -UPZ, r=0.006, h=0.006)
p.hollow((-HALF + 0.004, -0.098, 0.020), (HALF - 0.004, -0.098, 0.020), 0.028, 0.021, "aluminio")
p.box((HALF - 0.0045, 0.105, 0.020), (0.009, 0.060, 0.250), "aluminio")               # brida de campana
p.box((HALF - 0.0045, -0.105, 0.020), (0.009, 0.060, 0.250), "aluminio")
p.box((HALF - 0.0045, 0, 0.133), (0.009, 0.150, 0.024), "aluminio")
for k in range(8):
    a = math.radians(-20 + 220 * k / 7)
    p.bolt((HALF, 0.122 * math.cos(a), 0.020 + 0.118 * math.sin(a)), UPX, r=0.006, h=0.005)
block = p.build(bevel=0.0015)

# --- Carter (bandeja) -------------------------------------------------------------
p = Part("Carter", "carcasa")
prof = [(-0.085, -0.065), (-0.085, -0.150), (0.085, -0.150), (0.085, -0.065),
        (0.080, -0.065), (0.080, -0.145), (-0.080, -0.145), (-0.080, -0.065)]
p.prism_x(prof, -HALF + 0.005, HALF - 0.005, "aluminio_oscuro")
for sx in (-1, 1):
    p.box((sx * (HALF - 0.0075), 0, -0.105), (0.005, 0.160, 0.080), "aluminio_oscuro")
for k in range(9):
    p.box((-0.120 + 0.030 * k, 0, -0.152), (0.004, 0.150, 0.005), "aluminio_oscuro")   # aletas
for k in range(7):
    for sy in (-1, 1):
        p.bolt((-0.126 + 0.042 * k, sy * 0.091, -0.064), -UPZ, h=0.005)
p.bolt((0.080, 0.0, -0.150), -UPZ, r=0.009, h=0.008)                                   # tapon de drenaje
p.build(bevel=0.003)

# --- Captacion de aceite ----------------------------------------------------------
p = Part("Captacion_Aceite", "interno")
p.cyl((0.020, 0.020, -0.138), (0.020, 0.020, -0.130), 0.030, "acero", seg=24)
p.tube([(0.020, 0.020, -0.130), (0.020, 0.030, -0.105), (-0.060, 0.055, -0.090), (-0.115, 0.060, -0.060)],
       0.008, "acero", seg=12, smooth=True)
p.build()

# --- Culata (bandeja: plano de fuego + paredes) -----------------------------------
p = Part("Culata", "carcasa")
prof = [(-0.085, DECK), (0.085, DECK), (0.085, HEAD_TOP), (0.076, HEAD_TOP), (0.076, DECK + 0.012),
        (-0.076, DECK + 0.012), (-0.076, HEAD_TOP), (-0.085, HEAD_TOP)]
p.prism_x(prof, -HALF, HALF, "aluminio")
for sx in (-1, 1):
    p.box((sx * (HALF - 0.004), 0, (DECK + 0.012 + HEAD_TOP) / 2), (0.008, 0.152, HEAD_H - 0.012), "aluminio")
p.box((0, 0.097, DECK + 0.055), (0.200, 0.026, 0.060), "aluminio")                    # colector de escape compacto
for x in CYL_X:
    p.box((x, -0.0875, DECK + 0.070), (0.062, 0.006, 0.052), "aluminio")              # bridas de admision
    for sx in (-1, 1):
        p.bolt((x + sx * 0.026, -0.0905, DECK + 0.092), (0, -1, 0))
        p.bolt((x + sx * 0.026, -0.0905, DECK + 0.048), (0, -1, 0))
for k in range(4):
    p.bolt((-0.090 + 0.060 * k, 0.110, DECK + 0.080), (0, 1, 0), r=0.005, h=0.008)
    p.bolt((-0.090 + 0.060 * k, 0.110, DECK + 0.030), (0, 1, 0), r=0.005, h=0.008)
for k in range(3):
    p.cyl((HALF, -0.045 + 0.045 * k, DECK + 0.030), (HALF + 0.003, -0.045 + 0.045 * k, DECK + 0.030),
          0.012, "acero", seg=20)                                                      # tapones de fundicion
p.build(bevel=0.002)

# --- Tapa de valvulas ---------------------------------------------------------------
VT = HEAD_TOP + 0.060
p = Part("Tapa_Valvulas", "carcasa")
prof = [(-0.0825, HEAD_TOP), (-0.0825, VT), (0.0825, VT), (0.0825, HEAD_TOP),
        (0.0765, HEAD_TOP), (0.0765, VT - 0.006), (-0.0765, VT - 0.006), (-0.0765, HEAD_TOP)]
p.prism_x(prof, -HALF + 0.002, HALF - 0.002, "plastico_negro")
for sx in (-1, 1):
    p.box((sx * (HALF - 0.005), 0, HEAD_TOP + 0.027), (0.006, 0.153, 0.054), "plastico_negro")
for x in (-1.5 * S, -S / 2, S / 2, 1.5 * S):
    p.box((x, 0, VT + 0.002), (0.008, 0.150, 0.005), "plastico_negro")                # nervios
for sy in (-1, 1):
    p.box((0, sy * 0.060, VT + 0.002), (BLOCK_LEN - 0.03, 0.006, 0.005), "plastico_negro")
    for k in range(5):
        p.bolt((-0.128 + 0.064 * k, sy * 0.074, VT), UPZ, h=0.005)
p.cyl((-S / 2, -0.035, VT), (-S / 2, -0.035, VT + 0.010), 0.021, "amarillo", seg=12)  # tapa de llenado
p.box((-S / 2, -0.035, VT + 0.012), (0.034, 0.008, 0.006), "amarillo")
p.build(bevel=0.003)

# --- Tapa de distribucion (placa frontal + marco) ---------------------------------
p = Part("Tapa_Distribucion", "carcasa")
zc0, zc1 = -0.065, VT
zm, zh = (zc0 + zc1) / 2, zc1 - zc0
xm, xw = (X_COVER0 - HALF) / 2, -HALF - X_COVER0
p.box((X_COVER0 + 0.0025, 0, zm), (0.005, 0.180, zh), "aluminio")
p.box((xm, 0.0875, zm), (xw, 0.005, zh), "aluminio")
p.box((xm, -0.0875, zm), (xw, 0.005, zh), "aluminio")
p.box((xm, 0, zc1 - 0.0025), (xw, 0.180, 0.005), "aluminio")
p.box((xm, 0, zc0 + 0.0025), (xw, 0.180, 0.005), "aluminio")
p.xcyl(X_COVER0 - 0.004, X_COVER0, 0, 0, 0.036, "aluminio")                           # reten de cigueñal
for sy in (-1, 1):
    p.xcyl(X_COVER0 - 0.006, X_COVER0, sy * CAM_Y, CAM_Z, 0.034, "aluminio")          # tapas de variadores
    for k in range(5):
        a = 2 * math.pi * k / 5
        p.bolt((X_COVER0 - 0.006, sy * CAM_Y + 0.026 * math.cos(a), CAM_Z + 0.026 * math.sin(a)), DOWNX, r=0.003)
rect_bolts(p, X_COVER0, -0.082, 0.082, zc0 + 0.008, zc1 - 0.008, 4, 7, DOWNX)
p.box((X_COVER0 - 0.008, 0.050, 0.180), (0.016, 0.060, 0.050), "aluminio_oscuro")     # soporte de motor
p.build(bevel=0.002)

# --- Cigueñal (con polea, piñon y volante) ------------------------------------------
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
p.xcyl(X_BELT - 0.014, -HALF, 0, 0, 0.016, "acero")
p.xcyl(X_CHAIN - 0.006, X_CHAIN + 0.006, 0, 0, 0.018, "acero")                        # piñon de distribucion
p.teeth_x(X_CHAIN - 0.005, X_CHAIN + 0.005, 0, 0, 0.019, 19, 0.004, 0.003, "acero")
for k in range(7):                                                                    # polea multi-V
    x0 = X_BELT - 0.014 + k * 0.0038
    p.xcyl(x0, x0 + 0.0022, 0, 0, 0.068, "acero")
    p.xcyl(x0 + 0.0022, x0 + 0.0038, 0, 0, 0.064, "acero")
p.xcyl(X_BELT - 0.016, X_BELT - 0.014, 0, 0, 0.055, "goma")
p.xcyl(X_BELT - 0.019, X_BELT - 0.016, 0, 0, 0.030, "acero")
p.bolt((X_BELT - 0.019, 0, 0), DOWNX, r=0.011, h=0.008, m="acero_pulido")
for k in range(3):
    a = 2 * math.pi * k / 3
    p.xcyl(X_BELT - 0.018, X_BELT - 0.014, 0.042 * math.cos(a), 0.042 * math.sin(a), 0.009, "acero_pulido")
p.xcyl(HALF + 0.005, HALF + 0.013, 0, 0, 0.040, "acero")
p.xcyl(HALF + 0.013, HALF + 0.035, 0, 0, 0.122, "fundicion")                          # volante
p.xcyl(HALF + 0.016, HALF + 0.028, 0, 0, 0.128, "acero")
p.teeth_x(HALF + 0.016, HALF + 0.028, 0, 0, 0.130, 84, 0.006, 0.0045, "acero")        # corona de arranque
p.xcyl(HALF + 0.035, HALF + 0.038, 0, 0, 0.105, "acero")                              # superficie de friccion
p.xcyl(HALF + 0.038, HALF + 0.040, 0, 0, 0.060, "fundicion")
for k in range(6):
    a = 2 * math.pi * k / 6
    p.bolt((HALF + 0.040, 0.030 * math.cos(a), 0.030 * math.sin(a)), UPX, r=0.006, h=0.005)
    p.xcyl(HALF + 0.038, HALF + 0.041, 0.113 * math.cos(a + 0.3), 0.113 * math.sin(a + 0.3), 0.005, "acero_pulido", seg=12)
crank = p.build()

# --- Pistones y bielas --------------------------------------------------------------
Z_REF = R + L
pistons, rods = [], []
for i, x in enumerate(CYL_X):
    o = (x, 0, Z_REF)
    rp = BORE / 2 - 0.0004
    p = Part(f"Piston_{i + 1}", "interno", origin=o)
    p.cyl((x, 0, Z_REF + 0.008), (x, 0, Z_REF + COMP), rp, "aluminio", seg=36)          # cabeza
    p.hollow((x, 0, Z_REF - 0.024), (x, 0, Z_REF + 0.008), rp - 0.0008, rp - 0.0045, "aluminio", seg=36)  # falda
    p.cyl((x, 0, Z_REF + COMP), (x, 0, Z_REF + COMP + 0.0006), 0.024, "carbon", seg=32)  # camara en la cabeza
    for dz, mt in ((0.025, "acero_pulido"), (0.020, "acero_pulido"), (0.014, "acero")):
        p.cyl((x, 0, Z_REF + dz - 0.0008), (x, 0, Z_REF + dz + 0.0008), BORE / 2 - 0.0001, mt, seg=36)
    p.xcyl(x - 0.030, x + 0.030, 0, Z_REF, 0.009, "acero_pulido")                       # bulon
    for sx in (-1, 1):
        p.xcyl(x + sx * 0.013, x + sx * 0.026, 0, Z_REF, 0.014, "aluminio", seg=24)     # alojamientos de bulon
    pistons.append(p.build())

    p = Part(f"Biela_{i + 1}", "interno", origin=o)
    p.hollow((x - 0.010, 0, Z_REF), (x + 0.010, 0, Z_REF), 0.014, 0.009, "acero")
    p.hollow((x - 0.010, 0, Z_REF - L), (x + 0.010, 0, Z_REF - L), 0.030, R_PIN, "acero")
    zb0, zb1 = Z_REF - L + 0.028, Z_REF - 0.012
    for sy in (-1, 1):                                                                 # alma en doble T
        p.box((x, sy * 0.010, (zb0 + zb1) / 2), (0.014, 0.004, zb1 - zb0), "acero")
    p.box((x, 0, (zb0 + zb1) / 2), (0.005, 0.018, zb1 - zb0), "acero")
    for sy in (-1, 1):                                                                 # tornillos de tapa
        p.cyl((x, sy * 0.027, Z_REF - L - 0.022), (x, sy * 0.027, Z_REF - L + 0.016), 0.0045, "acero_pulido", seg=6)
    rods.append(p.build())

# --- Eje de balanceo ----------------------------------------------------------------
BAL = (0, -0.098, 0.020)
p = Part("Eje_Balanceo", "interno", origin=BAL)
p.xcyl(-HALF + 0.010, HALF - 0.010, BAL[1], BAL[2], 0.009, "acero")
p.xcyl(-0.125, -0.085, BAL[1], BAL[2] + 0.007, 0.0135, "acero")
p.xcyl(0.085, 0.125, BAL[1], BAL[2] - 0.007, 0.0135, "acero")
for x in (-0.135, 0.0, 0.135):
    p.xcyl(x - 0.006, x + 0.006, BAL[1], BAL[2], 0.012, "acero_pulido")
balance = p.build()

# --- Arboles de levas y valvulas ------------------------------------------------------
cams, valves = [], []
for cam_name, tag, ysign, peak, rh in (("Arbol_Admision", "Adm", -1, 470.0, 0.0150),
                                       ("Arbol_Escape", "Esc", 1, 250.0, 0.0130)):
    cy = ysign * CAM_Y
    C0 = Vector((0, cy, CAM_Z))
    H0 = Vector((0, ysign * 0.017, DECK + 0.004))
    d = (C0 - H0).normalized()                       # eje del vastago, hacia la leva
    a_peak = math.atan2(d.y, -d.z)                   # nariz apuntando al botador
    psi = []
    p = Part(cam_name, "interno", origin=C0)
    p.xcyl(X_CHAIN - 0.006, HALF - 0.012, cy, CAM_Z, 0.010, "acero")
    p.xcyl(X_CHAIN - 0.005, X_CHAIN + 0.005, cy, CAM_Z, 0.036, "acero")                  # piñon 2:1
    p.teeth_x(X_CHAIN - 0.005, X_CHAIN + 0.005, cy, CAM_Z, 0.0375, 38, 0.004, 0.003, "acero")
    p.xcyl(X_CHAIN - 0.013, X_CHAIN - 0.005, cy, CAM_Z, 0.030, "aluminio_oscuro")       # variador de fase
    for x in (-1.5 * S, -S / 2, S / 2, 1.5 * S):
        p.xcyl(x - 0.007, x + 0.007, cy, CAM_Z, 0.0135, "acero_pulido")                  # apoyos
    for i, x in enumerate(CYL_X):
        fire = (-PHASE[i]) % (2 * math.pi)
        ps = a_peak - (fire + math.radians(peak)) / 2
        psi.append(ps)
        ld = pin_dir(ps)
        for sx in (-1, 1):
            xl = x + sx * 0.019
            p.xcyl(xl - 0.006, xl + 0.006, cy, CAM_Z, RB, "acero_pulido")
            p.xcyl(xl - 0.006, xl + 0.006, cy + ld.y * ECC / 2, CAM_Z + ld.z * ECC / 2, (RB + RN) / 2, "acero_pulido")
            p.xcyl(xl - 0.006, xl + 0.006, cy + ld.y * ECC, CAM_Z + ld.z * ECC, RN, "acero_pulido")
    cams.append(p.build())

    springs = Part(f"Resortes_{tag}", "interno")
    for i, x in enumerate(CYL_X):
        for j, sx in enumerate((-1, 1)):
            off = Vector((x + sx * 0.019, 0, 0))
            H, C = H0 + off, C0 + off
            p = Part(f"Valvula_{tag}_{i + 1}{'ab'[j]}", "interno", origin=H)
            p.cyl(H, H + d * 0.0025, rh, "acero", seg=28)
            p.tube([H + d * 0.0025, H + d * 0.014], [rh * 0.85, 0.003], "acero", seg=28)
            p.cyl(H + d * 0.010, C - d * (RB + 0.010), 0.003, "acero_pulido", seg=10)
            p.cyl(C - d * (RB + 0.013), C - d * RB, 0.0125, "acero_pulido", seg=24)       # botador
            valves.append((p.build(), H, d, psi[i]))
            springs.helix(C - d * (RB + 0.046), C - d * (RB + 0.013), 0.0095, 5, 0.0014, "acero")
            springs.hollow(C - d * (RB + 0.060), C - d * (RB + 0.046), 0.0055, 0.0032, "bronce", seg=16)  # guia
    springs.build()

# --- Cadena de distribucion, guias y tensor -------------------------------------------
p = Part("Cadena", "interno")
loop = hull_loop([(0, 0, 0.021), (-CAM_Y, CAM_Z, 0.040), (CAM_Y, CAM_Z, 0.040)], X_CHAIN)
p.tube(loop, 0.0032, "acero", seg=8, cyclic=True)
for sy in (-1, 1):
    a = Vector((X_CHAIN, sy * 0.030, 0.045))
    b = Vector((X_CHAIN, sy * 0.088, CAM_Z - 0.035))
    mid = a.lerp(b, 0.5) + Vector((0, sy * 0.002, 0))
    p.tube([a, mid, b], 0.0042, "guia", seg=8, smooth=True)
p.cyl((X_CHAIN, -0.086, 0.150), (X_CHAIN, -0.066, 0.156), 0.007, "acero_pulido", seg=16)  # tensor hidraulico
p.build()

# --- Bobinas, bujias y cableado ---------------------------------------------------------
p = Part("Bobinas", "auxiliar")
for x in CYL_X:
    p.cyl((x, 0, DECK + 0.001), (x, 0, DECK + 0.016), 0.0055, "acero_pulido", seg=12)   # electrodo / rosca
    p.cyl((x, 0, DECK + 0.016), (x, 0, DECK + 0.030), 0.008, "acero", seg=6)
    p.cyl((x, 0, DECK + 0.030), (x, 0, DECK + 0.075), 0.0065, "ceramica", seg=16)
    p.cyl((x, 0, DECK + 0.075), (x, 0, VT + 0.004), 0.012, "plastico_negro", seg=20)
    p.box((x, 0.012, VT + 0.013), (0.030, 0.056, 0.018), "plastico_negro")
    p.box((x, 0.046, VT + 0.013), (0.018, 0.012, 0.012), "rojo")
    p.bolt((x, -0.008, VT + 0.022), UPZ, r=0.004)
    p.tube([(x, 0.052, VT + 0.013), (x, 0.066, VT + 0.015), (x + 0.010, 0.072, VT + 0.012)],
           0.0028, "goma", seg=8, smooth=True)
p.xcyl(-0.100, 0.135, 0.072, VT + 0.012, 0.005, "goma", seg=10)                        # mazo de cables
p.build(bevel=0.0015)

# --- Inyeccion directa ------------------------------------------------------------------
p = Part("Inyeccion", "auxiliar")
p.xcyl(-0.115, 0.115, -0.094, DECK + 0.032, 0.008, "acero_pulido")
for x in CYL_X:
    p.cyl((x, -0.094, DECK + 0.032), (x, -0.050, DECK + 0.010), 0.006, "acero_pulido", seg=12)
    p.box((x, -0.098, DECK + 0.044), (0.014, 0.012, 0.012), "plastico_negro")
p.box((0.112, -CAM_Y, VT + 0.018), (0.045, 0.045, 0.036), "acero")                     # bomba de alta presion
p.cyl((0.112, -CAM_Y, VT + 0.036), (0.112, -CAM_Y, VT + 0.050), 0.012, "acero_pulido", seg=20)
p.tube([(0.112, -0.066, VT + 0.015), (0.128, -0.105, HEAD_TOP + 0.030),
        (0.122, -0.100, DECK + 0.052), (0.112, -0.094, DECK + 0.032)], 0.003, "acero_pulido", seg=8, smooth=True)
p.build(bevel=0.001)

# --- Admision ---------------------------------------------------------------------
PLN_Y, PLN_Z = -0.205, DECK + 0.060
p = Part("Admision", "auxiliar")
p.xcyl(-0.125, 0.125, PLN_Y, PLN_Z, 0.038, "plastico_negro")
for x in (-1.5 * S, -S / 2, S / 2):
    p.xcyl(x - 0.003, x + 0.003, PLN_Y, PLN_Z, 0.041, "plastico_negro")                # nervios del plenum
for x in CYL_X:
    p.tube([(x, PLN_Y + 0.010, PLN_Z + 0.022), (x, -0.165, PLN_Z + 0.060),
            (x, -0.122, PLN_Z + 0.058), (x, -0.090, DECK + 0.072)], 0.019, "plastico_negro", seg=16, smooth=True)
p.xcyl(0.125, 0.178, PLN_Y, PLN_Z, 0.032, "aluminio")                                 # cuerpo de mariposa
p.box((0.150, PLN_Y, PLN_Z), (0.012, 0.080, 0.080), "aluminio")
for sy in (-1, 1):
    for sz in (-1, 1):
        p.bolt((0.156, PLN_Y + sy * 0.032, PLN_Z + sz * 0.032), UPX)
p.box((0.150, PLN_Y, PLN_Z + 0.052), (0.044, 0.046, 0.032), "plastico_negro")         # motor de mariposa
p.hollow((0.178, PLN_Y, PLN_Z), (0.215, PLN_Y, PLN_Z), 0.036, 0.030, "goma")           # manguito de entrada
p.torus((0.186, PLN_Y, PLN_Z), UPX, 0.0365, 0.002, "acero_pulido")
p.cyl((-0.060, PLN_Y, PLN_Z + 0.036), (-0.060, PLN_Y, PLN_Z + 0.052), 0.008, "plastico_negro", seg=12)  # sensor MAP
p.tube([(-0.110, -0.050, VT + 0.002), (-0.110, -0.110, VT + 0.012), (-0.105, -0.175, PLN_Z + 0.060),
        (-0.100, PLN_Y, PLN_Z + 0.036)], 0.006, "goma", seg=10, smooth=True)           # ventilacion de carter
p.build(bevel=0.002)

# --- Turbocompresor ----------------------------------------------------------------
TY, TZ = 0.190, DECK - 0.008
EXH_Z = DECK + 0.055
p = Part("Turbo", "auxiliar")
m0 = p.volute_x(-0.030, TY, TZ, 0.036, 0.0245, 0.009, 0.060, -1, 90, "fundicion")      # voluta de turbina
p.cyl((-0.030, 0.108, EXH_Z), m0, 0.0245, "fundicion")
p.box((-0.030, 0.112, EXH_Z), (0.070, 0.008, 0.070), "fundicion")                     # brida al colector
for sx in (-1, 1):
    for sz in (-1, 1):
        p.bolt((-0.030 + sx * 0.028, 0.116, EXH_Z + sz * 0.028), (0, 1, 0), r=0.005, h=0.006)
p.xcyl(-0.052, -0.008, TY, TZ, 0.040, "fundicion")
p.hollow((-0.080, TY, TZ), (-0.052, TY, TZ), 0.031, 0.025, "fundicion")               # salida de turbina
p.torus((-0.080, TY, TZ), UPX, 0.032, 0.003, "acero_pulido")                          # abrazadera V
p.xcyl(-0.008, 0.046, TY, TZ, 0.026, "acero")                                         # cuerpo central
p.xcyl(0.010, 0.030, TY, TZ, 0.031, "acero")
m1 = p.volute_x(0.068, TY, TZ, 0.042, 0.019, 0.007, 0.050, -1, -90, "aluminio")        # voluta de compresor
p.xcyl(0.046, 0.086, TY, TZ, 0.046, "aluminio")
p.torus((0.048, TY, TZ), UPX, 0.047, 0.003, "acero_pulido")
p.hollow((0.086, TY, TZ), (0.140, TY, TZ), 0.030, 0.0255, "aluminio")                 # entrada de aire
p.tube([m1, m1 + Vector((0.004, 0.022, -0.010)), m1 + Vector((0.030, 0.030, -0.055)),
        m1 + Vector((0.085, 0.015, -0.085))], 0.019, "aluminio", seg=16, smooth=True)  # hacia el intercooler
p.box((0.030, TY + 0.012, TZ + 0.078), (0.052, 0.046, 0.040), "plastico_negro")       # actuador electrico de wastegate
p.cyl((0.004, TY + 0.012, TZ + 0.072), (-0.045, TY + 0.012, TZ + 0.052), 0.003, "acero_pulido", seg=8)
p.cyl((-0.045, TY + 0.012, TZ + 0.052), (-0.045, TY, TZ + 0.040), 0.005, "acero", seg=10)
p.tube([(0.020, TY, TZ + 0.026), (0.020, 0.160, TZ + 0.060), (0.020, 0.115, TZ + 0.070),
        (0.020, 0.086, TZ + 0.062)], 0.004, "acero_pulido", seg=8, smooth=True)       # alimentacion de aceite
p.tube([(0.020, TY, TZ - 0.026), (0.020, 0.150, TZ - 0.070), (0.020, 0.095, TZ - 0.120)],
       0.007, "acero", seg=10, smooth=True)                                           # retorno de aceite
p.build()

p = Part("Rotor_Turbo", "auxiliar", origin=(0.100, TY, TZ))
p.tube([(0.088, TY, TZ), (0.124, TY, TZ)], [0.013, 0.004], "acero_pulido", seg=20)
p.bolt((0.124, TY, TZ), UPX, r=0.004, h=0.005)
for k in range(9):
    a = 2 * math.pi * k / 9
    rot = Matrix.Rotation(a, 4, "X") @ Matrix.Rotation(math.radians(24), 4, "Z")
    p.box((0.102, TY - 0.015 * math.sin(a), TZ + 0.015 * math.cos(a)), (0.024, 0.0016, 0.018), "acero_pulido", rot=rot)
rotor = p.build()

# --- Escape -----------------------------------------------------------------------
CAT_Y = TY + 0.005
p = Part("Escape", "auxiliar")
p.tube([(-0.080, TY, TZ), (-0.108, TY, TZ - 0.003), (-0.128, TY + 0.003, TZ - 0.030),
        (-0.128, CAT_Y, TZ - 0.060)], 0.028, "inox_escape", seg=18, smooth=True)
p.tube([(-0.128, CAT_Y, TZ - 0.060), (-0.128, CAT_Y, TZ - 0.080)], [0.028, 0.050], "inox_escape", seg=32)
p.cyl((-0.128, CAT_Y, TZ - 0.080), (-0.128, CAT_Y, 0.030), 0.050, "inox_escape")       # catalizador
for z in (TZ - 0.095, (TZ - 0.080 + 0.030) / 2, 0.045):
    p.torus((-0.128, CAT_Y, z), UPZ, 0.0505, 0.0025, "acero")
p.tube([(-0.128, CAT_Y, 0.030), (-0.128, CAT_Y, -0.010)], [0.050, 0.028], "inox_escape", seg=32)
p.cyl((-0.128, CAT_Y, -0.010), (-0.128, CAT_Y, -0.018), 0.042, "acero", seg=24)        # brida
p.cyl((-0.128, CAT_Y + 0.028, TZ - 0.060), (-0.128, CAT_Y + 0.060, TZ - 0.045), 0.006, "acero_pulido", seg=6)  # sonda lambda
p.tube([(-0.128, CAT_Y + 0.060, TZ - 0.045), (-0.120, CAT_Y + 0.075, TZ - 0.010), (-0.100, CAT_Y + 0.060, TZ + 0.040)],
       0.0025, "goma", seg=8, smooth=True)
p.build()

# --- Accesorios y correa ------------------------------------------------------------
ALT = (-0.165, 0.120)
AC = (0.130, -0.090)
p = Part("Accesorios", "auxiliar")
for k in range(8):                                                                    # alternador (carcasa aletada)
    x0 = -0.130 + k * 0.0105
    p.xcyl(x0, x0 + 0.0065, ALT[0], ALT[1], 0.052, "aluminio")
    p.xcyl(x0 + 0.0065, x0 + 0.0105, ALT[0], ALT[1], 0.047, "cobre" if 2 <= k <= 4 else "aluminio")
p.xcyl(-0.046, -0.036, ALT[0], ALT[1], 0.040, "plastico_negro")
p.xcyl(X_BELT + 0.010, -0.130, ALT[0], ALT[1], 0.008, "acero")
for k in range(5):
    x0 = X_BELT - 0.010 + k * 0.004
    p.xcyl(x0, x0 + 0.0024, ALT[0], ALT[1], 0.026, "acero")
    p.xcyl(x0 + 0.0024, x0 + 0.004, ALT[0], ALT[1], 0.023, "acero")
p.box((-0.088, -0.089, 0.120), (0.060, 0.062, 0.040), "aluminio_oscuro")
p.xcyl(-0.130, -0.030, AC[0], AC[1], 0.045, "aluminio")                                # compresor A/C
p.xcyl(-0.100, -0.094, AC[0], AC[1], 0.048, "aluminio_oscuro")
p.xcyl(-0.060, -0.054, AC[0], AC[1], 0.048, "aluminio_oscuro")
p.xcyl(X_BELT + 0.010, -0.130, AC[0], AC[1], 0.012, "acero")
for k in range(5):
    x0 = X_BELT - 0.010 + k * 0.004
    p.xcyl(x0, x0 + 0.0024, AC[0], AC[1], 0.050, "acero")
    p.xcyl(x0 + 0.0024, x0 + 0.004, AC[0], AC[1], 0.047, "acero")
p.xcyl(X_BELT - 0.014, X_BELT - 0.010, AC[0], AC[1], 0.036, "acero_pulido")            # embrague
for sy in (0.012, -0.012):
    p.cyl((-0.045, AC[0] + sy, AC[1] + 0.040), (-0.045, AC[0] + sy, AC[1] + 0.058), 0.008, "aluminio", seg=12)
p.box((-0.080, 0.092, -0.075), (0.080, 0.030, 0.050), "aluminio_oscuro")
p.cyl((0.070, 0.088, -0.010), (0.070, 0.150, -0.010), 0.034, "filtro")                 # filtro de aceite
p.cyl((0.070, 0.150, -0.010), (0.070, 0.158, -0.010), 0.030, "filtro")
p.bolt((0.070, 0.158, -0.010), (0, 1, 0), r=0.012, h=0.008, m="filtro")
p.box((HALF + 0.015, 0.020, DECK + 0.055), (0.030, 0.070, 0.060), "plastico_negro")    # termostato
p.xcyl(HALF + 0.030, HALF + 0.050, 0.020, DECK + 0.055, 0.016, "plastico_negro")
p.tube([(HALF + 0.045, 0.020, DECK + 0.055), (HALF + 0.085, 0.022, DECK + 0.058),
        (HALF + 0.110, 0.045, DECK + 0.085), (HALF + 0.112, 0.085, DECK + 0.110)], 0.018, "goma", seg=16, smooth=True)
p.torus((HALF + 0.052, 0.020, DECK + 0.055), UPX, 0.0185, 0.002, "acero_pulido")
p.xcyl(0.020, 0.140, -0.150, -0.045, 0.034, "acero")                                   # motor de arranque
p.xcyl(0.130, HALF + 0.004, -0.150, -0.045, 0.026, "aluminio")
p.xcyl(0.040, 0.115, -0.150, 0.008, 0.019, "acero")                                    # solenoide
p.xcyl(0.012, 0.020, -0.150, -0.045, 0.030, "plastico_negro")
p.box((0.130, -0.118, -0.040), (0.016, 0.050, 0.060), "aluminio")
p.tube([(0.060, WALL_UP + 0.004, 0.110), (0.060, WALL_UP + 0.030, 0.200), (0.060, 0.125, DECK + 0.125)],
       0.004, "acero_pulido", seg=8, smooth=True)                                      # varilla de nivel
p.torus((0.060, 0.125, DECK + 0.137), UPX, 0.012, 0.003, "amarillo", n=20, seg=8)
p.build(bevel=0.0015)

p = Part("Correa", "auxiliar")
loop = hull_loop([(0, 0, 0.0685), (ALT[0], ALT[1], 0.0265), (AC[0], AC[1], 0.0505)], X_BELT)
for dx in (-0.006, 0.0, 0.006):
    p.tube([v + Vector((dx, 0, 0)) for v in loop], 0.0032, "goma", seg=6, cyclic=True)
p.build()

# --- Animacion: 720 grados de cigueñal ------------------------------------------------
import bpy  # noqa: E402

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
    for obj, H, d, ps in valves:
        ld = pin_dir(ps + th / 2)
        lift = max(0.0, ECC * ld.dot(-d) + RN - RB)
        obj.location = H - d * lift
        obj.keyframe_insert("location", frame=frame)
scene.frame_set(1)
# --- Guardar y exportar ----------------------------------------------------------------
exportar(PRM["archivo"], {"orden_encendido": ORDER, "cil_x": CYL_X, "plano_junta": DECK, "diametro": BORE,
                       "carrera": STROKE, "biela": L, "grados_por_clip": 720})
