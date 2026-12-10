# Generated test people for the posture check

Dev tool, not part of the app build. Renders posed people whose true joint, tragus and C7 positions are known
exactly, runs MediaPipe Pose on them the way the phone does, and scores the app's own engine against the truth.
Results go in `docs/posture-tests.md`. Never commit the renders; they live in the work folder.

## Set up (once)
- Work folder: `export POSTURE_GEN=~/posture-gen` (default). MakeHuman 1.x data (CC0 base mesh, targets,
  default rig and weights) unpacked so that `$POSTURE_GEN/mh/makehuman/data` exists (or set `MH_DATA`).
- Python 3.13 with `numpy` and Blender as a module: `pip install bpy numpy` (bpy 5.x; Cycles renders on CPU, ~18 s
  a picture at 720 × 1280 with 16 samples).
- Chrome for Playwright: `export PW_CHROME=/usr/bin/google-chrome` (headless GPU through SwiftShader; masks need it).

## Run
```
python3 scripts/posture-gen/gen_batch.py --render          # people × shots → $POSTURE_GEN/batch (slow)
B=$POSTURE_GEN/batch
node scripts/posture-gen/detect.mjs $B $B/mp.json $(cd $B && ls *.jpg)
npx vite-node scripts/posture-gen/analyze.ts -- $B/mp.json $B/an.json
python3 scripts/posture-gen/report.py $B/an.json
```

## Files
- `mhmodel.py`: MakeHuman shapes (gender, muscle, weight, height, ancestry mix), skeleton, skinning, posture
  controls (`head_fwd`, `shoulder_drop_L`, `trunk_lean`, `pelvis_tilt`, `sway`), arms hanging, feet in.
- `landmarks3d.py`: body-surface vertices. True points: joint centres (upper arm, upper leg, lower leg, foot bone
  heads), tragus (vertex 5477 right / 12076 left: front edge of the ear at the ear canal's height, picked by eye on a
  render), C7 (most posterior midline vertex at the neck's base), nose tip.
- `render.py`: Blender scene (wall, wood floor, door frame `door_x`/`door_rgb`, shorts, sports top, short hair),
  camera at 0.95 m, 2.4 m away, `roll` in degrees; projects the true points into `<picture>.truth.json`.
- `gen_batch.py`: the test set (6 people × 15 shots).
- `detect.html` + `detect.mjs`: MediaPipe Pose (GPU, masks) in headless Chrome; also returns the 600 px grey picture
  the roll finder uses.
- `analyze.ts`: the app's engine on MediaPipe's points vs on the true points (true roll; Blender roll + = app roll −).
- `report.py`: error per line, grade agreement (false alarms, misses), roll and neck-point errors.

Side views: the near ear is the person's right at yaw 90 and left at yaw −90 (a far-side point projects through the
head, lower down, because the camera is below head height).
