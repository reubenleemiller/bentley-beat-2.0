"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { FullPageLoader } from "./loading";

/** A skeleton-only cover for the short interval before a route can paint. */
export function StartupLoader() {
  const pathname = usePathname();
  return <StartupCover key={pathname} pathname={pathname} />;
}

function StartupCover({ pathname }: { pathname: string }) {
  const [visible, setVisible] = useState(true);
  const showCover = ["/", "/login", "/privacy-policy.html", "/terms-and-conditions.html"].includes(pathname);

  useEffect(() => {
    const hide = () => setVisible(false);
    window.addEventListener("staffroom-screen-ready", hide, { once: true });
    return () => {
      window.removeEventListener("staffroom-screen-ready", hide);
    };
  }, []);

  const message = pathname === "/privacy-policy.html"
    ? "Loading privacy policy…"
    : pathname === "/terms-and-conditions.html"
      ? "Loading terms and conditions…"
      : undefined;
  return showCover && visible ? <FullPageLoader message={message} /> : null;
}
