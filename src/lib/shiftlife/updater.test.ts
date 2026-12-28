import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUpdateAvailable, parseRelease } from "./updater-core.ts";

const payload = {
  tag_name: "apk-42",
  name: "ShiftLife APK #42",
  body: "Holidays 2027 + auto-update",
  published_at: "2026-12-28T00:00:00Z",
  html_url: "https://github.com/Sirrlevi/chsl-training-rotatingshifts/releases/tag/apk-42",
  assets: [
    { name: "notes.txt", browser_download_url: "https://example.com/notes.txt", size: 10 },
    {
      name: "ShiftLife.apk",
      browser_download_url: "https://github.com/x/y/releases/download/apk-42/ShiftLife.apk",
      size: 12_000_000,
    },
  ],
};

describe("parseRelease", () => {
  it("extracts versionCode from the apk-<run> tag and finds the APK asset", () => {
    const r = parseRelease(payload);
    assert.equal(r?.versionCode, 42);
    assert.equal(r?.tag, "apk-42");
    assert.match(r?.apkUrl ?? "", /ShiftLife\.apk$/);
    assert.equal(r?.apkSize, 12_000_000);
  });
  it("returns null without an APK asset or a versioned tag", () => {
    assert.equal(parseRelease({ tag_name: "apk-1", assets: [] }), null);
    assert.equal(parseRelease({ ...payload, tag_name: "latest" }), null);
    assert.equal(parseRelease(null), null);
    assert.equal(parseRelease("nope"), null);
  });
});

describe("isUpdateAvailable", () => {
  it("only a higher build number counts as an update", () => {
    const r = parseRelease(payload)!;
    assert.equal(isUpdateAvailable(41, r), true);
    assert.equal(isUpdateAvailable(42, r), false);
    assert.equal(isUpdateAvailable(43, r), false);
    assert.equal(isUpdateAvailable(0, r), true); // dev/unknown build
  });
});
