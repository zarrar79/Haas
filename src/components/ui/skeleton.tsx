import {
  TABLE_ELEMENT_CLASS,
  TABLE_SCROLL_CLASS,
  TABLE_SHELL_CLASS,
} from "@/components/ui/table-scroll";

type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      className={`skeleton-block rounded-[var(--radius-sm)] bg-[var(--border)]/70 ${className}`}
      aria-hidden
    />
  );
}

export function SkeletonText({
  className = "",
  width = "w-full",
}: SkeletonProps & { width?: string }) {
  return <Skeleton className={`h-3.5 ${width} ${className}`} />;
}

type TableSkeletonProps = {
  columns?: number;
  rows?: number;
  selectable?: boolean;
  /** Stretch the shell to fill available height (full-page loaders). */
  fill?: boolean;
  className?: string;
};

export function TableSkeleton({
  columns = 5,
  rows = 8,
  selectable = false,
  fill = false,
  className = "",
}: TableSkeletonProps) {
  const colCount = Math.max(1, columns);
  const rowCount = Math.max(1, rows);

  return (
    <div
      className={`${TABLE_SHELL_CLASS} ${fill ? "flex min-h-0 flex-1 flex-col" : ""} ${className}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading table"
    >
      <div className={`${TABLE_SCROLL_CLASS} ${fill ? "min-h-0 flex-1" : ""}`}>
        <table className={TABLE_ELEMENT_CLASS}>
          <thead className="border-b border-[var(--border-strong)] bg-[var(--surface-raised)]">
            <tr>
              {selectable ? (
                <th className="w-10 px-3 py-3">
                  <Skeleton className="mx-auto h-4 w-4" />
                </th>
              ) : null}
              {Array.from({ length: colCount }).map((_, index) => (
                <th key={index} className="px-4 py-3">
                  <Skeleton className="h-3 w-16" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rowCount }).map((_, rowIndex) => (
              <tr
                key={rowIndex}
                className="border-b border-[var(--border)] last:border-b-0"
              >
                {selectable ? (
                  <td className="px-3 py-3">
                    <Skeleton className="mx-auto h-4 w-4" />
                  </td>
                ) : null}
                {Array.from({ length: colCount }).map((_, colIndex) => (
                  <td key={colIndex} className="px-4 py-3">
                    <Skeleton
                      className={`h-4 ${colIndex === 0 ? "w-36" : colIndex === colCount - 1 ? "w-20" : "w-24"}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span className="sr-only">Loading table data</span>
    </div>
  );
}

export function ToolbarSkeleton() {
  return (
    <div
      className="flex flex-wrap items-end gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-3"
      aria-hidden
    >
      <div className="min-w-[12rem] flex-1 space-y-2 sm:max-w-xs">
        <Skeleton className="h-3 w-14" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="w-36 space-y-2">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="w-36 space-y-2">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-9 w-full" />
      </div>
      <Skeleton className="h-9 w-24" />
    </div>
  );
}

export function StatsGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      role="status"
      aria-busy="true"
      aria-label="Loading statistics"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <Skeleton className="mb-3 h-3 w-20" />
          <Skeleton className="h-8 w-14" />
        </div>
      ))}
    </div>
  );
}

export function FormSkeleton({
  fields = 6,
  fill = false,
}: {
  fields?: number;
  fill?: boolean;
}) {
  return (
    <div
      className={`space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 ${fill ? "min-h-0 flex-1" : ""}`}
      role="status"
      aria-busy="true"
      aria-label="Loading form"
    >
      {Array.from({ length: fields }).map((_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="mt-2 h-10 w-32" />
      {fill ? (
        <div className="mt-6 space-y-3 border-t border-[var(--border)] pt-6">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : null}
    </div>
  );
}

export function DashboardSkeleton({ fill = false }: { fill?: boolean } = {}) {
  return (
    <div
      className={`space-y-4 ${fill ? "flex min-h-0 flex-1 flex-col" : ""}`}
      role="status"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <StatsGridSkeleton count={4} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <Skeleton className="mb-4 h-4 w-32" />
          <Skeleton className="h-48 w-full" />
        </div>
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <Skeleton className="mb-4 h-4 w-28" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
      <div
        className={`rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 ${fill ? "flex min-h-0 flex-1 flex-col" : ""}`}
      >
        <Skeleton className="mb-4 h-4 w-36" />
        <TableSkeleton columns={4} rows={fill ? 12 : 5} fill={fill} />
      </div>
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div
      className="mb-3 flex flex-wrap items-center justify-between gap-3"
      aria-hidden
    >
      <div className="min-w-0 space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-6 w-52" />
        <Skeleton className="h-3 w-72 max-w-full" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-28" />
      </div>
    </div>
  );
}

/** Remaining viewport under sticky app header + page padding. */
const PAGE_SKELETON_MIN_H =
  "min-h-[calc(100dvh-var(--header-height)-2.5rem)]";

export function PageSkeleton({
  variant = "dashboard",
  withHeader = true,
}: {
  variant?: "dashboard" | "form" | "table";
  /** Include a header placeholder so the full page layout matches loaded views. */
  withHeader?: boolean;
}) {
  const body =
    variant === "form" ? (
      <FormSkeleton fields={8} fill />
    ) : variant === "table" ? (
      <TableSkeleton columns={6} rows={16} fill />
    ) : (
      <DashboardSkeleton fill />
    );

  return (
    <div
      className={`flex w-full flex-col gap-4 ${PAGE_SKELETON_MIN_H}`}
      role="status"
      aria-busy="true"
      aria-label="Loading page"
    >
      {withHeader ? <PageHeaderSkeleton /> : null}
      {withHeader && variant === "table" ? <ToolbarSkeleton /> : null}
      <div className="flex min-h-0 flex-1 flex-col">{body}</div>
    </div>
  );
}

export function InlineSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2 py-1" role="status" aria-busy="true">
      {Array.from({ length: lines }).map((_, index) => (
        <SkeletonText key={index} width={index === lines - 1 ? "w-2/3" : "w-full"} />
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" role="status" aria-busy="true" aria-label="Loading list">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-3"
        >
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
      ))}
    </div>
  );
}
