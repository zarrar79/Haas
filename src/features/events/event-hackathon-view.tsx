"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StickyToolbar } from "@/components/ui/sticky-toolbar";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import {
  EventHackathonDetailsPanel,
  type EventHackathonDetailsHandle,
} from "@/features/events/event-hackathon-details-panel";
import { EventHackathonRosterPanel } from "@/features/events/event-hackathon-roster-panel";
import { EventOrgSponsorsPanel } from "@/features/events/event-org-sponsors-panel";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import { EventStaffRolesPanel } from "@/features/roles/event-staff-roles-panel";

type Tab = "details" | "roster" | "staff" | "orgs-sponsors";

const TABS: { id: Tab; label: string; description: string }[] = [
  {
    id: "details",
    label: "Details",
    description: "",
  },
  {
    id: "roster",
    label: "Teams & challenges",
    description:
      "Compare available vs playing-roster teams and challenges. Add or remove from the live event.",
  },
  {
    id: "staff",
    label: "Staff roles",
    description:
      "Assign Manager, Moderator, and other limited roles for this event.",
  },
  {
    id: "orgs-sponsors",
    label: "Organizations & sponsors",
    description: "Set the primary organization and attached sponsors for this event.",
  },
];

function parseTab(value: string | null): Tab {
  if (value === "organizations" || value === "sponsors") {
    return "orgs-sponsors";
  }
  if (
    value === "orgs-sponsors" ||
    value === "staff" ||
    value === "roster" ||
    value === "details"
  ) {
    return value;
  }
  return "details";
}

type Props = { hackathonId: string };

export function EventHackathonView({ hackathonId }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { canMutateEvent } = useHaasAccess();
  const { setSelectedHackathonId } = useSelectedEvent();
  const detailsRef = useRef<EventHackathonDetailsHandle>(null);
  const [activeId, setActiveId] = useState(hackathonId);
  const [tab, setTab] = useState<Tab>(() => parseTab(searchParams.get("tab")));
  const [isSaving, setIsSaving] = useState(false);

  const canWrite = canMutateEvent(activeId);

  useEffect(() => {
    setActiveId(hackathonId);
    if (hackathonId) setSelectedHackathonId(hackathonId);
  }, [hackathonId, setSelectedHackathonId]);

  useEffect(() => {
    setTab(parseTab(searchParams.get("tab")));
  }, [searchParams]);

  function onTabChange(next: Tab) {
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === "details") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(
      qs
        ? `/events/${activeId}/hackathon?${qs}`
        : `/events/${activeId}/hackathon`,
    );
  }

  const activeTab = TABS.find((t) => t.id === tab) || TABS[0];

  return (
    <div className="w-full">
      <PageHeader eyebrow="Event workspace" title="Hackathon" />

      <StickyToolbar layout="plain">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={tab === item.id ? "primary" : "secondary"}
                onClick={() => onTabChange(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          {tab === "details" && canWrite ? (
            <Button
              size="sm"
              disabled={isSaving}
              onClick={() => void detailsRef.current?.save()}
            >
              {isSaving ? "Saving…" : "Save"}
            </Button>
          ) : null}
        </div>
        {activeTab.description ? (
          <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
            {activeTab.description}
          </p>
        ) : null}
      </StickyToolbar>

      {tab === "details" ? (
        <EventHackathonDetailsPanel
          ref={detailsRef}
          hackathonId={activeId}
          onSavingChange={setIsSaving}
        />
      ) : null}
      {tab === "roster" ? (
        <EventHackathonRosterPanel hackathonId={activeId} />
      ) : null}
      {tab === "staff" ? <EventStaffRolesPanel hackathonId={activeId} /> : null}
      {tab === "orgs-sponsors" ? (
        <EventOrgSponsorsPanel hackathonId={activeId} />
      ) : null}
    </div>
  );
}
