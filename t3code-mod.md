# T3 Code Mod

Catatan mod pribadi T3 Code mobile (Android): apa ini, apa bedanya dari upstream, cara build dan
pasang, fitur yang sudah masuk, dan rencana berikutnya. Update terakhir: 2026-12-19.

## Ringkasnya

- Fork: `Nirune/t3code` (publik, fork GitHub dari `pingdotgg/t3code`). Branch kerja: `main-mod`.
- Upstream: `pingdotgg/t3code`, branch `main`. Cuma dibaca. Push ke upstream dimatikan
  (`git remote -v` nunjukin `DISABLED`). Jangan push, PR, comment, atau bikin issue di upstream.
- Fokus: cuma `apps/mobile` (React Native, Expo dev client, Android). Web, desktop, server, dan
  `apps/mobile-nitro` (port uji coba pakai Nitro UI) nggak diubah dan sengaja nggak dipisah:
  mobile bergantung ke `packages/*`, dan skrip sinkron mobile baca langsung dari `apps/web`.
- Sinkron upstream terakhir: `70ff954f11` (2026-12-19, `fix(mobile): use themed Dialog.alert in
  SavedViewsMenu (#59773)`), lewat merge `3e08e34fc7` (1869 commit). Sebelumnya `d5a08b2247`
  (2026-12-11, merge `56c9896337`).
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
| Update          | otomatis dari Play   | manual: build lalu pasang lewat adb                          |
| JS              | OTA                  | dibundel di APK, nggak butuh Metro                           |
| Push notif      | lewat T3 Connect     | nggak ada (lihat Sound effects dan Background alerts)        |

`versionName` (2.6.2 per 2026-12-19) itu fallback di `apps/mobile/app.config.ts` (`T3CODE_MOBILE_VERSION ?? "..."`),
bukan nomor rilis Play. Karena package-nya beda, keduanya terpasang berdampingan. Data terpisah, jadi
server harus di-pair ulang di app Preview.

Build mod nggak punya config T3 Connect, jadi Settings tampil versi "lokal". Push notification
butuh `google-services.json` Firebase milik T3 plus relay resmi, jadi nggak bisa jalan di mod. Kalau
butuh push, pasang app Play Store di sebelahnya.

## Build dan pasang

Toolchain lokal (user-local, nggak butuh sudo): JDK 17 di `~/.local/opt/jdk-17.0.21.1+2`, Android SDK
di `~/.local/opt/android-sdk` (platform 37.0, build-tools 37.0.0, NDK 27.1, cmake 3.22.1).
`vp` nggak ada di PATH global: tambah `node_modules/.bin`. `vp i` juga gagal karena pnpm nggak ada
di PATH, jadi install pakai `npx`.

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

# pasang ke Mi 11 tanpa menghapus data (push dulu biar retry cepat)
set s adb-ef9afb52-nccZ2a._adb-tls-connect._tcp
adb -s $s push app/build/outputs/apk/release/app-release.apk /data/local/tmp/t3code-preview.apk
adb -s $s shell pm install -r /data/local/tmp/t3code-preview.apk
adb -s $s shell rm -f /data/local/tmp/t3code-preview.apk
```

- Hasil: `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` (sekitar 110 MB, arm64).
  Tanpa flag arsitektur jadi sekitar 276 MB karena ikut 4 ABI.
- Waktu build (pengalaman di laptop ini): pertama 1j17m (4 ABI), arm64 setelahnya 5 sampai 20 menit,
  setelah merge besar plus `prebuild --clean` 30m42s (2026-12-19).
- Target pasang: Mi 11 saja (`M2011K2G`, Wireless debugging). HP kedua (ASUS_X00RD) hampir nggak
  dipakai karena lag, jadi dilewati kecuali diminta. `adb` sering putus kalau HP standby atau WiFi pindah.
- Kalau install gagal `INSTALL_FAILED_VERIFICATION_FAILURE`, itu HyperOS ngebunuh verifier Google.
  Cek logcat `Killing .*com.google.android.verifier` dulu sebelum ngutak-atik toggle.
- Konek ke server laptop: `ufw` default-nya DROP, jadi port server (3773) harus dibuka buat subnet
  WiFi, misalnya `sudo ufw allow in on wlan0 from 192.168.43.0/24 to any port 3773 proto tcp`.
  Server harus jalan dengan akses LAN (`t3 up --lan` atau Network access di desktop), lalu `t3 pair`.

## Cek sebelum commit

```fish
vp run check:changed          # format, lint, knip, i18n, typecheck, test, react compiler
cd apps/mobile; vp test run <file>   # satu file
```

Jebakan yang sudah kejadian:

- `.playwright-mcp/` (sisa sesi lain) dimasukin ke `.git/info/exclude` biar tahap `format` nggak merah.
- `vp run @t3tools/mobile#i18n:generate` mengacak urutan seluruh katalog (diff ribuan baris). Simpan
  salinan katalog sebelumnya, lalu tempel cuma key barunya di akhir tiap
  `apps/mobile/src/i18n/translations/*.json`. String baru masih bahasa Inggris di semua bahasa.
- Upstream melarang `vi.mock` di test (`no-mock-soup-in-tests`). Test logika murni tanpa mock.
- `check:changed` ikut ngecek React Compiler. Pola yang bikin komponen gagal di-compile: destructuring
  dengan computed key (`const { [id]: _, ...rest } = obj`) dan `?.` di dalam kondisi ternary.
- Hermes (engine JS di HP) nggak punya `Array#toSpliced`, lint nangkep ini. Pakai `slice`.
- Test import dari `vite-plus/test`, bukan `vitest`.
- Aset non-gambar (misalnya `.wav`) yang di-`require` dapet URI kosong di build release, baik lewat
  `expo-asset` maupun `Image.resolveAssetSource`. Putar sebagai resource raw lewat namanya
  (`assets_<folder>_<nama>`). Cek namanya pakai `aapt dump resources <apk> | rg raw/`. Selalu cek
  logcat dulu sebelum build ulang, satu build bisa 6 sampai 20 menit.

## Aturan kerja

1. Edit, jalankan cek, build `preview`, pasang ke Mi 11, user test di HP.
2. Commit lokal kalau user sudah konfirmasi tampilannya. Conventional Commits, bahasa Inggris,
   stage file spesifik (jangan `git add -A` atau `git add .`), akhiri dengan baris Co-Authored-By.
3. Push cuma kalau user bilang "push" di percakapan itu. Izin berlaku sekali. Ke `origin` saja.
4. Jangan uninstall, jangan `pm clear`. Jangan force push atau rewrite history yang sudah di-push.
5. Laporan akhir: "Status: terpasang, menunggu test manual." sampai user konfirmasi.
6. Sinkron upstream dulu sebelum mulai fitur baru, biar tiap merge tetap kecil.

## Fitur yang sudah masuk

Yang belum ke-push ke `origin/main-mod`: `git log origin/main-mod..HEAD`. Tabel ini berhenti di
2026-12-12; fitur setelahnya (Chat style, kapsul composer, dst.) lihat `git log main-mod`.

| Commit       | Isi                                                                                                                                                                                                                                                                                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `d6ab2cb623` | Pilihan **Working section position** di Settings > General (Above atau Below active threads, default Below, cuma muncul kalau Working section nyala). "Above" menaruh Working tepat di bawah thread yang dipin.                                                                                                                                                     |
| `cad04ed08f` | Baris ringkasan perubahan di bawah balasan terakhir agent yang ngubah file: `N files +A -D` plus 5 titik hijau/merah sesuai proporsi. Di-tap jadi daftar file (maks 8), tap file membuka layar Review di turn itu.                                                                                                                                                  |
| `93b165730d` | **Working section tetap jalan di Boring sidebar.** Thread yang kerja keluar dari foldernya dan kumpul di Working, di atas atau di bawah folder sesuai opsi posisi. Reorder thread aktif tetap mati di mode folder.                                                                                                                                                  |
| `5efdc548de` | **Model picker baru:** chip provider, pencarian global, grup router yang bisa dilipat buat katalog besar (OpenCode), mode Edit buat bintang dan sembunyikan model, baris satu garis.                                                                                                                                                                                |
| `a251021e27` | Tombol **Refresh** di daftar model, gantiin pull-to-refresh yang sering kepicu nggak sengaja.                                                                                                                                                                                                                                                                       |
| `ab6673f1ac` | **Profiles** ala Paseo di tab pertama picker: model plus pin opsi (reasoning dll.) dan runtime mode, dengan "Keep current" buat yang nggak dipin. Disimpan di HP, favorit server diimpor sekali. Ada "Save current as profile" dan layar editor.                                                                                                                    |
| `44828245cf` | **Slider Reasoning** satu langkah di kartu Options, gantiin baris yang buka layar baru. Label step bisa di-tap, terkunci kalau prompt mengandung `ultrathink`.                                                                                                                                                                                                      |
| `56c9896337` | Merge upstream `main` (955 commit).                                                                                                                                                                                                                                                                                                                                 |
| `6f161f73f4` | Fix React Compiler di profile editor dan settings sheet (sebelumnya dua komponen itu jalan tanpa memoization otomatis).                                                                                                                                                                                                                                             |
| `2640426b39` | **Sound effects** pengganti push notif, di Settings > Notifications (menu ini sekarang muncul juga di Settings lokal). Bunyi saat kirim pesan, run selesai, run gagal atau provider kena limit, dan thread butuh input. Satu burst cuma satu suara.                                                                                                                 |
| `ff2d145882` | Suara send yang lebih berisi, plus suara **udah dijawab** saat thread berhenti nunggu input sementara run-nya masih jalan.                                                                                                                                                                                                                                          |
| `72325b3ff7` | **Gaya animasi Thinking** di Settings > Appearance: Shimmer (default), Pixel, Lightbulb, Brain, Star, Spark. Brain, Lightbulb, Star, dan Spark tetap nyala setelah reasoning selesai, Spark ganti label jadi kata yang berubah. Tampil di baris Thinking, baris reasoning, header grup tool, dan kutipan thought.                                                   |
| `2accc9de77` | **Sheet info thread**: tap judul di header thread (Android) buka sheet dengan persen context window plus bar, provider, model, token, jumlah pesan, dan tanggal. Baris yang nggak dilaporkan provider disembunyiin.                                                                                                                                                 |
| `07552200d7` | **Warna terminal dark mode:** ANSI hitam dan abu-hitam diterangin (`#5c5c63`, `#7a7a81`), jadi saran fish, garis fastfetch, dan teks redup kelihatan. Tema light nggak berubah.                                                                                                                                                                                     |
| `8dce6c45d3` | **Teks di blok kode bisa diseleksi** di Android (handle dan toolbar sistem). Semua fence digambar lewat jalur JS. Konsekuensi: menu long-press "Copy as Markdown" di blok kode hilang, tombol Copy di header tetap ada.                                                                                                                                             |
| `6c73121f25` | Tombol **Cite** di header blok kode, ngutip satu blok penuh lewat alur sitasi yang ada.                                                                                                                                                                                                                                                                             |
| `b65a6b71f0` | **Terminal Android:** keyboard baru muncul pas tap (bukan tiap scroll), **pinch zoom** buat ukuran font (disimpan di preferensi, batas 6 sampai 20), resize PTY ditahan sampai jari diangkat biar prompt nggak numpuk.                                                                                                                                              |
| `d917b741a2` | **Terminal:** tombol Shift, modifier lengket (sekali, kunci, lepas), **bracketed paste** (paste multi-baris nggak langsung jalan, termasuk dari clipboard Gboard), dan **thumb scrollbar** buat loncat di riwayat panjang.                                                                                                                                          |
| `83c1e7fd45` | Badge **Draft** (ikon dokumen plus teks) di baris thread yang composer-nya punya pesan belum terkirim.                                                                                                                                                                                                                                                              |
| `c822f99e9a` | **Tema OpenCode desktop** di Settings > Appearance: Ayu, OpenCode, Tokyo Night, Catppuccin, Dracula, Rosé Pine, GitHub (light dan dark), plus toggle **Pure Black** buat dark (latar halaman #000, kartu tetap terangkat). Palet di `packages/shared`, jadi web dan desktop ikut kenal id-nya. Dark sengaja dinaikin ke kecerahan Iris karena aslinya nyaris hitam. |
| `7c72a730ff` | **Warna terminal ikut tema:** 16 warna ANSI diturunkan dari tema, merah, kuning, biru dari `error`, `warning`, `accent`, sisanya dari mod OpenCode. Cuma buat 7 tema baru, tema bawaan T3 tetap pakai palet Pierre.                                                                                                                                                 |
| `2bb8723514` | **Peringatan context window:** subtitle header nambah persen (`82% context`) mulai 75%, aksen dari 90%. Bar di sheet info kuning dari 75% dan merah dari 90%, plus tombol yang nulis `/compact` ke composer (nggak langsung kirim). Tombol mati kalau composer lagi ada draft.                                                                                      |
| `c056c81068` | **Find in thread** di menu header: bar di bawah header dengan counter dan panah older/newer, tiap kata yang cocok di-highlight di semua pesan. Tap counter (atau ikon daftar saat kosong) buka sheet daftar prompt atau hasil cari, tap buat loncat (`4641c4384a` nyatuin dua entri menu jadi satu).                                                                |
| `8342e1e770` | **Background alerts** di Settings > Notifications (default mati, minta izin notifikasi pas dinyalain): notif sistem per thread kalau run selesai, gagal, atau butuh input selagi app di background. Tap buka thread-nya. Pemicunya sama dengan sound effects.                                                                                                       |
| `a995f8c4c1` | **Working nahan thread yang baru selesai** sampai hasilnya dibaca (opsi `holdUntilSeen` di `createInboxReturnTracker`, cuma mobile yang nyalain, web tetap). Setelah dibaca, keluar dari Working pakai grace biasa.                                                                                                                                                 |
| `73b74e38c6` | **Export thread ke Markdown** di menu header: pilih pesan per-turn (Select all/Select none/Range), bagikan `.md` lewat share sheet Android, atau simpan ke `Documents/T3 Code` lewat MediaStore plus toast. Di Android sheet-nya dibuka sebagai card (bukan formSheet) biar scroll list-nya nggak dibajak drag sheet.                                               |
| `16f2fcd6b6` | **Thread media** dari tap judul thread: tab Media (gambar dan video), Files (PDF di preview, lainnya di layar attachment), Links. Cuma history yang kemuat, "Load earlier messages" maks 5 halaman. Thread info pindah ke ⋮. Media, Files (PDF dan teks), Links, dan Load earlier sudah dicek di HP. Link biasa ke file video belum masuk.                          |
| `6d0c13a80b` | **Info tok/s** di bawah balasan akhir tiap run: `model · waktu generate · N tok/s`. Waktu generate = durasi turn dikurangi waktu nunggu tool dan approval. Disembunyiin kalau di bawah 20 token atau 2 detik, work-nya dilipat server, ada subagent, atau usage turn nggak lengkap. Tampilan sudah dicek di HP, angkanya belum dicocokkan manual.                   |

File utama:

- Working section: `features/threads/threadList.ts` (urutan), `thread-list-shelf-anchor.tsx` (spacer
  bawah), `useThreadList.ts` dan `use-thread-list-shelf-preferences.ts` (nilai preferensi),
  `ThreadSettingsSections.tsx` (UI), `persistence/mobile-preferences.ts` (simpan).
- Ringkasan diff: `features/threads/ThreadTurnChanges.tsx`, `turnChangesSummary.ts` (ada test),
  `ThreadFeed.tsx`. Datanya dari `deriveThreadCheckpointSummaries`, diff pakai layar Review yang ada.
- Model picker dan Profiles: `features/threads/thread-settings-catalog.ts`, `ThreadSettingsCatalog.tsx`,
  `thread-settings-profiles.ts`, `ThreadSettingsProfileEditor.tsx`, `ThreadSettingsReasoningSlider*.tsx`.
  Kode baru sengaja di file sendiri karena upstream sering ngubah `ThreadSettingsSheet.tsx`.
- Sound effects: `features/sound-effects/` (`soundEffects.ts` logika pemicu plus test,
  `SoundEffectsCoordinator.tsx` pemutar, `SoundEffectsSettingsSection.tsx`), file suara di
  `apps/mobile/assets/sounds/` (disintesis sendiri, bebas lisensi), suara send dan error dari
  `ThreadComposer.tsx`.
- Animasi Thinking: `features/threads/ThinkingAnimationIcon.tsx` (keenam ikon, nilai native `Animated`
  yang di-step timer kayak shimmer, jangan pakai Reanimated `withRepeat`),
  `features/settings/appearance/sections/ThinkingAppearanceSection.tsx`, dipasang di
  `thread-work-log.tsx`. Pilihan disimpan di preferensi `thinkingAnimation`.
- Sheet info thread: `features/threads/ThreadInfoSheet.tsx` (route `ThreadInfo` di `Stack.tsx`),
  datanya dari `deriveLatestContextWindowSnapshot` (`@t3tools/client-runtime/state/context-window`).
  Judul header jadi tombol lewat `titleContent` di `ThreadHeader.tsx`; iOS nggak ikut. Cache read dan
  write nggak bisa dipisah (snapshot cuma punya `cachedInputTokens`).
- Terminal Android: `modules/t3-terminal/android/.../TerminalCanvasView.kt` (gesture: tap buka
  keyboard, pinch zoom, thumb scrollbar), `T3TerminalView.kt` (event ke JS), `GhosttyBridge.kt` plus
  `cpp/t3_terminal_jni.cpp` (data scrollbar Ghostty). JS: `features/terminal/terminalInput.ts` (modifier,
  bracketed paste, ada test), `terminalPaste.ts`, `ThreadTerminalRouteScreen.tsx`.
- Blok kode: `native/HighlightedCodeBlock.tsx` (seleksi dan Cite header), `codeBlockMarkdown.ts` dan
  `EnrichedMarkdownText.tsx` (di Android semua fence lewat jalur JS).
- Badge Draft: `features/threads/thread-draft-indicator.tsx`, dipasang di `thread-list-items.tsx`.
- Tema desktop: `packages/shared/src/themePalettesDesktop.ts` (nilai light disalin dari mod, dark
  dinaikin lewat skrip sekali jalan), id di `BUILT_IN_THEME_IDS`. `apps/mobile/generated-uniwind-*` dan
  `uniwind-types.d.ts` dihasilkan ulang dari `scripts/generate-uniwind-themes.mts`. Pure Black:
  `withPureBlackVariables` di `AppearancePreferencesProvider.tsx`, preferensi `pureBlackDark`.
- Find in thread: `features/threads/ThreadFindBar.tsx` (bar, dibuka dari `ThreadHeader.tsx` lewat
  `threadFind.ts`), `threadMessageSearch.ts` (cari di item turn, ada test), `ThreadMessageSearchSheet.tsx`
  (route `ThreadMessageSearch`, dibuka dari bar). Query dan match aktif dipakai bareng bar, highlight, dan
  sheet lewat store. Loncat pakai `requestThreadMessageJump`. Highlight per kata:
  `native/threadFindHighlight.ts` (store query plus pencari rentang) dipakai di
  `EnrichedMarkdownText.tsx` lewat prop `highlights` library. Data dari `visibleTurnItemsAtom` (live):
  struktur "quiet" membuang teks assistant, jadi nggak bisa dicari. Code block dan tabel
  di-highlight satu blok penuh (bawaan library). Warna dari tema: match biasa tint netral dari
  `foreground`, match di pesan aktif aksen `primary`; bar nerbitin warna lewat store, `DisclosureRow`
  ngasih tahu markdown view lewat `FindCurrentRowContext`. Riwayat thread dimuat bertahap, jadi bar
  nge-load halaman lebih lama selama ada query (counter `3/7+` selagi masih nyari).
- Background alerts: `features/sound-effects/` (`soundEffects.ts` ngembaliin `alerts` per thread,
  `localAlert.ts` bentuk payload, `LocalAlertsSettingsSection.tsx`, pemicu di
  `SoundEffectsCoordinator.tsx`), native `AgentNotifications.local()` di
  `modules/t3-agent-notifications` (lewat `postAlert` yang dipakai push). Preferensi
  `localAlertsEnabled`.
- Peringatan context: `features/threads/contextWarning.ts` (ambang 75 dan 90, ada test),
  `useThreadContextWindow.ts` (snapshot dipakai header dan `ThreadInfoSheet.tsx`).
- Export Markdown: `features/threads/threadExport.ts` (pilih pesan jadi Markdown, ada test),
  `ThreadExportSheet.tsx` (route `ThreadExport` di `Stack.tsx`, dibuka dari `ThreadHeader.tsx`),
  `lib/saveToDocuments.ts` (MediaStore ke `Documents/T3 Code`). `ThreadExport` di Android pakai
  `android: "card"` plus `nestedScrollEnabled` di `LegendList`, karena `formSheet` ngebajak gesture
  scroll ke atas buat nge-drag sheet (sudah dicek di HP, scroll-nya normal).
- Thread media: `features/threads/threadMedia.ts` (pesan, file, link, ada test), `messageImageGallery.ts`,
  `ThreadMediaSheet.tsx` (route `ThreadMedia` di `Stack.tsx`, card di Android, dibuka dari tap judul
  di `ThreadHeader.tsx`).
- Info tok/s: `features/threads/turnSpeed.ts` (rumus per run, ada test), `ThreadTurnSpeed.tsx` (barisnya),
  dipasang di `ThreadFeed.tsx` di bawah baris aksi balasan. Angka di HP lebih kecil dari OpenCode desktop,
  karena T3 nggak ngirim waktu token pertama, jadi waktu nunggu token pertama ikut kehitung. Nggak ada toggle.
- Warna terminal: `features/terminal/terminalTheme.ts` (turunan palet), `terminalAnsiHues.ts` (hijau,
  magenta, cyan per tema, ada test).

Catatan background alerts: notif cuma muncul selama proses app dan koneksi WebSocket-nya hidup, sama
kayak sound effects. Swipe kartu dari recents mematikan proses di HyperOS (setting baterai nggak ngaruh), jadi
kunci kartunya (tekan lama di recents, Lock). Foreground service biar lebih awet sengaja nggak dibikin
(notifikasi ongoing doang nggak bikin proses awet, dan di HyperOS belum tentu selamat dari swipe). Ketiga jenis (selesai, gagal, butuh input) dan tap
yang membuka thread-nya sudah dicek di HP.

Catatan sound effects: bunyi cuma selama app hidup. Kalau di-swipe dari recent apps atau dibekukan
HyperOS, diem. Biar tahan di background, set baterai T3 Code Preview ke No restrictions. Pakai volume
media, jadi mode senyap nggak ngaruh. Bunyi pas layar mati belum dites.

## Rencana (belum dikerjakan)

Semua di bawah ini baru diusulkan. Belum ada kode dan belum ada yang dipilih.

- **Terminal HP:** scroll di aplikasi layar penuh (vim, less, TUI) belum ngirim wheel atau mouse event,
  jadi cuma riwayat yang bisa di-scroll (butuh encoder mouse libghostty). Ikon Tide dan fastfetch masih
  kotak di font sistem: pakai font mono MesloLGS NF di Settings > Appearance > Text, atau selipin font
  simbol Nerd Font sebagai fallback di `TerminalTypefaces`.
- **Rapiin Profiles:** urutan profile bisa diubah di mode Edit, label pembeda buat dua instance
  provider yang namanya sama.
- **Sisa ringkasan diff:** tinggi baris belum masuk estimasi ukuran list (scroll bisa loncat), tombol
  Review tanpa izin baca file belum dicek, string belum diterjemahin.
- **Kandidat dari OpenCode Android:** header thought yang nempel dan ThoughtBox, Colorful Replies
  (di-skip: mobile belum punya warna per elemen Markdown), import font, gambar inline Sixel di terminal, voice delegator, tab shell di terminal, What's New, connection health. Sound
  effects, gaya animasi Thinking, tema desktop plus Pure Black, dan fitur terminal (zoom, Shift,
  thumb, bracketed paste, warna ANSI) sudah diambil.

## Sudah diputuskan: nggak dikerjain

- **Seleksi teks di sel tabel markdown.** Penyebabnya library native `react-native-enriched-markdown`.
  Fix butuh patch pnpm di library vendored dan build native, perawatannya nggak sepadan. Workaround:
  Copy as Markdown.
- **Cite potongan teks yang diseleksi di blok kode.** `Text` React Native nggak punya hook buat menu
  seleksi. Butuh ngubah blok kode native di library (`CodeBlockContainerView.kt`) lewat tarball fork.
  Gantinya: Cite satu blok penuh dari header.
- **Misahin desktop atau web dari repo.** Desktop cuma 4,7 MB, dan web dibutuhkan skrip mobile.
- **Toggle "Keep Keyboard While Scrolling".** Di Android T3 itu sudah perilaku default.
- **Push notification sendiri.** Butuh project Firebase plus relay sendiri. Diganti sound effects.

## Merge upstream

```fish
git fetch upstream
git merge-tree --write-tree --name-only --no-messages main-mod upstream/main   # intip konflik dulu
git switch -c merge-upstream main-mod
git merge upstream/main
# beresin konflik, jalankan cek, build, pasang, tunggu konfirmasi
git switch main-mod; and git merge --ff-only merge-upstream
```

Konflik di merge 2026-12-11 cuma di katalog terjemahan mobile (dua sisi nambah key di akhir file:
ambil key upstream dulu, key mod paling akhir) dan `docs/user/thread-sidebar.md`. File inti mod
(`ThreadFeed.tsx`, `threadList.ts`, file picker) ke-merge otomatis, tapi tetap dites di HP. Upstream
`main` punya rilis mobile sendiri (tag `mobile-android-build/*`), jadi saat naik versi, cek nilai
fallback `2.5.0` di `app.config.ts`.

Merge 2026-12-19 (1869 commit) jebakannya, buat sinkron berikutnya:

- Upstream ngerename thread list "V2": `threadListV2.ts` jadi `threadList.ts`, `useThreadListV2` jadi
  `useThreadList`, item `"v2-*"` jadi `"list-*"`. Merge mentah penuh konflik palsu: rename dulu file
  mod ke nama baru, baru `git merge-file --diff3` lawan blob upstream. Rename massal `v2X` ke `X`
  bisa nabrak nama lokal (kejadian di `HomeScreen.tsx`: `settlementEnvironmentIds`).
- Upstream ngapus resolver global `m` (`i18n/messages.ts`). Di luar React pakai
  `await getMessages()`, di hook pakai `useMessages()`, fungsi murni nerima `m` sebagai parameter
  (test pakai `mSource`).
- Loader katalog pindah ke `i18n/initializeI18n.ts`. Bahasa `id` cuma ada di mod: tambahin lagi
  `id: () => require("./translations/id.json")` di sana, dan terjemahin key baru di `id.json`
  (merge ini 198 key).
- Dictation: upstream nulis transkrip langsung ke editor (`dictationEdit`, `freezesEditor`), jadi
  cover waveform di atas draft dibuang dari kapsul composer. `nativePasteSubmit`, `isEditorLocked`
  dan cek `fileAttachments` upstream dipakai. `rowRef`/`rowHeight` (animasi tinggi baris khusus
  iOS) diterima tapi nggak dipasang di kapsul.
- `AssistantMessageRow` upstream (leaf memo di `ThreadFeed.tsx`) sekarang yang ngerender bubble chat
  style juga. Pill "Agents" upstream disembunyiin di chat style (kapsul subagent mod sudah ada).
- Dua file test gagal load setelah merge (kemungkinan sudah gagal sebelumnya, belum dicek di HEAD lama): `lib/filePreview.test.ts` dan
  `state/composer-attachment-uploads.test.ts` (`__DEV__ is not defined`, import mod-only narik
  expo asli).
