# ShiftLife → Android APK (GitHub Actions)

Phone se hi APK banane ke 2 tareeke. Dono me build GitHub ke server par hota hai (free).

## Tareeka A — Browser only (sabse aasaan)
1. github.com par login karo → **New repository** (Private rakho) → Create.
2. Repo me **Add file → Upload files** → `ShiftLife-android-project.zip` upload karo → **Commit**.
3. **Add file → Create new file** → naam likho: `.github/workflows/build-apk.yml`
   → `build-apk.yml` file ka poora text paste karo → **Commit**.
4. **Actions** tab → "Build Android APK" → agar khud start na ho to **Run workflow**.
5. ~8–12 min baad **Releases** (repo ke right side / Code tab) me `ShiftLife.apk` milega → tap karke download → install.
   (Phone: Settings → "Install unknown apps" → Chrome/Files ko allow.)

## Tareeka B — Termux se git push
```
pkg install git unzip
termux-setup-storage
cd ~ && unzip ~/storage/downloads/ShiftLife-android-project.zip -d shiftlife && cd shiftlife
git init && git add -A && git commit -m "ShiftLife"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO.git
git push -u origin main
```
(Password ki jagah GitHub *Personal Access Token* — Settings → Developer settings → Tokens (classic) → scope: `repo` + `workflow`.)

## Baad me update
Code badalne ke baad push karo (ya zip dobara upload) → naya APK apne aap ban jayega, purane ke upar install hoga aur data bacha rahega
(kyunki `ci/debug.keystore` fixed hai — isko delete/badalna mat).

## Kya kya badla gaya
- `vite.mobile.config.ts`, `mobile.html`, `src/mobile/*` — app ka static (offline) build, server ke bina.
- `capacitor.config.json`, `scripts/patch-android.mjs`, `ci/build-apk.sh`, `.github/workflows/build-apk.yml` — APK build pipeline.
- `src/lib/shiftlife/notifications.ts`, `native.ts`, `export.ts`, `components/providers.tsx`, `routes/settings.tsx` — phone par reminders (7 din aage schedule) + backup export (Share sheet).

## Data
Sab kuch phone me hi save hota hai. Uninstall karne se data jayega — pehle Settings → Backup export kar lo.

## Auto-update (2026-12-28 se)
- Har push to `main` → GitHub Actions APK banata hai → Release `apk-<run number>`
  publish hota hai. APK ka versionCode bhi wahi run number hai.
- App launch par (6 ghante me ek baar) aur Settings → App updates se latest
  release check karti hai. Naya version mile to phone notification + in-app
  prompt aata hai; auto-download on ho to APK background me download ho jata
  hai, phir **Install update** button se Android installer khulta hai
  (install confirm hamesha user ko karna padta hai — Android silent install
  allow nahi karta). Auto-check / auto-download Settings me band kar sakte ho.
- **Zaroori:** update check bina login ke hota hai, isliye repo (ya sirf
  releases wala mirror repo) **public** hona chahiye. Private repo par GitHub
  404 deta hai aur app "update server not reachable" dikhayegi. APK ke andar
  GitHub token kabhi mat daalna — koi bhi APK se nikaal lega.
- Pehli baar install par Android "allow install unknown apps" puchega —
  ShiftLife ko allow kar do, uske baad updates ek tap me lagenge.

## Holidays 2027
Calendar me 2027 ke central gazetted (DoPT order 16 Jul 2026) + Haryana
gazetted (notification 16 Dec 2026) holidays paid day-off ki tarah, aur
restricted (optional) festivals event ki tarah dikhte hain — restricted ko
Holidays screen se on karne par hi vo day-off/salary me count hota hai.
