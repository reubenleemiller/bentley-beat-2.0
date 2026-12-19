"use client";

import { FormEvent, useEffect, useLayoutEffect, useState } from "react";
import {
  cachePendingResponses,
  currentOfflineUser,
  installOfflineFetch,
  syncOfflineChanges,
  warmOfflineWorkspace,
} from "@/lib/offline-runtime";
import {
  unlockLocalCopy,
  type OfflineProfile,
} from "@/lib/offline-storage";

export function ClientBootstrap() {
  const [profile, setProfile] = useState<OfflineProfile | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");

  useLayoutEffect(() => {
    installOfflineFetch();
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) => {
        void registration.update();
      }).catch((error) => {
        console.error("Unable to register the offline app shell.", error);
      });
    }

    const onAuthenticated = (event: Event) => {
      const { profile: offlineProfile, unlocked } = (event as CustomEvent).detail;
      if (offlineProfile && !unlocked) setProfile(offlineProfile);
    };
    const onUnlocked = (event: Event) => {
      const userId = (event as CustomEvent<{ userId: string }>).detail.userId;
      void cachePendingResponses(userId);
      void warmOfflineWorkspace(userId);
      void syncOfflineChanges(userId);
    };
    const onSignInRequired = () => setSyncMessage("Sign in to sync your saved offline changes.");
    const onFailure = (event: Event) => {
      const operation = (event as CustomEvent).detail;
      setSyncMessage(operation?.lastError || "An offline change needs your attention.");
    };
    const onOnline = () => {
      void navigator.serviceWorker?.getRegistration().then((registration) => registration?.update());
      const user = currentOfflineUser();
      if (user) void syncOfflineChanges(user.id);
    };
    window.addEventListener("offline-authenticated", onAuthenticated);
    window.addEventListener("offline-copy-unlocked", onUnlocked);
    window.addEventListener("offline-sign-in-required", onSignInRequired);
    window.addEventListener("offline-operation-failed", onFailure);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline-authenticated", onAuthenticated);
      window.removeEventListener("offline-copy-unlocked", onUnlocked);
      window.removeEventListener("offline-sign-in-required", onSignInRequired);
      window.removeEventListener("offline-operation-failed", onFailure);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  async function submitUnlock(event: FormEvent) {
    event.preventDefault();
    if (!profile) return;
    setError("");
    try {
      await unlockLocalCopy(profile.userId, pin);
      setPin("");
      setProfile(null);
      window.dispatchEvent(new CustomEvent("offline-copy-unlocked", {
        detail: { userId: profile.userId },
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to unlock the local copy.");
    }
  }

  return (
    <>
      {profile && (
        <div className="modal-backdrop" role="presentation">
          <form className="modal offline-unlock-modal" onSubmit={submitUnlock}>
            <div className="modal-header">
              <div>
                <h2>Unlock your local copy</h2>
                <p>{profile.email}</p>
              </div>
            </div>
            <div className="modal-body">
              <label className="form-label" htmlFor="offline-unlock-pin">8-digit PIN</label>
              <input
                autoFocus
                className="form-input"
                id="offline-unlock-pin"
                inputMode="numeric"
                maxLength={8}
                onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
                pattern="\d{8}"
                type="password"
                value={pin}
                required
              />
              {error && <p className="auth-error">{error}</p>}
            </div>
            <div className="modal-footer">
              <button className="primary-btn" type="submit" disabled={pin.length !== 8}>
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}
      {syncMessage && (
        <div className="offline-sync-notice" role="status">
          <span>{syncMessage}</span>
          <button type="button" onClick={() => setSyncMessage("")} aria-label="Dismiss">×</button>
        </div>
      )}
    </>
  );
}
