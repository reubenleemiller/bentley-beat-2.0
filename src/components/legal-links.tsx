"use client";

import { usePathname } from "next/navigation";

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <footer className={`legal-links ${className}`}>
      <nav aria-label="Legal information">
        <a href="/privacy-policy.html">Privacy policy</a>
        <span aria-hidden="true">·</span>
        <a href="/terms-and-conditions.html">Terms and conditions</a>
      </nav>
    </footer>
  );
}

export function AdditionalLegalFooter() {
  const pathname = usePathname();
  if (["/", "/login", "/about.html", "/privacy-policy.html", "/terms-and-conditions.html"].includes(pathname)) return null;
  return <LegalLinks className="standalone-legal-links" />;
}
