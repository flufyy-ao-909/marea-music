// Chrome/Android fire `beforeinstallprompt` once, very early in the page
// lifetime, often before the settings route is loaded. The event is therefore
// stored on `window` by a module that the root route imports, and every screen
// reads that shared slot instead of registering its own late listener.
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallState = "installed" | "available" | "ios" | "manual";

interface InstallStore {
  deferred: InstallPromptEvent | null;
  installed: boolean;
  listeners: Set<() => void>;
  bound: boolean;
}

const KEY = "__mareaInstall";

function store(): InstallStore {
  const holder = window as unknown as Record<string, InstallStore | undefined>;
  let current = holder[KEY];
  if (!current) {
    current = { deferred: null, installed: false, listeners: new Set(), bound: false };
    holder[KEY] = current;
  }
  return current;
}

function isStandalone(): boolean {
  try {
    if (window.matchMedia("(display-mode: standalone)").matches) return true;
  } catch {
    // matchMedia is optional in older embedded browsers.
  }
  const ios = window.navigator as Navigator & { standalone?: boolean };
  return ios.standalone === true;
}

function notify(target: InstallStore) {
  target.listeners.forEach((listener) => listener());
}

function bind() {
  if (typeof window === "undefined") return;
  const target = store();
  if (target.bound) return;
  target.bound = true;
  target.installed = target.installed || isStandalone();
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    target.deferred = event as InstallPromptEvent;
    notify(target);
  });
  window.addEventListener("appinstalled", () => {
    target.installed = true;
    target.deferred = null;
    notify(target);
  });
}

if (typeof window !== "undefined") bind();

export function isAppInstalled(): boolean {
  if (typeof window === "undefined") return false;
  const target = store();
  target.installed = target.installed || isStandalone();
  return target.installed;
}

export function isIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua);
  const iPadOS = window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
  return iOS || iPadOS;
}

export function installState(): InstallState {
  if (typeof window === "undefined") return "manual";
  if (isAppInstalled()) return "installed";
  if (store().deferred) return "available";
  return isIos() ? "ios" : "manual";
}

export function subscribeInstall(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const target = store();
  target.listeners.add(listener);
  return () => target.listeners.delete(listener);
}

export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (typeof window === "undefined") return "unavailable";
  const target = store();
  const event = target.deferred;
  if (!event) return "unavailable";
  target.deferred = null;
  notify(target);
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice?.outcome === "accepted") {
      target.installed = true;
      notify(target);
      return "accepted";
    }
    return "dismissed";
  } catch {
    return "unavailable";
  }
}
