// TV mode detection and D-pad navigation for Smart TVs (Google TV / Android TV)

export function isTVLikely(): boolean {
  if (typeof window === "undefined") return false;
  // Explicit override
  if (new URLSearchParams(window.location.search).get("tv") === "1") return true;
  if (new URLSearchParams(window.location.search).get("tv") === "0") return false;
  // Google TV / Android TV user-agent detection
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("googletv") || ua.includes("androidtv") || ua.includes("smart-tv") || ua.includes("smarttv")) return true;
  // Very large screen, no mouse precision → likely TV
  if (window.screen.width >= 1920 && !window.matchMedia("(pointer: fine)").matches) return true;
  return false;
}

export function applyTVMode(enable: boolean) {
  if (enable) {
    document.documentElement.classList.add("tv-mode");
  } else {
    document.documentElement.classList.remove("tv-mode");
  }
}

// Makes every focusable element in a container navigable via arrow keys.
// Returns a cleanup function.
export function enableSpatialNav(root: HTMLElement): () => void {
  const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"]), input, select';

  const handler = (e: KeyboardEvent) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;

    const focusable = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null
    );
    const current = document.activeElement as HTMLElement;
    const idx = focusable.indexOf(current);
    if (idx === -1) {
      focusable[0]?.focus();
      return;
    }

    let next: HTMLElement | undefined;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      next = focusable[idx + 1];
    } else {
      next = focusable[idx - 1];
    }

    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  root.addEventListener("keydown", handler);
  return () => root.removeEventListener("keydown", handler);
}
