/* Nexapop - About dialog (laid out like NexaReel's About window, in Nexapop's green theme) */
import { useEffect, useState, type ReactNode } from "react";
import { useUpdates } from "../hooks/useUpdates";

const PUBLISHER = "NexaSecure Cloud and AI";
const REPO = "https://github.com/atifrather001/nexapop";

type AppInfo = { version: string; electron: string; chrome: string; node: string; os: string };

/** Third-party software and data Nexapop uses, shown under "Licenses". */
const LICENSES: { name: string; license: string }[] = [
  { name: "Electron", license: "MIT" },
  { name: "React", license: "MIT" },
  { name: "sql.js (SQLite)", license: "MIT" },
  { name: "sherpa-onnx (offline speech)", license: "Apache-2.0" },
  { name: "Piper voice ur_PK-fasih (Urdu)", license: "MIT" },
  { name: "Piper voice ar_JO-kareem (Arabic)", license: "See its model card" },
  { name: "espeak-ng data (pronunciation)", license: "GPL-3.0" },
  { name: "Wiktionary & Wikipedia text", license: "CC BY-SA 4.0" },
  { name: "Wikidata", license: "CC0" },
  { name: "OpenStreetMap", license: "ODbL" },
  { name: "Free Dictionary API, Datamuse, MyMemory, ExchangeRate-API", license: "Free online services, used under their terms" },
];

const Icon = {
  github: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
    </svg>
  ),
  bug: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="7" y="8" width="10" height="12" rx="5" />
      <path d="M9 8a3 3 0 0 1 6 0M12 12v8M3 13h4M17 13h4M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2" />
    </svg>
  ),
  doc: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
      <path d="M14 3v5h5M8 13h8M8 17h8" />
    </svg>
  ),
  copy: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a1 1 0 0 1 1-1h10" />
    </svg>
  ),
  external: (
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  ),
  close: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
};

function open(url: string) {
  void (window as any).nexapop?.app?.openExternal?.(url);
}

function ActionButton({ icon, label, onClick, active }: { icon: ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--bx-bar)]"
      style={{
        borderColor: "var(--bx-border)",
        color: "var(--bx-bar-text)",
        background: active ? "var(--bx-bar)" : "var(--bx-panel)",
      }}
    >
      {icon}
      {label}
    </button>
  );
}

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [showLicenses, setShowLicenses] = useState(false);
  const [copied, setCopied] = useState(false);
  const updates = useUpdates();

  useEffect(() => {
    const appApi = (window as any).nexapop?.app;
    if (appApi?.getInfo) {
      appApi.getInfo().then((i: AppInfo) => setInfo(i)).catch(() => {});
    } else {
      appApi?.getVersion?.().then((v: string) => setInfo({ version: v, electron: "", chrome: "", node: "", os: "" })).catch(() => {});
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const infoLines = info
    ? [
        `Nexapop ${info.version}`,
        info.electron && `Electron ${info.electron} · Chromium ${info.chrome} · Node ${info.node}`,
        info.os,
      ].filter(Boolean) as string[]
    : [];

  const copyInfo = async () => {
    try {
      await navigator.clipboard.writeText(infoLines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-title"
    >
      <div
        className="flex max-h-[92vh] w-[460px] max-w-[94vw] flex-col overflow-hidden rounded-xl border shadow-2xl"
        style={{ borderColor: "var(--bx-border)", background: "var(--bx-bg)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <div
          className="flex items-center gap-2 border-b px-3 py-2"
          style={{ borderColor: "var(--bx-border)", background: "var(--bx-bar)" }}
        >
          <img src="./nexapop-icon.svg" alt="" className="h-5 w-5 rounded" />
          <span className="flex-1 text-[13px] font-semibold" style={{ color: "var(--bx-bar-text)" }}>
            Nexapop
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 hover:bg-black/10"
            style={{ color: "var(--bx-bar-text)" }}
          >
            {Icon.close}
          </button>
        </div>

        <div className="overflow-y-auto px-6 pb-5 pt-6 text-center">
          {/* App icon */}
          <div className="mx-auto mb-4 h-24 w-24 rounded-[22px] p-[3px]" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--bx-accent) 75%, #ffffff), color-mix(in srgb, var(--bx-accent) 80%, #000000))", boxShadow: "0 6px 24px color-mix(in srgb, var(--bx-accent) 45%, transparent)" }}>
            <img src="./nexapop-icon.svg" alt="" className="h-full w-full rounded-[19px] bg-white" />
          </div>

          <div id="about-title" className="text-[26px] font-bold" style={{ color: "var(--bx-text)" }}>
            Nexapop
          </div>
          <div className="mt-0.5 text-[14px]" style={{ color: "var(--bx-muted)" }}>
            Version {info?.version || "…"}
          </div>

          {updates && (
            <div className="mt-3">
              <button
                type="button"
                onClick={updates.act}
                className="rounded-md border px-4 py-1.5 text-[13px] font-medium"
                style={{ borderColor: "var(--bx-border)", background: "var(--bx-panel)", color: "var(--bx-text)" }}
              >
                {updates.state.button}
              </button>
              <p
                role="status"
                className="mt-2 min-h-[36px] text-[12.5px] leading-[18px]"
                style={{ color: updates.state.status === "error" ? "#dc2626" : "var(--bx-text)" }}
              >
                {updates.state.text}
              </p>
            </div>
          )}

          <div className="mt-1 text-[15px] font-semibold" style={{ color: "var(--bx-accent)" }}>
            An App by {PUBLISHER}
          </div>

          <p className="mx-auto mt-3 max-w-[380px] text-[13px] leading-relaxed" style={{ color: "var(--bx-muted)" }}>
            A free multi-language dictionary for Windows. Look up English, Urdu, Arabic and Persian words
            anywhere with Ctrl+Right-click, and get meanings, translations, synonyms and pronunciation,
            with offline Urdu and Arabic voices.
          </p>

          {/* Actions */}
          <div className="mt-5 flex gap-2">
            <ActionButton icon={Icon.github} label="GitHub" onClick={() => open(REPO)} />
            <ActionButton icon={Icon.bug} label="Report issue" onClick={() => open(`${REPO}/issues/new`)} />
            <ActionButton icon={Icon.doc} label="Licenses" active={showLicenses} onClick={() => setShowLicenses((s) => !s)} />
          </div>

          {showLicenses && (
            <div
              className="mt-3 rounded-lg border p-3 text-left text-[12px]"
              style={{ borderColor: "var(--bx-border)", background: "var(--bx-panel)" }}
            >
              <div className="mb-2 font-semibold" style={{ color: "var(--bx-bar-text)" }}>
                Open-source software and data in Nexapop
              </div>
              <ul className="space-y-1">
                {LICENSES.map((l) => (
                  <li key={l.name} className="flex justify-between gap-3">
                    <span style={{ color: "var(--bx-text)" }}>{l.name}</span>
                    <span className="shrink-0 text-right" style={{ color: "var(--bx-muted)" }}>{l.license}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Version info */}
          <div
            className="mt-4 rounded-lg border px-4 py-3 text-left font-mono text-[12px] leading-6"
            style={{ borderColor: "var(--bx-border)", background: "var(--bx-panel)", color: "var(--bx-muted)" }}
          >
            {infoLines.length ? infoLines.map((l) => <div key={l}>{l}</div>) : <div>…</div>}
          </div>
          <button
            type="button"
            onClick={copyInfo}
            className="mx-auto mt-2 flex items-center gap-1.5 rounded px-2 py-1 text-[12.5px] hover:underline"
            style={{ color: "var(--bx-muted)" }}
          >
            {Icon.copy}
            {copied ? "Copied" : "Copy version info"}
          </button>

          {/* Footer */}
          <div className="mt-4 space-y-1 text-[12px]" style={{ color: "var(--bx-muted)" }}>
            <div>© {new Date().getFullYear()} {PUBLISHER}</div>
            <div>
              Free and open source under the MIT License.{" "}
              <button
                type="button"
                onClick={() => open(REPO)}
                className="inline-flex items-center gap-0.5 hover:underline"
                style={{ color: "var(--bx-link)" }}
              >
                Source {Icon.external}
              </button>
            </div>
            <div>Includes Electron, sherpa-onnx, Piper voices and other open-source software.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
