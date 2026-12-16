"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BiChevronRight } from "react-icons/bi";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PageLoader } from "@/components/ui/loader";
import { buildAdEventSectionHref } from "@/features/attack-defence/ad-nav";
import {
  getPlaying,
  type ModeScheduleBlock,
  type PlayingModes,
} from "@/features/settings/settings-api";
import { onPlayingScheduleChanged } from "@/features/settings/playing-schedule-sync";
import { redirectIfUnauthorized } from "@/lib/client-api";
import { formatDate } from "@/lib/format";

type ModeKey = keyof PlayingModes;

type ModeCard = {
  key: ModeKey;
  label: string;
  hint: string;
  href: string;
};

function modeCards(hackathonId: string): ModeCard[] {
  return [
    {
      key: "ctf",
      label: "CTF",
      hint: "Jeopardy / challenge play",
      href: `/events/${hackathonId}/ctf`,
    },
    {
      key: "koth",
      label: "King of the Hill",
      hint: "KOTH sessions & round clock",
      href: `/events/${hackathonId}/koth/schedule`,
    },
    {
      key: "attackDefense",
      label: "Attack & Defense",
      hint: "A&D match & services",
      href: buildAdEventSectionHref(hackathonId, "overview"),
    },
  ];
}

function ScheduleDates({ block }: { block: ModeScheduleBlock | null | undefined }) {
  if (block?.isInfinite) {
    return (
      <p className="mt-auto text-xs font-medium text-[var(--text-muted)]">
        Infinite
      </p>
    );
  }

  if (!block?.start && !block?.end) {
    return (
      <p className="mt-auto text-xs font-medium text-[var(--text-muted)]">
        Schedule not configured
      </p>
    );
  }

  return (
    <div className="mt-auto grid grid-cols-2 gap-3 text-xs leading-snug">
      <div className="min-w-0">
        <span className="block text-[var(--text-muted)]">Start date:</span>
        <span className="mt-0.5 block truncate font-medium text-[var(--text)]">
          {block.start ? formatDate(block.start) : "—"}
        </span>
      </div>
      <div className="min-w-0">
        <span className="block text-[var(--text-muted)]">End date:</span>
        <span className="mt-0.5 block truncate font-medium text-[var(--text)]">
          {block.end ? formatDate(block.end) : "—"}
        </span>
      </div>
    </div>
  );
}

function statusBadges(block: ModeScheduleBlock | null | undefined) {
  const badges: { key: string; tone: "success" | "danger" | "warning" | "neutral"; label: string }[] =
    [];
  if (!block) {
    badges.push({ key: "unset", tone: "neutral", label: "Unset" });
    return badges;
  }
  if (block.enabled === false) {
    badges.push({ key: "off", tone: "neutral", label: "Disabled" });
  } else {
    badges.push({ key: "on", tone: "success", label: "Enabled" });
  }
  if (block.isPaused) {
    badges.push({ key: "paused", tone: "warning", label: "Paused" });
  }
  if (block.isOpen) {
    badges.push({ key: "open", tone: "success", label: "Open" });
  }
  if (block.phase) {
    badges.push({
      key: "phase",
      tone: "neutral",
      label: block.phase.replace(/_/g, " "),
    });
  }
  return badges;
}

type Props = {
  hackathonId: string;
  className?: string;
};

export function EventModesOverview({ hackathonId, className = "" }: Props) {
  const router = useRouter();
  const [modes, setModes] = useState<PlayingModes | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!hackathonId) return;
      if (!opts?.silent) setIsLoading(true);
      setError(null);
      try {
        const playing = (await getPlaying(hackathonId)) || {};
        setModes(playing.modes);
      } catch (err) {
        if (redirectIfUnauthorized(err, router)) return;
        setError(
          err instanceof Error ? err.message : "Failed to load mode overview",
        );
      } finally {
        if (!opts?.silent) setIsLoading(false);
      }
    },
    [hackathonId, router],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return onPlayingScheduleChanged((id) => {
      if (id === hackathonId) void load({ silent: true });
    });
  }, [hackathonId, load]);

  const cards = modeCards(hackathonId);

  return (
    <div
      className={`rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 ${className}`}
    >
      <div className="mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-[var(--text-muted)]">
          Event modes
        </h2>
      </div>

      {error ? (
        <div className="mb-3">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}

      {isLoading ? (
        <PageLoader label="Loading modes…" variant="form" />
      ) : (
        <div className="grid gap-3">
          {cards.map((card) => {
            const block = modes?.[card.key];
            const badges = statusBadges(block);
            return (
              <Link
                key={card.key}
                href={card.href}
                className="group flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--bg)] p-4 shadow-[var(--shadow-sm)] transition hover:border-[var(--accent)] hover:bg-[var(--surface-hover)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      {card.label}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {card.hint}
                    </p>
                  </div>
                  <BiChevronRight
                    className="mt-0.5 shrink-0 text-lg text-[var(--text-muted)] transition group-hover:text-[var(--accent)]"
                    aria-hidden
                  />
                </div>

                <div className="flex flex-wrap gap-1">
                  {badges.map((b) => (
                    <Badge key={b.key} tone={b.tone}>
                      {b.label}
                    </Badge>
                  ))}
                </div>

                <ScheduleDates block={block} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
