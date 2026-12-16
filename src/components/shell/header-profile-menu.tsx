"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BiBell,
  BiChevronDown,
  BiFullscreen,
  BiLogOut,
  BiMoon,
  BiSun,
} from "react-icons/bi";

import { personFirstName, personInitial } from "@/lib/display-name";

type HeaderProfileMenuProps = {
  userDisplayName?: string;
  userEmail?: string;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onNotifications?: () => void;
  showNotificationsItem?: boolean;
  onFullscreen?: () => void;
  onLogout?: () => void;
  isLoggingOut?: boolean;
};

const MENU_WIDTH = 240;
const VIEWPORT_PADDING = 8;

type MenuPosition = { top: number; left: number };

function computeMenuPosition(rect: DOMRect, menuHeight: number): MenuPosition {
  let left = rect.right - MENU_WIDTH;
  left = Math.max(
    VIEWPORT_PADDING,
    Math.min(left, window.innerWidth - MENU_WIDTH - VIEWPORT_PADDING),
  );

  const gap = 6;
  let top = rect.bottom + gap;
  if (top + menuHeight > window.innerHeight - VIEWPORT_PADDING) {
    top = Math.max(VIEWPORT_PADDING, rect.top - gap - menuHeight);
  }
  return { top, left };
}

const ITEM_CLASS =
  "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-medium text-[var(--text)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-50";

export function HeaderProfileMenu({
  userDisplayName,
  userEmail,
  theme,
  onToggleTheme,
  onNotifications,
  showNotificationsItem = false,
  onFullscreen,
  onLogout,
  isLoggingOut,
}: HeaderProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition>({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const firstName = personFirstName(userDisplayName);
  const userInitial = personInitial(userDisplayName);

  const applyPosition = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const height = menuRef.current?.offsetHeight ?? 220;
    setMenuPos(computeMenuPosition(el.getBoundingClientRect(), height));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    applyPosition();
    const frame = requestAnimationFrame(applyPosition);
    return () => cancelAnimationFrame(frame);
  }, [open, applyPosition]);

  useEffect(() => {
    if (!open) return;
    const onMove = () => applyPosition();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, applyPosition]);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const menu =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            className="fixed z-[200] min-w-[240px] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] py-1 shadow-[var(--shadow-lg)]"
            style={{ top: menuPos.top, left: menuPos.left }}
            role="menu"
          >
            <div className="border-b border-[var(--border)] px-3 py-2.5">
              <p className="truncate text-sm font-semibold text-[var(--text)]">
                {userDisplayName || firstName}
              </p>
              {userEmail ? (
                <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                  {userEmail}
                </p>
              ) : null}
            </div>

            {showNotificationsItem && onNotifications ? (
              <button
                type="button"
                role="menuitem"
                className={ITEM_CLASS}
                onClick={() => {
                  setOpen(false);
                  onNotifications();
                }}
              >
                <BiBell className="text-lg text-[var(--text-muted)]" />
                Notifications
              </button>
            ) : null}

            <button
              type="button"
              role="menuitem"
              className={ITEM_CLASS}
              onClick={() => {
                onToggleTheme();
                setOpen(false);
              }}
            >
              {theme === "dark" ? (
                <BiSun className="text-lg text-[var(--text-muted)]" />
              ) : (
                <BiMoon className="text-lg text-[var(--text-muted)]" />
              )}
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>

            {onFullscreen ? (
              <button
                type="button"
                role="menuitem"
                className={ITEM_CLASS}
                onClick={() => {
                  onFullscreen();
                  setOpen(false);
                }}
              >
                <BiFullscreen className="text-lg text-[var(--text-muted)]" />
                Fullscreen
              </button>
            ) : null}

            {onLogout ? (
              <button
                type="button"
                role="menuitem"
                className={`${ITEM_CLASS} text-[var(--danger)] hover:bg-[var(--danger-muted)]`}
                disabled={isLoggingOut}
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
              >
                <BiLogOut className="text-lg" />
                {isLoggingOut ? "Logging out…" : "Log out"}
              </button>
            ) : null}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        title={userEmail || userDisplayName}
        aria-label="Account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex max-w-[10.5rem] shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--accent)] px-2 py-1.5 text-sm font-semibold text-[var(--accent-fg)] shadow-[var(--shadow-sm)] transition hover:opacity-95 sm:max-w-[12rem] sm:gap-2 sm:px-3 sm:py-2"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--avatar-inner-bg)] text-xs font-bold text-[var(--avatar-inner-fg)]">
          {userInitial}
        </span>
        <span className="min-w-0 truncate">{firstName}</span>
        <BiChevronDown
          className={`shrink-0 text-base opacity-80 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {menu}
    </>
  );
}
