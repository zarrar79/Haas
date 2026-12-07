import type { NavIconName } from "@/components/shell/nav-icon";

/** A&D lives inside an event workspace: /events/<hackathonId>/ad[/<section>]. */
export type AdEventSectionId =
  | "overview"
  | "pauses"
  | "challenges"
  | "categories"
  | "namespaces"
  | "machines"
  | "services"
  | "flags"
  | "playings"
  | "submissions"
  | "uptime";

export const AD_EVENT_SECTIONS: {
  id: AdEventSectionId;
  label: string;
  icon: NavIconName;
}[] = [
  { id: "overview", label: "Overview", icon: "event-ad" },
  { id: "pauses", label: "Pauses", icon: "event-settings" },
  { id: "challenges", label: "Challenges", icon: "event-challenges" },
  { id: "categories", label: "Service categories", icon: "catalog" },
  { id: "namespaces", label: "Namespaces", icon: "system-groups" },
  { id: "machines", label: "Machines", icon: "event-machines" },
  { id: "services", label: "Services", icon: "system-activity" },
  { id: "flags", label: "Flags", icon: "challenges" },
  { id: "playings", label: "Playings", icon: "event-teams" },
  { id: "submissions", label: "Submissions", icon: "event-scores" },
  { id: "uptime", label: "Uptime", icon: "system-stats" },
];

const AD_EVENT_SECTION_IDS = new Set(
  AD_EVENT_SECTIONS.map((section) => section.id),
);

/** Legacy `/ad/matchups` URLs map onto Playings (matchups live there now). */
const AD_SECTION_ALIASES: Record<string, AdEventSectionId> = {
  matchups: "playings",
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
