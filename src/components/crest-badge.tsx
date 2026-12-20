"use client";

import type { PeerageTier } from "@/lib/peerage";

interface CrestBadgeProps {
  tier: PeerageTier;
  size?: "sm" | "md" | "lg";
}

export function CrestBadge({ tier, size = "md" }: CrestBadgeProps) {
  const dims =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-16 w-16" : "h-11 w-11";
  const iconDims =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-8 w-8" : "h-5 w-5";

  return (
    <div
      className={`${dims} relative inline-flex shrink-0 items-center justify-center rounded-full border-2 shadow-sm`}
      style={{
        backgroundColor: `${tier.crestColor}16`,
        borderColor: tier.crestColor,
        color: tier.crestColor,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className={iconDims} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {tier.level >= 11 ? (
          <>
            <path d="M3 17L5.5 8L9.5 12L12 5L14.5 12L18.5 8L21 17H3Z" fill="currentColor" fillOpacity="0.22" />
            <path d="M4 20H20" />
          </>
        ) : tier.level >= 7 ? (
          <>
            <path d="M4 16L6 9L10 13L12 7L14 13L18 9L20 16H4Z" fill="currentColor" fillOpacity="0.18" />
            <path d="M5 19H19" />
          </>
        ) : tier.level >= 4 ? (
          <>
            <path d="M12 3L19 6V11.5C19 16 15.8 19.6 12 21C8.2 19.6 5 16 5 11.5V6L12 3Z" fill="currentColor" fillOpacity="0.18" />
            <path d="M12 8V15" />
            <path d="M9.5 10.5H14.5" />
          </>
        ) : (
          <>
            <path d="M12 3L19 6V11.5C19 16 15.8 19.6 12 21C8.2 19.6 5 16 5 11.5V6L12 3Z" fill="currentColor" fillOpacity="0.14" />
            <circle cx="12" cy="11.5" r="2.2" />
          </>
        )}
      </svg>
    </div>
  );
}
