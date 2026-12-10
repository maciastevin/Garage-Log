"""Render a posed test person in a room with a door frame (Blender as a Python module, Cycles CPU).

Usage: python3 render.py job.json   (job: {"verts": "x.npy", "out": "x.png", "yaw": deg, "roll": deg,
       "skin": [r,g,b], "cam_h": m, "dist": m, "res": [w, h], "samples": n})
The person is in MakeHuman axes (x = their left, y = up, z = forward), metres, feet on y = 0, facing +z at yaw 0.
"""
import json, math, sys
import numpy as np
import bpy

sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from mhmodel import FACES, FGROUPS, W  # noqa: E402

job = json.load(open(sys.argv[1]))
V = np.load(job["verts"])

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = job.get("samples", 24)
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = job.get("res", [900, 1600])
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 92
scene.view_settings.view_transform = "AgX"


def mat(name, color, rough=0.6, sss=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.02, 0.01, 0.005)
    return m


def box(name, loc, size, m):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.active_object; o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    o.data.materials.append(m)
    return o


# Room (Blender: z up; camera at -y looking +y; wall behind the person at +y).
white = mat("wall", (0.85, 0.85, 0.83), 0.9)
trim = mat("trim", (0.92, 0.92, 0.9), 0.5)
door = mat("door", tuple(job.get("door_rgb", (0.88, 0.88, 0.86))), 0.6)
wood = bpy.data.materials.new("wood"); wood.use_nodes = True
nt = wood.node_tree; bsdf = nt.nodes["Principled BSDF"]
wave = nt.nodes.new("ShaderNodeTexWave"); wave.inputs["Scale"].default_value = 3; wave.inputs["Distortion"].default_value = 4
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (0.35, 0.18, 0.07, 1); ramp.color_ramp.elements[1].color = (0.6, 0.35, 0.15, 1)
nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"]); nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.4
box("floor", (0, 0, -0.01), (8, 8, 0.02), wood)
box("wall", (0, 0.75, 1.5), (8, 0.02, 3), white)
dx = job.get("door_x", 0.0)
box("door", (dx, 0.735, 1.02), (0.82, 0.02, 2.04), door)
for sx in (-0.45, 0.45):
    box("jamb", (dx + sx, 0.72, 1.05), (0.07, 0.03, 2.1), trim)
box("head", (dx, 0.72, 2.11), (0.97, 0.03, 0.08), trim)
box("base", (0, 0.735, 0.06), (8, 0.03, 0.12), trim)
box("switch", (dx - 0.85, 0.735, 1.2), (0.08, 0.02, 0.12), trim)

# Person.
grp_keep = {"body", "helper-l-eye", "helper-r-eye"}
faces = [f for f, g in zip(FACES, FGROUPS) if g in grp_keep]
groups = [g for g in FGROUPS if g in grp_keep]
yaw = math.radians(job.get("yaw", 0))
c, s = math.cos(yaw), math.sin(yaw)
P = V.copy()
x, y, z = P[:, 0].copy(), P[:, 1].copy(), P[:, 2].copy()
xr, zr = x * c + z * s, -x * s + z * c       # turn the person about the vertical axis
B = np.stack([xr, -zr, y], axis=1)           # MakeHuman → Blender axes
mesh = bpy.data.meshes.new("person")
mesh.from_pydata(B.tolist(), [], faces)
o = bpy.data.objects.new("person", mesh); scene.collection.objects.link(o)
for poly in mesh.polygons:
    poly.use_smooth = True
skin = mat("skin", tuple(job.get("skin", [0.55, 0.38, 0.28])), 0.55, 0.1)
shorts = mat("shorts", (0.02, 0.02, 0.025), 0.8)
socks = mat("socks", (0.03, 0.03, 0.03), 0.9)
hair = mat("hair", (0.03, 0.02, 0.015), 0.7)
eye = mat("eye", (0.08, 0.05, 0.03), 0.2)
for m in (skin, shorts, socks, hair, eye):
    mesh.materials.append(m)
# Region tags from skinning weights and height (MakeHuman y): shorts = pelvis and top of the thighs.
arm = np.zeros(len(V), bool)
for b, pairs in W.items():
    if any(k in b for k in ("arm", "wrist", "finger", "hand", "metacarpal", "clavicle", "shoulder")):
        for i, w in pairs:
            if w > 0.3:
                arm[i] = True
hipY = job.get("hip_y")
ys = V[:, 1]
for poly, g in zip(mesh.polygons, groups):
    vi = list(poly.vertices)
    cy = ys[vi].mean()
    hc = job.get("hair")  # [head centre x, y, z, top y]: short hair on the scalp
    if hc and g == "body" and (V[vi, 1].mean() > hc[3] - 0.075 or (V[vi, 1].mean() > hc[1] + 0.005 and V[vi, 2].mean() < hc[2] - 0.035)):
        poly.material_index = 3
    elif g in ("helper-l-eye", "helper-r-eye"):
        poly.material_index = 4
    elif cy < 0.11:
        poly.material_index = 2
    elif hipY and hipY - 0.2 < cy < hipY + 0.1 and not arm[vi].any():
        poly.material_index = 1
    elif job.get("top") and job["top"][0] < cy < job["top"][1] and not arm[vi].any() and g == "body":
        poly.material_index = 1  # sports top

# Light and camera.
bpy.ops.object.light_add(type="AREA", location=(0.6, -2.0, 2.3)); L = bpy.context.active_object
L.data.energy = job.get("key_w", 120); L.data.size = 1.5; L.rotation_euler = (math.radians(55), 0, math.radians(15))
bpy.ops.object.light_add(type="AREA", location=(-1.5, -1.0, 2.0)); L2 = bpy.context.active_object
L2.data.energy = job.get("fill_w", 40); L2.data.size = 1.0; L2.rotation_euler = (math.radians(50), 0, math.radians(-50))
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
cam_h, dist = job.get("cam_h", 0.95), job.get("dist", 2.4)
cd = bpy.data.cameras.new("cam"); cd.lens = job.get("lens", 24); cd.sensor_fit = "VERTICAL"; cd.sensor_height = 36
cam = bpy.data.objects.new("cam", cd); scene.collection.objects.link(cam); scene.camera = cam
pitch = math.degrees(math.atan2(job.get("aim_h", 0.9) - cam_h, dist))
cam.location = (job.get("cam_x", 0.0), -dist, cam_h)
cam.rotation_euler = (math.radians(90 + pitch), math.radians(job.get("roll", 0)), 0)
bpy.context.view_layer.update()

# Project chosen 3D points (MakeHuman axes, before turning) into the picture for the true values.
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
truth = {}
for k, pt in job.get("points", {}).items():
    px, py, pz = pt
    bx, bz = px * c + pz * s, -px * s + pz * c
    co = world_to_camera_view(scene, cam, __import__("mathutils").Vector((bx, -bz, py)))
    truth[k] = [co.x * scene.render.resolution_x, (1 - co.y) * scene.render.resolution_y]
scene.render.filepath = job["out"]
bpy.ops.render.render(write_still=True)
json.dump(truth, open(job["out"] + ".truth.json", "w"))
print("rendered", job["out"])
