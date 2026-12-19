"use client";

import { useEffect, useState } from "react";

export function StartupLoader() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 1000);
    return () => window.clearTimeout(timer);
  }, []);

  return visible ? (
    <div className="startup-loader" aria-hidden="true">
      <span className="loader-mark">
        <span className="loader-spark">✦</span>
        <span className="loader-dot" />
      </span>
    </div>
  ) : null;
}
