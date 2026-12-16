"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormSkeleton } from "@/components/ui/skeleton";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import {
  getHackathon,
  updateHackathon,
} from "@/features/hackathons/hackathon-api";
import { OrganizationPicker } from "@/features/organizations/organization-picker";
import { SponsorPicker } from "@/features/sponsors/sponsor-picker";
import { redirectIfUnauthorized } from "@/lib/client-api";
import type { Hackathon } from "@/types/hackathon";

type Props = {
  hackathonId: string;
  onSaved?: (hackathon: Hackathon) => void;
};

export function EventOrgSponsorsPanel({ hackathonId, onSaved }: Props) {
  const router = useRouter();
  const { canMutateEvent } = useHaasAccess();
  const canWrite = canMutateEvent(hackathonId);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [sponsorIds, setSponsorIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getHackathon(hackathonId);
      setOrganizationId(data.city || data.organization?.id || null);
      setSponsorIds((data.sponsors || []).map((s) => s.id));
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load organization and sponsors",
      );
    } finally {
      setIsLoading(false);
    }
  }, [hackathonId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave() {
    if (!canWrite) return;
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await updateHackathon(hackathonId, {
        city: organizationId,
        sponsor_ids: sponsorIds,
      });
      setOrganizationId(updated.city || updated.organization?.id || null);
      setSponsorIds((updated.sponsors || []).map((s) => s.id));
      setSuccess("Organization and sponsors saved.");
      onSaved?.(updated);
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <FormSkeleton fields={6} />;
  }

  return (
    <div className="space-y-5">
      {error ? <Alert variant="error">{error}</Alert> : null}
      {success ? <Alert variant="success">{success}</Alert> : null}

      <div className="grid gap-5 lg:grid-cols-2 lg:items-stretch">
        <section className="flex min-h-0 flex-col rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="mb-1 text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Primary organization
          </h2>
          <p className="mb-3 text-xs text-[var(--text-muted)]">
            Main org attached to this event.
          </p>
          <OrganizationPicker
            hackathonId={hackathonId}
            selectedId={organizationId}
            onChange={(id) => {
              setOrganizationId(id);
              setSuccess(null);
            }}
            disabled={!canWrite || isSaving}
          />
        </section>

        <section className="flex min-h-0 flex-col rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="mb-1 text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Attached sponsors
          </h2>
          <p className="mb-3 text-xs text-[var(--text-muted)]">
            Sponsors shown with this event.
          </p>
          <SponsorPicker
            hackathonId={hackathonId}
            selectedIds={sponsorIds}
            onChange={(ids) => {
              setSponsorIds(ids);
              setSuccess(null);
            }}
            disabled={!canWrite || isSaving}
          />
        </section>
      </div>

      {canWrite ? (
        <div className="flex justify-end">
          <Button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave()}
          >
            {isSaving ? "Saving…" : "Save organization & sponsors"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
