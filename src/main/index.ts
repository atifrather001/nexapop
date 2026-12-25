/* Nexapop - Electron main process */
import { app, BrowserWindow, ipcMain, Menu, nativeTheme, net, powerMonitor, shell } from "electron";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { NexapopDB } from "./db.js";
import { InputHelper } from "./inputHelper.js";
import { captureWord } from "./capture.js";
import { PopupWindow } from "./popup.js";
import { createTray, refreshTrayMenu } from "./tray.js";
import { registerHotkeys } from "./hotkeys.js";
import { createUpdater } from "./updates.js";
import { installerName } from "./installers.js";
import { lookupWord } from "../providers/index.js";
import { offlineVoices, synthesize, warmUp } from "./tts.js";
import { lookupEncyclopedia } from "../providers/wikipedia.js";
import { getRates, type RateTable } from "../providers/rates.js";
import { translateText } from "../providers/textTranslate.js";
import { parseQuantity, convertCurrency, convertUnit, convertTime } from "../shared/convert.js";
import type {
  LookupResult,
  HistoryItem,
  FavoriteItem,
  WordEntry,
  EncyclopediaEntry,
  EncyclopediaResult,
  TextTranslationResult,
} from "../shared/types";
import type { ConversionResult } from "../shared/convert";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
let quitting = false; // set when a real quit is underway (tray Quit, dev takeover)
const db = new NexapopDB();
const input = new InputHelper();
let popup: PopupWindow | null = null;

// Single instance. Packaged: a second launch just shows the existing window.
// Dev: a new instance asks the old one to quit and takes over (so `npm run dev`
// always runs the latest build even if the previous Electron is still in the tray).
const sleepMs = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function acquireInstanceLock(): Promise<boolean> {
  const takeover = !app.isPackaged;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (app.requestSingleInstanceLock({ takeover })) return true;
    if (!takeover) return false;
    await sleepMs(500);
  }
  return false;
}
app.on("second-instance", (_e, _argv, _cwd, data) => {
  const d = data as { takeover?: boolean } | undefined;
  if (d?.takeover) {
    console.log("[Nexapop] newer dev instance starting; quitting this one");
    quitting = true;
    app.quit();
  } else {
    showMain();
  }
});

function rendererUrl(): string {
  const isDev = !app.isPackaged || !!process.env.VITE_DEV_SERVER_URL;
  return isDev ? "http://localhost:5123" : `file://${path.join(__dirname, "../../renderer/index.html")}`;
}

function showMain(): void {
  if (!mainWindow) createWindow();
  mainWindow?.show();
  mainWindow?.focus();
}
/** Open the main window and show the About dialog (waits for the page if the window is new). */
function showAbout(): void {
  showMain();
  const wc = mainWindow?.webContents;
  if (!wc) return;
  if (wc.isLoading()) wc.once("did-finish-load", () => wc.send("app:about"));
  else wc.send("app:about");
}

/* ---- Check for Updates: the work is in updates.ts. The update window (from the menus),
   About and Settings all show its state ---- */
let updateWindow: BrowserWindow | null = null;
const updater = createUpdater({
  appName: "Nexapop",
  version: app.getVersion(),
  repoUrl: "https://github.com/atifrather001/nexapop",
  platform: process.platform,
  installerName: (version) => installerName(version, process.platform),
  downloadsDir: () => app.getPath("downloads"),
  fetch: (url, init) => net.fetch(url, init),
  openPath: (file) => shell.openPath(file),
  reveal: (file) => shell.showItemInFolder(file),
  onState: (state) => {
    for (const w of [mainWindow, updateWindow]) w?.webContents.send("updates:state", state);
  },
});
ipcMain.handle("updates:get", async () => updater.state());
ipcMain.on("updates:act", (_e, action: string) => {
  if (action === "run") void updater.run();
  else if (action === "cancel") updater.cancel();
  else if (action === "quit") {
    quitting = true;
    app.quit();
  }
});

ipcMain.on("updates:close", () => updateWindow?.close());

/** From the menus: check right away and show the result in its own small window. */
function checkForUpdates(): void {
  void updater.run();
  if (updateWindow) {
    updateWindow.show();
    updateWindow.focus();
    return;
  }
  updateWindow = new BrowserWindow({
    width: 440,
    height: 210,
    useContentSize: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: "Check for Updates",
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#171B21" : "#F4F6F8",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  updateWindow.setMenu(null);
  updateWindow.loadURL(rendererUrl().replace(/(index\.html)?$/, "").replace(/\/?$/, "/updates.html"));
  updateWindow.once("ready-to-show", () => updateWindow?.show());
  updateWindow.on("closed", () => {
    updateWindow = null;
  });
}

/** Open the main window and show the Settings dialog. */
function showSettings(): void {
  showMain();
  const wc = mainWindow?.webContents;
  if (!wc) return;
  if (wc.isLoading()) wc.once("did-finish-load", () => wc.send("app:settings"));
  else wc.send("app:settings");
}

function buildAppMenu(): void {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "fileMenu" },
      { role: "editMenu" },
      { role: "viewMenu" },
      {
        label: "Theme",
        submenu: [
          { label: "Light", type: "radio", checked: currentTheme() === "light", click: () => setTheme("light") },
          { label: "Dark", type: "radio", checked: currentTheme() === "dark", click: () => setTheme("dark") },
          { label: "Match Windows", type: "radio", checked: currentTheme() === "system", click: () => setTheme("system") },
        ],
      },
      { role: "windowMenu" },
      { label: "Help", submenu: [{ label: "Settings…", click: showSettings }, { type: "separator" }, { label: "Check for Updates…", click: checkForUpdates }, { label: "About Nexapop", click: showAbout }] },
    ])
  );
}

const dbReady = db.init().catch((err) => {
  console.error("[Nexapop] DB init failed (continuing without cache):", err);
});

process.on("uncaughtException", (err) => console.error("[Nexapop] uncaughtException:", err));
process.on("unhandledRejection", (err) => console.error("[Nexapop] unhandledRejection:", err));

// NOTE: do not add --disable-features=VizDisplayCompositor or --no-sandbox
// here. Electron must be run from a local (non-OneDrive) folder; see README.

/* ---- Theme: Light / Dark / Match Windows (saved in the DB, applied to every window) ---- */
type ThemeMode = "light" | "dark" | "system";
const THEMES: ThemeMode[] = ["light", "dark", "system"];

/** Window background shown before the page paints (matches --bx-bg in index.css). */
function windowBg(): string {
  return nativeTheme.shouldUseDarkColors ? "#121a15" : "#eef4ee";
}

function currentTheme(): ThemeMode {
  return nativeTheme.themeSource as ThemeMode;
}

function setTheme(mode: string): ThemeMode {
  const m: ThemeMode = THEMES.includes(mode as ThemeMode) ? (mode as ThemeMode) : "system";
  nativeTheme.themeSource = m;
  try {
    db.setMeta("theme", m);
  } catch {
    // not saved; still applied for this session
  }
  buildAppMenu();
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("theme:changed", m);
  return m;
}

// Keep window backgrounds right when the theme (or the Windows setting) changes
nativeTheme.on("updated", () => {
  for (const w of BrowserWindow.getAllWindows()) w.setBackgroundColor(windowBg());
});

ipcMain.handle("theme:get", async (): Promise<ThemeMode> => currentTheme());
ipcMain.handle("theme:set", async (_e, mode: string): Promise<ThemeMode> => setTheme(mode));

/* ---- Colour theme (accent palette), saved in the DB and shared by every window ---- */
const ACCENT_RE = /^[a-z]{2,20}$/;
ipcMain.handle("accent:get", async (): Promise<string> => {
  try {
    const v = db.getMeta("accent");
    return v && ACCENT_RE.test(v) ? v : "classic";
  } catch {
    return "classic";
  }
});
ipcMain.handle("accent:set", async (_e, id: string): Promise<string> => {
  const v = typeof id === "string" && ACCENT_RE.test(id) ? id : "classic";
  try {
    db.setMeta("accent", v);
  } catch {
    // not saved; still applied for this session
  }
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("accent:changed", v);
  return v;
});

/* ---- Start with Windows ---- */
function loginState(): { openAtLogin: boolean; available: boolean } {
  return { openAtLogin: app.getLoginItemSettings().openAtLogin, available: app.isPackaged };
}
ipcMain.handle("settings:getStartWithWindows", async () => loginState());
ipcMain.handle("settings:setStartWithWindows", async (_e, on: boolean) => {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!on });
  refreshTrayMenu();
  return loginState();
});

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 820,
    height: 640,
    minWidth: 520,
    minHeight: 400,
    title: "Nexapop",
    titleBarStyle: "default",
    autoHideMenuBar: true,
    backgroundColor: windowBg(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.on("preload-error", (_e, preloadFile, error) => {
    console.error("[Nexapop] preload error in", preloadFile, error);
  });

  mainWindow.loadURL(rendererUrl());

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });
  // Safety net: show the window even if ready-to-show never fires
  setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      console.warn("[Nexapop] ready-to-show did not fire; showing window anyway");
      mainWindow.show();
    }
  }, 3000);
  mainWindow.webContents.on("did-fail-load", (_e, code, desc, url) => {
    console.error("[Nexapop] did-fail-load", code, desc, url);
  });

  // Close button releases the window (the tray recreates it on demand);
  // the app itself keeps running for the Ctrl+Right-click popup.
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

let busy = false;
async function triggerPopup(source: "hotkey" | "mouse"): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    console.log("[Nexapop] trigger:", source);
    const word = await captureWord(input);
    if (!word) return;
    if (!popup) popup = new PopupWindow(path.join(__dirname, "preload.js"), rendererUrl());
    await popup.showWord(word);
  } catch (err) {
    console.error("[Nexapop] popup trigger failed:", err);
  } finally {
    busy = false;
  }
}

app.whenReady().then(async () => {
  if (!(await acquireInstanceLock())) {
    console.log("[Nexapop] another instance is running; exiting");
    app.quit();
    return;
  }
  await dbReady;
  try {
    const saved = db.getMeta("theme");
    nativeTheme.themeSource = saved && THEMES.includes(saved as ThemeMode) ? (saved as ThemeMode) : "system";
  } catch {
    nativeTheme.themeSource = "system";
  }
  buildAppMenu();
  createWindow();

  createTray(__dirname, {
    openMain: showMain,
    showAbout,
    checkForUpdates,
    showSettings,
    quit: () => { quitting = true; app.quit(); },
  });
  registerHotkeys(() => void triggerPopup("hotkey"));
  input.onTrigger = () => void triggerPopup("mouse");
  input
    .start()
    .then(() => console.log("[Nexapop] Ctrl+Right-click hook active"))
    .catch((err) => console.error("[Nexapop] input helper failed to start:", err));
  // Windows can drop the global mouse hook across sleep / lock: re-install it when the user is back
  for (const ev of ["resume", "unlock-screen"] as const) {
    powerMonitor.on(ev as any, () => input.rehook());
  }

  // Load the Urdu voice in the background so the first Urdu pronunciation plays quickly
  setTimeout(() => warmUp("ur"), 3000);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Tray app: keep running when all windows are closed/hidden
app.on("window-all-closed", () => { /* stay alive in tray */ });

app.on("before-quit", () => {
  if (!quitting) console.log("[Nexapop] quitting");
  quitting = true;
  input.stop();
  popup?.destroy();
  db.close();
});

/* ---- IPC: dictionary lookup ---- */
/** Bump to make every cached dictionary entry refetch once after a provider change. */
const DICT_CACHE_VERSION = 3;
ipcMain.handle(
  "dictionary:lookup",
  async (_event, word: string, lang: string, force = false): Promise<LookupResult> => {
    if (!word || !word.trim()) {
      return { entry: null, error: "Please enter a word.", warnings: [] };
    }

    const trimmed = word.trim();

    // 1) Check cache first (offline-capable)
    const cached = force ? null : db.getCache(trimmed, lang);
    if (cached) {
      try {
        const entry = JSON.parse(cached.data) as WordEntry & { cacheVersion?: number };
        // saved by an older version (e.g. before Wiktionary definitions): fetch fresh
        if (entry.cacheVersion !== DICT_CACHE_VERSION) throw new Error("stale cache");
        try {
          db.addHistory(trimmed, lang);
        } catch {
          // non-fatal
        }
        return {
          entry: { ...entry, fromCache: true },
          error: null,
          warnings: [],
        };
      } catch {
        // fall through to live lookup if cache is corrupt
      }
    }

    // 2) Live lookup via providers
    let result: LookupResult;
    try {
      result = await lookupWord(trimmed, lang);
    } catch (err) {
      return {
        entry: null,
        error: err instanceof Error ? err.message : "Lookup failed.",
        warnings: [],
      };
    }

    // 3) Persist successful lookups to cache + history
    if (result.entry) {
      try {
        db.setCache(trimmed, lang, { ...result.entry, cacheVersion: DICT_CACHE_VERSION } as WordEntry);
        db.addHistory(trimmed, lang);
      } catch {
        // cache write failure is non-fatal
      }
    }

    return result;
  }
);

/* ---- IPC: encyclopedia (Wikipedia + Wikidata) ---- */
const ENC_TTL_HIT = 30 * 24 * 60 * 60 * 1000; // articles: 30 days
const ENC_TTL_MISS = 7 * 24 * 60 * 60 * 1000; // "no article": retry after 7 days
const ENC_TTL_INCOMPLETE = 10 * 60 * 1000; // Wikidata facts failed: retry after 10 minutes
/** Bump to make every cached encyclopedia entry refetch once (e.g. after 1.0.5 cached some without facts). */
const ENC_CACHE_VERSION = 3;

ipcMain.handle(
  "encyclopedia:lookup",
  async (_event, term: string, lang: string, force = false): Promise<EncyclopediaResult> => {
    const t = (term ?? "").trim();
    if (!t) return { entry: null, error: null };

    if (!force) {
      const cached = db.getEncyclopedia(t, lang);
      if (cached) {
        try {
          const data = JSON.parse(cached.data) as (EncyclopediaEntry & { cacheVersion?: number }) | null;
          const ttl = !data ? ENC_TTL_MISS : data.incomplete ? ENC_TTL_INCOMPLETE : ENC_TTL_HIT;
          const current = !data || data.cacheVersion === ENC_CACHE_VERSION;
          if (current && Date.now() - cached.createdAt < ttl) {
            return { entry: data ? { ...data, fromCache: true } : null, error: null };
          }
        } catch {
          // corrupt row: refetch
        }
      }
    }

    try {
      const entry = await lookupEncyclopedia(t, lang);
      try {
        db.setEncyclopedia(t, lang, entry ? ({ ...entry, cacheVersion: ENC_CACHE_VERSION } as EncyclopediaEntry) : null);
      } catch {
        // cache write failure is non-fatal
      }
      return { entry, error: null };
    } catch (err) {
      return { entry: null, error: err instanceof Error ? err.message : "Encyclopedia lookup failed." };
    }
  }
);

/* ---- IPC: number / unit / currency / time conversion ---- */
ipcMain.handle("convert:run", async (_event, text: string): Promise<ConversionResult | null> => {
  const q = parseQuantity(text ?? "");
  if (!q) return null;
  if (q.kind === "time") {
    return convertTime(q, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
  }
  if (q.kind !== "currency") return convertUnit(q);

  let stored: RateTable | null = null;
  try {
    const raw = db.getMeta("rates");
    stored = raw ? (JSON.parse(raw) as RateTable) : null;
  } catch {
    stored = null;
  }
  const { table, fresh } = await getRates(stored);
  if (fresh && table) {
    try {
      db.setMeta("rates", JSON.stringify(table));
    } catch {
      // non-fatal
    }
  }
  const result = table ? convertCurrency(q, table.rates) : null;
  if (!result) {
    return {
      kind: "currency",
      input: text,
      heading: `${q.value} ${q.unit}`,
      rows: [],
      note: table ? `No exchange rate for ${q.unit}.` : "Exchange rates are unavailable (offline and nothing cached yet).",
    };
  }
  const when = new Date(table!.updatedAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  return { ...result, source: `Rates by ExchangeRate-API (open.er-api.com) · updated ${when}` };
});

/* ---- IPC: sentence / paragraph translation ---- */
ipcMain.handle(
  "translate:text",
  async (_event, text: string, from: string): Promise<TextTranslationResult> => {
    const t = (text ?? "").trim();
    if (!t) return { text: "", from, translations: [], truncated: false, error: "Nothing to translate." };
    try {
      return await translateText(t, from || "en");
    } catch (err) {
      return {
        text: t,
        from,
        translations: [],
        truncated: false,
        error: err instanceof Error ? err.message : "Translation failed.",
      };
    }
  }
);

/* ---- IPC: open links in the default browser (allow-listed hosts only) ---- */
const EXTERNAL_HOSTS = ["wikipedia.org", "wikidata.org", "wikimedia.org", "openstreetmap.org"];
ipcMain.handle("app:openExternal", async (_event, url: string): Promise<boolean> => {
  try {
    const u = new URL(url);
    const ok =
      u.protocol === "https:" &&
      (EXTERNAL_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) ||
        // Nexapop's own GitHub page (About -> GitHub / Report issue / Source)
        (u.hostname === "github.com" && /^\/atifrather001\/(nexapop|lexipop)(\/|$)/i.test(u.pathname)));
    if (!ok) return false;
    await shell.openExternal(u.toString());
    return true;
  } catch {
    return false;
  }
});

/* ---- IPC: history ---- */
ipcMain.handle("history:get", async (_event, limit: number): Promise<HistoryItem[]> => {
  return db.getHistory(limit);
});
ipcMain.handle("history:clear", async (): Promise<void> => {
  db.clearHistory();
});

/* ---- IPC: favorites ---- */
ipcMain.handle(
  "favorites:get",
  async (): Promise<FavoriteItem[]> => db.getFavorites()
);
ipcMain.handle(
  "favorites:add",
  async (_event, word: string, lang: string, tags: string[]): Promise<void> => {
    db.addFavorite(word, lang, tags);
  }
);
ipcMain.handle(
  "favorites:remove",
  async (_event, word: string, lang: string): Promise<void> => {
    db.removeFavorite(word, lang);
  }
);
ipcMain.handle(
  "favorites:updateTags",
  async (
    _event,
    word: string,
    lang: string,
    tags: string[]
  ): Promise<void> => {
    db.updateFavoriteTags(word, lang, tags);
  }
);

/* ---- IPC: app meta ---- */
/* ---- IPC: offline voices (Urdu, and Arabic where Windows has no Arabic voice) ---- */
ipcMain.handle("tts:voices", async (): Promise<string[]> => offlineVoices());
ipcMain.handle("tts:speak", async (_event, text: string, lang: string): Promise<Uint8Array | null> => {
  try {
    return await synthesize(String(text ?? ""), String(lang ?? ""));
  } catch (err) {
    console.error("[Nexapop] offline TTS failed:", err);
    return null;
  }
});

ipcMain.handle("app:getVersion", async (): Promise<string> => {
  return app.getVersion();
});
/** Version details for the About dialog. */
ipcMain.handle("app:getInfo", async () => {
  const name = process.platform === "win32" ? "Windows" : process.platform === "darwin" ? "macOS" : "Linux";
  return {
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    os: `${name} ${os.release()} (${process.arch})`,
  };
});
ipcMain.handle("app:getPlatform", async (): Promise<string> => {
  return process.platform;
});

export { db };
