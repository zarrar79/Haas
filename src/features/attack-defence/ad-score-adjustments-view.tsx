"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { FormInput, FormSelect, FormTextarea } from "@/components/ui/form-fields";
import {
  ListPageStat,
  ListPageStats,
  ListPageStatsDot,
} from "@/components/ui/list-page-stats";
import { ModalShell } from "@/components/ui/modal-shell";
import { usePlatformDialog } from "@/components/ui/platform-dialog-provider";
import { FilterSelect, StickyToolbar } from "@/components/ui/sticky-toolbar";
import {
  createAdScoreAdjustment,
  listAdPlayingTeams,
  listAdPlayings,
  listAdRounds,
  listAdScoreAdjustments,
  removeAdScoreAdjustment,
  type AdPlayingTeam,
  type AdRound,
  type AdScoreAdjustment,
} from "@/features/attack-defence/attack-defence-api";
import { redirectIfUnauthorized } from "@/lib/client-api";
import { formatDate } from "@/lib/format";

type Props = {
  eventId: string;
  canWrite: boolean;
};

const EMPTY_FORM = { team: "", round: "", points: "", reason: "" };

/** Default round for a team score change: ongoing, else latest. */
function defaultRoundId(rounds: AdRound[]): string {
  const ongoing = rounds.find((r) => r.round_status === "ongoing");
  const latest = [...rounds].sort((a, b) => b.round_number - a.round_number)[0];
  return (ongoing ?? latest)?.id ?? "";
}

/**
 * Team score edits (penalties, corrections) for the event's active playing.
 * Each lands in one round's bonus; removing one keeps it on record.
 */
export function AdScoreAdjustmentsView({ eventId, canWrite }: Props) {
  const router = useRouter();
  const { confirm } = usePlatformDialog();
  const [adjustments, setAdjustments] = useState<AdScoreAdjustment[]>([]);
  const [teams, setTeams] = useState<AdPlayingTeam[]>([]);
  const [rounds, setRounds] = useState<AdRound[]>([]);
  const [show, setShow] = useState<"active" | "all">("active");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const fail = useCallback(
    (err: unknown, fallback: string) => {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : fallback);
    },
    [router],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const [rows, playings] = await Promise.all([
        listAdScoreAdjustments({ event: eventId }),
        listAdPlayings({ event: eventId, is_active: "true" }),
      ]);
      setAdjustments(rows);
      const playing = playings[0];
      if (!playing) {
        setTeams([]);
        setRounds([]);
        return;
      }
      const [pts, rs] = await Promise.all([
        listAdPlayingTeams({ ad_playing: playing.id, is_active: "true" }),
        listAdRounds({ ad_playing: playing.id }),
      ]);
      setTeams(pts);
      setRounds(rs);
    } catch (err) {
      fail(err, "Failed to load team scores");
    }
  }, [eventId, fail]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(
    () => (show === "all" ? adjustments : adjustments.filter((a) => a.is_active)),
    [adjustments, show],
  );

  const openForm = () => {
    setForm({ ...EMPTY_FORM, round: defaultRoundId(rounds) });
    setFormOpen(true);
  };

  const points = Number(form.points);
  const formValid =
    !!form.team && Number.isInteger(points) && points !== 0 && !!form.reason.trim();

  const submit = async () => {
    if (!formValid) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await createAdScoreAdjustment({
        playing_team: form.team,
        round: form.round || undefined,
        points,
        reason: form.reason.trim(),
      });
      setFormOpen(false);
      setMessage("Team score updated for that round.");
      await load();
    } catch (err) {
      fail(err, "Could not update team score");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: AdScoreAdjustment) => {
    const ok = await confirm({
      title: "Remove score change?",
      message: `${row.points > 0 ? "+" : ""}${row.points} for ${row.team_name || "the team"} in round ${row.round_number ?? "?"} stops counting. It stays on record.`,
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await removeAdScoreAdjustment(row.id);
      setMessage("Score change removed; the team's round score is updated.");
      await load();
    } catch (err) {
      fail(err, "Could not remove score change");
    } finally {
      setBusy(false);
    }
  };

  const sortedRounds = useMemo(
    () => [...rounds].sort((a, b) => b.round_number - a.round_number),
    [rounds],
  );

  return (
    <div className="space-y-3">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}

      <StickyToolbar
        footer={
          <ListPageStats>
            <ListPageStat label="Total" value={adjustments.length} />
            <ListPageStatsDot />
            <ListPageStat label="Shown" value={shown.length} />
          </ListPageStats>
        }
      >
        <FilterSelect
          label="Show"
          value={show}
          onChange={(v) => setShow(v === "all" ? "all" : "active")}
        >
          <option value="active">Counting</option>
          <option value="all">All, incl. removed</option>
        </FilterSelect>
        <div className="flex shrink-0 flex-wrap items-end gap-2 pb-0.5">
          {canWrite ? (
            <Button
              size="sm"
              disabled={busy || teams.length === 0 || rounds.length === 0}
              onClick={openForm}
            >
              Update team score
            </Button>
          ) : null}
        </div>
      </StickyToolbar>

      <DataTable
        rows={shown}
        rowKey={(r) => r.id}
        emptyMessage="No team score changes yet."
        columns={[
          { key: "round", header: "Round", render: (r) => String(r.round_number ?? "—") },
          { key: "team", header: "Team", render: (r) => r.team_name || r.playing_team.slice(0, 8) },
          {
            key: "points",
            header: "Points",
            render: (r) => `${r.points > 0 ? "+" : ""}${r.points}`,
          },
          { key: "reason", header: "Reason", wrap: true, render: (r) => r.reason },
          { key: "by", header: "By", render: (r) => r.created_by_username || "—" },
          {
            key: "at",
            header: "When",
            render: (r) => (r.created_at ? formatDate(r.created_at) : "—"),
          },
          {
            key: "state",
            header: "State",
            render: (r) => (r.is_active ? "counting" : "removed"),
          },
          {
            key: "actions",
            header: "",
            sticky: "right",
            render: (r) =>
              canWrite && r.is_active ? (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void remove(r)}
                  >
                    Remove
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />

      <ModalShell
        open={formOpen}
        onClose={() => setFormOpen(false)}
        ariaLabel="Update team score"
      >
        <div className="border-b border-[var(--border)] px-4 py-3">
          <h3 className="text-sm font-semibold text-[var(--text)]">Update team score</h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Adds points to the team&apos;s round score. Players see the points, not the reason.
          </p>
        </div>
        <div className="space-y-3 px-4 py-4">
          <FormSelect
            label="Team"
            required
            value={form.team}
            onChange={(v) => setForm((f) => ({ ...f, team: v }))}
          >
            <option value="">Choose a team</option>
            {teams.map((pt) => (
              <option key={pt.id} value={pt.id}>
                {pt.team_name || pt.team.slice(0, 8)}
              </option>
            ))}
          </FormSelect>
          <FormSelect
            label="Round"
            value={form.round}
            onChange={(v) => setForm((f) => ({ ...f, round: v }))}
          >
            {sortedRounds.map((r) => (
              <option key={r.id} value={r.id}>
                Round {r.round_number}
                {r.round_status === "ongoing" ? " (ongoing)" : ""}
              </option>
            ))}
          </FormSelect>
          <FormInput
            label="Points (negative deducts)"
            required
            type="number"
            step={1}
            value={form.points}
            onChange={(v) => setForm((f) => ({ ...f, points: v }))}
          />
          <FormTextarea
            label="Reason"
            required
            rows={3}
            value={form.reason}
            onChange={(v) => setForm((f) => ({ ...f, reason: v }))}
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--border)] px-4 py-3">
          <Button size="sm" variant="secondary" onClick={() => setFormOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" disabled={busy || !formValid} onClick={() => void submit()}>
            Save
          </Button>
        </div>
      </ModalShell>
    </div>
  );
}
