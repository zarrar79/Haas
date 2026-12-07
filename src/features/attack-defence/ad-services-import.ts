/**
 * Parse a services manifest (JSON) into challenge service drafts.
 * Category names must match existing AdServiceCategory rows.
 */

import type { AdServiceCategory, EntitledType } from "@/features/attack-defence/attack-defence-api";

export const SERVICE_SLOTS = [
  "S01",
  "S02",
  "S03",
  "S04",
  "S05",
  "S06",
  "S07",
  "S08",
] as const;

export type ServiceSlot = (typeof SERVICE_SLOTS)[number];

const ENTITLED_TYPE_SET = new Set<string>([
  "",
  "password",
  "ed25519",
  "client-cert",
]);

export type ImportedServiceRow = {
  slot: ServiceSlot;
  name: string;
  /** Resolved AdServiceCategory id */
  categoryId: string;
  categoryName: string;
  port: string;
  entitled_type: EntitledType;
  entitled_role: string;
  probe_script: string;
};

export type ServicesImportResult =
  | { ok: true; rows: ImportedServiceRow[]; warnings: string[] }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function normalizeSlot(raw: unknown): ServiceSlot | null {
  const s = String(raw ?? "")
    .trim()
    .toUpperCase();
  if ((SERVICE_SLOTS as readonly string[]).includes(s)) return s as ServiceSlot;
  // Allow bare numbers 1..8 → S01..S08
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= 8) {
    return `S${String(n).padStart(2, "0")}` as ServiceSlot;
  }
  return null;
}

function resolveCategoryId(
  rawName: unknown,
  categories: AdServiceCategory[],
): { id: string; name: string } | null {
  const wanted = String(rawName ?? "").trim();
  if (!wanted) return null;
  const lower = wanted.toLowerCase();
  const hit =
    categories.find((c) => c.name.trim().toLowerCase() === lower) ||
    categories.find((c) => c.id === wanted);
  if (!hit) return null;
  return { id: hit.id, name: hit.name };
}

function parseEntitled(
  raw: unknown,
): { type: EntitledType; role: string } | { error: string } {
  if (raw == null || raw === false || raw === "") {
    return { type: "", role: "" };
  }
  if (typeof raw === "string") {
    const kind = raw.trim().toLowerCase();
    if (kind === "none" || kind === "exempt" || kind === "exempt-shell-only") {
      return { type: "", role: "" };
    }
    if (!ENTITLED_TYPE_SET.has(kind)) {
      return { error: `unknown entitled type "${raw}"` };
    }
    return { type: kind as EntitledType, role: "" };
  }
  if (!isRecord(raw)) {
    return { error: "entitled must be an object, string, or null" };
  }
  const typeRaw = String(raw.type ?? raw.kind ?? "")
    .trim()
    .toLowerCase();
  if (
    !typeRaw ||
    typeRaw === "none" ||
    typeRaw === "exempt" ||
    typeRaw === "exempt-shell-only"
  ) {
    return { type: "", role: "" };
  }
  if (!ENTITLED_TYPE_SET.has(typeRaw)) {
    return { error: `unknown entitled type "${typeRaw}"` };
  }
  return {
    type: typeRaw as EntitledType,
    role: String(raw.role ?? "").trim(),
  };
}

function parsePort(raw: unknown): string {
  if (raw == null || raw === "") return "";
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || !Number.isInteger(n)) return "";
  return String(n);
}

/**
 * Accepts either `{ "services": [ ... ] }` or a bare array of service objects.
 * Each service needs: id|slot (S01–S08), name, category (existing category name),
 * optional public_port|port, optional entitled, optional probe_script.
 */
export function parseServicesImportFile(
  text: string,
  categories: AdServiceCategory[],
): ServicesImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, error: "Invalid JSON — expected a services manifest file." };
  }

  let list: unknown[];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed.services)) {
    list = parsed.services;
  } else {
    return {
      ok: false,
      error: 'Expected `{ "services": [ ... ] }` or a JSON array of services.',
    };
  }

  if (!list.length) {
    return { ok: false, error: "No services found in the file." };
  }
  if (list.length > SERVICE_SLOTS.length) {
    return {
      ok: false,
      error: `A challenge can have at most ${SERVICE_SLOTS.length} services (S01–S08).`,
    };
  }
  if (!categories.length) {
    return {
      ok: false,
      error: "Create at least one service category before importing.",
    };
  }

  const knownNames = categories.map((c) => c.name).join(", ");
  const seen = new Set<string>();
  const rows: ImportedServiceRow[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const label = `services[${i}]`;
    if (!isRecord(item)) {
      return { ok: false, error: `${label}: expected an object.` };
    }

    const slot = normalizeSlot(item.id ?? item.slot);
    if (!slot) {
      return {
        ok: false,
        error: `${label}: slot/id must be S01–S08 (got ${JSON.stringify(item.id ?? item.slot)}).`,
      };
    }
    if (seen.has(slot)) {
      return { ok: false, error: `Duplicate slot ${slot} in the import file.` };
    }
    seen.add(slot);

    const name = String(item.name ?? "").trim();
    if (!name) {
      return { ok: false, error: `${slot}: name is required.` };
    }

    const catField = item.category ?? item.category_name;
    const cat = resolveCategoryId(catField, categories);
    if (!cat) {
      return {
        ok: false,
        error: `${slot}: category ${JSON.stringify(String(catField ?? ""))} does not match a defined category. Known: ${knownNames || "(none)"}.`,
      };
    }

    const entitled = parseEntitled(item.entitled);
    if ("error" in entitled) {
      return { ok: false, error: `${slot}: ${entitled.error}.` };
    }
    if (entitled.type && !entitled.role) {
      warnings.push(
        `${slot}: entitled type "${entitled.type}" has no role — you can set it manually.`,
      );
    }

    const portRaw = item.public_port ?? item.port;
    const port = parsePort(portRaw);
    if (portRaw != null && portRaw !== "" && !port) {
      return {
        ok: false,
        error: `${slot}: port must be a positive integer (got ${JSON.stringify(portRaw)}).`,
      };
    }

    const probe =
      typeof item.probe_script === "string" ? item.probe_script : "";

    rows.push({
      slot,
      name,
      categoryId: cat.id,
      categoryName: cat.name,
      port,
      entitled_type: entitled.type,
      entitled_role: entitled.role,
      probe_script: probe,
    });
  }

  rows.sort((a, b) => a.slot.localeCompare(b.slot));
  return { ok: true, rows, warnings };
}

/** Example manifest operators can copy. */
export const SERVICES_IMPORT_EXAMPLE = `{
  "services": [
    {
      "id": "S01",
      "name": "Workforce identity",
      "category": "HTTP",
      "public_port": 29452,
      "entitled": { "type": "ed25519", "role": "auditor" }
    },
    {
      "id": "S06",
      "name": "Station ops gateway",
      "category": "TCP",
      "public_port": 34117,
      "entitled": null
    }
  ]
}`;
