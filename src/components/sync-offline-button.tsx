"use client";

import { Icon } from "./icons";

import { useState } from "react";
import { syncOfflineChanges, warmOfflineWorkspace } from "@/lib/offline-runtime";

export function SyncOfflineButton({ userId, disabled = false }: { userId: string; disabled?: boolean }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function sync() {
    setMessage("");
    setFailed(false);
    if (!navigator.onLine) {
      setFailed(true);
      setMessage("Connect to the internet to sync your offline copy.");
      return;
    }
    setProgress(0);
    try {
      const result = await syncOfflineChanges(userId, update => {
        if (update.total) setProgress(Math.round(update.completed / update.total * 85));
      });
      if (result.state !== "complete") {
        setFailed(true);
        setMessage(result.state === "sign-in-required" ? "Sign in to the same account to sync." :
          result.state === "busy" ? "A sync is already in progress." :
          result.state === "waiting" ? "Connect to the internet and sign in to sync." :
          "A pending change could not be synced. Review it and try again.");
        return;
      }
      setProgress(90);
      await warmOfflineWorkspace(userId, true);
      window.dispatchEvent(new Event("offline-workspace-refreshed"));
      setProgress(100);
      setMessage("Your offline copy is up to date.");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Unable to sync the offline copy.");
    } finally {
      setProgress(null);
    }
  }

  return <>
    <button type="button" className="secondary-btn sync-offline-button" disabled={disabled || progress !== null} onClick={() => void sync()}>
      Sync offline copy
    </button>
    {message && <div className="offline-sync-result" role={failed ? "alert" : "status"}>
      <span>{message}</span><button type="button" aria-label="Dismiss sync message" onClick={() => setMessage("")}><Icon name="close" size={14} /></button>
    </div>}
    {progress !== null && <div className="modal-backdrop offline-sync-modal">
      <section className="modal" role="dialog" aria-modal="true" aria-label="Syncing offline copy">
        <div className="modal-header"><h2>Syncing offline copy</h2></div>
        <div className="modal-body"><div className="offline-download-circle" role="progressbar" aria-label="Sync progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <svg viewBox="0 0 120 120" aria-hidden="true"><circle className="offline-download-circle-track" cx="60" cy="60" r="52" /><circle className="offline-download-circle-value" cx="60" cy="60" r="52" style={{ strokeDashoffset: 327 - 327 * progress / 100 }} /></svg>
          <span><strong>{progress}</strong>%</span>
        </div></div>
      </section>
    </div>}
  </>;
}
