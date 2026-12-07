"use client";

/**
 * Standalone A&D challenge create/edit modal — same form as the event A&D
 * Challenges panel, usable from the global Challenges catalog.
 */

import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Loader } from "@/components/ui/loader";
import { ChallengeDetailPanel } from "@/features/attack-defence/ad-detail-panels";
import {
  getAdChallenge,
  listAdServiceCategories,
  type AdChallenge,
  type AdServiceCategory,
} from "@/features/attack-defence/attack-defence-api";

type AdChallengeCreateModalProps = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  canWrite?: boolean;
  /** When set, load and edit that A&D challenge instead of creating. */
  challengeId?: string | null;
};

export function AdChallengeCreateModal({
  open,
  onClose,
  onSaved,
  canWrite = true,
  challengeId = null,
}: AdChallengeCreateModalProps) {
  const [categories, setCategories] = useState<AdServiceCategory[]>([]);
  const [challenge, setChallenge] = useState<AdChallenge | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setChallenge(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const cats = await listAdServiceCategories();
        if (cancelled) return;
        setCategories(cats);
        if (challengeId) {
          const row = await getAdChallenge(challengeId);
          if (cancelled) return;
          setChallenge(row);
        } else {
          setChallenge(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : challengeId
                ? "Failed to load A&D challenge."
                : "Failed to load A&D service categories.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, challengeId]);

  if (!open) return null;

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)]">
        <div className="flex items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text-muted)]">
          <Loader size="sm" />
          Loading A&amp;D challenge form…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4">
        <div className="w-full max-w-md space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <Alert variant="error">{error}</Alert>
          <button
            type="button"
            className="text-sm font-medium text-[var(--accent)] underline"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <ChallengeDetailPanel
      challenge={challenge}
      categories={categories}
      canWrite={canWrite}
      onClose={onClose}
      onSaved={async () => {
        await onSaved();
        // Keep edit open after save so operators can deploy; close after create.
        if (!challengeId) onClose();
      }}
    />
  );
}
