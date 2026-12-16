"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyableText } from "@/components/ui/copyable-text";
import { DataTable } from "@/components/ui/data-table";
import { FormSelect } from "@/components/ui/form-fields";
import { ModalShell } from "@/components/ui/modal-shell";
import {
  ListPageStat,
  ListPageStats,
  ListPageStatsDot,
} from "@/components/ui/list-page-stats";
import { PageLoader } from "@/components/ui/loader";
import { PageHeader } from "@/components/ui/page-header";
import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import {
  FilterSelect,
  FilterTextField,
  StickyToolbar,
} from "@/components/ui/sticky-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import { TextField } from "@/components/ui/text-field";
import { usePlatformDialog } from "@/components/ui/platform-dialog-provider";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import {
  computeEventEndDatetime,
  durationToSeconds,
  formatDurationLabel,
} from "@/features/attack-defence/ad-timing";
import {
  ChallengeDeployDialog,
  ChallengeDeployProgressModal,
  ChallengeDetailPanel,
  CategoryDetailPanel,
  MachineDetailPanel,
  NamespacePicker,
  PauseDetailPanel,
  ServiceDetailPanel,
  eventInstances,
  hasLiveInstance,
} from "@/features/attack-defence/ad-detail-panels";
import { AdEventRulesFields } from "@/features/attack-defence/ad-event-rules-fields";
import { AdScoreAdjustmentsView } from "@/features/attack-defence/ad-score-adjustments-view";
import { type AdEventSectionId } from "@/features/attack-defence/ad-nav";
import {
  adEventLifecycle,
  cleanAdFlagPrefix,
  createAdPause,
  createAdNamespace,
  createAdPlaying,
  createAdPlayingTeam,
  createAdService,
  createAdServiceCategory,
  deleteAdNamespace,
  deleteAdPause,
  deleteAdPlayingTeam,
  deleteAdService,
  deleteAdServiceCategory,
  getAdEvent,
  listAdChallenges,
  listAdEvents,
  listAdFlagSubmissions,
  listAdFlagsPage,
  listAdMachines,
  listAdNamespaces,
  listAdPauses,
  listAdPlayingTeams,
  listAdPlayings,
  listAdRounds,
  listAdServiceCategories,
  listAdServices,
  listAdUptimeFinals,
  getAdMachine,
  spawnAdChallenge,
  spawnAdMachine,
  activateAdMachine,
  deactivateAdMachine,
  stopAdChallenge,
  stopAdMachine,
  updateAdChallenge,
  updateAdEvent,
  updateAdNamespace,
  type AdChallenge,
  type AdEvent,
  type AdEventRules,
  type AdFlag,
  type AdFlagSubmission,
  type AdMachine,
  type AdNamespace,
  type AdPause,
  type AdPlaying,
  type AdPlayingTeam,
  type AdService,
  type AdServiceCategory,
  type AdUptimeFinal,
} from "@/features/attack-defence/attack-defence-api";
import {
  listPlatformTeams,
  type EventTeam,
} from "@/features/teams/team-api";
import { redirectIfUnauthorized } from "@/lib/client-api";
import { formatDate } from "@/lib/format";

type DetailState =
  | { kind: "challenge"; row: AdChallenge | null }
  | { kind: "category"; row: AdServiceCategory }
  | { kind: "machine"; row: AdMachine | null }
  | { kind: "service"; row: AdService }
  | { kind: "pause"; row: AdPause }
  | null;

type TabId = AdEventSectionId;

const EMPTY_FILTERS = {
  q: "",
  type: "",
  status: "",
  challenge: "",
  category: "",
  protocol: "",
  tier: "",
  active: "",
  captured: "",
  valid: "",
  slot: "",
  round: "",
  team: "",
  open: "",
  yaml: "",
  machine: "",
};

type TabFilters = typeof EMPTY_FILTERS;

function matchesQuery(haystack: string, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return haystack.toLowerCase().includes(needle);
}

function uniqueSorted(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(values.map((v) => (v || "").trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));
}

function toDatetimeLocal(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(value: string): string | null {
  if (!value.trim()) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

type Props = {
  eventId: string;
  /** Owning event workspace — teams and links are scoped to it. */
  hackathonId: string;
  initialSection?: AdEventSectionId;
};

/** What flags planted with the prefix being edited will look like. */
function adFlagPreview(input: string, event: AdEvent | null): string {
  const own = cleanAdFlagPrefix(input);
  if (own) return `${own}{a1b2c3…}`;
  // Blank: the saved event shows its inherited prefix only while it inherits.
  if (event && !(event.flag_prefix ?? "").trim() && event.effective_flag_prefix) {
    return `${event.effective_flag_prefix}{a1b2c3…}`;
  }
  return "Event flag format {a1b2c3…}";
}
export function AdEventDetailView({
  eventId,
  hackathonId,
  initialSection = "overview",
}: Props) {
  const router = useRouter();
  const { prompt, confirm } = usePlatformDialog();
  const { isPlatformOperator } = useHaasAccess();
  const canWrite = isPlatformOperator;

  const [tab, setTab] = useState<TabId>(initialSection);

  useEffect(() => {
    setTab(initialSection);
  }, [initialSection]);
  const [event, setEvent] = useState<AdEvent | null>(null);
  const [pauses, setPauses] = useState<AdPause[]>([]);
  const [challenges, setChallenges] = useState<AdChallenge[]>([]);
  const [categories, setCategories] = useState<AdServiceCategory[]>([]);
  const [namespaces, setNamespaces] = useState<AdNamespace[]>([]);
  const [machines, setMachines] = useState<AdMachine[]>([]);
  const [services, setServices] = useState<AdService[]>([]);
  const [flags, setFlags] = useState<AdFlag[]>([]);
  const [flagsPage, setFlagsPage] = useState(1);
  const [flagsPageSize, setFlagsPageSize] = useState(20);
  const [flagsTotal, setFlagsTotal] = useState(0);
  const [flagsLoading, setFlagsLoading] = useState(false);
  const [playings, setPlayings] = useState<AdPlaying[]>([]);
  const [playingTeams, setPlayingTeams] = useState<AdPlayingTeam[]>([]);
  const [platformTeams, setPlatformTeams] = useState<EventTeam[]>([]);
  const [submissions, setSubmissions] = useState<AdFlagSubmission[]>([]);
  const [uptime, setUptime] = useState<AdUptimeFinal[]>([]);
  const [rounds, setRounds] = useState<{ id: string; round_number: number }[]>(
    [],
  );

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [globalNamespace, setGlobalNamespace] = useState("");
  const [namespaceOptions, setNamespaceOptions] = useState<string[]>([]);
  const [totalRounds, setTotalRounds] = useState(10);
  const [roundDurationSec, setRoundDurationSec] = useState(720);
  const [rules, setRules] = useState<AdEventRules | null>(null);
  const [flagPrefix, setFlagPrefix] = useState("");
  const [startDatetime, setStartDatetime] = useState("");
  const [status, setStatus] = useState("draft");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailState>(null);
  const [filters, setFilters] = useState<TabFilters>(EMPTY_FILTERS);
  const [yamlViewer, setYamlViewer] = useState<{
    title: string;
    content: string;
  } | null>(null);
  const [readinessWarnings, setReadinessWarnings] = useState<string[]>([]);
  /** Blocking deploy/stop progress (machines tab, challenge "Stop all"). */
  const [deployProgress, setDeployProgress] = useState<{
    challengeName: string;
    teamName: string;
    mode: "deploy" | "stop";
  } | null>(null);
  /** Challenge a new instance is being deployed for (deploy dialog). */
  const [deployChallenge, setDeployChallenge] = useState<AdChallenge | null>(null);
  /** Challenge waiting for a playing-team assignment (assign dialog). */
  const [assignChallenge, setAssignChallenge] = useState<AdChallenge | null>(
    null,
  );
  const [assignTeamIds, setAssignTeamIds] = useState<Set<string>>(
    () => new Set(),
  );
  /** Challenge id whose team ↔ IP map is open (looked up live from `challenges`). */
  const [ipOverviewChallengeId, setIpOverviewChallengeId] = useState<
    string | null
  >(null);
  const [ipOverviewSearch, setIpOverviewSearch] = useState("");
  const ipOverviewChallenge = ipOverviewChallengeId
    ? challenges.find((c) => c.id === ipOverviewChallengeId) || null
    : null;

  const setFilter = useCallback(
    <K extends keyof TabFilters>(key: K, value: TabFilters[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
      setFlagsPage(1);
    },
    [],
  );

  const clearFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    setFlagsPage(1);
  }, []);

  const hasActiveFilters = useMemo(
    () => Object.values(filters).some((v) => v.trim() !== ""),
    [filters],
  );

  useEffect(() => {
    setFilters(EMPTY_FILTERS);
    setFlagsPage(1);
  }, [tab]);

  const refreshNamespaceOptions = useCallback(async () => {
    const [nsRows, eventRows, runningRows] = await Promise.all([
      listAdNamespaces({ is_active: "true" }),
      listAdEvents({ is_active: "true" }),
      listAdEvents({ status: "running", is_active: "true" }),
    ]);
    const names = new Set<string>();
    for (const ns of nsRows) {
      if (ns.name?.trim()) names.add(ns.name.trim());
    }
    for (const ev of [...runningRows, ...eventRows]) {
      const n = (ev.global_namespace || "").trim();
      if (n) names.add(n);
    }
    setNamespaceOptions(Array.from(names).sort((a, b) => a.localeCompare(b)));
  }, []);

  const loadRoster = useCallback(async () => {
    const [ps, chs, teams] = await Promise.all([
      listAdPlayings({ event: eventId }),
      listAdChallenges(),
      // Only this event's teams can play its A&D.
      listPlatformTeams({ is_active: "true", hackathon: hackathonId }),
    ]);
    setPlayings(ps);
    setChallenges(chs);
    setPlatformTeams(teams);
    const teamLists = await Promise.all(
      ps.map((p) => listAdPlayingTeams({ ad_playing: p.id })),
    );
    setPlayingTeams(teamLists.flat());
  }, [eventId, hackathonId]);

  const loadCore = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [ev, pauseRows] = await Promise.all([
        getAdEvent(eventId),
        listAdPauses(eventId),
      ]);
      setEvent(ev);
      setPauses(pauseRows);
      setName(ev.name);
      setDescription(ev.description || "");
      setGlobalNamespace(ev.global_namespace || "");
      setTotalRounds(ev.total_rounds);
      setRoundDurationSec(ev.round_duration_sec);
      setRules(ev.rules ?? null);
      setFlagPrefix(ev.flag_prefix ?? "");
      await refreshNamespaceOptions();
      await loadRoster();
      setStartDatetime(toDatetimeLocal(ev.start_datetime));
      setStatus(String(ev.status));
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Failed to load event");
    } finally {
      setIsLoading(false);
    }
  }, [eventId, router, refreshNamespaceOptions, loadRoster]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const loadTab = useCallback(async () => {
    setError(null);
    try {
      if (tab === "challenges") {
        const [chs, cats, ms] = await Promise.all([
          listAdChallenges(),
          listAdServiceCategories(),
          // Needed for per-instance credentials on the challenges table.
          listAdMachines({ event: eventId, is_active: "all" }),
        ]);
        setChallenges(chs);
        setCategories(cats);
        setMachines(ms);
        // Playing ↔ team ↔ challenge assignments for the Team column.
        await loadRoster();
      } else if (tab === "machines") {
        const [ms, chs] = await Promise.all([
          // This event's instances; include inactive so Deactivate history
          // can be reviewed via filter.
          listAdMachines({ event: eventId, is_active: "all" }),
          listAdChallenges(),
        ]);
        setMachines(ms);
        setChallenges(chs);
      } else if (tab === "categories") {
        setCategories(await listAdServiceCategories());
      } else if (tab === "namespaces") {
        setNamespaces(await listAdNamespaces());
        await refreshNamespaceOptions();
      } else if (tab === "services") {
        const [svcs, chs, cats] = await Promise.all([
          listAdServices(),
          listAdChallenges(),
          listAdServiceCategories(),
        ]);
        setServices(svcs);
        setChallenges(chs);
        setCategories(cats);
      } else if (tab === "flags") {
        // Filter option lists only — flag rows load via server-side pagination.
        const [ps, chs, svcRows] = await Promise.all([
          listAdPlayings({ event: eventId }),
          listAdChallenges(),
          listAdServices(),
        ]);
        setPlayings(ps);
        setChallenges(chs);
        setServices(svcRows);
        const [roundLists, teamLists] = await Promise.all([
          Promise.all(ps.map((p) => listAdRounds({ ad_playing: p.id }))),
          Promise.all(ps.map((p) => listAdPlayingTeams({ ad_playing: p.id }))),
        ]);
        setRounds(
          roundLists.flat().map((r) => ({
            id: r.id,
            round_number: r.round_number,
          })),
        );
        setPlayingTeams(teamLists.flat());
      } else if (tab === "submissions") {
        const [subs, ps] = await Promise.all([
          listAdFlagSubmissions({ event: eventId }),
          listAdPlayings({ event: eventId }),
        ]);
        setSubmissions(subs);
        setPlayings(ps);
        const teams = (
          await Promise.all(
            ps.map((p) => listAdPlayingTeams({ ad_playing: p.id })),
          )
        ).flat();
        setPlayingTeams(teams);
        setServices(await listAdServices());
      } else if (tab === "uptime") {
        const [ps, svcs, finals] = await Promise.all([
          listAdPlayings({ event: eventId }),
          listAdServices(),
          listAdUptimeFinals({ event: eventId }),
        ]);
        setPlayings(ps);
        setServices(svcs);
        setUptime(finals);
        const teams = (
          await Promise.all(
            ps.map((p) => listAdPlayingTeams({ ad_playing: p.id })),
          )
        ).flat();
        setPlayingTeams(teams);
        const roundLists = await Promise.all(
          ps.map((p) => listAdRounds({ ad_playing: p.id })),
        );
        setRounds(
          roundLists.flat().map((r) => ({
            id: r.id,
            round_number: r.round_number,
          })),
        );
      } else if (tab === "pauses") {
        setPauses(await listAdPauses(eventId));
      }
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Failed to load tab data");
    }
  }, [tab, eventId, router, refreshNamespaceOptions, loadRoster]);

  useEffect(() => {
    if (tab !== "overview") void loadTab();
  }, [tab, loadTab]);

  // Flags tab: one API page at a time; filters/search run server-side over all rows.
  useEffect(() => {
    if (tab !== "flags") return;
    let cancelled = false;
    const delayMs = filters.q.trim() ? 300 : 0;
    const handle = window.setTimeout(() => {
      void (async () => {
        setFlagsLoading(true);
        try {
          const res = await listAdFlagsPage({
            event: eventId,
            page: flagsPage,
            limit: flagsPageSize,
            q: filters.q.trim() || undefined,
            challenge: filters.challenge || undefined,
            round: filters.round || undefined,
            slot: filters.slot || undefined,
            is_active:
              filters.active === "yes"
                ? "true"
                : filters.active === "no"
                  ? "false"
                  : undefined,
            is_captured:
              filters.captured === "yes"
                ? "true"
                : filters.captured === "no"
                  ? "false"
                  : undefined,
          });
          if (cancelled) return;
          setFlags(res.items);
          setFlagsTotal(res.pagination?.count ?? res.items.length);
        } catch (err) {
          if (cancelled) return;
          if (redirectIfUnauthorized(err, router)) return;
          setError(err instanceof Error ? err.message : "Failed to load flags");
        } finally {
          if (!cancelled) setFlagsLoading(false);
        }
      })();
    }, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [
    tab,
    eventId,
    flagsPage,
    flagsPageSize,
    filters.q,
    filters.challenge,
    filters.round,
    filters.slot,
    filters.active,
    filters.captured,
    router,
  ]);

  const previewEnd = useMemo(
    () =>
      computeEventEndDatetime({
        startDatetime: fromDatetimeLocal(startDatetime),
        totalRounds,
        roundDurationSec,
        pauses,
      }),
    [startDatetime, totalRounds, roundDurationSec, pauses],
  );

  const teamNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const pt of playingTeams) {
      if (pt.team) map.set(pt.team, pt.team_name || pt.team.slice(0, 8));
      map.set(pt.id, pt.team_name || pt.team.slice(0, 8));
    }
    return map;
  }, [playingTeams]);

  const serviceLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of services) {
      map.set(
        s.id,
        `${s.slot} ${s.name}${s.challenge_name ? ` · ${s.challenge_name}` : ""}`.trim(),
      );
    }
    return map;
  }, [services]);

  const machineStatusOptions = useMemo(
    () => uniqueSorted(machines.map((m) => m.status)),
    [machines],
  );
  const challengeOptions = useMemo(
    () =>
      [...challenges]
        .map((c) => ({ id: c.id, name: c.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [challenges],
  );

  const categoryOptions = useMemo(
    () =>
      [...categories]
        .map((c) => ({ id: c.id, name: c.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [categories],
  );

  const pauseStatusOptions = useMemo(
    () => uniqueSorted(pauses.map((p) => p.status)),
    [pauses],
  );

  const slotOptions = useMemo(
    () =>
      uniqueSorted([
        ...services.map((s) => s.slot),
        ...flags.map((f) => f.service_slot),
      ]),
    [services, flags],
  );

  /** Flags tab Service filter: when a challenge is picked, only its services. */
  const flagServiceOptions = useMemo(() => {
    const scoped = filters.challenge
      ? services.filter((s) => s.challenge === filters.challenge)
      : services;
    return [...scoped]
      .sort((a, b) => {
        const bySlot = (a.slot || "").localeCompare(b.slot || "");
        if (bySlot !== 0) return bySlot;
        return a.name.localeCompare(b.name);
      })
      .map((s) => ({
        /** Filter value remains slot (API `slot=` query). */
        value: s.slot,
        label: `${s.slot} ${s.name}`.trim(),
      }))
      .filter(
        (opt, index, all) =>
          opt.value &&
          all.findIndex((other) => other.value === opt.value) === index,
      );
  }, [services, filters.challenge]);

  const roundOptions = useMemo(
    () =>
      [...rounds]
        .sort((a, b) => a.round_number - b.round_number)
        .map((r) => ({ id: r.id, label: `Round ${r.round_number}` })),
    [rounds],
  );

  const uptimeStatusOptions = useMemo(
    () => uniqueSorted(uptime.map((u) => u.service_status)),
    [uptime],
  );

  const filteredPauses = useMemo(() => {
    return pauses.filter((p) => {
      if (filters.type && p.type !== filters.type) return false;
      if (filters.status && p.status !== filters.status) return false;
      return matchesQuery(
        `${p.type} ${p.status} ${p.after_round ?? ""} ${p.duration ?? ""}`,
        filters.q,
      );
    });
  }, [pauses, filters]);

  const filteredChallenges = useMemo(() => {
    return challenges.filter((c) => {
      if (filters.active === "yes" && c.is_active === false) return false;
      if (filters.active === "no" && c.is_active !== false) return false;
      if (filters.yaml === "set" && !(c.yaml_manifest || "").trim()) return false;
      if (filters.yaml === "empty" && (c.yaml_manifest || "").trim()) return false;
      return matchesQuery(
        `${c.name} ${c.description || ""}`,
        filters.q,
      );
    });
  }, [challenges, filters]);

  const filteredNamespaces = useMemo(() => {
    return namespaces.filter((n) => {
      if (filters.active === "yes" && n.is_active === false) return false;
      if (filters.active === "no" && n.is_active !== false) return false;
      return matchesQuery(`${n.name} ${n.ip_pool || ""}`, filters.q);
    });
  }, [namespaces, filters]);

  const filteredCategories = useMemo(() => {
    return categories.filter((c) => {
      if (filters.protocol && (c.protocol || "tcp") !== filters.protocol)
        return false;
      if (filters.tier && (c.tier || "") !== filters.tier) return false;
      if (filters.active === "yes" && c.is_active === false) return false;
      if (filters.active === "no" && c.is_active !== false) return false;
      return matchesQuery(
        `${c.name} ${c.protocol || ""} ${c.tier || ""} ${c.default_port}`,
        filters.q,
      );
    });
  }, [categories, filters]);

  const filteredMachines = useMemo(() => {
    return machines.filter((m) => {
      if (filters.challenge && m.challenge !== filters.challenge) return false;
      if (filters.status && (m.status || "") !== filters.status) return false;
      if (
        filters.team &&
        (m.team_name || "").toLowerCase() !== filters.team.toLowerCase()
      )
        return false;
      // Default / "all" = show active + inactive; optional Active filter narrows.
      if (filters.active === "yes" && m.is_active === false) return false;
      if (filters.active === "no" && m.is_active !== false) return false;
      return matchesQuery(
        `${m.vm_name || ""} ${m.hostname || ""} ${m.ip_address || ""} ${m.team_name || ""} ${m.challenge_name || ""} ${m.status || ""}`,
        filters.q,
      );
    });
  }, [machines, filters]);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      if (filters.challenge && s.challenge !== filters.challenge) return false;
      if (filters.category && s.category !== filters.category) return false;
      if (filters.slot && s.slot !== filters.slot) return false;
      return matchesQuery(
        `${s.slot} ${s.name} ${s.challenge_name || ""} ${s.category_name || ""}`,
        filters.q,
      );
    });
  }, [services, filters]);

  // Flags are filtered/paginated on the server (see listAdFlagsPage effect).
  const filteredFlags = flags;
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      if (filters.valid === "yes" && !s.is_valid) return false;
      if (filters.valid === "no" && s.is_valid) return false;
      if (filters.team) {
        if (
          s.attacker_team !== filters.team &&
          s.defender_team !== filters.team
        )
          return false;
      }
      const atk =
        s.attacker_team_name ||
        teamNameById.get(s.attacker_team) ||
        "";
      const def =
        s.defender_team_name ||
        teamNameById.get(s.defender_team) ||
        "";
      const submitted = s.submitted_flag || s.flag || "";
      const correct = s.correct_flag || "";
      return matchesQuery(
        `${atk} ${def} ${submitted} ${correct} ${s.service_slot || ""} ${s.service_name || ""} ${s.attack_score ?? ""}`,
        filters.q,
      );
    });
  }, [submissions, filters, teamNameById]);

  const serviceSlotById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of services) map.set(s.id, s.slot);
    return map;
  }, [services]);

  const roundNumberById = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rounds) map.set(r.id, r.round_number);
    return map;
  }, [rounds]);

  /** Max check tick seen per round+team (denominator for Check #). */
  const checksTotalByRoundTeam = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of uptime) {
      if (!u.round || !u.playing_team) continue;
      const key = `${u.round}:${u.playing_team}`;
      const n = u.round_check_count ?? 0;
      const prev = map.get(key) ?? 0;
      if (n > prev) map.set(key, n);
    }
    return map;
  }, [uptime]);

  const filteredUptime = useMemo(() => {
    return uptime.filter((u) => {
      if (filters.team && u.playing_team !== filters.team) return false;
      if (filters.status && u.service_status !== filters.status) return false;
      if (filters.slot) {
        const slot = u.service ? serviceSlotById.get(u.service) : undefined;
        if (slot !== filters.slot) return false;
      }
      const team =
        (u.playing_team && teamNameById.get(u.playing_team)) ||
        u.playing_team ||
        "";
      const svc =
        (u.service && serviceLabelById.get(u.service)) || u.service || "";
      const roundLabel =
        u.round_number != null
          ? `Round ${u.round_number}`
          : u.round
            ? `Round ${roundNumberById.get(u.round) ?? u.round.slice(0, 8)}`
            : "";
      return matchesQuery(
        `${team} ${svc} ${u.service_status || ""} ${u.direct_status || ""} ${u.indirect_status || ""} ${u.round_check_count ?? ""} ${roundLabel}`,
        filters.q,
      );
    });
  }, [
    uptime,
    filters,
    teamNameById,
    serviceLabelById,
    serviceSlotById,
    roundNumberById,
  ]);

  const saveOverview = async () => {
    if (!canWrite) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await updateAdEvent(eventId, {
        name: name.trim() || "AD Event",
        description,
        global_namespace: globalNamespace.trim() || undefined,
        total_rounds: totalRounds,
        round_duration_sec: roundDurationSec,
        rules: rules ?? undefined,
        flag_prefix: flagPrefix.trim(),
        start_datetime: fromDatetimeLocal(startDatetime),
        status,
      });
      setEvent(updated);
      setStatus(updated.status || status);
      setGlobalNamespace(updated.global_namespace || "");
      setStartDatetime(toDatetimeLocal(updated.start_datetime));
      setMessage("Event saved.");
      await loadCore();
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const runLifecycle = async (action: string) => {
    if (!canWrite) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setReadinessWarnings([]);
    try {
      const result = await adEventLifecycle(eventId, action);
      setReadinessWarnings(
        result && "warnings" in result ? result.warnings || [] : [],
      );
      setMessage(`Action “${action}” completed.`);
      await loadCore();
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : `${action} failed`);
    } finally {
      setBusy(false);
    }
  };

  /** Assign one or more event teams to a challenge via the AdPlaying matchup. */
  const assignTeamsToChallenge = async (
    teamIds: string[],
    challengeId: string,
  ): Promise<boolean> => {
    if (!canWrite || !challengeId || teamIds.length === 0) return false;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      let playing = playings[0];
      if (!playing) {
        playing = await createAdPlaying({
          event: eventId,
          is_open: true,
          is_active: true,
        });
      }
      for (const teamId of teamIds) {
        await createAdPlayingTeam({
          ad_playing: playing.id,
          team: teamId,
          challenge: challengeId,
        });
      }
      setMessage(
        teamIds.length === 1
          ? "Team assigned to challenge."
          : `${teamIds.length} teams assigned to challenge.`,
      );
      await loadRoster();
      return true;
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return false;
      setError(err instanceof Error ? err.message : "Failed to assign team");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const confirmAndDelete = async (opts: {
    title: string;
    message: string;
    successMessage: string;
    run: () => Promise<void>;
    refresh?: "core" | "tab";
    confirmLabel?: string;
    destructive?: boolean;
  }) => {
    if (!canWrite) return;
    const ok = await confirm({
      title: opts.title,
      message: opts.message,
      confirmLabel: opts.confirmLabel || "Delete",
      destructive: opts.destructive ?? true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await opts.run();
      setMessage(opts.successMessage);
      setDetail(null);
      if (opts.refresh === "core") await loadCore();
      else await loadTab();
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };
  const addScheduledPause = async () => {
    if (!canWrite) return;
    const after = await prompt({
      title: "After round",
      message: "Pause after this round number.",
      label: "After round",
      defaultValue: "1",
      confirmLabel: "Next",
    });
    if (after == null) return;
    const secs = await prompt({
      title: "Pause duration (seconds)",
      message: "Outside the play window — extends wall-clock end only.",
      label: "Seconds",
      defaultValue: "300",
      confirmLabel: "Create pause",
    });
    if (secs == null) return;
    setBusy(true);
    try {
      const afterRound = Number(after);
      const durationSec = Math.max(0, Number(secs) || 0);
      const body: {
        duration_sec: number;
        after_round?: number;
        start_time?: string;
      } = { duration_sec: durationSec };
      if (Number.isFinite(afterRound) && afterRound > 0) {
        body.after_round = afterRound;
        const startIso = fromDatetimeLocal(startDatetime);
        if (startIso) {
          body.start_time = new Date(
            new Date(startIso).getTime() + afterRound * roundDurationSec * 1000,
          ).toISOString();
        }
      } else if (fromDatetimeLocal(startDatetime)) {
        body.start_time = fromDatetimeLocal(startDatetime)!;
      }
      await createAdPause(eventId, body);
      await loadCore();
      setMessage("Pause created; event end recalculated.");
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Pause create failed");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading && !event) {
    return <PageLoader label="Loading Attack & Defense…" variant="dashboard" />;
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader eyebrow="Attack & Defense" title={event?.name || "AD Event"} />

      {error ? <Alert variant="error">{error}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}
      {readinessWarnings.length ? (
        <Alert variant="info">
          <p className="font-medium">
            The event can start, but these teams won&apos;t be scored or get flags until fixed:
          </p>
          <ul className="mt-1 list-disc pl-5">
            {readinessWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      {tab === "overview" ? (
        <div className="grid w-full gap-4">
          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void runLifecycle("readiness")}
              >
                Check readiness
              </Button>
              {status === "draft" || status === "scheduled" ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void runLifecycle("start")}
                >
                  Start
                </Button>
              ) : null}
              {status === "running" ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void runLifecycle("pause")}
                >
                  Pause
                </Button>
              ) : null}
              {status === "paused" ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void runLifecycle("resume")}
                >
                  Resume
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="grid w-full gap-4 lg:grid-cols-2 lg:items-start">
            <section className="grid gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                Event
              </p>
              <TextField
                label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canWrite}
              />
              <TextField
                label="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!canWrite}
              />
              <NamespacePicker
                label="Global namespace"
                value={globalNamespace}
                options={namespaceOptions}
                disabled={!canWrite}
                allowCreate
                onChange={setGlobalNamespace}
                onCreated={(name) => {
                  setNamespaceOptions((prev) =>
                    Array.from(new Set([...prev, name])).sort((a, b) =>
                      a.localeCompare(b),
                    ),
                  );
                  setGlobalNamespace(name);
                }}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Total rounds"
                  type="number"
                  value={String(totalRounds)}
                  onChange={(e) => setTotalRounds(Number(e.target.value) || 0)}
                  disabled={!canWrite}
                />
                <TextField
                  label="Round duration (sec)"
                  type="number"
                  value={String(roundDurationSec)}
                  onChange={(e) =>
                    setRoundDurationSec(Number(e.target.value) || 0)
                  }
                  disabled={!canWrite}
                />
                <FormSelect
                  label="Status"
                  value={status}
                  onChange={setStatus}
                  disabled={
                    !canWrite ||
                    status === "running" ||
                    status === "paused" ||
                    status === "ended"
                  }
                >
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="running">Running</option>
                  <option value="paused">Paused</option>
                  <option value="ended">Ended</option>
                </FormSelect>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Flag prefix"
                  name="flag_prefix"
                  value={flagPrefix}
                  onChange={(e) => setFlagPrefix(e.target.value)}
                  placeholder="Inherit event flag format"
                  maxLength={64}
                  disabled={!canWrite}
                />
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Flag preview
                  </p>
                  <p className="mt-2 break-all font-mono text-sm text-[var(--text)]">
                    {adFlagPreview(flagPrefix, event)}
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Start time"
                  type="datetime-local"
                  value={startDatetime}
                  onChange={(e) => setStartDatetime(e.target.value)}
                  disabled={!canWrite || status === "ended"}
                />
                <TextField
                  label="End time (readonly)"
                  type="datetime-local"
                  value={toDatetimeLocal(event?.end_datetime || previewEnd)}
                  readOnly
                  disabled
                />
              </div>
            </section>

            {rules ? (
              <AdEventRulesFields
                rules={rules}
                onChange={(patch) => setRules({ ...rules, ...patch })}
                disabled={!canWrite}
                titles={["Probing"]}
              />
            ) : null}
          </div>

          {rules ? (
            <div className="grid w-full gap-4 lg:grid-cols-2 lg:items-start">
              <AdEventRulesFields
                rules={rules}
                onChange={(patch) => setRules({ ...rules, ...patch })}
                disabled={!canWrite}
                titles={["Scoring"]}
              />
              <AdEventRulesFields
                rules={rules}
                onChange={(patch) => setRules({ ...rules, ...patch })}
                disabled={!canWrite}
                titles={["Submissions & VM trust"]}
              />
            </div>
          ) : null}

          {canWrite ? (
            <div>
              <Button disabled={busy} onClick={() => void saveOverview()}>
                Save event
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === "pauses" ? (
        <div className="space-y-3">
          <AdTabFilterBar
            total={pauses.length}
            shown={filteredPauses.length}
            hasFilters={hasActiveFilters}
            onClear={clearFilters}
            actions={
              canWrite ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void addScheduledPause()}
                >
                  Add scheduled pause
                </Button>
              ) : null
            }
          >
            <FilterTextField
              label="Search"
              value={filters.q}
              onChange={(v) => setFilter("q", v)}
              placeholder="Type, status, round…"
            />
            <FilterSelect
              label="Type"
              value={filters.type}
              onChange={(v) => setFilter("type", v)}
            >
              <option value="">All types</option>
              <option value="scheduled">Scheduled</option>
              <option value="runtime">Runtime</option>
            </FilterSelect>
            <FilterSelect
              label="Status"
              value={filters.status}
              onChange={(v) => setFilter("status", v)}
            >
              <option value="">All statuses</option>
              {pauseStatusOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </FilterSelect>
          </AdTabFilterBar>
          <DataTable
            rows={filteredPauses}
            rowKey={(r) => r.id}
            emptyMessage="No pauses."
            columns={withSerialColumn(filteredPauses, [
              { key: "type", header: "Type", render: (r) => r.type },
              { key: "status", header: "Status", render: (r) => r.status },
              {
                key: "after",
                header: "After round",
                render: (r) => String(r.after_round ?? "—"),
              },
              {
                key: "dur",
                header: "Duration",
                render: (r) =>
                  formatDurationLabel(
                    Number(r.duration_seconds) ||
                      durationToSeconds(r.duration) ||
                      0,
                  ),
              },
              {
                key: "window",
                header: "Start → end",
                render: (r) =>
                  `${r.start_time ? formatDate(r.start_time) : "—"} → ${
                    r.end_time ? formatDate(r.end_time) : "—"
                  }`,
              },
              {
                key: "actions",
                header: "",
                sticky: "right",
                render: (r) => (
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setDetail({ kind: "pause", row: r })}
                    >
                      View
                    </Button>
                    {canWrite && r.type !== "runtime" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void confirmAndDelete({
                            title: "Delete pause?",
                            message:
                              "Event end time will be recalculated after this pause is removed.",
                            successMessage: "Pause deleted; event end recalculated.",
                            refresh: "core",
                            run: async () => {
                              await deleteAdPause(eventId, r.id);
                            },
                          })
                        }
                      >
                        Delete
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ])}
          />
        </div>
      ) : null}

      {tab === "challenges" ? (
        <ResourceTable
          canWrite={canWrite}
          busy={busy}
          rows={filteredChallenges}
          empty="No AD challenges."
          createLabel="Create A&D challenge"
          onCreate={async () => {
            if (!categories.length) {
              setCategories(await listAdServiceCategories());
            }
            setDetail({ kind: "challenge", row: null });
          }}
          toolbar={
            <AdTabFilterBar
              total={challenges.length}
              shown={filteredChallenges.length}
              hasFilters={hasActiveFilters}
              onClear={clearFilters}
              actions={
                canWrite ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        if (!categories.length) {
                          setCategories(await listAdServiceCategories());
                        }
                        setDetail({ kind: "challenge", row: null });
                      })()
                    }
                  >
                    Create A&D challenge
                  </Button>
                ) : null
              }
            >
              <FilterTextField
                label="Search"
                value={filters.q}
                onChange={(v) => setFilter("q", v)}
                placeholder="Name, description…"
              />
              <FilterSelect
                label="YAML"
                value={filters.yaml}
                onChange={(v) => setFilter("yaml", v)}
              >
                <option value="">All</option>
                <option value="set">Manifest set</option>
                <option value="empty">No manifest</option>
              </FilterSelect>
              <FilterSelect
                label="Active"
                value={filters.active}
                onChange={(v) => setFilter("active", v)}
              >
                <option value="">All</option>
                <option value="yes">Active</option>
                <option value="no">Inactive</option>
              </FilterSelect>
            </AdTabFilterBar>
          }
          columns={[
            { key: "name", header: "Name", wrap: true, render: (r) => r.name },
            {
              key: "pts",
              header: "Base points",
              render: (r) => String(r.base_points ?? 0),
            },
            {
              key: "services",
              header: "Services",
              render: (r) => String(r.service_count ?? 0),
            },
            {

              key: "assigned_team",
              header: "Team",
              wrap: true,
              render: (r) => {
                const assigned = playingTeams.filter(
                  (pt) => pt.challenge === r.id,
                );
                const enrolled = new Set(playingTeams.map((pt) => pt.team));
                const freeTeams = platformTeams.filter(
                  (t) => !enrolled.has(t.id),
                );
                const canManage =
                  canWrite &&
                  r.is_active !== false &&
                  (assigned.length > 0 || freeTeams.length > 0);

                const openManage = () => {
                  if (!canManage || busy) return;
                  setAssignTeamIds(new Set());
                  setAssignChallenge(r);
                };

                if (!assigned.length && !canManage) {
                  return (
                    <span className="text-xs text-[var(--text-muted)]">—</span>
                  );
                }

                if (!canManage) {
                  return (
                    <div className="flex flex-wrap gap-1">
                      {assigned.map((pt) => (
                        <Badge key={pt.id}>
                          {pt.team_name || pt.team.slice(0, 8)}
                        </Badge>
                      ))}
                    </div>
                  );
                }

                return (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openManage}
                    className="flex max-w-[16rem] cursor-pointer flex-col items-start gap-1.5 px-0 py-0 text-left"
                    title="Manage team assignments"
                  >
                    {assigned.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {assigned.map((pt) => (
                          <Badge key={pt.id}>
                            {pt.team_name || pt.team.slice(0, 8)}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">
                        No teams assigned
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-[var(--accent)]">
                      {assigned.length > 0 ? "Manage teams" : "Assign team"}
                    </span>
                  </button>
                );
              },
            },
            {
              key: "instance_ip",
              header: "IP",
              wrap: true,
              render: (r) => {
                const instances = eventInstances(r, eventId);
                const assigned = playingTeams.filter(
                  (pt) => pt.challenge === r.id,
                );
                if (!instances.length && !assigned.length) {
                  return (
                    <span className="text-xs text-[var(--text-muted)]">—</span>
                  );
                }

                const previewIps = instances
                  .map((m) => m.ip_address)
                  .filter((ip): ip is string => Boolean(ip && ip.trim()));
                const openOverview = () => {
                  setIpOverviewSearch("");
                  setIpOverviewChallengeId(r.id);
                };

                return (
                  <button
                    type="button"
                    onClick={openOverview}
                    className="flex max-w-[14rem] cursor-pointer flex-col items-start gap-1 px-0 py-0 text-left"
                    title="View team ↔ IP map"
                  >
                    {previewIps.length > 0 ? (
                      <div className="space-y-0.5 font-mono text-xs text-[var(--text)]">
                        {previewIps.slice(0, 2).map((ip) => (
                          <div key={ip} className="truncate">
                            {ip}
                          </div>
                        ))}
                        {previewIps.length > 2 ? (
                          <div className="font-sans text-[11px] text-[var(--text-muted)]">
                            +{previewIps.length - 2} more
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">
                        {assigned.length} team
                        {assigned.length === 1 ? "" : "s"} · no IP yet
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-[var(--accent)]">
                      View map
                    </span>
                  </button>
                );
              },
            },
            {
              key: "status",
              header: "Status",
              render: (r) =>
                r.is_active === false ? (
                  <Badge tone="warning">Inactive</Badge>
                ) : (
                  <Badge tone="success">Active</Badge>
                ),
            },
            {
              key: "yaml",
              header: "YAML",
              render: (r) =>
                (r.yaml_manifest || "").trim() ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setYamlViewer({
                        title: `${r.name} · YAML`,
                        content: r.yaml_manifest || "",
                      })
                    }
                  >
                    View YAML
                  </Button>
                ) : (
                  "—"
                ),
            },
            {
              key: "actions",
              header: "",
              sticky: "right",
              render: (r) => {
                const deployed = hasLiveInstance(eventInstances(r, eventId));
                const inactive = r.is_active === false;
                return (

                  <div className="flex justify-end gap-2">
                    {canWrite ? (
                      <Button
                        size="sm"
                        disabled={
                          busy ||
                          inactive ||
                          !(r.yaml_manifest || "").trim()
                        }
                        title={
                          inactive
                            ? "Activate the challenge before deploying"
                            : (r.yaml_manifest || "").trim()
                              ? "Deploy a new instance of this challenge"
                              : "Upload challenge YAML first"
                        }
                        onClick={() => {
                          setError(null);
                          setMessage(null);
                          setDeployChallenge(r);
                        }}
                      >
                        Deploy
                      </Button>
                    ) : null}
                    <RowActionsMenu
                      label={`Actions for ${r.name}`}
                      items={[
                        {
                          id: "view",
                          label: "View",
                          onClick: () =>
                            setDetail({ kind: "challenge", row: r }),
                        },
                        {
                          id: "stop-all",
                          label: "Stop all",
                          disabled: busy || !deployed,
                          destructive: true,
                          hidden: !canWrite || !deployed,
                          onClick: () =>
                            void (async () => {
                              const ok = await confirm({
                                title: "Stop all instances?",
                                message: `Stops every deployed instance of “${r.name}” in this event. Instances in other events are not touched.`,
                                confirmLabel: "Stop all",
                                destructive: true,
                              });
                              if (!ok) return;
                              setBusy(true);
                              setError(null);
                              setMessage(null);
                              setDeployProgress({
                                challengeName: r.name,
                                teamName: "All instances in this event",
                                mode: "stop",
                              });
                              try {
                                const result = await stopAdChallenge(
                                  r.id,
                                  eventId,
                                );
                                const okN = result.stopped?.length ?? 0;
                                const fail = result.errors?.length ?? 0;
                                setMessage(
                                  `Stopped ${r.name}: ${okN} machine(s)` +
                                    (fail ? `, ${fail} failed` : ""),
                                );
                                await loadTab();
                              } catch (err) {
                                if (redirectIfUnauthorized(err, router)) return;
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : "Stop failed",
                                );
                              } finally {
                                setDeployProgress(null);
                                setBusy(false);
                              }
                            })(),
                        },
                        {
                          id: "toggle-active",
                          label: inactive ? "Activate" : "Deactivate",
                          disabled: busy,
                          destructive: !inactive,
                          hidden: !canWrite,
                          onClick: () =>
                            void (async () => {
                              const nextActive = inactive;
                              if (!nextActive) {
                                const ok = await confirm({
                                  title: "Deactivate challenge?",
                                  message: `Marks “${r.name}” inactive. It stays in the event; matchups, services, and machines are kept. You can activate it again later.`,
                                  confirmLabel: "Deactivate",
                                  destructive: true,
                                });
                                if (!ok) return;
                              }
                              setBusy(true);
                              setError(null);
                              setMessage(null);
                              try {
                                await updateAdChallenge(r.id, {
                                  is_active: nextActive,
                                });
                                setMessage(
                                  nextActive
                                    ? `“${r.name}” is now Active.`
                                    : `“${r.name}” is now Inactive.`,
                                );
                                await loadTab();
                              } catch (err) {
                                if (redirectIfUnauthorized(err, router)) return;
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : "Failed to update challenge status",
                                );
                              } finally {
                                setBusy(false);
                              }
                            })(),
                        },
                      ]}
                    />
                  </div>
                );
              },
            },
          ]}
        />
      ) : null}

      {tab === "machines" ? (
        <ResourceTable
          canWrite={canWrite}
          busy={busy}
          rows={filteredMachines}
          empty="No machines yet. Upload YAML on a challenge and Deploy — the machine appears after success."
          toolbar={
            <AdTabFilterBar
              total={machines.length}
              shown={filteredMachines.length}
              hasFilters={hasActiveFilters}
              onClear={clearFilters}
            >
              <FilterTextField
                label="Search"
                value={filters.q}
                onChange={(v) => setFilter("q", v)}
                placeholder="VM, team, IP, challenge…"
              />
              <FilterSelect
                label="Challenge"
                value={filters.challenge}
                onChange={(v) => setFilter("challenge", v)}
              >
                <option value="">All challenges</option>
                {challengeOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Status"
                value={filters.status}
                onChange={(v) => setFilter("status", v)}
              >
                <option value="">All statuses</option>
                {machineStatusOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Active"
                value={filters.active || "all"}
                onChange={(v) => setFilter("active", v === "all" ? "" : v)}
              >
                <option value="all">All</option>
                <option value="yes">Active</option>
                <option value="no">Inactive</option>
              </FilterSelect>
              <FilterSelect
                label="Team"
                value={filters.team}
                onChange={(v) => setFilter("team", v)}
              >
                <option value="">All teams</option>
                {uniqueSorted(machines.map((m) => m.team_name)).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </FilterSelect>
            </AdTabFilterBar>
          }
          columns={[
            {
              key: "vm",
              header: "VM",
              render: (r) => r.vm_name || r.id.slice(0, 8),
            },
            {
              key: "team",
              header: "Assigned team",
              render: (r) => r.team_name || "—",
            },
            {
              key: "ch",
              header: "Challenge",
              render: (r) => r.challenge_name || r.challenge.slice(0, 8),
            },
            {
              key: "ip",
              header: "IP",
              render: (r) => r.ip_address || "—",
            },
            {
              key: "ns",
              header: "Namespace",
              render: (r) => r.namespace || r.k8s_namespace || "—",
            },
            {
              key: "status",
              header: "Status",
              render: (r) => r.status || "—",
            },
            {
              key: "active",
              header: "Active",
              render: (r) =>
                r.is_active === false ? (
                  <Badge tone="warning">Inactive</Badge>
                ) : (
                  <Badge tone="success">Active</Badge>
                ),
            },
            {
              key: "auth",
              header: "Credentials",
              render: (r) =>
                [r.auth_token, r.organiser_password, r.maintainer_password].some(
                  (v) => (v || "").trim(),
                ) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDetail({ kind: "machine", row: r })}
                  >
                    View credentials
                  </Button>
                ) : (
                  "—"
                ),
            },
            {
              key: "actions",
              header: "",
              sticky: "right",
              render: (r) => {
                const inactive = r.is_active === false;
                const deployed =
                  !inactive &&
                  (r.status === "running" || r.status === "deploying");
                return (
                <div className="flex justify-end gap-2">
                  {canWrite && !inactive ? (
                    deployed ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            setBusy(true);
                            setError(null);
                            setMessage(null);
                            setDeployProgress({
                              challengeName:
                                r.challenge_name ||
                                r.vm_name ||
                                r.id.slice(0, 8),
                              teamName: r.team_name || "Unassigned",
                              mode: "stop",
                            });
                            try {
                              await stopAdMachine(r.id);
                              setMessage(
                                `Stopped ${r.vm_name || r.id.slice(0, 8)}.`,
                              );
                              await loadTab();
                            } catch (err) {
                              if (redirectIfUnauthorized(err, router)) return;
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : "Stop failed",
                              );
                            } finally {
                              setDeployProgress(null);
                              setBusy(false);
                            }
                          })()
                        }
                      >
                        Stop
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            setBusy(true);
                            setError(null);
                            setMessage(null);
                            setDeployProgress({
                              challengeName:
                                r.challenge_name ||
                                r.vm_name ||
                                r.id.slice(0, 8),
                              teamName: r.team_name || "Unassigned",
                              mode: "deploy",
                            });
                            try {
                              await spawnAdMachine(r.id);
                              setMessage(
                                `Deployed ${r.vm_name || r.id.slice(0, 8)} from challenge YAML.`,
                              );
                              await loadTab();
                            } catch (err) {
                              if (redirectIfUnauthorized(err, router)) return;
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : "Deploy failed",
                              );
                            } finally {
                              setDeployProgress(null);
                              setBusy(false);
                            }
                          })()
                        }
                      >
                        Deploy
                      </Button>
                    )
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"

                    onClick={() => setDetail({ kind: "machine", row: r })}
                  >
                    View
                  </Button>
                  {canWrite && !inactive ? (

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>

                        void confirmAndDelete({
                          title: "Deactivate machine?",
                          message: `Deactivate ${r.vm_name || r.id.slice(0, 8)}? It will be stopped and kept inactive. Deploying the challenge again creates a fresh VM with the name from the challenge YAML.`,
                          successMessage: "Machine deactivated.",
                          confirmLabel: "Deactivate",
                          run: async () => {
                            await deactivateAdMachine(r.id);
                          },
                        })
                      }
                    >
                      Deactivate
                    </Button>
                  ) : null}
                  {canWrite && inactive ? (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void confirmAndDelete({
                          title: "Activate machine?",
                          message: `Activate ${r.vm_name || r.id.slice(0, 8)}? This fails if the challenge already has another active VM — deactivate that one first.`,
                          successMessage: "Machine activated.",
                          confirmLabel: "Activate",
                          destructive: false,
                          run: async () => {
                            await activateAdMachine(r.id);
                          },
                        })
                      }
                    >
                      Activate
                    </Button>
                  ) : null}
                </div>
                );
              },
            },
          ]}
        />
      ) : null}

      {tab === "categories" ? (
        <ResourceTable
          canWrite={canWrite}
          busy={busy}
          rows={filteredCategories}
          empty="No service categories."
          onCreate={async () => {
            const n = await prompt({
              title: "Category name",
              label: "Name",
              defaultValue: "SSH",
              confirmLabel: "Next",
            });
            if (!n) return;
            const port = await prompt({
              title: "Default port",
              label: "Port",
              defaultValue: "22",
              confirmLabel: "Create",
            });
            if (!port) return;
            setBusy(true);
            try {
              await createAdServiceCategory({
                name: n.trim(),
                default_port: Number(port) || 22,
              });
              await loadTab();
            } finally {
              setBusy(false);
            }
          }}
          toolbar={
            <AdTabFilterBar
              total={categories.length}
              shown={filteredCategories.length}
              hasFilters={hasActiveFilters}
              onClear={clearFilters}
              actions={
                canWrite ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        const n = await prompt({
                          title: "Category name",
                          label: "Name",
                          defaultValue: "SSH",
                          confirmLabel: "Next",
                        });
                        if (!n) return;
                        const port = await prompt({
                          title: "Default port",
                          label: "Port",
                          defaultValue: "22",
                          confirmLabel: "Create",
                        });
                        if (!port) return;
                        setBusy(true);
                        try {
                          await createAdServiceCategory({
                            name: n.trim(),
                            default_port: Number(port) || 22,
                          });
                          await loadTab();
                        } finally {
                          setBusy(false);
                        }
                      })()
                    }
                  >
                    Create
                  </Button>
                ) : null
              }
            >
              <FilterTextField
                label="Search"
                value={filters.q}
                onChange={(v) => setFilter("q", v)}
                placeholder="Name, protocol, port…"
              />
              <FilterSelect
                label="Protocol"
                value={filters.protocol}
                onChange={(v) => setFilter("protocol", v)}
              >
                <option value="">All</option>
                {uniqueSorted(categories.map((c) => c.protocol || "tcp")).map(
                  (p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ),
                )}
              </FilterSelect>
              <FilterSelect
                label="Tier"
                value={filters.tier}
                onChange={(v) => setFilter("tier", v)}
              >
                <option value="">All</option>
                {uniqueSorted(categories.map((c) => c.tier)).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Active"
                value={filters.active}
                onChange={(v) => setFilter("active", v)}
              >
                <option value="">All</option>
                <option value="yes">Active</option>
                <option value="no">Inactive</option>
              </FilterSelect>
            </AdTabFilterBar>
          }
          columns={[
            { key: "name", header: "Name", render: (r) => r.name },
            {
              key: "port",
              header: "Port",
              render: (r) => String(r.default_port),
            },
            {
              key: "proto",
              header: "Protocol",
              render: (r) => r.protocol || "tcp",
            },
            {
              key: "tier",
              header: "Tier",
              render: (r) => r.tier || "—",
            },
            {
              key: "off",
              header: "Offense",
              render: (r) => String(r.offense_points ?? 0),
            },
            {
              key: "def",
              header: "Defense −",
              render: (r) => String(r.defense_penalty ?? 0),
            },
            {
              key: "active",
              header: "Active",
              render: (r) => (r.is_active === false ? "No" : "Yes"),
            },
            {
              key: "actions",
              header: "",
              sticky: "right",
              render: (r) => (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDetail({ kind: "category", row: r })}
                  >
                    View
                  </Button>
                  {canWrite ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        void confirmAndDelete({
                          title: "Delete service category?",
                          message:
                            "Categories in use by services cannot be deleted until those services are removed.",
                          successMessage: "Service category deleted.",
                          run: async () => {
                            await deleteAdServiceCategory(r.id);
                          },
                        })
                      }
                    >
                      Delete
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {tab === "namespaces" ? (
        <ResourceTable
          canWrite={canWrite}
          busy={busy}
          rows={filteredNamespaces}
          empty="No namespaces yet."
          createLabel="Create namespace"
          onCreate={async () => {
            const name = await prompt({
              title: "Create namespace",
              label: "Namespace name",
              defaultValue: "",
              confirmLabel: "Create",
            });
            if (!name?.trim()) return;
            setBusy(true);
            try {
              await createAdNamespace({
                name: name.trim(),
                is_active: true,
              });
              setMessage(`Namespace ${name.trim()} created.`);
              await loadTab();
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Failed to create namespace",
              );
            } finally {
              setBusy(false);
            }
          }}
          toolbar={
            <AdTabFilterBar
              total={namespaces.length}
              shown={filteredNamespaces.length}
              hasFilters={hasActiveFilters}
              onClear={clearFilters}
              actions={
                canWrite ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        const name = await prompt({
                          title: "Create namespace",
                          label: "Namespace name",
                          defaultValue: "",
                          confirmLabel: "Create",
                        });
                        if (!name?.trim()) return;
                        setBusy(true);
                        try {
                          await createAdNamespace({
                            name: name.trim(),
                            is_active: true,
                          });
                          setMessage(`Namespace ${name.trim()} created.`);
                          await loadTab();
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : "Failed to create namespace",
                          );
                        } finally {
                          setBusy(false);
                        }
                      })()
                    }
                  >
                    Create namespace
                  </Button>
                ) : null
              }
            >
              <FilterTextField
                label="Search"
                value={filters.q}
                onChange={(v) => setFilter("q", v)}

                placeholder="Name, IP pool…"

              />
              <FilterSelect
                label="Active"
                value={filters.active}
                onChange={(v) => setFilter("active", v)}
              >
                <option value="">All</option>
                <option value="yes">Active</option>
                <option value="no">Inactive</option>
              </FilterSelect>

            </AdTabFilterBar>
          }
          columns={[
            {
              key: "name",
              header: "Name",
              render: (r) => r.name,
            },
            {
              key: "ip_pool",
              header: "IP pool",
              render: (r) => r.ip_pool || "—",
            },
            {


              key: "active",
              header: "Active",
              render: (r) => (r.is_active === false ? "no" : "yes"),
            },
            {
              key: "actions",
              header: "",
              sticky: "right",
              render: (r) => (
                <div className="flex justify-end gap-2">
                  {canWrite ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            setBusy(true);
                            setError(null);
                            try {
                              await updateAdNamespace(r.id, {
                                is_active: r.is_active === false,
                              });
                              await loadTab();
                            } catch (err) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : "Failed to update namespace",
                              );
                            } finally {
                              setBusy(false);
                            }
                          })()
                        }
                      >
                        {r.is_active === false ? "Activate" : "Deactivate"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void confirmAndDelete({
                            title: "Delete namespace?",
                            message: `Remove ${r.name}? Events still using it may block delete.`,
                            successMessage: "Namespace deleted.",
                            run: async () => {
                              await deleteAdNamespace(r.id);
                            },
                          })
                        }
                      >
                        Delete
                      </Button>
                    </>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}
      {tab === "services" ? (
        <ResourceTable
          canWrite={canWrite}
          busy={busy}
          rows={filteredServices}
          empty="No services."
          createLabel="Add service"
          onCreate={async () => {
            if (!challenges.length || !categories.length) {
              setError("Need a challenge and a service category first.");
              return;
            }
            const slot = await prompt({
              title: "Slot (S01–S08)",
              label: "Slot",
              defaultValue: "S01",
              confirmLabel: "Create",
            });
            if (!slot) return;
            setBusy(true);
            try {
              await createAdService({
                challenge: challenges[0].id,
                category: categories[0].id,
                name: `svc-${slot.trim()}`,
                slot: slot.trim().toUpperCase(),
              });
              await loadTab();
            } finally {
              setBusy(false);
            }
          }}
          toolbar={
            <AdTabFilterBar
              total={services.length}
              shown={filteredServices.length}
              hasFilters={hasActiveFilters}
              onClear={clearFilters}
              actions={
                canWrite ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        if (!challenges.length || !categories.length) {
                          setError(
                            "Need a challenge and a service category first.",
                          );
                          return;
                        }
                        const slot = await prompt({
                          title: "Slot (S01–S08)",
                          label: "Slot",
                          defaultValue: "S01",
                          confirmLabel: "Create",
                        });
                        if (!slot) return;
                        setBusy(true);
                        try {
                          await createAdService({
                            challenge: challenges[0].id,
                            category: categories[0].id,
                            name: `svc-${slot.trim()}`,
                            slot: slot.trim().toUpperCase(),
                          });
                          await loadTab();
                        } finally {
                          setBusy(false);
                        }
                      })()
                    }
                  >
                    Add service
                  </Button>
                ) : null
              }
            >
              <FilterTextField
                label="Search"
                value={filters.q}
                onChange={(v) => setFilter("q", v)}
                placeholder="Slot, name, challenge…"
              />
              <FilterSelect
                label="Challenge"
                value={filters.challenge}
                onChange={(v) => setFilter("challenge", v)}
              >
                <option value="">All challenges</option>
                {challengeOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Category"
                value={filters.category}
                onChange={(v) => setFilter("category", v)}
              >
                <option value="">All categories</option>
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Slot"
                value={filters.slot}
                onChange={(v) => setFilter("slot", v)}
              >
                <option value="">All slots</option>
                {slotOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </FilterSelect>
            </AdTabFilterBar>
          }
          columns={[
            { key: "slot", header: "Slot", render: (r) => r.slot },
            { key: "name", header: "Name", render: (r) => r.name },
            {
              key: "challenge",
              header: "Challenge",
              render: (r) => r.challenge_name || r.challenge.slice(0, 8),
            },
            {
              key: "cat",
              header: "Category",
              render: (r) => r.category_name || r.category.slice(0, 8),
            },
            {
              key: "port",
              header: "Port",
              render: (r) => String(r.effective_port ?? r.port ?? "—"),
            },
            {
              key: "actions",
              header: "",
              sticky: "right",
              render: (r) => (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDetail({ kind: "service", row: r })}
                  >
                    View
                  </Button>
                  {canWrite ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        void confirmAndDelete({
                          title: "Delete service?",
                          message: `Remove ${r.slot} ${r.name}?`,
                          successMessage: "Service deleted.",
                          run: async () => {
                            await deleteAdService(r.id);
                          },
                        })
                      }
                    >
                      Delete
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {tab === "flags" ? (
        <div className="space-y-3">
          <ResourceTable
            canWrite={false}
            busy={busy || flagsLoading}
            paginate={false}
            serialOffset={(flagsPage - 1) * flagsPageSize}
            rows={filteredFlags}
            empty={flagsLoading ? "Loading flags…" : "No flags."}
            onCreate={async () => undefined}
            toolbar={
              <AdTabFilterBar
                total={flagsTotal}
                shown={filteredFlags.length}
                hasFilters={hasActiveFilters}
                onClear={clearFilters}
              >
                <FilterTextField
                  label="Search"
                  value={filters.q}
                  onChange={(v) => setFilter("q", v)}
                  placeholder="Flag, service, challenge, round…"
                />
                <FilterSelect
                  label="Challenge"
                  value={filters.challenge}
                  onChange={(v) => {
                    setFilter("challenge", v);
                    // Drop slot if it no longer belongs to the new challenge.
                    if (filters.slot) {
                      const stillValid = services.some(
                        (s) =>
                          s.slot === filters.slot &&
                          (!v || s.challenge === v),
                      );
                      if (!stillValid) setFilter("slot", "");
                    }
                  }}
                >
                  <option value="">All challenges</option>
                  {challengeOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Service"
                  value={filters.slot}
                  onChange={(v) => setFilter("slot", v)}
                >
                  <option value="">All services</option>
                  {flagServiceOptions.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Round"
                  value={filters.round}
                  onChange={(v) => setFilter("round", v)}
                >
                  <option value="">All rounds</option>
                  {roundOptions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Active"
                  value={filters.active}
                  onChange={(v) => setFilter("active", v)}
                >
                  <option value="">All</option>
                  <option value="yes">Active</option>
                  <option value="no">Inactive</option>
                </FilterSelect>
                <FilterSelect
                  label="Captured"
                  value={filters.captured}
                  onChange={(v) => setFilter("captured", v)}
                >
                  <option value="">All</option>
                  <option value="yes">Captured</option>
                  <option value="no">Not captured</option>
                </FilterSelect>
              </AdTabFilterBar>
            }
            columns={[
              {
                key: "flag",
                header: "Flag",
                render: (r) => (
                  <CopyableText
                    value={r.flag}
                    mono
                    maxWidthClass="max-w-[180px]"
                  />
                ),
              },
              {
                key: "team",
                header: "Team",
                render: (r) => (r.team_name || "").trim() || "—",
              },
              {
                key: "svc",
                header: "Service",
                render: (r) =>
                  `${r.service_slot || ""} ${r.service_name || r.service?.slice(0, 8) || ""}`.trim() ||
                  "—",
              },
              {
                key: "challenge",
                header: "Challenge",
                render: (r) => r.challenge_name || "—",
              },
              {
                key: "ip",
                header: "VM IP",
                render: (r) => r.machine_ip || "—",
              },
              {
                key: "round",
                header: "Round",
                render: (r) => String(r.round_number ?? r.round.slice(0, 8)),
              },
              {
                key: "active",
                header: "Active",
                render: (r) => (r.is_active ? "yes" : "no"),
              },
              {
                key: "cap",
                header: "Captured",
                render: (r) => (r.is_captured ? "yes" : "no"),
              },
            ]}
          />
          <TablePagination
            page={flagsPage}
            pageSize={flagsPageSize}
            total={flagsTotal}
            pageSizeOptions={[20, 50, 100]}
            onPageChange={setFlagsPage}
            onPageSizeChange={(size) => {
              setFlagsPageSize(size);
              setFlagsPage(1);
            }}
          />
        </div>
      ) : null}
      {tab === "submissions" ? (
        <div className="space-y-3">
          <AdTabFilterBar
            total={submissions.length}
            shown={filteredSubmissions.length}
            hasFilters={hasActiveFilters}
            onClear={clearFilters}
          >
            <FilterTextField
              label="Search"
              value={filters.q}
              onChange={(v) => setFilter("q", v)}
              placeholder="Team, flag…"
            />
            <FilterSelect
              label="Team"
              value={filters.team}
              onChange={(v) => setFilter("team", v)}
            >
              <option value="">All teams</option>
              {playingTeams.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.team_name || pt.team.slice(0, 8)}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Valid"
              value={filters.valid}
              onChange={(v) => setFilter("valid", v)}
            >
              <option value="">All</option>
              <option value="yes">Valid</option>
              <option value="no">Invalid</option>
            </FilterSelect>
          </AdTabFilterBar>
          <DataTable
            rows={filteredSubmissions}
            rowKey={(r) => r.id}
            emptyMessage="No flag submissions (read-only)."
            columns={withSerialColumn(filteredSubmissions, [
              {
                key: "atk",
                header: "Attacker",
                render: (r) =>
                  r.attacker_team_name ||
                  (r.attacker_team && teamNameById.get(r.attacker_team)) ||
                  "—",
              },
              {
                key: "def",
                header: "Defender",
                render: (r) =>
                  r.defender_team_name ||
                  (r.defender_team && teamNameById.get(r.defender_team)) ||
                  "—",
              },
              {
                key: "submitted_flag",
                header: "Submitted flag",
                render: (r) => (
                  <CopyableText
                    value={r.submitted_flag || r.flag || ""}
                    mono
                    maxWidthClass="max-w-[160px]"
                  />
                ),
              },
              {
                key: "correct_flag",
                header: "Correct flag",
                render: (r) => (
                  <CopyableText
                    value={r.correct_flag || ""}
                    mono
                    maxWidthClass="max-w-[160px]"
                  />
                ),
              },
              {
                key: "valid",
                header: "Valid",
                render: (r) =>
                  r.is_valid ? (
                    <Badge tone="success">Valid</Badge>
                  ) : (
                    <Badge tone="danger">Invalid</Badge>
                  ),
              },
              {
                key: "score",
                header: "Attack pts",
                render: (r) => String(r.attack_score ?? 0),
              },
              {
                key: "time",
                header: "Time",
                render: (r) =>
                  r.submit_time ? formatDate(r.submit_time) : "—",
              },
            ])}
          />
        </div>
      ) : null}

      {tab === "adjustments" ? (
        <AdScoreAdjustmentsView eventId={eventId} canWrite={canWrite} />
      ) : null}
      {tab === "uptime" ? (
        <div className="space-y-3">
          <AdTabFilterBar
            total={uptime.length}
            shown={filteredUptime.length}
            hasFilters={hasActiveFilters}
            onClear={clearFilters}
          >
            <FilterTextField
              label="Search"
              value={filters.q}
              onChange={(v) => setFilter("q", v)}
              placeholder="Team, service, status…"
            />
            <FilterSelect
              label="Team"
              value={filters.team}
              onChange={(v) => setFilter("team", v)}
            >
              <option value="">All teams</option>
              {playingTeams.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.team_name || pt.team.slice(0, 8)}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Slot"
              value={filters.slot}
              onChange={(v) => setFilter("slot", v)}
            >
              <option value="">All slots</option>
              {slotOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Status"
              value={filters.status}
              onChange={(v) => setFilter("status", v)}
            >
              <option value="">All statuses</option>
              {uptimeStatusOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </FilterSelect>
          </AdTabFilterBar>
          <DataTable
            rows={filteredUptime}
            rowKey={(r) => r.id}
            emptyMessage="No uptime finals yet (scorer probes → checks → per-service finals)."
            columns={withSerialColumn(filteredUptime, [
              {
                key: "round",
                header: "Round",
                render: (r) => {
                  const n =
                    r.round_number ??
                    (r.round ? roundNumberById.get(r.round) : undefined);
                  return n != null ? String(n) : r.round?.slice(0, 8) || "—";
                },
              },
              {
                key: "team",
                header: "Playing team",
                render: (r) =>
                  (r.playing_team && teamNameById.get(r.playing_team)) ||
                  r.playing_team?.slice(0, 8) ||
                  "—",
              },
              {
                key: "svc",
                header: "Service",
                render: (r) =>
                  (r.service && serviceLabelById.get(r.service)) ||
                  r.service?.slice(0, 8) ||
                  "—",
              },
              {
                key: "n",
                header: "Checks per Round",
                render: (r) => {
                  const n = r.round_check_count;
                  if (n == null) return "—";
                  const total =
                    r.round && r.playing_team
                      ? checksTotalByRoundTeam.get(
                          `${r.round}:${r.playing_team}`,
                        )
                      : undefined;
                  return total != null && total > 0
                    ? `${n}/${total}`
                    : String(n);
                },
              },
              {
                key: "direct",
                header: "Direct",
                render: (r) => r.direct_status || "—",
              },
              {
                key: "indirect",
                header: "Indirect",
                render: (r) => r.indirect_status || "—",
              },
              {
                key: "st",
                header: "Status",
                render: (r) => r.service_status || "—",
              },
              {
                key: "t",
                header: "Time",
                render: (r) =>
                  r.check_time ? formatDate(r.check_time) : "—",
              },
            ])}
          />
        </div>
      ) : null}

      {detail?.kind === "challenge" ? (
        <ChallengeDetailPanel
          challenge={detail.row}
          categories={categories}
          playingTeams={playingTeams}
          eventId={eventId}
          canWrite={canWrite}
          onClose={() => setDetail(null)}
          onSaved={async () => {
            await loadTab();
            if (!detail.row) {
              setDetail(null);
              return;
            }
            const refreshed = (await listAdChallenges()).find(
              (c) => c.id === detail.row!.id,
            );
            if (refreshed) setDetail({ kind: "challenge", row: refreshed });
          }}
        />
      ) : null}
      {detail?.kind === "category" ? (
        <CategoryDetailPanel
          category={detail.row}
          canWrite={canWrite}
          onClose={() => setDetail(null)}
          onSaved={loadTab}
        />
      ) : null}
      {detail?.kind === "machine" && detail.row ? (
        <MachineDetailPanel
          machine={detail.row}
          eventNamespace={globalNamespace}
          canWrite={canWrite}
          onClose={() => setDetail(null)}
          onSaved={async () => {
            await loadTab();
            setDetail({ kind: "machine", row: await getAdMachine(detail.row!.id) });
          }}
        />
      ) : null}
      {detail?.kind === "service" ? (
        <ServiceDetailPanel
          service={detail.row}
          challenges={challenges}
          categories={categories}
          canWrite={canWrite}
          onClose={() => setDetail(null)}
          onSaved={loadTab}
        />
      ) : null}
      {detail?.kind === "pause" ? (
        <PauseDetailPanel
          pause={detail.row}
          canWrite={canWrite}
          onClose={() => setDetail(null)}
          onDelete={async () => {
            await deleteAdPause(eventId, detail.row.id);
            setMessage("Pause deleted; event end recalculated.");
            await loadCore();
          }}
        />
      ) : null}
      <ModalShell
        open={yamlViewer != null}
        onClose={() => setYamlViewer(null)}
        panelClassName="max-w-3xl"
        ariaLabel={yamlViewer?.title || "Challenge YAML"}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            {yamlViewer?.title || "Challenge YAML"}
          </h3>
          <Button size="sm" variant="ghost" onClick={() => setYamlViewer(null)}>
            Close
          </Button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-4 py-4">
          <pre className="overflow-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] whitespace-pre-wrap">
            {yamlViewer?.content || ""}
          </pre>
        </div>
      </ModalShell>

      <ChallengeDeployProgressModal
        open={deployProgress != null}
        challengeName={deployProgress?.challengeName || ""}
        teamName={deployProgress?.teamName}
        mode={deployProgress?.mode || "deploy"}
      />
      {deployChallenge ? (
        <ChallengeDeployDialog
          challenge={deployChallenge}
          eventId={eventId}
          playingTeams={playingTeams}
          onClose={() => setDeployChallenge(null)}
          onDone={async ({ message: done, error: failed }) => {
            setDeployChallenge(null);
            if (failed) setError(failed);
            else setMessage(done || null);
            await Promise.all([loadTab(), loadRoster()]);
          }}
        />
      ) : null}

      {ipOverviewChallengeId ? (
        <ModalShell
          open
          onClose={() => {
            setIpOverviewChallengeId(null);
            setIpOverviewSearch("");
          }}
          panelClassName="max-w-2xl"
          ariaLabel="Team IP map"
        >
          {(() => {
            const challenge =
              ipOverviewChallenge ||
              ({
                id: ipOverviewChallengeId,
                name: "Challenge",
              } as AdChallenge);
            // Prefer live machines state (refreshed after deploy/stop) over the
            // challenge summary snapshot so the open modal updates in place.
            const liveMachines = machines.filter(
              (m) =>
                m.challenge === challenge.id &&
                (!m.event || m.event === eventId),
            );
            const summaryInstances = eventInstances(challenge, eventId);
            const assigned = playingTeams.filter(
              (pt) => pt.challenge === challenge.id,
            );
            const usedMachineIds = new Set<string>();
            const liveStatuses = new Set(["running", "deploying"]);

            type MapRow = {
              id: string;
              team: string;
              ip: string;
              status: string;
              machineId: string | null;
              playingTeamId: string | null;
            };

            const matchMachine = (pt: AdPlayingTeam) => {
              const fromLive =
                liveMachines.find(
                  (m) =>
                    m.playing_team === pt.id ||
                    m.playing_team_id === pt.id,
                ) ||
                liveMachines.find(
                  (m) =>
                    (m.team_name || "").trim() &&
                    (m.team_name || "").trim() ===
                      (pt.team_name || "").trim() &&
                    !usedMachineIds.has(m.id),
                ) ||
                (pt.machine_id
                  ? liveMachines.find((m) => m.id === pt.machine_id)
                  : undefined);
              if (fromLive) return fromLive;
              return (
                summaryInstances.find((m) => m.playing_team === pt.id) ||
                summaryInstances.find(
                  (m) =>
                    (m.team_name || "").trim() &&
                    (m.team_name || "").trim() ===
                      (pt.team_name || "").trim() &&
                    !usedMachineIds.has(m.id),
                ) ||
                (pt.machine_id
                  ? summaryInstances.find((m) => m.id === pt.machine_id)
                  : undefined)
              );
            };

            const rows: MapRow[] = [];
            for (const pt of assigned) {
              const machine = matchMachine(pt);
              if (machine) usedMachineIds.add(machine.id);
              rows.push({
                id: pt.id,
                team: pt.team_name || pt.team.slice(0, 8),
                ip: machine?.ip_address || pt.machine_ip || "—",
                status: machine?.status || pt.machine_status || "—",
                machineId: machine?.id || pt.machine_id || null,
                playingTeamId: pt.id,
              });
            }
            for (const m of liveMachines) {
              if (usedMachineIds.has(m.id)) continue;
              rows.push({
                id: `machine:${m.id}`,
                team: m.team_name || "team-less",
                ip: m.ip_address || "—",
                status: m.status || "—",
                machineId: m.id,
                playingTeamId: m.playing_team || m.playing_team_id || null,
              });
            }
            for (const m of summaryInstances) {
              if (usedMachineIds.has(m.id)) continue;
              if (liveMachines.some((lm) => lm.id === m.id)) continue;
              rows.push({
                id: `machine:${m.id}`,
                team: m.team_name || "team-less",
                ip: m.ip_address || "—",
                status: m.status || "—",
                machineId: m.id,
                playingTeamId: m.playing_team || null,
              });
            }

            const needle = ipOverviewSearch.trim().toLowerCase();
            const filtered = needle
              ? rows.filter(
                  (row) =>
                    row.team.toLowerCase().includes(needle) ||
                    row.ip.toLowerCase().includes(needle) ||
                    row.status.toLowerCase().includes(needle),
                )
              : rows;

            const refreshOverview = async () => {
              await Promise.all([loadTab(), loadRoster()]);
            };

            const deployRow = async (row: MapRow) => {
              if (!canWrite) return;
              setBusy(true);
              setError(null);
              setMessage(null);
              setDeployProgress({
                challengeName: challenge.name,
                teamName: row.team,
                mode: "deploy",
              });
              try {
                if (row.machineId) {
                  await spawnAdMachine(row.machineId);
                  setMessage(`Deployed instance for ${row.team}.`);
                } else if (row.playingTeamId) {
                  const result = await spawnAdChallenge(
                    challenge.id,
                    eventId,
                    { playingTeam: row.playingTeamId },
                  );
                  const fail = (result.errors || [])
                    .map((e) => e.error)
                    .join("; ");
                  if (!result.spawned?.length) {
                    setError(fail || "Deploy finished with no machine created.");
                  } else {
                    setMessage(
                      `Deployed ${result.spawned[0].vm_name || "instance"} for ${row.team}.`,
                    );
                  }
                } else {
                  setError("No team or machine to deploy for this row.");
                }
                await refreshOverview();
              } catch (err) {
                if (redirectIfUnauthorized(err, router)) return;
                setError(
                  err instanceof Error ? err.message : "Deploy failed",
                );
              } finally {
                setDeployProgress(null);
                setBusy(false);
              }
            };

            const stopRow = async (row: MapRow) => {
              if (!canWrite || !row.machineId) return;
              setBusy(true);
              setError(null);
              setMessage(null);
              setDeployProgress({
                challengeName: challenge.name,
                teamName: row.team,
                mode: "stop",
              });
              try {
                await stopAdMachine(row.machineId);
                setMessage(`Stopped instance for ${row.team}.`);
                await refreshOverview();
              } catch (err) {
                if (redirectIfUnauthorized(err, router)) return;
                setError(err instanceof Error ? err.message : "Stop failed");
              } finally {
                setDeployProgress(null);
                setBusy(false);
              }
            };

            return (
              <div className="flex flex-col">
                <div className="border-b border-[var(--border)] px-5 py-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Team ↔ IP
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-[var(--text)]">
                    {challenge.name}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {rows.length} instance
                    {rows.length === 1 ? "" : "s"} across assigned teams
                  </p>
                </div>

                <div className="space-y-3 px-5 py-4">
                  <FilterTextField
                    label="Search"
                    value={ipOverviewSearch}
                    onChange={setIpOverviewSearch}
                    placeholder="Team, IP, or status…"
                  />

                  <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)]">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[var(--surface-raised)]/50 text-xs uppercase tracking-wide text-[var(--text-muted)]">
                        <tr>
                          <th className="px-3 py-2 font-medium">#</th>
                          <th className="px-3 py-2 font-medium">Team</th>
                          <th className="px-3 py-2 font-medium">IP</th>
                          <th className="px-3 py-2 font-medium">Status</th>
                          {canWrite ? (
                            <th className="px-3 py-2 font-medium text-right">
                              Action
                            </th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.length === 0 ? (
                          <tr>
                            <td
                              colSpan={canWrite ? 5 : 4}
                              className="px-3 py-8 text-center text-xs text-[var(--text-muted)]"
                            >
                              {rows.length === 0
                                ? "No teams or instances for this challenge yet."
                                : "No rows match your search."}
                            </td>
                          </tr>
                        ) : (
                          filtered.map((row, idx) => {
                            const statusKey = row.status.toLowerCase();
                            const isLive = liveStatuses.has(statusKey);
                            const isStopping = statusKey === "stopping";
                            const canStop =
                              Boolean(row.machineId) && isLive && !isStopping;
                            const canDeploy =
                              !isLive &&
                              !isStopping &&
                              Boolean(row.machineId || row.playingTeamId);
                            return (
                              <tr
                                key={row.id}
                                className="border-t border-[var(--border)]"
                              >
                                <td className="px-3 py-2.5 text-xs text-[var(--text-muted)]">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-2.5 font-medium text-[var(--text)]">
                                  {row.team}
                                </td>
                                <td className="px-3 py-2.5 font-mono text-xs text-[var(--text)]">
                                  {row.ip}
                                </td>
                                <td className="px-3 py-2.5">
                                  {row.status && row.status !== "—" ? (
                                    <Badge
                                      tone={
                                        statusKey === "running"
                                          ? "success"
                                          : statusKey === "deploying" ||
                                              statusKey === "stopping"
                                            ? "warning"
                                            : statusKey === "failed" ||
                                                statusKey === "error"
                                              ? "danger"
                                              : "neutral"
                                      }
                                    >
                                      {row.status}
                                    </Badge>
                                  ) : (
                                    <span className="text-xs text-[var(--text-muted)]">
                                      —
                                    </span>
                                  )}
                                </td>
                                {canWrite ? (
                                  <td className="px-3 py-2.5 text-right">
                                    {canStop ? (
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        disabled={busy}
                                        onClick={() => void stopRow(row)}
                                      >
                                        Stop
                                      </Button>
                                    ) : canDeploy ? (
                                      <Button
                                        size="sm"
                                        disabled={busy}
                                        onClick={() => void deployRow(row)}
                                      >
                                        Deploy
                                      </Button>
                                    ) : (
                                      <span className="text-xs text-[var(--text-muted)]">
                                        —
                                      </span>
                                    )}
                                  </td>
                                ) : null}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex justify-end border-t border-[var(--border)] px-5 py-3">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setIpOverviewChallengeId(null);
                      setIpOverviewSearch("");
                    }}
                  >
                    Close
                  </Button>
                </div>
              </div>
            );
          })()}
        </ModalShell>
      ) : null}

      {assignChallenge ? (
        <ModalShell
          open
          onClose={() => {
            if (busy) return;
            setAssignChallenge(null);
            setAssignTeamIds(new Set());
          }}
          panelClassName="max-w-lg"
          ariaLabel="Manage challenge teams"
        >
          {(() => {
            const assigned = playingTeams.filter(
              (pt) => pt.challenge === assignChallenge.id,
            );
            const freeTeams = platformTeams.filter(
              (t) => !playingTeams.some((pt) => pt.team === t.id),
            );
            const selectedCount = assignTeamIds.size;
            const toggleTeam = (teamId: string) => {
              setAssignTeamIds((prev) => {
                const next = new Set(prev);
                if (next.has(teamId)) next.delete(teamId);
                else next.add(teamId);
                return next;
              });
            };
            return (
              <div className="flex flex-col">
                <div className="border-b border-[var(--border)] px-5 py-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Challenge teams
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-[var(--text)]">
                    {assignChallenge.name}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    One challenge can be defended by one or more teams.
                  </p>
                </div>

                <div className="space-y-5 px-5 py-5">
                  <section className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                        Assigned
                      </p>
                      <span className="text-xs text-[var(--text-muted)]">
                        {assigned.length} team
                        {assigned.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    {assigned.length > 0 ? (
                      <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)]">
                        {assigned.map((pt) => (
                          <li
                            key={pt.id}
                            className="flex items-center justify-between gap-3 px-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[var(--text)]">
                                {pt.team_name || pt.team.slice(0, 8)}
                              </p>
                              {pt.team_code ? (
                                <p className="truncate text-xs text-[var(--text-muted)]">
                                  {pt.team_code}
                                </p>
                              ) : null}
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                void (async () => {
                                  const ok = await confirm({
                                    title: "Remove team assignment?",
                                    message: `Remove ${pt.team_name || "this team"} from “${assignChallenge.name}”?`,
                                    confirmLabel: "Remove",
                                    destructive: true,
                                  });
                                  if (!ok) return;
                                  setBusy(true);
                                  setError(null);
                                  try {
                                    await deleteAdPlayingTeam(pt.id);
                                    setMessage("Team removed from challenge.");
                                    await loadRoster();
                                  } catch (err) {
                                    if (redirectIfUnauthorized(err, router))
                                      return;
                                    setError(
                                      err instanceof Error
                                        ? err.message
                                        : "Failed to remove team",
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                })()
                              }
                            >
                              Remove
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                        No teams assigned yet
                      </div>
                    )}
                  </section>

                  <section className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                        Available teams
                      </p>
                      <span className="text-xs text-[var(--text-muted)]">
                        {selectedCount} selected
                      </span>
                    </div>
                    {freeTeams.length > 0 ? (
                      <div className="space-y-3">
                        <ul className="max-h-56 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)]">
                          {freeTeams.map((t) => {
                            const checked = assignTeamIds.has(t.id);
                            return (
                              <li
                                key={t.id}
                                className="border-b border-[var(--border)] last:border-b-0"
                              >
                                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                                  <input
                                    type="checkbox"
                                    className="size-4 shrink-0 accent-[var(--accent)]"
                                    checked={checked}
                                    disabled={busy}
                                    onChange={() => toggleTeam(t.id)}
                                  />
                                  <span className="min-w-0">
                                    <span className="block truncate text-sm font-medium text-[var(--text)]">
                                      {t.name}
                                    </span>
                                    {t.team_code ? (
                                      <span className="block truncate text-xs text-[var(--text-muted)]">
                                        {t.team_code}
                                      </span>
                                    ) : null}
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                        <div className="flex justify-end">
                          <Button
                            disabled={busy || selectedCount === 0}
                            onClick={() =>
                              void (async () => {
                                const ids = [...assignTeamIds];
                                const ok = await assignTeamsToChallenge(
                                  ids,
                                  assignChallenge.id,
                                );
                                if (!ok) return;
                                setAssignTeamIds(new Set());
                              })()
                            }
                          >
                            Add
                            {selectedCount > 0 ? ` (${selectedCount})` : ""}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">
                        Every event team is already assigned to a challenge.
                      </p>
                    )}
                  </section>
                </div>

                <div className="flex justify-end border-t border-[var(--border)] px-5 py-3">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setAssignChallenge(null);
                      setAssignTeamIds(new Set());
                    }}
                  >
                    Done
                  </Button>
                </div>
              </div>
            );
          })()}
        </ModalShell>
      ) : null}
    </div>
  );
}

type TableColumn<T> = {
  key: string;
  wrap?: boolean;
  header: string;
  sticky?: "left" | "right";
  render: (row: T) => React.ReactNode;
};

function withSerialColumn<T extends { id: string }>(
  rows: T[],
  columns: TableColumn<T>[],
  serialOffset = 0,
): TableColumn<T>[] {
  return [
    {
      key: "sn",
      header: "#",
      render: (row) => {
        const idx = rows.findIndex((r) => r.id === row.id);
        return String(idx >= 0 ? serialOffset + idx + 1 : "—");
      },
    },
    ...columns,
  ];
}

function AdTabFilterBar({
  total,
  shown,
  hasFilters,
  onClear,
  actions,
  children,
}: {
  total: number;
  shown: number;
  hasFilters: boolean;
  onClear: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <StickyToolbar
      footer={
        <ListPageStats>
          <ListPageStat label="Total" value={total} />
          <ListPageStatsDot />
          <ListPageStat
            label="Shown"
            value={shown}
            tone={shown !== total ? "accent" : "default"}
          />
        </ListPageStats>
      }
    >
      {children}
      <div className="flex shrink-0 flex-wrap items-end gap-2 pb-0.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={!hasFilters}
          onClick={onClear}
        >
          Clear
        </Button>
        {actions}
      </div>
    </StickyToolbar>
  );
}

function ResourceTable<T extends { id: string }>({
  rows,
  columns,
  empty,
  canWrite,
  busy,
  onCreate,
  createLabel = "Create",
  toolbar,
  onRowClick,
  focusRowKey,
  highlightedRowKey,
  paginate = true,
  serialOffset = 0,
}: {
  rows: T[];
  columns: TableColumn<T>[];
  empty: string;
  canWrite: boolean;
  busy: boolean;
  onCreate?: () => Promise<void>;
  createLabel?: string;
  toolbar?: React.ReactNode;
  onRowClick?: (row: T) => void;
  focusRowKey?: string | null;
  highlightedRowKey?: string | null;
  /** When false, caller owns pagination (e.g. server-side Flags tab). */
  paginate?: boolean;
  /** Added to 1-based row index (for server pages). */
  serialOffset?: number;
}) {
  return (
    <div className="space-y-3">
      {toolbar}
      {!toolbar && canWrite && onCreate ? (
        <Button size="sm" disabled={busy} onClick={() => void onCreate()}>
          {createLabel}
        </Button>
      ) : null}
      <DataTable
        rows={rows}
        rowKey={(r) => r.id}
        emptyMessage={empty}
        columns={withSerialColumn(rows, columns, serialOffset)}
        onRowClick={onRowClick}
        focusRowKey={focusRowKey}
        highlightedRowKey={highlightedRowKey}
        paginate={paginate}
      />
    </div>
  );
}
