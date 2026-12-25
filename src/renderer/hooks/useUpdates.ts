/* Nexapop - state of Check for Updates; the work happens in the main process */
import { useEffect, useState } from "react";
import type { UpdateState } from "../../shared/updates";

export function useUpdates(): { state: UpdateState; act: () => void } | null {
  const [state, setState] = useState<UpdateState | null>(null);
  const updates = (window as any).nexapop?.updates;
  useEffect(() => {
    if (!updates) return;
    updates.get().then(setState).catch(() => {});
    return updates.onState(setState);
  }, [updates]);
  return state && { state, act: () => updates.act(state.action) };
}
