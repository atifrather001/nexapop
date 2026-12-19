/* Nexapop - colour themes (accent palettes). Work with Light, Dark and Match Windows. */

export interface Accent {
  id: string;
  label: string;
  /** Main colour; every other shade is mixed from it in index.css. */
  color: string;
}

export const ACCENTS: Accent[] = [
  { id: "classic", label: "Classic Green", color: "#2f8f4e" },
  { id: "olive", label: "Olive", color: "#6f7d2c" },
  { id: "sage", label: "Sage", color: "#7f9c6a" },
  { id: "sea", label: "Sea Green", color: "#2e8b57" },
  { id: "teal", label: "Teal", color: "#0f8088" },
  { id: "sky", label: "Sky Blue", color: "#2f8fd0" },
  { id: "navy", label: "Navy", color: "#1f4e8c" },
  { id: "lavender", label: "Digital Lavender", color: "#8a78d0" },
  { id: "plum", label: "Plum", color: "#7d3c6b" },
  { id: "rose", label: "Dusty Rose", color: "#b8687a" },
  { id: "terracotta", label: "Terracotta", color: "#c25e36" },
  { id: "mustard", label: "Mustard", color: "#c49a1c" },
  { id: "mocha", label: "Mocha Mousse", color: "#8b6a55" },
  { id: "graphite", label: "Graphite", color: "#4b5563" },
];

export const DEFAULT_ACCENT = "classic";

/** Apply a colour theme to this window. "classic" keeps Nexapop's original hand-tuned greens. */
export function applyAccent(id: string): void {
  const root = document.documentElement;
  const a = ACCENTS.find((x) => x.id === id);
  if (!a || a.id === DEFAULT_ACCENT) {
    delete root.dataset.accent;
    root.style.removeProperty("--acc");
    return;
  }
  root.dataset.accent = a.id;
  root.style.setProperty("--acc", a.color);
}
