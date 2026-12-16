"use client";

import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type RosterItem = {
  id: string;
  label: string;
  meta?: string;
};

/** Row block (~label+meta) + gap between rows — keeps ~N rows in view. */
const ROW_HEIGHT_PX = 58;
const DEFAULT_VISIBLE_ROWS = 10;
const PANEL_PAD = "px-4 py-3";

type Props = {
  title: string;
  description?: string;
  available: RosterItem[];
  added: RosterItem[];
  availableLabel?: string;
  addedLabel?: string;
  busy?: boolean;
  /** How many rows stay visible before the list scrolls. */
  visibleRows?: number;
  onAdd: (ids: string[]) => Promise<void> | void;
  onRemove: (ids: string[]) => Promise<void> | void;
};

function filterItems(items: RosterItem[], q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return items;
  return items.filter(
    (item) =>
      item.label.toLowerCase().includes(needle) ||
      (item.meta || "").toLowerCase().includes(needle) ||
      item.id.toLowerCase().includes(needle),
  );
}

function Column({
  title,
  count,
  search,
  onSearch,
  items,
  selected,
  onToggle,
  onToggleAll,
  onDoubleClick,
  emptyText,
  tone,
  visibleRows,
  disabled,
}: {
  title: string;
  count: number;
  search: string;
  onSearch: (v: string) => void;
  items: RosterItem[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onDoubleClick: (id: string) => void;
  emptyText: string;
  tone: "available" | "added";
  visibleRows: number;
  disabled?: boolean;
}) {
  const allSelected =
    items.length > 0 && items.every((item) => selected.has(item.id));
  const listMaxHeight = visibleRows * ROW_HEIGHT_PX;

  return (
    <div
      className={`flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--surface)] ${
        tone === "added"
          ? "border-[var(--accent)]/25"
          : "border-[var(--border)]"
      }`}
    >
      <div
        className={`flex items-center justify-between gap-3 border-b border-[var(--border)] ${PANEL_PAD}`}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--text)]">
            {title}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {count} total · double-click to move
          </p>
        </div>
        <Badge tone={tone === "added" ? "success" : "neutral"}>{count}</Badge>
      </div>

      <div className={`border-b border-[var(--border)] ${PANEL_PAD}`}>
        <input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={`Search ${title.toLowerCase()}…`}
          className="w-full rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--input-bg)] px-3 py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-subtle)] focus:border-[var(--accent)]/40"
        />
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            className="text-[11px] font-medium text-[var(--accent)] hover:underline disabled:opacity-40"
            onClick={onToggleAll}
            disabled={items.length === 0 || disabled}
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
          <span className="text-[11px] text-[var(--text-muted)]">
            {selected.size} selected
          </span>
        </div>
      </div>

      <div
        className="haas-thin-scroll overflow-y-auto overscroll-contain px-4"
        style={{ maxHeight: listMaxHeight }}
      >
        <ul className="space-y-2 py-3">
          {items.length === 0 ? (
            <li className="py-10 text-center text-xs text-[var(--text-muted)]">
              {emptyText}
            </li>
          ) : (
            items.map((item) => {
              const checked = selected.has(item.id);
              return (
                <li key={item.id}>
                  <label
                    className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border px-3.5 py-2.5 transition ${
                      checked
                        ? "border-[var(--accent)]/40 bg-[var(--accent-muted)]"
                        : "border-[var(--border)]/60 bg-[var(--bg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
                    } ${disabled ? "pointer-events-none opacity-60" : ""}`}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      if (!disabled) onDoubleClick(item.id);
                    }}
                    title="Double-click to move"
                  >
                    <input
                      type="checkbox"
                      className="shrink-0"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => onToggle(item.id)}
                    />
                    <span className="min-w-0 flex-1 py-0.5">
                      <span className="block truncate text-sm font-medium leading-snug text-[var(--text)]">
                        {item.label}
                      </span>
                      {item.meta ? (
                        <span className="mt-1 block truncate text-[11px] leading-snug text-[var(--text-muted)]">
                          {item.meta}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

export function RosterTransfer({
  title,
  description,
  available,
  added,
  availableLabel = "Available",
  addedLabel = "Added",
  busy = false,
  visibleRows = DEFAULT_VISIBLE_ROWS,
  onAdd,
  onRemove,
}: Props) {
  const [availableSearch, setAvailableSearch] = useState("");
  const [addedSearch, setAddedSearch] = useState("");
  const [selectedAvailable, setSelectedAvailable] = useState<Set<string>>(
    new Set(),
  );
  const [selectedAdded, setSelectedAdded] = useState<Set<string>>(new Set());
  const [localBusy, setLocalBusy] = useState(false);

  const availableView = useMemo(
    () => filterItems(available, availableSearch),
    [available, availableSearch],
  );
  const addedView = useMemo(
    () => filterItems(added, addedSearch),
    [added, addedSearch],
  );

  const isBusy = busy || localBusy;

  function toggle(set: Set<string>, id: string, setter: (next: Set<string>) => void) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  }

  function toggleAll(
    items: RosterItem[],
    selected: Set<string>,
    setter: (next: Set<string>) => void,
  ) {
    const ids = items.map((item) => item.id);
    const allOn = ids.length > 0 && ids.every((id) => selected.has(id));
    if (allOn) {
      const next = new Set(selected);
      for (const id of ids) next.delete(id);
      setter(next);
      return;
    }
    const next = new Set(selected);
    for (const id of ids) next.add(id);
    setter(next);
  }

  async function addSelected(ids?: string[]) {
    const nextIds = (ids ?? [...selectedAvailable]).filter((id) =>
      available.some((item) => item.id === id),
    );
    if (nextIds.length === 0) return;
    setLocalBusy(true);
    try {
      await onAdd(nextIds);
      setSelectedAvailable(new Set());
    } finally {
      setLocalBusy(false);
    }
  }

  async function removeSelected(ids?: string[]) {
    const nextIds = (ids ?? [...selectedAdded]).filter((id) =>
      added.some((item) => item.id === id),
    );
    if (nextIds.length === 0) return;
    setLocalBusy(true);
    try {
      await onRemove(nextIds);
      setSelectedAdded(new Set());
    } finally {
      setLocalBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="min-w-0">
        <h3 className="text-base font-semibold text-[var(--text)]">{title}</h3>
        {description ? (
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
            {description}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto_1fr] lg:items-stretch">
        <Column
          title={availableLabel}
          count={available.length}
          search={availableSearch}
          onSearch={setAvailableSearch}
          items={availableView}
          selected={selectedAvailable}
          onToggle={(id) =>
            toggle(selectedAvailable, id, setSelectedAvailable)
          }
          onToggleAll={() =>
            toggleAll(availableView, selectedAvailable, setSelectedAvailable)
          }
          onDoubleClick={(id) => void addSelected([id])}
          emptyText="No available items."
          tone="available"
          visibleRows={visibleRows}
          disabled={isBusy}
        />

        <div className="flex flex-row items-center justify-center gap-2 px-1 py-2 lg:flex-col lg:px-2 lg:py-0">
          <Button
            size="sm"
            disabled={isBusy || selectedAvailable.size === 0}
            onClick={() => void addSelected()}
            title="Add selected to playing roster"
          >
            Add →
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={isBusy || selectedAdded.size === 0}
            onClick={() => void removeSelected()}
            title="Remove selected from playing roster"
          >
            ← Remove
          </Button>
        </div>

        <Column
          title={addedLabel}
          count={added.length}
          search={addedSearch}
          onSearch={setAddedSearch}
          items={addedView}
          selected={selectedAdded}
          onToggle={(id) => toggle(selectedAdded, id, setSelectedAdded)}
          onToggleAll={() =>
            toggleAll(addedView, selectedAdded, setSelectedAdded)
          }
          onDoubleClick={(id) => void removeSelected([id])}
          emptyText="Nothing on the playing roster yet."
          tone="added"
          visibleRows={visibleRows}
          disabled={isBusy}
        />
      </div>
    </section>
  );
}
