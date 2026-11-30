<p align="center">
  <img src="brand/banner.png" width="380" alt="ReaLingo" />
</p>

<p align="center"><b>Realtime speech translation</b> — a desktop and Android simultaneous interpreter for Alibaba Cloud Qwen, OpenAI, Google Gemini, Volcengine Doubao and Baidu Cloud</p>

<p align="center">
  <a href="https://github.com/noSugarK/ReaLingo/actions/workflows/build.yml"><img alt="build" src="https://img.shields.io/github/actions/workflow/status/noSugarK/ReaLingo/build.yml?style=flat-square&label=build" /></a>
  <a href="https://github.com/noSugarK/ReaLingo/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/noSugarK/ReaLingo?style=flat-square&color=0a84ff" /></a>
  <a href="https://github.com/noSugarK/ReaLingo/releases"><img alt="downloads" src="https://img.shields.io/github/downloads/noSugarK/ReaLingo/total?style=flat-square&color=5e5ce6" /></a>
  <a href="https://github.com/noSugarK/ReaLingo/stargazers"><img alt="stars" src="https://img.shields.io/github/stars/noSugarK/ReaLingo?style=flat-square&color=bf5af2" /></a>
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/github/license/noSugarK/ReaLingo?style=flat-square" /></a>
  <a href="#platform-support"><img alt="platform" src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Android-8a8f98?style=flat-square" /></a>
  <a href="https://hub.xerj.org/contributors/noSugarK"><img alt="XERJ Corpus Hub contributor" src="https://hub.xerj.org/contributors/noSugarK/badge.svg" /></a>
</p>

<p align="center"><a href="https://nosugark.github.io/ReaLingo/">Website</a> · <a href="README.md">简体中文</a> · <b>English</b></p>

Rust core on Tauri 2, Vue 3 front end, Apple liquid-glass interface.

## Download and install

Grab the installer for your platform from the
[latest release](https://github.com/noSugarK/ReaLingo/releases/latest):
`.exe` / `.msi` for Windows, `.dmg` for macOS (universal — Intel and Apple Silicon), `.deb` / `.rpm` for Linux, and an arm64 `.apk` for Android.
Windows/macOS installers have no commercial signing or Apple notarization; follow the steps below. Android APKs use a persistent release signing key so official installations can be upgraded.

| OS | Install | First launch |
|---|---|---|
| Windows 10/11 | Run `ReaLingo_x.y.z_windows_x86_64-setup.exe` (or the `.msi`) | If SmartScreen says "Windows protected your PC", click **More info → Run anyway**; afterwards open it from the Start menu |
| macOS 12+ | Open the `.dmg` and drag ReaLingo into Applications | If macOS says the app is damaged or from an unidentified developer, run `xattr -dr com.apple.quarantine /Applications/ReaLingo.app` in Terminal, or click **Open Anyway** under **System Settings → Privacy & Security**; then allow microphone / system audio recording when asked |
| Ubuntu 22.04+ | `sudo apt install ./ReaLingo_x.y.z_linux_x86_64.deb` (apt, not `dpkg -i`, so dependencies get pulled in) | Open it from the app menu, or run `realingo` |
| Compatible RPM distributions · x86_64 | `sudo dnf install ./ReaLingo_x.y.z_linux_x86_64.rpm` | Requires WebKitGTK 4.1, Ayatana AppIndicator and PulseAudio tools; installation on target distributions still needs testing |
| Android 8.0+ · arm64 | Install `ReaLingo_x.y.z_android_arm64.apk`; allow installation from your browser or file manager when prompted | System audio requires Android 10+; grant microphone, capture, and overlay permissions as needed |

If system audio stays silent on macOS after an upgrade, remove ReaLingo under
**System Settings → Privacy & Security → Screen & System Audio Recording** (and **Microphone**),
reopen the app and grant it again — the ad-hoc signature differs per version, so an old grant may not match.

## Features

- **Three audio sources**: microphone / system audio / a local audio file
  (Windows, macOS 14.4+, Ubuntu and Android 10+ can capture system audio directly)
- **Six APIs to choose from**: Alibaba Cloud Model Studio Qwen3.8 (60 languages, default), Qwen3.5
  (60), OpenAI `gpt-realtime-translate` (13 output languages), Google Gemini Live Translate
  (54), Volcengine Doubao Simultaneous Interpretation 2.0 (20; one side of every pair must be
  Chinese or English) and Baidu Realtime Speech Translation (40, translating both ways; needs an
  application-level AppID + API key). Model and endpoint are both editable, so any service
  speaking the same API (a proxy, a private deployment) works too; each vendor's API key is
  stored separately
- **Automatic source-language detection** (Qwen3.5 also lets you pick the source; Doubao and Baidu
  require it)
- **Chinese ⇄ English**: with Doubao, switch the language card to two-way — speak Chinese and get
  English, speak English and get Chinese, in the same session; a dot marks the side being spoken
- **Read the translation aloud**: switch it on in the language card; the model synthesizes the speech itself,
  no separate TTS. Qwen offers 47 voices and speaks 29 target languages (for the rest the switch is greyed
  out); OpenAI and Gemini speak every target language they offer, in a voice they choose themselves;
  Doubao speaks 8 target languages, cloning the speaker's own voice by default, with 2 preset
  voices on offer when the target is Chinese or English.
  When capturing system audio, Windows, macOS and Android leave ReaLingo's own speech out
  of the capture so it is not recorded and translated again (see Platform support); with a microphone,
  speech from your speakers will be picked up, so use headphones
- **Desktop subtitle overlay**: always on top, bilingual / translation only / source only,
  with adjustable background opacity, font size, colours, outline and alignment. A long
  sentence either grows the window taller (bottom edge pinned) or stays on one line that
  scrolls to the newest words — your pick. Lock it to make clicks pass straight through to
  the video underneath. While unlocked, right-click the overlay to change what it shows,
  its alignment, long-sentence behaviour, click-through or to hide it — no trip back to the
  main window
- **Desktop system tray**: "Minimize to tray" hides the main window while translation and the overlay
  keep running. Left-click the tray icon to bring the window back; right-click for start/stop,
  overlay on/off, subtitle content, click-through and quit.
  Windows 11 hides new tray icons under `^` by default — drag it onto the taskbar to pin it
- **Interface in Chinese or English**, light / dark / follow system
- Export transcripts as TXT or SRT. SRT timings are each sentence's **place in the audio**, counted
  from its start, so the file lines up with the original video: Qwen3.5 and Doubao use the
  server's own start/end times, OpenAI its `elapsed_ms`, and Gemini, which gives none, how much
  audio had been sent when the text arrived (late by the model's latency)
- **History**: off by default. Flip the switch above the stream and the run is saved to its
  own file; browse, search, export and delete past runs from the History panel. One JSONL
  file per run under `app-data/history/`, appended as you go
- **About panel**: click the logo in the title bar for the version, an update check against the latest
  GitHub release and, on desktop, its new features and fixes in the interface language. Both platforms have icon links for the repository, author, issues, email and license. Email feedback: `nosugark@qq.com`.
  The model name under the desktop logo opens Settings
- Desktop `rt://raw` event inspector (the `< >` button in the title bar) for protocol debugging

## Using Android

1. Choose a provider and model in the model card, then enter the matching API key in Settings.
2. Select languages and an audio source: microphone, system audio, or audio file. Press Start.
3. Grant microphone permission when asked. System audio needs Android 10+ and fresh system consent for each session; protected media, calls, or apps that block capture may be silent.
4. Allow “Display over other apps” for floating subtitles. Drag or resize the overlay; locking lets touches pass through. Fullscreen subtitles stay inside the app.
5. Speech follows the system output by default. The compact output picker lists the speaker, earpiece and detected Bluetooth, wired, USB or other devices; changes apply to the next session. The speech switch and searchable voices stay in one sheet. History and TXT/SRT exports use the system document picker.

Permission center and Session diagnostics show authorization and actual audio-upload status. Vendor-specific background restrictions still need device testing.
The `.debug` test package and official package are separate apps; settings/history do not migrate automatically.

## Comparing the APIs

<details>
<summary><b>Show languages, read-aloud, endpoints and prices</b></summary>

| API | Default model | Languages | Read aloud | Chinese ⇄ English | Endpoint | Auth |
|---|---|---|---|---|---|---|
| Qwen3.8 (Model Studio) | `qwen3.8-livetranslate-flash-realtime` | 60, source detected | 29 target languages, 47 voices | — | `wss://dashscope.aliyuncs.com/api-ws/v1/realtime` (Beijing)<br>`wss://dashscope-intl.aliyuncs.com/api-ws/v1/realtime` (Singapore) | `Authorization: Bearer` |
| Qwen3.5 (Model Studio) | `qwen3.5-livetranslate-flash-realtime` | 60, source can be named | Same | — | Same | Same |
| OpenAI | `gpt-realtime-translate` | Hears 70+, outputs 13 | Every target language, server's voice | — | `wss://api.openai.com/v1/realtime/translations` | `Authorization: Bearer` |
| Gemini (Google) | `gemini-3.5-live-translate-preview` | 54 | Every target language, server's voice | — | `wss://generativelanguage.googleapis.com/ws/…BidiGenerateContent` | `key=` URL parameter |
| Doubao Simultaneous Interpretation (Volcengine) | Doubao SI 2.0 | 20, each pair with Chinese or English; source must be named | 8 target languages, the speaker's cloned voice or 2 presets | ✓ | `wss://openspeech.bytedance.com/api/v4/ast/v2/translate` | `X-Api-Key` + `X-Api-Resource-Id` |
| Baidu Realtime Speech Translation | none (the START frame names the pair) | 40, both languages must be named | — (TTS comes back as mp3, which this app does not play) | — | `wss://aip.baidubce.com/ws/realtime_speech_trans` | `app_id` + `app_key` in the START frame |

**Prices** (each vendor's official list price, checked 2026-11, promotions excluded; the console has the final word)

| API | Official rate | Per minute (estimate) | Free quota |
|---|---|---|---|
| Qwen3.8 | Per 1M tokens: audio in $7.5, text out $20, audio out $30 (Singapore); $5.653 / $14.133 / $22.613 (Beijing) | ~$0.003 per minute heard (Singapore); reading aloud ~$0.023 per minute more | Beijing: switch it on at the [free quota page](https://bailian.console.aliyun.com/cn-beijing/costing-balance/free-quota?model=livetranslate); Singapore: granted automatically once Model Studio is activated |
| Qwen3.5 | Singapore as Qwen3.8; Beijing $5.501 / $13.752 / $22.003 | Same | No longer for new users (since 2026-10-29) |
| OpenAI | $0.034 / minute (by input audio length) | $0.034 | None |
| Gemini | Per 1M tokens: audio in $3.50, audio out $21.00 (preview pricing) | $0.0053 heard + $0.0315 spoken, ~$0.0368 combined per Google | Free tier, limits as shown in [AI Studio](https://aistudio.google.com/rate-limit) |
| Doubao SI | Per 1M tokens: input ¥80, text out ¥80, audio out ¥300 (pay as you go); prepaid packs work out to ¥40–56 per 1M | ~¥0.03 per minute heard; reading aloud ~¥0.45 per minute more | 1M tokens, granted once the interpretation model is switched on by hand under [Activation](https://console.volcengine.com/speech/new/setting/activate) |
| Baidu Realtime Speech Translation | ¥10 per hour (pay as you go, successful calls only); prepaid hour packs work out to ¥8.5–9.5 | ~¥0.17 | 2 hours for a verified individual, 10 for a company, claimed in the [console](https://console.bce.baidu.com/ai-engine/machinetranslation/overview/index?type=5) |

Per-minute figures convert the official audio token rates: Qwen counts 7 tokens per second in and
12.5 out, Doubao 6.25 in and 25 out; Gemini and OpenAI publish per-minute prices themselves. The
translated text is billed on top by length and is usually far smaller than the audio.

Sources: [Model Studio pricing](https://www.alibabacloud.com/help/en/model-studio/model-pricing),
[OpenAI pricing](https://developers.openai.com/api/docs/pricing),
[Gemini API pricing](https://aistudio.google.com/docs/pricing),
[Doubao Speech billing](https://docs.volcengine.com/docs/doubao-voice/billing-instructions?lang=zh),
[Baidu Realtime Speech Translation billing](https://cloud.baidu.com/doc/MT/s/Tl9pjqsym)

Baidu uses application-level credentials (AppID + API key), not an IAM API key; both come from
the [machine translation app list](https://console.bce.baidu.com/ai-engine/old/#/ai/machinetranslation/app/list).
Its read-aloud output is mp3 and this app plays PCM only, so the speak switch stays off there.

</details>

## Configuration

Open the gear icon in the top-right after first launch (or click the model name under the logo).
Settings come in three groups — Connection, Translation, Advanced:

| Setting | Notes |
|---|---|
| API | Which message format to speak: **Qwen3.5**, **Qwen3.8** (Alibaba Cloud Model Studio), **OpenAI**, **Gemini Live Translate** (Google), **Doubao Simultaneous Interpretation** (Volcengine). Both Qwen APIs share the Model Studio key. Switching remembers each API's model and each vendor's custom URL |
| API Key | One per vendor; desktop prefers the OS credential store, while Android currently uses plaintext private configuration — see below. Get one from the [Model Studio console](https://bailian.console.aliyun.com/ap-southeast-1/model/settings/api-key) (the link follows the region), [OpenAI](https://platform.openai.com/api-keys), [Google AI Studio](https://aistudio.google.com/apikey) or the [Doubao Speech console](https://console.volcengine.com/speech/new/setting/apikeys); the settings page links to each. A Doubao key only works once simultaneous interpretation is switched on under [Activation](https://console.volcengine.com/speech/new/setting/activate) |
| Model | Pick a preset or "Custom…" for any model ID. Presets: Qwen3.8 (60 languages, default), Qwen3.5 (60), `gpt-realtime-translate` (13 output languages), `gemini-3.5-live-translate-preview` (54), Doubao Simultaneous Interpretation 2.0 (20; the endpoint takes no model name, so this is display only). The language pickers list only what the current model supports, and a language it cannot handle falls back automatically |
| Region | Qwen only. China (Beijing) / Singapore — the only regions serving the LiveTranslate models today |
| Workspace ID | Qwen only, **optional.** Leave blank for the shared endpoint `dashscope[-intl].aliyuncs.com`; filling it in uses your workspace's dedicated domain `{id}.{region}.maas.aliyuncs.com`. Beijing IDs look like `llm-…`, Singapore ones like `ws-…` |
| Hotwords | Qwen only, **optional.** One `source=translation` per line, so proper nouns come out the way you want them (`人工智能=Artificial Intelligence`). Up to 1000; sent with the session, so edits apply the next time you start |
| Custom URL | Under Advanced, **optional.** Blank uses the API's default endpoint; otherwise it is dialled as typed — Qwen / OpenAI get `model=` added if missing, Gemini's and Doubao's are used as-is (the model goes in the session setup / is not needed) |

Advanced also shows the exact WebSocket endpoint it will dial, live (never with a Gemini key in it).

**Where the API key lives**: in the OS credential store — Windows Credential Manager (DPAPI),
macOS Keychain, Linux Secret Service. The OS derives the encryption key from your login, so no
readable copy sits on disk; `settings.json` keeps everything else. A key left in the config file
by an older build is moved across on first launch and cleared from the file.

Encrypting it ourselves would be pointless: the app has to decrypt unattended, so the key would
ship inside the binary — and this is an open-source repo, `strings` finds it. That is obfuscation,
not encryption, and it buys false confidence. The credential store defends against the config file
leaking (synced to a cloud drive, sitting in a backup, pasted into an issue, a disk walking away).
It does not defend against malware running as you — that can just call the API itself.

The credential-store behavior above applies to desktop. Android currently has no system keystore integration: API keys use the plaintext fallback in the app-private `settings.json`. Linux without a usable Secret Service uses the same fallback, with a notice in Settings. Do not include files containing keys in feedback or shared backups.

## Platform support

| | Microphone | System audio | Notes |
|---|---|---|---|
| Windows 10/11 | ✅ | ✅ | WASAPI loopback, nothing to configure. While reading aloud, process loopback excludes ourselves (Windows 10 2004+) |
| macOS 14.4+ | ✅ | ✅ | Core Audio process tap; macOS asks for permission on first use. While reading aloud, the tap lists our process as excluded |
| macOS 12–14.3 | ✅ | ❌ | Process taps are a 14.4 API |
| Ubuntu 22.04+ | ✅ | ✅ | Goes around ALSA and asks PulseAudio / PipeWire for monitor sources (below) |
| Android 8 / 9 · arm64 | ✅ | ❌ | Microphone and audio files work; the system-audio API starts at Android 10 |
| Android 10+ · arm64 | ✅ | ✅ | AudioPlaybackCapture, fresh consent per session, excludes this app's audio |

<details>
<summary><b>Platform details: Linux system audio, macOS permissions, Linux tray</b></summary>

**System audio on Ubuntu**: ALSA has neither a loopback flag nor any knowledge of the
PulseAudio/PipeWire *monitor* sources — and a monitor is exactly the "record what this output
is playing" device you pick in pavucontrol. So system audio on Linux does not go through cpal;
it talks to the sound server directly (`src-tauri/src/audio/pulse.rs`):

- `pactl list sources` lists every source; the ones carrying `Monitor of Sink` go straight
  into the device picker
- `parec` records one and writes raw PCM to stdout. Asking it for s16le, mono, at the current API's rate (16k or 24k) has the
  sound server do the downmix and resampling, so samples land in the exact shape the uplink
  wants and skip our own pipeline

Both tools speak the PulseAudio protocol, which PipeWire also serves (`pipewire-pulse`), so
one path covers both. They come from `pulseaudio-utils`, now in the `.deb` `depends`.

Only when **no sound server answers** (a headless box) does the old story apply: no system
audio entries, and the app tells you to point ReaLingo at your output's Monitor in
pavucontrol's Recording tab.

**Why reading aloud is not recorded back**: the speech is played from Rust with cpal
(`src-tauri/src/player.rs`), not by the webview. Exclusion works per process, and webview audio comes
out of a separate WebView2 / WebKit process.

- Windows (`src-tauri/src/audio/wasapi.rs`): process loopback in `EXCLUDE_TARGET_PROCESS_TREE` mode records
  everything on the default output except our process tree. It can only record the default device, which
  is also where the speech plays, so it is used only when the selected device is the default; any other
  device never hears the speech and keeps plain loopback
- macOS (`src-tauri/src/audio/tap.rs`): system audio always goes through a tap we build ourselves, wrapped in a
  private aggregate device and read through cpal as an ordinary input; while reading aloud, our process is
  on its exclusion list. Our process has to be known to Core Audio before it can be looked up, so playback
  starts before capture. cpal 0.17's own tap is not used: it creates the aggregate device with tap
  auto-start off, so it records silence, and with a fixed UID it never destroys, so the second start fails
  with `Illegal operation`. A fresh aggregate device takes a moment to report its input configs, so we
  wait for it before handing it to cpal

**macOS signing**: there is no Apple developer certificate, so the `.app` is ad-hoc signed
(`signingIdentity: "-"`). Unsigned, only the executable carries the linker's signature, with
`Info.plist` and resources left unsealed, and macOS cannot remember a permission it granted — the
microphone prompt keeps coming back. Hardened runtime is off: it only matters for notarization, and
with it on, recording would need its own entitlement. On first launch Gatekeeper blocks the download;
run `xattr -dr com.apple.quarantine /Applications/ReaLingo.app`, or click "Open Anyway" under
System Settings → Privacy & Security.

**macOS permissions**: microphone and system audio are two separate TCC permissions, backed by
`NSMicrophoneUsageDescription` and `NSAudioCaptureUsageDescription` in `src-tauri/Info.plist`.
When the latter is missing macOS **does not raise an error** — it just hands back buffers full
of silence. The prompt also only appears for a properly signed binary.

**Linux tray**: AppIndicator has no left-click event, so clicking the tray icon will not restore
the window on Ubuntu. Use "Show window" in the right-click menu.

</details>

## Development

Use Node.js 24+, Rust 1.90+, and the platform build dependencies. Android also needs JDK 17, SDK 36, and NDK 28.2.13676358; see [Android development and testing](development/android-testing.md).

```bash
npm install
npm run tauri dev
```

<details>
<summary><b>Building, releasing and icon generation (rarely needed)</b></summary>

Build prerequisites per platform:

```bash
# Ubuntu
sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf \
                 libasound2-dev libssl-dev build-essential curl wget file

# macOS
xcode-select --install

# Windows: Visual Studio Build Tools (Desktop C++) + WebView2 (bundled with Win11)
```

Inspecting the running UI (`scripts/cdp.mjs`) — useful because WebView2 gives you no DevTools;
it evaluates JavaScript inside the real app instead of leaving you to guess:

```bash
# launch with a remote debugging port
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 npm run tauri dev
# then, in another terminal
node scripts/cdp.mjs --list                 # list debuggable pages
node scripts/cdp.mjs probe.js               # evaluate in the main window
node scripts/cdp.mjs probe.js subtitle      # evaluate in the subtitle overlay
```

macOS and Linux bundles cannot be cross-compiled from Windows, so
`.github/workflows/build.yml` (**build & release**) produces Windows, macOS, Linux and Android installers on GitHub Actions:

| Trigger | Result |
|---|---|
| Manual run from the Actions tab | One workflow artifact per platform |
| Pushing a `v*` tag | The same, plus a GitHub release with the installers attached |

Releasing goes draft → each of the four platforms uploads → **publish only after all builds and main CI pass for that commit**. A failure leaves the release as a draft. Tags must match `[package] version` in `src-tauri/Cargo.toml`.
The Android emulator suite has been removed from CI (the 16 KB image kept crashing on runners); verify locally on an emulator or a device before releasing — see [Android testing](development/android-testing.md).
Releases still require real successful smoke jobs for both page sizes on the exact commit, with a full manual run when needed; see [Android testing](development/android-testing.md).

The version lives in exactly one place: `[package] version` in `src-tauri/Cargo.toml`.
`tauri.conf.json` omits the `version` field so Tauri falls back to Cargo.toml, and
`package.json` is `private` and carries none. CI checks the tag against that one place. Prerelease tags are marked Pre-release and do not replace stable Latest. Windows MSI rejects textual prerelease suffixes; configure a separate numeric MSI version before shipping a Beta or similar version.

Release notes must be committed to `.github/release-notes/v<version>.md` before tagging; CI puts them at
the top of the release, followed by GitHub's generated list of changes. Use Keep a Changelog categories
with matching Chinese and English content. See the [version and release standards](CODING_STANDARDS.md#版本与发布)
for versioning, formatting, and pre-release checks.

```bash
# Replace X.Y.Z with the intended version; update Cargo.toml / Cargo.lock and release notes, then commit.
# Push main first: publishing requires main CI and Android tests for this exact commit.
git push origin main
git tag vX.Y.Z
git push origin vX.Y.Z
```

| Artifact | Contents |
|---|---|
| `realingo-x86_64-pc-windows-msvc` | MSI and NSIS EXE |
| `realingo-universal-apple-darwin` | DMG for Intel and Apple Silicon |
| `realingo-x86_64-unknown-linux-gnu` | DEB and RPM |
| `realingo-android-arm64` | APK signed with the persistent release key |

Release filenames follow `ReaLingo_<version>_<system>_<architecture>.<format>`; Windows EXE files retain the `-setup` suffix.
The system/architecture pairs are `windows_x86_64`, `macos_universal`, `linux_x86_64`, and `android_arm64`.
The macOS universal bundle includes both Intel x86_64 and Apple Silicon arm64.

Linux ships DEB and RPM packages. On Fedora and other compatible RPM distributions, use
`sudo dnf install ./ReaLingo_*_linux_x86_64.rpm`. RPM requires `webkit2gtk4.1`,
the Ayatana AppIndicator shared library, and `pulseaudio-utils`; distribution compatibility still needs testing on the target system.

Packaging locally:

```bash
npm run tauri build
```

Tests (resampling, endpoint construction, per-API message shapes and subtitle segmentation):

For Android permissions, sessions, icons and APK launch checks, see [Android testing and crash verification](development/android-testing.md).

```bash
cd src-tauri && cargo test
```

Icons: the source is `brand/ReaLingo.png` (the full logo, wordmark included). The app icon uses
only the graphic above the wordmark — "ReaLingo" turns to mush at 32×32 — mounted on a white
rounded plate, because keying the white background out leaves fringes on the antialiased edges.
Re-run after changing the logo:

```bash
node scripts/make-icon.mjs brand/ReaLingo.png brand/app-icon.png 1024
npx tauri icon brand/app-icon.png
```

The in-app titlebar logo does not use that path: the white plate is for OS icon grids, and
inside the UI it reads as a white card stuck on the header — glaringly so in dark mode. It
comes from `make-banner.mjs` in `--mark` mode: graphic only, transparent background.

```bash
node scripts/make-banner.mjs brand/ReaLingo.png src/assets/mark.png 256 --mark
```

The horizontal lockup at the top of this file is produced by `make-banner.mjs`, which re-lays
the stacked logo as graphic-left / wordmark-right and removes the white background *by
connectivity* — flood-filling from the border rather than keying on colour, because keying
would also erase the white A and 文 inside the bubbles and leave black holes on a dark page.
`make-anim.mjs` then adds a looping specular sweep:

```bash
node scripts/make-banner.mjs brand/ReaLingo.png brand/banner.png 160
node scripts/make-anim.mjs brand/banner.png brand/banner-animated.png
```

Background removal uses **two different rules**, because no single one gets both halves right:
the white A and 文 inside the bubbles are *content*, kept by connectivity (flood fill from the
border), while the counters in R, e, a and o are *background* that merely happens to be
enclosed — connectivity would leave them as white blobs, so that half is keyed by colour.
Both halves get a *gradual* alpha from un-matting rather than a yes/no mask: a binary mask
leaves the antialiased rim opaque and near-white, which shows as a halo on a dark page.

The README uses the static banner (117 KB) by default. The animated build
`brand/banner-animated.png` (478 KB) is in the repo too — swap `banner.png` for
`banner-animated.png` in the header to use it. It is APNG rather than GIF: GIF's 256-colour
palette bands the gradient wordmark and its 1-bit transparency leaves white fringes on dark
backgrounds. APNG keeps full colour and alpha, the extension is still `.png`, and anything
that cannot animate it shows frame one — the static logo.

</details>

## Architecture


<details>
<summary><b>Data flow, why the WebSocket lives in Rust, resampling</b></summary>

```
microphone ──┐
system audio ┤→ downmix to mono → windowed-sinc resample to 16/24 kHz → i16 → 100 ms chunks ─┐
audio file ──┘   (cpal / symphonia)                                                           │
                                                                                              ▼
                front end ←── rt://event ── event parsing ←── WebSocket ←── base64 + the API's audio frame
                  (Vue)                      (realtime.rs)
```

- **The WebSocket lives in Rust**: the Model Studio and OpenAI endpoints authenticate with an
  `Authorization` request header, and the browser `WebSocket` constructor cannot set headers.
  All platforms share the same Rust session and protocol handling.
- **Per-API differences** live in `src-tauri/src/config.rs`: uplink sample rate (OpenAI 24 kHz, the
  rest 16 kHz), the audio and end-of-input frames, the session setup, and what counts as done.
  Gemini takes its key as a URL parameter, added only at connect time and never shown in Settings.
- **Doubao speaks protobuf**: Volcengine's interpretation endpoint uses binary frames. The messages
  are hand-written in `src-tauri/src/volc.rs` from the official `.proto` with `prost` derives (no
  `protoc` needed) and turned into JSON on arrival, so they take the same path as every other API.
  It authenticates with `X-Api-Key` plus a fixed `X-Api-Resource-Id`, and its 24 kHz PCM output is
  32-bit float, converted to 16-bit as it is decoded.
- **Pairing subtitles**: Qwen pairs source and translation by the server's turn ids; Doubao sends
  each sentence's transcript then its translation, paired in order; OpenAI and
  Gemini send only two append-only text streams, cut into turns at sentence ends, with the source
  split at its own last sentence end and the remainder carried into the next row.
- **Finishing a Gemini session**: it never says it is done and keeps streaming silent audio after
  the input ends, so stopping first sends ~3 s of silence (or the last clause never arrives), then
  ends once 4 s pass with neither new text nor non-silent audio.
- **System audio** uses WASAPI loopback/process loopback on Windows, Core Audio process taps on macOS, and `pactl`/`parec` monitor sources on Linux. Android captures PCM through a Kotlin foreground service and AudioPlaybackCapture, then passes it to Rust. Platform boundaries live in `src-tauri/src/audio/`.
- **Resampling** is a direct windowed sinc with the cutoff pinned to the lower of the two
  Nyquist frequencies, so any ratio is anti-aliased (48000/16000 = 3, 44100/16000 = 2.75625).

</details>

## Known limits

| Not supported | Why / when it would be added |
|---|---|
| Reading aloud while capturing system audio on Linux | A monitor source records the whole output mix, with no "everything but this app" option, so the speech would be recorded back. The way forward is capturing only the chosen app's sink-input (`parec --monitor-stream`) |
| Video files (extracting the audio track from mp4/mkv) | Needs an ffmpeg sidecar, +40–80 MB to the installer |
| Two-way translation on Qwen / OpenAI / Gemini | Doubao already does Chinese ⇄ English; for the others see below |
| Automatic reconnection | You restart manually after an error — a dropped simultaneous-interpreting session is something the user should know about |

## Why the other APIs do not translate both ways

Doubao Simultaneous Interpretation does Chinese ⇄ English natively (`zhen` as both source and
target): one session, one audio stream. The other APIs cannot, and would need the two-lane design
below, so for now two-way is offered on Doubao only.


<details>
<summary><b>Measured result: translation.language is immutable per session</b></summary>

The obvious approach is to watch `language` on the transcript events and, when the speaker
switches to the target language, send another `session.update` flipping `translation.language`.
**Tested against the live endpoint with `examples/probe.rs` — it does not work:**

```
-> {"type":"session.update","session":{...,"translation":{"language":"en"},...}}
← {"type":"error","error":{"code":"invalid_value",
   "message":"Session update error: session already started or finished or failed."}}
← close  (the server drops the connection)
```

`translation.language` is **session-scoped and immutable**. The "started" in that message refers
to the session having begun receiving audio, not to the current turn, so waiting for a sentence
to finish gets rejected just the same — and it does not merely fail, it tears down the running
session.

The workable design is **two lanes**: fan the same audio out to two parallel sessions (A→B and
B→A) and take whichever one is not translating into the language being spoken. The cost is
double the input audio tokens (7 → 14 per second) and double the output. It will be built when
two-way interpreting is actually needed on these APIs.

</details>

## License

[MIT](LICENSE)
