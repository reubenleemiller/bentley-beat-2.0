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
  if (pathname === "/" || pathname === "/login" || pathname === "/privacy-policy.html" || pathname === "/terms-and-conditions.html") return null;
  return <LegalLinks className="standalone-legal-links" />;
}
