"use client";

import { FormCheckbox } from "@/components/ui/form-fields";
import { TextField } from "@/components/ui/text-field";
import type { AdEventRules } from "@/features/attack-defence/attack-defence-api";

type KeysOf<T> = {
  [K in keyof AdEventRules]: AdEventRules[K] extends T ? K : never;
}[keyof AdEventRules];

type RuleField =
  | {
      kind: "number";
      key: KeysOf<number>;
      label: string;
      min?: number;
      max?: number;
      step?: number;
    }
  | { kind: "toggle"; key: KeysOf<boolean>; label: string };

type RuleGroup = { title: string; fields: RuleField[] };

// Limits mirror the backend's validators (AdEventRules); the backend has the last word.
const RULE_GROUPS: RuleGroup[] = [
  {
    title: "Probing",
    fields: [
      { kind: "number", key: "uptime_check_interval_sec", label: "Uptime check interval (sec)", min: 5 },
      { kind: "number", key: "direct_check_interval_sec", label: "Entitled check interval (sec)", min: 30 },
      {
        kind: "toggle",
        key: "direct_probes_enabled",
        label: "Direct probes",
      },
      {
        kind: "toggle",
        key: "entitled_checks_enabled",
        label: "Entitled checks",
      },
      { kind: "number", key: "machine_warmup_max_sec", label: "Machine warm-up limit (sec)", min: 0, max: 3600 },
      {
        kind: "number",
        key: "indirect_probe_timeout_sec",
        label: "Indirect probe timeout (sec)",
        min: 0.5,
        max: 30,
        step: 0.5,
      },
      {
        kind: "number",
        key: "direct_probe_timeout_sec",
        label: "Direct probe timeout (sec)",
        min: 0.5,
        max: 60,
        step: 0.5,
      },
      { kind: "number", key: "entitled_check_timeout_sec", label: "Entitled check timeout (sec)", min: 10, max: 900 },
      { kind: "number", key: "entitled_retries", label: "Entitled check retries", min: 0, max: 2 },
      { kind: "number", key: "entitled_retry_delay_sec", label: "Entitled retry delay (sec)", min: 0, max: 120 },
    ],
  },
  {
    title: "Scoring",
    fields: [
      { kind: "number", key: "uptime_score_cap", label: "Uptime points per round", min: 1 },
      {
        kind: "toggle",
        key: "credit_unmeasured_checks",
        label: "Credit unmeasured checks",
      },
      {
        kind: "toggle",
        key: "timeout_counts_as_down",
        label: "Timeout counts as down",
      },
      {
        kind: "toggle",
        key: "option_a_enabled",
        label: "Option A forfeit",
      },
      {
        kind: "number",
        key: "option_a_down_ratio",
        label: "Option A down share (0–1)",
        min: 0.05,
        max: 1,
        step: 0.05,
      },
    ],
  },
  {
    title: "Submissions & VM trust",
    fields: [
      { kind: "number", key: "flag_submit_rate_per_min", label: "Flag submissions per team per minute", min: 1 },
      {
        kind: "toggle",
        key: "require_vm_pinning",
        label: "Require certificate pinning",
      },
      {
        kind: "toggle",
        key: "entitled_auto_sync",
        label: "Auto-sync entitled credentials",
      },
    ],
  },
];

export function AdEventRulesFields({
  rules,
  onChange,
  disabled,
  /** When set, only render groups whose titles are listed (e.g. `["Probing"]`). */
  titles,
}: {
  rules: AdEventRules;
  onChange: (patch: Partial<AdEventRules>) => void;
  disabled?: boolean;
  titles?: string[];
}) {
  const groups = titles?.length
    ? RULE_GROUPS.filter((g) => titles.includes(g.title))
    : RULE_GROUPS;

  return (
    <div className="grid h-full gap-4">
      {groups.map((group) => (
        <section
          key={group.title}
          className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-3"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
            {group.title}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {group.fields.map((field) =>
              field.kind === "toggle" ? (
                <FormCheckbox
                  key={field.key}
                  label={field.label}
                  checked={rules[field.key]}
                  onChange={(checked) => onChange({ [field.key]: checked })}
                  disabled={disabled}
                />
              ) : (
                <TextField
                  key={field.key}
                  label={field.label}
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={String(rules[field.key])}
                  onChange={(e) => onChange({ [field.key]: Number(e.target.value) || 0 })}
                  disabled={disabled}
                />
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
