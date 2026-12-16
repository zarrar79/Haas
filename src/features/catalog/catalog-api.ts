import { haasList, haasSend, toFormData } from "@/lib/haas-api";

export type CatalogItem = {
  id: string;
  name?: string;
  description?: string;
  source_type?: string;
  text?: string;
  score_limit?: number;
  xp?: number;
  minimum_xp?: number;
  level?: number;
  art?: string;
  art_url?: string;
  icon?: string;
  icon_url?: string;
  display_order?: number;
  challenge_solved_count?: number;
  skill_trial?: string | null;
  skill_trial_name?: string | null;
  category?: string | null;
  category_name?: string | null;
  is_visible?: boolean;
  is_active?: boolean;
  parent_tag?: string | null;
  parent_tag_name?: string | null;
  [key: string]: unknown;
};

export type CatalogKind =
  | "challenge-types"
  | "difficulties"
  | "arena-ranks"
  | "skill-trials"
  | "skill-trial-levels"
  | "categories"
  | "sources"
  | "hints"
  | "skills"
  | "techniques"
  | "referers";

export type RefererItem = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  is_active?: boolean;
};

export function listReferers(filters?: { search?: string; is_active?: string }) {
  return haasList<RefererItem>("catalog/referers", {
    limit: "100",
    search: filters?.search,
    is_active: filters?.is_active ?? "true",
  });
}

export function listCatalog(
  kind: CatalogKind,
  filters?: { search?: string; skill?: string },
) {
  return haasList<CatalogItem>(`catalog/${kind}`, {
    limit: "100",
    search: filters?.search,
    skill: filters?.skill,
  });
}

export function createCatalogItem(
  kind: CatalogKind,
  body: Record<string, unknown>,
  options?: {
    file?: File | null;
    fileField?: string;
    clearArt?: boolean;
    /** Form flag name for clearing the image (`clear_art` / `clear_icon`). */
    clearFlag?: string;
  },
) {
  if (options?.file || options?.clearArt) {
    const clearFlag = options.clearFlag ?? "clear_art";
    return haasSend<CatalogItem>(`catalog/${kind}`, {
      method: "POST",
      body: toFormData(body, {
        file: options.file,
        fileField: options.fileField ?? "art",
        flags: { [clearFlag]: options.clearArt },
      }),
    });
  }
  return haasSend<CatalogItem>(`catalog/${kind}`, { method: "POST", body });
}

export function updateCatalogItem(
  kind: CatalogKind,
  id: string,
  body: Record<string, unknown>,
  options?: {
    file?: File | null;
    fileField?: string;
    clearArt?: boolean;
    clearFlag?: string;
  },
) {
  if (options?.file || options?.clearArt) {
    const clearFlag = options.clearFlag ?? "clear_art";
    return haasSend<CatalogItem>(`catalog/${kind}/${id}`, {
      method: "PATCH",
      body: toFormData(body, {
        file: options.file,
        fileField: options.fileField ?? "art",
        flags: { [clearFlag]: options.clearArt },
      }),
    });
  }
  return haasSend<CatalogItem>(`catalog/${kind}/${id}`, {
    method: "PATCH",
    body,
  });
}
