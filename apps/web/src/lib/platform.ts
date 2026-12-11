/** Whether shortcuts use ⌘ rather than Ctrl here: macOS and Apple's tablets and phones. */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const withHints = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = withHints.userAgentData?.platform || navigator.platform || "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** A shortcut as this platform writes it: "⌘K" on Apple devices, "Ctrl+K" elsewhere. */
export function modifierShortcut(key: string): string {
  return isApplePlatform() ? `⌘${key}` : `Ctrl+${key}`;
}
