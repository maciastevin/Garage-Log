import type { SampleLike } from "../data/backend";
import type { ArchShape, FeetLook, HeelLean } from "@sunbranch/posture-check";

const ARCH: ArchShape[] = ["flat", "low", "neutral", "high"];
const HEEL: HeelLean[] = ["in", "straight", "out"];

/**
 * Claude's read of a photo of the bare feet and calves taken from behind: arch height and heel lean per foot.
 * A suggestion only: the person confirms or corrects it before anything is saved. Returns null when Claude can't
 * see both feet clearly.
 */
export async function suggestFeet(photo: Blob, sample: SampleLike): Promise<FeetLook | null> {
  const prompt =
    "This photo shows a person's bare feet and lower legs from BEHIND, standing. The person's left foot is on the left of the image. " +
    "For each foot, judge two things. arch: how high the inner arch sits, one of flat, low, neutral, high (from behind, a flat or low arch shows " +
    "as the inner ankle bulging toward the floor and more toes visible on the outside of the heel). heel: how the heel bone and Achilles tendon line up " +
    "with the calf, one of in (heel tilts so the Achilles bows inward: pronated), straight, out (bows outward: supinated). " +
    "Reply with JSON only: {\"visible\": boolean, \"left\": {\"arch\": string, \"heel\": string}, \"right\": {\"arch\": string, \"heel\": string}}. " +
    "Set visible to false if both bare heels and ankles from behind aren't clearly in the photo. When unsure, choose neutral and straight.";
  const out = (await sample.json(prompt, { images: [photo], modelTier: "default", cache: false })) as { visible?: boolean; left?: { arch?: string; heel?: string }; right?: { arch?: string; heel?: string } } | null;
  if (!out || out.visible === false) return null;
  const foot = (f?: { arch?: string; heel?: string }) => {
    const arch = ARCH.find((a) => a === f?.arch), heel = HEEL.find((h) => h === f?.heel);
    return arch && heel ? { arch, heel } : null;
  };
  const left = foot(out.left), right = foot(out.right);
  return left && right ? { left, right } : null;
}
