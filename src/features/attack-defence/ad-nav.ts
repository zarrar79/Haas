import type { NavIconName } from "@/components/shell/nav-icon";

/** A&D lives inside an event workspace: /events/<hackathonId>/ad[/<section>]. */
export type AdEventSectionId =
  | "overview"
  | "pauses"
  | "challenges"
  | "machines"
  | "categories"
  | "namespaces"
  | "services"
  | "flags"
  | "submissions"
  | "adjustments"
  | "uptime";

export const AD_EVENT_SECTIONS: {
  id: AdEventSectionId;
  label: string;
  icon: NavIconName;
}[] = [
  { id: "overview", label: "Overview", icon: "event-ad" },
  { id: "pauses", label: "Pauses", icon: "event-settings" },
  { id: "challenges", label: "Challenges", icon: "event-challenges" },
  { id: "machines", label: "Machines", icon: "event-machines" },
  { id: "categories", label: "Service categories", icon: "catalog" },
  { id: "namespaces", label: "Namespaces", icon: "system-groups" },
  { id: "services", label: "Services", icon: "system-activity" },
  { id: "flags", label: "Flags", icon: "challenges" },
  { id: "submissions", label: "Submissions", icon: "event-scores" },
  { id: "adjustments", label: "Team score", icon: "event-scores" },
  { id: "uptime", label: "Uptime", icon: "system-stats" },
];

const AD_EVENT_SECTION_IDS = new Set(
  AD_EVENT_SECTIONS.map((section) => section.id),
);

/** Legacy section URLs → Challenges (team assignment lives there now). */
const AD_SECTION_ALIASES: Record<string, AdEventSectionId> = {
  matchups: "challenges",
  playings: "challenges",
};

export function adSectionFromSegment(
  segment: string | null | undefined,
): AdEventSectionId | null {
  if (!segment) return "overview";
  if (segment in AD_SECTION_ALIASES) return AD_SECTION_ALIASES[segment];
  return AD_EVENT_SECTION_IDS.has(segment as AdEventSectionId)
    ? (segment as AdEventSectionId)
    : null;
}

/** `hackathonId` may be "current" (nav config placeholder). */
export function buildAdEventSectionHref(
  hackathonId: string,
  sectionId: AdEventSectionId,
) {
  const base = `/events/${hackathonId}/ad`;
  return sectionId === "overview" ? base : `${base}/${sectionId}`;
}
