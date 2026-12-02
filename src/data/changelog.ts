/**
 * D1: what changed in each release, newest first. Add an entry with every publish; the app shows the
 * newest one once per device ("What's new") and all of them in Settings → About.
 * Plain words, the way Tevin would describe the change.
 */
export interface Release {
  id: string;
  date: string;
  title: string;
  items: string[];
}

export const RELEASES: Release[] = [
  {
    id: "2026-12-02-foundations",
    date: "2026-12-02",
    title: "Safer data, faster logging",
    items: [
      "Settings → About shows which version you're on, and a banner appears when a newer one is ready.",
      "Fuel: an empty meal slot offers \"Same as yesterday\" in one tap.",
      "Start workout: plates per side under the weight (tap to count the bar or not).",
      "Fixed: the workout summary (and its effort rating) closed by itself when the session turned done.",
      "If a workout fails to save, you see \"Not saved · retrying\" instead of losing it quietly.",
      "Settings → Problems lists anything that went wrong, with a button to send it to Claude.",
      "Settings → Data check finds broken or duplicate records and offers a fix.",
      "A backup goes to your Google Drive automatically once a week.",
      "Readiness check: Garmin sleep, HRV and resting heart rate once the Garmin connector is reconnected.",
    ],
  },
  {
    id: "2026-12-01-coaching",
    date: "2026-12-01",
    title: "Coaching",
    items: [
      "Readiness check before training; lifts get lighter on bad days.",
      "Deload offer when set 1 goes badly; reps-left-in-the-tank on every set.",
      "Sunday check-in with a calorie suggestion; weekly load and mileage checks.",
      "Body fat check with a waist and neck measurement; Spartan benchmarks on Progress.",
      "Learn: 16 new cards and Suggest a topic.",
    ],
  },
];

export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
export const BUILD_TIME = typeof __BUILD_TIME__ === "string" ? __BUILD_TIME__ : "";
