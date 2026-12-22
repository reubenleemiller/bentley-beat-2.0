"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { FullPageLoader } from "./loading";

/** A skeleton-only cover for the short interval before a route can paint. */
export function StartupLoader() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);
  const isWorkspaceStartup = pathname === "/" || pathname === "/login";

  useEffect(() => {
    const hide = () => setVisible(false);
    window.addEventListener("staffroom-screen-ready", hide, { once: true });
    // Other routes have dedicated loading UI; don't briefly replace it with
    // the workspace skeleton before it can paint.
    const timer = isWorkspaceStartup ? undefined : window.setTimeout(hide, 0);
    return () => {
      window.removeEventListener("staffroom-screen-ready", hide);
      if (timer) window.clearTimeout(timer);
    };
  }, [isWorkspaceStartup]);

  return isWorkspaceStartup && visible ? <FullPageLoader /> : null;
}
