"""Posable MakeHuman (CC0) test person: shape targets, skeleton, linear-blend skinning, posture controls.

Units: the MakeHuman base mesh is in decimetres, y up, facing +z. Everything here is converted to metres.
"""
import json, math, os
import numpy as np

D = os.environ.get("MH_DATA", os.path.join(os.environ.get("POSTURE_GEN", os.path.expanduser("~/posture-gen")), "mh/makehuman/data"))


def load_obj():
    vs, faces, groups = [], [], []
    g = None
    for line in open(f"{D}/3dobjs/base.obj"):
        if line.startswith("v "):
            vs.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("g "):
            g = line.split()[1]
        elif line.startswith("f "):
            faces.append([int(t.split("/")[0]) - 1 for t in line.split()[1:]])
            groups.append(g)
    return np.array(vs), faces, groups


V0, FACES, FGROUPS = load_obj()


def target(name):
    d = np.zeros_like(V0)
    p = f"{D}/targets/macrodetails/{name}.target"
    for line in open(p):
        if line[0] in "#\n":
            continue
        a = line.split()
        d[int(a[0])] += [float(a[1]), float(a[2]), float(a[3])]
    return d


_cache = {}


def T(name):
    if name not in _cache:
        _cache[name] = target(name)
    return _cache[name]


def shape(gender=1.0, muscle=0.5, weight=0.5, height=0.5, race=(0.34, 0.33, 0.33)):
    """gender 0 = female, 1 = male; muscle/weight/height 0..1 (0.5 average); race = african, asian, caucasian."""
    v = V0.copy()
    for gname, gw in (("female", 1 - gender), ("male", gender)):
        if gw <= 0:
            continue
        # muscle/weight: blend min/average/max
        def lvl(x):
            return [("min", 1 - x * 2), ("average", x * 2)] if x < 0.5 else [("average", 2 - x * 2), ("max", x * 2 - 1)]
        for m, mw in lvl(muscle):
            for w, ww in lvl(weight):
                k = gw * mw * ww
                if k > 0:
                    v += k * T(f"universal-{gname}-young-{m}muscle-{w}weight")
        for rname, rw in zip(("african", "asian", "caucasian"), race):
            if rw > 0:
                v += gw * rw * T(f"{rname}-{gname}-young")
        if height < 0.5:
            v += gw * (1 - height * 2) * T(f"height/{gname}-young-averagemuscle-averageweight-minheight")
        elif height > 0.5:
            v += gw * (height * 2 - 1) * T(f"height/{gname}-young-averagemuscle-averageweight-maxheight")
    return v


SKEL = json.load(open(f"{D}/rigs/default.mhskel"))
W = json.load(open(f"{D}/rigs/default_weights.mhw"))["weights"]
BONES = list(SKEL["bones"].keys())
# parents before children
order, seen = [], set()
def _add(b):
    if b in seen:
        return
    p = SKEL["bones"][b]["parent"]
    if p:
        _add(p)
    seen.add(b); order.append(b)
for b in BONES:
    _add(b)
BONES = order


def joints(v):
    return {k: v[idx].mean(axis=0) for k, idx in SKEL["joints"].items()}


def bone_heads(v):
    j = joints(v)
    return {b: (j[SKEL["bones"][b]["head"]], j[SKEL["bones"][b]["tail"]]) for b in BONES}


def rot(axis, deg):
    a = np.asarray(axis, float); a = a / np.linalg.norm(a)
    t = math.radians(deg); c, s = math.cos(t), math.sin(t)
    x, y, z = a
    return np.array([[c + x*x*(1-c), x*y*(1-c) - z*s, x*z*(1-c) + y*s],
                     [y*x*(1-c) + z*s, c + y*y*(1-c), y*z*(1-c) - x*s],
                     [z*x*(1-c) - y*s, z*y*(1-c) + x*s, c + z*z*(1-c)]])


# Bones carrying each body part (MakeHuman default rig names).
def skin(v, local):
    """local: {bone: 3x3 rotation about the bone head, in world axes (rest frame)}. Returns posed vertices and
    each bone's world transform (R, t) so points can be carried along."""
    heads = bone_heads(v)
    M = {}
    for b in BONES:
        p = SKEL["bones"][b]["parent"]
        R = local.get(b, np.eye(3)); h = heads[b][0]
        # world transform of the bone: parent ∘ (rotate about own rest head)
        Rl, tl = R, h - R @ h
        if p:
            Rp, tp = M[p]
            M[b] = (Rp @ Rl, Rp @ tl + tp)
        else:
            M[b] = (Rl, tl)
    out = np.zeros_like(v); wsum = np.zeros(len(v))
    for b, pairs in W.items():
        if b not in M:
            continue
        idx = np.array([p[0] for p in pairs]); w = np.array([p[1] for p in pairs])
        R, t = M[b]
        out[idx] += w[:, None] * (v[idx] @ R.T + t)
        wsum[idx] += w
    miss = wsum < 1e-6
    out[~miss] /= wsum[~miss][:, None]
    out[miss] = v[miss]
    return out, M


# Axes (MakeHuman: x = person's left, y = up, z = forward).
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)

NECK = ["neck01", "neck02", "neck03"]


def align(a, b):
    """Rotation turning direction a onto direction b."""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); cth = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    return rot(v, math.degrees(math.acos(max(-1, min(1, cth)))))


def posture(p, heads=None):
    """Posture controls (degrees) → local bone rotations.
    head_fwd: neck flexed forward (head drifts forward) with the head tipped back to keep the eyes level.
    shoulder_drop_L: left shoulder girdle lowered (clavicle rotated down about the front-back axis).
    trunk_lean: whole upper body bent sideways at the lower back (+ = toward the person's left).
    pelvis_tilt: pelvis dropped on the left (+), legs counter-rotated to stay vertical.
    sway: body leaned forward at the ankles with the trunk tipped back (hips forward of the shoulder-ankle line).
    """
    L = {}
    # MakeHuman rests in an A-pose: turn each upper arm to hang by the side (slightly out and back).
    if heads is not None:
        for side, sx in (("L", 1), ("R", -1)):
            h, t = heads[f"upperarm01.{side}"]
            L[f"upperarm01.{side}"] = align(t - h, np.array([0.13 * sx, -1.0, -0.03]))
            h2, t2 = heads[f"lowerarm01.{side}"]
            # forearm: straight on from the upper arm, a little bent forward
            Rp = L[f"upperarm01.{side}"]
            L[f"lowerarm01.{side}"] = Rp.T @ align(Rp @ (t2 - h2), np.array([0.08 * sx, -1.0, 0.12])) @ Rp
    stance = p.get("stance", 3)  # bring the feet in from MakeHuman's wide stance (degrees per leg)
    L["upperleg01.L"] = rot(Z, -stance); L["upperleg01.R"] = rot(Z, stance)
    L["foot.L"] = rot(Z, stance); L["foot.R"] = rot(Z, -stance)
    f = p.get("head_fwd", 0)
    if f:
        for n in NECK:
            L[n] = rot(X, f / len(NECK))
        L["head"] = rot(X, -f)  # keep the gaze level
    s = p.get("shoulder_drop_L", 0)
    if s:
        L["clavicle.L"] = rot(Z, s)  # rotating about forward axis: + lowers the left side? (checked by truth)
    t = p.get("trunk_lean", 0)
    if t:
        L["spine04"] = rot(Z, -t)
    q = p.get("pelvis_tilt", 0)
    if q:
        L["root"] = rot(Z, q)
        L["upperleg01.L"] = rot(Z, -q) @ L["upperleg01.L"]; L["upperleg01.R"] = rot(Z, -q) @ L["upperleg01.R"]
    w = p.get("sway", 0)
    if w:
        L["root"] = L.get("root", np.eye(3)) @ rot(X, w)
        L["spine05"] = rot(X, -2 * w)
        for leg in ("upperleg01.L", "upperleg01.R"):
            L[leg] = L.get(leg, np.eye(3)) @ rot(X, -w)
    return L


if __name__ == "__main__":
    v = shape() / 10
    print("height m", v[:, 1].max() - v[:, 1].min(), "bones", len(BONES), "root", BONES[0])
    print([b for b in BONES if "spine" in b or "neck" in b or "clav" in b or "upperleg" in b or b in ("root", "head")])
