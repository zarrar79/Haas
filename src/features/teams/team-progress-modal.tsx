"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/ui/modal-shell";
import { FormSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  getTeamReport,
  type TeamReport,
} from "@/features/teams/team-api";
import { formatPersonName } from "@/lib/display-name";
import { formatDate } from "@/lib/format";

type Props = {
  open: boolean;
  hackathonId: string;
  teamId: string | null;
  teamName?: string | null;
  onClose: () => void;
};

function formatNum(n: number) {
  return new Intl.NumberFormat().format(n || 0);
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text)]">
        {value}
      </p>
    </div>
  );
}

export function TeamProgressModal({
  open,
  hackathonId,
  teamId,
  teamName,
  onClose,
}: Props) {
  const [data, setData] = useState<TeamReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!open || !hackathonId || !teamId) return;
    setIsLoading(true);
    setError(null);
    try {
      setData(await getTeamReport(hackathonId, teamId));
    } catch (err) {
      setData(null);
      setError(
        err instanceof Error ? err.message : "Failed to load team progress",
      );
    } finally {
      setIsLoading(false);
    }
  }, [open, hackathonId, teamId]);

  useEffect(() => {
    if (!open) {
      setData(null);
      setError(null);
      return;
    }
    void load();
  }, [open, load]);

  const titleName = data?.team?.name || teamName || "Team";
  const totals = data?.totals;
  const progressPct = useMemo(() => {
    const total = totals?.challenges_total ?? 0;
    const solved = totals?.challenges_solved ?? 0;
    if (total <= 0) return null;
    return Math.round((solved / total) * 100);
  }, [totals]);

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      panelClassName="max-w-4xl"
      zIndexClass="z-[60]"
      ariaLabel={`Progress for ${titleName}`}
    >
      <div className="border-b border-[var(--border)] px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Team progress
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[var(--text)]">
              {titleName}
            </h2>
            {data?.team?.team_code ? (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Code {data.team.team_code}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void load()}
              disabled={isLoading || !teamId}
            >
              Refresh
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>

      <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto px-5 py-4">
        {error ? <Alert variant="error">{error}</Alert> : null}

        {isLoading && !data ? (
          <div className="space-y-3">
            <FormSkeleton fields={3} />
            <TableSkeleton columns={4} rows={4} />
          </div>
        ) : null}

        {data && totals ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Total points" value={formatNum(totals.score ?? 0)} />
              <Stat
                label="Challenges"
                value={`${formatNum(totals.challenges_solved ?? 0)} / ${formatNum(totals.challenges_total ?? 0)}`}
              />
              <Stat
                label="Progress"
                value={progressPct == null ? "—" : `${progressPct}%`}
              />
              <Stat label="Valid solves" value={formatNum(totals.solves ?? 0)} />
              <Stat
                label="First blood"
                value={`+${formatNum(totals.first_blood ?? 0)}`}
              />
              <Stat
                label="Machines"
                value={formatNum(totals.active_machines ?? 0)}
              />
            </div>

            {progressPct != null ? (
              <div className="h-2 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--bg)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${Math.min(progressPct, 100)}%` }}
                />
              </div>
            ) : null}

            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Members ({data.members?.length ?? 0})
              </h3>
              {data.members?.length ? (
                <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-sm)] border border-[var(--border)]">
                  {data.members.map((m) => (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <span className="text-[var(--text)]">
                        {formatPersonName(m.user_detail, m.user || "—")}
                        {m.is_captain ? (
                          <span className="ml-2 inline-flex">
                            <Badge>Captain</Badge>
                          </span>
                        ) : null}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        {m.user_detail?.email || m.user_detail?.username || ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">No members.</p>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Challenges
              </h3>
              {data.by_challenge?.length ? (
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-[var(--bg)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Challenge</th>
                        <th className="px-3 py-2 font-semibold">Status</th>
                        <th className="px-3 py-2 font-semibold">Category</th>
                        <th className="px-3 py-2 font-semibold text-right">
                          Points
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {data.by_challenge.map((row) => (
                        <tr key={row.challenge_id || row.challenge__name}>
                          <td className="px-3 py-2 text-[var(--text)]">
                            {row.challenge__name || "—"}
                            {row.difficulty ? (
                              <span className="ml-2 text-xs text-[var(--text-muted)]">
                                {row.difficulty}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">
                            {row.solved ? (
                              <Badge tone="success">Solved</Badge>
                            ) : (
                              <Badge>Open</Badge>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[var(--text-muted)]">
                            {row.category || "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-[var(--text)]">
                            {formatNum(row.points ?? row.total ?? 0)}
                            {(row.first_blood ?? 0) > 0 ? (
                              <span className="ml-1 text-xs font-medium text-[var(--success,#16a34a)]">
                                FB
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  No challenges on this event yet.
                </p>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Recent valid scores
              </h3>
              {data.recent_scores?.length ? (
                <ul className="max-h-56 divide-y divide-[var(--border)] overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                  {data.recent_scores.map((s) => (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium text-[var(--text)]">
                          {s.challenge || "—"}
                        </span>
                        {s.question ? (
                          <span className="text-[var(--text-muted)]">
                            {" "}
                            · {s.question}
                          </span>
                        ) : null}
                        {s.user ? (
                          <span className="text-[var(--text-muted)]">
                            {" "}
                            · {s.user}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <span className="font-semibold tabular-nums text-[var(--text)]">
                          {formatNum(s.points ?? s.score ?? 0)}
                        </span>
                        <p className="text-xs text-[var(--text-muted)]">
                          {formatDate(s.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  No valid scores yet.
                </p>
              )}
            </section>
          </>
        ) : null}
      </div>
    </ModalShell>
  );
}
