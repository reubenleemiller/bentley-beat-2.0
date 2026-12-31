"use client";

import { Icon } from "./icons";

import { useLayoutEffect, useState } from "react";
import { MaterialPreviewHost } from "@/components/material-preview";
import {
  cachePendingResponses,
  currentOfflineUser,
  installOfflineFetch,
  syncOfflineChanges,
  warmOfflineWorkspace,
} from "@/lib/offline-runtime";

export function ClientBootstrap() {
  const [syncMessage, setSyncMessage] = useState("");

  useLayoutEffect(() => {
    installOfflineFetch();
    const root = document.documentElement;
    const installed = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    root.classList.toggle("desktop-pwa", installed);

    const overlay = (navigator as Navigator & {
      windowControlsOverlay?: EventTarget & { visible: boolean };
    }).windowControlsOverlay;
    const updateWindowControls = () =>
      root.classList.toggle("window-controls-overlay", Boolean(overlay?.visible));
    updateWindowControls();
    overlay?.addEventListener("geometrychange", updateWindowControls);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) => {
        void registration.update();
      }).catch((error) => {
        console.error("Unable to register the offline app shell.", error);
      });
    }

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
    window.addEventListener("offline-copy-unlocked", onUnlocked);
    window.addEventListener("offline-sign-in-required", onSignInRequired);
    window.addEventListener("offline-operation-failed", onFailure);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline-copy-unlocked", onUnlocked);
      window.removeEventListener("offline-sign-in-required", onSignInRequired);
      window.removeEventListener("offline-operation-failed", onFailure);
      window.removeEventListener("online", onOnline);
      overlay?.removeEventListener("geometrychange", updateWindowControls);
      root.classList.remove("desktop-pwa", "window-controls-overlay");
    };
  }, []);

  return (
    <>
      <MaterialPreviewHost />
      {syncMessage && (
        <div className="offline-sync-notice" role="status">
          <span>{syncMessage}</span>
          <button type="button" onClick={() => setSyncMessage("")} aria-label="Dismiss"><Icon name="close" size={14} /></button>
        </div>
      )}
    </>
  );
}
