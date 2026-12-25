/* Nexapop - preload script. Exposes a narrow IPC API to the renderer. */
// Inline import type keeps this file a plain script (no ESM import/export),
// which is required for Electron's sandboxed preload.
type WordEntry = import("../shared/types").WordEntry;
type EncyclopediaResult = import("../shared/types").EncyclopediaResult;
type TextTranslationResult = import("../shared/types").TextTranslationResult;
type UpdateState = import("../shared/updates").UpdateState;
type ConversionResult = import("../shared/convert").ConversionResult;

const { contextBridge, ipcRenderer } = require("electron");

interface LookupResult {
  entry: WordEntry | null;
  error: string | null;
  warnings: string[];
}

interface HistoryItem {
  id: number;
  word: string;
  lang: string;
  lookedUpAt: number;
}

interface FavoriteItem {
  id: number;
  word: string;
  lang: string;
  tags: string[];
  addedAt: number;
}

const api = {
  lookup: (word: string, lang: string, force = false): Promise<LookupResult> =>
    ipcRenderer.invoke("dictionary:lookup", word, lang, force),
  encyclopedia: {
    lookup: (term: string, lang: string, force = false): Promise<EncyclopediaResult> =>
      ipcRenderer.invoke("encyclopedia:lookup", term, lang, force),
  },
  convert: {
    /** Currency / unit / temperature / time-zone conversion; null when the text isn't a quantity. */
    run: (text: string): Promise<ConversionResult | null> => ipcRenderer.invoke("convert:run", text),
  },
  translate: {
    /** Full-text translation (English -> Urdu + Arabic, or Urdu/Arabic/Persian -> English). */
    text: (text: string, from: string): Promise<TextTranslationResult> =>
      ipcRenderer.invoke("translate:text", text, from),
  },
  history: {
    get: (limit?: number): Promise<HistoryItem[]> =>
      ipcRenderer.invoke("history:get", limit ?? 100),
    clear: (): Promise<void> => ipcRenderer.invoke("history:clear"),
  },
  favorites: {
    get: (): Promise<FavoriteItem[]> =>
      ipcRenderer.invoke("favorites:get"),
    add: (word: string, lang: string, tags: string[]): Promise<void> =>
      ipcRenderer.invoke("favorites:add", word, lang, tags),
    remove: (word: string, lang: string): Promise<void> =>
      ipcRenderer.invoke("favorites:remove", word, lang),
    updateTags: (word: string, lang: string, tags: string[]): Promise<void> =>
      ipcRenderer.invoke("favorites:updateTags", word, lang, tags),
  },
  app: {
    getVersion: (): Promise<string> => ipcRenderer.invoke("app:getVersion"),
    getPlatform: (): Promise<string> => ipcRenderer.invoke("app:getPlatform"),
    /** Version, Electron/Chromium/Node and OS details for the About dialog. */
    getInfo: (): Promise<{ version: string; electron: string; chrome: string; node: string; os: string }> =>
      ipcRenderer.invoke("app:getInfo"),
    /** Fired when "About Nexapop" is chosen from the tray or the Help menu. */
    onAbout: (cb: () => void): (() => void) => {
      const handler = () => cb();
      ipcRenderer.on("app:about", handler);
      return () => ipcRenderer.removeListener("app:about", handler);
    },
    /** Fired when "Settings" is chosen from the tray or the Help menu. */
    onSettings: (cb: () => void): (() => void) => {
      const handler = () => cb();
      ipcRenderer.on("app:settings", handler);
      return () => ipcRenderer.removeListener("app:settings", handler);
    },
    /** Opens Wikipedia / Wikidata / OpenStreetMap / Nexapop GitHub links in the default browser. */
    openExternal: (url: string): Promise<boolean> => ipcRenderer.invoke("app:openExternal", url),
  },
  updates: {
    /** Check for Updates: the current state, and the button's action. */
    get: (): Promise<UpdateState> => ipcRenderer.invoke("updates:get"),
    act: (action: UpdateState["action"]): void => ipcRenderer.send("updates:act", action),
    /** Closes the update window. */
    close: (): void => ipcRenderer.send("updates:close"),
    onState: (cb: (state: UpdateState) => void): (() => void) => {
      const handler = (_e: unknown, state: UpdateState) => cb(state);
      ipcRenderer.on("updates:state", handler);
      return () => ipcRenderer.removeListener("updates:state", handler);
    },
  },
  theme: {
    /** "light" | "dark" | "system" (Match Windows). */
    get: (): Promise<string> => ipcRenderer.invoke("theme:get"),
    set: (mode: string): Promise<string> => ipcRenderer.invoke("theme:set", mode),
    /** Fired when the theme is changed from the menu or another window. */
    onChange: (cb: (mode: string) => void): (() => void) => {
      const handler = (_e: unknown, mode: string) => cb(mode);
      ipcRenderer.on("theme:changed", handler);
      return () => ipcRenderer.removeListener("theme:changed", handler);
    },
  },
  accent: {
    /** Colour theme id ("classic", "olive", "sky", ...). */
    get: (): Promise<string> => ipcRenderer.invoke("accent:get"),
    set: (id: string): Promise<string> => ipcRenderer.invoke("accent:set", id),
    /** Fired when the colour theme changes (keeps the popup and main window in step). */
    onChange: (cb: (id: string) => void): (() => void) => {
      const handler = (_e: unknown, id: string) => cb(id);
      ipcRenderer.on("accent:changed", handler);
      return () => ipcRenderer.removeListener("accent:changed", handler);
    },
  },
  settings: {
    getStartWithWindows: (): Promise<{ openAtLogin: boolean; available: boolean }> =>
      ipcRenderer.invoke("settings:getStartWithWindows"),
    setStartWithWindows: (on: boolean): Promise<{ openAtLogin: boolean; available: boolean }> =>
      ipcRenderer.invoke("settings:setStartWithWindows", on),
  },
  tts: {
    /** Languages that have a bundled offline voice. */
    voices: (): Promise<string[]> => ipcRenderer.invoke("tts:voices"),
    /** WAV audio of the text in the bundled voice, or null. */
    speak: (text: string, lang: string): Promise<Uint8Array | null> => ipcRenderer.invoke("tts:speak", text, lang),
  },
  popup: {
    /** Fired when the main process wants the popup to look up a word. */
    onWord: (cb: (word: string) => void): (() => void) => {
      const handler = (_e: unknown, word: string) => cb(word);
      ipcRenderer.on("popup:word", handler);
      return () => ipcRenderer.removeListener("popup:word", handler);
    },
    /** Handshake: tell main the popup UI is mounted; returns the word to show (or null). */
    ready: (): Promise<string | null> => ipcRenderer.invoke("popup:ready"),
    /** Keep the popup open even when the mouse leaves. */
    setPinned: (pinned: boolean): Promise<boolean> => ipcRenderer.invoke("popup:setPinned", pinned),
    /** Main process resets the pin on every show. */
    onPinned: (cb: (pinned: boolean) => void): (() => void) => {
      const handler = (_e: unknown, p: boolean) => cb(p);
      ipcRenderer.on("popup:pinned", handler);
      return () => ipcRenderer.removeListener("popup:pinned", handler);
    },
  },
} as const;

try {
  contextBridge.exposeInMainWorld("nexapop", api);
} catch {
  // contextBridge unavailable (e.g. contextIsolation disabled) — fall back
  // to exposing the same API on the global object.
  (globalThis as any).nexapop = api;
}
