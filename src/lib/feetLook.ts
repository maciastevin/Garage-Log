import type { SampleLike } from "../data/backend";
import { FEET_PROMPT, parseFeet, type FeetLook } from "@sunbranch/posture-check";

/**
 * Claude's read of a photo of the bare feet and calves taken from behind: arch height and heel lean per foot.
 * A suggestion only: the person confirms or corrects it before anything is saved. Returns null when Claude can't
 * see both feet clearly. The prompt and parsing are shared with the business app (posture-check engine/feet.ts);
 * Garage Log asks Claude through the artifact runtime.
 */
export async function suggestFeet(photo: Blob, sample: SampleLike): Promise<FeetLook | null> {
  return parseFeet(await sample.json(FEET_PROMPT, { images: [photo], modelTier: "default", cache: false }));
}
