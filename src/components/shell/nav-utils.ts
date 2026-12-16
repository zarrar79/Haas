import {
  ADMIN_NAV_SECTIONS,
  type NavChild,
  type NavItem,
  type NavSection,
} from "@/components/shell/nav-config";

export const EVENT_ONLY_HIDDEN_IDS = new Set(["challenges", "teams"]);

export function filterNavSections(
  operator: boolean,
  eventOnlyAdmin: boolean,
): NavSection[] {
  return ADMIN_NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items
      .filter((item) => {
        if (item.platformOnly && !operator) return false;
        if (eventOnlyAdmin && EVENT_ONLY_HIDDEN_IDS.has(item.id)) return false;
        return true;
      })
      .map((item) => ({
        ...item,
        children: item.children?.filter(
          (child) => !child.platformOnly || operator,
        ),
      })),
  })).filter((section) => section.items.length > 0);
}

/** Filter sidebar sections/items/children by a free-text query (label match). */
export function filterNavSectionsByQuery(
  sections: NavSection[],
  query: string,
): NavSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;

  return sections
    .map((section) => {
      const sectionHit = section.title.toLowerCase().includes(q);
      const items = section.items
        .map((item) => {
          const itemHit = item.label.toLowerCase().includes(q);
          const children =
            item.children?.filter((child) =>
              child.label.toLowerCase().includes(q),
            ) ?? [];
          if (sectionHit || itemHit) {
            return item;
          }
          if (children.length) {
            return { ...item, children };
          }
          return null;
        })
        .filter((item): item is NavItem => item !== null);

      if (!items.length) return null;
      return { ...section, items };
    })
    .filter((section): section is NavSection => section !== null);
}

export function flattenNavItems(sections: NavSection[]): NavItem[] {
  return sections.flatMap((section) => section.items);
}

const PLATFORM_HEADER_IDS = [
  "hackathons",
  "challenges",
  "teams",
  "users",
  "catalog",
] as const;

export type CompactHeaderNavOptions = {
  hackathonId?: string | null;
  /** All events — shown under Event when none is selected. */
  hackathons?: Array<{ id: string; label: string }>;
  /** Label for the selected event tab (when hackathonId is set). */
  selectedEventLabel?: string | null;
};

function buildEventWorkspaceChildren(sections: NavSection[]): NavChild[] {
  const eventSection = sections.find((s) => s.id === "event");
  const eventChildren: NavChild[] = [];
  for (const item of eventSection?.items ?? []) {
    if (item.children?.length) {
      eventChildren.push({
        id: `${item.id}-heading`,
        label: item.label,
        href: "#",
        icon: item.icon,
        section: "heading",
      });
      for (const child of item.children) {
        eventChildren.push(child);
      }
      continue;
    }
    if (!item.href) continue;
    eventChildren.push({
      id: item.id,
      label: item.label,
      href: item.href,
      icon: item.icon,
    });
  }
  return eventChildren;
}

/**
 * Collapse full admin nav into 4 header tabs when the sidebar is hidden:
 * Dashboard · Platform · Event · System
 *
 * Event tab: list all events until one is selected, then that event's workspace.
 */
export function buildCompactHeaderNavItems(
  sections: NavSection[],
  options: CompactHeaderNavOptions = {},
): NavItem[] {
  const {
    hackathonId = null,
    hackathons = [],
    selectedEventLabel = null,
  } = options;
  const flat = flattenNavItems(sections);
  const byId = new Map(flat.map((item) => [item.id, item]));
  const tabs: NavItem[] = [];

  const home = byId.get("home");
  if (home?.href) {
    tabs.push({
      id: "header-dashboard",
      label: "Dashboard",
      href: home.href,
      icon: home.icon,
    });
  }

  const platformChildren: NavChild[] = [];
  for (const id of PLATFORM_HEADER_IDS) {
    const item = byId.get(id);
    if (!item?.href) continue;
    platformChildren.push({
      id: item.id,
      label: item.label,
      href: item.href,
      icon: item.icon,
      platformOnly: item.platformOnly,
    });
  }
  if (platformChildren.length) {
    tabs.push({
      id: "header-platform",
      label: "Platform",
      icon: "hackathons",
      children: platformChildren,
    });
  }

  if (hackathonId) {
    // Selected event: show every workspace tab for that event first.
    const workspaceChildren = buildEventWorkspaceChildren(sections);
    const eventChildren: NavChild[] = [
      {
        id: "header-event-workspace-heading",
        label: selectedEventLabel?.trim()
          ? `${selectedEventLabel.trim()} workspace`
          : "Workspace",
        href: "#",
        icon: "event",
        section: "heading",
      },
      ...workspaceChildren,
      {
        id: "header-event-switch-heading",
        label: "Switch event",
        href: "#",
        icon: "hackathons",
        section: "heading",
      },
      ...hackathons.map((h) => ({
        id: `header-event-switch-${h.id}`,
        label: h.id === hackathonId ? `${h.label} (current)` : h.label,
        href: `/events/${h.id}`,
        icon: "event-hackathon" as const,
      })),
    ];
    tabs.push({
      id: "header-event",
      label: selectedEventLabel?.trim() || "Event",
      icon: "event",
      children: eventChildren,
    });
  } else if (hackathons.length) {
    tabs.push({
      id: "header-event",
      label: "Event",
      icon: "event",
      children: [
        {
          id: "header-event-pick-heading",
          label: "All events",
          href: "#",
          icon: "hackathons",
          section: "heading",
        },
        ...hackathons.map((h) => ({
          id: `header-event-pick-${h.id}`,
          label: h.label,
          href: `/events/${h.id}`,
          icon: "event-hackathon" as const,
        })),
      ],
    });
  } else {
    tabs.push({
      id: "header-event",
      label: "Event",
      icon: "event",
      children: [
        {
          id: "header-event-empty",
          label: "No events yet",
          href: "/hackathons",
          icon: "hackathons",
        },
      ],
    });
  }

  const system = byId.get("system");
  if (system?.children?.length) {
    tabs.push({
      id: "header-system",
      label: "System",
      icon: "system",
      children: system.children,
    });
  }

  return tabs;
}

export function resolveNavHref(href: string, hackathonId: string | null) {
  if (!href.includes("/events/current")) return href;
  return hackathonId
    ? href.replace("/events/current", `/events/${hackathonId}`)
    : href;
}

export const EVENT_WORKSPACE_PICKER_HINT =
  "Select an event workspace first. Use the Event picker in the header, or open Hackathons and click Enter workspace on an event.";

/** Short label for locked nav tooltips. */
export const EVENT_WORKSPACE_PICKER_HINT_SHORT =
  "Select an event in the header to unlock.";

export const EVENT_WORKSPACE_LOCKED_HINT = {
  title: "Select an event workspace",
  description:
    "Event workspace tabs stay locked until you choose which hackathon to work in.",
  steps: [
    "Use the Event picker in the header bar, or",
    "Open Hackathons and click Enter workspace on an event.",
  ],
} as const;

export function isEventWorkspaceNavHref(href: string) {
  return href.includes("/events/current");
}

export function isEventWorkspaceNavLocked(
  href: string,
  hackathonId: string | null,
) {
  return isEventWorkspaceNavHref(href) && !hackathonId;
}

/** Section segment after /events/current, or null for overview. */
export function eventWorkspaceSectionFromHref(href: string): string | null {
  if (!href.includes("/events/current")) return null;
  if (href === "/events/current" || href.endsWith("/events/current/")) {
    return null;
  }
  const suffix = href.replace(/^\/events\/current\/?/, "");
  return suffix || null;
}

export function buildEventWorkspacePath(
  hackathonId: string,
  rawHref: string,
): string {
  const section = eventWorkspaceSectionFromHref(rawHref);
  return section
    ? `/events/${hackathonId}/${section}`
    : `/events/${hackathonId}`;
}

/** Navigate to workspace overview, or keep the current event section. */
export function resolveEventWorkspaceNavigation(
  pathname: string,
  hackathonId: string,
): string {
  const sectionMatch = pathname.match(/^\/events\/(?:current|[^/]+)\/(.+)$/);
  if (sectionMatch?.[1]) {
    let section = sectionMatch[1];
    // Record ids belong to the previous hackathon: a KOTH session or user
    // detail would 404 under the new one, so land on that section's list.
    const koth = section.match(/^koth\/([^/]+)/);
    if (koth && !["schedule", "leaderboard"].includes(koth[1])) {
      section = "koth";
    } else if (/^users\/[^/]+/.test(section)) {
      section = "members";
    }
    return `/events/${hackathonId}/${section}`;
  }
  return `/events/${hackathonId}`;
}

export function splitNavHref(href: string): { path: string; hash: string | null } {
  const hashIndex = href.indexOf("#");
  if (hashIndex < 0) return { path: href, hash: null };
  return {
    path: href.slice(0, hashIndex) || "/",
    hash: href.slice(hashIndex + 1) || null,
  };
}

export function isNavHrefActive(
  pathname: string,
  href?: string,
  currentHash?: string | null,
) {
  if (!href) return false;
  const { path, hash } = splitNavHref(href);
  if (path === "/home") return pathname === path && !hash;
  if (pathname === path) {
    if (hash) {
      const normalized = (currentHash || "").replace(/^#/, "");
      return normalized === hash;
    }
    // Bare path match: active when there is no hash (or hash not used).
    return !currentHash || currentHash === "#" || currentHash === "";
  }
  // Mode roots (/ctf, /koth, /ad) should not stay active on nested tabs.
  if (/\/(ctf|koth|ad)$/.test(path)) return false;
  // Event overview (/events/:id) should not stay active on nested workspace tabs.
  if (/^\/events\/[^/]+$/.test(path)) return false;
  return pathname.startsWith(`${path}/`);
}

export function isNavItemActive(
  pathname: string,
  item: NavItem,
  hackathonId: string | null,
  currentHash?: string | null,
) {
  if (
    item.href &&
    isNavHrefActive(
      pathname,
      resolveNavHref(item.href, hackathonId),
      currentHash,
    )
  ) {
    return true;
  }
  return (
    item.children?.some((child) => {
      if (!child.href || child.href === "#" || child.section === "heading") {
        return false;
      }
      const resolved = resolveNavHref(child.href, hackathonId);
      const { path } = splitNavHref(resolved);
      // Parent stays active on any child path (hash subtabs share one route).
      if (pathname === path || pathname.startsWith(`${path}/`)) return true;
      return isNavHrefActive(pathname, resolved, currentHash);
    }) ?? false
  );
}
