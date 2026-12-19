"use client";

import { useEffect, useState } from "react";

export function StartupLoader() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(false);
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
