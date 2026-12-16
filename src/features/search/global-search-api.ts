import { listChallengeAdmin } from "@/features/challenges/challenge-admin-api";
import { listAllChallenges } from "@/features/challenges/challenge-api";
import { listHackathons } from "@/features/hackathons/hackathon-api";
import { listMachines } from "@/features/ops/ops-api";
import { listQuestionAnswerRows } from "@/features/question-answers/question-answers-api";
import { listAllTeams, listTeams } from "@/features/teams/team-api";
import { listSystemUsers } from "@/features/system/system-api";
import {
  eventUserDetailPath,
  eventUserLabel,
  listEventUsers,
  type EventUser,
} from "@/features/users/users-api";
import { formatPersonName, hackathonLabel } from "@/lib/display-name";

export type GlobalSearchResultType =
  | "challenge"
  | "team"
  | "user"
  | "machine"
  | "question"
  | "event";

export type GlobalSearchResult = {
  id: string;
  type: GlobalSearchResultType;
  title: string;
  subtitle?: string;
  href: string;
};

/** Max events to fan out deep search into (keeps latency bounded). */
const MAX_EVENTS = 24;
/** Per-type cap per event before merge. */
const PER_EVENT_CAP = 4;
/** Global cap per result type after merge. */
const TYPE_CAP = 10;

function looksLikeIp(query: string) {
  return /^[\d.a-fA-F:]+$/.test(query.trim());
}

function sectionHref(
  hackathonId: string | null,
  section: string,
  query: string,
  focusId?: string,
) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (focusId) params.set("focus", focusId);
  const qs = params.toString();
  const suffix = qs ? `?${qs}` : "";
  if (hackathonId) {
    return `/events/${hackathonId}/${section}${suffix}`;
  }
  if (section === "teams") return `/teams${suffix}`;
  if (section === "challenges") return `/challenges${suffix}`;
  if (section === "members") return `/hackathons${suffix}`;
  return `/hackathons${suffix}`;
}

function userHref(hackathonId: string, userId: string, query: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  params.set("focus", userId);
  const qs = params.toString();
  return `${eventUserDetailPath(hackathonId, userId)}${qs ? `?${qs}` : ""}`;
}

function withEventLabel(eventName: string, parts: Array<string | null | undefined>) {
  return [eventName, ...parts.filter(Boolean)].join(" · ");
}

async function searchOneEvent(
  hackathonId: string,
  eventName: string,
  q: string,
  ipLike: boolean,
): Promise<GlobalSearchResult[]> {
  const [challenges, teams, users, machines, questionReport] =
    await Promise.all([
      listChallengeAdmin(hackathonId, { search: q }).catch(() => []),
      listTeams(hackathonId, { search: q, limit: "20" }).catch(() => []),
      listEventUsers(hackathonId, { search: q, limit: "20" }).catch(
        () => [] as EventUser[],
      ),
      listMachines(hackathonId, {
        search: ipLike ? undefined : q,
        ip: ipLike ? q : undefined,
        limit: "20",
      }).catch(() => []),
      listQuestionAnswerRows(hackathonId, {
        search: q,
        docker_ip: ipLike ? q : undefined,
        limit: "20",
      }).catch(() => ({
        items: [] as Awaited<
          ReturnType<typeof listQuestionAnswerRows>
        >["items"],
      })),
    ]);

  const out: GlobalSearchResult[] = [];

  for (const row of challenges.slice(0, PER_EVENT_CAP)) {
    out.push({
      id: `challenge-${hackathonId}-${row.id}`,
      type: "challenge",
      title: row.name || "Challenge",
      subtitle: withEventLabel(eventName, [
        row.category,
        row.difficulty_level,
      ]),
      href: sectionHref(hackathonId, "challenges", q, row.id),
    });
  }

  for (const row of teams.slice(0, PER_EVENT_CAP)) {
    out.push({
      id: `team-${hackathonId}-${row.id}`,
      type: "team",
      title: row.name || "Team",
      subtitle: withEventLabel(eventName, [row.team_code, row.register_as]),
      href: sectionHref(hackathonId, "teams", q, row.id),
    });
  }

  for (const row of users.slice(0, PER_EVENT_CAP)) {
    out.push({
      id: `user-${hackathonId}-${row.id}`,
      type: "user",
      title: eventUserLabel(row),
      subtitle: withEventLabel(eventName, [
        row.email,
        row.username,
        row.organization_name,
      ]),
      href: userHref(hackathonId, row.id, q),
    });
  }

  for (const row of machines.slice(0, PER_EVENT_CAP)) {
    out.push({
      id: `machine-${hackathonId}-${row.id}`,
      type: "machine",
      title: row.machine_name || row.pod_name || "Machine",
      subtitle: withEventLabel(eventName, [
        row.ip_address,
        row.team_name,
        row.challenge_name,
      ]),
      href: sectionHref(hackathonId, "machines", q, row.id),
    });
  }

  for (const row of questionReport.items.slice(0, PER_EVENT_CAP)) {
    out.push({
      id: `question-${hackathonId}-${row.id}`,
      type: "question",
      title: row.question_name || "Question",
      subtitle: withEventLabel(eventName, [
        row.challenge_name,
        row.team_name,
        row.docker_ip,
      ]),
      href: sectionHref(hackathonId, "question-answers", q, row.id),
    });
  }

  return out;
}

function takeByType(
  rows: GlobalSearchResult[],
  type: GlobalSearchResultType,
  cap: number,
) {
  return rows.filter((r) => r.type === type).slice(0, cap);
}

/**
 * Deep search across the platform and all events (not scoped to one picker).
 */
export async function runGlobalSearch(
  query: string,
): Promise<GlobalSearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  const ipLike = looksLikeIp(q);
  const results: GlobalSearchResult[] = [];

  const [hackathonPage, platformTeams, platformChallenges, systemUsers] =
    await Promise.all([
      listHackathons({ show_deleted: "false", search: q }).catch(() => ({
        items: [] as Awaited<ReturnType<typeof listHackathons>>["items"],
      })),
      listAllTeams({ search: q, limit: "15" }).catch(() => []),
      listAllChallenges({ search: q, limit: "15" }).catch(() => []),
      listSystemUsers({ search: q }).catch(() => []),
    ]);

  // Also load a broader event list (not only name matches) so we can fan out.
  const allEventsPage = await listHackathons({ show_deleted: "false" }).catch(
    () => ({ items: [] as Awaited<ReturnType<typeof listHackathons>>["items"] }),
  );

  for (const h of hackathonPage.items.slice(0, TYPE_CAP)) {
    results.push({
      id: `event-${h.id}`,
      type: "event",
      title: hackathonLabel(h, h.id),
      subtitle: [h.city, h.is_active === false ? "inactive" : "active"]
        .filter(Boolean)
        .join(" · "),
      href: `/events/${h.id}/overview`,
    });
  }

  for (const row of platformChallenges.slice(0, 6)) {
    results.push({
      id: `challenge-platform-${row.id}`,
      type: "challenge",
      title: row.name || "Challenge",
      subtitle: row.category || "Platform",
      href: sectionHref(null, "challenges", q, row.id),
    });
  }

  for (const row of platformTeams.slice(0, 6)) {
    results.push({
      id: `team-platform-${row.id}`,
      type: "team",
      title: row.name || "Team",
      subtitle: row.team_code || "Platform",
      href: sectionHref(null, "teams", q, row.id),
    });
  }

  for (const row of systemUsers.slice(0, 6)) {
    results.push({
      id: `user-platform-${row.id}`,
      type: "user",
      title: formatPersonName(row, row.id),
      subtitle: [row.email, row.username, row.user_type]
        .filter(Boolean)
        .join(" · "),
      href: `/system/users?q=${encodeURIComponent(q)}&focus=${row.id}`,
    });
  }

  const events = allEventsPage.items
    .filter((h) => h.is_deleted !== true)
    .slice(0, MAX_EVENTS);

  const eventBatches = await Promise.all(
    events.map((h) =>
      searchOneEvent(h.id, hackathonLabel(h, h.id), q, ipLike).catch(
        () => [] as GlobalSearchResult[],
      ),
    ),
  );

  const eventHits = eventBatches.flat();
  const merged = [
    ...results,
    ...takeByType(eventHits, "challenge", TYPE_CAP),
    ...takeByType(eventHits, "team", TYPE_CAP),
    ...takeByType(eventHits, "user", TYPE_CAP),
    ...takeByType(eventHits, "machine", TYPE_CAP),
    ...takeByType(eventHits, "question", TYPE_CAP),
  ];

  // Dedupe by id (platform + event overlap).
  const seen = new Set<string>();
  return merged.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export const SEARCH_TYPE_LABELS: Record<GlobalSearchResultType, string> = {
  challenge: "Challenge",
  team: "Team",
  user: "User",
  machine: "Machine",
  question: "Question",
  event: "Event",
};
