"use client";

import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/ui/modal-shell";

export type ChallengeCreateKind = "ctf" | "ad";

type ChallengeTypePickerModalProps = {
  open: boolean;
  onClose: () => void;
  onPick: (kind: ChallengeCreateKind) => void;
  /** When false, A&D option is shown disabled (e.g. event-only admins). */
  allowAd?: boolean;
  adDisabledReason?: string;
};

export function ChallengeTypePickerModal({
  open,
  onClose,
  onPick,
  allowAd = true,
  adDisabledReason = "Only platform operators can create Attack & Defense challenges.",
}: ChallengeTypePickerModalProps) {
  if (!open) return null;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      panelClassName="max-w-xl"
      ariaLabel="Choose challenge type"
    >
      <div className="border-b border-[var(--border)] px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              New challenge
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[var(--text)]">
              What kind of challenge?
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              CTF and Attack &amp; Defense use separate forms and data models.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      <div className="space-y-3 px-5 py-5">
        <button
          type="button"
          onClick={() => onPick("ctf")}
          className="flex w-full flex-col items-start gap-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-4 py-3.5 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface-2,var(--bg))]"
        >
          <span className="text-sm font-semibold text-[var(--text)]">
            CTF challenge
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            Flags, questions, categories, and VM/non-VM CTF content for events.
          </span>
        </button>

        <button
          type="button"
          disabled={!allowAd}
          title={!allowAd ? adDisabledReason : undefined}
          onClick={() => {
            if (!allowAd) return;
            onPick("ad");
          }}
          className="flex w-full flex-col items-start gap-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-4 py-3.5 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface-2,var(--bg))] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[var(--border)] disabled:hover:bg-[var(--bg)]"
        >
          <span className="text-sm font-semibold text-[var(--text)]">
            Attack &amp; Defense challenge
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            Reusable A&amp;D template: deploy YAML and eight services (S01–S08).
            Not tied to a specific event until teams are enrolled.
          </span>
          {!allowAd ? (
            <span className="mt-1 text-[11px] text-[var(--warning,var(--text-muted))]">
              {adDisabledReason}
            </span>
          ) : null}
        </button>
      </div>
    </ModalShell>
  );
}
