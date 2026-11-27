// Captures the browser's install prompt so the settings screen can offer it
// later. Chrome/Android fire `beforeinstallprompt` once, early in the page
// lifetime, so the listener has to be registered before the user navigates.
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: InstallPromptEvent | null = null;
let installed = false;

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
  });
  try {
    if (window.matchMedia("(display-mode: standalone)").matches) installed = true;
  } catch {
    // matchMedia is optional in older embedded browsers.
  }
}

export function isAppInstalled(): boolean {
  return installed;
}

export function canPromptInstall(): boolean {
  return Boolean(deferred);
}

// Returns "unavailable" when the browser has no install prompt to show (iOS
// Safari never fires the event), so the caller can explain the manual steps.
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = deferred;
  if (!event) return "unavailable";
  deferred = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice?.outcome === "accepted" ? "accepted" : "dismissed";
  } catch {
    return "unavailable";
  }
}
