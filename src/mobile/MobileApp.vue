<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";

import Hotwords from "../shared/Hotwords.vue";
import History from "../shared/History.vue";
import DiagnosticsSheet from "./DiagnosticsSheet.vue";
import OverlaySheet from "./OverlaySheet.vue";
import { native, refreshNative, requestOverlay, showOverlay, updateOverlay, beginCapture, stopCapture } from "./native";
import SourceSheet from "./SourceSheet.vue";
import LangSheet from "./LangSheet.vue";
import SpeakSheet from "./SpeakSheet.vue";
import "./controls.css";
import ModelSheet from "./ModelSheet.vue";
import AboutSheet from "./AboutSheet.vue";
import UiLangSheet from "./UiLangSheet.vue";
import StreamList from "./StreamList.vue";
import LiveCard from "./LiveCard.vue";
import Toaster from "./Toaster.vue";
import Icon from "./Icon.vue";
import mark from "../assets/mark.png";
import { AUDIO_EXT, session } from "../core/session";
import { loadCaps } from "../core/platform";
import { settings, STREAM_SIZE, activeKey, setActiveKey, keyringOk, initSettings, resolvedTheme } from "../core/store";
import { PRESETS, PROTOCOLS, langName, modelName } from "../core/languages";
import { locale, t, tf } from "../core/i18n";
import { check, checkUpdateAtStartup } from "../core/update";
import { isRunning, lines, current, status, errorMsg, warnMsg, fileProgress, saveAs, pollHealth, detectedLang } from "../core/stream";
import { perms, droid, refreshPerms, askMic, openAppSettings, openNotificationSettings, openBatterySettings, pendingList, setKeepScreenOn, pickAudio } from "./perms";
import { toast } from "./toasts";
import { VENDOR_LOGO } from "../shared/vendorLogos";

type Page = "home" | "settings" | "perms" | "history";
const page = ref<Page>("home");
type Drawer = null | "src" | "lang" | "speak" | "model" | "about" | "uilang" | "overlay" | "diagnostics";
const drawer = ref<Drawer>(null);
const THEME_OPTIONS = [["system", "themeSystem"], ["light", "themeLight"], ["dark", "themeDark"]] as const;
const langSide = ref<"source" | "target">("target");
function openLang(side: "source" | "target") {
  langSide.value = side;
  drawer.value = "lang";
}

/** Modes layered over the home layout: the room reads these, the hand does not. */
const mode = ref<"normal" | "big">("normal");

/* ---------- boot ---------- */
let nativeTimer: number | undefined;
let pendingOverlay = false;
let lastNativeError = "";
const starting = ref(false);
let levelTimer: number | undefined;
let unlistenResume: (() => void) | undefined;
const bootError = ref("");
const reload = () => window.location.reload();
watch(resolvedTheme, (theme) => droid?.setSystemBars(theme), { immediate: true });
watch(() => settings.sub.locked, (locked) => droid?.setOverlayLocked(locked), { immediate: true, flush: "sync" });

/** Coming back to the app re-checks permissions (the design's "改完不用重启") and fires a
 *  start the guide dialog promised. `tauri://resume` is mobile's lifecycle event;
 *  `visibilitychange` is the belt-and-braces fallback — whichever arrives first wins, and
 *  the guard inside keeps a double delivery from starting twice. */
async function onResume() {
  await refreshPerms();
  refreshNative();
  await handleNotificationCommand();
  if (pendingOverlay && native.granted) { pendingOverlay = false; await toggleOverlay(); }
  if (perms.pendingStart && perms.mic === "granted") {
    perms.pendingStart = false;
    void start();
  }
}

/** A headset mic was plugged or unplugged: refresh the input list so the source picker
 *  offers it without a restart (the Kotlin bridge dispatches this event). */
function onInputDevicesChanged() { void session.refreshDevices(); }

onMounted(async () => {
  window.addEventListener("realingo:back", onAndroidBack);
  window.addEventListener("realingo:inputs", onInputDevicesChanged);
  try {
    await initSettings();
    await loadCaps();
    refreshNative();
    settings.sub.show = native.visible;
    syncOverlay();
    nativeTimer = window.setInterval(() => {
      void pollHealth().catch((e) => { errorMsg.value = String(e); });
      void handleNotificationCommand();
      refreshNative();
      settings.sub.show = native.visible;
      if (native.visible && native.width >= 40 && native.width <= 100) settings.sub.mobileWidth = native.width;
      if (native.error && native.error !== lastNativeError) toast(native.error);
      lastNativeError = native.error;
      if ((status.value === "connecting" || status.value === "connected") && !starting.value && !native.captureKind) { void session.toggle(); toast(t("captureEnded")); }
    }, 1000);
    await refreshPerms();
    await session.refreshDevices();
    levelTimer = window.setInterval(() => void session.pollLevel(), 120);
    unlistenResume = await listen("tauri://resume", onResume);
    document.addEventListener("visibilitychange", onVisible);
    void checkUpdateAtStartup();
  } catch (e) {
    bootError.value = String(e);
    console.error("ReaLingo startup failed", e);
  }
});
function onVisible() {
  if (!document.hidden) void onResume();
}
onUnmounted(() => {
  window.removeEventListener("realingo:back", onAndroidBack);
  window.removeEventListener("realingo:inputs", onInputDevicesChanged);
  window.clearInterval(levelTimer);
  window.clearInterval(nativeTimer);
  unlistenResume?.();
  document.removeEventListener("visibilitychange", onVisible);
});

/* ---------- derived ---------- */
const running = computed(() => isRunning());
const srcLabel = computed(() => t(({ mic: "srcMic", system: "srcSystem", file: "srcFile" } as const)[session.sourceKind.value]));
const modelLine = computed(() => `${modelName(settings.protocol, settings.model)} · ${PRESETS[settings.protocol][0].langs} ${t("langsUnit")}`);
const bad = computed(() => pendingList());
const emptyText = computed(() => tf("streamEmptyPhone", { lang: langName(settings.targetLang, locale.value) }));
const apiKey = computed({ get: activeKey, set: setActiveKey });

// Keep-screen-on follows the session, and only the user's switch: the native flag is a
// side effect of running, not of the page being open.
watch([running, () => settings.keepScreenOn], ([run, keep]) => setKeepScreenOn(run && keep), { immediate: true });

/* ---------- start / stop with the permission state machine ---------- */
async function start() {
  if (starting.value) return;
  if (!activeKey().trim()) {
    toast(t("noKeyToast"), { label: t("goSettings"), run: () => (page.value = "settings") });
    return;
  }
  if (session.sourceKind.value !== "file" && perms.mic !== "granted") {
    if (perms.mic === "permanent") {
      drawer.value = null;
      guideOpen.value = true;
      return;
    }
    // First time, or denied-but-will-ask-again: the system dialog owns it. The app adds
    // nothing around it (design rule) — just waits for the answer and starts on a yes.
    const after = await askMic(true);
    if (perms.pendingStart) return; // dialog still open: onResume starts on the answer
    if (after === "granted") void doStart();
    else if (after === "permanent") guideOpen.value = true;
    else if (after === "denied") toast(t("permDeniedToast"));
    return;
  }
  await doStart();
}

async function doStart() {
  if (starting.value) return;
  starting.value = true;
  try {
    if (!await beginCapture(session.sourceKind.value)) return;
    await session.refreshDevices();
    await session.toggle();
    if (errorMsg.value) toast(errorMsg.value);
    if (!isRunning()) stopCapture();
  } catch (e) { stopCapture(); toast(String(e)); }
  finally { starting.value = false; }
}
watch(running, (run, old) => { if (old && !run) stopCapture(); });

async function exportRows(kind: "txt" | "srt") {
  try { await saveAs(kind, lines.value); } catch (e) { toast(String(e)); }
}
async function stop() {
  stopCapture();
  try { await session.toggle(); }
  catch (e) { errorMsg.value = String(e); status.value = "error"; }
}

async function handleNotificationCommand() {
  if (!droid) return;
  const command = droid.takeNotificationCommand();
  if (command === "start") await start();
  else if (command === "stop" && isRunning()) await stop();
  else if (command === "subtitles") await toggleOverlay();
  else if (command === "unlock") settings.sub.locked = false;
}

/** The toast's "重新开始": stop, then start again with the new wire format. Stopping is
 *  asynchronous on the server's tail, so the restart waits for the status to settle. */
async function restartNow() {
  await session.toggle(); // running -> stop
  const until = Date.now() + 5000;
  while (isRunning() && Date.now() < until) await new Promise((r) => setTimeout(r, 150));
  await doStart();
}

const guideOpen = ref(false);
function onAndroidBack(event: Event) {
  if (guideOpen.value) guideOpen.value = false;
  else if (drawer.value) drawer.value = null;
  else if (page.value === "history" || page.value === "perms") page.value = "settings";
  else if (page.value === "settings") page.value = "home";
  else if (mode.value === "big") mode.value = "normal";
  else return; // Home: let Android apply its default back behavior.
  event.preventDefault();
}

function guideToSettings() {
  guideOpen.value = false;
  openAppSettings(true);
  toast(t("autoStartToast"));
}
function guideUseFile() {
  guideOpen.value = false;
  session.sourceKind.value = "file";
  void chooseFile();
}

/* ---------- file source ---------- */
async function chooseFile() {
  // Android: the Kotlin bridge owns the picker (ACTION_OPEN_DOCUMENT plus a cache copy —
  // Tauri's dialog plugin has no mobile file dialog, and content:// paths would not open
  // in the decode pipeline anyway). Elsewhere: the desktop dialog plugin.
  const viaBridge = await pickAudio();
  if (viaBridge !== null) {
    session.filePath.value = viaBridge;
    return;
  }
  if (droid) return; // user backed out of the system picker — do not open a second dialog
  const picked = await openDialog({ multiple: false, directory: false, filters: [{ name: "Audio", extensions: AUDIO_EXT }] });
  if (typeof picked === "string") session.filePath.value = picked;
}
watch(session.sourceKind, (k) => {
  if (k === "file" && !session.filePath.value) void chooseFile();
});

/** Settings row value: the chosen voice, or why there is none. */
const speakValue = computed(() => {
  if (!settings.speak || session.speakBlocked.value) return t("off");
  return session.voiceList.value ? session.voiceOptions.value.find((v) => v.value === settings.voice)?.label ?? "" : t("on");
});

/* ---------- language card ---------- */
function swap() {
  if (settings.sourceLang === "auto" || session.sourceMode.value === "detected") {
    toast(t("swapAuto"));
    return;
  }
  [settings.sourceLang, settings.targetLang] = [settings.targetLang, settings.sourceLang];
}

/* ---------- stream pin-to-bottom lives inside StreamList ---------- */

function toggleSub() { drawer.value = "overlay"; }
async function toggleOverlay() {
  try {
    refreshNative();
    if (!native.granted) { pendingOverlay = true; requestOverlay(); return; }
    if (!localStorage.getItem("overlay-configured")) {
      settings.sub.locked = false;
      localStorage.setItem("overlay-configured", "1");
    }
    syncOverlay();
    await showOverlay(!native.visible);
    settings.sub.show = native.visible;
  } catch (e) { toast(String(e)); }
}
function syncOverlay() {
  const active = current.source || current.sourceStash || current.target || current.targetStash;
  const pair = active ? { source: current.source + current.sourceStash, target: current.target + current.targetStash } : lines.value[lines.value.length - 1];
  updateOverlay({ ...settings.sub, source: pair?.source ?? "", target: pair?.target ?? "",
    empty: emptyText.value, close: t("subHide"), resize: t("overlayWidth"),
    overlayLock: t("overlayLock"),
    notification: t("captureNotification"), captureEnded: t("captureEnded"),
    notifStart: t("notifStart"), notifStop: t("notifStop"), notifSubOn: t("notifSubOn"), notifSubOff: t("notifSubOff"),
    notifUnlock: t("notifUnlock") });
}
watch([() => settings.sub, current, lines, locale], syncOverlay, { deep: true });
/** Ask from the permission centre: on a permanent denial the same guide the start button
 *  uses, otherwise just the system dialog. */
async function askFromCenter() {
  const s = await askMic();
  if (s === "permanent") guideOpen.value = true;
  else if (s === "denied") toast(t("permDeniedToast"));
}
</script>

<template>
  <div class="ambient"><i /></div>

  <div class="phone">
    <div v-if="bootError" class="boot-error" role="alert">
      <b>{{ t("startupFailed") }}</b>
      <small>{{ bootError }}</small>
      <button class="ghost" @click="reload">{{ t("retryStartup") }}</button>
    </div>
    <!-- ══ HOME / RUN ══ -->
    <div v-show="page === 'home'" class="page">
      <header class="topbar">
        <button class="brand" :aria-label="t('about')" @click="drawer = 'about'">
          <span class="mark-wrap">
            <img class="mark" :src="mark" alt="ReaLingo" />
            <!-- Update badge: the desktop title bar shows a pill; one dot is all the phone
                 needs, since tapping the mark opens About where the release link lives. -->
            <span v-if="check.state === 'found'" class="upd-dot" aria-hidden="true" />
          </span>
          <span class="brand-col">
            <strong>{{ t("appTitle") }}</strong>
            <small>{{ modelLine }}</small>
          </span>
        </button>
        <!-- Narrow screens drop the label and keep the icon: the source always has a
             distinct glyph, so no text is needed to tell the three states apart. -->
        <button class="pill" :aria-label="t('srcTitle')" @click="drawer = 'src'">
          <Icon v-if="session.sourceKind.value === 'mic'" name="mic" :size="16" />
          <svg v-else-if="session.sourceKind.value === 'system'" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.5 6.5 8H3v8h3.5L11 19.5z"/><path d="M15 8.6a4.6 4.6 0 0 1 0 6.8"/></svg>
          <svg v-else width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H14l5 5v10.5A2.5 2.5 0 0 1 16.5 21h-10A2.5 2.5 0 0 1 4 18.5z"/><path d="M13.5 3.2V8.5H19"/></svg>
          <span class="tx">{{ srcLabel }}</span>
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="var(--ink-3)" stroke-width="2" stroke-linecap="round"><path d="m4 6 4 4 4-4"/></svg>
        </button>
        <button class="icobtn xs" :aria-label="t('settings')" @click="page = 'settings'">
          <Icon name="settings" :size="19" />
          <em v-if="bad.length" class="dot" />
        </button>
      </header>

      <!-- language card: same slot idle and running (design rule), target is the protagonist -->
      <div class="langcard glass-thin">
        <button class="side" @click="openLang('source')">
          <span class="cap">{{ t("from") }}</span>
          <span class="val dim">{{ settings.sourceLang === "auto" || session.sourceMode.value === "detected" ? langName("auto", locale) : langName(settings.sourceLang, locale) }}</span>
          <span v-if="settings.sourceLang === 'auto' && detectedLang" class="det">{{ tf("detectedPrefix", { lang: langName(detectedLang, locale) }) }}</span>
        </button>
        <button class="swap" :aria-label="t('swap')" :disabled="session.sourceMode.value === 'detected'" @click="swap">
          <Icon name="swap" :size="19" />
        </button>
        <button class="side right" @click="openLang('target')">
          <span class="cap">{{ t("to") }}</span>
          <span class="val strong">{{ langName(settings.targetLang, locale) }}</span>
        </button>
      </div>

      <!-- stream: cardless — history lines run full-width, the status row stands alone above
           and the live sentence carries its own emphasis card (LiveCard) below -->
      <div v-if="mode !== 'big'" class="stream-head">
        <span class="dotstat" :class="{ ok: running }" />
        <span class="st" :class="{ ok: status === 'connected' }">{{ t(session.statusKey.value) }}</span>
        <span v-if="fileProgress" class="meta">
          {{ fileProgress.total ? `${Math.round((fileProgress.sent / fileProgress.total) * 100)}%` : "…" }}
        </span>
        <span v-if="running" class="lvl"><i :style="{ transform: 'scaleX(' + Math.min(1, session.level.value) + ')' }" /></span>
        <span class="spacer" />
        <template v-if="lines.length">
          <button class="exp" @click="exportRows('txt')">TXT</button>
          <button class="exp" @click="exportRows('srt')">SRT</button>
          <button class="exp" :aria-label="t('clear')" @click="lines = []">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 8.6a1 1 0 0 0 1 .9h4.6a1 1 0 0 0 1-.9l.7-8.6"/></svg>
          </button>
        </template>
        <button class="exp" :aria-label="t('fullscreenSub')" @click="mode = 'big'">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>
        </button>
      </div>
      <div class="stream-area" :class="{ big: mode === 'big' }">
        <div class="stream-half top">
          <StreamList :lines="lines" :empty="emptyText" :big="mode === 'big'" :live="mode !== 'normal'" />
        </div>
      </div>
      <!-- Normal mode keeps the live sentence separate from the scrollable history. -->
      <LiveCard v-if="mode === 'normal'" />

      <p v-if="errorMsg" class="err-line" role="alert" :aria-label="errorMsg">{{ errorMsg }}</p>
      <p v-else-if="warnMsg" class="warn-line" role="status" :aria-label="warnMsg">{{ warnMsg }}</p>

      <!-- dock -->
      <!-- Every tool says what it is: icon over a short label, lit while it is on. -->
      <footer class="dock">
        <button class="tool" :class="{ on: native.visible }" :aria-label="t('subTitle')" @click="toggleSub">
          <svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="1.5" y="3" width="13" height="10" rx="2.4"/><path d="M4.5 9.4h4M4.5 6.8h7"/></svg>
          <span>{{ t("dockSub") }}</span>
        </button>
        <button class="tool" :class="{ on: settings.speak && !session.speakBlocked.value }" @click="drawer = 'speak'">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.5 7 8H4v4h3l4 3.5z"/><path d="M14 7.6a3.4 3.4 0 0 1 0 4.8"/></svg>
          <span>{{ t("dockSpeak") }}</span>
        </button>
        <button class="go" :class="{ running }" :disabled="status === 'stopping'" @click="running ? stop() : start()">
          <span class="go-ring" />
          <svg v-if="!running" width="17" height="17" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.6v10.8L13 8z"/></svg>
          <svg v-else width="17" height="17" viewBox="0 0 16 16" fill="currentColor"><rect x="3.5" y="3.5" width="9" height="9" rx="2"/></svg>
          {{ status === 'stopping' ? t("statusStopping") : running ? t("stop") : t("start") }}
        </button>
      </footer>

      <!-- big mode: the transcript takes the whole screen; one control leaves it -->
      <button v-if="mode === 'big'" class="big-exit" :aria-label="t('exitMode')" @click="mode = 'normal'">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"/></svg>
        {{ t("exitMode") }}
      </button>
    </div>

    <!-- ══ SETTINGS ══ -->
    <div v-show="page === 'settings'" class="page sub">
      <header class="topbar">
        <button class="icobtn sm back" :aria-label="t('back')" @click="page = 'home'">
          <svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>
        </button>
        <div class="pt">
          <div class="pt1">{{ t("settings") }}</div>
          <div class="pt2">{{ t("platformAndroid") }}</div>
        </div>
      </header>

      <div class="settings-scroll">
        <button v-if="bad.length" class="checkbar" :class="perms.mic === 'permanent' ? 'red' : 'yellow'" @click="page = 'perms'">
          <span class="tx">
            <b>{{ tf("cbTitle", { n: bad.length }) }}</b>
            <small>{{ tf("cbSubBad", { list: bad.map((b) => t(b === "mic" ? "pmMic" : "pmBattery")).join(" · ") }) }}</small>
          </span>
          <span class="fix">{{ t("cbGo") }}</span>
        </button>

        <section>
          <span class="m-glabel">{{ t("groupConn") }}</span>
          <div class="m-group">
            <button class="m-row" @click="drawer = 'model'">
              <span class="vendor-tile"><img class="vendor-logo" :class="{ 'logo-mono': VENDOR_LOGO[settings.protocol].mono }" :src="VENDOR_LOGO[settings.protocol].src" alt="" width="20" height="20"></span>
              <span class="m-tx"><b>{{ modelName(settings.protocol, PRESETS[settings.protocol][0].id) }}</b><small v-if="PROTOCOLS[settings.protocol].picksModel" class="mono">{{ settings.model }}</small></span>
              <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
            </button>
            <label class="m-field">
              <b>{{ t("apiKey") }}</b>
              <input v-model.trim="apiKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="running" />
              <small>{{ keyringOk ? t("apiKeyHint") : t("apiKeyPlain") }}</small>
            </label>
            <!-- Baidu needs the AppID beside its key; no other vendor has a second credential. -->
            <label v-if="PROTOCOLS[settings.protocol].vendor === 'baidu'" class="m-field">
              <b>{{ t("appId") }}</b>
              <input v-model.trim="settings.baiduAppId" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="running" />
            </label>
            <!-- Rarely touched: closed until asked for, so the key field is not buried. -->
            <details class="m-more">
              <summary class="m-row">
                <span class="m-tx"><b>{{ t("advanced") }}</b><small>{{ t("advancedSub") }}</small></span>
                <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
              </summary>
              <label v-if="PROTOCOLS[settings.protocol].vendor === 'qwen'" class="m-row m-pick">
                <span class="m-tx"><b>{{ t("region") }}</b></span>
                <select v-model="settings.region" :disabled="running"><option value="beijing">{{ t("regionBJ") }}</option><option value="singapore">{{ t("regionSG") }}</option></select>
                <svg class="m-chev" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>
              </label>
              <label v-if="PROTOCOLS[settings.protocol].vendor === 'qwen'" class="m-field">
                <b>{{ t("workspace") }}</b><input v-model.trim="settings.workspaceId" :disabled="running" spellcheck="false" autocapitalize="off" /><small>{{ t("workspaceHint") }}</small>
              </label>
              <label class="m-field">
                <b>{{ t("url") }}</b>
                <input v-model.trim="settings.url" type="url" placeholder="wss://…" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="running" />
                <small>{{ PROTOCOLS[settings.protocol].urlAsIs ? t("urlHintAsIs") : t("urlHint") }}</small>
              </label>
            </details>
          </div>
        </section>

        <section>
          <span class="m-glabel">{{ t("groupTranslate") }}</span>
          <div class="m-group">
            <button class="m-row" @click="drawer = 'speak'">
              <span class="m-tx"><b>{{ t("speak") }}</b></span>
              <span class="m-val">{{ speakValue }}</span>
              <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
            </button>
            <button v-if="PROTOCOLS[settings.protocol].twoWay" class="m-row" role="switch" :aria-checked="settings.twoWay" :disabled="running" @click="settings.twoWay = !settings.twoWay">
              <span class="m-tx"><b>{{ t("twoWay") }}</b><small>{{ t("twoWayHint") }}</small></span>
              <span class="sw" :class="{ on: settings.twoWay }" />
            </button>
            <div v-if="PROTOCOLS[settings.protocol].vendor === 'qwen'" class="m-field"><Hotwords /></div>
          </div>
        </section>

        <section>
          <span class="m-glabel">{{ t("groupDisplay") }}</span>
          <div class="m-group">
            <button class="m-row" @click="drawer = 'overlay'">
              <span class="m-tx"><b>{{ t("subTitle") }}</b></span>
              <span class="m-val">{{ native.visible ? t("on") : t("off") }}</span>
              <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
            </button>
            <label class="m-field">
              <b>{{ t("streamTgtSize") }}<output>{{ settings.stream.tgtSize }}</output></b>
              <input v-model.number="settings.stream.tgtSize" class="m-range" type="range" :min="STREAM_SIZE.min" :max="STREAM_SIZE.max" />
            </label>
            <label class="m-field">
              <b>{{ t("streamSrcSize") }}<output>{{ settings.stream.srcSize }}</output></b>
              <input v-model.number="settings.stream.srcSize" class="m-range" type="range" :min="STREAM_SIZE.min" :max="STREAM_SIZE.max" />
            </label>
            <div class="m-field">
              <b>{{ t("theme") }}</b>
              <div class="m-seg" role="group" :aria-label="t('theme')">
                <button v-for="[value, label] in THEME_OPTIONS" :key="value" :class="{ on: settings.theme === value }" :aria-pressed="settings.theme === value" @click="settings.theme = value">{{ t(label) }}</button>
              </div>
            </div>
            <button class="m-row" @click="drawer = 'uilang'">
              <span class="m-tx"><b>{{ t("uiLang") }}</b></span>
              <span class="m-val">{{ settings.uiLang === "system" ? t("uiSystem") : settings.uiLang === "zh" ? "简体中文" : "English" }}</span>
              <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
            </button>
          </div>
        </section>

        <section>
          <span class="m-glabel">{{ t("groupPerm") }}</span>
          <div class="m-group">
            <button class="m-row" @click="page = 'perms'">
              <span class="m-tx"><b>{{ t("permCenter") }}</b><small>{{ t("permCenterSub") }}</small></span>
              <span class="statpill" :class="bad.length ? (perms.mic === 'permanent' ? 'r' : 'y') : 'g'">
                {{ bad.length ? tf("permPending", { n: bad.length }) : t("permAllOk") }}
              </span>
            </button>
            <button class="m-row" role="switch" :aria-checked="settings.keepScreenOn" @click="settings.keepScreenOn = !settings.keepScreenOn">
              <span class="m-tx"><b>{{ t("keepScreen") }}</b><small>{{ t("keepScreenSub") }}</small></span>
              <span class="sw" :class="{ on: settings.keepScreenOn }" />
            </button>
          </div>
        </section>

        <section>
          <span class="m-glabel">{{ t("groupHistory") }}</span>
          <div class="m-group">
            <button class="m-row" role="switch" :aria-checked="settings.history" @click="settings.history = !settings.history">
              <span class="m-tx"><b>{{ t("historySave") }}</b><small>{{ t("historyHint") }}</small></span>
              <span class="sw" :class="{ on: settings.history }" />
            </button>
            <button class="m-row" @click="page = 'history'">
              <span class="m-tx"><b>{{ t("historyBrowse") }}</b></span>
              <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
            </button>
          </div>
        </section>

        <section>
          <div class="m-group">
            <button class="m-row" @click="drawer = 'diagnostics'">
              <span class="m-tx"><b>{{ t("diagnostics") }}</b></span>
              <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
            </button>
            <button class="m-row" @click="drawer = 'about'">
              <span class="m-tx"><b>{{ t("about") }}</b></span>
              <svg class="m-chev" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 4 4 4-4 4"/></svg>
            </button>
          </div>
        </section>
      </div>
    </div>

    <!-- ══ TRANSLATION HISTORY ══ -->
    <div v-show="page === 'history'" class="page sub">
      <header class="topbar">
        <button class="icobtn sm back" :aria-label="t('back')" @click="page = 'settings'">
          <svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>
        </button>
        <div class="pt">
          <div class="pt1">{{ t("history") }}</div>
          <div class="pt2">{{ t("historyMobileSub") }}</div>
        </div>
      </header>
      <History v-if="page === 'history'" mobile />
    </div>

    <!-- ══ PERMISSION CENTER ══ -->
    <div v-show="page === 'perms'" class="page sub">
      <header class="topbar">
        <button class="icobtn sm back" :aria-label="t('back')" @click="page = 'settings'">
          <svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>
        </button>
        <div class="pt">
          <div class="pt1">{{ t("permCenter") }}</div>
          <div class="pt2">{{ tf("permSum", { ok: 3 - bad.length, bad: bad.length }) }}</div>
        </div>
      </header>

      <div class="settings-scroll">
        <div class="card" :class="{ alert: perms.mic === 'permanent' }">
          <div class="card-row">
            <span class="tint" :class="{ g: perms.mic === 'granted', r: perms.mic === 'permanent' }">
              <Icon name="mic" :size="19" />
            </span>
            <span class="tx"><b>{{ t("pmMic") }} <em class="badge r">{{ t("pmMust") }}</em></b><small>{{ perms.mic === "permanent" ? t("micSubPerm") : perms.mic === "denied" ? t("micSubDenied") : t("micSub") }}</small></span>
            <span class="state" :class="{ g: perms.mic === 'granted', r: perms.mic === 'permanent', d: perms.mic === 'denied' }">
              {{ t(({ granted: "pmGranted", denied: "pmDenied", permanent: "pmPermanent", unset: "pmUnset" } as const)[perms.mic]) }}
            </span>
          </div>
          <div v-if="perms.mic !== 'granted'" class="actions">
            <button v-if="perms.mic === 'permanent'" class="go danger" @click="openAppSettings(false)">{{ t("pmOpenSet") }}</button>
            <button v-else class="go half" @click="askFromCenter">{{ t("pmAsk") }}</button>
            <button v-if="perms.mic === 'permanent'" class="ghost" @click="askMic()">{{ t("pmReask") }}</button>
          </div>
        </div>

        <div class="card flat">
          <span class="tint g"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8.5a6 6 0 0 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 14.5 18 8.5"/><path d="M13.7 20a2 2 0 0 1-3.4 0"/></svg></span>
          <span class="tx"><b>{{ t("pmNotif") }}</b><small>{{ t("pmNotifSub") }}</small></span>
          <button v-if="!perms.notif" class="chipm warn" @click="openNotificationSettings">{{ t("pmGo") }}</button>
          <span v-else class="statpill g">{{ t("pmOn") }}</span>
        </div>

        <div class="card flat">
          <span class="tint" :class="perms.battery ? 'g' : 'o'"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7" width="17" height="10" rx="2.6"/><path d="M21.5 10.5v3"/><path d="M11.5 9.5 9 12.5h3L9.5 15"/></svg></span>
          <span class="tx"><b>{{ t("pmBattery") }}</b><small>{{ t("pmBatterySub") }}</small></span>
          <button v-if="!perms.battery" class="chipm warn" @click="openBatterySettings">{{ t("pmGo") }}</button>
          <span v-else class="statpill g">{{ t("pmOn") }}</span>
        </div>

        <div class="card flat">
          <span class="tx"><b>{{ t("subTitle") }}</b><small>{{ t("overlayHint") }}</small></span>
          <button class="chipm warn" @click="drawer = 'overlay'">{{ native.granted ? t("subTitle") : t("overlayAuthorize") }}</button>
        </div>
        <p class="hintx center">{{ t("permRecheck") }}</p>
      </div>
    </div>

    <!-- ══ drawers ══ -->
    <DiagnosticsSheet v-if="drawer === 'diagnostics'" @close="drawer = null" />
    <OverlaySheet v-if="drawer === 'overlay'" @close="drawer = null" @toggle="toggleOverlay" />
    <SourceSheet v-if="drawer === 'src'" @close="drawer = null" />
    <LangSheet v-if="drawer === 'lang'" :side="langSide" @close="drawer = null" />
    <SpeakSheet v-if="drawer === 'speak'" @close="drawer = null" />
    <ModelSheet v-if="drawer === 'model'" :running="running" @close="drawer = null" @restart="restartNow" />
    <AboutSheet v-if="drawer === 'about'" @close="drawer = null" />
    <UiLangSheet v-if="drawer === 'uilang'" @close="drawer = null" />

    <!-- ══ permanent-denial guide (the only in-app permission dialog, by design) ══ -->
    <div v-if="guideOpen" class="guide-bg" @click.self="guideOpen = false">
      <div class="guide glass">
        <span class="guide-ic">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 3v11"/><path d="M8 7a4 4 0 0 0 8 0"/><path d="M5.5 12.5A6.5 6.5 0 0 0 12 19a6.5 6.5 0 0 0 6.5-6.5"/><path d="M4 4l16 16"/></svg>
        </span>
        <h3>{{ t("guideTitle") }}</h3>
        <p class="gd-sub">{{ t("guideSub") }}</p>
        <p class="gd-path">{{ t("guidePath") }}</p>
        <button class="go gd" @click="guideToSettings">{{ t("guideOpen") }}</button>
        <button class="ghost gd" @click="guideUseFile">{{ t("guideFile") }}</button>
        <button class="plain" @click="guideOpen = false">{{ t("guideLater") }}</button>
      </div>
    </div>

    <Toaster />
  </div>
</template>

<style scoped>
.phone {
  position: relative; z-index: 1; height: 100%;
  padding: max(10px, env(safe-area-inset-top)) 16px calc(10px + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
  color: var(--ink);
}
.page { display: flex; flex-direction: column; flex: 1; min-height: 0; gap: 12px; }
.page.sub { gap: 6px; }
.page.sub .topbar { gap: 4px; }
.page.sub .topbar .back { width: 32px; height: 32px; border-radius: 0; background: transparent; box-shadow: none; }

/* ---------- topbar ---------- */
.topbar { flex: none; display: flex; align-items: center; gap: 8px; padding: 0 2px; }
.brand { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; text-align: left; padding: 2px 4px 2px 0; border-radius: 10px; }
.brand .mark { width: 34px; height: 34px; flex: none; object-fit: contain; }
.mark-wrap { position: relative; flex: none; display: grid; place-items: center; }
.upd-dot { position: absolute; top: -1px; right: -3px; width: 9px; height: 9px; border-radius: 50%;
  background: var(--danger); box-shadow: 0 0 0 2px var(--canvas); }
.boot-error { position: absolute; inset: 0; z-index: 150; padding: 28px; display: flex; flex-direction: column; justify-content: center; gap: 16px; background: var(--canvas); }
.boot-error small { overflow-wrap: anywhere; color: var(--ink-2); }
.brand-col { min-width: 0; display: flex; flex-direction: column; gap: 1px; line-height: 1.2; }
.brand-col strong { font-size: 16px; font-weight: 740; letter-spacing: -0.025em; }
.brand-col small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--ink-3); font-weight: 600; }
.pill {
  position: relative; flex: none; height: 36px; display: inline-flex; align-items: center; gap: 6px; padding: 0 11px;
  border-radius: 999px; background: var(--shade); box-shadow: inset 0 0 0 1px var(--hairline);
  font-size: 12px; font-weight: 680; color: var(--ink-2);
}
.spacer { flex: 1; }

/* Topbar icon buttons share the pill's height so the row stays one line tall. */
.icobtn.xs {
  position: relative; width: 36px; height: 36px; flex: none; border-radius: 999px;
  display: grid; place-items: center; background: var(--shade); color: var(--ink-2);
  box-shadow: inset 0 0 0 1px var(--hairline);
}
.icobtn.xs .dot { position: absolute; top: -2px; right: -2px; width: 9px; height: 9px; border-radius: 50%; background: var(--danger); box-shadow: 0 0 0 2px var(--canvas); }

/* Narrow phones (SE-classic 320 px, desktop subtitle windows on a phone-size view):
   the source pill folds to icon + chevron, the label gives way to space. */
@media (max-width: 360px) {
  .pill .tx { display: none; }
  .pill { padding: 0 9px; }
}

/* ---------- language card ---------- */
.langcard { flex: none; border-radius: 20px; padding: 6px 7px; display: flex; align-items: center; gap: 2px; }
.langcard .side { flex: 1; min-width: 0; padding: 8px 10px; border-radius: 14px; text-align: left; }
.langcard .side.right { text-align: right; }
.cap { display: block; font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-3); }
.det { display: block; margin-top: 2px; font-size: 10.5px; font-weight: 700; color: var(--accent); }
.val { display: block; margin-top: 3px; font-size: 15px; font-weight: 600; letter-spacing: -0.015em; color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.val.dim { color: var(--ink-3); }
.val.strong { font-size: 17px; font-weight: 730; letter-spacing: -0.02em; color: var(--ink); }
.swap { width: 34px; height: 34px; flex: none; border-radius: 11px; display: grid; place-items: center; color: var(--ink-3); }
.swap:disabled { opacity: 0.35; }

/* ---------- stream ---------- */
/* History lines run full-width; the live sentence carries its own emphasis card below. */
.stream-area { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.stream-head { flex: none; padding: 2px 2px 6px; display: flex; align-items: center; gap: 9px; }
/* Input meter beside the status: a thin track that fills at the level-poll cadence. */
.lvl { flex: 0 1 120px; height: 4px; border-radius: 999px; background: var(--shade); overflow: hidden; }
.lvl i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transform-origin: left; transform: scaleX(0); transition: transform 0.12s linear; }
.dotstat { width: 7px; height: 7px; border-radius: 50%; background: var(--ink-3); flex: none; }
.dotstat.ok { background: var(--ok); box-shadow: 0 0 9px var(--ok); }
.st { font-size: 12.5px; font-weight: 700; }
.st.ok { color: var(--ok); }
.meta { font-size: 11.5px; color: var(--ink-3); font-weight: 600; font-family: ui-monospace, monospace; }
.exp { min-width: 32px; height: 30px; padding: 0 9px; display: grid; place-items: center; border-radius: 10px; font-size: 11.5px; font-weight: 700; letter-spacing: 0.02em; color: var(--ink-2); background: var(--shade); }
.stream-head .exp + .exp { margin-left: -3px; }
.stream-half { flex: 1; min-height: 0; display: flex; }
/* Full screen: an opaque layer over everything (the page would show through otherwise),
   with the safe areas honoured and the head replaced by one exit control. */
.stream-area.big {
  position: fixed; inset: 0; z-index: 20; background: var(--canvas);
  padding: calc(env(safe-area-inset-top) + 64px) 12px calc(env(safe-area-inset-bottom) + 16px);
}

.err-line, .warn-line { flex: none; margin: 0; text-align: center; font-size: 12px; font-weight: 600; line-height: 1.45; }
.err-line { color: var(--danger); user-select: text; }
.warn-line { color: #b7791f; }

/* ---------- dock ---------- */
.dock { flex: none; display: flex; justify-content: space-between; gap: 8px; align-items: center; padding: 0 8px calc(8px + env(safe-area-inset-bottom)); }
.dock .tool:first-child { order: 1; }
.dock .go { order: 2; flex: none; width: 68px; height: 68px; padding: 0; flex-direction: column; gap: 2px; font-size: 10px; }
.dock .go svg { width: 19px; height: 19px; }
.dock .tool:nth-child(2) { order: 3; }
.tool {
  width: 58px; height: 56px; flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  border-radius: 17px; background: var(--shade); color: var(--ink-2); box-shadow: inset 0 0 0 1px var(--hairline);
  transition: background 0.25s var(--ease), color 0.25s var(--ease);
}
.tool span { font-size: 11px; font-weight: 680; letter-spacing: 0.01em; }
.tool.on { background: rgba(10, 132, 255, 0.16); color: var(--accent); box-shadow: inset 0 0 0 1.2px rgba(10, 132, 255, 0.45); }
.icobtn { width: 46px; height: 46px; flex: none; display: grid; place-items: center; border-radius: 15px; background: var(--shade); color: var(--ink-2); box-shadow: inset 0 0 0 1px var(--hairline); }
.icobtn.on { background: var(--accent); color: #fff; box-shadow: none; }
.icobtn.sm { width: 38px; height: 38px; border-radius: 12px; }
.go {
  position: relative; flex: 1; height: 56px; border-radius: 999px;
  display: flex; align-items: center; justify-content: center; gap: 10px;
  font-size: 16px; font-weight: 720; color: #fff; letter-spacing: -0.01em;
  background: var(--accent-grad);
  box-shadow: 0 14px 34px -12px rgba(10, 132, 255, 0.95), inset 0 1px 0 rgba(255, 255, 255, 0.45);
}
.go.running { background: linear-gradient(135deg, #ff453a, #ff2d55); }
.go:disabled { opacity: 0.4; }
.go-ring { position: absolute; inset: -5px; border-radius: 999px; border: 2px solid currentColor; opacity: 0; pointer-events: none; }
.go.running .go-ring { animation: breathe 1.9s var(--ease) infinite; }
@keyframes breathe { 0% { opacity: 0.5; transform: scale(1); } 70%, 100% { opacity: 0; transform: scale(1.16); } }
.go.half { flex: 1; height: 40px; font-size: 13.5px; }
.go.danger { height: 40px; flex: 1; font-size: 13.5px; background: var(--danger); box-shadow: none; }
.go.gd { height: 48px; font-size: 15px; flex: none; width: 100%; }

.big-exit {
  position: fixed; top: calc(env(safe-area-inset-top) + 14px); right: 16px; z-index: 25;
  height: 38px; padding: 0 15px; display: inline-flex; align-items: center; gap: 7px; border-radius: 999px;
  background: var(--shade); color: var(--ink); box-shadow: inset 0 0 0 1px var(--hairline); font-size: 13.5px; font-weight: 700;
}

/* ---------- settings ---------- */
.pt { flex: 1; }
.pt1 { font-size: 20px; line-height: 1.15; font-weight: 730; letter-spacing: -0.03em; }
.pt2 { font-size: 10px; line-height: 1.15; color: var(--ink-3); font-weight: 600; margin-top: 1px; }
.settings-scroll { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 22px; padding-bottom: 8px; }
section { display: flex; flex-direction: column; }
.vendor-tile { width: 34px; height: 34px; flex: none; border-radius: 10px; display: grid; place-items: center; background: var(--glass-hi); box-shadow: inset 0 0 0 1px var(--hairline); }
:root[data-theme="dark"] .vendor-tile { background: rgba(255, 255, 255, 0.08); }
.m-tx small.mono { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, monospace; }
.statpill { font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
.statpill.g { color: var(--ok); background: rgba(48, 209, 88, 0.14); }
.statpill.r { color: var(--danger); background: rgba(255, 69, 58, 0.15); }
.statpill.y { color: #b7791f; background: rgba(255, 214, 10, 0.15); }
.checkbar {
  display: flex; align-items: center; gap: 12px; width: 100%; text-align: left;
  border-radius: 18px; padding: 13px 15px;
}
.checkbar.yellow { background: rgba(255, 214, 10, 0.1); box-shadow: inset 0 0 0 1.2px rgba(255, 214, 10, 0.3); }
.checkbar.red { background: rgba(255, 69, 58, 0.12); box-shadow: inset 0 0 0 1.3px rgba(255, 69, 58, 0.42); }
.checkbar .tx { flex: 1; }
.checkbar b { display: block; font-size: 14.5px; font-weight: 700; color: var(--ink); }
.checkbar small { display: block; margin-top: 3px; font-size: 11.5px; line-height: 1.5; color: var(--ink-2); }
.checkbar .fix { flex: none; font-size: 12.5px; font-weight: 700; padding: 6px 13px; border-radius: 999px; background: var(--warn, #ffd60a); color: #1a1c22; }

/* ---------- permission center ---------- */
.card { border-radius: 18px; padding: 14px 15px; background: var(--glass); box-shadow: inset 0 0 0 1px var(--hairline); }
.card.flat { display: flex; align-items: center; gap: 11px; padding: 13px 15px; }
.card.alert { box-shadow: inset 0 0 0 1.3px rgba(255, 69, 58, 0.4); }
.card-row { display: flex; align-items: center; gap: 11px; }
.card .tx { flex: 1; }
.card .tx b { display: flex; align-items: center; gap: 7px; font-size: 14.5px; font-weight: 700; color: var(--ink); }
.card .tx small { display: block; margin-top: 3px; font-size: 11.5px; color: var(--ink-2); line-height: 1.5; }
.badge { font-style: normal; font-size: 10px; font-weight: 800; padding: 2.5px 8px; border-radius: 999px; }
.badge.r { color: var(--danger); background: rgba(255, 69, 58, 0.18); }
.state { font-size: 11.5px; font-weight: 800; }
.state.g { color: var(--ok); } .state.r { color: var(--danger); } .state.d { color: var(--ink-3); }
.tint { width: 31px; height: 31px; flex: none; border-radius: 10px; display: grid; place-items: center; background: rgba(10, 132, 255, 0.13); color: var(--accent); }
.tint.g { background: rgba(48, 209, 88, 0.14); color: var(--ok); }
.tint.r { background: rgba(255, 69, 58, 0.15); color: var(--danger); }
.tint.o { background: rgba(255, 214, 10, 0.15); color: #b7791f; }
.actions { margin-top: 12px; display: flex; gap: 8px; }
.chipm { height: 32px; display: inline-flex; align-items: center; padding: 0 12px; border-radius: 999px; font-size: 12.5px; font-weight: 650; }
.chipm.warn { background: var(--warn, #ffd60a); color: #1a1c22; }
.hintx { margin: 0; font-size: 11.5px; line-height: 1.55; color: var(--ink-3); }
.hintx.center { text-align: center; margin-top: 6px; }
.ghost { height: 40px; padding: 0 14px; border-radius: 13px; background: var(--shade); color: var(--ink-2); font-size: 13.5px; font-weight: 650; }
.plain { height: 34px; color: var(--ink-3); font-size: 13px; font-weight: 600; background: none; }
.gd { width: 100%; }

/* ---------- guide dialog ---------- */
.guide-bg { position: fixed; inset: 0; z-index: 120; background: rgba(6, 8, 14, 0.66); display: flex; align-items: center; justify-content: center; padding: 0 26px; }
.guide { width: 100%; max-width: 340px; border-radius: 28px; padding: 24px 22px 18px; display: flex; flex-direction: column; gap: 10px; }
.guide-ic { align-self: center; width: 54px; height: 54px; border-radius: 17px; background: rgba(255, 69, 58, 0.14); display: grid; place-items: center; color: var(--danger); }
.guide h3 { margin: 0; font-size: 19px; font-weight: 720; text-align: center; }
.gd-sub { margin: 0; font-size: 13.5px; line-height: 1.6; color: var(--ink-2); text-align: center; }
.gd-path {
  margin: 4px 0; padding: 11px 13px; border-radius: 13px;
  background: var(--shade); box-shadow: inset 0 0 0 1px var(--hairline);
  font-size: 12px; font-weight: 600; color: var(--ink-2); text-align: center;
}
</style>
