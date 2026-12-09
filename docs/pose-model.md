# Pose model for the posture check

- `models/pose_landmarker_full.task`: Google MediaPipe Pose Landmarker (full, float16), Apache-2.0.
  Google's download host isn't reachable from the build machine, so this copy came from npm packages that
  redistribute it unchanged. Two independent packages (`vision-camera-pose-landmarks-plugin@0.1.0`,
  `@yosefsabag/mediapipe-pose@0.5.3`) carry byte-identical model files inside the bundle:
  - pose_detector.tflite `04f5a96483f8ce5913f8730ad2aa0c4c999c80a4b75653bc0e4712de18e104b2`
  - pose_landmarks_detector.tflite `82be6d591b9dad7d29fe21dc9fd892bf8b9602c458fb05209283de8282a0c488`
- `vision_wasm_internal.{js,wasm}`: copied from `@mediapipe/tasks-vision` at build time (not committed).
- At build, `scripts/copy-pose-wasm.mjs` writes it to `public/pose/pose_landmarker_full.b64.txt` as base64: the
  artifact host serves `.wasm` and `.txt` but not `.task`. `src/lib/pose.ts` decodes it and passes the bytes to
  MediaPipe (`modelAssetBuffer`).

## Browser tests
The test machine has no photos of a person, so `e2e/posture-steady.spec.ts` sets `globalThis.__glPoseStub` (a queue of `Found` joints) before choosing a photo; `findBody` uses the queue instead of detection when it's set. The app never sets it. `e2e/fixtures/photo.jpg` is a plain generated picture (wall and floor); its joints come from the stub.
