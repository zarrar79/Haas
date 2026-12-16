"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { PageLoader } from "@/components/ui/loader";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import { AssignedEventsPanel } from "@/features/events/assigned-events-panel";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import {
  getConsolidatedOverviewBundle,
  type OverviewAnalyticsBundle,
} from "@/features/dashboard/overview-analytics-api";
import { OverviewAnalyticsView } from "@/features/dashboard/overview-analytics-view";
import { listHackathons } from "@/features/hackathons/hackathon-api";
import { hackathonLabel } from "@/lib/display-name";
import {
  getAssignedHackathons,
  resolveAssignedEventId,
} from "@/lib/assigned-events";

const DEFAULT_PERIOD = "7d";
const ALL_EVENTS = "all";

type EventOption = { id: string; name: string };

export function HomeSessionPanel() {
  const { me, isLoading, isEventOnlyAdmin } = useHaasAccess();
  const { selectedHackathonId, setSelectedHackathonId } = useSelectedEvent();
  const [analytics, setAnalytics] = useState<OverviewAnalyticsBundle | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [filterEventId, setFilterEventId] = useState<string>(ALL_EVENTS);
  const [eventOptions, setEventOptions] = useState<EventOption[]>([]);

  const assigned = getAssignedHackathons(me);
  const primaryEventId = resolveAssignedEventId(me, selectedHackathonId);
  const showingAll = filterEventId === ALL_EVENTS;

  const loadEventOptions = useCallback(async () => {
    try {
      if (isEventOnlyAdmin) {
        const rows = getAssignedHackathons(me);
        setEventOptions(
          rows.map((row) => ({
            id: row.hackathon_id,
            name: row.hackathon_name,
          })),
        );
        return;
      }
      const { items } = await listHackathons({ show_deleted: "false" });
      setEventOptions(
        items.map((h) => ({
          id: h.id,
          name: hackathonLabel(h),
        })),
      );
    } catch {
      const rows = getAssignedHackathons(me);
      setEventOptions(
        rows.map((row) => ({
          id: row.hackathon_id,
          name: row.hackathon_name,
        })),
      );
    }
  }, [me, isEventOnlyAdmin]);

  const loadDashboards = useCallback(async () => {
    setDashboardLoading(true);
    setError(null);
    const eventId =
      filterEventId !== ALL_EVENTS ? filterEventId : undefined;
    try {
      const competition = await getConsolidatedOverviewBundle({
        period: DEFAULT_PERIOD,
        limit: "15",
        event_id: eventId,
      });
      setAnalytics(competition);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
      setAnalytics(null);
    } finally {
      setDashboardLoading(false);
    }
  }, [filterEventId]);

  useEffect(() => {
    if (!isLoading) void loadEventOptions();
  }, [isLoading, loadEventOptions]);

  useEffect(() => {
    if (!isLoading) void loadDashboards();
  }, [isLoading, loadDashboards]);

  useEffect(() => {
    if (primaryEventId && primaryEventId !== selectedHackathonId) {
      setSelectedHackathonId(primaryEventId);
    }
  }, [primaryEventId, selectedHackathonId, setSelectedHackathonId]);

  const selectOptions = useMemo(
    () =>
      eventOptions.map((event) => ({
        value: event.id,
        label: event.name,
      })),
    [eventOptions],
  );

  const selectedEventName = useMemo(() => {
    if (showingAll) return null;
    return (
      eventOptions.find((event) => event.id === filterEventId)?.name ?? null
    );
  }, [eventOptions, filterEventId, showingAll]);

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader title="Dashboard" />

      <div
        className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-3"
        role="group"
        aria-label="Filter dashboard by event"
      >
        <div className="flex min-w-0 flex-wrap items-end gap-3">
          <button
            type="button"
            onClick={() => setFilterEventId(ALL_EVENTS)}
            aria-pressed={showingAll}
            className={`inline-flex h-9 items-center rounded-[var(--radius-lg)] border px-3 text-sm font-semibold transition ${
              showingAll
                ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text)]"
                : "border-[var(--border-strong)] bg-[var(--input-bg)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
            }`}
          >
            All events
          </button>

          {!showingAll && selectedEventName ? (
            <p className="pb-2 text-xs text-[var(--text-muted)]">
              Showing{" "}
              <span className="font-semibold text-[var(--text)]">
                {selectedEventName}
              </span>
            </p>
          ) : null}
        </div>

        <label className="ml-auto flex w-full min-w-0 flex-col gap-1 sm:w-[16rem] sm:max-w-sm">
          <span className="text-xs font-medium text-[var(--text)]">Event</span>
          <SearchableSelect
            options={selectOptions}
            value={showingAll ? "" : filterEventId}
            onChange={(value) => {
              if (!value) {
                setFilterEventId(ALL_EVENTS);
                return;
              }
              setFilterEventId(value);
            }}
            placeholder="Search events…"
            searchPlaceholder="Search events…"
            emptyMessage="No events match"
            minWidthClass="w-full"
          />
        </label>
      </div>

      {isEventOnlyAdmin ? <AssignedEventsPanel /> : null}

      {isLoading || dashboardLoading ? (
        <PageLoader label="Loading dashboard analytics…" />
      ) : null}

      {error ? <Alert variant="error">{error}</Alert> : null}

      {!isLoading && !dashboardLoading && analytics ? (
        <OverviewAnalyticsView
          data={analytics}
          periodLabel={DEFAULT_PERIOD}
        />
      ) : null}

      {!isLoading &&
      !dashboardLoading &&
      !error &&
      !analytics &&
      isEventOnlyAdmin &&
      assigned.length === 0 ? (
        <div className="spark-card flex min-h-[160px] flex-col items-center justify-center gap-3 p-5 text-center">
          <p className="text-sm text-[var(--text-muted)]">
            No hackathons have been assigned to your account yet. Ask a
            platform administrator to provision access.
          </p>
        </div>
      ) : null}
    </div>
  );
}
