interface DownloadsNs {
  save(req: { filename: string; data: string | Blob }): Promise<{ status: string }>;
}

/**
 * Save a generated file. Inside Claude the page can't start downloads itself, so it
 * goes through the `downloads` capability (the viewer confirms). Locally, a plain link.
 * Returns a message for the viewer, or null when saved.
 */
export async function saveFile(filename: string, data: string, type: string): Promise<string | null> {
  if (typeof window.claude?.use === "function") {
    const dl = (await window.claude.use("downloads").catch(() => null)) as DownloadsNs | null;
    if (!dl) return "Saving files isn't available here. Open Garage Log in a browser on your computer.";
    try {
      await dl.save({ filename, data });
      return null;
    } catch (e) {
      switch ((e as { code?: string })?.code) {
        case "declined":
          return "Not saved.";
        case "rate_limited":
          return "A save prompt is already open. Try again in a moment.";
        case "host_unavailable":
          return "This app can't save files. Open Garage Log in a browser or on your computer.";
        default:
          return "Saving files isn't available here.";
      }
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return null;
}
