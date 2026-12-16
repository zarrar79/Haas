"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormCheckbox, FormTextarea } from "@/components/ui/form-fields";
import { PageLoader } from "@/components/ui/loader";
import {
  getPlatformSettings,
  patchPlatformSettings,
  type PlatformSettings,
} from "@/features/system/system-api";
import { redirectIfUnauthorized } from "@/lib/client-api";

const DEFAULT_IDLE_MINUTES = 1440; // 24 hours

function splitIdle(totalMinutes: number): { hours: number; minutes: number } {
  const total = Math.max(0, Math.floor(Number(totalMinutes) || 0));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

function joinIdle(hours: number, minutes: number): number {
  const h = Math.max(0, Math.floor(Number(hours) || 0));
  const m = Math.max(0, Math.min(59, Math.floor(Number(minutes) || 0)));
  return h * 60 + m;
}

function idleLabel(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return "disabled";
  const { hours, minutes } = splitIdle(totalMinutes);
  if (hours <= 0) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  if (minutes <= 0) return `${hours} hour${hours === 1 ? "" : "s"}`;
  return `${hours}h ${minutes}m`;
}

export function SystemPlatformSettingsView() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [isLmsEnabled, setIsLmsEnabled] = useState(true);
  const [lmsDisabledMessage, setLmsDisabledMessage] = useState("");
  const [requireRegistrationApproval, setRequireRegistrationApproval] =
    useState(false);
  const [idleMinutesTotal, setIdleMinutesTotal] = useState(DEFAULT_IDLE_MINUTES);
  const [idleHours, setIdleHours] = useState(
    String(splitIdle(DEFAULT_IDLE_MINUTES).hours),
  );
  const [idleMinutesPart, setIdleMinutesPart] = useState(
    String(splitIdle(DEFAULT_IDLE_MINUTES).minutes),
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const applyIdleTotal = useCallback((total: number) => {
    const safe = Math.max(0, Math.floor(Number(total) || 0));
    const parts = splitIdle(safe);
    setIdleMinutesTotal(safe);
    setIdleHours(String(parts.hours));
    setIdleMinutesPart(String(parts.minutes));
  }, []);

  const applySettings = useCallback(
    (row: PlatformSettings) => {
      setIsLmsEnabled(Boolean(row.is_lms_enabled));
      setLmsDisabledMessage(row.lms_disabled_message || "");
      setRequireRegistrationApproval(
        Boolean(row.require_registration_approval),
      );
      const minutes = Number.isFinite(row.disposable_namespace_idle_minutes)
        ? Number(row.disposable_namespace_idle_minutes)
        : DEFAULT_IDLE_MINUTES;
      applyIdleTotal(minutes);
      setUpdatedAt(row.updated_at ?? null);
    },
    [applyIdleTotal],
  );

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      applySettings(await getPlatformSettings());
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(
        err instanceof Error ? err.message : "Failed to load platform settings",
      );
    } finally {
      setIsLoading(false);
    }
  }, [applySettings, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const idleSummary = useMemo(
    () => idleLabel(idleMinutesTotal),
    [idleMinutesTotal],
  );

  function onHoursChange(raw: string) {
    setIdleHours(raw);
    const hours = Number(raw);
    const minutes = Number(idleMinutesPart);
    if (!Number.isFinite(hours) || hours < 0) {
      applyIdleTotal(joinIdle(0, minutes));
      return;
    }
    applyIdleTotal(joinIdle(hours, minutes));
  }

  function onMinutesChange(raw: string) {
    setIdleMinutesPart(raw);
    const hours = Number(idleHours);
    const minutes = Number(raw);
    if (!Number.isFinite(minutes) || minutes < 0) {
      applyIdleTotal(joinIdle(hours, 0));
      return;
    }
    // Allow typing values >= 60 by carrying into hours on blur/save via joinIdle clamp;
    // while typing, keep raw and recompute total with carry.
    if (minutes >= 60) {
      const carryHours = Math.floor(minutes / 60);
      const rem = minutes % 60;
      applyIdleTotal(joinIdle((Number.isFinite(hours) ? hours : 0) + carryHours, rem));
      return;
    }
    applyIdleTotal(joinIdle(hours, minutes));
  }

  async function onSave() {
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      // Recompute from current inputs so unsynced typing is not lost.
      const total = joinIdle(Number(idleHours), Number(idleMinutesPart));
      const row = await patchPlatformSettings({
        is_lms_enabled: isLmsEnabled,
        lms_disabled_message: lmsDisabledMessage,
        require_registration_approval: requireRegistrationApproval,
        disposable_namespace_idle_minutes: Math.max(0, total),
      });
      applySettings(row);
      setSuccess("Platform settings saved.");
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(
        err instanceof Error ? err.message : "Failed to save platform settings",
      );
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <PageLoader label="Loading platform settings…" variant="form" />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-[var(--text)]">
          Platform settings
        </h2>
        <Badge tone={isLmsEnabled ? "success" : "warning"}>
          LMS {isLmsEnabled ? "enabled" : "disabled"}
        </Badge>
        <Badge tone={requireRegistrationApproval ? "warning" : "success"}>
          Registration approval{" "}
          {requireRegistrationApproval ? "required" : "auto"}
        </Badge>
        {updatedAt ? (
          <span className="text-xs text-[var(--text-muted)]">
            Updated {new Date(updatedAt).toLocaleString()}
          </span>
        ) : null}
      </div>

      <p className="text-sm text-[var(--text-muted)]">
        These settings apply to the whole platform — not a single hackathon.
      </p>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {success ? <Alert variant="success">{success}</Alert> : null}

      <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <FormCheckbox
          label="Enable LMS / Academy"
          checked={isLmsEnabled}
          onChange={setIsLmsEnabled}
          disabled={isSaving}
        />
        <p className="-mt-2 text-xs text-[var(--text-muted)]">
          When off, the player portal hides LMS navigation and shows the
          disabled message below.
        </p>

        <FormTextarea
          label="LMS disabled message"
          value={lmsDisabledMessage}
          onChange={setLmsDisabledMessage}
          rows={3}
          disabled={isSaving}
          placeholder="Learning Management System is currently disabled."
        />

        <div className="space-y-2 border-t border-[var(--border)] pt-4">
          <FormCheckbox
            label="Require admin approval for new registrations"
            checked={requireRegistrationApproval}
            onChange={setRequireRegistrationApproval}
            disabled={isSaving}
          />
          <p className="-mt-2 text-xs text-[var(--text-muted)]">
            When on, every new self-registered player must be approved under
            System → Users before they can sign in. When off, new accounts are
            auto-approved after email verification.
          </p>
        </div>

        <div className="space-y-2 border-t border-[var(--border)] pt-4">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Live solo namespace idle timeout
          </h3>
       

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5 text-sm text-[var(--text)]">
              <span className="font-medium">Hours</span>
              <input
                type="number"
                min={0}
                step={1}
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
                value={idleHours}
                onChange={(e) => onHoursChange(e.target.value)}
                disabled={isSaving}
              />
            </label>
            <label className="block space-y-1.5 text-sm text-[var(--text)]">
              <span className="font-medium">Minutes</span>
              <input
                type="number"
                min={0}
                max={59}
                step={1}
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
                value={idleMinutesPart}
                onChange={(e) => onMinutesChange(e.target.value)}
                disabled={isSaving}
              />
            </label>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            Total: {idleMinutesTotal} minute
            {idleMinutesTotal === 1 ? "" : "s"} ({idleSummary}).
          </p>

          <div className="flex flex-wrap gap-2">
            {[
              { label: "24h", total: 24 * 60 },
              { label: "12h", total: 12 * 60 },
              { label: "6h", total: 6 * 60 },
              { label: "1h", total: 60 },
              { label: "30m", total: 30 },
              { label: "15m", total: 15 },
              { label: "Off", total: 0 },
            ].map((preset) => (
              <Button
                key={preset.label}
                size="sm"
                variant="secondary"
                disabled={isSaving}
                onClick={() => applyIdleTotal(preset.total)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void onSave()} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save settings"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void load()}
            disabled={isSaving}
          >
            Refresh
          </Button>
        </div>
      </div>
    </div>
  );
}
