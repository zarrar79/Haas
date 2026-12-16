import type { PlayingEventWindow } from "@/features/settings/settings-api";

/** Parent Event may allow infinite CTF / KOTH / A&D only when it is infinite. */
export function eventAllowsModeInfinite(
  event: PlayingEventWindow | null | undefined,
): boolean {
  return Boolean(event?.isInfinite);
}

export function modeInfiniteBlockedMessage(modeName: string): string {
  return `The event is finite; you cannot set the sub event "${modeName}" time to infinite.`;
}
