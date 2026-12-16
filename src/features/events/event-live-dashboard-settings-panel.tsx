"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { BiSearch } from "react-icons/bi";

import { Alert } from "@/components/ui/alert";
import { FORM_CONTROL_CLASS } from "@/components/ui/form-control";
import { FormSkeleton } from "@/components/ui/skeleton";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import {
  getLiveDashboardTabs,
  patchLiveDashboardTabs,
  type LiveDashboardTab,
} from "@/features/events/live-dashboard-tabs-api";
import { redirectIfUnauthorized } from "@/lib/client-api";

export type EventLiveDashboardSettingsHandle = {
  save: () => Promise<void>;
};

type Props = {
  hackathonId: string;
  disabled?: boolean;
};

function coerceEnabled(tab: LiveDashboardTab): boolean {
  return Boolean(tab.is_enabled ?? tab.isEnabled);
}

export const EventLiveDashboardSettingsPanel = forwardRef<
  EventLiveDashboardSettingsHandle,
  Props
>(function EventLiveDashboardSettingsPanel(
  { hackathonId, disabled = false },
  ref,
) {
  const router = useRouter();
  const { canMutateEvent } = useHaasAccess();
  const canWrite = canMutateEvent(hackathonId) && !disabled;

  const [tabs, setTabs] = useState<LiveDashboardTab[]>([]);
  const [viewOnDashboard, setViewOnDashboard] = useState(false);
  const [tabQuery, setTabQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getLiveDashboardTabs(hackathonId);
      setViewOnDashboard(Boolean(data.view_on_dashboard));
      setTabs(
        (data.tabs || []).map((t) => ({
          ...t,
          is_enabled: coerceEnabled(t),
        })),
      );
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load live dashboard settings",
      );
    } finally {
      setIsLoading(false);
    }
  }, [hackathonId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredTabs = useMemo(() => {
    const q = tabQuery.trim().toLowerCase();
    if (!q) return tabs;
    return tabs.filter((t) => {
      const haystack = [t.label, t.name, t.group]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [tabQuery, tabs]);

  const navigationTabs = useMemo(
    () => filteredTabs.filter((t) => t.group !== "overview_cards"),
    [filteredTabs],
  );
  const overviewCards = useMemo(
    () => filteredTabs.filter((t) => t.group === "overview_cards"),
    [filteredTabs],
  );

  function toggleTab(name: string, enabled: boolean) {
    setTabs((prev) =>
      prev.map((t) => (t.name === name ? { ...t, is_enabled: enabled } : t)),
    );
  }

  useImperativeHandle(
    ref,
    () => ({
      async save() {
        if (!canWrite) return;
        setError(null);
        try {
          const updated = await patchLiveDashboardTabs(hackathonId, {
            view_on_dashboard: viewOnDashboard,
            tabs: tabs.map((t) => ({
              name: t.name,
              is_enabled: coerceEnabled(t),
            })),
          });
          setViewOnDashboard(Boolean(updated.view_on_dashboard));
          setTabs(
            (updated.tabs || []).map((t) => ({
              ...t,
              is_enabled: coerceEnabled(t),
            })),
          );
        } catch (err) {
          if (redirectIfUnauthorized(err, router)) return;
          const message =
            err instanceof Error ? err.message : "Failed to save settings";
          setError(message);
          throw err instanceof Error ? err : new Error(message);
        }
      },
    }),
    [canWrite, hackathonId, router, tabs, viewOnDashboard],
  );

  if (isLoading) {
    return <FormSkeleton fields={6} />;
  }

  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
          Live dashboard display
        </h2>
      </div>

      {error ? (
        <div className="mb-4">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}

      <label className="mb-4 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-3 text-sm text-[var(--text)]">
        <input
          type="checkbox"
          className="h-4 w-4 shrink-0"
          checked={viewOnDashboard}
          onChange={(e) => setViewOnDashboard(e.target.checked)}
          disabled={!canWrite}
        />
        <span className="font-medium">Show this event on the live dashboard</span>
      </label>

      <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Navigation tabs & overview cards
          </h3>
          <label className="relative block w-full max-w-[12rem]">
            <span className="sr-only">Search tabs and cards</span>
            <BiSearch
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-[var(--accent)]"
              aria-hidden
            />
            <input
              type="search"
              value={tabQuery}
              onChange={(e) => setTabQuery(e.target.value)}
              placeholder="Search…"
              className={`${FORM_CONTROL_CLASS} !border-[var(--border-strong)] !bg-[var(--surface)] !py-1.5 !pl-8 !pr-2 !text-xs !font-medium !shadow-[var(--shadow-sm)] focus:!border-[var(--accent)] focus:!ring-1 focus:!ring-[var(--accent)]`}
            />
          </label>
        </div>
        <div className="haas-thin-scroll max-h-56 overflow-y-auto overscroll-contain pr-0.5">
          <div className="grid gap-4 sm:grid-cols-2">
            <TabToggleGroup
              title="Navigation tabs"
              tabs={navigationTabs}
              emptyLabel={
                tabQuery.trim()
                  ? "No matching navigation tabs."
                  : "None available."
              }
              disabled={!canWrite}
              onToggle={toggleTab}
            />
            <TabToggleGroup
              title="Overview cards"
              tabs={overviewCards}
              emptyLabel={
                tabQuery.trim()
                  ? "No matching overview cards."
                  : "None available."
              }
              disabled={!canWrite}
              onToggle={toggleTab}
            />
          </div>
        </div>
      </div>
    </div>
  );
});

function TabToggleGroup({
  title,
  tabs,
  emptyLabel = "None available.",
  disabled,
  onToggle,
}: {
  title: string;
  tabs: LiveDashboardTab[];
  emptyLabel?: string;
  disabled: boolean;
  onToggle: (name: string, enabled: boolean) => void;
}) {
  if (!tabs.length) {
    return (
      <div>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          {title}
        </h4>
        <p className="text-xs text-[var(--text-muted)]">{emptyLabel}</p>
      </div>
    );
  }
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        {title}
      </h4>
      <ul className="space-y-2">
        {tabs.map((tab) => (
          <li key={tab.name}>
            <label className="flex items-center justify-between gap-3 text-sm text-[var(--text)]">
              <span>{tab.label || tab.name}</span>
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0"
                checked={coerceEnabled(tab)}
                onChange={(e) => onToggle(tab.name, e.target.checked)}
                disabled={disabled}
              />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
