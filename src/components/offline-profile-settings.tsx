"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  changeLocalPin,
  clearDownloadedWorkspace,
  clearLocalCopy,
  enableLocalCopy,
  listOfflineProfiles,
} from "@/lib/offline-storage";
import {
  syncOfflineChanges,
  warmOfflineWorkspace,
  type OfflineSyncProgress,
} from "@/lib/offline-runtime";

type Props = { profile: { id: string; email: string; name: string } };

export function OfflineProfileSettings({ profile }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [copyEnabled, setCopyEnabled] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [downloaded, setDownloaded] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [confirmNextPin, setConfirmNextPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [syncProgress, setSyncProgress] = useState<number | null>(null);
  const [removeMode, setRemoveMode] = useState<"downloaded" | "disabled" | null>(null);

  useEffect(() => {
    const refresh = () => {
      void listOfflineProfiles().then((profiles) => {
        const local = profiles.find((item) => item.userId === profile.id);
        setEnabled(Boolean(local));
        setCopyEnabled(Boolean(local));
        if (local) setSettingUp(false);
        setPendingCount(local?.pendingCount || 0);
        setDownloaded(Boolean(local?.downloadedAt && local.snapshotVersion === 2));
      }).catch((caught) => {
        setError(caught instanceof Error ? caught.message : "Unable to read local-copy settings.");
      });
    };
    refresh();
    window.addEventListener("offline-queue-change", refresh);
    window.addEventListener("offline-copy-downloaded", refresh);
    return () => {
      window.removeEventListener("offline-queue-change", refresh);
      window.removeEventListener("offline-copy-downloaded", refresh);
    };
  }, [profile.id]);

  async function enable(event: FormEvent) {
    event.preventDefault();
    if (pin !== confirmPin) {
      setError("The PIN entries do not match.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await enableLocalCopy({
        userId: profile.id,
        email: profile.email,
        name: profile.name,
        pin,
      });
      setEnabled(true);
      setCopyEnabled(true);
      setSettingUp(false);
      setPin("");
      setConfirmPin("");
      setMessage("Encrypted local copy enabled on this device.");
      window.dispatchEvent(new CustomEvent("offline-copy-unlocked", {
        detail: { userId: profile.id },
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to enable the local copy.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await clearLocalCopy(profile.id);
      setEnabled(false);
      setCopyEnabled(false);
      setPendingCount(0);
      setDownloaded(false);
      setRemoveMode(null);
      setMessage("The local copy and pending changes were removed.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to remove the local copy.");
    } finally {
      setBusy(false);
    }
  }

  async function removeDownloadedCopy() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await clearDownloadedWorkspace(profile.id);
      setPendingCount(0);
      setDownloaded(false);
      setRemoveMode(null);
      setMessage("Downloaded workspace data was removed. You can download a new local workspace at any time.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to remove downloaded workspace data.");
    } finally {
      setBusy(false);
    }
  }

  async function updatePin(event: FormEvent) {
    event.preventDefault();
    if (nextPin !== confirmNextPin) {
      setError("The new PIN entries do not match.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await changeLocalPin(profile.id, currentPin, nextPin);
      setCurrentPin("");
      setNextPin("");
      setConfirmNextPin("");
      setMessage("Local-copy PIN updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update the PIN.");
    } finally {
      setBusy(false);
    }
  }

  async function syncNow() {
    setBusy(true);
    setError("");
    setMessage("");
    setSyncProgress(0);
    const startedAt = Date.now();
    try {
      const result = await syncOfflineChanges(profile.id, (progress: OfflineSyncProgress) => {
        setSyncProgress(progress.total
          ? Math.round((progress.completed / progress.total) * 100)
          : progress.state === "complete" ? 100 : 0);
      });
      if (result.state === "complete") {
        setSyncProgress(100);
        setMessage(result.total
          ? "Workspace synced."
          : "Your workspace is already up to date.");
      } else if (result.state === "waiting") {
        setMessage("Connect to the internet to sync your workspace.");
      } else if (result.state === "sign-in-required") {
        setMessage("Sign in to the same account to sync your workspace.");
      } else if (result.state === "busy") {
        setMessage("A workspace sync is already in progress.");
      } else {
        setError("A saved change could not be synced. Review the pending changes and try again.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to start offline sync.");
    } finally {
      const remaining = 300 - (Date.now() - startedAt);
      if (remaining > 0)
        await new Promise((resolve) => window.setTimeout(resolve, remaining));
      setSyncProgress(null);
      setBusy(false);
    }
  }

  async function downloadWorkspace() {
    setBusy(true);
    setError("");
    setMessage("");
    setDownloadProgress(0);
    try {
      const download = warmOfflineWorkspace(profile.id);
      for (let progress = 1; progress <= 100; progress += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 10));
        setDownloadProgress(progress);
      }
      await download;
      setMessage("Your workspace, branding, boards, posts, replies, and uploaded images were saved to this device.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to download the local workspace.");
    } finally {
      setDownloadProgress(null);
      setBusy(false);
    }
  }

  return (
    <>
    <section className="offline-settings panel">
      <p className="eyebrow">On this device</p>
      <h2>Offline copy</h2>
      <p>Keep an encrypted local copy of workspace data and changes. You’ll need an 8-digit PIN to unlock it while offline.</p>
      <label className="offline-toggle">
        <input
          checked={copyEnabled || settingUp}
          disabled={busy}
          onChange={(event) => {
            if (event.target.checked) {
              setCopyEnabled(true);
              setSettingUp(true);
              setError("");
              return;
            }
            if (enabled) {
              setCopyEnabled(false);
              setSettingUp(false);
              return;
            }
            setSettingUp(false);
            setPin("");
            setConfirmPin("");
            setError("");
          }}
          type="checkbox"
        />
        <span>Keep a local copy on this device</span>
      </label>
      {!enabled && settingUp ? (
        <form className="offline-pin-form" onSubmit={(event) => void enable(event)}>
          <label className="form-label" htmlFor="offline-new-pin">Set 8-digit PIN</label>
          <input
            className="form-input"
            id="offline-new-pin"
            inputMode="numeric"
            maxLength={8}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
            pattern="\d{8}"
            type="password"
            value={pin}
            required
          />
          <label className="form-label" htmlFor="offline-confirm-pin">Confirm PIN</label>
          <input
            className="form-input"
            id="offline-confirm-pin"
            inputMode="numeric"
            maxLength={8}
            onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
            pattern="\d{8}"
            type="password"
            value={confirmPin}
            required
          />
          <button className="secondary-btn" disabled={busy || pin.length !== 8 || confirmPin.length !== 8}>
            Enable local copy
          </button>
          <p className="offline-settings-note">Enter and confirm all eight PIN digits to enable the local copy.</p>
        </form>
      ) : enabled ? (
        <>
          <form className="offline-pin-form" onSubmit={(event) => void updatePin(event)}>
            <h3>Change PIN</h3>
            <input
              aria-label="Current PIN"
              className="form-input"
              inputMode="numeric"
              maxLength={8}
              onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="Current 8-digit PIN"
              type="password"
              value={currentPin}
              required
            />
            <input
              aria-label="New PIN"
              className="form-input"
              inputMode="numeric"
              maxLength={8}
              onChange={(event) => setNextPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="New 8-digit PIN"
              type="password"
              value={nextPin}
              required
            />
            <input
              aria-label="Confirm new PIN"
              className="form-input"
              inputMode="numeric"
              maxLength={8}
              onChange={(event) => setConfirmNextPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="Confirm new PIN"
              type="password"
              value={confirmNextPin}
              required
            />
            <button className="secondary-btn" disabled={busy || currentPin.length !== 8 || nextPin.length !== 8 || confirmNextPin.length !== 8}>
              Update PIN
            </button>
          </form>
          <p className="offline-pending-count">{pendingCount} pending offline change(s)</p>
          <button className="secondary-btn offline-download-action" disabled={busy || downloaded} onClick={() => void downloadWorkspace()}>
            {downloaded ? "Local workspace downloaded" : "Download local workspace"}
          </button>
          <button className="secondary-btn" disabled={busy} onClick={() => void syncNow()}>
            Sync workspace
          </button>
          <button className="secondary-btn danger-action" disabled={busy} onClick={() => setRemoveMode("downloaded")}>
            Remove local copy
          </button>
          {!copyEnabled && <button className="secondary-btn danger-action" disabled={busy} onClick={() => setRemoveMode("disabled")}>Save offline settings</button>}
        </>
      ) : null}
      <p className="offline-settings-note">Pending changes sync only after you sign back in to the same account. Your account password is never stored on this device.</p>
      {message && <p className="auth-notice">{message}</p>}
      {error && <p className="auth-error">{error}</p>}
    </section>
    {downloadProgress !== null && (
      <div className="modal-backdrop offline-download-modal" role="presentation">
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="offline-download-title">
          <div className="modal-header"><div><h2 id="offline-download-title">Saving your local workspace</h2><p>Encrypting workspace data and uploaded images on this device.</p></div></div>
          <div className="modal-body">
            <div className="offline-download-circle" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={downloadProgress}>
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle className="offline-download-circle-track" cx="60" cy="60" r="52" />
                <circle className="offline-download-circle-value" cx="60" cy="60" r="52" style={{ strokeDashoffset: 327 - (327 * downloadProgress) / 100 }} />
              </svg>
              <span><strong>{downloadProgress}</strong>%</span>
            </div>
          </div>
        </section>
      </div>
    )}
    {syncProgress !== null && (
      <div className="modal-backdrop offline-sync-modal" role="presentation">
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="offline-sync-title">
          <div className="modal-header"><div><h2 id="offline-sync-title">Syncing your workspace</h2></div></div>
          <div className="modal-body">
            <div className="offline-sync-circle" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={syncProgress}>
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle className="offline-download-circle-track" cx="60" cy="60" r="52" />
                <circle className="offline-download-circle-value" cx="60" cy="60" r="52" style={{ strokeDashoffset: 327 - (327 * syncProgress) / 100 }} />
              </svg>
              <span><strong>{syncProgress}</strong>%</span>
            </div>
          </div>
        </section>
      </div>
    )}
    {removeMode && (
      <div className="modal-backdrop" role="presentation">
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="offline-remove-title">
          <div className="modal-header"><div><h2 id="offline-remove-title">{removeMode === "downloaded" ? "Remove downloaded workspace?" : "Disable local copy?"}</h2><p>{pendingCount} pending change(s) saved on this device will also be removed.</p></div><button className="modal-close" disabled={busy} onClick={() => setRemoveMode(null)} aria-label="Dismiss">×</button></div>
          <div className="modal-body"><p>{removeMode === "downloaded" ? "This clears all downloaded workspace data and queued changes. Your PIN stays saved, and you can download a new local workspace immediately." : "This clears the encrypted workspace and disables local-copy access. Your saved PIN remains on this device, and your online account is unchanged."}</p></div>
          <div className="modal-footer"><button className="secondary-btn" disabled={busy} onClick={() => setRemoveMode(null)}>Cancel</button><button className="secondary-btn danger-action" disabled={busy} onClick={() => void (removeMode === "downloaded" ? removeDownloadedCopy() : disable())}>{removeMode === "downloaded" ? "Remove downloaded data" : "Disable local copy"}</button></div>
        </section>
      </div>
    )}
    </>
  );
}
