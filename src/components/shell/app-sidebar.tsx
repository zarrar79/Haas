"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BiChevronDown } from "react-icons/bi";

import { AppBrandMark } from "@/components/shell/app-brand-mark";
import { NavIcon } from "@/components/shell/nav-icon";
import { AnimatedCollapsible } from "@/components/ui/animated-collapsible";
import {
  filterNavSections,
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

export function AppSidebar({
  isPlatformOperator = false,
  isEventOnlyAdmin = false,
}: AppSidebarProps) {
  const pathname = usePathname();
  const { selectedHackathonId } = useSelectedEvent();
  const effectiveHackathonId = useEffectiveHackathonId();
  const workspaceHackathonId = effectiveHackathonId ?? selectedHackathonId;
  const { setMobileNavOpen } = useUiPreferences();
  const { ref: navScrollRef, className: navScrollClass } = useScrollThumbVisible();
  const { openSelectWorkspace } = useSelectWorkspace();
  const workspaceName = useHackathonDisplayName(workspaceHackathonId);

  const sections = useMemo(
    () => filterSections(isPlatformOperator, isEventOnlyAdmin),
    [isPlatformOperator, isEventOnlyAdmin],
  );

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    hackathons: true,
    "event-ctf": true,
    "event-koth": true,
    "event-ad": true,
    system: false,
  });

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
    if (pathname.includes("/ctf")) {
      setOpenGroups((prev) => ({ ...prev, "event-ctf": true }));
    }
    if (pathname.includes("/koth")) {
      setOpenGroups((prev) => ({ ...prev, "event-koth": true }));
    }
    if (pathname.includes("/ad")) {
      setOpenGroups((prev) => ({ ...prev, "event-ad": true }));
    }
  }, [pathname]);

  const isActive = (href?: string) => {
    if (!href) return false;
    if (href === "/home") return pathname === href;
    if (pathname === href) return true;
    // Mode roots (/ctf, /koth, /ad) must not stay active on nested tabs.
    if (/\/(ctf|koth|ad)$/.test(href)) return false;
    return pathname.startsWith(`${href}/`);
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

      <nav
        ref={navScrollRef}
        className={`flex min-h-0 flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto ${navScrollClass}`}
        aria-label="Admin navigation"
      >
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

                return (
                  <div key={item.id} className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenGroups((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      className="flex w-full min-w-0 items-center justify-between rounded-[var(--radius-sm)] px-3 py-2.5 text-left text-[0.9375rem] font-medium leading-snug text-[var(--sidebar-muted)] transition hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-text)]"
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
                        className={`shrink-0 self-center text-sm leading-none transition-transform duration-300 ease-out ${open ? "rotate-180" : "rotate-0"}`}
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
