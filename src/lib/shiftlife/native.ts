import { Capacitor } from "@capacitor/core";

/** True only inside the installed Android app (Capacitor), false in a normal browser. */
export function isNativeApp(): boolean {
  try {
    return typeof window !== "undefined" && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}
