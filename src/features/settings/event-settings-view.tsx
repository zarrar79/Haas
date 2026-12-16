"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import { FormCheckbox, FormTextarea } from "@/components/ui/form-fields";
import { PageHeader } from "@/components/ui/page-header";
import { PageLoader } from "@/components/ui/loader";
import { TextField } from "@/components/ui/text-field";
import { usePlatformDialog } from "@/components/ui/platform-dialog-provider";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import {
  assignHackathonAdmin,
  listHackathonAdmins,
  revokeHackathonAdmin,
  type HackathonAdminBinding,
} from "@/features/hackathon-admins/hackathon-admin-api";
import {
  getPlaying,
  getSettings,
  patchPlaying,
  patchSettings,
  type EventSettings,
  type ModeScheduleBlock,
  type PlayingModes,
  type PlayingState,
} from "@/features/settings/settings-api";
import { PlayingModeScheduleBoard } from "@/features/settings/playing-mode-schedule-board";
import {
  notifyPlayingScheduleChanged,
  onPlayingScheduleChanged,
} from "@/features/settings/playing-schedule-sync";
import { redirectIfUnauthorized } from "@/lib/client-api";

type Props = { hackathonId: string };

const DEFAULT_FLAG_FORMAT = "CYBERRANGE";

function asBool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true" || value === "True") {
    return true;
  }
  if (value === 0 || value === "0" || value === "false" || value === "False") {
    return false;
  }
  return fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asString(value: unknown, fallback = ""): string {
  if (value == null) return fallback;
  const s = String(value).trim();
  return s || fallback;
}

function toIsoFromLocal(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString();
}

export function EventSettingsView({ hackathonId }: Props) {
  const { confirm } = usePlatformDialog();
  const router = useRouter();
  const { canMutateEvent, isRoot } = useHaasAccess();
  const { setSelectedHackathonId } = useSelectedEvent();
  const [activeId, setActiveId] = useState(hackathonId);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [settings, setSettings] = useState<EventSettings>({});
  const [playing, setPlaying] = useState<PlayingState>({});
  const [admins, setAdmins] = useState<HackathonAdminBinding[]>([]);
  const [adminUser, setAdminUser] = useState("");
  const [adminNotes, setAdminNotes] = useState("");

  const canWrite = canMutateEvent(activeId);

  useEffect(() => {
    setActiveId(hackathonId);
    if (hackathonId) setSelectedHackathonId(hackathonId);
  }, [hackathonId, setSelectedHackathonId]);

  useEffect(() => {
    if (isLoading) return;
    const scrollToHash = () => {
      const id = window.location.hash.replace(/^#/, "");
      if (!id) return;
      document.getElementById(id)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    };
    const timer = window.setTimeout(scrollToHash, 50);
    window.addEventListener("hashchange", scrollToHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", scrollToHash);
    };
  }, [isLoading, activeId]);

  const load = useCallback(async () => {
    if (!activeId) return;
    setIsLoading(true);
    setError(null);
    try {
      const adminPromise = isRoot
        ? listHackathonAdmins({ hackathon: activeId })
        : Promise.resolve([] as HackathonAdminBinding[]);
      const [s, p, adminRows] = await Promise.all([
        getSettings(activeId),
        getPlaying(activeId),
        adminPromise,
      ]);
      setSettings(s || {});
      setPlaying(p || {});
      setAdmins(adminRows);
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setIsLoading(false);
    }
  }, [activeId, isRoot, router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return onPlayingScheduleChanged((id) => {
      if (id !== activeId) return;
      void getPlaying(activeId)
        .then((p) => setPlaying(p || {}))
        .catch(() => undefined);
    });
  }, [activeId]);

  function setSetting<K extends string>(key: K, value: unknown) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  // Keep the raw value while editing so backspace can clear the field;
  // only fall back to the default for preview / save.
  const flagFormatInput =
    settings.flag_format == null ? DEFAULT_FLAG_FORMAT : String(settings.flag_format);
  const flagPreview = `${
    flagFormatInput.trim() || DEFAULT_FLAG_FORMAT
  }{a1b2c3…}`;

  async function saveAll() {
    setError(null);
    setInfo(null);
    setIsSaving(true);
    try {
      const flagFormat = String(settings.flag_format ?? "").trim();
      if (!flagFormat) {
        setError("Flag format is required.");
        return;
      }
      const platformDefaults =
        settings.platform_defaults &&
        typeof settings.platform_defaults === "object"
          ? (settings.platform_defaults as Record<string, unknown>)
          : {};
      const defaultContainer = asNumber(
        platformDefaults.per_team_container_machine_limit,
        5,
      );
      const defaultVm = asNumber(
        platformDefaults.per_team_vm_machine_limit,
        1,
      );
      const settingsPayload: EventSettings = {
        flag_format: flagFormat,
        first_blood_voice_enabled: asBool(
          settings.first_blood_voice_enabled,
          true,
        ),
        show_test_teams: asBool(settings.show_test_teams, false),
        per_team_container_machine_limit: asNumber(
          settings.per_team_container_machine_limit,
          defaultContainer,
        ),
        is_active_per_team_container_machine_limit: asBool(
          settings.is_active_per_team_container_machine_limit,
          true,
        ),
        per_team_vm_machine_limit: asNumber(
          settings.per_team_vm_machine_limit,
          defaultVm,
        ),
        is_active_per_team_vm_machine_limit: asBool(
          settings.is_active_per_team_vm_machine_limit,
          true,
        ),
      };

      const event = playing.event;
      // This page edits the Event envelope only (visibleModes=[]). Mode
      // schedules (CTF / KOTH / A&D) are saved from their own schedule panels
      // so we do not re-send open-ended mode ends here.
      const [savedSettings, savedPlaying] = await Promise.all([
        patchSettings(activeId, settingsPayload),
        patchPlaying(activeId, {
          is_open: Boolean(playing.is_open),
          show_to_clients: Boolean(playing.show_to_clients),
          is_active: Boolean(playing.is_active),
          playing_enrollment_mode:
            playing.playing_enrollment_mode === "admin" ? "admin" : "auto",
          audience_mode:
            playing.audience_mode === "allowlist_visible" ||
            playing.audience_mode === "allowlist_register"
              ? playing.audience_mode
              : "open",
          audience_emails: playing.audience_emails ?? "",
          event: {
            start:
              event?.start == null
                ? event?.start
                : toIsoFromLocal(event.start) ?? event.start,
            end:
              event?.end == null
                ? event?.end
                : toIsoFromLocal(event.end) ?? event.end,
            isPaused: Boolean(event?.isPaused),
            isInfinite: Boolean(event?.isInfinite),
          },
          eventPaused: Boolean(event?.isPaused),
        }),
      ]);
      setSettings(savedSettings);
      setPlaying(savedPlaying);
      notifyPlayingScheduleChanged(activeId);
      setInfo("Settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  }

  function setPlayingMode(
    key: keyof PlayingModes,
    patch: Partial<ModeScheduleBlock>,
  ) {
    setPlaying((prev) => ({
      ...prev,
      modes: {
        ...prev.modes,
        [key]: { ...(prev.modes?.[key] ?? {}), ...patch },
      },
    }));
  }

  function setPlayingModeDatetime(
    key: keyof PlayingModes,
    field: "start" | "end",
    localValue: string,
  ) {
    const iso = localValue ? toIsoFromLocal(localValue) : null;
    setPlayingMode(key, { [field]: iso });
  }

  function setEventPatch(patch: Partial<NonNullable<PlayingState["event"]>>) {
    setPlaying((prev) => {
      const nextEvent = { ...(prev.event ?? {}), ...patch };
      if (patch.isInfinite === false && prev.modes) {
        const modes = { ...prev.modes };
        for (const key of Object.keys(modes) as (keyof PlayingModes)[]) {
          const block = modes[key];
          if (!block) continue;
          modes[key] = { ...block, isInfinite: false };
        }
        return { ...prev, event: nextEvent, modes };
      }
      return { ...prev, event: nextEvent };
    });
  }

  function setEventDatetime(field: "start" | "end", localValue: string) {
    const iso = localValue ? toIsoFromLocal(localValue) : null;
    setEventPatch({ [field]: iso });
  }

  async function onAssignAdmin() {
    if (!adminUser.trim()) return;
    setError(null);
    try {
      await assignHackathonAdmin({
        user: adminUser.trim(),
        hackathon: activeId,
        notes: adminNotes.trim() || undefined,
      });
      setAdminUser("");
      setAdminNotes("");
      await load();
      setInfo("Hackathon admin assigned.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to assign hackathon admin",
      );
    }
  }

  async function onRevokeAdmin(bindingId: string) {
    const ok = await confirm({
      title: "Revoke admin",
      message: "Revoke this hackathon admin binding?",
      confirmLabel: "Revoke",
      destructive: true,
    });
    if (!ok) return;
    try {
      await revokeHackathonAdmin(bindingId);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to revoke hackathon admin",
      );
    }
  }

  return (
    <div className="w-full">
      <PageHeader
        title="Hackathon · Event settings"
        actions={
          !isLoading && canWrite ? (
            <Button onClick={() => void saveAll()} disabled={isSaving}>
              {isSaving ? "Saving…" : "Save hackathon settings"}
            </Button>
          ) : undefined
        }
      />

      {error ? (
        <div className="mb-3">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
      {info ? (
        <div className="mb-3">
          <Alert variant="success">{info}</Alert>
        </div>
      ) : null}

      {isLoading ? <PageLoader label="Loading settings…" variant="form" /> : null}

      {!isLoading ? (
        <div className="space-y-4">
          {!canWrite ? (
            <Alert variant="info">
              You have read-only access to this event&apos;s settings.
            </Alert>
          ) : null}

          <div
            id="schedule"
            className="scroll-mt-24 space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <PlayingModeScheduleBoard
              event={playing.event}
              modes={playing.modes}
              scheduleOrder={playing.scheduleOrder}
              canWrite={canWrite}
              visibleModes={[]}
              onEventChange={setEventPatch}
              onEventDatetimeChange={setEventDatetime}
              onModeChange={setPlayingMode}
              onModeDatetimeChange={setPlayingModeDatetime}
            />
          </div>

          <div
            id="flags"
            className="scroll-mt-24 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Flag format
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <TextField
                label="Flag prefix"
                name="flag_format"
                value={flagFormatInput}
                onChange={(e) => setSetting("flag_format", e.target.value)}
                disabled={!canWrite || isSaving}
                placeholder={DEFAULT_FLAG_FORMAT}
              />
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  Preview
                </p>
                <p className="mt-2 font-mono text-sm text-[var(--text)]">
                  {flagPreview}
                </p>
              </div>
            </div>
          </div>

          <div
            id="first-blood"
            className="scroll-mt-24 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
              First blood
            </h2>
            <FormCheckbox
              label="Play first-blood voice / sound for the solving team"
              checked={asBool(settings.first_blood_voice_enabled, true)}
              onChange={(checked) =>
                setSetting("first_blood_voice_enabled", checked)
              }
              disabled={!canWrite || isSaving}
            />
          </div>

          <div
            id="boards"
            className="scroll-mt-24 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Public boards
            </h2>
            <FormCheckbox
              label="Show test teams on public boards"
              checked={asBool(settings.show_test_teams, false)}
              onChange={(checked) => setSetting("show_test_teams", checked)}
              disabled={!canWrite || isSaving}
            />
          </div>

          <div
            id="machines"
            className="scroll-mt-24 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="mb-1 text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Machine limits
            </h2>
            {(() => {
              const platformDefaults =
                settings.platform_defaults &&
                typeof settings.platform_defaults === "object"
                  ? (settings.platform_defaults as Record<string, unknown>)
                  : {};
              const defaultContainer = asNumber(
                platformDefaults.per_team_container_machine_limit,
                5,
              );
              const defaultVm = asNumber(
                platformDefaults.per_team_vm_machine_limit,
                1,
              );
              return (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Container machines per team"
                    name="per_team_container_machine_limit"
                    type="number"
                    value={String(
                      asNumber(
                        settings.per_team_container_machine_limit,
                        defaultContainer,
                      ),
                    )}
                    onChange={(e) =>
                      setSetting(
                        "per_team_container_machine_limit",
                        Number(e.target.value),
                      )
                    }
                    disabled={!canWrite || isSaving}
                  />
                  <TextField
                    label="VM machines per team"
                    name="per_team_vm_machine_limit"
                    type="number"
                    value={String(
                      asNumber(settings.per_team_vm_machine_limit, defaultVm),
                    )}
                    onChange={(e) =>
                      setSetting(
                        "per_team_vm_machine_limit",
                        Number(e.target.value),
                      )
                    }
                    disabled={!canWrite || isSaving}
                  />
                  <FormCheckbox
                    label="Enforce container machine limit"
                    checked={asBool(
                      settings.is_active_per_team_container_machine_limit,
                      true,
                    )}
                    onChange={(checked) =>
                      setSetting(
                        "is_active_per_team_container_machine_limit",
                        checked,
                      )
                    }
                    disabled={!canWrite || isSaving}
                  />
                  <FormCheckbox
                    label="Enforce VM machine limit"
                    checked={asBool(
                      settings.is_active_per_team_vm_machine_limit,
                      true,
                    )}
                    onChange={(checked) =>
                      setSetting(
                        "is_active_per_team_vm_machine_limit",
                        checked,
                      )
                    }
                    disabled={!canWrite || isSaving}
                  />
                </div>
              );
            })()}
          </div>
          {isRoot ? (
            <div id="admins" className="scroll-mt-24 space-y-4 pt-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Hackathon admins
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Root only — assign platform users as full organizers for this
                event.
              </p>
              <div className="grid gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-3">
                <TextField
                  label="User UUID"
                  name="admin_user"
                  value={adminUser}
                  onChange={(e) => setAdminUser(e.target.value)}
                />
                <TextField
                  label="Notes (optional)"
                  name="admin_notes"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                />
                <div className="flex items-end">
                  <Button
                    className="w-full"
                    onClick={() => void onAssignAdmin()}
                  >
                    Assign admin
                  </Button>
                </div>
              </div>
              <DataTable
                rows={admins}
                rowKey={(r) => r.id}
                emptyMessage="No hackathon admin bindings for this event."
                columns={[
                  {
                    key: "user",
                    header: "User",
                    render: (row) =>
                      row.user_detail?.username ||
                      row.user_detail?.email ||
                      row.user,
                  },
                  {
                    key: "granted",
                    header: "Granted",
                    render: (row) => row.granted_at || "—",
                  },
                  {
                    key: "active",
                    header: "Active",
                    render: (row) => (row.is_active === false ? "No" : "Yes"),
                  },
                  {
                    key: "actions",
                    header: "",
                    className: "text-right w-12",
                    render: (row) => (
                      <RowActionsMenu
                        label="Admin actions"
                        items={[
                          {
                            id: "revoke",
                            label: "Revoke",
                            onClick: () => void onRevokeAdmin(row.id),
                            destructive: true,
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
