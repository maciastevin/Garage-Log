# Posture check — test log

Stages and pass marks: spec doc "Posture Check — Accuracy and Walking Spec" (Claude Docs, Dec 9 2026). Photos are never committed; only summary numbers.

## 2026-12-09 · Stage 2 start · Tevin's photos (8: 1 front, 3 side, 4 back)
Set-up: phone at about hip height ~2.5 m away, door behind, socks on, hardwood floor. Detector: MediaPipe Pose (full), same model and pixel path as the app.

**Found**
1. Floor-line levelling was the largest error. Door frame roll (Hough, OpenCV) 0.0–0.1° in every photo where it could be read; heel line read −6.5 to +7.0°. Levelling on it moved back-view results from shoulder +5.0° to −7.5°, hip +5.9° to −4.5°, weight shift +30 % to −27 % across four photos of the same stance.
2. Fix (roll.ts, projection profile on background verticals): rolls read −0.5 to +0.4°. Back views (3 good photos): shoulder 0.2 / −0.5 / −1.3°, hip 1.0 / 0.6 / −1.0°, shift 2 / 1 / 3 %. Same-stance spread down from 12.5° / 10.4° / 57 points to 1.5° / 2.0° / 2 points.
3. Roll accuracy on the same photos rotated by known amounts (+2°, −5°, borders cropped): within 0.6° of the change (~0.5° bias the method shares with the photo itself). Synthetic test images: within 0.3°.
4. Side view head-forward reads 13.7–15.3° (right side) and 23.3° (left side, hands in front). MediaPipe's "ear" point sits about 3 cm in front of the tragus and its "shoulder" inside the deltoid below the acromion, so the number runs high. A by-eye craniovertebral angle (tragus to C7) on side photo 2: about 53° (±5°), normal range. Not fixed yet: needs C7 (spec, Measurements).
5. Set-up problems the app now catches or should: front photo chin raised (now warned); back photo 3 head bowed (not caught yet: shoulder line read 3.0° vs ≤1.3° in the others); left vs right side differ (not caught yet: always use the same side).
6. Front knee: right knee 6.3° in from the front photo, 4.3° in one back photo, 0 in the other three back photos: within noise; steady reading keeps the middle.

**Next**
- C7 and tragus from the person's outline (segmentation mask) for a real craniovertebral angle; compare with by-eye points on 10+ side photos.
- Warn when a side check uses the other side from the last one; head-bowed check for back photos.
- More photos: same day ×2 sessions for repeatability (Stage 3).

## 2026-12-09 · Stage 2 continued · neck angle and set-up checks (same 8 photos)
- Body outline (segmentation mask) works only on MediaPipe's GPU path; on CPU it aborts (`image_frame.cc: Check failed: 1 == ChannelSize()`), so the app asks for masks on GPU only.
- Hand-placed tragus and C7 on the 3 side photos: craniovertebral angle 55.5°, 52.0°, 50.3° (normal range; placement ±4 px ≈ ±6 mm).
- Rule (neck.ts): tragus 47 % back-of-head → nose; C7 where the back-of-neck outline turns back (slope 0.5). With CPU landmarks: 54.1 / 54.8 / 51.8° (within 1.4–2.8°). With GPU landmarks (the phone's path): 56.4 / 58.2 / 52.9° (within 0.9–6.2°; the GPU run put the whole head ~5 px higher, which lifts the tragus). Same verdict (normal) on every photo.
- Head bowed: ears above shoulders 0.53–0.58 shoulder-widths standing tall, 0.40 on back photo 3 → warning at < 0.45.
- GPU vs CPU landmarks differ by a few pixels overall: back hips 0.2–0.4° (GPU) vs 0.6–1.0° (CPU). Future runs use GPU to match phones.

**Next**
- 10+ side photos (Tevin, then others) with hand-placed tragus and C7 to recalibrate the 47 % share and the C7 slope, aiming for within 3°.
- Run the app on Tevin's phone with the Drive photos ("Choose from your photos") and compare its saved checks with this harness.
