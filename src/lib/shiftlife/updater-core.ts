/**
 * Pure update logic (no Capacitor imports, so it is unit-testable in Node).
 * See updater.ts for the full flow and the public-repo requirement.
 */
export const UPDATE_REPO = "Sirrlevi/chsl-training-rotatingshifts";

export interface ReleaseInfo {
  tag: string;
  /** CI run number from the `apk-<n>` tag; equals the APK versionCode. */
  versionCode: number;
  name: string;
  notes: string;
  apkUrl: string;
  apkSize: number;
  publishedAt: string;
  htmlUrl: string;
}

/** Parse a GitHub "latest release" API payload. Returns null if it has no APK. */
export function parseRelease(json: unknown): ReleaseInfo | null {
  if (!json || typeof json !== "object") return null;
  const r = json as Record<string, unknown>;
  const tag = typeof r.tag_name === "string" ? r.tag_name : "";
  const assets = Array.isArray(r.assets) ? (r.assets as Array<Record<string, unknown>>) : [];
  const apk = assets.find(
    (a) => typeof a.name === "string" && a.name.toLowerCase().endsWith(".apk"),
  );
  if (!tag || !apk || typeof apk.browser_download_url !== "string") return null;
  const fromTag = /(?:apk-|v1\.0\.)(\d+)/.exec(tag);
  const versionCode = fromTag ? Number(fromTag[1]) : 0;
  if (!versionCode) return null;
  return {
    tag,
    versionCode,
    name: typeof r.name === "string" && r.name ? r.name : `ShiftLife 1.0.${versionCode}`,
    notes: typeof r.body === "string" ? r.body : "",
    apkUrl: apk.browser_download_url,
    apkSize: typeof apk.size === "number" ? apk.size : 0,
    publishedAt: typeof r.published_at === "string" ? r.published_at : "",
    htmlUrl: typeof r.html_url === "string" ? r.html_url : "",
  };
}

export function isUpdateAvailable(currentVersionCode: number, release: ReleaseInfo): boolean {
  return release.versionCode > currentVersionCode;
}
