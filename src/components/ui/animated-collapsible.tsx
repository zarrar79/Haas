"use client";

import type { ReactNode } from "react";

type Props = {
  open: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * Height-animated collapse for sidebar groups and panels.
 * Uses CSS grid 0fr→1fr so expand/collapse stays smooth; overflow stays
 * hidden so closing doesn't snap.
 */
export function AnimatedCollapsible({ open, children, className = "" }: Props) {
  return (
    <div
      className={`accordion-panel ${open ? "accordion-panel-open" : ""} ${className}`}
      aria-hidden={!open}
      // Prevent focus/clicks on collapsed children while animating closed
      inert={!open ? true : undefined}
    >
      <div className="accordion-panel-inner">{children}</div>
    </div>
  );
}
