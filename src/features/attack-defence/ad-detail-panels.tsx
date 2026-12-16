"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FORM_CONTROL_CLASS } from "@/components/ui/form-control";
import { FormSelect } from "@/components/ui/form-fields";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { Loader } from "@/components/ui/loader";
import { ModalShell } from "@/components/ui/modal-shell";
import { usePlatformDialog } from "@/components/ui/platform-dialog-provider";
import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import { TextField } from "@/components/ui/text-field";
import {
  createAdChallenge,
  createAdNamespace,
  createAdService,
  deleteAdService,
  listAdFlags,
  listAdServices,
  spawnAdChallenge,
  checkAdMachineEntitled,
  getAdMachineEntitled,
  reEnrolAdMachine,
  setAdMachineEntitled,
  spawnAdMachine,
  syncAdMachineEntitled,
  stopAdChallenge,
  stopAdMachine,
  updateAdChallenge,
  updateAdMachine,
  updateAdService,
  updateAdServiceCategory,
  uploadAdChallengeYaml,
  type AdChallenge,
  type AdEntitledSlotCheck,
  type AdEntitledState,
  type AdFlag,
  type AdMachine,
  type AdMachineSummary,
  type AdPause,
  type AdPlayingTeam,
  type AdService,
  type AdServiceCategory,
  type EntitledType,
} from "@/features/attack-defence/attack-defence-api";
import {
  parseServicesImportFile,
  SERVICES_IMPORT_EXAMPLE,
  type ImportedServiceRow,
} from "@/features/attack-defence/ad-services-import";
import { formatDate } from "@/lib/format";
import { sanitizeMarkdown, sanitizePlainText } from "@/lib/sanitize-text";

type DescriptionFormat = "plain" | "markdown";

const SERVICE_SLOTS = ["S01", "S02", "S03", "S04", "S05", "S06", "S07", "S08"] as const;
const LIVE_MACHINE_STATUSES = new Set(["deploying", "running", "stopping"]);

/** The challenge's active instances in one event. */
export function eventInstances(
  challenge: AdChallenge | null | undefined,
  eventId: string | undefined,
): AdMachineSummary[] {
  if (!challenge || !eventId) return [];
  return (challenge.machines || []).filter((m) => m.event === eventId);
}

/** True when at least one instance may still exist in the cluster. */
export function hasLiveInstance(instances: AdMachineSummary[]): boolean {
  return instances.some((m) => LIVE_MACHINE_STATUSES.has(m.status || ""));
}
const SERVICE_PROTOCOLS = ["tcp", "udp"] as const;

type ServiceDraft = {
  key: string;
  id?: string;
  slot: string;
  name: string;
  category: string;
  port: string;
  probe_script: string;
  entitled_type: EntitledType;
  entitled_role: string;
};

/** Entitled-staff credential types (VM `/infra/v1/entitled`); "" = not owner-checked. */
const ENTITLED_TYPES: { value: EntitledType; label: string }[] = [
  { value: "", label: "None" },
  { value: "password", label: "Password" },
  { value: "ed25519", label: "Ed25519 key" },
  { value: "client-cert", label: "Client cert" },
];

function emptyServiceDraft(slot: string, categoryId = ""): ServiceDraft {
  return {
    key: `new-${slot}-${Math.random().toString(36).slice(2, 8)}`,
    slot,
    name: "",
    category: categoryId,
    port: "",
    probe_script: "",
    entitled_type: "",
    entitled_role: "",
  };
}

const PROBE_SCRIPT_ACCEPT =
  ".py,.sh,.bash,.pl,.rb,.js,.ts,.txt,text/plain,text/x-python,text/x-shellscript,application/x-sh";

/** Editable probe script with optional upload → load file text into the editor. */
function ProbeScriptEditor({
  value,
  onChange,
  canWrite,
  textareaClassName,
  hint,
}: {
  value: string;
  onChange: (next: string) => void;
  canWrite: boolean;
  textareaClassName?: string;
  hint?: string;
}) {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const lineCount = value ? value.split(/\r?\n/).length : 0;

  const loadFile = (file: File | null) => {
    setLoadError(null);
    if (!file) {
      setFileName(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      // Strip a leading UTF-8 BOM if present.
      onChange(text.replace(/^\uFEFF/, ""));
      setFileName(file.name);
    };
    reader.onerror = () => {
      setLoadError(`Could not read ${file.name}.`);
      setFileName(null);
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-muted)]">
          Script{lineCount ? ` · ${lineCount} lines` : ""}
          {fileName ? (
            <span className="ml-2 font-normal">Loaded from {fileName}</span>
          ) : null}
        </span>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              id={inputId}
              type="file"
              accept={PROBE_SCRIPT_ACCEPT}
              className="sr-only"
              onChange={(e) => {
                loadFile(e.target.files?.[0] || null);
                e.target.value = "";
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              type="button"
              onClick={() => fileRef.current?.click()}
            >
              Upload script
            </Button>
            {value.trim() ? (
              <Button
                size="sm"
                variant="ghost"
                type="button"
                onClick={() => {
                  onChange("");
                  setFileName(null);
                  setLoadError(null);
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {loadError ? <Alert variant="error">{loadError}</Alert> : null}
      <textarea
        className={
          textareaClassName ||
          "min-h-[140px] w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-2 font-mono text-xs leading-relaxed text-[var(--text)]"
        }
        value={value}
        disabled={!canWrite}
        onChange={(e) => {
          setFileName(null);
          onChange(e.target.value);
        }}
        spellCheck={false}
        placeholder={
          canWrite
            ? "Paste or write the probe script, or upload a file…"
            : "No probe script"
        }
      />
      {hint ? (
        <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

export function NamespacePicker({
  value,
  options,
  disabled,
  onChange,
  label = "Namespace",
  allowCreate = false,
  onCreated,
}: {
  value: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
  label?: string;
  /** Show Add to create a namespace via API without submitting the parent form. */
  allowCreate?: boolean;
  /** Called after a namespace is created successfully (name is already selected). */
  onCreated?: (name: string) => void;
}) {
  const known = options.filter(Boolean);
  const knownKey = known.join("\0");
  const inList = value !== "" && known.includes(value);
  const [customMode, setCustomMode] = useState(
    () => value !== "" && !options.filter(Boolean).includes(value),
  );
  const [draftName, setDraftName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    const list = knownKey ? knownKey.split("\0") : [];
    if (value !== "" && !list.includes(value)) {
      setCustomMode(true);
      if (allowCreate) setDraftName(value);
    } else if (value !== "" && list.includes(value)) {
      setCustomMode(false);
      setDraftName("");
    }
  }, [value, knownKey, allowCreate]);

  const selectValue = customMode
    ? "__custom__"
    : value === ""
      ? ""
      : inList
        ? value
        : "__custom__";

  const createNamespace = async () => {
    const name = draftName.trim();
    if (!name) {
      setCreateError("Enter a namespace name.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createAdNamespace({ name, is_active: true });
      const createdName = (created.name || name).trim();
      setCustomMode(false);
      setDraftName("");
      onChange(createdName);
      onCreated?.(createdName);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create namespace",
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-2">
      <FormSelect
        label={label}
        value={selectValue}
        disabled={disabled || creating}
        onChange={(v) => {
          setCreateError(null);
          if (v === "__custom__") {
            setCustomMode(true);
            setDraftName("");
            if (inList) onChange("");
            return;
          }
          setCustomMode(false);
          setDraftName("");
          onChange(v);
        }}
      >
        <option value="">— none —</option>
        {known.map((ns) => (
          <option key={ns} value={ns}>
            {ns}
          </option>
        ))}
        <option value="__custom__">
          {allowCreate ? "Add new…" : "Custom…"}
        </option>
      </FormSelect>
      {customMode ? (
        allowCreate ? (
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField
                  label="New namespace name"
                  value={draftName}
                  disabled={disabled || creating}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    setCreateError(null);
                  }}
                  placeholder="e.g. ad-staging-ns"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!creating && !disabled) void createNamespace();
                    }
                  }}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mb-0.5 shrink-0"
                disabled={disabled || creating || !draftName.trim()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void createNamespace();
                }}
              >
                {creating ? "Adding…" : "Add"}
              </Button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Creates the namespace now — does not submit the event.
            </p>
            {createError ? <Alert variant="error">{createError}</Alert> : null}
          </div>
        ) : (
          <TextField
            label="Custom namespace"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Type namespace name"
          />
        )
      ) : null}
    </div>
  );
}

function ChallengeYamlUploadField({
  canWrite,
  hasYaml,
  yamlText,
  fileName,
  onFile,
}: {
  canWrite: boolean;
  hasYaml: boolean;
  yamlText?: string;
  fileName: string | null;
  onFile: (file: File | null) => void;
}) {
  const [viewOpen, setViewOpen] = useState(false);
  const content = (yamlText || "").trim();

  return (
    <div className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] p-3">
      <p className="text-sm font-medium text-[var(--text)]">Challenge deploy YAML</p>
      <p className="text-xs text-[var(--text-muted)]">
        Upload YAML here, then Deploy. A machine row is created only after the
        VM deploys successfully — do not add machines manually.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".yaml,.yml,text/yaml,application/x-yaml,text/plain"
          disabled={!canWrite}
          onChange={(e) => onFile(e.target.files?.[0] || null)}
          className="block w-full max-w-md text-sm text-[var(--text)] file:mr-3 file:rounded-[var(--radius)] file:border-0 file:bg-[var(--surface-raised)] file:px-3 file:py-1.5 file:text-sm"
        />
        <Badge>{hasYaml || content ? "YAML uploaded" : "No YAML yet"}</Badge>
        {fileName ? (
          <span className="text-xs text-[var(--text-muted)]">Selected: {fileName}</span>
        ) : null}
        {content ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setViewOpen(true)}
          >
            View YAML
          </Button>
        ) : null}
      </div>
      <ModalShell
        open={viewOpen}
        onClose={() => setViewOpen(false)}
        panelClassName="max-w-3xl"
        zIndexClass="z-[60]"
        ariaLabel="Challenge YAML"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Challenge YAML
          </h3>
          <Button size="sm" variant="ghost" onClick={() => setViewOpen(false)}>
            Close
          </Button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-4 py-4">
          <pre className="overflow-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] whitespace-pre-wrap">
            {content}
          </pre>
        </div>
      </ModalShell>
    </div>
  );
}

function PanelChrome({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <ModalShell open onClose={onClose} panelClassName="max-w-4xl" ariaLabel={title}>
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <h2 className="text-base font-semibold text-[var(--text)]">{title}</h2>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">{children}</div>
      {footer ? (
        <div className="flex flex-wrap gap-2 border-t border-[var(--border)] px-4 py-3">
          {footer}
        </div>
      ) : null}
    </ModalShell>
  );
}

type CommonProps = {
  canWrite: boolean;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

/** Matches backend ``VMI_READY_TIMEOUT_SEC`` — spawn holds until phase=Running. */
const DEPLOY_WAIT_SEC = 300;

function formatCountdown(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Blocking progress / validation dialog for challenge deploy or stop. */
export function ChallengeDeployProgressModal({
  open,
  challengeName,
  teamName,
  error,
  mode = "deploy",
}: {
  open: boolean;
  challengeName: string;
  teamName?: string | null;
  /** When set, show this instead of the spinner. */
  error?: string | null;
  mode?: "deploy" | "stop";
}) {
  const hasError = Boolean((error || "").trim());
  const isStop = mode === "stop";
  const showDeployCountdown = open && !hasError && !isStop;
  const [remainingSec, setRemainingSec] = useState(DEPLOY_WAIT_SEC);

  useEffect(() => {
    if (!showDeployCountdown) {
      setRemainingSec(DEPLOY_WAIT_SEC);
      return;
    }
    setRemainingSec(DEPLOY_WAIT_SEC);
    const id = window.setInterval(() => {
      setRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [showDeployCountdown, open, challengeName]);

  const title = hasError
    ? isStop
      ? "Stop blocked"
      : "Deploy blocked"
    : isStop
      ? "Stopping machine"
      : "Deploying machine";
  const loaderLabel = isStop ? "Stopping machine…" : "Deploying machine…";
  const waitHint = isStop
    ? "Please wait. The VM is being stopped."
    : remainingSec > 0
      ? "Please wait until the VM reaches Running. This dialog stays open until deploy finishes."
      : "Still waiting for the VM to reach Running… taking longer than usual.";
  return (
    <ModalShell
      open={open}
      onClose={() => undefined}
      panelClassName="max-w-md"
      zIndexClass="z-[70]"
      ariaLabel={title}
    >
      <div className="space-y-5 px-6 py-8 text-center">
        {hasError ? (
          <Alert variant="error">{error}</Alert>
        ) : (
          <Loader size="lg" label={loaderLabel} />
        )}
        <div className="space-y-2 text-sm">
          <p className="text-[var(--text)]">
            <span className="text-[var(--text-muted)]">Challenge: </span>
            <span className="font-semibold">{challengeName || "—"}</span>
          </p>
          <p className="text-[var(--text)]">
            <span className="text-[var(--text-muted)]">Team: </span>
            <span className="font-semibold">
              {(teamName || "").trim() || "Unassigned"}
            </span>
          </p>
          {showDeployCountdown ? (
            <p
              className="font-mono text-2xl font-semibold tabular-nums tracking-wide text-[var(--text)]"
              aria-live="polite"
            >
              {formatCountdown(remainingSec)}
            </p>
          ) : null}
          {!hasError ? (
            <p className="text-xs text-[var(--text-muted)]">{waitHint}</p>
          ) : null}
        </div>
      </div>
    </ModalShell>
  );
}

const TEAMLESS = "";

/**
 * Pick who the new instance is for (a team of this challenge without a
 * machine, or team-less), then deploy one instance into the event. Mount it
 * only while it is open.
 */
export function ChallengeDeployDialog({
  challenge,
  eventId,
  playingTeams,
  yamlFile,
  onClose,
  onDone,
}: {
  challenge: AdChallenge;
  eventId: string;
  /** Playing teams of the event (any challenge); filtered here. */
  playingTeams: AdPlayingTeam[];
  /** Optional new template to upload with the deploy. */
  yamlFile?: File | null;
  onClose: () => void;
  /** Called after the request finishes; `error` is set when nothing was deployed. */
  onDone: (result: { message?: string; error?: string }) => void | Promise<void>;
}) {
  const candidates = playingTeams.filter(
    (pt) => pt.challenge === challenge.id && pt.is_active !== false && !pt.machine_id,
  );
  const [target, setTarget] = useState<string>(() => candidates[0]?.id ?? TEAMLESS);
  const [deploying, setDeploying] = useState(false);

  const teamName =
    candidates.find((pt) => pt.id === target)?.team_name || null;

  const deploy = async () => {
    setDeploying(true);
    try {
      const result = await spawnAdChallenge(challenge.id, eventId, {
        playingTeam: target || null,
        file: yamlFile,
      });
      const errors = (result.errors || []).map((e) => e.error).join("; ");
      await onDone(
        result.spawned?.length
          ? { message: `Deployed ${result.spawned[0].vm_name || "instance"} for ${teamName || "no team yet"}.` }
          : { error: errors || "Deploy finished with no machine created." },
      );
    } catch (err) {
      await onDone({ error: err instanceof Error ? err.message : "Deploy failed" });
    } finally {
      setDeploying(false);
    }
  };

  return (
    <>
      <ModalShell
        open={!deploying}
        onClose={onClose}
        panelClassName="max-w-md"
        ariaLabel="Deploy instance"
      >
        <div className="space-y-4 px-5 py-5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Deploy an instance of {challenge.name}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Each instance is its own VM. Deploy one per team, or deploy a
              team-less instance and assign a team to the challenge later.
            </p>
          </div>
          <FormSelect label="For" value={target} onChange={setTarget}>
            {candidates.map((pt) => (
              <option key={pt.id} value={pt.id}>
                {pt.team_name || pt.team.slice(0, 8)}
              </option>
            ))}
            <option value={TEAMLESS}>Team-less (assign a team later)</option>
          </FormSelect>
          {candidates.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Every team with this challenge already has a machine.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void deploy()}>Deploy</Button>
          </div>
        </div>
      </ModalShell>
      <ChallengeDeployProgressModal
        open={deploying}
        challengeName={challenge.name}
        teamName={teamName}
        mode="deploy"
      />
    </>
  );
}

export function ChallengeDetailPanel({
  challenge,
  categories,
  playingTeams = [],
  eventId,
  canWrite,
  onClose,
  onSaved,
}: CommonProps & {
  challenge: AdChallenge | null;
  categories: AdServiceCategory[];
  /** Playing teams of the event (to pick who a new instance is for). */
  playingTeams?: AdPlayingTeam[];
  /** Event whose instances this panel deploys and stops. */
  eventId?: string;
}) {
  const { confirm } = usePlatformDialog();
  const servicesImportRef = useRef<HTMLInputElement>(null);
  const isCreate = challenge == null;
  const [name, setName] = useState(challenge?.name || "");
  const initialMd = (challenge?.description_markdown || "").trim();
  const [descriptionFormat, setDescriptionFormat] = useState<DescriptionFormat>(
    initialMd ? "markdown" : "plain",
  );
  const [descriptionBody, setDescriptionBody] = useState(
    initialMd || challenge?.description || "",
  );
  const [descriptionPreview, setDescriptionPreview] = useState(false);
  const [basePoints, setBasePoints] = useState(String(challenge?.base_points ?? 0));
  const [isActive, setIsActive] = useState(challenge?.is_active !== false);
  const [hasYaml, setHasYaml] = useState(
    Boolean((challenge?.yaml_manifest || "").trim()),
  );
  const [yamlFile, setYamlFile] = useState<File | null>(null);
  const [services, setServices] = useState<ServiceDraft[]>([]);
  const [removedServiceIds, setRemovedServiceIds] = useState<string[]>([]);
  /** Port fields are view-only until toggled per service. */
  const [editingPortKeys, setEditingPortKeys] = useState<Set<string>>(new Set());
  const [probeEditorKey, setProbeEditorKey] = useState<string | null>(null);
  const [flagViewer, setFlagViewer] = useState<{
    serviceKey: string;
    label: string;
    flags: AdFlag[];
    loading: boolean;
    error: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [deployOpen, setDeployOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [servicesImportHint, setServicesImportHint] = useState<string | null>(null);
  const [servicesFormatOpen, setServicesFormatOpen] = useState(false);

  useEffect(() => {
    setName(challenge?.name || "");
    const md = (challenge?.description_markdown || "").trim();
    setDescriptionFormat(md ? "markdown" : "plain");
    setDescriptionBody(md || challenge?.description || "");
    setDescriptionPreview(false);
    setBasePoints(String(challenge?.base_points ?? 0));
    setIsActive(challenge?.is_active !== false);
    setHasYaml(Boolean((challenge?.yaml_manifest || "").trim()));
    setYamlFile(null);
    setRemovedServiceIds([]);
    setEditingPortKeys(new Set());
    setProbeEditorKey(null);
    setFlagViewer(null);
    setError(null);
    setMessage(null);
    setServicesImportHint(null);
    setServicesFormatOpen(false);

    let cancelled = false;
    const load = async () => {
      if (!challenge) {
        setServices([]);
        return;
      }
      try {
        const rows = await listAdServices({ challenge: challenge.id });
        if (cancelled) return;
        setServices(
          rows
            .slice()
            .sort((a, b) => a.slot.localeCompare(b.slot))
            .map((existing) => ({
              key: existing.id,
              id: existing.id,
              slot: existing.slot,
              name: existing.name,
              category: existing.category,
              port: existing.port == null ? "" : String(existing.port),
              probe_script: existing.probe_script || "",
              entitled_type: existing.entitled_type || "",
              entitled_role: existing.entitled_role || "",
            })),
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load services");
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [challenge, categories]);

  const nextAvailableSlot = () => {
    const used = new Set(services.map((s) => s.slot));
    return SERVICE_SLOTS.find((slot) => !used.has(slot)) || null;
  };

  const addService = () => {
    if (!canWrite) return;
    const slot = nextAvailableSlot();
    if (!slot) {
      setError("A challenge can have at most 8 services (S01–S08).");
      return;
    }
    setError(null);
    setServicesImportHint(null);
    const draft = emptyServiceDraft(slot, categories[0]?.id || "");
    setServices((prev) => [...prev, draft]);
    // New services start with port editable so it can be set on create.
    setEditingPortKeys((prev) => new Set(prev).add(draft.key));
  };

  const applyImportedServices = async (rows: ImportedServiceRow[], warnings: string[]) => {
    const overlap = rows.filter((r) => services.some((s) => s.slot === r.slot));
    if (overlap.length) {
      const ok = await confirm({
        title: "Overwrite matching slots?",
        message: `Import will update ${overlap.map((r) => r.slot).join(", ")}. Other existing services stay. You can still edit everything manually afterward.`,
        confirmLabel: "Import",
      });
      if (!ok) return;
    }

    const bySlot = new Map(services.map((s) => [s.slot, s]));
    const next: ServiceDraft[] = services.map((s) => ({ ...s }));
    const portKeys = new Set(editingPortKeys);

    for (const row of rows) {
      const existing = bySlot.get(row.slot);
      if (existing) {
        const idx = next.findIndex((s) => s.key === existing.key);
        if (idx < 0) continue;
        next[idx] = {
          ...next[idx],
          name: row.name,
          category: row.categoryId,
          port: row.port,
          entitled_type: row.entitled_type,
          entitled_role: row.entitled_role,
          probe_script:
            row.probe_script.trim() !== ""
              ? row.probe_script
              : next[idx].probe_script,
        };
        portKeys.add(existing.key);
      } else {
        const draft = emptyServiceDraft(row.slot, row.categoryId);
        draft.name = row.name;
        draft.port = row.port;
        draft.entitled_type = row.entitled_type;
        draft.entitled_role = row.entitled_role;
        draft.probe_script = row.probe_script;
        next.push(draft);
        portKeys.add(draft.key);
      }
    }

    setServices(next.sort((a, b) => a.slot.localeCompare(b.slot)));
    setEditingPortKeys(portKeys);
    setError(null);
    const warnText = warnings.length ? ` Warnings: ${warnings.join(" ")}` : "";
    setServicesImportHint(
      `Imported ${rows.length} service${rows.length === 1 ? "" : "s"} from file. Review and Save when ready.${warnText}`,
    );
    setMessage(null);
  };

  const onServicesImportFile = (file: File | null) => {
    if (!file || !canWrite) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const result = parseServicesImportFile(text, categories);
      if (!result.ok) {
        setError(result.error);
        setServicesImportHint(null);
        return;
      }
      void applyImportedServices(result.rows, result.warnings);
    };
    reader.onerror = () => {
      setError(`Could not read ${file.name}.`);
    };
    reader.readAsText(file);
  };

  const updateDraft = (key: string, patch: Partial<ServiceDraft>) => {
    setServices((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const togglePortEdit = (key: string) => {
    setEditingPortKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const viewFlagsForService = async (row: ServiceDraft) => {
    const label = `${row.slot} ${row.name || "service"}`.trim();
    if (!row.id) {
      setFlagViewer({
        serviceKey: row.key,
        label,
        flags: [],
        loading: false,
        error: "Save the challenge first to view flags for this service.",
      });
      return;
    }
    setFlagViewer({
      serviceKey: row.key,
      label,
      flags: [],
      loading: true,
      error: null,
    });
    try {
      const flags = (await listAdFlags({ service: row.id }))
        .slice()
        .sort((a, b) => (b.round_number ?? 0) - (a.round_number ?? 0));
      setFlagViewer({
        serviceKey: row.key,
        label,
        flags,
        loading: false,
        error: null,
      });
    } catch (err) {
      setFlagViewer({
        serviceKey: row.key,
        label,
        flags: [],
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load flags",
      });
    }
  };

  const removeDraft = (row: ServiceDraft) => {
    if (row.id) {
      setRemovedServiceIds((prev) =>
        prev.includes(row.id!) ? prev : [...prev, row.id!],
      );
    }
    setServices((prev) => prev.filter((s) => s.key !== row.key));
    setEditingPortKeys((prev) => {
      const next = new Set(prev);
      next.delete(row.key);
      return next;
    });
    setProbeEditorKey((prev) => (prev === row.key ? null : prev));
    setFlagViewer((prev) => (prev?.serviceKey === row.key ? null : prev));
  };

  const syncServices = async (challengeId: string) => {
    for (const id of removedServiceIds) {
      await deleteAdService(id);
    }
    for (const row of services) {
      if (!row.name.trim()) {
        throw new Error(`Service ${row.slot} needs a name.`);
      }
      if (!row.category) {
        throw new Error(`Service ${row.slot} needs a category.`);
      }
      const body = {
        challenge: challengeId,
        category: row.category,
        name: row.name.trim(),
        slot: row.slot,
        port: row.port === "" ? null : Number(row.port),
        probe_script: row.probe_script,
        entitled_type: row.entitled_type,
        entitled_role: row.entitled_role.trim(),
      };
      if (row.id) {
        await updateAdService(row.id, body);
      } else {
        await createAdService(body);
      }
    }
  };

  const save = async () => {
    if (!canWrite) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Challenge name is required.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const cleaned =
        descriptionFormat === "markdown"
          ? sanitizeMarkdown(descriptionBody)
          : sanitizePlainText(descriptionBody);
      const payload = {
        name: trimmed,
        description: descriptionFormat === "plain" ? cleaned : "",
        description_markdown: descriptionFormat === "markdown" ? cleaned : "",
        base_points: Number(basePoints) || 0,
        is_active: isActive,
      };
      let saved: AdChallenge;
      if (isCreate) {
        saved = await createAdChallenge(payload);
      } else {
        saved = await updateAdChallenge(challenge.id, payload);
      }
      if (yamlFile) {
        await uploadAdChallengeYaml(saved.id, yamlFile);
        setHasYaml(true);
      }
      await syncServices(saved.id);
      setMessage(
        isCreate
          ? "Challenge created with services/YAML."
          : "Challenge saved.",
      );
      await onSaved();
      if (isCreate) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const instances = eventInstances(challenge, eventId);
  const challengeDeployed = hasLiveInstance(instances);

  const openDeploy = () => {
    if (!canWrite || !challenge || !eventId) return;
    if (!hasYaml && !yamlFile) {
      setError("Upload a YAML file before deploying.");
      return;
    }
    setError(null);
    setMessage(null);
    setDeployOpen(true);
  };

  const stop = async () => {
    if (!canWrite || !challenge || !eventId) return;
    setBusy(true);
    setStopping(true);
    setError(null);
    setMessage(null);
    try {
      const result = await stopAdChallenge(challenge.id, eventId);
      const failN = result.errors?.length || 0;
      setMessage(
        `Stopped ${result.stopped?.length || 0} machine(s)` +
          (failN ? `, ${failN} failed` : ""),
      );
      if (failN && result.errors?.[0]?.error) {
        setError(result.errors.map((e) => e.error).join("; "));
      }
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stop failed");
    } finally {
      setStopping(false);
      setBusy(false);
    }
  };

  const filledCount = services.length;
  const canAddService = canWrite && filledCount < SERVICE_SLOTS.length;
  const probeRow = probeEditorKey
    ? services.find((s) => s.key === probeEditorKey) ?? null
    : null;
  const probeCat = probeRow
    ? categories.find((c) => c.id === probeRow.category)
    : null;

  return (
    <>
    <ChallengeDeployProgressModal
      open={stopping}
      challengeName={challenge?.name || name || "Challenge"}
      teamName={`${instances.length} instance(s) in this event`}
      mode="stop"
    />
    {deployOpen && challenge && eventId ? (
      <ChallengeDeployDialog
        challenge={challenge}
        eventId={eventId}
        playingTeams={playingTeams}
        yamlFile={yamlFile}
        onClose={() => setDeployOpen(false)}
        onDone={async ({ message: done, error: failed }) => {
          setDeployOpen(false);
          if (failed) setError(failed);
          else {
            setHasYaml(true);
            setMessage(done || null);
          }
          await onSaved();
        }}
      />
    ) : null}
    <PanelChrome
      title={
        isCreate
          ? "Create A&D challenge"
          : `A&D challenge · ${challenge.name}`
      }
      onClose={onClose}
      footer={
        canWrite ? (
          <>
            <Button disabled={busy} onClick={() => void save()}>
              {isCreate ? "Create A&D challenge" : "Save A&D challenge"}
            </Button>
            {!isCreate && eventId ? (
              <>
                <Button
                  disabled={busy || (!hasYaml && !yamlFile)}
                  variant="secondary"
                  onClick={openDeploy}
                >
                  Deploy instance
                </Button>
                {challengeDeployed ? (
                  <Button
                    disabled={busy}
                    variant="secondary"
                    title="Stop every instance of this challenge in this event"
                    onClick={() => void stop()}
                  >
                    Stop all in event
                  </Button>
                ) : null}
              </>
            ) : null}
          </>
        ) : null
      }
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={!canWrite}
        />
        <TextField
          label="Base points"
          type="number"
          value={basePoints}
          onChange={(e) => setBasePoints(e.target.value)}
          disabled={!canWrite}
        />
        <FormSelect
          label="Active"
          value={isActive ? "true" : "false"}
          disabled={!canWrite}
          onChange={(v) => setIsActive(v === "true")}
        >
          <option value="true">Yes</option>
          <option value="false">No</option>
        </FormSelect>
      </div>
      <div className="flex flex-col gap-1.5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium text-[var(--text)]">Description</span>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ["plain", "Normal"],
                ["markdown", "Markdown"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                disabled={!canWrite}
                className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-xs font-medium ${
                  descriptionFormat === value
                    ? "bg-[var(--accent)]/15 text-[var(--text)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
                onClick={() => {
                  setDescriptionFormat(value);
                  setDescriptionPreview(false);
                }}
              >
                {label}
              </button>
            ))}
            {descriptionFormat === "markdown" ? (
              <>
                <button
                  type="button"
                  className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-xs font-medium ${
                    !descriptionPreview
                      ? "bg-[var(--accent)]/15 text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                  onClick={() => setDescriptionPreview(false)}
                >
                  Write
                </button>
                <button
                  type="button"
                  className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-xs font-medium ${
                    descriptionPreview
                      ? "bg-[var(--accent)]/15 text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                  onClick={() => setDescriptionPreview(true)}
                >
                  Preview
                </button>
              </>
            ) : null}
          </div>
        </div>
        {descriptionFormat === "markdown" && descriptionPreview ? (
          <div className={`${FORM_CONTROL_CLASS} min-h-[140px]`}>
            {descriptionBody.trim() ? (
              <MarkdownContent>
                {sanitizeMarkdown(descriptionBody)}
              </MarkdownContent>
            ) : (
              <span className="text-[var(--text-muted)]">Nothing to preview</span>
            )}
          </div>
        ) : (
          <textarea
            className={`${FORM_CONTROL_CLASS} min-h-[140px]`}
            value={descriptionBody}
            disabled={!canWrite}
            rows={6}
            placeholder={
              descriptionFormat === "markdown"
                ? "Markdown — **bold**, `code`, lists, links…"
                : "Plain-text description"
            }
            onChange={(e) => setDescriptionBody(e.target.value)}
          />
        )}
      </div>
      {!isCreate ? (
        <p className="text-xs text-[var(--text-muted)]">
          Instances in this event: {instances.length} · All events:{" "}
          {challenge.machine_count ?? "—"} · Services:{" "}
          {challenge.service_count ?? filledCount}
          {challenge.attachment_url ? (
            <>
              {" · "}
              <a
                className="underline"
                href={challenge.attachment_url}
                target="_blank"
                rel="noreferrer"
              >
                Attachment
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      <ChallengeYamlUploadField
        canWrite={canWrite}
        hasYaml={hasYaml}
        yamlText={challenge?.yaml_manifest || ""}
        fileName={yamlFile?.name || null}
        onFile={setYamlFile}
      />
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Services ({filledCount}/8)</p>
          <div className="flex flex-wrap items-center gap-2">
            {!categories.length ? (
              <span className="text-xs text-[var(--text-muted)]">
                Create a service category first
              </span>
            ) : null}
            {canWrite ? (
              <>
                <input
                  ref={servicesImportRef}
                  type="file"
                  accept=".json,application/json,text/json,text/plain"
                  className="sr-only"
                  onChange={(e) => {
                    onServicesImportFile(e.target.files?.[0] || null);
                    e.target.value = "";
                  }}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || !categories.length}
                  onClick={() => servicesImportRef.current?.click()}
                  title="Import services from a JSON manifest (category names must already exist)"
                >
                  Import JSON
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => setServicesFormatOpen((v) => !v)}
                >
                  {servicesFormatOpen ? "Hide format" : "Format"}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || !canAddService || !categories.length}
                  onClick={addService}
                >
                  + Add
                </Button>
              </>
            ) : null}
          </div>
        </div>
        {servicesFormatOpen ? (
          <div className="space-y-1.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] p-3">
            <p className="text-xs text-[var(--text-muted)]">
              JSON manifest: each service needs <code>id</code>/<code>slot</code>{" "}
              (S01–S08), <code>name</code>, and <code>category</code> matching an
              existing service category. Optional:{" "}
              <code>public_port</code>/<code>port</code>, <code>entitled</code>,{" "}
              <code>probe_script</code>. Manual + Add still works; import only
              fills or updates matching slots.
            </p>
            <pre className="max-h-48 overflow-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-2 font-mono text-[11px] leading-relaxed text-[var(--text)]">
              {SERVICES_IMPORT_EXAMPLE}
            </pre>
          </div>
        ) : null}
        {servicesImportHint ? (
          <Alert variant="success">{servicesImportHint}</Alert>
        ) : null}
        {services.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No services yet. Import a JSON manifest or add up to 8 manually
            (S01–S08).
          </p>
        ) : (
          <div className="max-h-64 overflow-auto rounded-[var(--radius)] border border-[var(--border)]">
            <table className="w-full min-w-[52rem] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[var(--surface-raised)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Slot</th>
                  <th className="px-2 py-1.5 font-medium">Name</th>
                  <th className="px-2 py-1.5 font-medium">Category</th>
                  <th className="px-2 py-1.5 font-medium">Port</th>
                  <th
                    className="px-2 py-1.5 font-medium"
                    title="Entitled-staff credential type and role (owner-checked services)"
                  >
                    Entitled staff
                  </th>
                  <th className="w-10 px-2 py-1.5 font-medium" />
                </tr>
              </thead>
              <tbody>
                {services.map((row) => {
                  const cat = categories.find((c) => c.id === row.category);
                  const portEditing = editingPortKeys.has(row.key);
                  return (
                    <tr
                      key={row.key}
                      className="border-t border-[var(--border)] align-middle"
                    >
                      <td className="px-2 py-1.5">
                        <SearchableSelect
                          options={SERVICE_SLOTS.filter(
                            (s) =>
                              s === row.slot ||
                              !services.some((other) => other.slot === s),
                          ).map((s) => ({ value: s, label: s }))}
                          value={row.slot}
                          disabled={!canWrite}
                          onChange={(slot) => updateDraft(row.key, { slot })}
                          minWidthClass="w-[4.5rem]"
                          triggerClassName={`${FORM_CONTROL_CLASS} py-1 text-xs`}
                          searchPlaceholder="Search…"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          className={`${FORM_CONTROL_CLASS} min-w-[7rem] py-1 text-xs`}
                          value={row.name}
                          disabled={!canWrite}
                          placeholder="Name"
                          onChange={(e) =>
                            updateDraft(row.key, { name: e.target.value })
                          }
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <SearchableSelect
                          options={[
                            ...(!row.category
                              ? [{ value: "", label: "Select…" }]
                              : []),
                            ...categories.map((c) => ({
                              value: c.id,
                              label: c.name || c.id,
                            })),
                          ]}
                          value={row.category}
                          disabled={!canWrite || !categories.length}
                          onChange={(category) =>
                            updateDraft(row.key, { category })
                          }
                          placeholder="Select…"
                          minWidthClass="min-w-[8rem] w-[8rem]"
                          triggerClassName={`${FORM_CONTROL_CLASS} py-1 text-xs`}
                          searchPlaceholder="Search…"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          className={`${FORM_CONTROL_CLASS} w-[5.5rem] py-1 text-xs`}
                          value={row.port}
                          disabled={!canWrite || !portEditing}
                          placeholder={
                            cat?.default_port != null
                              ? String(cat.default_port)
                              : "—"
                          }
                          title={
                            portEditing
                              ? "Editing port"
                              : "View only — use ⋮ → Edit port"
                          }
                          onChange={(e) =>
                            updateDraft(row.key, { port: e.target.value })
                          }
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex gap-1">
                          <SearchableSelect
                            options={ENTITLED_TYPES.map((t) => ({
                              value: t.value,
                              label: t.label,
                            }))}
                            value={row.entitled_type}
                            disabled={!canWrite}
                            onChange={(entitled_type) =>
                              updateDraft(row.key, {
                                entitled_type: entitled_type as EntitledType,
                              })
                            }
                            minWidthClass="w-[7rem]"
                            triggerClassName={`${FORM_CONTROL_CLASS} py-1 text-xs`}
                            searchPlaceholder="Search…"
                          />
                          {row.entitled_type ? (
                            <input
                              className={`${FORM_CONTROL_CLASS} min-w-[6rem] py-1 text-xs`}
                              value={row.entitled_role}
                              disabled={!canWrite}
                              placeholder="Role"
                              onChange={(e) =>
                                updateDraft(row.key, {
                                  entitled_role: e.target.value,
                                })
                              }
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className="px-1 py-1">
                        <RowActionsMenu
                          label={`Actions for ${row.slot}`}
                          items={[
                            {
                              id: "view-flag",
                              label: "View flag",
                              disabled: busy,
                              onClick: () => void viewFlagsForService(row),
                            },
                            {
                              id: "probe",
                              label: "Probe script",
                              onClick: () => setProbeEditorKey(row.key),
                            },
                            {
                              id: "edit-port",
                              label: portEditing ? "Lock port" : "Edit port",
                              hidden: !canWrite,
                              disabled: busy,
                              onClick: () => togglePortEdit(row.key),
                            },
                            {
                              id: "remove",
                              label: "Remove",
                              hidden: !canWrite,
                              disabled: busy,
                              destructive: true,
                              onClick: () => removeDraft(row),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PanelChrome>
      <ModalShell
        open={probeRow != null}
        onClose={() => setProbeEditorKey(null)}
        panelClassName="max-w-3xl"
        zIndexClass="z-[60]"
        ariaLabel={
          probeRow
            ? `Probe script · ${probeRow.slot} ${probeRow.name || "service"}`
            : "Probe script"
        }
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Probe script
              {probeRow
                ? ` · ${probeRow.slot}${probeRow.name ? ` ${probeRow.name}` : ""}`
                : ""}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Used by the uptime scorer for this service. Edit in place or
              upload a script file to load it here.
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setProbeEditorKey(null)}
          >
            Close
          </Button>
        </div>
        {probeRow ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 py-4">
            <dl className="grid gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[var(--text-muted)]">Slot</dt>
                <dd className="font-medium text-[var(--text)]">
                  {probeRow.slot}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Name</dt>
                <dd className="font-medium text-[var(--text)]">
                  {probeRow.name || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Category</dt>
                <dd className="font-medium text-[var(--text)]">
                  {probeCat?.name || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Port</dt>
                <dd className="font-medium text-[var(--text)]">
                  {probeRow.port !== ""
                    ? probeRow.port
                    : probeCat?.default_port != null
                      ? `${probeCat.default_port} (category default)`
                      : "—"}
                </dd>
              </div>
            </dl>
            <ProbeScriptEditor
              value={probeRow.probe_script}
              canWrite={canWrite}
              textareaClassName="min-h-[min(52vh,28rem)] w-full flex-1 resize-y rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs leading-relaxed text-[var(--text)]"
              onChange={(next) =>
                updateDraft(probeRow.key, { probe_script: next })
              }
              hint={
                canWrite
                  ? "Type manually or upload a script file (.py, .sh, …). Changes stay on this draft until you Save the challenge."
                  : undefined
              }
            />
          </div>
        ) : null}
      </ModalShell>
      <ModalShell
        open={flagViewer != null}
        onClose={() => setFlagViewer(null)}
        panelClassName="max-w-lg"
        zIndexClass="z-[60]"
        ariaLabel={
          flagViewer ? `Flags · ${flagViewer.label}` : "Service flags"
        }
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Flags · {flagViewer?.label || "Service"}
          </h3>
          <Button size="sm" variant="ghost" onClick={() => setFlagViewer(null)}>
            Close
          </Button>
        </div>
        <div className="max-h-[60vh] space-y-3 overflow-y-auto px-4 py-4">
          {flagViewer?.loading ? (
            <div className="flex justify-center py-8">
              <Loader size="md" label="Loading flags…" />
            </div>
          ) : null}
          {flagViewer?.error ? (
            <Alert variant="error">{flagViewer.error}</Alert>
          ) : null}
          {flagViewer &&
          !flagViewer.loading &&
          !flagViewer.error &&
          flagViewer.flags.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              No flags planted for this service yet.
            </p>
          ) : null}
          {flagViewer && flagViewer.flags.length > 0 ? (
            <ul className="space-y-2">
              {flagViewer.flags.map((f) => (
                <li
                  key={f.id}
                  className="rounded-[var(--radius)] border border-[var(--border)] px-3 py-2"
                >
                  <code className="break-all text-sm text-[var(--text)]">
                    {f.flag}
                  </code>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Round {f.round_number ?? "—"}
                    {" · "}
                    {f.is_active ? "active" : "inactive"}
                    {" · "}
                    {f.is_captured ? "captured" : "not captured"}
                    {f.machine_ip ? ` · VM IP ${f.machine_ip}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </ModalShell>
    </>
  );
}

export function CategoryDetailPanel({
  category,
  canWrite,
  onClose,
  onSaved,
}: CommonProps & { category: AdServiceCategory }) {
  const [name, setName] = useState(category.name);
  const [port, setPort] = useState(String(category.default_port));
  const [protocol, setProtocol] = useState(category.protocol || "tcp");
  const [tier, setTier] = useState(category.tier || "");
  const [offense, setOffense] = useState(String(category.offense_points ?? 0));
  const [defense, setDefense] = useState(String(category.defense_penalty ?? 0));
  const [description, setDescription] = useState(category.description || "");
  const [isActive, setIsActive] = useState(category.is_active !== false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(category.name);
    setPort(String(category.default_port));
    setProtocol(category.protocol || "tcp");
    setTier(category.tier || "");
    setOffense(String(category.offense_points ?? 0));
    setDefense(String(category.defense_penalty ?? 0));
    setDescription(category.description || "");
    setIsActive(category.is_active !== false);
  }, [category]);

  const save = async () => {
    if (!canWrite) return;
    setBusy(true);
    setError(null);
    try {
      await updateAdServiceCategory(category.id, {
        name: name.trim() || category.name,
        default_port: Number(port) || category.default_port,
        protocol,
        tier,
        offense_points: Number(offense) || 0,
        defense_penalty: Number(defense) || 0,
        description,
        is_active: isActive,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelChrome
      title={`Category · ${category.name}`}
      onClose={onClose}
      footer={
        canWrite ? (
          <Button disabled={busy} onClick={() => void save()}>
            Save category
          </Button>
        ) : null
      }
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canWrite} />
        <TextField label="Default port" type="number" value={port} onChange={(e) => setPort(e.target.value)} disabled={!canWrite} />
        <FormSelect
          label="Protocol"
          value={protocol}
          disabled={!canWrite}
          onChange={setProtocol}
        >
          {SERVICE_PROTOCOLS.map((p) => (
            <option key={p} value={p}>
              {p.toUpperCase()}
            </option>
          ))}
        </FormSelect>
        <TextField label="Tier" value={tier} onChange={(e) => setTier(e.target.value)} disabled={!canWrite} />
        <TextField label="Offense points" type="number" value={offense} onChange={(e) => setOffense(e.target.value)} disabled={!canWrite} />
        <TextField label="Defense penalty" type="number" value={defense} onChange={(e) => setDefense(e.target.value)} disabled={!canWrite} />
        <FormSelect
          label="Active"
          value={isActive ? "true" : "false"}
          disabled={!canWrite}
          onChange={(v) => setIsActive(v === "true")}
        >
          <option value="true">Yes</option>
          <option value="false">No</option>
        </FormSelect>
      </div>
      <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!canWrite} />
    </PanelChrome>
  );
}

/** Masked secret with View/Hide and Copy (machine credentials). */
function SecretRow({
  label,
  hint,
  value,
  emptyText,
  onCopied,
}: {
  label: string;
  hint?: string;
  value?: string | null;
  emptyText: string;
  onCopied: () => void;
}) {
  const [show, setShow] = useState(false);
  const secret = (value || "").trim();
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-[var(--text)]">
        {label}
        {hint ? (
          <span className="ml-2 font-normal text-[var(--text-muted)]">{hint}</span>
        ) : null}
      </p>
      {secret ? (
        <div className="flex flex-wrap items-center gap-2">
          <code className="break-all rounded bg-[var(--surface-muted)] px-2 py-1 font-mono text-sm">
            {show ? secret : "•".repeat(Math.min(secret.length, 64))}
          </code>
          <Button
            size="sm"
            variant="secondary"
            type="button"
            onClick={() => setShow((v) => !v)}
          >
            {show ? "Hide" : "View"}
          </Button>
          {show ? (
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(secret);
                onCopied();
              }}
            >
              Copy
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-[var(--text-muted)]">{emptyText}</p>
      )}
    </div>
  );
}

const VM_API_TRUST: Record<
  NonNullable<AdMachine["vm_api_trust"]>,
  { label: string; tone: "neutral" | "success" | "danger" | "warning" }
> = {
  pinned: {
    label: "Pinned",
    tone: "success"
  },
  not_enrolled: {
    label: "Not enrolled",
    tone: "warning",
  },
  unverified: {
    label: "Unverified",
    tone: "neutral",
  },
  cannot_pin: {
    label: "Cannot pin",
    tone: "danger",
  },
};

const ENTITLED_CHECK: Record<
  AdEntitledSlotCheck["state"],
  { label: string; tone: "neutral" | "success" | "danger" | "warning" }
> = {
  in_sync: { label: "In sync", tone: "success" },
  not_set: { label: "Not set", tone: "neutral" },
  type_changed: { label: "Type changed — rotate", tone: "warning" },
  unknown_generation: { label: "Unknown generation", tone: "danger" },
};

const ENTITLED_SECRET_LABELS: Record<string, string> = {
  password: "Password",
  private_key_pem: "Private key (PEM)",
  cert_pem: "Client certificate (PEM)",
  key_pem: "Client key (PEM)",
};

/**
 * Entitled-staff credentials of one machine: reveal (audited), check the VM
 * (`GET /infra/v1/entitled`), sync (fill the slots not in sync, as the automatic
 * pass does) and set / rotate (`PUT`).
 */
function MachineEntitledSection({
  machine,
  canWrite,
  onMessage,
  onError,
  onSaved,
}: {
  machine: AdMachine;
  canWrite: boolean;
  onMessage: (text: string) => void;
  onError: (text: string) => void;
  /** Reload the machine (its automatic sync state changed). */
  onSaved: () => void | Promise<void>;
}) {
  const { confirm } = usePlatformDialog();
  const [state, setState] = useState<AdEntitledState | null>(null);
  const [checks, setChecks] = useState<AdEntitledSlotCheck[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const running = machine.status === "running";

  const run = async (action: () => Promise<void>, failure: string) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      onError(err instanceof Error ? err.message : failure);
    } finally {
      setBusy(false);
    }
  };

  const load = () =>
    run(async () => setState(await getAdMachineEntitled(machine.id)), "Load failed");

  const check = () =>
    run(async () => {
      const { slots, ...held } = await checkAdMachineEntitled(machine.id);
      setChecks(slots);
      setState(held);
    }, "Check failed");

  const rotate = async () => {
    const slots = [...selected].sort();
    const ok = await confirm({
      title: "Set entitled staff credentials",
      message:
        `Create new credentials for ${slots.length ? slots.join(", ") : "every owner-checked service"} ` +
        "and send their verifiers to the VM as a new generation. The VM then accepts only " +
        "the new credentials for those services.",
      confirmLabel: "Set credentials",
    });
    if (!ok) return;
    await run(async () => {
      const { result, ...held } = await setAdMachineEntitled(machine.id, slots);
      setState(held);
      setChecks(null);
      setSelected(new Set());
      onMessage(
        `Entitled generation ${result.generation} ${result.result || "accepted"} on the VM.`,
      );
      await onSaved();
    }, "Set failed");
  };

  const sync = () =>
    run(async () => {
      const { result, ...held } = await syncAdMachineEntitled(machine.id);
      setState(held);
      setChecks(null);
      onMessage(
        result
          ? `Entitled generation ${result.generation} ${result.result || "accepted"} on the VM.`
          : "Every owner-checked service is already in sync.",
      );
      await onSaved();
    }, "Sync failed");
  const toggle = (slot: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slot)) next.delete(slot);
      else next.add(slot);
      return next;
    });

  const slots = SERVICE_SLOTS.filter(
    (slot) =>
      state?.declared.some((d) => d.slot === slot) ||
      state?.credentials.some((c) => c.slot === slot) ||
      checks?.some((c) => c.slot === slot && c.state !== "not_set"),
  );

  return (
    <div className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Entitled staff</span>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void load()}>
          {state ? "Reload" : "Show credentials"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || !running}
          onClick={() => void check()}
        >
          Check VM
        </Button>
        {canWrite ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || !running}
            onClick={() => void sync()}
            title="New credentials only for the services the VM does not hold in sync"
          >
            Sync now
          </Button>
        ) : null}
        {canWrite ? (
          <Button size="sm" disabled={busy || !running} onClick={() => void rotate()}>
            {selected.size ? `Set / rotate ${selected.size}` : "Set / rotate all"}
          </Button>
        ) : null}
      </div>
      {machine.entitled_sync_halted ? (
        <p className="text-xs text-[var(--danger)]">
          Automatic sync stopped: {machine.entitled_sync_error || "no detail"}. Fix the cause,
          then Sync now or Set resumes it.
        </p>
      ) : machine.entitled_sync_error ? (
        <p className="text-xs text-[var(--text-muted)]">
          Automatic sync retrying ({machine.entitled_sync_attempts ?? 0} failed so far):{" "}
          {machine.entitled_sync_error}
          {machine.entitled_sync_next_attempt_at
            ? ` · next ${formatDate(machine.entitled_sync_next_attempt_at)}`
            : ""}
        </p>
      ) : null}
      {state && slots.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          No service of this challenge declares an entitled staff type.
        </p>
      ) : null}
      {slots.length ? (
        <table className="w-full border-collapse text-left text-xs">
          <thead className="text-[var(--text-muted)]">
            <tr>
              {canWrite ? <th className="w-6 py-1" /> : null}
              <th className="py-1 font-medium">Slot</th>
              <th className="py-1 font-medium">Type</th>
              <th className="py-1 font-medium">Held generations</th>
              <th className="py-1 font-medium">VM</th>
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => {
              const declared = state?.declared.find((d) => d.slot === slot);
              const held = state?.credentials.filter((c) => c.slot === slot) || [];
              const vm = checks?.find((c) => c.slot === slot);
              const verdict = vm ? ENTITLED_CHECK[vm.state] : null;
              return (
                <tr key={slot} className="border-t border-[var(--border)]">
                  {canWrite ? (
                    <td className="py-1">
                      <input
                        type="checkbox"
                        aria-label={`Rotate ${slot}`}
                        disabled={!declared || busy}
                        checked={selected.has(slot)}
                        onChange={() => toggle(slot)}
                      />
                    </td>
                  ) : null}
                  <td className="py-1 font-medium">{slot}</td>
                  <td className="py-1">
                    {declared ? `${declared.type}${declared.role ? ` · ${declared.role}` : ""}` : "—"}
                  </td>
                  <td className="py-1">
                    {held.length
                      ? held
                          .map((c) => `${c.generation}${c.acknowledged_at ? "" : " (pending)"}`)
                          .join(", ")
                      : "—"}
                  </td>
                  <td className="py-1">
                    {verdict ? (
                      <span className="flex flex-wrap items-center gap-1">
                        <Badge tone={verdict.tone}>{verdict.label}</Badge>
                        {vm?.vm_generation != null ? `gen ${vm.vm_generation} · ${vm.vm_type}` : null}
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">not checked</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {state?.credentials.map((c) => (
        <div key={`${c.slot}-${c.generation}`} className="space-y-2 border-t border-[var(--border)] pt-2">
          <p className="text-xs font-medium">
            {c.slot} · generation {c.generation} · {c.type}
            {c.acknowledged_at
              ? ` · confirmed ${formatDate(c.acknowledged_at)}`
              : " · pending (not confirmed by the VM)"}
          </p>
          {c.secret ? (
            Object.entries(c.secret).map(([field, value]) => (
              <SecretRow
                key={field}
                label={ENTITLED_SECRET_LABELS[field] || field}
                value={value}
                emptyText="—"
                onCopied={() => onMessage(`${c.slot} ${ENTITLED_SECRET_LABELS[field] || field} copied.`)}
              />
            ))
          ) : (
            <p className="text-xs text-[var(--text-muted)]">Cannot decrypt: {c.secret_error}</p>
          )}
        </div>
      ))}
    </div>
  );
}

export function MachineDetailPanel({
  machine,
  eventNamespace,
  canWrite,
  onClose,
  onSaved,
}: CommonProps & {
  machine: AdMachine;
  /** Event global namespace — used on deploy and shown read-only. */
  eventNamespace?: string;
}) {
  const [hostname, setHostname] = useState(machine.hostname || "");
  const [ip, setIp] = useState(machine.ip_address || "");
  const resolvedNamespace =
    (eventNamespace || "").trim() ||
    machine.namespace ||
    machine.k8s_namespace ||
    "";
  const [busy, setBusy] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [progressMode, setProgressMode] = useState<"deploy" | "stop">("deploy");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { confirm } = usePlatformDialog();

  useEffect(() => {
    setHostname(machine.hostname || "");
    setIp(machine.ip_address || "");
    setError(null);
    setMessage(null);
  }, [machine, eventNamespace]);

  const save = async () => {
    if (!canWrite) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const payload = {
        hostname,
        ip_address: ip || null,
      };
      await updateAdMachine(machine.id, payload);
      setMessage("Machine saved.");
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const machineDeployed =
    machine.status === "running" || machine.status === "deploying";

  const progressChallengeName =
    machine.challenge_name || machine.vm_name || machine.id.slice(0, 8);

  const spawn = async () => {
    if (!canWrite) return;
    setBusy(true);
    setProgressMode("deploy");
    setProgressOpen(true);
    setError(null);
    setMessage(null);
    try {
      await spawnAdMachine(machine.id);
      setMessage("Instance deployed from the challenge YAML template.");
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deploy failed");
    } finally {
      setProgressOpen(false);
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!canWrite) return;
    setBusy(true);
    setProgressMode("stop");
    setProgressOpen(true);
    setError(null);
    setMessage(null);
    try {
      await stopAdMachine(machine.id);
      setMessage("VM stopped.");
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stop failed");
    } finally {
      setProgressOpen(false);
      setBusy(false);
    }
  };

  const trust = machine.vm_api_trust ? VM_API_TRUST[machine.vm_api_trust] : null;
  const canReEnrol =
    canWrite &&
    machine.status === "running" &&
    (machine.vm_api_trust === "pinned" || machine.vm_api_trust === "not_enrolled");

  const reEnrol = async () => {
    if (!canReEnrol) return;
    const ok = await confirm({
      title: "Re-enrol VM certificate",
      message:
        "Forget the pinned certificate and accept the one this VM proves now. VM " +
        "certificates do not change on service resets, so only do this after " +
        "investigating why the pinned one was rejected.",
      confirmLabel: "Re-enrol",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await reEnrolAdMachine(machine.id);
      if (updated.vm_api_trust === "pinned") {
        setMessage("Certificate proven and pinned.");
      } else {
        setError(
          `Not enrolled yet, retrying in the background: ${updated.enrol_error || "no detail"}`,
        );
      }
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Re-enrol failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <ChallengeDeployProgressModal
      open={progressOpen}
      challengeName={progressChallengeName}
      teamName={machine.team_name}
      mode={progressMode}
    />
    <PanelChrome
      title={`Machine · ${machine.vm_name || machine.id.slice(0, 8)}`}
      onClose={onClose}
      footer={
        canWrite ? (
          <>
            <Button disabled={busy} onClick={() => void save()}>
              Save machine
            </Button>
            {machineDeployed ? (
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => void stop()}
              >
                Stop
              </Button>
            ) : (
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => void spawn()}
              >
                Deploy
              </Button>
            )}
          </>
        ) : null
      }
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge>{machine.status || "—"}</Badge>
        <span>Team: {machine.team_name || "unassigned (team-less)"}</span>
        <span>Event: {machine.event_name || "—"}</span>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        One instance of the challenge, created by the challenge Deploy. Deploy
        here re-renders the challenge YAML template for this instance (its own
        VM name) and applies it; a running instance must be stopped first.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="VM name"
          value={machine.vm_name || ""}
          disabled
          title="Set by deploy (template name + instance suffix)"
        />
        <TextField
          label="Challenge"
          value={machine.challenge_name || machine.challenge.slice(0, 8)}
          disabled
        />
        <TextField
          label="Hostname"
          value={hostname}
          onChange={(e) => setHostname(e.target.value)}
          disabled={!canWrite}
        />
        <TextField
          label="IP"
          value={ip}
          onChange={(e) => setIp(e.target.value)}
          disabled={!canWrite}
          placeholder="Filled on deploy"
        />
        <TextField
          label="Namespace (event)"
          value={resolvedNamespace}
          onChange={() => undefined}
          disabled
          title="Taken from the event global namespace on deploy"
        />
      </div>
      {trust ? (
        <div className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">VM API trust</span>
            <Badge tone={trust.tone}>{trust.label}</Badge>
            {canReEnrol ? (
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => void reEnrol()}
              >
                Re-enrol
              </Button>
            ) : null}
          </div>
          {/* <p className="text-xs text-[var(--text-muted)]">{trust.help}</p> */}
          {machine.server_cert_sha256 ? (
            <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
              <dt className="text-[var(--text-muted)]">Fingerprint (SHA-256)</dt>
              <dd className="font-mono" title={machine.server_cert_sha256}>
                {machine.server_cert_sha256.slice(0, 16)}…
              </dd>
              <dt className="text-[var(--text-muted)]">Enrolled</dt>
              <dd>{formatDate(machine.server_cert_enrolled_at)}</dd>
              <dt className="text-[var(--text-muted)]">Expires</dt>
              <dd>{formatDate(machine.server_cert_not_after)}</dd>
            </dl>
          ) : null}
          {machine.vm_api_trust === "not_enrolled" && machine.enrol_error ? (
            <p className="text-xs text-[var(--text-muted)]">
              Last attempt ({machine.enrol_attempts ?? 0} so far): {machine.enrol_error}
              {machine.enrol_next_attempt_at
                ? ` · next ${formatDate(machine.enrol_next_attempt_at)}`
                : ""}
            </p>
          ) : null}
        </div>
      ) : null}
      {/* key → secrets re-mask when a different machine is opened */}
      <div key={machine.id} className="space-y-4">
        <SecretRow
          label="Auth token"
          value={machine.auth_token}
          emptyText="No token yet — created when the machine deploys successfully."
          onCopied={() => setMessage("Auth token copied.")}
        />
        <SecretRow
          label="Organiser password"
          hint="SSH user: organiser"
          value={machine.organiser_password}
          emptyText="Not generated — created when the machine deploys."
          onCopied={() => setMessage("Organiser password copied.")}
        />
        <SecretRow
          label="Maintainer password"
          hint="SSH user: maintainer"
          value={machine.maintainer_password}
          emptyText="Not generated — created when the machine deploys."
          onCopied={() => setMessage("Maintainer password copied.")}
        />
      </div>
      <MachineEntitledSection
        key={`entitled-${machine.id}`}
        machine={machine}
        canWrite={canWrite}
        onMessage={(text) => {
          setError(null);
          setMessage(text);
        }}
        onError={(text) => {
          setMessage(null);
          setError(text);
        }}
        onSaved={onSaved}
      />
    </PanelChrome>
    </>
  );
}

export function ServiceDetailPanel({
  service,
  challenges,
  categories,
  canWrite,
  onClose,
  onSaved,
}: CommonProps & {
  service: AdService;
  challenges: AdChallenge[];
  categories: AdServiceCategory[];
}) {
  const [name, setName] = useState(service.name);
  const [port, setPort] = useState(String(service.port ?? ""));
  const [slot, setSlot] = useState(service.slot);
  const [challengeId, setChallengeId] = useState(service.challenge);
  const [categoryId, setCategoryId] = useState(service.category);
  const [probe, setProbe] = useState(service.probe_script || "");
  const [entitledType, setEntitledType] = useState<EntitledType>(
    service.entitled_type || "",
  );
  const [entitledRole, setEntitledRole] = useState(service.entitled_role || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(service.name);
    setPort(String(service.port ?? ""));
    setSlot(service.slot);
    setChallengeId(service.challenge);
    setCategoryId(service.category);
    setProbe(service.probe_script || "");
    setEntitledType(service.entitled_type || "");
    setEntitledRole(service.entitled_role || "");
  }, [service]);

  const save = async () => {
    if (!canWrite) return;
    setBusy(true);
    setError(null);
    try {
      await updateAdService(service.id, {
        name: name.trim() || service.name,
        port: port === "" ? null : Number(port),
        slot: slot.trim().toUpperCase(),
        challenge: challengeId,
        category: categoryId,
        probe_script: probe,
        entitled_type: entitledType,
        entitled_role: entitledRole.trim(),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelChrome
      title={`Service · ${service.slot} ${service.name}`}
      onClose={onClose}
      footer={
        canWrite ? (
          <Button disabled={busy} onClick={() => void save()}>
            Save service
          </Button>
        ) : null
      }
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      <p className="text-xs text-[var(--text-muted)]">
        Template service: every instance of the challenge runs it. Live status
        is shown per team on each machine.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canWrite} />
        <FormSelect
          label="Slot"
          value={slot}
          disabled={!canWrite}
          onChange={setSlot}
        >
          {SERVICE_SLOTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </FormSelect>
        <FormSelect
          label="Challenge"
          value={challengeId}
          disabled={!canWrite}
          onChange={setChallengeId}
        >
          {!challenges.some((c) => c.id === challengeId) ? (
            <option value={challengeId}>
              {service.challenge_name || challengeId.slice(0, 8)}
            </option>
          ) : null}
          {challenges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </FormSelect>
        <FormSelect
          label="Category"
          value={categoryId}
          disabled={!canWrite}
          onChange={setCategoryId}
        >
          {!categories.some((c) => c.id === categoryId) ? (
            <option value={categoryId}>
              {service.category_name || categoryId.slice(0, 8)}
            </option>
          ) : null}
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} (:{c.default_port})
            </option>
          ))}
        </FormSelect>
        <TextField
          label="Port override"
          type="number"
          value={port}
          onChange={(e) => setPort(e.target.value)}
          disabled={!canWrite}
          placeholder="Category default if empty"
        />
        <FormSelect
          label="Entitled staff credential"
          value={entitledType}
          disabled={!canWrite}
          onChange={(v) => setEntitledType(v as EntitledType)}
        >
          {ENTITLED_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.value ? t.label : "None (not owner-checked)"}
            </option>
          ))}
        </FormSelect>
        <TextField
          label="Entitled staff role"
          value={entitledRole}
          onChange={(e) => setEntitledRole(e.target.value)}
          disabled={!canWrite || !entitledType}
          placeholder="e.g. records clerk"
        />
        <TextField
          label="Effective port"
          value={String(service.effective_port ?? "—")}
          disabled
        />
      </div>
      <div className="space-y-1">
        <span className="text-sm text-[var(--text-muted)]">Probe script</span>
        <ProbeScriptEditor
          value={probe}
          canWrite={canWrite}
          onChange={setProbe}
          hint={
            canWrite
              ? "Type manually or upload a script file; content loads into the editor so you can edit before saving."
              : undefined
          }
        />
      </div>
    </PanelChrome>
  );
}

export function PauseDetailPanel({
  pause,
  canWrite,
  onClose,
  onDelete,
}: {
  pause: AdPause;
  canWrite: boolean;
  onClose: () => void;
  onDelete?: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    if (!canWrite || !onDelete) return;
    if (pause.type === "runtime") {
      setError("Runtime pauses are managed via event Pause/Resume.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelChrome
      title={`Pause · ${pause.type}`}
      onClose={onClose}
      footer={
        canWrite && pause.type !== "runtime" && onDelete ? (
          <Button
            disabled={busy}
            variant="ghost"
            onClick={() => void remove()}
          >
            Delete pause
          </Button>
        ) : null
      }
    >
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <span className="text-[var(--text-muted)]">Type: </span>
          {pause.type}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">Status: </span>
          {pause.status}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">After round: </span>
          {pause.after_round ?? "—"}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">Duration (sec): </span>
          {pause.duration_seconds ?? "—"}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">Start: </span>
          {pause.start_time ? formatDate(pause.start_time) : "—"}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">End: </span>
          {pause.end_time ? formatDate(pause.end_time) : "—"}
        </p>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        Deleting a scheduled pause recalculates the event end time.
      </p>
    </PanelChrome>
  );
}

export function PlayingTeamDetailPanel({
  playingTeam,
  onClose,
}: {
  playingTeam: AdPlayingTeam;
  onClose: () => void;
}) {
  const members = playingTeam.members || [];
  return (
    <PanelChrome
      title={`Team · ${playingTeam.team_name || playingTeam.team.slice(0, 8)}`}
      onClose={onClose}
    >
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <span className="text-[var(--text-muted)]">Code: </span>
          {playingTeam.team_code || "—"}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">Challenge: </span>
          {playingTeam.challenge_name || playingTeam.challenge.slice(0, 8)}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">VM: </span>
          {playingTeam.machine_name || "—"} ({playingTeam.machine_status || "none"})
        </p>
        <p>
          <span className="text-[var(--text-muted)]">IP: </span>
          {playingTeam.machine_ip || "—"}
        </p>
        <p>
          <span className="text-[var(--text-muted)]">Services: </span>
          {playingTeam.services_up ?? 0} up / {playingTeam.services_down ?? 0} down /{" "}
          {playingTeam.services_total ?? 0} total
        </p>
        <p>
          <span className="text-[var(--text-muted)]">Flags: </span>
          {playingTeam.flags_captured ?? 0} captured / {playingTeam.flags_total ?? 0}{" "}
          total
        </p>
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium">
          Members ({playingTeam.member_count ?? members.length})
        </p>
        {members.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No members listed.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {members.map((m) => (
              <li key={m.id} className="flex flex-wrap gap-2">
                <span>{m.username || m.email || m.user_id?.slice(0, 8)}</span>
                {m.is_captain ? <Badge>captain</Badge> : null}
                {m.is_approved ? <Badge>approved</Badge> : <Badge>pending</Badge>}
                {m.email ? (
                  <span className="text-[var(--text-muted)]">{m.email}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </PanelChrome>
  );
}
