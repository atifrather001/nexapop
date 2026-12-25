/* Nexapop - Settings dialog (same look as the About window) */
import { useEffect, useState, type ReactNode } from "react";
import { useUpdates } from "../hooks/useUpdates";
import { ACCENTS, DEFAULT_ACCENT, applyAccent } from "../lib/accents";

type Lang = { code: string; label: string };

const api = () => (window as any).nexapop;

export const DEFAULT_LANG_KEY = "nexapop.defaultLang";

/** The lookup language Nexapop starts with (saved in Settings). */
export function loadDefaultLang(fallback = "auto"): string {
  try {
    return localStorage.getItem(DEFAULT_LANG_KEY) || fallback;
  } catch {
    return fallback;
  }
}

const THEMES: { value: string; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match Windows" },
];

const SHORTCUTS: { keys: string[]; what: string }[] = [
  { keys: ["Ctrl", "Right-click"], what: "Look up the word under the mouse, anywhere in Windows" },
  { keys: ["Ctrl", "Alt", "L"], what: "Look up the selected text" },
  { keys: ["Alt", "←"], what: "Back" },
  { keys: ["Alt", "→"], what: "Forward" },
  { keys: ["Esc"], what: "Close the popup or a dialog" },
];

const gearIcon = (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4">
      <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wide" style={{ color: "var(--bx-accent)" }}>
        {title}
      </div>
      <div className="rounded-lg border" style={{ borderColor: "var(--bx-border)", background: "var(--bx-panel)" }}>
        {children}
      </div>
    </section>
  );
}

function Row({ label, hint, children, last }: { label: string; hint?: string; children: ReactNode; last?: boolean }) {
  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 ${last ? "" : "border-b"}`}
      style={{ borderColor: "var(--bx-border)" }}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[13px]" style={{ color: "var(--bx-text)" }}>{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px]" style={{ color: "var(--bx-muted)" }}>{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="relative h-[22px] w-[40px] rounded-full transition-colors disabled:opacity-40"
      style={{ background: on ? "var(--bx-accent)" : "var(--bx-border)" }}
    >
      <span
        className="absolute top-[3px] h-4 w-4 rounded-full bg-white shadow transition-all"
        style={{ left: on ? 21 : 3 }}
      />
    </button>
  );
}

interface SettingsProps {
  onClose: () => void;
  langs: Lang[];
  /** Called after history is cleared so the side panel can refresh. */
  onHistoryCleared?: () => void;
  /** Called when the default lookup language changes. */
  onDefaultLangChange?: (code: string) => void;
}

export function SettingsDialog({ onClose, langs, onHistoryCleared, onDefaultLangChange }: SettingsProps) {
  const [theme, setTheme] = useState("system");
  const [accent, setAccent] = useState(DEFAULT_ACCENT);
  const [login, setLogin] = useState<{ openAtLogin: boolean; available: boolean } | null>(null);
  const [defLang, setDefLang] = useState(() => loadDefaultLang());
  const [clearStep, setClearStep] = useState<"idle" | "confirm" | "done">("idle");
  const updates = useUpdates();

  useEffect(() => {
    const a = api();
    a?.theme?.get?.().then((m: string) => setTheme(m)).catch(() => {});
    const off = a?.theme?.onChange?.((m: string) => setTheme(m));
    a?.accent?.get?.().then((id: string) => setAccent(id)).catch(() => {});
    const offAccent = a?.accent?.onChange?.((id: string) => setAccent(id));
    a?.settings?.getStartWithWindows?.().then(setLogin).catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      off?.();
      offAccent?.();
    };
  }, [onClose]);

  const pickTheme = (m: string) => {
    setTheme(m);
    api()?.theme?.set?.(m).catch(() => {});
  };

  const pickAccent = (id: string) => {
    setAccent(id);
    applyAccent(id);
    api()?.accent?.set?.(id).catch(() => {});
  };

  const pickLang = (code: string) => {
    setDefLang(code);
    try {
      localStorage.setItem(DEFAULT_LANG_KEY, code);
    } catch {
      /* storage unavailable */
    }
    onDefaultLangChange?.(code);
  };

  const toggleLogin = (v: boolean) => {
    setLogin((s) => (s ? { ...s, openAtLogin: v } : s));
    api()?.settings?.setStartWithWindows?.(v).then(setLogin).catch(() => {});
  };

  const clearHistory = async () => {
    if (clearStep !== "confirm") {
      setClearStep("confirm");
      return;
    }
    try {
      await api()?.history?.clear?.();
      setClearStep("done");
      onHistoryCleared?.();
      setTimeout(() => setClearStep("idle"), 2000);
    } catch {
      setClearStep("idle");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div
        className="flex max-h-[92vh] w-[480px] max-w-[94vw] flex-col overflow-hidden rounded-xl border shadow-2xl"
        style={{ borderColor: "var(--bx-border)", background: "var(--bx-bg)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <div
          className="flex items-center gap-2 border-b px-3 py-2"
          style={{ borderColor: "var(--bx-border)", background: "var(--bx-bar)", color: "var(--bx-bar-text)" }}
        >
          {gearIcon}
          <span id="settings-title" className="flex-1 text-[13px] font-semibold">Settings</span>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 hover:bg-black/10">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto px-5 pb-4 pt-4">
          <Group title="Appearance">
            <Row label="Mode">
              <div className="flex overflow-hidden rounded-md border" style={{ borderColor: "var(--bx-border)" }}>
                {THEMES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => pickTheme(t.value)}
                    className="px-2.5 py-1 text-[12px] font-medium"
                    style={
                      theme === t.value
                        ? { background: "var(--bx-accent)", color: "#fff" }
                        : { background: "var(--bx-panel)", color: "var(--bx-text)" }
                    }
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </Row>
            <div className="px-3 py-2.5">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-[13px]" style={{ color: "var(--bx-text)" }}>Colour theme</span>
                <span className="text-[12px]" style={{ color: "var(--bx-muted)" }}>
                  {ACCENTS.find((a) => a.id === accent)?.label}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-2">
                {ACCENTS.map((a) => {
                  const on = a.id === accent;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => pickAccent(a.id)}
                      title={a.label}
                      aria-label={a.label}
                      aria-pressed={on}
                      className="relative mx-auto h-8 w-8 rounded-full transition-transform hover:scale-110"
                      style={{
                        background: `linear-gradient(135deg, color-mix(in srgb, ${a.color} 60%, #ffffff), ${a.color} 55%, color-mix(in srgb, ${a.color} 70%, #000000))`,
                        boxShadow: on
                          ? `0 0 0 2px var(--bx-bg), 0 0 0 4px ${a.color}`
                          : "0 0 0 1px rgba(0,0,0,0.12) inset",
                      }}
                    >
                      {on && (
                        <svg viewBox="0 0 24 24" width="16" height="16" className="absolute inset-0 m-auto" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </Group>

          <Group title="General">
            <Row
              label="Start Nexapop when Windows starts"
              hint={login && !login.available ? "Available in the installed app" : "Runs in the tray, ready for Ctrl+Right-click"}
              last
            >
              <Toggle
                label="Start Nexapop when Windows starts"
                on={!!login?.openAtLogin}
                disabled={!login?.available}
                onChange={toggleLogin}
              />
            </Row>
          </Group>

          <Group title="Lookup">
            <Row label="Default language" hint="The language Nexapop starts with" last>
              <select className="bx-select" value={defLang} onChange={(e) => pickLang(e.target.value)}>
                {langs.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Row>
          </Group>

          <Group title="History">
            <Row
              label="Clear history"
              hint={clearStep === "confirm" ? "Click again to delete all lookup history. Favorites are kept." : "Favorites are kept"}
              last
            >
              <button
                type="button"
                onClick={clearHistory}
                className="rounded-md border px-3 py-1 text-[12px] font-medium"
                style={
                  clearStep === "confirm"
                    ? { borderColor: "#b91c1c", background: "#dc2626", color: "#fff" }
                    : { borderColor: "var(--bx-border)", background: "var(--bx-panel)", color: "var(--bx-text)" }
                }
              >
                {clearStep === "confirm" ? "Yes, clear" : clearStep === "done" ? "Cleared" : "Clear…"}
              </button>
            </Row>
          </Group>

          {updates && (
            <Group title="Updates">
              <Row
                label={`Nexapop ${updates.state.current}`}
                hint={updates.state.text || "Downloads the newest version from GitHub and opens the installer"}
                last
              >
                <button
                  type="button"
                  onClick={updates.act}
                  className="rounded-md border px-3 py-1 text-[12px] font-medium"
                  style={{ borderColor: "var(--bx-border)", background: "var(--bx-panel)", color: "var(--bx-text)" }}
                >
                  {updates.state.button}
                </button>
              </Row>
            </Group>
          )}

          <Group title="Keyboard and mouse">
            {SHORTCUTS.map((s, i) => (
              <Row key={s.what} label={s.what} last={i === SHORTCUTS.length - 1}>
                <span className="flex items-center gap-1">
                  {s.keys.map((k, j) => (
                    <span key={k} className="flex items-center gap-1">
                      {j > 0 && <span className="text-[11px]" style={{ color: "var(--bx-muted)" }}>+</span>}
                      <kbd
                        className="rounded border px-1.5 py-[1px] font-sans text-[11px]"
                        style={{ borderColor: "var(--bx-border)", background: "var(--bx-bg)", color: "var(--bx-text)" }}
                      >
                        {k}
                      </kbd>
                    </span>
                  ))}
                </span>
              </Row>
            ))}
          </Group>
        </div>
      </div>
    </div>
  );
}

export { gearIcon };
