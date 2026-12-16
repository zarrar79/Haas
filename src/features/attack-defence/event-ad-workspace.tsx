"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-fields";
import { PageLoader } from "@/components/ui/loader";
import { PageHeader } from "@/components/ui/page-header";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import { AdEventCreateModal } from "@/features/attack-defence/ad-event-create-modal";
import type { AdEventSectionId } from "@/features/attack-defence/ad-nav";
import {
  listAdEvents,
  type AdEvent,
} from "@/features/attack-defence/attack-defence-api";
import { AdEventDetailView } from "@/features/attack-defence/event-detail-view";
import {
  EventModeSubnav,
  adSubnavItems,
} from "@/features/events/event-mode-subnav";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import { patchPlaying } from "@/features/settings/settings-api";
import { redirectIfUnauthorized } from "@/lib/client-api";

type Props = {
  hackathonId: string;
  section: AdEventSectionId;
};

/**
 * Attack & Defense inside an event workspace. Each event owns at most one
 * A&D event (PlayingHackathon.attack_defense); create or link it here.
 */
export function EventAdWorkspace({ hackathonId, section }: Props) {
  const router = useRouter();
  const { isPlatformOperator } = useHaasAccess();
  const { setSelectedHackathonId } = useSelectedEvent();

  const [adEvent, setAdEvent] = useState<AdEvent | null>(null);
  const [unlinked, setUnlinked] = useState<AdEvent[]>([]);
  const [linkId, setLinkId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (hackathonId) setSelectedHackathonId(hackathonId);
  }, [hackathonId, setSelectedHackathonId]);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const owned = await listAdEvents({ hackathon: hackathonId });
      const current = owned[0] ?? null;
      setAdEvent(current);
      if (!current && isPlatformOperator) {
        const orphans = await listAdEvents({ unlinked: "true" });
        setUnlinked(orphans);
        setLinkId(orphans[0]?.id ?? "");
      }
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(
        err instanceof Error ? err.message : "Failed to load Attack & Defense",
      );
    } finally {
      setIsLoading(false);
    }
  }, [hackathonId, isPlatformOperator, router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function linkExisting() {
    if (!linkId) return;
    setBusy(true);
    setError(null);
    try {
      await patchPlaying(hackathonId, { attackDefense: { id: linkId } });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to link A&D event");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading && !adEvent) {
    return <PageLoader label="Loading Attack & Defense…" variant="form" />;
  }

  if (adEvent) {
    return (
      <div className="w-full space-y-4">
        <EventModeSubnav items={adSubnavItems(hackathonId)} />
        <AdEventDetailView
          key={adEvent.id}
          eventId={adEvent.id}
          hackathonId={hackathonId}
          initialSection={section}
        />
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader
        eyebrow="Attack & Defense"
        title="No Attack & Defense yet"
        description="Create the A&D track for this event. Its teams, matchups and scoring belong to this event only."
      />
      {error ? <Alert variant="error">{error}</Alert> : null}
      {!isPlatformOperator ? (
        <Alert variant="info">
          A platform operator needs to create the Attack &amp; Defense track
          for this event.
        </Alert>
      ) : (
        <div className="grid max-w-2xl gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" disabled={busy} onClick={() => setCreateOpen(true)}>
              Create A&amp;D event
            </Button>
            <span className="text-xs text-[var(--text-muted)]">
              Rounds, namespace, challenges and team matchups.
            </span>
          </div>
          {unlinked.length > 0 ? (
            <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-4">
              <FormSelect
                label="Or attach an existing A&D event not used by any event"
                value={linkId}
                onChange={setLinkId}
                disabled={busy}
                className="min-w-64 flex-1"
              >
                {unlinked.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.status})
                  </option>
                ))}
              </FormSelect>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || !linkId}
                onClick={() => void linkExisting()}
              >
                Attach
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <AdEventCreateModal
        hackathonId={hackathonId}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => void load()}
      />
    </div>
  );
}
