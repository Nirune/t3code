# T3 Code Mod

Catatan mod pribadi T3 Code mobile (Android): apa ini, apa bedanya dari upstream, cara build dan
pasang, fitur yang sudah masuk, dan rencana berikutnya. Update terakhir: 2026-12-09.

## Ringkasnya

- Fork: `Nirune/t3code` (publik, fork GitHub dari `pingdotgg/t3code`). Branch kerja: `main-mod`.
- Upstream: `pingdotgg/t3code`, branch `main`. Cuma dibaca. Push ke upstream dimatikan
  (`git remote -v` nunjukin `DISABLED`). Jangan push, PR, comment, atau bikin issue di upstream.
- Fokus: cuma `apps/mobile` (React Native, Expo dev client, Android). Web, desktop, server, dan
  `apps/mobile-nitro` (port uji coba pakai Nitro UI) nggak diubah dan sengaja nggak dipisah:
  mobile bergantung ke `packages/*`, dan skrip sinkron mobile baca langsung dari `apps/web`.
- Basis upstream saat clone: `671cf9b7cf` (2026-12-08, `fix(shared): a lone Tibetan stack no
  longer doubles in the project monogram (#50843)`).
- Lisensi MIT (kode saja). Nama dan branding T3 Code nggak ikut, lihat `TRADEMARK.md`.

## Remote dan branch

| Remote     | URL                                       | Push                            |
| ---------- | ----------------------------------------- | ------------------------------- |
| `origin`   | `https://github.com/Nirune/t3code`        | boleh, cuma setelah user izinin |
| `upstream` | `https://github.com/pingdotgg/t3code.git` | `DISABLED`                      |

`gh repo set-default` diarahkan ke `Nirune/t3code`, jadi `gh pr create` nggak nyasar ke upstream.
Default branch fork di GitHub masih `main`, belum dijadiin `main-mod`.

## Identitas aplikasi

| Hal             | Play Store (asli)    | Mod                                                          |
| --------------- | -------------------- | ------------------------------------------------------------ |
| Varian          | `production`         | `preview`                                                    |
| Nama            | T3 Code              | T3 Code Preview                                              |
| Package         | `com.t3tools.t3code` | `com.t3tools.t3code.preview`                                 |
| Badge di header | BETA                 | NIGHTLY (label tampilan varian preview, bukan channel rilis) |
| Tanda tangan    | kunci Play           | debug keystore lokal                                         |
| Update          | otomatis dari Play   | manual: build lalu `adb install -r`                          |
| JS              | OTA                  | dibundel di APK, nggak butuh Metro                           |

`versionName=2.5.0` itu fallback di `apps/mobile/app.config.ts` (`T3CODE_MOBILE_VERSION ?? "2.5.0"`),
bukan nomor rilis Play. Kodenya lebih baru dari rilis 2.5.0 plus fitur mod. Karena package-nya beda,
keduanya terpasang berdampingan. Data terpisah, jadi server harus di-pair ulang di app Preview.

## Build dan pasang

Toolchain lokal (user-local, nggak butuh sudo): JDK 17 di `~/.local/opt/jdk-17.0.21.1+2`, Android SDK
di `~/.local/opt/android-sdk` (platform 37.0, build-tools 37.0.0, NDK 27.1, cmake 3.22.1).
`vp` nggak ada di PATH global: tambah `node_modules/.bin`.

```fish
cd ~/Projects/t3code-mod
fish_add_path -g (pwd)/node_modules/.bin
npx -y pnpm@12.26.0 install --frozen-lockfile    # percobaan pertama sempat gagal di postinstall tree-sitter, ulang aja

# prebuild sekali (android/ di-gitignore), lalu build arm64 saja
cd apps/mobile
APP_VARIANT=preview EXPO_NO_GIT_STATUS=1 npx expo prebuild --clean --platform android
cd android
set -x JAVA_HOME ~/.local/opt/jdk-17.0.21.1+2
set -x ANDROID_HOME ~/.local/opt/android-sdk
set -x APP_VARIANT preview
./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a

# pasang tanpa menghapus data
adb install -r app/build/outputs/apk/release/app-release.apk
```

- Hasil: `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` (sekitar 105 MB, arm64).
  Tanpa flag arsitektur jadi 264 MB karena ikut 4 ABI.
- Waktu build (pengalaman di laptop ini): pertama 1j17m (4 ABI), arm64 setelahnya 1 sampai 6 menit
  selama cache Gradle panas.
- HP lewat Wireless debugging (`adb-ef9afb52-nccZ2a._adb-tls-connect._tcp`). `adb` sering putus
  kalau HP standby atau WiFi pindah.
- Konek ke server laptop: `ufw` default-nya DROP, jadi port server (3773) harus dibuka buat subnet
  WiFi, misalnya `sudo ufw allow in on wlan0 from 192.168.43.0/24 to any port 3773 proto tcp`.
  Server harus jalan dengan akses LAN (`t3 up --lan` atau Network access di desktop), lalu `t3 pair`.

## Cek sebelum commit

```fish
vp run check:changed          # format, lint, knip, i18n, typecheck, test, react compiler
cd apps/mobile; vp test run <file>   # satu file
```

Jebakan yang sudah kejadian:

- Folder `.playwright-mcp/` (untracked, sisa sesi lain) bikin tahap `format` merah. Bukan salah kode.
- `vp run i18n:generate` mengacak urutan seluruh katalog terjemahan (diff ribuan baris). Ambil cuma
  key barunya dan tambahkan di akhir tiap `apps/mobile/src/i18n/translations/*.json`.
- Hermes (engine JS di HP) nggak punya `Array#toSpliced`, lint nangkep ini. Pakai `slice`.
- Test import dari `vite-plus/test`, bukan `vitest`.
- Tipe `Schema.TaggedError` banyak muncul sebagai "suggestion" di typecheck, abaikan.

## Aturan kerja

1. Edit, jalankan cek, build `preview`, `adb install -r`, user test di HP.
2. Commit lokal kalau user sudah konfirmasi tampilannya. Conventional Commits, bahasa Inggris,
   stage file spesifik (jangan `git add -A` atau `git add .`), akhiri dengan baris Co-Authored-By.
3. Push cuma kalau user bilang "push" di percakapan itu. Izin berlaku sekali. Ke `origin` saja.
4. Jangan uninstall, jangan `pm clear`. Jangan force push atau rewrite history yang sudah di-push.
5. Laporan akhir: "Status: terpasang, menunggu test manual." sampai user konfirmasi.

## Fitur yang sudah masuk

Tiga commit di atas basis upstream, semuanya sudah ke-push ke `origin/main-mod`.

| Commit       | Isi                                                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `d6ab2cb623` | Pilihan **Working section position** di Settings > General (Above atau Below active threads, default Below, cuma muncul kalau Working section nyala). "Above" menaruh Working tepat di bawah thread yang dipin.                                             |
| `cad04ed08f` | Baris ringkasan perubahan di bawah balasan terakhir agent yang ngubah file: `N files +A -D` plus 5 titik hijau/merah sesuai proporsi. Di-tap jadi daftar file (maks 8), tap file membuka layar Review di turn itu.                                          |
| `93b165730d` | **Working section tetap jalan di Boring sidebar.** Sebelumnya mati di mode folder. Sekarang thread yang kerja keluar dari foldernya dan kumpul di Working, di atas atau di bawah folder sesuai opsi posisi. Reorder thread aktif tetap mati di mode folder. |

File utama:

- Working section: `features/threads/threadListV2.ts` (urutan), `thread-list-shelf-anchor.tsx` (spacer
  bawah), `useThreadListV2.ts` dan `use-thread-list-v2-shelf-preferences.ts` (nilai preferensi),
  `ThreadSettingsSections.tsx` (UI), `persistence/mobile-preferences.ts` (simpan).
- Ringkasan diff: `features/threads/ThreadTurnChanges.tsx` (komponen), `turnChangesSummary.ts` (hitung
  titik dan total, ada test), `ThreadFeed.tsx` (disambungkan lewat `turnChangesByRunId`). Datanya dari
  `deriveThreadCheckpointSummaries`, tanpa scan pesan. Diff sendiri pakai layar Review yang sudah ada.

Belum dicek di dua fitur itu: tombol Review butuh izin baca file dari server (kalau nggak ada, Review
kosong), tinggi baris ringkasan belum diatur ke estimasi ukuran list (scroll bisa loncat dikit di thread
panjang), dan string baru cuma bahasa Inggris (belum diterjemahin).

## Rencana (belum dikerjakan)

Semua di bawah ini baru didiskusikan. Belum ada kode. Yang berlabel "Draft, ditunda" disimpan buat
nanti, bukan antrean kerja.

### Draft, ditunda: Agent profiles

Status: ditunda sampai user minta lagi. Preview alurnya sudah dibuat, kode belum ada.

Pengganti favorit model ala Paseo: satu paket bernama berisi provider, model, mode izin, dan thinking
(mungkin juga mode kerja Build/Plan/Chat), diterapin dengan satu tap.

- Simpan di HP (`mobile-preferences.ts`), bukan di server: nggak ubah `packages/contracts`, jauh dari
  konflik upstream. Konsekuensinya nggak sinkron antar perangkat.
- Bagian **Profiles** di atas sheet Agent settings, layar kelola (urut drag, menu edit/duplikat/hapus),
  dan **Save as profile** dari setelan aktif. Profile yang providernya hilang ditandai Unavailable.
- Fitur "agent bisa milih profile buat delegasi" dilewatin (butuh tool MCP dan server).
- Perlu dicek dulu: aturan ganti provider di tengah thread, kebijakan terkelola (managed policy) yang
  bisa melarang mode tertentu, dan apakah mode kerja itu setelan thread.

### Draft, ditunda: Selector Reasoning satu langkah

Status: ditunda sampai user minta lagi. Preview segmented dan slider sudah dibuat, belum ada pilihan.

Sekarang Reasoning itu baris yang membuka layar baru (dua langkah). Opsi: slider memakai `SliderRow`
yang sudah ada (cocok untuk 5 level), segmented (3 sampai 4 pilihan, "Extra High" kepotong), atau
tetap seperti sekarang. Pertanyaan terbuka: slider cuma buat Reasoning atau semua `select` yang
berurutan, dan cara menampilkan `ultrathink`.

### Belum diputuskan: rapiin daftar model

Hapus duplikat Favorites vs grup provider, tiap provider nampilin favorit dulu dengan "Show all N",
nama model satu baris. Preview sudah dibuat. Kalau profile nanti jadi, bagian Favorites di picker bisa
disembunyikan, jadi ini mungkin ikut ditunda.

### Belum diputuskan: kandidat dari OpenCode Android (belum ada yang dipilih)

Yang ada di OpenCode tapi nggak ketemu di T3 mobile (hasil grep, belum dicoba langsung): gaya animasi
Thinking, Colorful Replies dan Pure Black, import font, voice delegator, tab dan attach output di
terminal, What's New, setelan sound effects, connection health.

## Sudah diputuskan: nggak dikerjain

- **Seleksi teks di sel tabel markdown.** Penyebabnya library native `react-native-enriched-markdown`
  (sel tabel `TextView` dengan menu copy tabel). Fix butuh patch pnpm di library vendored dan build
  native. Dibatalkan karena perawatannya nggak sepadan. Workaround: Copy as Markdown.
- **Misahin desktop atau web dari repo.** Desktop cuma 4,7 MB, dan web dibutuhkan skrip mobile.
  Yang berat itu `.git` (822 MB) dan hasil build mobile.
- **Toggle "Keep Keyboard While Scrolling".** Di Android T3 itu sudah perilaku default.

## Merge upstream

```fish
git fetch upstream
git switch -c merge-upstream main-mod
git merge upstream/main
# beresin konflik, jalankan cek, build, pasang, tunggu konfirmasi
git switch main-mod; and git merge --ff-only merge-upstream
```

Titik konflik yang diperkirakan: `ThreadFeed.tsx` dan `threadListV2.ts` (file yang diubah mod dan sering
disentuh upstream), katalog terjemahan (urutan key), dan `pnpm-lock.yaml` kalau ada patch dependency.
Upstream `main` punya rilis mobile sendiri (tag `mobile-android-build/*`), jadi saat naik versi, cek
nilai fallback `2.5.0` di `app.config.ts`.
