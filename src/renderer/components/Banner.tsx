/* Nexapop - hero banner: "Nexapop by NexaSecure AI" */
interface BannerProps {
  compact?: boolean;
  onClose?: () => void;
  pinned?: boolean;
  onTogglePin?: () => void;
  onSettings?: () => void;
  onAbout?: () => void;
}

export function Banner({ compact = false, onClose, pinned = false, onTogglePin, onSettings, onAbout }: BannerProps) {
  return (
    <div className={`lx-banner ${compact ? "lx-banner--compact" : ""}`}>
      <div className="lx-aurora lx-aurora-1" />
      <div className="lx-aurora lx-aurora-2" />
      <div className="lx-aurora lx-aurora-3" />
      <div className="lx-grid" />
      <div className="lx-banner-inner">
        <div className="lx-orb">
          <img src="./nexapop-icon.svg" alt="" style={{ width: "100%", height: "100%", display: "block" }} />
        </div>
        <div className="lx-text">
          <div className="lx-wordmark">Nexapop</div>
          <div className="lx-tagline">
            <span className="lx-by">by</span>
            <span className="lx-brand">NexaSecure AI</span>
          </div>
        </div>
        {!compact && (
          <div className="lx-hint">
            <kbd>Ctrl</kbd> + <kbd>Right-click</kbd> any word
          </div>
        )}
        {(onSettings || onAbout) && (
          <div className="lx-actions no-drag">
            {onSettings && (
              <button type="button" className="lx-action lx-action--gear" onClick={onSettings} title="Settings" aria-label="Settings">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>
            )}
            {onAbout && (
              <button type="button" className="lx-action" onClick={onAbout} title="About Nexapop" aria-label="About Nexapop">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 11v5M12 7.5v.5" />
                </svg>
              </button>
            )}
          </div>
        )}
        {onTogglePin && (
          <button
            type="button"
            className={`lx-pin no-drag ${pinned ? "lx-pin--on" : ""}`}
            onClick={onTogglePin}
            title={pinned ? "Unpin (popup will hide when the mouse leaves)" : "Pin (keep popup open)"}
            aria-label="Pin popup"
          >
            &#128204;
          </button>
        )}
        {onClose && (
          <button type="button" className="lx-close no-drag" onClick={onClose} title="Close (Esc)" aria-label="Close">
            &#10005;
          </button>
        )}
      </div>
    </div>
  );
}
