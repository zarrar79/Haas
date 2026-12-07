"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { FILTER_CONTROL_CLASS } from "@/components/ui/form-control";

export type SearchableSelectOption = {
  value: string;
  label: string;
};

type SearchableSelectProps = {
  options: SearchableSelectOption[];
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  emptyMessage?: string;
  className?: string;
  /** Min width of the trigger (and menu). */
  minWidthClass?: string;
};

type MenuPos = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

const VIEWPORT_PAD = 8;
/** Preferred list scroll height (matches previous `max-h-56`). */
const PREFERRED_LIST_MAX = 224;

/**
 * Compact single-select with a search field inside the open dropdown.
 * Suited to dense tables (portal menu so it isn’t clipped).
 */
export function SearchableSelect({
  options,
  value = "",
  onChange,
  disabled = false,
  placeholder = "Select…",
  emptyMessage = "No matches",
  className = "",
  /** Keep the same footprint as the old native select (`min-w-[14rem]`). */
  minWidthClass = "w-[14rem] max-w-[14rem]",
}: SearchableSelectProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuPos, setMenuPos] = useState<MenuPos | null>(null);

  const selectedLabel =
    options.find((o) => o.value === value)?.label || "";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const placeMenu = () => {
    if (!rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = rect.width;

    // Search row + padding/border roughly; refine after mount via measured height.
    const searchChrome = menuRef.current
      ? Math.max(
          48,
          menuRef.current.scrollHeight -
            (menuRef.current.querySelector("[data-searchable-list]")
              ?.clientHeight ?? 0),
        )
      : 52;

    const spaceBelow = vh - rect.bottom - VIEWPORT_PAD;
    const spaceAbove = rect.top - VIEWPORT_PAD;
    const openBelow =
      spaceBelow >= Math.min(PREFERRED_LIST_MAX + searchChrome, 160) ||
      spaceBelow >= spaceAbove;

    const available = openBelow ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(
      120,
      Math.min(PREFERRED_LIST_MAX + searchChrome, available),
    );

    let top = openBelow
      ? rect.bottom + 4
      : rect.top - 4 - maxHeight;
    // Keep fully on screen vertically.
    top = Math.min(Math.max(VIEWPORT_PAD, top), vh - VIEWPORT_PAD - maxHeight);

    let left = rect.left;
    left = Math.min(left, vw - VIEWPORT_PAD - width);
    left = Math.max(VIEWPORT_PAD, left);

    setMenuPos({ top, left, width, maxHeight });
  };

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    placeMenu();
    // Re-measure after paint so chrome height is accurate.
    const id = window.requestAnimationFrame(() => placeMenu());
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- place on open / filter size
  }, [open, filtered.length]);

  useEffect(() => {
    if (!open) return;
    const onReposition = () => placeMenu();
    window.addEventListener("scroll", onReposition, true);
    window.addEventListener("resize", onReposition);
    return () => {
      window.removeEventListener("scroll", onReposition, true);
      window.removeEventListener("resize", onReposition);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function onDocPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
      setQuery("");
    }

    document.addEventListener("pointerdown", onDocPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onDocPointerDown, true);
  }, [open]);

  function pick(next: string) {
    if (!next) return;
    onChange(next);
    setOpen(false);
    setQuery("");
  }

  const listMaxHeight = menuPos
    ? Math.max(64, menuPos.maxHeight - 52)
    : PREFERRED_LIST_MAX;

  return (
    <div
      ref={rootRef}
      className={`relative ${minWidthClass} ${className}`}
    >
      <button
        type="button"
        disabled={disabled}
        className={`${FILTER_CONTROL_CLASS} flex w-full items-center justify-between gap-2 text-left`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          setOpen((was) => {
            const next = !was;
            if (next) {
              setQuery("");
              window.setTimeout(() => inputRef.current?.focus(), 0);
            }
            return next;
          });
        }}
      >
        <span
          className={`truncate ${
            selectedLabel ? "text-[var(--text)]" : "text-[var(--text-muted)]"
          }`}
        >
          {selectedLabel || placeholder}
        </span>
        <span className="shrink-0 text-[var(--text-muted)]" aria-hidden>
          ▾
        </span>
      </button>

      {open && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              className="fixed z-[80] flex flex-col overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-lg"
              style={{
                top: menuPos.top,
                left: menuPos.left,
                width: menuPos.width,
                maxHeight: menuPos.maxHeight,
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 border-b border-[var(--border)] p-2">
                <input
                  ref={inputRef}
                  className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                  placeholder="Search challenges…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setOpen(false);
                      setQuery("");
                    }
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (filtered[0]) pick(filtered[0].value);
                    }
                  }}
                />
              </div>
              <ul
                data-searchable-list
                className="min-h-0 flex-1 overflow-y-auto p-1"
                style={{ maxHeight: listMaxHeight }}
                role="listbox"
              >
                {filtered.length === 0 ? (
                  <li className="px-2 py-2 text-sm text-[var(--text-muted)]">
                    {options.length === 0 ? placeholder : emptyMessage}
                  </li>
                ) : (
                  filtered.map((opt) => {
                    const active = opt.value === value;
                    return (
                      <li key={opt.value} role="option" aria-selected={active}>
                        <button
                          type="button"
                          className={`flex w-full rounded px-2 py-1.5 text-left text-sm hover:bg-[var(--bg)] ${
                            active
                              ? "bg-[var(--bg)] text-[var(--accent)]"
                              : "text-[var(--text)]"
                          }`}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            pick(opt.value);
                          }}
                        >
                          <span className="truncate">{opt.label}</span>
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
