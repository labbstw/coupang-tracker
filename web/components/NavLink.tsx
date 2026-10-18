"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

/** Gold blinking overlay while this link's navigation is in flight — instant feedback on tap. */
function PendingOverlay() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-0 bg-gold/70 ${pending ? "px-blink opacity-100" : "opacity-0"}`}
    />
  );
}

export default function NavLink({ className = "", children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props} className={`relative ${className}`}>
      <PendingOverlay />
      <span className="relative">{children}</span>
    </Link>
  );
}
