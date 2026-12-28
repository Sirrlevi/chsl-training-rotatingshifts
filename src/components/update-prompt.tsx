import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { isNativeApp } from "@/lib/shiftlife/native";
import { useAppStore } from "@/lib/shiftlife/store";
import {
  checkForUpdate,
  installDownloadedUpdate,
  notifyUpdateAvailable,
  startUpdateDownload,
  storedDownload,
  updateDownloadState,
  type ReleaseInfo,
} from "@/lib/shiftlife/updater";

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000; // auto-check at most every 6 hours

type Phase = "found" | "downloading" | "downloaded" | "failed";

/**
 * Launch-time update check (Android app only): if a newer GitHub Release
 * exists, notify on the phone, optionally auto-download the APK, and show
 * this prompt with Download / Install buttons. Manual control lives in
 * Settings → App updates.
 */
export function UpdatePrompt() {
  const hydrateDone = useAppStore((s) => s.hydrateDone);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [phase, setPhase] = useState<Phase>("found");
  const [progress, setProgress] = useState(0);
  const [open, setOpen] = useState(false);
  const started = useRef(false);

  // Poll download progress while a download is running.
  useEffect(() => {
    if (phase !== "downloading" || !release) return;
    const id = window.setInterval(async () => {
      const s = await updateDownloadState();
      if (!s) return;
      setProgress(s.progress);
      if (s.state === "successful") {
        setPhase("downloaded");
        void notifyUpdateAvailable(release, true);
      } else if (s.state === "failed" || s.state === "unknown") {
        setPhase("failed");
      }
    }, 1200);
    return () => window.clearInterval(id);
  }, [phase, release]);

  useEffect(() => {
    if (!hydrateDone || started.current || !isNativeApp()) return;
    started.current = true;
    void (async () => {
      const st = useAppStore.getState();
      const prefs = st.settings.updates ?? { autoCheck: true, autoDownload: true, lastCheckedAt: "", lastNotifiedTag: "" };
      if (!prefs.autoCheck) return;
      const last = Date.parse(prefs.lastCheckedAt || "");
      if (Number.isFinite(last) && Date.now() - last < CHECK_EVERY_MS) return;
      const result = await checkForUpdate();
      useAppStore.getState().patchSettings({
        updates: { ...useAppStore.getState().settings.updates, lastCheckedAt: new Date().toISOString() },
      });
      if (result.status !== "update") return; // latest / unreachable: stay quiet on launch
      const rel = result.release;
      setRelease(rel);
      setOpen(true);
      const already = storedDownload();
      if (already && already.versionCode >= rel.versionCode) {
        const s = await updateDownloadState();
        if (s?.state === "successful") {
          setPhase("downloaded");
          setProgress(1);
          return;
        }
        if (s && (s.state === "running" || s.state === "pending")) {
          setPhase("downloading");
          return;
        }
      }
      if (prefs.lastNotifiedTag !== rel.tag) {
        void notifyUpdateAvailable(rel, false);
        useAppStore.getState().patchSettings({
          updates: { ...useAppStore.getState().settings.updates, lastNotifiedTag: rel.tag },
        });
      }
      if (prefs.autoDownload) {
        try {
          await startUpdateDownload(rel);
          setPhase("downloading");
        } catch {
          setPhase("failed");
        }
      }
    })();
  }, [hydrateDone]);

  if (!release) return null;
  const sizeMb = release.apkSize ? ` · ${(release.apkSize / 1024 / 1024).toFixed(1)} MB` : "";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent title="Update available">
        <div className="space-y-3">
          <p className="text-sm">
            <span className="font-medium">ShiftLife 1.0.{release.versionCode}</span>
            {sizeMb} is ready.
            {phase === "downloaded"
              ? " It is already downloaded — tap Install, Android will ask you to confirm."
              : phase === "downloading"
                ? " Downloading in the background…"
                : " Download it now, then install over the current app — your data stays."}
          </p>
          {release.notes && (
            <p className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
              {release.notes.slice(0, 600)}
            </p>
          )}
          {phase === "downloading" && <Progress value={Math.round(progress * 100)} />}
          {phase === "failed" && (
            <p className="text-xs text-destructive">Download failed — check your connection and try again.</p>
          )}
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>
              Later
            </Button>
            {phase === "downloaded" ? (
              <Button
                className="flex-1"
                onClick={async () => {
                  try {
                    await installDownloadedUpdate();
                  } catch (err) {
                    toast(err instanceof Error ? err.message : "Could not open the installer");
                  }
                }}
              >
                Install update
              </Button>
            ) : (
              <Button
                className="flex-1"
                disabled={phase === "downloading"}
                onClick={async () => {
                  try {
                    await startUpdateDownload(release);
                    setPhase("downloading");
                    setProgress(0);
                  } catch {
                    setPhase("failed");
                  }
                }}
              >
                {phase === "downloading" ? "Downloading…" : "Download update"}
              </Button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Auto-check and auto-download can be turned off in Settings → App updates.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
