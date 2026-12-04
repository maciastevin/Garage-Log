"""
Builds public/anatomy/bp3d.json for the 3D body view from BodyParts3D meshes
(BodyParts3D, (c) 2008 Life Science Integrated Database Center, CC BY-SA 2.1 JP;
STL copies from github.com/Kevin-Mattheus-Moerman/BodyParts3D).

Usage: python3 scripts/build-anatomy.py <dir with FMA*.stl> scripts/anatomy-keep.tsv [out.json]

Each part gets: an id the app colours by (muscle groups from src/engine/anatomy.ts), the body segment it moves
with, and a simplified mesh in scene metres (x = person's left, y = up, z = forward), quantised to int16.
Also writes the model's own joint centres, which the app maps onto the measured joints segment by segment.
"""
import base64, json, re, sys
import numpy as np, trimesh, fast_simplification

src, keep = sys.argv[1], sys.argv[2]
rows = [l.rstrip("\n").split("\t") for l in open(keep) if l.strip()]

# label → (group id, display name, kind); first match wins. {s} = side.
RULES = [
    # foot and lower leg (ahead of the forearm "flexor digitorum" rule)
    (r"calcaneal tendon", "achilles-{s}", "muscle"),
    (r"long plantar ligament", "plantarLigament-{s}", "bone"),
    (r"abductor hallucis|adductor hallucis|flexor hallucis brevis|flexor digitorum brevis|flexor accessorius|lumbrical of (left|right) foot|interosseous of (left|right) foot|digiti minimi (brevis )?of (left|right) foot", "footIntrinsic-{s}", "muscle"),
    (r"extensor digitorum brevis|extensor hallucis brevis", "footDorsal-{s}", "muscle"),
    (r"extensor digitorum longus|extensor hallucis longus|fibularis tertius", "toeExtensors-{s}", "muscle"),
    (r"flexor digitorum longus|flexor hallucis longus", "toeFlexors-{s}", "muscle"),
    (r"tibialis anterior", "tibAnt-{s}", "muscle"),
    (r"tibialis posterior", "tibPost-{s}", "muscle"),
    (r"fibularis (longus|brevis)", "peroneal-{s}", "muscle"),
    (r"popliteus|plantaris", "calf-{s}", "muscle"),
    # hip, neck, jaw, forearm
    (r"gluteus minimus", "gluteMin-{s}", "muscle"),
    (r"piriformis|gemellus|obturator (internus|externus)|quadratus femoris", "deepRotators-{s}", "muscle"),
    (r"pectineus", "adductor-{s}", "muscle"),
    (r"scalenus", "scalenes-{s}", "muscle"),
    (r"longus capitis", "deepNeckFlexors", "muscle"),
    (r"rectus capitis|obliquus capitis", "suboccipitals-{s}", "muscle"),
    (r"masseter|temporalis", "jawMuscles-{s}", "muscle"),
    (r"multifidus", "erector-{s}", "muscle"),
    (r"subclavius", "pecMinor-{s}", "muscle"),
    (r"anconeus", "triceps-{s}", "muscle"),
    (r"extensor carpi|extensor digitorum$|supinator|pronator quadratus|palmaris", "forearm-{s}", "muscle"),
    (r"linea alba", "abs", "muscle"),
    (r"costal cartilage", "ribCartilage-{s}", "bone"),
    (r"inguinal ligament", "inguinal-{s}", "bone"),
    (r"xiphoid|manubrium", "sternum", "bone"),
    (r"phalanx of (left|right) .*(finger|thumb)|scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate", "hand-{s}", "bone"),
    (r"phalanx of (left|right)? ?.*toe", "toes-{s}", "bone"),
    (r"sesamoid bone of (left|right) foot", "foot-{s}", "bone"),
    (r"descending part of (left|right) trapezius", "upperTrap-{s}", "muscle"),
    (r"(transverse|ascending) part of (left|right) trapezius", "midBack-{s}", "muscle"),
    (r"(left|right) rhomboid", "midBack-{s}", "muscle"),
    (r"(left|right) sternocleidomastoid", "scm-{s}", "muscle"),
    (r"longus colli", "deepNeckFlexors", "muscle"),
    (r"(left|right) pectoralis major|pectoralis major", "pec-{s}", "muscle"),
    (r"(left|right) pectoralis minor", "pecMinor-{s}", "muscle"),
    (r"deltoid", "deltoid-{s}", "muscle"),
    (r"(left|right) latissimus dorsi", "lat-{s}", "muscle"),
    (r"rectus abdominis", "abs", "muscle"),
    (r"(left|right) (external|internal) oblique", "oblique-{s}", "muscle"),
    (r"(left|right) quadratus lumborum", "ql-{s}", "muscle"),
    (r"(left|right) gluteus maximus", "gluteMax-{s}", "muscle"),
    (r"(left|right) gluteus medius", "gluteMed-{s}", "muscle"),
    (r"(left|right) (psoas major|iliacus)", "hipFlexor-{s}", "muscle"),
    (r"(left|right) (rectus femoris|vastus)", "quad-{s}", "muscle"),
    (r"biceps femoris|(left|right) (semitendinosus|semimembranosus)", "hamstring-{s}", "muscle"),
    (r"(left|right) (adductor (longus|brevis|magnus)|gracilis)", "adductor-{s}", "muscle"),
    (r"gastrocnemius|(left|right) soleus", "calf-{s}", "muscle"),
    (r"biceps brachii", "biceps-{s}", "muscle"),
    (r"triceps brachii", "triceps-{s}", "muscle"),
    (r"(left|right) serratus anterior", "serratus-{s}", "muscle"),
    (r"(left|right) (infraspinatus|supraspinatus|teres minor|teres major|subscapularis)", "rotatorCuff-{s}", "muscle"),
    (r"(left|right) levator scapulae", "levatorScap-{s}", "muscle"),
    (r"(left|right) splenius", "splenius-{s}", "muscle"),
    (r"(left|right) (iliocostalis|longissimus|spinalis|semispinalis)", "erector-{s}", "muscle"),
    (r"(left|right) sartorius", "sartorius-{s}", "muscle"),
    (r"(left|right) (tensor fasciae latae|iliotibial tract)", "itBand-{s}", "muscle"),
    (r"(left|right) (tibialis anterior|fibularis|tibialis posterior)", "shin-{s}", "muscle"),
    (r"(left|right) (brachialis|coracobrachialis)", "brachialis-{s}", "muscle"),
    (r"brachioradialis|pronator teres|flexor carpi|flexor digitorum", "forearm-{s}", "muscle"),
    # bones
    (r"(frontal|parietal|occipital|temporal|sphenoid|zygomatic|nasal) bone|maxilla", "skull", "bone"),
    (r"mandible", "jaw", "bone"),
    (r"cervical vertebra|disk of (third|fourth|fifth|sixth|seventh) cervical|disk of axis", "neck", "bone"),
    (r"vertebra|intervertebral disk|sacrum", "spine", "bone"),
    (r"(left|right) .* rib", "ribs-{s}", "bone"),
    (r"sternum", "sternum", "bone"),
    (r"(left|right) clavicle", "clavicle-{s}", "bone"),
    (r"(left|right) scapula", "scapula-{s}", "bone"),
    (r"(left|right) hip bone", "pelvis-{s}", "bone"),
    (r"(left|right) humerus", "humerus-{s}", "bone"),
    (r"(left|right) (radius|ulna)", "forearmBones-{s}", "bone"),
    (r"metacarpal", "hand-{s}", "bone"),
    (r"(left|right) femur", "femur-{s}", "bone"),
    (r"(left|right) patella", "patella-{s}", "bone"),
    (r"(left|right) (tibia|fibula)", "shinBones-{s}", "bone"),
    (r"(talus|calcaneus|navicular|cuboid|cuneiform|metatarsal|toe)", "foot-{s}", "bone"),
]

# group → segment it moves with
def segment(gid, label):
    g = gid.split("-")[0]
    side = "-" + gid.split("-")[1] if "-" in gid else ""
    if g in ("skull", "jaw"): return "head"
    if g in ("neck", "scm", "splenius", "deepNeckFlexors"): return "neck"
    if g == "spine":
        return "pelvis" if re.search(r"sacrum|fifth lumbar", label, re.I) else "trunk"
    if g in ("gluteMin", "deepRotators", "inguinal"): return "pelvis" + side
    if g in ("jawMuscles",): return "head"
    if g in ("scalenes", "suboccipitals"): return "neck"
    if g in ("achilles", "tibAnt", "tibPost", "peroneal", "toeFlexors", "toeExtensors"): return "shank" + side
    if g in ("footIntrinsic", "footDorsal", "plantarLigament"): return "foot" + side
    if g == "toes": return "toes" + side
    if g in ("pelvis", "gluteMax", "gluteMed", "hipFlexor", "ql", "itBand") and not (g == "itBand" and "tract" in label.lower()): return "pelvis" + side
    if g in ("humerus", "deltoid", "biceps", "triceps", "brachialis"): return "upperArm" + side
    if g in ("forearmBones", "hand", "forearm"): return "forearm" + side
    if g in ("femur", "patella", "quad", "hamstring", "adductor", "sartorius", "itBand"): return "thigh" + side
    if g in ("shinBones", "calf", "shin"): return "shank" + side
    if g == "foot": return "foot" + side
    return "trunk"

def side_of(label):
    m = re.search(r"\b(left|right)\b", label, re.I)
    return m.group(1).lower() if m else None

parts = {}
joints_src = {}
for fma, label in rows:
    gid = kind = None
    for pat, g, k in RULES:
        if re.search(pat, label, re.I):
            s = side_of(label)
            if "{s}" in g and not s: continue
            gid, kind = g.replace("{s}", s or ""), k
            break
    if not gid: continue
    m = trimesh.load(f"{src}/{fma}.stl", force="mesh")
    v = np.asarray(m.vertices, dtype=np.float64)
    # BodyParts3D: mm, x = left, y = posterior, z = up  →  scene metres: x = left, y = up, z = forward
    v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], axis=1) / 1000.0
    f = np.asarray(m.faces, dtype=np.int64)
    joints_src[label.lower()] = v
    big = re.search(r"femur|tibia|humerus|hip bone|frontal|parietal|occipital|temporal|mandible|maxilla|sphenoid|scapula|gluteus maximus|latissimus|pectoralis major|trapezius|vastus|rectus femoris|gastrocnemius|external oblique|rectus abdominis|deltoid|biceps femoris|semitendinosus|semimembranosus|adductor magnus|soleus|sacrum|serratus anterior|iliacus|psoas", label, re.I)
    tiny = re.search(r"phalanx|disk|cuneiform|navicular|cuboid|metacarpal|metatarsal|patella|longus colli|lumbrical|interosseous|sesamoid|scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate|rectus capitis|obliquus capitis", label, re.I)
    target = 1500 if big else 110 if tiny else 420
    if len(f) > target:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=target)
    p = parts.setdefault(gid, {"kind": kind, "seg": segment(gid, label), "labels": [], "v": [], "f": [], "n": 0})
    p["labels"].append(label)
    p["f"].append(np.asarray(f) + p["n"])
    p["v"].append(np.asarray(v))
    p["n"] += len(v)

def centroid(pts): return pts.mean(axis=0)
def top(pts, frac): z = pts[:, 1]; return pts[z >= z.max() - (z.max() - z.min()) * frac]
def bottom(pts, frac): z = pts[:, 1]; return pts[z <= z.min() + (z.max() - z.min()) * frac]

J = {}
for s in ("left", "right"):
    fem = joints_src[f"{s} femur"]; tib = joints_src[f"{s} tibia"]; hum = joints_src[f"{s} humerus"]; rad = joints_src[f"{s} radius"]
    head = top(fem, 0.08); head = head[np.abs(head[:, 0]) <= np.median(np.abs(head[:, 0]))]  # medial half = femoral head
    J[f"hip-{s}"] = centroid(head)
    J[f"knee-{s}"] = (centroid(bottom(fem, 0.03)) + centroid(top(tib, 0.03))) / 2
    J[f"ankle-{s}"] = centroid(joints_src[f"{s} talus"])
    cal = joints_src[f"{s} calcaneus"]; J[f"heel-{s}"] = cal[cal[:, 2] <= cal[:, 2].min() + 0.01].mean(axis=0)
    toe = joints_src[f"distal phalanx of {s} second toe"]; J[f"toe-{s}"] = toe[toe[:, 2] >= toe[:, 2].max() - 0.004].mean(axis=0)
    J[f"shoulder-{s}"] = centroid(top(hum, 0.06))
    J[f"elbow-{s}"] = centroid(bottom(hum, 0.04))
    J[f"wrist-{s}"] = centroid(bottom(rad, 0.03))
    J[f"ear-{s}"] = centroid(joints_src[f"{s} temporal bone"])
J["nose"] = (centroid(joints_src["left nasal bone"]) + centroid(joints_src["right nasal bone"])) / 2
J["c7"] = centroid(joints_src["seventh cervical vertebra"])
for s in ("left", "right"):
    heads = []
    for k, v in joints_src.items():
        if "metatarsal" in k and s in k.split():
            heads.append(v[v[:, 2] >= v[:, 2].max() - 0.008].mean(axis=0))
    J[f"mtp-{s}"] = np.mean(heads, axis=0)
    nav = next(v for k, v in joints_src.items() if "navicular" in k and s in k.split())
    J[f"arch-{s}"] = centroid(nav)
J["l1"] = centroid(joints_src["first lumbar vertebra"])
for s in ("left", "right"):
    cl = joints_src[f"{s} clavicle"]
    J[f"sc-{s}"] = centroid(cl[np.abs(cl[:, 0]) <= np.abs(cl[:, 0]).min() + 0.012])  # medial end = sternoclavicular joint

origin = (J["hip-left"] + J["hip-right"]) / 2
Q = 1 / 30000.0  # int16 step: ~0.03 mm, range ±1.09 m around the hips
out = {
    "credit": "BodyParts3D, (c) 2008 Life Science Integrated Database Center, licensed CC BY-SA 2.1 Japan",
    "q": Q,
    "joints": {k: [round(float(x), 4) for x in (v - origin)] for k, v in J.items()},
    "parts": [],
}
total_tris = 0
for gid, p in sorted(parts.items()):
    v = np.concatenate(p["v"]) - origin
    f = np.concatenate(p["f"])
    qv = np.clip(np.round(v / Q), -32767, 32767).astype("<i2")
    idx = f.astype("<u2" if p["n"] < 65535 else "<u4")
    total_tris += len(f)
    out["parts"].append({
        "id": gid, "kind": p["kind"], "seg": p["seg"],
        "pos": base64.b64encode(qv.tobytes()).decode(), "idx": base64.b64encode(idx.tobytes()).decode(), "i32": p["n"] >= 65535,
    })
json.dump(out, open(sys.argv[3] if len(sys.argv) > 3 else "bp3d.json", "w"), separators=(",", ":"))
print(f"{len(out['parts'])} parts, {total_tris} triangles")
