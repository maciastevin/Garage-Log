# Anatomy model for the 3D body view

- `public/anatomy/bp3d.json` is built by `scripts/build-anatomy.py` from **BodyParts3D**
  (© 2008 Life Science Integrated Database Center, licensed CC BY-SA 2.1 Japan,
  https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). STL copies came from
  https://github.com/Kevin-Mattheus-Moerman/BodyParts3D (`assets/BodyParts3D_data/stl`, FMA ids, labels in `FMA.csv`).
  The derived file is shared under the same licence; the app credits it in the 3D view.
- 494 source meshes (`scripts/anatomy-keep.tsv`: bones including hands, toes, rib cartilage; postural, trunk, hip, thigh,
  shoulder and arm muscles; every lower-leg muscle; the foot's own muscles, Achilles tendon and long plantar ligament)
  are simplified (`fast-simplification`, about 252,000 triangles in all), grouped into 117 parts the app colours by
  (ids match `src/engine/anatomy.ts`), converted to scene metres (x = person's left, y = up, z = forward), centred on
  the hips and quantised to int16.
- Each part names the body segment it moves with (cervical spine, SCM, splenius and longus colli form the `neck`
  segment). The file also stores the model's joint centres (femoral heads, knees, talus, heel, second-toe tip,
  humeral heads, elbows, wrists, ears, nose, C7, L1, both sternoclavicular joints, the ball of each foot (`mtp`) and each navicular (`arch`)); `segmentTransforms` maps them
  onto the measured MediaPipe joints, one rigid move and scale per segment. The app moves the shoulder girdle as its
  own segment (`segmentFor`) and blends parts that span two segments per vertex (`skinWeights`); the walking view
  (`src/engine/gait.ts`) rotates these segment moves about your standing joints.
- Rebuild: `pip install trimesh fast-simplification numpy`, fetch the STLs, then
  `python3 scripts/build-anatomy.py <stl dir> scripts/anatomy-keep.tsv public/anatomy/bp3d.json`.
