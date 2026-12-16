"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { resolveEventWorkspaceNavigation } from "@/components/shell/nav-utils";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useEffectiveHackathonId } from "@/features/events/use-effective-hackathon-id";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import { listHackathons } from "@/features/hackathons/hackathon-api";
import { hackathonLabel } from "@/lib/display-name";

type HeaderEventPickerProps = {
  className?: string;
  /** Stretch to the parent width (used in the compact header row). */
  fill?: boolean;
};

export function HeaderEventPicker({
  className = "",
  fill = false,
}: HeaderEventPickerProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { selectedHackathonId, setSelectedHackathonId } = useSelectedEvent();
  const effectiveHackathonId = useEffectiveHackathonId();
  const hackathonId = effectiveHackathonId ?? selectedHackathonId;
  const [events, setEvents] = useState<{ id: string; label: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      setIsLoading(true);
      try {
        const { items } = await listHackathons({ show_deleted: "false" });
        setEvents(
          items.map((h) => ({
            id: h.id,
            label: hackathonLabel(h),
          })),
        );
      } catch {
        setEvents([]);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  function onEventChange(nextId: string) {
    if (!nextId) {
      setSelectedHackathonId(null);
      return;
    }
    setSelectedHackathonId(nextId);
    router.push(resolveEventWorkspaceNavigation(pathname, nextId));
  }

  const options = useMemo(
    () => [
      {
        value: "",
        label: isLoading ? "Loading…" : "Select event…",
      },
      ...events.map((h) => ({ value: h.id, label: h.label })),
    ],
    [events, isLoading],
  );

  const triggerClass = `appearance-none truncate rounded-[var(--radius-sm)] border bg-[var(--surface-raised)] py-0 pl-2.5 pr-7 text-[0.6875rem] font-semibold leading-none text-[var(--text)] shadow-[var(--shadow-sm)] transition focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] xl:pl-3 xl:text-[0.75rem] ${
    fill
      ? "h-10 w-full max-w-none"
      : "h-9 max-w-[7.5rem] sm:h-[42px] sm:max-w-[10rem] xl:max-w-[12.5rem]"
  } ${
    hackathonId
      ? "border-[var(--border-strong)] hover:border-[var(--accent)]"
      : "border-[var(--warning)]/50 hover:border-[var(--warning)]"
  }`;

  return (
    <div
      className={`relative block min-w-0 ${fill ? "w-full" : "shrink-0"} ${className}`}
      title="Select event workspace"
    >
      <span className="sr-only">Active event</span>
      <SearchableSelect
        options={options}
        value={hackathonId ?? ""}
        onChange={onEventChange}
        disabled={isLoading}
        placeholder={isLoading ? "Loading…" : "Select event…"}
        searchPlaceholder="Search events…"
        minWidthClass={fill ? "w-full" : "w-auto"}
        triggerClassName={triggerClass}
      />
    </div>
  );
}
