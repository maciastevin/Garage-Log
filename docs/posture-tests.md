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

## 2026-12-09 · Stage 2 · generated test people (90 pictures, exact true points)
Why: Tevin's photos give no true answer to check against. Generated people do: every joint and the tragus and C7 are known exactly in each picture.

Set-up (`scripts/posture-gen/`, README there): MakeHuman (CC0) body shapes and skeleton, posed in Python (linear-blend skinning), rendered with Blender Cycles in a room with a door frame, 720 × 1280. 6 people (3 men, 3 women; slim to heavy, short to tall, light to dark skin; shorts, sports top for women). Per person 15 pictures: front (level, left shoulder girdle dropped 6°, trunk leaned 6° left, pelvis dropped 4°, phone rolled 3°), back (level, shoulder, pelvis, phone rolled −3°), side (level, head forward 10/20/30°, sway 5°, head 20° with phone rolled 3°). Door frame off to one side in 4 of 5 pictures; door painted grey, wood or white on white (hard to see). Detector: MediaPipe Pose full, GPU with masks (the phone's path). The app's own engine (bodyFromLandmarks, neckPoints, verticalRoll, analyzePosture) runs on MediaPipe's points and, for the truth, on the true points with the true roll.

**Found**
1. Person found in 88/90 (missed 2 of 6 "head 30° forward" side views).
2. Phone roll found in 44/90 (none on white-on-white doors or a door straight behind the person); where found, within 0.6° (mean 0.34°).
3. Shoulder height: within 0.9° on average (front), 1.4° (back). Head tilt: 1.7° (reads ~1.7° toward the right on level heads). Weight shift: 3 % (front), 5 % (back) on average, most of it from rolled phones where no door frame was found (see 5).
4. Hip height is the weak line. The hip points follow the upper body: a 6° lean over a level pelvis read 2.8–4.6° of hip tilt (notable 5 of 6 times), a true 4° pelvic drop read 0.1–3.5°, level hips up to 3.7°. Fix: hip height is never rated worse than "slightly off" and says why.
5. A 3° phone roll with no door frame found: 3–6° of false tilt and 18–21 % false weight shift, graded notable. Fix: with no level found, the four lines that tip with the phone are rated no worse than "slightly off" and say why (the "keep a door frame in the shot" note was already there).
6. Effect of 4 and 5 on grades (276 graded lines, knees left out): false "notable" 18 → 1; real problems caught unchanged (66 of 77). False "slightly off" rise 32 → 49 (the capped lines).
7. Side lines: shoulder position within 1.3 % of height, hip position 1.3 %, knees 0; grades agree 34/34 and 29/34.
8. Neck angle (craniovertebral): within 2.65° on average of the angle from the true tragus and C7 (max 6.5°, bias 0.6°). The tragus point is within 4 px (≈ 1 cm). The C7 point lands ~3 cm higher on the neck than the true C7 on every person, and the mannequin's neck is smoother than a real one, so the C7 rule isn't recalibrated from these pictures: Tevin's photos (hand-placed C7, within 1.4–2.8°) still set it. Change from the person's own level stance: within 2.4° on average, but a large head-forward change reads too big (head 30°: −15.8 to −20° read vs −12.6 to −14° true, 1.25–1.45×). Verdict on direction of change is right every time.

**Not changed, and why**
- Tragus share (47 %): the mannequins would want ~53 %, but anthropometry (tragus to back of head vs to nose tip ≈ 0.44–0.47) and Tevin's hand marks agree on 47 %; MakeHuman heads are stylised.
- C7 slope rule: the mannequin truth for C7 sits inside the outline (midline groove) and its neck has no C7 bump; a rule at a fixed height between ear and shoulder tracked change better on mannequins (1.1° vs 2.8°) but put C7 ~6 cm too low on Tevin's photos. Needs real side photos with a marked C7.

**Next**
- Real side photos with a small sticker on C7 (a partner places it, or by feel in a mirror): the true C7 point for recalibrating the neck angle.
- More generated pictures for roll-finding: a room corner and shelves (most rooms have more verticals than one door).
- Walking (Fukuchi 2018 gait curves) once standing checks are settled.
