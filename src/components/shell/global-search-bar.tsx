"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BiCalendarEvent,
  BiChip,
  BiGroup,
  BiHelpCircle,
  BiSearch,
  BiServer,
  BiUser,
} from "react-icons/bi";

import { Loader } from "@/components/ui/loader";
import {
  runGlobalSearch,
  SEARCH_TYPE_LABELS,
  type GlobalSearchResult,
  type GlobalSearchResultType,
} from "@/features/search/global-search-api";

const TYPE_ICONS: Record<GlobalSearchResultType, typeof BiSearch> = {
  challenge: BiChip,
  team: BiGroup,
  user: BiUser,
  machine: BiServer,
  question: BiHelpCircle,
  event: BiCalendarEvent,
};

type Props = {
  className?: string;
  inputClassName?: string;
  placeholder?: string;
};

export function GlobalSearchBar({
  className = "",
  inputClassName = "",
  placeholder = "Search across all events…",
}: Props) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);

  const trimmed = query.trim();
  const awaitingDebounce = Boolean(trimmed) && trimmed !== debounced;
  const searching = awaitingDebounce || isLoading;
  const showPanel = open && Boolean(trimmed);
  // Full-panel loader only while we don't yet have results for this query.
  const showPanelLoader = searching && loadedFor !== trimmed;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(trimmed), 280);
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  useEffect(() => {
    if (!trimmed) {
      setResults([]);
      setError(null);
      setLoadedFor("");
      setIsLoading(false);
      return;
    }
    if (trimmed !== loadedFor) {
      setResults([]);
      setError(null);
    }
  }, [trimmed, loadedFor]);

  const load = useCallback(async (q: string) => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const next = await runGlobalSearch(q);
      if (requestId !== requestIdRef.current) return;
      setResults(next);
      setLoadedFor(q);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err instanceof Error ? err.message : "Search failed");
      setResults([]);
      setLoadedFor(q);
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !debounced) return;
    if (debounced === loadedFor) return;
    void load(debounced);
  }, [open, debounced, loadedFor, load]);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className || "w-full"}`}>
      <input
        type="search"
        value={query}
        placeholder={placeholder}
        className={`w-full rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--input-bg)] py-2.5 pl-4 pr-11 text-sm font-medium text-[var(--text)] shadow-[var(--shadow-sm)] outline-none transition placeholder:text-[var(--text-subtle)] focus:border-[var(--accent)]/40 focus:shadow-md [&::-webkit-search-decoration]:appearance-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-results-button]:appearance-none [&::-webkit-search-results-decoration]:appearance-none ${inputClassName}`}
        aria-label="Deep search"
        aria-expanded={showPanel}
        aria-busy={searching}
        aria-controls="global-search-results"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      />
      <BiSearch
        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-lg text-[var(--text-muted)]"
        aria-hidden
      />

      {showPanel ? (
        <div
          id="global-search-results"
          className="dropdown-panel dropdown-panel-open absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
        >
          <div className="max-h-[min(70vh,420px)] overflow-y-auto p-2">
            {showPanelLoader ? (
              <div className="flex justify-center py-10">
                <Loader size="sm" label="Searching…" />
              </div>
            ) : error ? (
              <p className="px-3 py-4 text-sm text-[var(--danger)]">{error}</p>
            ) : results.length === 0 ? (
              <p className="px-3 py-6 text-sm text-[var(--text-muted)]">
                No matches for &quot;{loadedFor || trimmed}&quot;.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {results.map((row) => {
                  const Icon = TYPE_ICONS[row.type];
                  return (
                    <li key={row.id}>
                      <Link
                        href={row.href}
                        className="flex items-start gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 transition hover:bg-[var(--surface-hover)]"
                        onClick={() => setOpen(false)}
                      >
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--accent-muted)] text-[var(--accent)]">
                          <Icon className="text-base" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[var(--text)]">
                              {row.title}
                            </span>
                            <span className="rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                              {SEARCH_TYPE_LABELS[row.type]}
                            </span>
                          </span>
                          {row.subtitle ? (
                            <span className="mt-0.5 block truncate text-xs text-[var(--text-muted)]">
                              {row.subtitle}
                            </span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
