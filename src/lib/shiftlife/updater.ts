import { Capacitor, registerPlugin } from "@capacitor/core";
import { isNativeApp } from "./native.ts";
import { isUpdateAvailable, parseRelease, UPDATE_REPO, type ReleaseInfo } from "./updater-core.ts";

export { UPDATE_REPO, type ReleaseInfo } from "./updater-core.ts";

/**
 * In-app auto-update, driven by GitHub Releases.
 *
 * How it works end to end:
 *  1. Every push to `main` runs .github/workflows/build-apk.yml, which builds
 *     ShiftLife.apk and publishes it as a Release tagged `apk-<run number>`.
 *     The APK's versionCode is that same run number, so "newer" is a plain
 *     number comparison — no version-string parsing games.
 *  2. The app checks the repo's latest release on launch (throttled) and from
 *     Settings → App updates. If the release number is higher than the
 *     installed versionCode, it shows a notification + an in-app prompt.
 *  3. Downloading streams the APK directly in the native plugin (injected
 *     at build time by scripts/patch-android.mjs). Installing always needs the
 *     user's tap on Android's own installer screen — Android does not allow
 *     silent installs for sideloaded apps, and this app does not pretend to.
 *
 * IMPORTANT: the release check is unauthenticated, so the repo (or a mirror
 * repo that only holds releases) must be PUBLIC. A private repo answers 404
 * and the app reports "update server unreachable". Never embed a GitHub token
 * in the APK to work around that — anyone can extract it from the APK.
 */
export const UPDATE_NOTIFICATION_ID = 987_001;
const DOWNLOAD_KEY = "shiftlife-update-download";


export type UpdateCheck =
  | { status: "update"; release: ReleaseInfo }
  | { status: "latest"; release: ReleaseInfo | null }
  | { status: "unreachable"; message: string };

interface NativeUpdatePlugin {
  getAppVersion(): Promise<{ versionCode: number; versionName: string }>;
  download(options: { url: string; fileName: string }): Promise<{ downloadId: number }>;
  downloadStatus(options: { downloadId: number }): Promise<{
    state: "pending" | "running" | "paused" | "successful" | "failed" | "unknown";
    bytesDownloaded: number;
    bytesTotal: number;
  }>;
  install(options: { downloadId: number }): Promise<void>;
}

const NativeUpdate = registerPlugin<NativeUpdatePlugin>("ShiftLifeUpdate");

/** Version baked in at build time (fallback when the native plugin is absent). */
export function bakedVersion(): { versionCode: number; versionName: string } {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  const code = Number(env.VITE_APP_VERSION_CODE);
  return {
    versionCode: Number.isFinite(code) && code > 0 ? code : 0,
    versionName: env.VITE_APP_VERSION_NAME || "dev",
  };
}

export async function currentVersion(): Promise<{ versionCode: number; versionName: string }> {
  if (isNativeApp()) {
    try {
      const v = await NativeUpdate.getAppVersion();
      if (v.versionCode > 0) return v;
    } catch {
      /* older APK without the plugin — fall through to the baked version */
    }
  }
  return bakedVersion();
}


export async function checkForUpdate(
  fetchFn: typeof fetch = fetch,
  currentVersionCode?: number,
): Promise<UpdateCheck> {
  let res: Response;
  try {
    res = await fetchFn(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
    });
  } catch {
    return { status: "unreachable", message: "No internet connection — update check failed." };
  }
  if (res.status === 404) {
    return {
      status: "unreachable",
      message:
        "Update server not reachable (404). The GitHub repo is private, so the app cannot see new releases until the repo or a releases mirror is made public.",
    };
  }
  if (!res.ok) {
    return { status: "unreachable", message: `Update check failed (GitHub ${res.status}).` };
  }
  const release = parseRelease(await res.json().catch(() => null));
  if (!release) return { status: "latest", release: null };
  const current = currentVersionCode ?? (await currentVersion()).versionCode;
  return isUpdateAvailable(current, release)
    ? { status: "update", release }
    : { status: "latest", release };
}

/* ------------------------------------------------------------------ */
/* Download + install (native plugin, direct stream — see patch script) */
/* ------------------------------------------------------------------ */

export interface StoredDownload {
  downloadId: number;
  tag: string;
  versionCode: number;
  startedAt?: number;
}

export function storedDownload(): StoredDownload | null {
  try {
    const raw = localStorage.getItem(DOWNLOAD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDownload;
    return typeof parsed.downloadId === "number" ? parsed : null;
  } catch {
    return null;
  }
}

function rememberDownload(d: StoredDownload | null) {
  try {
    if (d) localStorage.setItem(DOWNLOAD_KEY, JSON.stringify(d));
    else localStorage.removeItem(DOWNLOAD_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Start downloading the update APK in the background. Returns the download id. */
export async function startUpdateDownload(release: ReleaseInfo): Promise<number> {
  if (!isNativeApp()) {
    // Browser: hand the APK link to the browser's own downloader.
    window.open(release.apkUrl, "_blank");
    return -1;
  }
  const { downloadId } = await NativeUpdate.download({
    url: release.apkUrl,
    fileName: `ShiftLife-${release.versionCode}.apk`,
  });
  rememberDownload({ downloadId, tag: release.tag, versionCode: release.versionCode, startedAt: Date.now() });
  return downloadId;
}

export async function updateDownloadState(): Promise<{
  download: StoredDownload;
  state: string;
  progress: number;
} | null> {
  const download = storedDownload();
  if (!download || !isNativeApp()) return null;
  try {
    const s = await NativeUpdate.downloadStatus({ downloadId: download.downloadId });
    const progress =
      s.state === "successful"
        ? 1
        : s.bytesTotal > 0
          ? Math.min(1, s.bytesDownloaded / s.bytesTotal)
          : 0;
    // A download stuck at 0 bytes for 2 minutes is dead (old DownloadManager
    // builds sat at 0% on GitHub's redirect) — clear it so the user can retry.
    const stuck =
      (s.state === "pending" || s.state === "running" || s.state === "paused") &&
      s.bytesDownloaded === 0 &&
      download.startedAt !== undefined &&
      Date.now() - download.startedAt > 120_000;
    if (s.state === "failed" || s.state === "unknown" || stuck) rememberDownload(null);
    return { download, state: stuck ? "failed" : s.state, progress };
  } catch {
    return null;
  }
}

/** Open Android's installer for the downloaded APK (user confirms there). */
export async function installDownloadedUpdate(): Promise<void> {
  const download = storedDownload();
  if (!download) throw new Error("No downloaded update found — download it first.");
  await NativeUpdate.install({ downloadId: download.downloadId });
}

/**
 * Phone notification that a new version exists. Fires almost immediately;
 * tapping it opens the app, where the update prompt / Settings card takes over.
 */
export async function notifyUpdateAvailable(release: ReleaseInfo, downloaded: boolean): Promise<void> {
  if (!isNativeApp() || Capacitor.getPlatform() !== "android") return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: UPDATE_NOTIFICATION_ID,
          title: downloaded ? "ShiftLife update downloaded" : "ShiftLife update available",
          body: downloaded
            ? `Version 1.0.${release.versionCode} is ready — tap to install.`
            : `Version 1.0.${release.versionCode} is available — tap to download and install.`,
          schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true },
          extra: { kind: "app-update", tag: release.tag },
        },
      ],
    });
  } catch {
    /* notifications are best-effort */
  }
}
