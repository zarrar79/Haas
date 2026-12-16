"use client";

import { useCallback, useEffect, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormCheckbox, FormSelect, FormTextarea } from "@/components/ui/form-fields";
import { ImageUploadField } from "@/components/ui/image-upload-field";
import { ModalShell } from "@/components/ui/modal-shell";
import { TextField } from "@/components/ui/text-field";
import {
  createCatalogItem,
  listCatalog,
  updateCatalogItem,
  type CatalogItem,
  type CatalogKind,
} from "@/features/catalog/catalog-api";
import {
  catalogItemToFormValues,
  emptyCatalogFormValues,
  getCatalogKindConfig,
  type CatalogFieldDef,
} from "@/features/catalog/catalog-kind-config";

type Props = {
  open: boolean;
  kind: CatalogKind;
  /** When set, modal updates this row instead of creating. */
  item?: CatalogItem | null;
  onClose: () => void;
  onCreated: () => void;
};

type RefOptions = {
  skills: CatalogItem[];
  skillsLoading: boolean;
  categories: CatalogItem[];
  categoriesLoading: boolean;
  skillTrials: CatalogItem[];
  skillTrialsLoading: boolean;
};

function CatalogField({
  field,
  value,
  onChange,
  refs,
}: {
  field: CatalogFieldDef;
  value: string | boolean;
  onChange: (value: string | boolean) => void;
  refs: RefOptions;
}) {
  if (field.kind === "image") {
    return null;
  }

  if (field.kind === "checkbox") {
    return (
      <FormCheckbox
        label={field.label}
        checked={Boolean(value)}
        onChange={(checked) => onChange(checked)}
      />
    );
  }

  if (field.kind === "skill") {
    return (
      <FormSelect
        label={field.label}
        required={field.required}
        value={String(value)}
        disabled={refs.skillsLoading}
        onChange={onChange}
      >
        <option value="">
          {refs.skillsLoading ? "Loading skills…" : "Select skill…"}
        </option>
        {refs.skills.map((skill) => (
          <option key={skill.id} value={skill.id}>
            {skill.name || skill.id}
          </option>
        ))}
      </FormSelect>
    );
  }

  if (field.kind === "category") {
    return (
      <FormSelect
        label={field.label}
        required={field.required}
        value={String(value)}
        disabled={refs.categoriesLoading}
        onChange={onChange}
      >
        <option value="">
          {refs.categoriesLoading ? "Loading categories…" : "Select category…"}
        </option>
        {refs.categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name || category.id}
          </option>
        ))}
      </FormSelect>
    );
  }

  if (field.kind === "skill_trial") {
    return (
      <FormSelect
        label={field.label}
        required={field.required}
        value={String(value)}
        disabled={refs.skillTrialsLoading}
        onChange={onChange}
      >
        <option value="">
          {refs.skillTrialsLoading ? "Loading skill trials…" : "Select skill trial…"}
        </option>
        {refs.skillTrials.map((trial) => (
          <option key={trial.id} value={trial.id}>
            {trial.name || trial.id}
          </option>
        ))}
      </FormSelect>
    );
  }

  if (field.kind === "textarea") {
    return (
      <FormTextarea
        label={field.label}
        required={field.required}
        controlClassName="min-h-[96px] resize-y"
        value={String(value)}
        placeholder={field.placeholder}
        onChange={onChange}
      />
    );
  }

  if (field.kind === "number") {
    return (
      <TextField
        label={field.label}
        name={field.key}
        type="number"
        required={field.required}
        placeholder={field.placeholder}
        value={String(value)}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <TextField
      label={field.label}
      name={field.key}
      required={field.required}
      placeholder={field.placeholder}
      value={String(value)}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function imagePreviewUrl(item: CatalogItem | null | undefined, imageKey: string) {
  if (!item) return null;
  if (imageKey === "icon") {
    return String(item.icon_url || item.icon || "").trim() || null;
  }
  return String(item.art_url || item.art || "").trim() || null;
}

export function CatalogCreateModal({ open, kind, item, onClose, onCreated }: Props) {
  const config = getCatalogKindConfig(kind);
  const needsSkills = config.fields.some((field) => field.kind === "skill");
  const needsCategories = config.fields.some((field) => field.kind === "category");
  const needsSkillTrials = config.fields.some((field) => field.kind === "skill_trial");
  const imageField = config.fields.find((field) => field.kind === "image") ?? null;
  const hasImageField = Boolean(imageField);
  const editing = Boolean(item?.id);

  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    emptyCatalogFormValues(kind),
  );
  const [skills, setSkills] = useState<CatalogItem[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [categories, setCategories] = useState<CatalogItem[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [skillTrials, setSkillTrials] = useState<CatalogItem[]>([]);
  const [skillTrialsLoading, setSkillTrialsLoading] = useState(false);
  const [artFile, setArtFile] = useState<File | null>(null);
  const [clearArt, setClearArt] = useState(false);
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRefs = useCallback(async () => {
    if (needsSkills) {
      setSkillsLoading(true);
      try {
        setSkills(await listCatalog("skills"));
      } catch {
        setSkills([]);
      } finally {
        setSkillsLoading(false);
      }
    }
    if (needsCategories) {
      setCategoriesLoading(true);
      try {
        setCategories(await listCatalog("categories"));
      } catch {
        setCategories([]);
      } finally {
        setCategoriesLoading(false);
      }
    }
    if (needsSkillTrials) {
      setSkillTrialsLoading(true);
      try {
        setSkillTrials(await listCatalog("skill-trials"));
      } catch {
        setSkillTrials([]);
      } finally {
        setSkillTrialsLoading(false);
      }
    }
  }, [needsSkills, needsCategories, needsSkillTrials]);

  useEffect(() => {
    if (!open) return;
    setValues(item ? catalogItemToFormValues(kind, item) : emptyCatalogFormValues(kind));
    setArtFile(null);
    setClearArt(false);
    setArtUrl(hasImageField ? imagePreviewUrl(item, imageField?.key || "art") : null);
    setError(null);
    void loadRefs();
  }, [open, kind, item, loadRefs, hasImageField, imageField?.key]);

  function setField(key: string, value: string | boolean) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function submit() {
    for (const field of config.fields) {
      if (!field.required) continue;
      if (field.kind === "checkbox" || field.kind === "image") continue;
      const value = values[field.key];
      if (!String(value ?? "").trim()) {
        setError(`${field.label} is required.`);
        return;
      }
    }

    setBusy(true);
    setError(null);
    try {
      const payload = config.buildPayload(values);
      const fileOpts = imageField
        ? {
            file: artFile,
            fileField: imageField.key,
            clearArt,
            clearFlag: imageField.key === "icon" ? "clear_icon" : "clear_art",
          }
        : undefined;
      if (editing && item?.id) {
        await updateCatalogItem(kind, item.id, payload, fileOpts);
      } else {
        await createCatalogItem(kind, payload, fileOpts);
      }
      onCreated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : editing
            ? "Update failed (platform write only)"
            : "Create failed (platform write only)",
      );
    } finally {
      setBusy(false);
    }
  }

  const title = editing ? `Edit ${config.singular}` : config.createTitle;
  const submitLabel = editing
    ? busy
      ? "Saving…"
      : "Save changes"
    : busy
      ? "Creating…"
      : config.createSubmitLabel;

  const refs: RefOptions = {
    skills,
    skillsLoading,
    categories,
    categoriesLoading,
    skillTrials,
    skillTrialsLoading,
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      panelClassName="max-w-lg"
      ariaLabel={title}
    >
      <div className="border-b border-[var(--border)] px-5 py-4">
        <h2 className="text-lg font-bold text-[var(--text)]">{title}</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          {editing
            ? `Update this ${config.singular} in the platform catalog.`
            : `Add a new ${config.singular} to the platform catalog.`}
        </p>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {imageField ? (
          <ImageUploadField
            label={imageField.label}
            currentUrl={artUrl}
            name={String(values.name || config.singular)}
            file={artFile}
            clearRequested={clearArt}
            onFileChange={setArtFile}
            onClearChange={setClearArt}
            rounded="md"
          />
        ) : null}

        {config.fields.map((field) => (
          <CatalogField
            key={field.key}
            field={field}
            value={values[field.key] ?? (field.kind === "checkbox" ? false : "")}
            onChange={(value) => setField(field.key, value)}
            refs={refs}
          />
        ))}

        {error ? <Alert variant="error">{error}</Alert> : null}
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-4">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={busy}>
          {submitLabel}
        </Button>
      </div>
    </ModalShell>
  );
}
