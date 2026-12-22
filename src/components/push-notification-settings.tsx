"use client";

import { useEffect, useState } from "react";

function isInstalledWebApp() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function toApplicationServerKey(key: string) {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const value = atob((key + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(value, (character) => character.charCodeAt(0));
}

export function PushNotificationSettings({ notify }: { notify: (message: string) => void }) {
  const [installed, setInstalled] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInstalled(isInstalledWebApp());
    void fetch("/api/push/subscriptions")
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!data) return;
        setConfigured(Boolean(data.publicKey));
        setEnabled(Boolean(data.pushOnly));
      })
      .catch(() => setConfigured(false));
  }, []);

  if (!installed) return null;

  async function changeEnabled(next: boolean) {
    setBusy(true);
    try {
      if (next) {
        if (!("serviceWorker" in navigator) || !("PushManager" in window))
          throw new Error("This installed app does not support push notifications.");
        const settings = await fetch("/api/push/subscriptions").then((response) => response.json());
        if (!settings.publicKey)
          throw new Error("Push notifications are not configured for this workspace yet.");
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Notification permission was not granted.");
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: toApplicationServerKey(settings.publicKey),
        });
        const response = await fetch("/api/push/subscriptions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(subscription.toJSON()),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to enable push notifications.");
        setEnabled(true);
        notify("Push notifications enabled. Email notifications are now off.");
      } else {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        await subscription?.unsubscribe();
        const response = await fetch("/api/push/subscriptions", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: subscription?.endpoint }),
        });
        if (!response.ok) throw new Error("Unable to restore email notifications.");
        setEnabled(false);
        notify("Email notifications restored.");
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to update push notifications.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel" style={{ maxWidth: 760, marginBottom: 18 }}>
      <div className="panel-header">
        <div>
          <div className="panel-title">App notifications</div>
          <div className="panel-subtitle">Receive dashboard alerts as push notifications instead of emails on this installed app.</div>
        </div>
        <label className="push-notification-toggle">
          <input type="checkbox" checked={enabled} disabled={busy || !configured} onChange={(event) => void changeEnabled(event.target.checked)} />
          <span aria-hidden="true" />
          <b>{enabled ? "On" : "Off"}</b>
        </label>
      </div>
      {!configured && <p className="push-notification-note">Push notifications need VAPID keys configured by your workspace administrator.</p>}
    </div>
  );
}
