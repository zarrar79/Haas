"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BiChevronDown } from "react-icons/bi";

import { NavIcon } from "@/components/shell/nav-icon";
import {
  buildCompactHeaderNavItems,
  filterNavSections,
  isEventWorkspaceNavLocked,
  isNavHrefActive,
  isNavItemActive,
  resolveNavHref,
} from "@/components/shell/nav-utils";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import { useSelectWorkspace } from "@/features/events/select-workspace-modal";
import { useEffectiveHackathonId } from "@/features/events/use-effective-hackathon-id";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import { listHackathons } from "@/features/hackathons/hackathon-api";
import { hackathonLabel } from "@/lib/display-name";
import type { NavChild, NavItem } from "@/components/shell/nav-config";

type HackathonOption = { id: string; label: string };

type MenuEntry = NavChild & { section?: string };

function buildMenuEntries(
  item: NavItem,
  hackathonLinks: HackathonOption[],
): MenuEntry[] {
  const entries: MenuEntry[] = [];
  const staticChildren = item.children ?? [];

  if (item.href) {
    entries.push({
      id: `${item.id}-overview`,
      label: "Overview",
      href: item.href,
      icon: item.icon,
    });
  }

  if (item.id === "hackathons") {
    for (const child of staticChildren) {
      entries.push(child);
    }
    if (hackathonLinks.length > 0) {
      entries.push({
        id: "hackathons-all-label",
        label: "All hackathons",
        href: "#",
        icon: "hackathons-list",
        section: "heading",
      });
      for (const h of hackathonLinks) {
        entries.push({
          id: `hackathon-${h.id}`,
          label: h.label,
          href: `/hackathons/${h.id}`,
          icon: "hackathons-list",
        });
      }
    }
    return entries;
  }

  for (const child of staticChildren) {
    entries.push(child);
  }
  return entries;
}

function eventIdFromHref(href: string): string | null {
  const match = href.match(/^\/events\/([^/]+)(?:\/|$)/);
  if (!match) return null;
  const id = match[1];
  if (!id || id === "current") return null;
  return id;
}

/** ~7 menu rows visible before scrolling. */
const DROPDOWN_VISIBLE_ROWS = 7;
const DROPDOWN_ROW_PX = 36;

function filterMenuEntries(entries: MenuEntry[], query: string): MenuEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;

  const filtered: MenuEntry[] = [];
  let pendingHeading: MenuEntry | null = null;
  for (const entry of entries) {
    if (entry.section === "heading") {
      pendingHeading = entry;
      continue;
    }
    if (!entry.label.toLowerCase().includes(q)) continue;
    if (pendingHeading) {
      filtered.push(pendingHeading);
      pendingHeading = null;
    }
    filtered.push(entry);
  }
  return filtered;
}

function NavDropdown({
  item,
  hackathonId,
  pathname,
  hackathonLinks = [],
  onSelectEventId,
}: {
  item: NavItem;
  hackathonId: string | null;
  pathname: string;
  hackathonLinks?: HackathonOption[];
  onSelectEventId?: (id: string | null) => void;
}) {
  const { openSelectWorkspace } = useSelectWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<number | null>(null);
  const active = isNavItemActive(pathname, item, hackathonId);
  const entries = buildMenuEntries(item, hackathonLinks);
  const visibleEntries = useMemo(
    () => filterMenuEntries(entries, query),
    [entries, query],
  );

  const updatePosition = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setMenuPos({ top: rect.bottom + 4, left: rect.left });
  }, []);

  function clearCloseTimer() {
    if (closeTimer.current != null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function openMenu() {
    clearCloseTimer();
    updatePosition();
    setOpen(true);
  }

  function closeMenu() {
    setOpen(false);
    setQuery("");
  }

  function scheduleClose() {
    clearCloseTimer();
    closeTimer.current = window.setTimeout(() => closeMenu(), 180);
  }

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const id = window.setTimeout(() => searchRef.current?.focus(), 0);
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest("[data-header-nav-menu]")
      ) {
        return;
      }
      closeMenu();
    }
    if (open) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const listMaxHeight = DROPDOWN_VISIBLE_ROWS * DROPDOWN_ROW_PX;

  const menu =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            data-header-nav-menu
            className="fixed z-[200] flex w-[min(20rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
            style={{ top: menuPos.top, left: menuPos.left }}
            role="menu"
            onMouseEnter={openMenu}
            onMouseLeave={scheduleClose}
          >
            <div className="shrink-0 border-b border-[var(--border)] p-2">
              <input
                ref={searchRef}
                type="search"
                value={query}
                placeholder="Search…"
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    closeMenu();
                  }
                }}
                onMouseDown={(e) => e.stopPropagation()}
              />
            </div>
            <div
              className="haas-thin-scroll min-h-0 overflow-y-auto p-1.5"
              style={{ maxHeight: listMaxHeight }}
            >
              {visibleEntries.length === 0 ? (
                <p className="px-3 py-3 text-sm text-[var(--text-muted)]">
                  No matches
                </p>
              ) : (
                visibleEntries.map((entry) => {
                  if (entry.section === "heading") {
                    return (
                      <p
                        key={entry.id}
                        className="px-3 py-1.5 text-[0.625rem] font-bold uppercase tracking-[0.1em] text-[var(--text-subtle)]"
                      >
                        {entry.label}
                      </p>
                    );
                  }
                  const href = resolveNavHref(entry.href, hackathonId);
                  const childActive = isNavHrefActive(pathname, href);
                  const locked = isEventWorkspaceNavLocked(
                    entry.href,
                    hackathonId,
                  );
                  if (locked) {
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-[0.8125rem] font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                        onClick={() => {
                          closeMenu();
                          openSelectWorkspace({
                            rawHref: entry.href,
                            label: entry.label,
                          });
                        }}
                      >
                        <NavIcon
                          name={entry.icon}
                          className="text-base opacity-80"
                        />
                        <span className="min-w-0 truncate">{entry.label}</span>
                      </button>
                    );
                  }
                  return (
                    <Link
                      key={entry.id}
                      href={href}
                      role="menuitem"
                      className={`flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-[0.8125rem] font-medium transition ${
                        childActive
                          ? "bg-[var(--accent-muted)] font-semibold text-[var(--accent)]"
                          : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                      }`}
                      onClick={() => {
                        const picked = eventIdFromHref(entry.href);
                        if (picked && onSelectEventId) onSelectEventId(picked);
                        closeMenu();
                      }}
                    >
                      <NavIcon
                        name={entry.icon}
                        className="text-base opacity-80"
                      />
                      <span className="min-w-0 truncate">{entry.label}</span>
                    </Link>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div
        className="relative shrink-0"
        onMouseEnter={openMenu}
        onMouseLeave={scheduleClose}
      >
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          title={item.label}
          onClick={() => {
            updatePosition();
            setOpen((value) => {
              const next = !value;
              if (!next) setQuery("");
              return next;
            });
          }}
          className={`flex max-w-[11rem] items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-[0.75rem] font-semibold transition xl:max-w-[14rem] xl:gap-1.5 xl:px-2.5 xl:text-[0.8125rem] ${
            active || open
              ? "bg-[var(--accent-muted)] text-[var(--accent)]"
              : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
          }`}
        >
          <NavIcon name={item.icon} className="shrink-0 text-base" />
          <span className="min-w-0 truncate">{item.label}</span>
          <BiChevronDown
            className={`shrink-0 text-sm opacity-70 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      </div>
      {menu}
    </>
  );
}

function NavLink({
  item,
  hackathonId,
  pathname,
}: {
  item: NavItem;
  hackathonId: string | null;
  pathname: string;
}) {
  const href = resolveNavHref(item.href!, hackathonId);
  const active = isNavHrefActive(pathname, href);

  return (
    <Link
      href={href}
      className={`flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-[0.75rem] font-semibold transition xl:gap-1.5 xl:px-2.5 xl:text-[0.8125rem] ${
        active
          ? "bg-[var(--accent-muted)] text-[var(--accent)]"
          : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
      }`}
    >
      <NavIcon name={item.icon} className="shrink-0 text-base" />
      <span className="whitespace-nowrap">{item.label}</span>
    </Link>
  );
}

export function HeaderNavMenu() {
  const pathname = usePathname();
  const { isPlatformOperator, isEventOnlyAdmin, isLoading } = useHaasAccess();
  const effectiveHackathonId = useEffectiveHackathonId();
  const { selectedHackathonId, setSelectedHackathonId } = useSelectedEvent();
  const hackathonId = effectiveHackathonId ?? selectedHackathonId;
  const [hackathons, setHackathons] = useState<HackathonOption[]>([]);

  const selectedEventLabel = useMemo(() => {
    if (!hackathonId) return null;
    return hackathons.find((h) => h.id === hackathonId)?.label ?? null;
  }, [hackathonId, hackathons]);

  const items = useMemo(
    () =>
      buildCompactHeaderNavItems(
        filterNavSections(isPlatformOperator, isEventOnlyAdmin),
        {
          hackathonId,
          hackathons,
          selectedEventLabel,
        },
      ),
    [
      isPlatformOperator,
      isEventOnlyAdmin,
      hackathonId,
      hackathons,
      selectedEventLabel,
    ],
  );

  useEffect(() => {
    void (async () => {
      try {
        const { items: rows } = await listHackathons({ show_deleted: "false" });
        setHackathons(
          rows.map((h) => ({
            id: h.id,
            label: hackathonLabel(h),
          })),
        );
      } catch {
        setHackathons([]);
      }
    })();
  }, []);

  if (isLoading) {
    return (
      <div className="hidden min-w-0 flex-1 lg:block">
        <div className="h-9 w-full max-w-md animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-hover)]" />
      </div>
    );
  }

  return (
    <nav
      className="hidden shrink-0 items-center xl:flex"
      aria-label="Primary navigation"
    >
      <div className="flex flex-nowrap items-center justify-center gap-0.5 py-0.5">
        {items.map((item) =>
          item.children?.length ? (
            <NavDropdown
              key={item.id}
              item={item}
              hackathonId={hackathonId}
              pathname={pathname}
              hackathonLinks={item.id === "hackathons" ? hackathons : []}
              onSelectEventId={
                item.id === "header-event" ? setSelectedHackathonId : undefined
              }
            />
          ) : item.href ? (
            <NavLink
              key={item.id}
              item={item}
              hackathonId={hackathonId}
              pathname={pathname}
            />
          ) : null,
        )}
      </div>
    </nav>
  );
}
