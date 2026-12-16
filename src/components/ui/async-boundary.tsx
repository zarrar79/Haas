"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Loader, PageLoader } from "@/components/ui/loader";
import {
  FormSkeleton,
  ListSkeleton,
  PageSkeleton,
  StatsGridSkeleton,
  TableSkeleton,
} from "@/components/ui/skeleton";

export type PageLoadVariant = "dashboard" | "form" | "table" | "list";

type PageGateProps = {
  /** True while the primary data fetch is in flight. */
  loading: boolean;
  /**
   * When true, the page already has content from a previous fetch.
   * Full-page skeleton only shows on the first load (no content yet).
   */
  hasData?: boolean;
  variant?: PageLoadVariant;
  label?: string;
  children: ReactNode;
};

/**
 * Full-page skeleton on initial load; after content exists, children own
 * partial loading (table skeleton, section gates, etc.).
 */
export function PageGate({
  loading,
  hasData = false,
  variant = "table",
  label,
  children,
}: PageGateProps) {
  if (loading && !hasData) {
    return (
      <PageLoader
        label={label}
        variant={variant === "list" ? "table" : variant}
      />
    );
  }
  return <>{children}</>;
}

type SectionGateProps = {
  loading: boolean;
  variant?: PageLoadVariant | "spinner" | "stats";
  label?: string;
  className?: string;
  children: ReactNode;
};

/** Section-level placeholder while a secondary API resolves. */
export function SectionGate({
  loading,
  variant = "form",
  label,
  className = "",
  children,
}: SectionGateProps) {
  if (!loading) return <>{children}</>;

  if (variant === "spinner") {
    return (
      <div
        className={`flex min-h-[10rem] items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 ${className}`}
        aria-label={label || "Loading"}
      >
        <Loader size="md" label={label} />
      </div>
    );
  }

  if (variant === "stats") {
    return (
      <div className={className} aria-label={label || "Loading"}>
        <StatsGridSkeleton />
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div className={className} aria-label={label || "Loading"}>
        <ListSkeleton rows={6} />
      </div>
    );
  }

  if (variant === "table") {
    return (
      <div className={className} aria-label={label || "Loading"}>
        <TableSkeleton columns={5} rows={8} />
      </div>
    );
  }

  if (variant === "dashboard") {
    return (
      <div className={className} aria-label={label || "Loading"}>
        <PageSkeleton variant="dashboard" withHeader={false} />
      </div>
    );
  }

  return (
    <div className={className} aria-label={label || "Loading"}>
      <FormSkeleton fields={6} />
    </div>
  );
}

type LoadTasksState = Record<string, boolean>;

/**
 * Coordinate multiple named loads on one page (Suspense-style gate).
 * Page stays in a loading state until every started task finishes.
 */
export function useLoadTasks(initialKeys: string[] = []) {
  const [tasks, setTasks] = useState<LoadTasksState>(() =>
    Object.fromEntries(initialKeys.map((key) => [key, true])),
  );
  const generation = useRef(0);

  const loading = useMemo(
    () => Object.values(tasks).some(Boolean),
    [tasks],
  );

  const setTask = useCallback((key: string, value: boolean) => {
    setTasks((prev) => {
      if (prev[key] === value) return prev;
      return { ...prev, [key]: value };
    });
  }, []);

  const start = useCallback(
    (key: string) => {
      setTask(key, true);
    },
    [setTask],
  );

  const done = useCallback(
    (key: string) => {
      setTask(key, false);
    },
    [setTask],
  );

  const run = useCallback(
    async <T,>(key: string, fn: () => Promise<T>): Promise<T> => {
      start(key);
      try {
        return await fn();
      } finally {
        done(key);
      }
    },
    [start, done],
  );

  /** Run several independent fetches; overall `loading` stays true until all settle. */
  const runAll = useCallback(
    async <T extends Record<string, unknown>>(
      jobs: { [K in keyof T]: () => Promise<T[K]> },
    ): Promise<T> => {
      const gen = ++generation.current;
      const keys = Object.keys(jobs) as (keyof T & string)[];
      setTasks((prev) => {
        const next = { ...prev };
        for (const key of keys) next[key] = true;
        return next;
      });
      try {
        const entries = await Promise.all(
          keys.map(async (key) => {
            try {
              const value = await jobs[key]();
              return [key, value] as const;
            } finally {
              if (generation.current === gen) {
                setTask(key, false);
              }
            }
          }),
        );
        return Object.fromEntries(entries) as T;
      } catch (err) {
        if (generation.current === gen) {
          setTasks((prev) => {
            const next = { ...prev };
            for (const key of keys) next[key] = false;
            return next;
          });
        }
        throw err;
      }
    },
    [setTask],
  );

  const reset = useCallback((keys: string[] = []) => {
    generation.current += 1;
    setTasks(Object.fromEntries(keys.map((key) => [key, true])));
  }, []);

  return {
    tasks,
    loading,
    start,
    done,
    run,
    runAll,
    reset,
    isPending: (key: string) => Boolean(tasks[key]),
  };
}

/**
 * Convenience alias: full-page skeleton until every named load from
 * `useLoadTasks` has finished (and optionally until content exists).
 */
export function ParallelPage({
  loading,
  hasData = false,
  variant = "dashboard",
  label = "Loading…",
  children,
}: PageGateProps) {
  return (
    <PageGate
      loading={loading}
      hasData={hasData}
      variant={variant}
      label={label}
    >
      {children}
    </PageGate>
  );
}
