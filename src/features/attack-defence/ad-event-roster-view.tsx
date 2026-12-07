"use client";

import { useMemo, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  ListPageStat,
  ListPageStats,
  ListPageStatsDot,
} from "@/components/ui/list-page-stats";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  FilterSelect,
  FilterTextField,
  StickyToolbar,
} from "@/components/ui/sticky-toolbar";
import {
  createAdPlaying,
  createAdPlayingTeam,
  deleteAdPlayingTeam,
  updateAdPlayingTeam,
  type AdChallenge,
  type AdPlaying,
  type AdPlayingTeam,
} from "@/features/attack-defence/attack-defence-api";
import type { EventTeam } from "@/features/teams/team-api";
import { TeamFormModal } from "@/features/teams/event-teams-view";

type Props = {
  eventId: string;
  /** Owning event: teams created here belong to this event only. */
  hackathonId: string;
  canWrite: boolean;
  playings: AdPlaying[];
  playingTeams: AdPlayingTeam[];
  challenges: AdChallenge[];
  platformTeams: EventTeam[];
  /** Scope matchups to this AdPlaying; assignments go here. */
  selectedPlayingId?: string;
  onChanged: () => void | Promise<void>;
};

type MatchupRow = {
  id: string;
  team: EventTeam;
  assignment: AdPlayingTeam | null;
};

type MatchupColumn = {
  key: string;
  header: string;
  wrap?: boolean;
  sticky?: "left" | "right";
  render: (row: MatchupRow) => React.ReactNode;
};

const MATCHUP_PAGE_SIZES = [8, 16, 32] as const;

const EMPTY_FILTERS = {
  q: "",
  paired: "",
  challenge: "",
  machine: "",
};

type MatchupFilters = typeof EMPTY_FILTERS;

function matchesQuery(haystack: string, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return haystack.toLowerCase().includes(needle);
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function withSerialColumn(
  rows: MatchupRow[],
  columns: MatchupColumn[],
): MatchupColumn[] {
  return [
    {
      key: "sn",
      header: "#",
      render: (row) => {
        const idx = rows.findIndex((r) => r.id === row.id);
        return String(idx >= 0 ? idx + 1 : "—");
      },
    },
    ...columns,
  ];
}

export function AdEventRosterView({
  eventId,
  hackathonId,
  canWrite,
  playings,
  playingTeams,
  challenges,
  platformTeams,
  selectedPlayingId = "",
  onChanged,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filters, setFilters] = useState<MatchupFilters>(EMPTY_FILTERS);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);

  const setFilter = <K extends keyof MatchupFilters>(
    key: K,
    value: MatchupFilters[K],
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => setFilters(EMPTY_FILTERS);

  const hasActiveFilters = useMemo(
    () => Object.values(filters).some((v) => v.trim() !== ""),
    [filters],
  );

  const scopedPlayingTeams = useMemo(() => {
    if (!selectedPlayingId) return playingTeams;
    return playingTeams.filter((pt) => pt.ad_playing === selectedPlayingId);
  }, [playingTeams, selectedPlayingId]);

  const enrolledByTeamId = useMemo(() => {
    const map = new Map<string, AdPlayingTeam>();
    for (const pt of scopedPlayingTeams) map.set(pt.team, pt);
    return map;
  }, [scopedPlayingTeams]);

  const freeTeams = useMemo(
    () => platformTeams.filter((t) => !enrolledByTeamId.has(t.id)),
    [platformTeams, enrolledByTeamId],
  );

  /** Any active challenge: several teams may defend instances of the same one. */
  const assignableChallenges = useMemo(
    () =>
      challenges
        .filter((c) => c.is_active !== false)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [challenges],
  );

  const canRandomAssign = freeTeams.length > 0 && assignableChallenges.length > 0;

  const canAssign = Boolean(selectedPlayingId || playings[0]);

  const challengeOptions = useMemo(
    () =>
      [...challenges]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => ({ id: c.id, name: c.name })),
    [challenges],
  );

  const rows: MatchupRow[] = useMemo(
    () =>
      [...platformTeams]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((team) => ({
          id: team.id,
          team,
          assignment: enrolledByTeamId.get(team.id) ?? null,
        })),
    [platformTeams, enrolledByTeamId],
  );

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (filters.paired === "yes" && !r.assignment) return false;
      if (filters.paired === "no" && r.assignment) return false;
      if (
        filters.challenge &&
        (!r.assignment || r.assignment.challenge !== filters.challenge)
      )
        return false;
      if (filters.machine === "yes" && !r.assignment?.machine_ip) return false;
      if (filters.machine === "no" && r.assignment?.machine_ip) return false;
      return matchesQuery(
        `${r.team.name} ${r.team.team_code || ""} ${r.assignment?.challenge_name || ""} ${r.assignment?.machine_ip || ""}`,
        filters.q,
      );
    });
  }, [rows, filters]);

  const ensurePlaying = async () => {
    if (selectedPlayingId) {
      const selected = playings.find((p) => p.id === selectedPlayingId);
      if (selected) return selected;
    }
    if (playings[0]) return playings[0];
    return createAdPlaying({
      event: eventId,
      is_open: true,
      is_active: true,
    });
  };

  const assignPair = async (teamId: string, challengeId: string) => {
    if (!canWrite || !challengeId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const playing = await ensurePlaying();
      await createAdPlayingTeam({
        ad_playing: playing.id,
        team: teamId,
        challenge: challengeId,
      });
      setMessage("Matchup saved.");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign");
    } finally {
      setBusy(false);
    }
  };

  const removeAssignment = async (pt: AdPlayingTeam) => {
    if (!canWrite) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await deleteAdPlayingTeam(pt.id);
      setMessage("Matchup removed.");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove");
    } finally {
      setBusy(false);
    }
  };

  const toggleTeamActive = async (pt: AdPlayingTeam) => {
    if (!canWrite) return;
    const nextActive = pt.is_active === false;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await updateAdPlayingTeam(pt.id, { is_active: nextActive });
      setMessage(
        nextActive ? "Team activated." : "Team deactivated.",
      );
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update team",
      );
    } finally {
      setBusy(false);
    }
  };

  const randomAssign = async () => {
    if (!canWrite) return;
    if (!canAssign) {
      setError("Select a playing above first.");
      return;
    }
    if (freeTeams.length === 0) {
      setError("No free teams left to assign.");
      return;
    }
    if (assignableChallenges.length === 0) {
      setError("No active challenges to assign.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const playing = await ensurePlaying();
      // Spread challenges evenly: each is used at most once more than any other.
      const shuffled = shuffle(assignableChallenges);
      for (let i = 0; i < freeTeams.length; i += 1) {
        await createAdPlayingTeam({
          ad_playing: playing.id,
          team: freeTeams[i].id,
          challenge: shuffled[i % shuffled.length].id,
        });
      }
      setMessage(
        `Randomly paired ${freeTeams.length} team${freeTeams.length === 1 ? "" : "s"} with challenges.`,
      );
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Random assignment failed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-[var(--text)]">
            Matchups
          </h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Assign each team a challenge. Several teams can share a
            challenge: each gets its own instance (VM) of it
            {selectedPlayingId
              ? ` on playing ${selectedPlayingId.slice(0, 8)}…`
              : ""}
            .
          </p>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Free teams:{" "}
            <strong className="text-[var(--text)]">{freeTeams.length}</strong>
            {" · "}
            Active challenges:{" "}
            <strong className="text-[var(--text)]">
              {assignableChallenges.length}
            </strong>
            {" · "}
            Paired:{" "}
            <strong className="text-[var(--text)]">
              {scopedPlayingTeams.length}
            </strong>
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            title="Create a team for this event"
            onClick={() => setCreateTeamOpen(true)}
          >
            Create team
          </Button>
          <Button
            size="sm"
            disabled={busy || !canRandomAssign || !canAssign}
            title={
              !canAssign
                ? "Select a playing above first"
                : canRandomAssign
                  ? "Spread active challenges evenly over the free teams"
                  : "Needs free teams and at least one active challenge"
            }
            onClick={() => void randomAssign()}
          >
            Randomly assign
          </Button>
          </div>
        ) : null}
      </div>

      <TeamFormModal
        open={createTeamOpen}
        mode="create"
        hackathonId={hackathonId}
        onClose={() => setCreateTeamOpen(false)}
        onSaved={() => {
          setMessage("Team created for this event.");
          void onChanged();
        }}
      />

      {error ? <Alert variant="error">{error}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}

      <StickyToolbar
        footer={
          <ListPageStats>
            <ListPageStat label="Total" value={rows.length} />
            <ListPageStatsDot />
            <ListPageStat
              label="Shown"
              value={filteredRows.length}
              tone={filteredRows.length !== rows.length ? "accent" : "default"}
            />
          </ListPageStats>
        }
      >
        <FilterTextField
          label="Search"
          value={filters.q}
          onChange={(v) => setFilter("q", v)}
          placeholder="Team, challenge, IP…"
        />
        <FilterSelect
          label="Paired"
          value={filters.paired}
          onChange={(v) => setFilter("paired", v)}
        >
          <option value="">All</option>
          <option value="yes">Paired</option>
          <option value="no">Not paired</option>
        </FilterSelect>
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
          label="Machine"
          value={filters.machine}
          onChange={(v) => setFilter("machine", v)}
        >
          <option value="">All</option>
          <option value="yes">Has VM IP</option>
          <option value="no">No VM IP</option>
        </FilterSelect>
        <div className="flex shrink-0 flex-wrap items-end gap-2 pb-0.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={!hasActiveFilters}
            onClick={clearFilters}
          >
            Clear
          </Button>
        </div>
      </StickyToolbar>

      <DataTable
        rows={filteredRows}
        rowKey={(r) => r.id}
        emptyMessage="No platform teams available."
        defaultPageSize={16}
        pageSizeOptions={MATCHUP_PAGE_SIZES}
        columns={withSerialColumn(filteredRows, [
          {
            key: "team",
            header: "Team",
            render: (r) => (
              <span className="font-medium text-[var(--text)]">
                {r.team.name}
                {r.team.team_code ? (
                  <span className="ml-1 font-normal text-[var(--text-muted)]">
                    ({r.team.team_code})
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "challenge",
            header: "Challenge",
            wrap: true,
            render: (r) => {
              if (r.assignment) {
                return (
                  <span className="text-sm text-[var(--text)]">
                    {r.assignment.challenge_name ||
                      r.assignment.challenge.slice(0, 8)}
                  </span>
                );
              }

              if (!canWrite) {
                return <span className="text-[var(--text-muted)]">—</span>;
              }

              const placeholder = !canAssign
                ? "Select a playing first…"
                : assignableChallenges.length
                  ? "Select challenge…"
                  : "No active challenges";

              return (
                <SearchableSelect
                  options={assignableChallenges.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  value=""
                  disabled={
                    busy || !canAssign || assignableChallenges.length === 0
                  }
                  placeholder={placeholder}
                  emptyMessage="No matching challenges"
                  onChange={(challengeId) => {
                    if (challengeId) void assignPair(r.id, challengeId);
                  }}
                />
              );
            },
          },
          {
            key: "vm_ip",
            header: "VM IP",
            render: (r) => (
              <span className="font-mono text-sm text-[var(--text)]">
                {r.assignment?.machine_ip || "—"}
              </span>
            ),
          },
          {
            key: "active",
            header: "Active",
            render: (r) => {
              if (!r.assignment) {
                return <span className="text-[var(--text-muted)]">—</span>;
              }
              return r.assignment.is_active === false ? "no" : "yes";
            },
          },
          {
            key: "actions",
            header: "",
            sticky: "right",
            render: (r) => {
              const pt = r.assignment;
              // Only when a challenge is assigned — unpaired rows have no Remove.
              if (!canWrite || !pt?.challenge) {
                return (
                  <span className="text-xs text-[var(--text-muted)]">—</span>
                );
              }
              return (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void toggleTeamActive(pt)}
                  >
                    {pt.is_active === false ? "Activate" : "Deactivate"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void removeAssignment(pt)}
                  >
                    Remove
                  </Button>
                </div>
              );
            },
          },
        ])}
      />
    </div>
  );
}
