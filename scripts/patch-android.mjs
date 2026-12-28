// Runs in CI right after `npx cap add android`. Tweaks the generated Android project:
// permissions for reminders, dark status bar, version numbers, notification + launcher icons.
// Cosmetic steps never fail the build; only a warning is printed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ANDROID = "android";
const APP = join(ANDROID, "app");
const RES = join(APP, "src/main/res");
const BG = "#141614";
const run = Number(process.env.GITHUB_RUN_NUMBER || 1) || 1;

function step(name, fn) {
  try {
    fn();
    console.log(`[patch] ok: ${name}`);
  } catch (err) {
    console.warn(`[patch] skipped: ${name} — ${err instanceof Error ? err.message : err}`);
  }
}

// 1. Permissions (reminders on Android 13+, exact alarms, survive reboot)
step("manifest permissions", () => {
  const file = join(APP, "src/main/AndroidManifest.xml");
  let xml = readFileSync(file, "utf8");
  const wanted = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.VIBRATE",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.SCHEDULE_EXACT_ALARM",
    "android.permission.USE_EXACT_ALARM",
  ].filter((p) => !xml.includes(`"${p}"`));
  if (wanted.length === 0) return;
  const lines = wanted.map((p) => `    <uses-permission android:name="${p}" />`).join("\n");
  if (!xml.includes("<application")) throw new Error("no <application> tag");
  xml = xml.replace("<application", `${lines}\n\n    <application`);
  writeFileSync(file, xml);
});

// 2. Dark status/navigation bar, no edge-to-edge overlap
step("theme (status bar)", () => {
  const file = join(RES, "values/styles.xml");
  let xml = readFileSync(file, "utf8");
  if (xml.includes("windowOptOutEdgeToEdgeEnforcement")) return;
  const extra = [
    `        <item name="android:statusBarColor">#0c0d0c</item>`,
    `        <item name="android:navigationBarColor">#0c0d0c</item>`,
    `        <item name="android:windowLightStatusBar">false</item>`,
    `        <item name="android:windowOptOutEdgeToEdgeEnforcement">true</item>`,
  ].join("\n");
  const re = /(<style\s+name="AppTheme\.NoActionBar"[^>]*>)/;
  if (!re.test(xml)) throw new Error("AppTheme.NoActionBar not found");
  xml = xml.replace(re, `$1\n${extra}`);
  writeFileSync(file, xml);
});

// 3. Version (each CI run gets a higher versionCode so new APKs install over old ones)
step("version numbers", () => {
  const file = join(APP, "build.gradle");
  let gradle = readFileSync(file, "utf8");
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${run}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "1.0.${run}"`);
  writeFileSync(file, gradle);
});

// 4. Notification icon (referenced from capacitor.config.json)
step("notification icon", () => {
  const dir = join(RES, "drawable");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "ic_stat_shiftlife.xml"),
    `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp"
    android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF"
      android:pathData="M11.99,2C6.47,2 2,6.48 2,12s4.47,10 9.99,10C17.52,22 22,17.52 22,12S17.52,2 11.99,2zM12,20c-4.42,0 -8,-3.58 -8,-8s3.58,-8 8,-8 8,3.58 8,8 -3.58,8 -8,8zM12.5,7H11v6l5.25,3.15 0.75,-1.23 -4.5,-2.67z"/>
</vector>
`,
  );
});

// 5. Launcher icon from public/icon-512.png (needs ImageMagick, present on GitHub runners)
step("launcher icon", () => {
  const src = "public/icon-512.png";
  if (!existsSync(src)) throw new Error(`${src} missing`);
  const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  const adaptive = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
  for (const [density, size] of Object.entries(legacy)) {
    const dir = join(RES, `mipmap-${density}`);
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) {
      if (/^ic_launcher.*\.webp$/.test(f)) rmSync(join(dir, f));
    }
    for (const name of ["ic_launcher.png", "ic_launcher_round.png"]) {
      execFileSync("convert", [src, "-resize", `${size}x${size}`, join(dir, name)]);
    }
    const a = adaptive[density];
    const inner = Math.round(a * 0.6);
    execFileSync("convert", [
      "-size", `${a}x${a}`, "xc:none",
      "(", src, "-gravity", "center", "-crop", "400x400+0+0", "+repage", "-resize", `${inner}x${inner}`, ")",
      "-gravity", "center", "-composite",
      join(dir, "ic_launcher_foreground.png"),
    ]);
  }
  const bgFile = join(RES, "values/ic_launcher_background.xml");
  if (existsSync(bgFile)) {
    const xml = readFileSync(bgFile, "utf8").replace(/#[0-9A-Fa-f]{6,8}/, BG);
    writeFileSync(bgFile, xml);
  }
});


const UPDATE_PLUGIN_JAVA = `package com.shiftlife.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * ShiftLife in-app updater: reports the installed version, downloads the new
 * APK, and opens the system installer for it.
 * Generated by scripts/patch-android.mjs — edit it there, not in android/.
 *
 * The download is a direct HttpURLConnection stream, NOT DownloadManager:
 * GitHub release asset URLs 302-redirect to a signed storage URL, and
 * DownloadManager sits at 0% on those on some devices (seen in the wild
 * 2026-12-28). State lives in SharedPreferences so status/install survive
 * the app being closed mid-download.
 */
@CapacitorPlugin(name = "ShiftLifeUpdate")
public class UpdatePlugin extends Plugin {

    private static final String PREFS = "shiftlife-update";
    private static volatile boolean downloading = false;

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private File downloadDir() {
        File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir != null && !dir.exists()) dir.mkdirs();
        return dir;
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager()
                    .getPackageInfo(getContext().getPackageName(), 0);
            JSObject ret = new JSObject();
            ret.put("versionCode", Build.VERSION.SDK_INT >= 28
                    ? info.getLongVersionCode() : info.versionCode);
            ret.put("versionName", info.versionName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not read app version", e);
        }
    }

    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url");
        final String fileName = call.getString("fileName", "ShiftLife-update.apk");
        if (url == null || url.isEmpty()) {
            call.reject("Missing download url");
            return;
        }
        final long id = System.currentTimeMillis();
        prefs().edit()
                .putLong("id", id)
                .putString("fileName", fileName)
                .putString("state", "running")
                .putLong("done", 0)
                .putLong("total", 0)
                .remove("error")
                .apply();
        downloading = true;
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String current = url;
                for (int hop = 0; hop < 6; hop++) {
                    conn = (HttpURLConnection) new URL(current).openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "ShiftLife-Updater");
                    int code = conn.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String next = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (next == null) throw new Exception("Redirect without Location");
                        current = new URL(new URL(current), next).toString();
                        continue;
                    }
                    if (code != 200) throw new Exception("Download failed (HTTP " + code + ")");
                    long total = conn.getContentLengthLong();
                    prefs().edit().putLong("total", total).apply();
                    File out = new File(downloadDir(), fileName);
                    long done = 0;
                    try (InputStream in = conn.getInputStream();
                         FileOutputStream fos = new FileOutputStream(out)) {
                        byte[] buf = new byte[65536];
                        int n;
                        long lastSave = 0;
                        while ((n = in.read(buf)) > 0) {
                            fos.write(buf, 0, n);
                            done += n;
                            if (done - lastSave > 262144) {
                                lastSave = done;
                                prefs().edit().putLong("done", done).apply();
                            }
                        }
                    }
                    if (total > 0 && done < total) throw new Exception("Download incomplete");
                    prefs().edit().putLong("done", done).putString("state", "successful").apply();
                    return;
                }
                throw new Exception("Too many redirects");
            } catch (Exception e) {
                prefs().edit().putString("state", "failed")
                        .putString("error", String.valueOf(e.getMessage())).apply();
            } finally {
                downloading = false;
                if (conn != null) conn.disconnect();
            }
        }).start();
        JSObject ret = new JSObject();
        ret.put("downloadId", id);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadStatus(PluginCall call) {
        Long id = call.getLong("downloadId");
        JSObject ret = new JSObject();
        SharedPreferences p = prefs();
        if (id == null || p.getLong("id", -1) != id) {
            ret.put("state", "unknown");
            ret.put("bytesDownloaded", 0);
            ret.put("bytesTotal", 0);
            call.resolve(ret);
            return;
        }
        String state = p.getString("state", "unknown");
        // App was killed mid-download: the thread is gone, so it will never finish.
        if ("running".equals(state) && !downloading) state = "failed";
        ret.put("state", state);
        ret.put("bytesDownloaded", p.getLong("done", 0));
        ret.put("bytesTotal", p.getLong("total", 0));
        String error = p.getString("error", null);
        if (error != null) ret.put("error", error);
        call.resolve(ret);
    }

    @PluginMethod
    public void install(PluginCall call) {
        Context ctx = getContext();
        // Android 8+: the user must allow this app to install packages once.
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(settings);
            call.reject("Allow ShiftLife to install apps, then tap Install again.");
            return;
        }
        try {
            String fileName = prefs().getString("fileName", null);
            if (fileName == null) {
                call.reject("Downloaded APK not found — download the update again.");
                return;
            }
            File apk = new File(downloadDir(), fileName);
            if (!apk.exists() || apk.length() == 0) {
                call.reject("Downloaded APK not found — download the update again.");
                return;
            }
            Uri contentUri = FileProvider.getUriForFile(
                    ctx, ctx.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open the installer", e);
        }
    }
}
`;

// 6. In-app updater: native plugin (direct download + installer intent),
//    FileProvider for the downloaded APK, and install permission.
//    JS side: src/lib/shiftlife/updater.ts (plugin name "ShiftLifeUpdate").
step("updater plugin", () => {
  const javaDir = join(APP, "src/main/java/com/shiftlife/app");
  mkdirSync(javaDir, { recursive: true });
  writeFileSync(join(javaDir, "UpdatePlugin.java"), UPDATE_PLUGIN_JAVA);

  const xmlDir = join(RES, "xml");
  mkdirSync(xmlDir, { recursive: true });
  writeFileSync(
    join(xmlDir, "file_paths.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<paths>\n    <external-files-path name="downloads" path="Download/" />\n    <files-path name="files" path="." />\n    <cache-path name="cache" path="." />\n</paths>\n`,
  );

  const manifestFile = join(APP, "src/main/AndroidManifest.xml");
  let xml = readFileSync(manifestFile, "utf8");
  if (!xml.includes("REQUEST_INSTALL_PACKAGES")) {
    xml = xml.replace(
      "<application",
      `    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n\n    <application`,
    );
  }
  if (!xml.includes(".fileprovider")) {
    const provider = [
      `        <provider`,
      `            android:name="androidx.core.content.FileProvider"`,
      `            android:authorities="\${applicationId}.fileprovider"`,
      `            android:exported="false"`,
      `            android:grantUriPermissions="true">`,
      `            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/file_paths" />`,
      `        </provider>`,
    ].join("\n");
    xml = xml.replace("</application>", `${provider}\n    </application>`);
  }
  writeFileSync(manifestFile, xml);

  const mainActivity = join(javaDir, "MainActivity.java");
  let main = readFileSync(mainActivity, "utf8");
  if (!main.includes("UpdatePlugin")) {
    main = main.replace(
      /public class MainActivity extends BridgeActivity \{[^}]*\}/,
      `public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(UpdatePlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n}`,
    );
    writeFileSync(mainActivity, main);
  }
});
