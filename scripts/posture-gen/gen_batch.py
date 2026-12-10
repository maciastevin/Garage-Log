"""Build the generated-people test set: posed meshes, render jobs and true points.

python3 gen_batch.py            → writes batch/<id>.npy, batch/<id>.job.json and batch/manifest.json
python3 gen_batch.py --render   → also renders every job not yet rendered (slow: ~18 s each)

True points (MakeHuman joint centres and fixed skin vertices) are projected into each picture by render.py
and saved next to it as <id>.jpg.truth.json.
"""
import json, os, subprocess, sys
import numpy as np
from mhmodel import V0, shape, skin, posture, bone_heads, SKEL
from landmarks3d import BODY

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.environ.get("POSTURE_GEN", os.path.expanduser("~/posture-gen")), "batch")
os.makedirs(OUT, exist_ok=True)

# Fixed skin vertices (same index in every body shape).
v0 = V0 / 10
TRAGUS_R = 5477  # picked by eye on a render: front edge of the right ear at the ear canal's height
TRAGUS_L = int(np.where(BODY)[0][np.argmin(((v0[BODY] - v0[TRAGUS_R] * [-1, 1, 1]) ** 2).sum(1))])


def c7_vertex(v):
    nh = bone_heads(v)["neck01"][0]
    sel = BODY & (np.abs(v[:, 1] - nh[1]) < 0.012) & (np.abs(v[:, 0]) < 0.015)
    ids = np.where(sel)[0]
    return int(ids[np.argmin(v[ids, 2])])


def nose_vertex(v):
    hy = v[BODY, 1].max()
    sel = BODY & (np.abs(v[:, 0]) < 0.01) & (v[:, 1] > hy - 0.17) & (v[:, 1] < hy - 0.08)
    ids = np.where(sel)[0]
    return int(ids[np.argmax(v[ids, 2])])


PEOPLE = [
    # id, shape args, skin colour (linear RGB albedo)
    ("m1", dict(gender=1, muscle=0.5, weight=0.6, height=0.5, race=(0.3, 0.2, 0.5)), [0.45, 0.28, 0.18]),
    ("f1", dict(gender=0, muscle=0.5, weight=0.5, height=0.45, race=(0.1, 0.1, 0.8)), [0.62, 0.42, 0.32]),
    ("m2", dict(gender=1, muscle=0.4, weight=0.85, height=0.55, race=(0.85, 0.1, 0.05)), [0.16, 0.09, 0.06]),
    ("f2", dict(gender=0, muscle=0.45, weight=0.3, height=0.6, race=(0.6, 0.2, 0.2)), [0.28, 0.16, 0.10]),
    ("m3", dict(gender=1, muscle=0.8, weight=0.45, height=0.8, race=(0.05, 0.15, 0.8)), [0.66, 0.46, 0.36]),
    ("f3", dict(gender=0, muscle=0.4, weight=0.8, height=0.35, race=(0.2, 0.6, 0.2)), [0.50, 0.33, 0.22]),
]

# view, posture name, posture controls, camera roll (deg)
SHOTS = [
    ("front", "neutral", {}, 0),
    ("front", "shoulder6", {"shoulder_drop_L": 6}, 0),
    ("front", "lean6", {"trunk_lean": 6}, 0),
    ("front", "pelvis4", {"pelvis_tilt": 4}, 0),
    ("front", "neutral_r3", {}, 3),
    ("back", "neutral", {}, 0),
    ("back", "shoulder6", {"shoulder_drop_L": 6}, 0),
    ("back", "pelvis4", {"pelvis_tilt": 4}, 0),
    ("back", "neutral_rm3", {}, -3),
    ("side", "neutral", {}, 0),
    ("side", "head10", {"head_fwd": 10}, 0),
    ("side", "head20", {"head_fwd": 20}, 0),
    ("side", "head30", {"head_fwd": 30}, 0),
    ("side", "sway5", {"sway": 5}, 0),
    ("side", "head20_r3", {"head_fwd": 20}, 3),
]


def heads_posed(v, M):
    """Joint centres after posing: a bone's head moves with the bone."""
    h = bone_heads(v)
    out = {}
    for b in M:
        R, t = M[b]
        out[b] = R @ h[b][0] + t
    return out


def build():
    manifest = []
    for k, (pid, sargs, skin_rgb) in enumerate(PEOPLE):
        v = shape(**sargs) / 10
        v[:, 1] -= v[:, 1].min()
        heads = bone_heads(v)
        c7 = c7_vertex(v)
        nose = nose_vertex(v)
        side_yaw = 90 if k % 2 == 0 else -90
        for view, pname, ctl, roll in SHOTS:
            sid = f"{pid}_{view}_{pname}"
            pv, M = skin(v, posture(ctl, heads))
            low = pv[:, 1].min()
            pv[:, 1] -= low  # keep the feet on the floor
            hp = heads_posed(v, M)
            np.save(f"{OUT}/{sid}.npy", pv)
            shift = np.array([0, -low, 0])  # true joint centres move with the mesh
            P = lambda q: (np.asarray(q) + shift).tolist()
            pts = {
                "lShoulder": P(hp["upperarm01.L"]), "rShoulder": P(hp["upperarm01.R"]),
                "lHip": P(hp["upperleg01.L"]), "rHip": P(hp["upperleg01.R"]),
                "lKnee": P(hp["lowerleg01.L"]), "rKnee": P(hp["lowerleg01.R"]),
                "lAnkle": P(hp["foot.L"]), "rAnkle": P(hp["foot.R"]),
                "lEar": (pv[TRAGUS_L]).tolist(), "rEar": (pv[TRAGUS_R]).tolist(),
                "c7": pv[c7].tolist(), "nose": pv[nose].tolist(),
            }
            hd = heads["head"]
            hair = [0.0, float(hd[0][1]) + 0.06, float(hd[0][2]), float(v[:, 1].max())]
            yaw = {"front": 0, "back": 180, "side": side_yaw}[view]
            job = {"verts": f"{OUT}/{sid}.npy", "out": f"{OUT}/{sid}.jpg", "yaw": yaw, "roll": roll,
                   "hip_y": float(heads["upperleg01.L"][0][1]), "hair": hair, "samples": 16, "skin": skin_rgb,
                   "res": [720, 1280], "points": pts}
            # door frame position: mostly off to one side (clear of the person), sometimes straight behind
            job["door_x"] = [0.75, -0.8, 0.0, 1.0, -0.65][(k * 7 + len(manifest)) % 5]
            # door colour: painted grey, stained wood, or white on white (hard to see: no roll expected)
            job["door_rgb"] = [[0.30, 0.31, 0.33], [0.32, 0.19, 0.10], [0.88, 0.88, 0.86]][(k + len(manifest)) % 3]
            if sargs["gender"] < 0.5:
                sy = float(heads["upperarm01.L"][0][1])
                job["top"] = [sy - 0.26, sy - 0.02]
            json.dump(job, open(f"{OUT}/{sid}.job.json", "w"))
            manifest.append({"id": sid, "person": pid, "view": view, "posture": pname, "controls": ctl, "roll": roll,
                             "nearSide": None if view != "side" else ("right" if side_yaw == 90 else "left")})
    json.dump(manifest, open(f"{OUT}/manifest.json", "w"), indent=1)
    return manifest


if __name__ == "__main__":
    man = build()
    print(len(man), "jobs; TRAGUS_L", TRAGUS_L)
    if "--render" in sys.argv:
        for m in man:
            if os.path.exists(f"{OUT}/{m['id']}.jpg.truth.json"):
                continue
            subprocess.run(["python3", os.path.join(HERE, "render.py"), f"{OUT}/{m['id']}.job.json"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print("rendered", m["id"], flush=True)
