"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export function StartupLoader() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (pathname !== "/login") {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), 1000);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return visible && pathname === "/login" ? (
    <div className="startup-loader" aria-hidden="true">
      <span className="loader-mark">
        <span className="loader-spark">✦</span>
        <span className="loader-dot" />
      </span>
    </div>
  ) : null;
}
