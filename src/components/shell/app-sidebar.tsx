"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BiChevronDown, BiSearch } from "react-icons/bi";

import { AppBrandMark } from "@/components/shell/app-brand-mark";
import { NavIcon } from "@/components/shell/nav-icon";
import { AnimatedCollapsible } from "@/components/ui/animated-collapsible";
import {
  filterNavSections,
  filterNavSectionsByQuery,
  resolveNavHref,
} from "@/components/shell/nav-utils";
import { WorkspaceNavLink } from "@/components/shell/workspace-nav-link";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import {
  useHackathonDisplayName,
  useSelectWorkspace,
} from "@/features/events/select-workspace-modal";
import { useEffectiveHackathonId } from "@/features/events/use-effective-hackathon-id";
import { useScrollThumbVisible } from "@/lib/use-scroll-thumb-visible";
import { useUiPreferences } from "@/theme/ui-preferences";

type AppSidebarProps = {
  isPlatformOperator?: boolean;
  isEventOnlyAdmin?: boolean;
};

type NavItem = import("@/components/shell/nav-config").NavItem;

function filterSections(operator: boolean, eventOnlyAdmin: boolean) {
  return filterNavSections(operator, eventOnlyAdmin);
}

function resolveHref(href: string, id: string | null) {
  return resolveNavHref(href, id);
}

/** After expand animation settles, nudge scroll so subtabs aren't clipped. */
function scrollNavGroupSubtabsIntoView(groupId: string) {
  window.setTimeout(() => {
    const group = document.querySelector(`[data-nav-group="${groupId}"]`);
    if (!group) return;
    group.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const links = group.querySelectorAll("a");
    const last = links[links.length - 1];
    last?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, 380);
}

export function AppSidebar({
  isPlatformOperator = false,
  isEventOnlyAdmin = false,
}: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { selectedHackathonId } = useSelectedEvent();
  const effectiveHackathonId = useEffectiveHackathonId();
  const workspaceHackathonId = effectiveHackathonId ?? selectedHackathonId;
  const { setMobileNavOpen } = useUiPreferences();
  const { ref: navScrollRef, className: navScrollClass } = useScrollThumbVisible();
  const { openSelectWorkspace } = useSelectWorkspace();
  const workspaceName = useHackathonDisplayName(workspaceHackathonId);

  const [navQuery, setNavQuery] = useState("");

  const allSections = useMemo(
    () => filterSections(isPlatformOperator, isEventOnlyAdmin),
    [isPlatformOperator, isEventOnlyAdmin],
  );

  const sections = useMemo(
    () => filterNavSectionsByQuery(allSections, navQuery),
    [allSections, navQuery],
  );

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    "event-ctf": true,
    "event-koth": true,
    "event-ad": true,
    "event-settings": false,
    system: false,
  });
  const [currentHash, setCurrentHash] = useState("");

  useEffect(() => {
    const syncHash = () => setCurrentHash(window.location.hash);
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [pathname]);

  // While searching, expand every group that still has visible children.
  useEffect(() => {
    const q = navQuery.trim();
    if (!q) return;
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const section of sections) {
        for (const item of section.items) {
          if (item.children?.length) next[item.id] = true;
        }
      }
      return next;
    });
  }, [navQuery, sections]);

  // Selecting a hackathon (event) expands its workspace: CTF, KOTH and A&D.
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  if (workspaceHackathonId && workspaceHackathonId !== expandedFor) {
    setExpandedFor(workspaceHackathonId);
    setOpenGroups((prev) => ({
      ...prev,
      "event-ctf": true,
      "event-koth": true,
      "event-ad": true,
    }));
  }

  const pickWorkspace = () =>
    openSelectWorkspace({ rawHref: "/events/current", label: "Overview" });

  useEffect(() => {
    // Keep the active mode umbrella expanded while browsing its tabs.
    const next: Record<string, boolean> = {};
    if (pathname.includes("/ctf")) next["event-ctf"] = true;
    if (pathname.includes("/koth")) next["event-koth"] = true;
    if (pathname.includes("/ad")) next["event-ad"] = true;
    if (pathname.includes("/settings")) next["event-settings"] = true;
    if (pathname.includes("/system")) next.system = true;
    if (!Object.keys(next).length) return;
    setOpenGroups((prev) => ({ ...prev, ...next }));
  }, [pathname]);

  // When a route opens an expandable group, slide its subtabs into view.
  const routeGroupId = useMemo(() => {
    if (pathname.includes("/settings")) return "event-settings";
    if (pathname.includes("/system")) return "system";
    if (pathname.includes("/ctf")) return "event-ctf";
    if (pathname.includes("/koth")) return "event-koth";
    if (pathname.includes("/ad")) return "event-ad";
    return null;
  }, [pathname]);
  const routeGroupOpen = routeGroupId
    ? Boolean(openGroups[routeGroupId])
    : false;

  useEffect(() => {
    if (!routeGroupId || !routeGroupOpen) return;
    scrollNavGroupSubtabsIntoView(routeGroupId);
  }, [pathname, routeGroupId, routeGroupOpen]);

  const isActive = (href?: string) => {
    if (!href) return false;
    const hashIndex = href.indexOf("#");
    const path = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
    const hash = hashIndex >= 0 ? href.slice(hashIndex + 1) : null;
    if (path === "/home") return pathname === path;
    if (pathname === path) {
      if (hash) return currentHash.replace(/^#/, "") === hash;
      return !currentHash || currentHash === "#";
    }
    // Mode roots (/ctf, /koth, /ad) must not stay active on nested tabs.
    if (/\/(ctf|koth|ad)$/.test(path)) return false;
    // Event overview (/events/:id) must not stay active on nested workspace tabs.
    if (/^\/events\/[^/]+$/.test(path)) return false;
    return pathname.startsWith(`${path}/`);
  };

  function renderLink(item: NavItem, href: string, rawHref: string, isChild = false) {
    return (
      <WorkspaceNavLink
        key={`${item.id}-${rawHref}`}
        href={rawHref}
        label={item.label}
        icon={item.icon}
        hackathonId={workspaceHackathonId}
        active={isActive(href)}
        isChild={isChild}
        sidebar
        onNavigate={() => setMobileNavOpen(false)}
      />
    );
  }

  function isGroupActive(item: NavItem) {
    return (
      item.children?.some((child) => {
        if (!child.href || child.href === "#" || child.section === "heading") {
          return false;
        }
        return isActive(resolveHref(child.href, workspaceHackathonId));
      }) ?? false
    );
  }

  /** Shared expand/collapse for every sidebar umbrella (CTF, KOTH, A&D, Settings, System). */
  function toggleNavGroup(item: NavItem) {
    const currentlyOpen = Boolean(openGroups[item.id]);
    const willOpen = !currentlyOpen;
    setOpenGroups((prev) => ({ ...prev, [item.id]: willOpen }));

    if (!willOpen) return;

    scrollNavGroupSubtabsIntoView(item.id);

    // Settings opens its first section when expanded; other groups only reveal subtabs.
    if (item.id !== "event-settings") return;
    const first = item.children?.[0];
    if (!first?.href) return;
    if (workspaceHackathonId) {
      router.push(resolveHref(first.href, workspaceHackathonId));
    } else {
      openSelectWorkspace({ rawHref: first.href, label: first.label });
    }
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden px-3 pb-6 pt-0 sm:px-[var(--shell-padding-x)]">
      <Link
        href="/home"
        onClick={() => setMobileNavOpen(false)}
        className="mb-3 flex h-[var(--header-height)] w-full shrink-0 items-center gap-2.5"
        aria-label="Cyber Range Digiinn360 home"
      >
        <AppBrandMark size={40} />
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[1rem] font-extrabold tracking-[0.01em] text-[var(--sidebar-accent)] sm:text-[1.0625rem]">
            Cyber Range
          </span>
          <span className="mt-0.5 text-[0.7rem] font-bold tracking-[0.04em] text-[var(--sidebar-section)] sm:text-[0.75rem]">
            Digiinn360
          </span>
        </span>
      </Link>

      <label className="relative mb-3 block w-full shrink-0">
        <span className="sr-only">Search navigation</span>
        <BiSearch
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[1rem] text-[var(--sidebar-muted)]"
          aria-hidden
        />
        <input
          type="search"
          value={navQuery}
          onChange={(e) => setNavQuery(e.target.value)}
          placeholder="Search tabs…"
          autoComplete="off"
          className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--sidebar-bg)] py-2 pl-9 pr-3 text-[0.8125rem] text-[var(--sidebar-text)] outline-none placeholder:text-[var(--sidebar-muted)] focus:border-[var(--sidebar-accent)]"
        />
      </label>

      <nav
        ref={navScrollRef}
        className={`flex min-h-0 flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto ${navScrollClass}`}
        aria-label="Admin navigation"
      >
        {!sections.length ? (
          <p className="px-3 text-[0.8125rem] text-[var(--sidebar-muted)]">
            No tabs match “{navQuery.trim()}”.
          </p>
        ) : null}
        {sections.map((section) => (
          <div key={section.id}>
            <p className="mb-3 pl-3 text-[0.7rem] font-bold uppercase tracking-[0.12em] text-[var(--sidebar-section)]">
              {section.title}
            </p>
            {section.id === "event" ? (
              <button
                type="button"
                onClick={pickWorkspace}
                title={
                  workspaceHackathonId
                    ? "Switch to another hackathon"
                    : "Select a hackathon to open its workspace"
                }
                className="mb-2 flex w-full min-w-0 items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2 text-left text-[0.8125rem] transition hover:bg-[var(--sidebar-hover-bg)]"
              >
                <span
                  className={`min-w-0 flex-1 truncate ${
                    workspaceHackathonId
                      ? "font-semibold text-[var(--sidebar-text)]"
                      : "text-[var(--sidebar-muted)]"
                  }`}
                >
                  {workspaceHackathonId
                    ? workspaceName || "Selected hackathon"
                    : "Select a hackathon…"}
                </span>
                <span className="shrink-0 text-[0.7rem] font-semibold text-[var(--sidebar-accent)]">
                  {workspaceHackathonId ? "Change" : "Select"}
                </span>
              </button>
            ) : null}
            {section.id === "event" && !workspaceHackathonId ? null : (
            <div className="flex min-w-0 flex-col gap-1">
              {section.items.map((item) => {
                const hasChildren = Boolean(item.children?.length);
                const open = openGroups[item.id] ?? false;

                if (!hasChildren && item.href) {
                  const rawHref = item.href;
                  const href = resolveHref(rawHref, workspaceHackathonId);
                  return renderLink(item, href, rawHref);
                }

                const groupActive = isGroupActive(item);

                return (
                  <div
                    key={item.id}
                    data-nav-group={item.id}
                    className="flex flex-col gap-0.5"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleNavGroup(item)}
                      className={`flex w-full min-w-0 items-center justify-between rounded-[var(--radius-sm)] px-3 py-2.5 text-left text-[0.9375rem] font-medium leading-snug transition ${
                        groupActive || open
                          ? "text-[var(--sidebar-text)]"
                          : "text-[var(--sidebar-muted)]"
                      } hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-text)]`}
                      title={item.label}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-3">
                        <NavIcon
                          name={item.icon}
                          className="shrink-0 text-[1.15rem] leading-none"
                        />
                        <span className="min-w-0 flex-1 truncate leading-snug">
                          {item.label}
                        </span>
                      </span>
                      <BiChevronDown
                        className={`shrink-0 self-center text-sm leading-none transition-transform duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "rotate-180" : "rotate-0"}`}
                        aria-hidden
                      />
                    </button>
                    <AnimatedCollapsible open={open}>
                      <div className="flex min-w-0 flex-col gap-0.5 pb-1 pt-0.5">
                        {item.children?.map((child) => {
                          const rawHref = child.href;
                          const href = resolveHref(
                            rawHref,
                            workspaceHackathonId,
                          );
                          return renderLink(
                            { ...child, icon: child.icon },
                            href,
                            rawHref,
                            true,
                          );
                        })}
                      </div>
                    </AnimatedCollapsible>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        ))}
      </nav>
    </div>
  );
}
