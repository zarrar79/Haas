"use client";

import { Alert } from "@/components/ui/alert";
import { FormCheckbox } from "@/components/ui/form-fields";
import { TextField } from "@/components/ui/text-field";
import {
  eventAllowsModeInfinite,
  modeInfiniteBlockedMessage,
} from "@/features/settings/finite-event-modes";
import type {
  ModeScheduleBlock,
  PlayingEventWindow,
  PlayingModes,
} from "@/features/settings/settings-api";

function toDatetimeLocal(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const MODE_LABELS: Record<keyof PlayingModes, string> = {
  ctf: "CTF",
  koth: "KOTH",
  attackDefense: "Attack & Defense",
};

export type ModeKey = keyof PlayingModes;

const DEFAULT_MODES: ModeKey[] = ["ctf", "koth"];

type Props = {
  event: PlayingEventWindow | null | undefined;
  modes: PlayingModes | undefined;
  scheduleOrder: string[] | undefined;
  canWrite: boolean;
  /** Show Hackathon · Event envelope editors. Default true. */
  showEvent?: boolean;
  /** Which mode cards to show. Default CTF + KOTH. Pass `[]` for event window only. */
  visibleModes?: ModeKey[];
  onEventChange: (patch: Partial<PlayingEventWindow>) => void;
  onEventDatetimeChange: (field: "start" | "end", localValue: string) => void;
  onModeChange: (
    key: keyof PlayingModes,
    patch: Partial<ModeScheduleBlock>,
  ) => void;
  onModeDatetimeChange: (
    key: keyof PlayingModes,
    field: "start" | "end",
    localValue: string,
  ) => void;
};

export function PlayingModeScheduleBoard({
  event,
  modes,
  scheduleOrder,
  canWrite,
  showEvent = true,
  visibleModes,
  onEventChange,
  onEventDatetimeChange,
  onModeChange,
  onModeDatetimeChange,
}: Props) {
  const modeKeys = visibleModes ?? DEFAULT_MODES;
  const order = (scheduleOrder?.length ? scheduleOrder : modeKeys).filter(
    (key) => modeKeys.includes(key as ModeKey),
  );
  const allowModeInfinite = eventAllowsModeInfinite(event);

  return (
    <div
      className={
        modeKeys.length > 0
          ? "space-y-5 border-t border-[var(--border)] pt-4"
          : "space-y-3"
      }
    >
      {showEvent ? (
        <div className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-4">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Hackathon · Event
          </h3>
          <div className="flex flex-wrap gap-4">
            <FormCheckbox
              label="Infinite event"
              checked={Boolean(event?.isInfinite)}
              disabled={!canWrite}
              onChange={(checked) => onEventChange({ isInfinite: checked })}
            />
            <FormCheckbox
              label="Event paused (freezes all modes)"
              checked={Boolean(event?.isPaused)}
              disabled={!canWrite}
              onChange={(checked) => onEventChange({ isPaused: checked })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Event start"
              name="event_start"
              type="datetime-local"
              disabled={!canWrite || Boolean(event?.isInfinite)}
              value={toDatetimeLocal(event?.start)}
              onChange={(e) => onEventDatetimeChange("start", e.target.value)}
            />
            <TextField
              label="Event end"
              name="event_end"
              type="datetime-local"
              disabled={!canWrite || Boolean(event?.isInfinite)}
              value={toDatetimeLocal(event?.end)}
              onChange={(e) => onEventDatetimeChange("end", e.target.value)}
            />
          </div>
        </div>
      ) : null}

      {modeKeys.length > 1 ? (
        <div>
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Mode schedule order
          </h3>
          <p className="mt-2 flex flex-wrap gap-2 text-xs">
            {order.map((key, i) => (
              <span
                key={key}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-medium text-[var(--text)]"
              >
                {i + 1}. {MODE_LABELS[key as keyof PlayingModes] ?? key}
              </span>
            ))}
            {!order.length ? (
              <span className="text-[var(--text-muted)]">
                No scheduled modes yet.
              </span>
            ) : null}
          </p>
        </div>
      ) : null}

      {modeKeys.length > 0 ? (
      <div>
        {modeKeys.length > 1 ? (
          <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">
            Mode times
          </h3>
        ) : null}
        <div
          className={`grid gap-3 ${modeKeys.length > 1 ? "lg:grid-cols-2" : "lg:grid-cols-1"} ${modeKeys.length > 2 ? "xl:grid-cols-3" : ""}`}
        >
          {modeKeys.map((key) => {
            const block = modes?.[key] ?? {};
            const phase = block.phase ?? "not_set";
            const modeLabel = MODE_LABELS[key];
            // CTF has a real isInfinite flag; KOTH/A&D treat "no end" as infinite.
            const showInfinite = key === "ctf" || key === "koth" || key === "attackDefense";
            const storedInfinite =
              key === "ctf"
                ? Boolean(block.isInfinite)
                : Boolean(block.isInfinite) ||
                  (!block.end && Boolean(block.start));
            // Finite Event: never treat a mode as infinite in the UI.
            const modeIsInfinite = allowModeInfinite && storedInfinite;
            const kothNeedsSession =
              key === "koth" && !block.sessionId && !block.start && !block.end;
            const infiniteBlocked = !allowModeInfinite;
            return (
              <div
                key={key}
                className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[var(--text)]">
                    {modeLabel} time
                  </h4>
                  <span className="shrink-0 text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                    {phase}
                    {block.isOpen ? " · open" : ""}
                  </span>
                </div>
                {kothNeedsSession ? (
                  <p className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] text-[var(--text-muted)]">
                    No active KOTH session yet — create one under KOTH, then set
                    the round times here.
                  </p>
                ) : null}
                {key !== "koth" ? (
                  <FormCheckbox
                    label="Enabled"
                    checked={Boolean(block.enabled)}
                    disabled={!canWrite}
                    onChange={(checked) =>
                      onModeChange(key, { enabled: checked })
                    }
                  />
                ) : null}
                {showInfinite ? (
                  <div className="space-y-2">
                    <FormCheckbox
                      label={`Infinite ${modeLabel}`}
                      checked={modeIsInfinite}
                      disabled={!canWrite || infiniteBlocked || kothNeedsSession}
                      onChange={(checked) => {
                        if (checked && infiniteBlocked) return;
                        if (key === "ctf") {
                          onModeChange(key, { isInfinite: checked });
                          return;
                        }
                        // KOTH / A&D: infinite ⇒ clear end; finite ⇒ keep start, require end.
                        onModeChange(key, {
                          isInfinite: checked,
                          ...(checked ? { end: null } : {}),
                        });
                      }}
                    />
                    {infiniteBlocked ? (
                      <Alert variant="info">
                        {modeInfiniteBlockedMessage(modeLabel)}
                      </Alert>
                    ) : null}
                  </div>
                ) : null}
                <FormCheckbox
                  label={`${modeLabel} paused`}
                  checked={Boolean(block.isPaused)}
                  disabled={!canWrite || (key === "koth" && kothNeedsSession)}
                  onChange={(checked) =>
                    onModeChange(key, { isPaused: checked })
                  }
                />
                <TextField
                  label={`${modeLabel} start`}
                  name={`${key}_start`}
                  type="datetime-local"
                  disabled={
                    !canWrite ||
                    modeIsInfinite ||
                    (key === "koth" && kothNeedsSession)
                  }
                  value={toDatetimeLocal(block.start)}
                  onChange={(e) =>
                    onModeDatetimeChange(key, "start", e.target.value)
                  }
                />
                <TextField
                  label={`${modeLabel} end`}
                  name={`${key}_end`}
                  type="datetime-local"
                  disabled={
                    !canWrite ||
                    modeIsInfinite ||
                    (key === "koth" && kothNeedsSession)
                  }
                  value={toDatetimeLocal(block.end)}
                  onChange={(e) =>
                    onModeDatetimeChange(key, "end", e.target.value)
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
      ) : null}
    </div>
  );
}
