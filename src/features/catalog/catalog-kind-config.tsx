import type { ReactNode } from "react";

import { Avatar } from "@/components/ui/avatar";
import type { CatalogItem, CatalogKind } from "@/features/catalog/catalog-api";

type CatalogColumn = {
  key: string;
  header: string;
  render: (row: CatalogItem) => ReactNode;
};

export type CatalogFieldKind =
  | "text"
  | "textarea"
  | "number"
  | "skill"
  | "category"
  | "skill_trial"
  | "checkbox"
  | "image";

export type CatalogFieldDef = {
  key: string;
  label: string;
  kind: CatalogFieldKind;
  required?: boolean;
  placeholder?: string;
};

export type CatalogKindMeta = {
  id: CatalogKind;
  label: string;
  singular: string;
  createTitle: string;
  searchTitle: string;
  createSubmitLabel: string;
  fields: CatalogFieldDef[];
  supportsSkillFilter: boolean;
  buildPayload: (values: Record<string, string | boolean>) => Record<string, unknown>;
  columns: CatalogColumn[];
};

function idColumn(): CatalogColumn {
  return {
    key: "id",
    header: "ID",
    render: (r) => (
      <span className="font-mono text-[10px] text-[var(--text-muted)]">{r.id}</span>
    ),
  };
}

export const CATALOG_KINDS: { id: CatalogKind; label: string }[] = [
  { id: "challenge-types", label: "Challenge types" },
  { id: "difficulties", label: "Difficulties" },
  { id: "arena-ranks", label: "Arena ranks" },
  { id: "skill-trials", label: "Skill trials" },
  { id: "skill-trial-levels", label: "Skill trial levels" },
  { id: "categories", label: "Categories" },
  { id: "sources", label: "Sources" },
  { id: "hints", label: "Hints" },
  { id: "skills", label: "Skills" },
  { id: "techniques", label: "Techniques" },
  { id: "referers", label: "Referers" },
];

const CONFIG: Record<CatalogKind, CatalogKindMeta> = {
  "challenge-types": {
    id: "challenge-types",
    label: "Challenge types",
    singular: "challenge type",
    createTitle: "Create challenge type",
    searchTitle: "Search challenge types",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, placeholder: "e.g. CTF" },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        placeholder: "Optional description",
      },
    ],
    buildPayload: (values) => ({
      name: String(values.name ?? "").trim(),
      description: String(values.description ?? "").trim(),
    }),
    columns: [
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "desc",
        header: "Description",
        render: (r) => String(r.description ?? "—"),
      },
      idColumn(),
    ],
  },
  difficulties: {
    id: "difficulties",
    label: "Difficulties",
    singular: "difficulty",
    createTitle: "Create difficulty",
    searchTitle: "Search difficulties",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, placeholder: "e.g. Easy" },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        placeholder: "Optional description",
      },
      {
        key: "score_limit",
        label: "Score limit",
        kind: "number",
        placeholder: "0",
      },
      {
        key: "xp",
        label: "Arena XP",
        kind: "number",
        placeholder: "0",
      },
    ],
    buildPayload: (values) => ({
      name: String(values.name ?? "").trim(),
      description: String(values.description ?? "").trim(),
      score_limit: Number(values.score_limit) || 0,
      xp: Number(values.xp) || 0,
    }),
    columns: [
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "desc",
        header: "Description",
        render: (r) => String(r.description ?? "—"),
      },
      {
        key: "score_limit",
        header: "Score limit",
        render: (r) => String(r.score_limit ?? "—"),
      },
      {
        key: "xp",
        header: "Arena XP",
        render: (r) => String(r.xp ?? 0),
      },
      idColumn(),
    ],
  },
  "arena-ranks": {
    id: "arena-ranks",
    label: "Arena ranks",
    singular: "arena rank",
    createTitle: "Create arena rank",
    searchTitle: "Search arena ranks",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, placeholder: "e.g. Contender" },
      {
        key: "level",
        label: "Level",
        kind: "number",
        required: true,
        placeholder: "1",
      },
      {
        key: "minimum_xp",
        label: "Minimum XP",
        kind: "number",
        required: true,
        placeholder: "0",
      },
      {
        key: "art",
        label: "Rank insignia",
        kind: "image",
      },
      { key: "is_active", label: "Active", kind: "checkbox" },
    ],
    buildPayload: (values) => ({
      name: String(values.name ?? "").trim(),
      level: Number(values.level) || 1,
      minimum_xp: Number(values.minimum_xp) || 0,
      is_active: values.is_active === undefined ? true : Boolean(values.is_active),
    }),
    columns: [
      {
        key: "art",
        header: "Art",
        render: (r) => {
          const src = String(r.art_url || r.art || "") || null;
          if (!src) return "—";
          return (
            <Avatar src={src} name={r.name || "Rank"} size="sm" rounded="md" />
          );
        },
      },
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "level",
        header: "Level",
        render: (r) => String(r.level ?? "—"),
      },
      {
        key: "minimum_xp",
        header: "Min XP",
        render: (r) => String(r.minimum_xp ?? 0),
      },
      {
        key: "is_active",
        header: "Active",
        render: (r) => (r.is_active === false ? "No" : "Yes"),
      },
      idColumn(),
    ],
  },
  "skill-trials": {
    id: "skill-trials",
    label: "Skill trials",
    singular: "skill trial",
    createTitle: "Create skill trial",
    searchTitle: "Search skill trials",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      {
        key: "name",
        label: "Name",
        kind: "text",
        required: true,
        placeholder: "e.g. Exploit Specialist",
      },
      {
        key: "display_order",
        label: "Display order",
        kind: "number",
        placeholder: "0",
      },
      {
        key: "icon",
        label: "Icon",
        kind: "image",
      },
      { key: "is_active", label: "Active", kind: "checkbox" },
    ],
    buildPayload: (values) => ({
      name: String(values.name ?? "").trim(),
      display_order: Number(values.display_order) || 0,
      is_active: values.is_active === undefined ? true : Boolean(values.is_active),
    }),
    columns: [
      {
        key: "icon",
        header: "Icon",
        render: (r) => {
          const src = String(r.icon_url || r.icon || "") || null;
          if (!src) return "—";
          return (
            <Avatar src={src} name={r.name || "Trial"} size="sm" rounded="md" />
          );
        },
      },
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "display_order",
        header: "Order",
        render: (r) => String(r.display_order ?? 0),
      },
      {
        key: "is_active",
        header: "Active",
        render: (r) => (r.is_active === false ? "No" : "Yes"),
      },
      idColumn(),
    ],
  },
  "skill-trial-levels": {
    id: "skill-trial-levels",
    label: "Skill trial levels",
    singular: "skill trial level",
    createTitle: "Create skill trial level",
    searchTitle: "Search skill trial levels",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      {
        key: "skill_trial",
        label: "Skill trial",
        kind: "skill_trial",
        required: true,
      },
      {
        key: "name",
        label: "Name",
        kind: "text",
        required: true,
        placeholder: "e.g. Exploit Specialist 1",
      },
      {
        key: "category",
        label: "Category",
        kind: "category",
        required: true,
      },
      {
        key: "challenge_solved_count",
        label: "Challenges solved (threshold)",
        kind: "number",
        required: true,
        placeholder: "1",
      },
    ],
    buildPayload: (values) => ({
      skill_trial: String(values.skill_trial ?? "").trim(),
      name: String(values.name ?? "").trim(),
      category: String(values.category ?? "").trim(),
      challenge_solved_count: Number(values.challenge_solved_count) || 1,
    }),
    columns: [
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "skill_trial",
        header: "Skill trial",
        render: (r) => String(r.skill_trial_name ?? r.skill_trial ?? "—"),
      },
      {
        key: "category",
        header: "Category",
        render: (r) => String(r.category_name ?? r.category ?? "—"),
      },
      {
        key: "challenge_solved_count",
        header: "Solves needed",
        render: (r) => String(r.challenge_solved_count ?? "—"),
      },
      idColumn(),
    ],
  },
  categories: {
    id: "categories",
    label: "Categories",
    singular: "category",
    createTitle: "Create category",
    searchTitle: "Search categories",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, placeholder: "e.g. Web" },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        placeholder: "Optional description",
      },
    ],
    buildPayload: (values) => ({
      name: String(values.name ?? "").trim(),
      description: String(values.description ?? "").trim(),
    }),
    columns: [
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "desc",
        header: "Description",
        render: (r) => String(r.description ?? "—"),
      },
      idColumn(),
    ],
  },
  sources: {
    id: "sources",
    label: "Sources",
    singular: "source",
    createTitle: "Create source",
    searchTitle: "Search sources",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      {
        key: "source_type",
        label: "Source type",
        kind: "text",
        required: true,
        placeholder: "e.g. internal",
      },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        placeholder: "Optional description",
      },
    ],
    buildPayload: (values) => ({
      source_type: String(values.source_type ?? "").trim(),
      description: String(values.description ?? "").trim(),
    }),
    columns: [
      {
        key: "source_type",
        header: "Source type",
        render: (r) => String(r.source_type ?? r.name ?? r.id),
      },
      {
        key: "desc",
        header: "Description",
        render: (r) => String(r.description ?? "—"),
      },
      idColumn(),
    ],
  },
  hints: {
    id: "hints",
    label: "Hints",
    singular: "hint",
    createTitle: "Create hint",
    searchTitle: "Search hints",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      {
        key: "text",
        label: "Hint text",
        kind: "textarea",
        required: true,
        placeholder: "Hint content shown to participants",
      },
      { key: "is_visible", label: "Visible to participants", kind: "checkbox" },
    ],
    buildPayload: (values) => ({
      text: String(values.text ?? "").trim(),
      is_visible: Boolean(values.is_visible),
    }),
    columns: [
      {
        key: "text",
        header: "Text",
        render: (r) => String(r.text ?? r.name ?? "—"),
      },
      {
        key: "is_visible",
        header: "Visible",
        render: (r) => (r.is_visible ? "Yes" : "No"),
      },
      idColumn(),
    ],
  },
  skills: {
    id: "skills",
    label: "Skills",
    singular: "skill",
    createTitle: "Create skill",
    searchTitle: "Search skills",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      {
        key: "name",
        label: "Name",
        kind: "text",
        required: true,
        placeholder: "e.g. Web Exploitation",
      },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        placeholder: "Optional description",
      },
    ],
    buildPayload: (values) => ({
      name: String(values.name ?? "").trim(),
      description: String(values.description ?? "").trim(),
    }),
    columns: [
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "desc",
        header: "Description",
        render: (r) => String(r.description ?? "—"),
      },
      idColumn(),
    ],
  },
  techniques: {
    id: "techniques",
    label: "Techniques",
    singular: "technique",
    createTitle: "Create technique",
    searchTitle: "Search techniques",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: true,
    fields: [
      {
        key: "parent_tag",
        label: "Skill",
        kind: "skill",
        required: true,
      },
      {
        key: "name",
        label: "Name",
        kind: "text",
        required: true,
        placeholder: "e.g. SQL injection",
      },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        placeholder: "Optional description",
      },
    ],
    buildPayload: (values) => ({
      parent_tag: String(values.parent_tag ?? "").trim(),
      name: String(values.name ?? "").trim(),
      description: String(values.description ?? "").trim(),
    }),
    columns: [
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "skill",
        header: "Skill",
        render: (r) => String(r.parent_tag_name ?? "—"),
      },
      {
        key: "desc",
        header: "Description",
        render: (r) => String(r.description ?? "—"),
      },
      idColumn(),
    ],
  },
  referers: {
    id: "referers",
    label: "Referers",
    singular: "referer",
    createTitle: "Create referer",
    searchTitle: "Search referers",
    createSubmitLabel: "Create (Root / system.admin)",
    supportsSkillFilter: false,
    fields: [
      {
        key: "name",
        label: "Name",
        kind: "text",
        required: true,
        placeholder: "e.g. NASCON",
      },
      {
        key: "slug",
        label: "Slug",
        kind: "text",
        required: true,
        placeholder: "e.g. nascon",
      },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        placeholder: "Optional description",
      },
      {
        key: "is_active",
        label: "Active",
        kind: "checkbox",
      },
    ],
    buildPayload: (values) => ({
      name: String(values.name ?? "").trim(),
      slug: String(values.slug ?? "").trim(),
      description: String(values.description ?? "").trim(),
      is_active: Boolean(values.is_active),
    }),
    columns: [
      {
        key: "name",
        header: "Name",
        render: (r) => r.name || r.id,
      },
      {
        key: "slug",
        header: "Slug",
        render: (r) => String(r.slug ?? "—"),
      },
      {
        key: "desc",
        header: "Description",
        render: (r) => String(r.description ?? "—"),
      },
      idColumn(),
    ],
  },
};

export function getCatalogKindConfig(kind: CatalogKind): CatalogKindMeta {
  return CONFIG[kind];
}

export function emptyCatalogFormValues(kind: CatalogKind): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {};
  for (const field of CONFIG[kind].fields) {
    if (field.kind === "image") continue;
    // New active catalog rows default on; visibility flags stay off until set.
    values[field.key] =
      field.kind === "checkbox" ? field.key === "is_active" : "";
  }
  return values;
}

export function catalogItemToFormValues(
  kind: CatalogKind,
  item: CatalogItem,
): Record<string, string | boolean> {
  const values = emptyCatalogFormValues(kind);
  for (const field of CONFIG[kind].fields) {
    if (field.kind === "image") continue;
    const raw = item[field.key];
    if (field.kind === "checkbox") {
      values[field.key] = Boolean(raw);
    } else if (raw !== undefined && raw !== null) {
      values[field.key] = String(raw);
    }
  }
  return values;
}
