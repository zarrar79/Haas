"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FORM_CONTROL_CLASS } from "@/components/ui/form-control";
import { FormSelect, FormTextarea } from "@/components/ui/form-fields";
import { MarkdownField } from "@/components/ui/markdown-field";
import { TextField } from "@/components/ui/text-field";
import { FormSkeleton } from "@/components/ui/skeleton";
import { ModalShell } from "@/components/ui/modal-shell";
import {
  createCatalogItem,
  listCatalog,
  type CatalogItem,
} from "@/features/catalog/catalog-api";
import {
  createChallengeAnswer,
  createChallengeMultipart,
  createChallengeQuestion,
  getChallenge,
  listChallengeQuestions,
  updateChallengeMultipart,
  updateChallengeQuestion,
} from "@/features/challenges/challenge-api";
import { parseChallengeYamlFile } from "@/features/challenges/parse-challenge-yaml";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import { getAssignedHackathons } from "@/lib/assigned-events";

const STEPS = [
  { id: "basics", label: "Basics" },
  { id: "config", label: "Config" },
  { id: "skills", label: "Skills" },
  { id: "status", label: "Status" },
  { id: "questions", label: "Questions" },
] as const;

type StepId = (typeof STEPS)[number]["id"];

type QuestionDraft = {
  name: string;
  description: string;
  score: string;
  answer: string;
};

type ChallengeCreateModalProps = {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  /** When set, create/update under challenge-admin for this event. */
  hackathonId?: string | null;
  /** When set, modal edits an existing challenge. */
  challengeId?: string | null;
};

function asId(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && "id" in value) {
    return String((value as { id: unknown }).id);
  }
  return String(value);
}

function InlineCreate({
  label,
  placeholder,
  onCreate,
  busy,
}: {
  label: string;
  placeholder: string;
  onCreate: (name: string) => Promise<void>;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  if (!open) {
    return (
      <button
        type="button"
        className="text-xs font-medium text-[var(--accent)] hover:underline"
        onClick={() => setOpen(true)}
      >
        + Add new {label}
      </button>
    );
  }

  return (
    <div className="mt-2 flex flex-wrap items-end gap-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] bg-[var(--bg)] p-2">
      <div className="min-w-[180px] flex-1">
        <TextField
          label={`New ${label}`}
          name={`new_${label}`}
          value={name}
          placeholder={placeholder}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <Button
        size="sm"
        disabled={busy || !name.trim()}
        onClick={() =>
          void (async () => {
            await onCreate(name.trim());
            setName("");
            setOpen(false);
          })()
        }
      >
        Save
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </div>
  );
}

/**
 * Mirrors ChallengeWriteSerializer + question/answer create rules:
 * - Challenge: only `name` is required by the backend
 * - Static create: at least one question with `name` + `answer`
 */
function validateStep(
  current: StepId,
  values: {
    name: string;
    isDynamic: boolean;
    questions: QuestionDraft[];
    isEdit: boolean;
  },
): string | null {
  if (current === "basics") {
    if (!values.name.trim()) return "Challenge name is required.";
  }
  if (current === "questions" && !values.isDynamic && !values.isEdit) {
    const valid = values.questions.filter((q) => q.name.trim() && q.answer.trim());
    if (valid.length === 0) {
      return "Static challenges need at least one question with a name and answer.";
    }
    for (const q of values.questions) {
      const hasAny = q.name.trim() || q.answer.trim() || q.description.trim();
      if (!hasAny) continue;
      if (!q.name.trim()) return "Each filled question needs a name.";
      if (!q.answer.trim()) return "Each filled question needs an answer.";
    }
  }
  return null;
}

export function ChallengeCreateModal({
  open,
  onClose,
  onSaved,
  hackathonId,
  challengeId,
}: ChallengeCreateModalProps) {
  const isEdit = Boolean(challengeId);
  const { me, isPlatformOperator } = useHaasAccess();
  const assignedHackathons = getAssignedHackathons(me);
  const [targetHackathonId, setTargetHackathonId] = useState("");

  const [step, setStep] = useState<StepId>("basics");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);

  const [types, setTypes] = useState<CatalogItem[]>([]);
  const [categories, setCategories] = useState<CatalogItem[]>([]);
  const [sources, setSources] = useState<CatalogItem[]>([]);
  const [difficulties, setDifficulties] = useState<CatalogItem[]>([]);
  const [skills, setSkills] = useState<CatalogItem[]>([]);
  const [techniques, setTechniques] = useState<CatalogItem[]>([]);

  const [challengeType, setChallengeType] = useState("");
  const [category, setCategory] = useState("");
  const [source, setSource] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [description, setDescription] = useState("");
  const [hintText, setHintText] = useState("");
  const [hintVisible, setHintVisible] = useState(true);
  const [firstBloodScore, setFirstBloodScore] = useState("0");
  /** Points per flag/question — challenge total is the sum of question scores. */
  const [challengeScore, setChallengeScore] = useState("100");

  const [dockerType, setDockerType] = useState("docker");
  const [dockerOs, setDockerOs] = useState("Linux");
  const [dockerImageName, setDockerImageName] = useState("");
  const [dockerImageTag, setDockerImageTag] = useState("latest");
  const [dockerMachineName, setDockerMachineName] = useState("");
  const [dockerMachineDescription, setDockerMachineDescription] = useState("");
  const [dockerPort, setDockerPort] = useState("80");
  const [dockerFlagNum, setDockerFlagNum] = useState("1");
  const [dockerTimeLimit, setDockerTimeLimit] = useState("120");
  const [dockerKind, setDockerKind] = useState("Pod");
  const [yamlSourceName, setYamlSourceName] = useState<string | null>(null);
  const [staticFile, setStaticFile] = useState<File | null>(null);
  const [dockerMedia, setDockerMedia] = useState<File | null>(null);

  const [skillId, setSkillId] = useState("");
  const [techniqueIds, setTechniqueIds] = useState<string[]>([]);

  const [isDynamic, setIsDynamic] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { name: "", description: "", score: "100", answer: "" },
  ]);

  const visibleSteps = useMemo(() => {
    if (isDynamic || isEdit) {
      return STEPS.filter((s) => s.id !== "questions");
    }
    return [...STEPS];
  }, [isDynamic, isEdit]);

  const stepIndex = visibleSteps.findIndex((s) => s.id === step);

  const validationValues = useMemo(
    () => ({ name, isDynamic, questions, isEdit }),
    [name, isDynamic, questions, isEdit],
  );

  const stepError = useMemo(
    () => validateStep(step, validationValues),
    [step, validationValues],
  );

  const canProceedCurrent = !stepError;

  const loadCatalogs = useCallback(async () => {
    const [t, c, s, d, sk] = await Promise.all([
      listCatalog("challenge-types"),
      listCatalog("categories"),
      listCatalog("sources"),
      listCatalog("difficulties"),
      listCatalog("skills"),
    ]);
    setTypes(t);
    setCategories(c);
    setSources(s);
    setDifficulties(d);
    setSkills(sk);
  }, []);

  function reset() {
    setStep("basics");
    setError(null);
    setBusy(false);
    setLoadingEdit(false);
    setChallengeType("");
    setCategory("");
    setSource("");
    setDifficulty("");
    setName("");
    setAuthor("");
    setDescription("");
    setDockerType("docker");
    setDockerOs("Linux");
    setDockerImageName("");
    setDockerImageTag("latest");
    setDockerMachineName("");
    setDockerMachineDescription("");
    setDockerPort("80");
    setDockerFlagNum("1");
    setDockerTimeLimit("120");
    setDockerKind("Pod");
    setYamlSourceName(null);
    setStaticFile(null);
    setDockerMedia(null);
    setSkillId("");
    setTechniqueIds([]);
    setIsDynamic(false);
    setIsActive(true);
    setHintText("");
    setHintVisible(true);
    setFirstBloodScore("0");
    setChallengeScore("100");
    setQuestions([{ name: "", description: "", score: "100", answer: "" }]);
  }

  useEffect(() => {
    if (!open) return;
    void loadCatalogs().catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load catalogs");
    });
  }, [open, loadCatalogs]);

  useEffect(() => {
    if (!open) return;
    // Platform operators create into the catalog; hackathon attach is optional later.
    // Event-only admins still need an assigned event (prop or picker).
    if (hackathonId) {
      setTargetHackathonId(hackathonId);
      return;
    }
    if (isPlatformOperator) {
      setTargetHackathonId("");
      return;
    }
    setTargetHackathonId(assignedHackathons[0]?.hackathon_id || "");
  }, [open, hackathonId, assignedHackathons, isPlatformOperator]);

  const createHackathonId = isPlatformOperator
    ? null
    : hackathonId || targetHackathonId || null;
  const createHackathonLabel =
    assignedHackathons.find((row) => row.hackathon_id === createHackathonId)
      ?.hackathon_name || null;

  useEffect(() => {
    if (!open || !skillId) {
      setTechniques([]);
      return;
    }
    void listCatalog("techniques", { skill: skillId })
      .then(setTechniques)
      .catch(() => setTechniques([]));
  }, [open, skillId]);

  useEffect(() => {
    if (!open) return;
    if ((isDynamic || isEdit) && step === "questions") {
      setStep("status");
    }
  }, [isDynamic, isEdit, open, step]);

  useEffect(() => {
    if (!open) return;
    if (!challengeId) {
      reset();
      return;
    }

    let cancelled = false;
    setLoadingEdit(true);
    setError(null);
    void getChallenge(challengeId, hackathonId || null)
      .then((challenge) => {
        if (cancelled) return;
        setName(challenge.name || "");
        setAuthor(challenge.author || "");
        setDescription(challenge.description || "");
        setHintText(challenge.hint_text || "");
        setHintVisible(challenge.hint_text ? Boolean(challenge.hint_visible) : true);
        setFirstBloodScore(String(challenge.first_blood_score ?? 0));
        setChallengeType(asId(challenge.challenge_type));
        setCategory(asId(challenge.category));
        setSource(asId(challenge.challenge_source));
        setDifficulty(asId(challenge.difficulty_level));
        setIsDynamic(Boolean(challenge.is_dynamic));
        setIsActive(challenge.is_active !== false);
        setTechniqueIds(
          (challenge.techniques || []).map((id) => String(id)).filter(Boolean),
        );
        const parent =
          challenge.technique_details?.find((t) => t.parent_tag)?.parent_tag ||
          "";
        setSkillId(parent ? String(parent) : "");

        const docker = challenge.docker;
        if (docker) {
          setDockerType(docker.docker_type || "docker");
          setDockerOs(docker.os || "Linux");
          setDockerImageName(docker.image_name || "");
          setDockerImageTag(docker.image_tag || "latest");
          setDockerMachineName(docker.machine_name || "");
          setDockerMachineDescription(docker.machine_description || "");
          setDockerPort(String(docker.port ?? 80));
          setDockerFlagNum(String(docker.flag_num ?? 1));
          setDockerTimeLimit(String(docker.time_limit ?? 120));
          setDockerKind(
            docker.kind ||
              (docker.docker_type === "vm" ? "VirtualMachine" : "Pod"),
          );
        }
        setStep("basics");

        // Score lives on questions; prefer first question, else total_score.
        return listChallengeQuestions(challengeId, hackathonId || null).then(
          (questions) => {
            if (cancelled) return;
            if (questions.length > 0) {
              // Per-flag score (same value applied to each question on save).
              setChallengeScore(String(questions[0]?.score ?? 100));
            } else if (typeof challenge.total_score === "number") {
              setChallengeScore(String(challenge.total_score));
            } else {
              setChallengeScore("100");
            }
          },
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load challenge",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingEdit(false);
      });

    return () => {
      cancelled = true;
    };
    // Only reload when opening a different challenge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, challengeId, hackathonId]);

  function handleClose() {
    reset();
    onClose();
  }

  async function handleDockerMediaUpload(file: File | null) {
    setDockerMedia(file);
    if (!file) return;

    const parsed = await parseChallengeYamlFile(file);
    if (!parsed.ok) {
      setError(parsed.error);
      setDockerMedia(null);
      return;
    }

    const { data } = parsed;
    setDockerType(data.dockerType);
    setDockerKind(data.kind);
    setDockerOs(data.os);
    setDockerImageName(data.imageName);
    setDockerImageTag(data.imageTag);
    setDockerMachineName(data.machineName);
    setDockerFlagNum(data.flagNum);
    setYamlSourceName(file.name);
    setError(null);
  }

  function canJumpTo(targetIndex: number): boolean {
    if (targetIndex <= stepIndex) return true;
    for (let i = 0; i < targetIndex; i += 1) {
      const s = visibleSteps[i];
      if (!s) return false;
      if (validateStep(s.id, validationValues)) return false;
    }
    return true;
  }

  function goNext() {
    const message = validateStep(step, validationValues);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    const next = visibleSteps[stepIndex + 1];
    if (next) setStep(next.id);
  }

  function goBack() {
    setError(null);
    const prev = visibleSteps[stepIndex - 1];
    if (prev) setStep(prev.id);
  }

  async function submit() {
    for (const s of visibleSteps) {
      const message = validateStep(s.id, validationValues);
      if (message) {
        setStep(s.id);
        setError(message);
        return;
      }
    }

    setBusy(true);
    setError(null);
    try {
      if (!isEdit && !isPlatformOperator && !createHackathonId) {
        setError("Select one of your assigned hackathons before creating.");
        setBusy(false);
        return;
      }
      if (
        !isEdit &&
        !isPlatformOperator &&
        createHackathonId &&
        !assignedHackathons.some((row) => row.hackathon_id === createHackathonId)
      ) {
        setError("You can only create challenges for hackathons assigned to you.");
        setBusy(false);
        return;
      }

      const form = new FormData();
      form.set("name", name.trim());
      // Empty string clears author on edit so players no longer see a stale name.
      form.set("author", author.trim());
      form.set("description", description.trim());
      // Hint: empty text clears it on edit; visibility controls what players see.
      form.set("hint_text", hintText.trim());
      form.set("hint_visible", String(hintVisible));
      form.set(
        "first_blood_score",
        String(Math.max(0, Math.floor(Number(firstBloodScore) || 0))),
      );
      if (challengeType) form.set("challenge_type", challengeType);
      if (category) form.set("category", category);
      if (difficulty) form.set("difficulty_level", difficulty);
      if (source) form.set("challenge_source", source);
      form.set("is_dynamic", String(isDynamic));
      form.set("is_active", String(isActive));

      if (createHackathonId) {
        form.set("hackathon", createHackathonId);
      }

      // Repeated keys → QueryDict.getlist("techniques"). Backend must not use
      // QueryDict.get() here (that returns a str and breaks many=True).
      for (const techId of techniqueIds) {
        form.append("techniques", techId);
      }
      // Explicit empty list on edit so clearing techniques persists.
      if (isEdit && techniqueIds.length === 0) {
        form.set("techniques", "[]");
      }

      // Always send docker on dynamic create/edit so port/flag_num/os/etc. persist.
      // Previously we only sent docker when image/machine name or a new YAML was set,
      // so config-only edits never reached the backend.
      const shouldSendDocker =
        isDynamic ||
        Boolean(dockerMedia) ||
        Boolean(dockerImageName.trim() || dockerMachineName.trim()) ||
        (isEdit && Boolean(dockerType || dockerKind || dockerPort || dockerFlagNum));

      if (shouldSendDocker) {
        form.set(
          "docker",
          JSON.stringify({
            image_name:
              dockerImageName.trim() ||
              name.trim().toLowerCase().replace(/\s+/g, "-"),
            image_tag: dockerImageTag.trim() || "latest",
            machine_name: dockerMachineName.trim() || name.trim(),
            machine_description: dockerMachineDescription.trim(),
            docker_type: dockerType,
            os: dockerOs,
            port: Number(dockerPort) || 80,
            flag_num: Number(dockerFlagNum) || 1,
            time_limit: Number(dockerTimeLimit) || 120,
            use_hackathon_end_time: false,
            kind: dockerKind,
          }),
        );
        // Flat aliases so config still updates if nested docker JSON is dropped
        // by multipart/HTML QueryDict parsing on the backend.
        form.set("docker_port", String(Number(dockerPort) || 80));
        form.set("docker_flag_num", String(Number(dockerFlagNum) || 1));
        form.set("docker_time_limit", String(Number(dockerTimeLimit) || 120));
        form.set("docker_type", dockerType);
        form.set("docker_os", dockerOs);
        form.set("docker_kind", dockerKind);
        form.set(
          "docker_image_name",
          dockerImageName.trim() ||
            name.trim().toLowerCase().replace(/\s+/g, "-"),
        );
        form.set("docker_image_tag", dockerImageTag.trim() || "latest");
        form.set("docker_machine_name", dockerMachineName.trim() || name.trim());
        if (dockerMachineDescription.trim()) {
          form.set("docker_machine_description", dockerMachineDescription.trim());
        }
      }

      if (staticFile) form.set("file", staticFile);
      if (dockerMedia) form.set("docker_media", dockerMedia);

      const scorePoints = Math.max(
        0,
        Math.floor(Number(challengeScore) || 0),
      );
      const questionScopeId = isPlatformOperator
        ? null
        : hackathonId || createHackathonId || null;

      async function applyScoreToQuestions(targetChallengeId: string) {
        const existing = await listChallengeQuestions(
          targetChallengeId,
          questionScopeId,
        );
        for (const q of existing) {
          if (!q.id) continue;
          if ((q.score ?? 0) === scorePoints) continue;
          await updateChallengeQuestion(
            targetChallengeId,
            q.id,
            { score: scorePoints },
            questionScopeId,
          );
        }
      }

      if (isEdit && challengeId) {
        await updateChallengeMultipart(
          challengeId,
          form,
          hackathonId || null,
        );
        // Challenge points are stored on questions/flags, not the challenge row.
        await applyScoreToQuestions(challengeId);
      } else {
        // Platform operators always create into the catalog (no event bind).
        // Attach to hackathons afterward from the Challenges table.
        const challenge = await createChallengeMultipart(
          form,
          isPlatformOperator ? null : createHackathonId || null,
        );

        if (!isDynamic) {
          const toCreate = questions.filter(
            (q) => q.name.trim() && q.answer.trim(),
          );
          for (const q of toCreate) {
            const createdQ = await createChallengeQuestion(
              challenge.id,
              {
                name: q.name.trim(),
                description: q.description.trim() || undefined,
                score: Number(q.score) || scorePoints,
                is_active: true,
              },
              questionScopeId,
            );
            await createChallengeAnswer(
              challenge.id,
              {
                challenge_question: createdQ.id,
                answer: q.answer.trim(),
                team: null,
              },
              questionScopeId,
            );
          }
        } else {
          // Dynamic flags are auto-created with difficulty defaults — override.
          await applyScoreToQuestions(challenge.id);
        }
      }

      reset();
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEdit
            ? "Failed to update challenge"
            : "Failed to create challenge",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      panelClassName="max-w-3xl"
      ariaLabel={isEdit ? "Edit CTF challenge" : "Create CTF challenge"}
    >
        <div className="border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {isEdit ? "Edit CTF challenge" : "Add CTF challenge"}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-[var(--text)]">
                {isEdit ? "Edit CTF challenge" : "Create CTF challenge"}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {createHackathonId
                  ? createHackathonLabel || createHackathonId
                  : isPlatformOperator
                    ? "Platform catalog"
                    : "Select an assigned hackathon"}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={handleClose}>
              Close
            </Button>
          </div>

          <ol className="mt-4 flex flex-wrap gap-2">
            {visibleSteps.map((s, index) => {
              const active = s.id === step;
              const done = index < stepIndex;
              const jumpOk = canJumpTo(index);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={!jumpOk || busy || loadingEdit}
                    onClick={() => {
                      if (!jumpOk) return;
                      setError(null);
                      setStep(s.id);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-contrast,white)]"
                        : done
                          ? "bg-[var(--accent-muted)] text-[var(--text)]"
                          : "bg-[var(--bg)] text-[var(--text-muted)]"
                    }`}
                  >
                    {index + 1}. {s.label}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="mb-3">
              <Alert variant="error">{error}</Alert>
            </div>
          ) : null}

          {loadingEdit ? (
            <FormSkeleton fields={6} />
          ) : null}

          {!isEdit && !isPlatformOperator && !hackathonId && assignedHackathons.length > 1 ? (
            <FormSelect
              label="Assigned hackathon"
              value={targetHackathonId}
              onChange={setTargetHackathonId}
              required
            >
              <option value="">Select event…</option>
              {assignedHackathons.map((row) => (
                <option key={row.hackathon_id} value={row.hackathon_id}>
                  {row.hackathon_name}
                </option>
              ))}
            </FormSelect>
          ) : null}

          {!loadingEdit && step === "basics" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormSelect
                label="Challenge type"
                value={challengeType}
                onChange={setChallengeType}
              >
                <option value="">Select type…</option>
                {types.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name || item.id}
                  </option>
                ))}
              </FormSelect>
              <div>
                <FormSelect
                  label="Category"
                  value={category}
                  onChange={setCategory}
                >
                  <option value="">Select category…</option>
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name || item.id}
                    </option>
                  ))}
                </FormSelect>
                <InlineCreate
                  label="category"
                  placeholder="e.g. Web"
                  busy={busy}
                  onCreate={async (newName) => {
                    const created = await createCatalogItem("categories", {
                      name: newName,
                      description: "",
                    });
                    setCategories((prev) => [...prev, created]);
                    setCategory(created.id);
                  }}
                />
              </div>
              <FormSelect
                label="Challenge source"
                value={source}
                onChange={setSource}
              >
                <option value="">Select source…</option>
                {sources.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.source_type || item.name || item.id}
                  </option>
                ))}
              </FormSelect>
              <FormSelect
                label="Difficulty level"
                value={difficulty}
                onChange={setDifficulty}
              >
                <option value="">Select difficulty…</option>
                {difficulties.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name || item.id}
                  </option>
                ))}
              </FormSelect>
              <div className="sm:col-span-2">
                <TextField
                  label="Name *"
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <TextField
                  label="Author"
                  name="author"
                  value={author}
                  placeholder="Optional — shown to players when set"
                  onChange={(e) => setAuthor(e.target.value)}
                />
              </div>
              <TextField
                label="Score"
                name="challenge_score"
                type="number"
                min={0}
                step={1}
                value={challengeScore}
                placeholder="100"
                onChange={(e) => {
                  const next = e.target.value;
                  setChallengeScore(next);
                  // Keep static question drafts in sync while authoring.
                  setQuestions((prev) =>
                    prev.map((row) => ({ ...row, score: next || "0" })),
                  );
                }}
              />
              <TextField
                label="First blood"
                name="first_blood_score"
                type="number"
                min={0}
                step={1}
                value={firstBloodScore}
                placeholder="0"
                onChange={(e) => setFirstBloodScore(e.target.value)}
              />
              <div className="sm:col-span-2">
                <MarkdownField
                  label="Description"
                  controlClassName="min-h-[140px]"
                  value={description}
                  onChange={setDescription}
                />
              </div>
              <div className="sm:col-span-2 space-y-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-4">
                <FormTextarea
                  label="Hint"
                  value={hintText}
                  onChange={setHintText}
                  placeholder="Optional nudge for players. Leave empty for no hint."
                  controlClassName="min-h-[90px]"
                />
                <label className="flex items-center gap-2 text-sm text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={hintVisible}
                    onChange={(e) => setHintVisible(e.target.checked)}
                  />
                  Visible to players
                </label>
              </div>
            </div>
          ) : null}

          {!loadingEdit && step === "config" ? (
            <div className="space-y-4">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-4">
                <label className="flex flex-col gap-1.5 text-sm text-[var(--text-muted)]">
                  <span className="font-medium text-[var(--text)]">
                    Docker / K8s manifest (YAML) *
                  </span>
                  <input
                    type="file"
                    accept=".yaml,.yml,text/yaml,application/x-yaml"
                    className="text-sm text-[var(--text)]"
                    onChange={(e) =>
                      void handleDockerMediaUpload(e.target.files?.[0] ?? null)
                    }
                  />
                  <span className="text-[10px] leading-relaxed">
                    Upload your Pod or VM YAML to pre-fill docker type, machine
                    name, image, flag count, and OS. All fields remain editable;
                    port is set manually.
                    {isEdit ? " Upload a new file to replace the manifest." : ""}
                  </span>
                </label>
                {yamlSourceName ? (
                  <p className="mt-2 text-xs font-medium text-[var(--accent)]">
                    Prefilled from {yamlSourceName}. You can adjust any field below.
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormSelect
                  label="Docker type"
                  value={dockerType}
                  onChange={setDockerType}
                >
                  <option value="docker">docker</option>
                  <option value="vm">vm</option>
                </FormSelect>
                <FormSelect label="OS" value={dockerOs} onChange={setDockerOs}>
                  <option value="Linux">Linux</option>
                  <option value="Window">Window</option>
                </FormSelect>
                <TextField
                  label="Image name"
                  name="docker_image_name"
                  value={dockerImageName}
                  onChange={(e) => setDockerImageName(e.target.value)}
                  placeholder="web101"
                />
                <TextField
                  label="Image tag"
                  name="docker_image_tag"
                  value={dockerImageTag}
                  onChange={(e) => setDockerImageTag(e.target.value)}
                />
                <TextField
                  label="Machine name"
                  name="docker_machine_name"
                  value={dockerMachineName}
                  onChange={(e) => setDockerMachineName(e.target.value)}
                />
                <TextField
                  label="Resource kind"
                  name="docker_kind"
                  value={dockerKind}
                  onChange={(e) => setDockerKind(e.target.value)}
                />
                <TextField
                  label="Port"
                  name="docker_port"
                  type="number"
                  value={dockerPort}
                  onChange={(e) => setDockerPort(e.target.value)}
                />
                <TextField
                  label="Flag count"
                  name="docker_flag_num"
                  type="number"
                  value={dockerFlagNum}
                  onChange={(e) => setDockerFlagNum(e.target.value)}
                />
                <TextField
                  label="Time limit (min)"
                  name="docker_time_limit"
                  type="number"
                  value={dockerTimeLimit}
                  onChange={(e) => setDockerTimeLimit(e.target.value)}
                />
                <div className="sm:col-span-2">
                  <TextField
                    label="Machine description"
                    name="docker_machine_description"
                    value={dockerMachineDescription}
                    onChange={(e) => setDockerMachineDescription(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm text-[var(--text-muted)]">
                  <span className="font-medium text-[var(--text)]">
                    Static challenge file
                  </span>
                  <input
                    type="file"
                    className="text-sm text-[var(--text)]"
                    onChange={(e) =>
                      setStaticFile(e.target.files?.[0] ?? null)
                    }
                  />
                  <span className="text-[10px]">
                    Optional zip/pdf/asset for players
                    {isEdit ? " (upload to replace)" : ""}
                  </span>
                </label>
              </div>
            </div>
          ) : null}

          {!loadingEdit && step === "skills" ? (
            <div className="space-y-3">
              <div>
                <FormSelect
                  label="Skill"
                  value={skillId}
                  onChange={(v) => {
                    setSkillId(v);
                    setTechniqueIds([]);
                  }}
                >
                  <option value="">Select skill…</option>
                  {skills.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name || item.id}
                    </option>
                  ))}
                </FormSelect>
                <InlineCreate
                  label="skill"
                  placeholder="e.g. Web Exploitation"
                  busy={busy}
                  onCreate={async (newName) => {
                    const created = await createCatalogItem("skills", {
                      name: newName,
                      description: "",
                    });
                    setSkills((prev) => [...prev, created]);
                    setSkillId(created.id);
                  }}
                />
              </div>
              <div>
                <label className="flex flex-col gap-1.5 text-sm text-[var(--text-muted)]">
                  <span className="font-medium text-[var(--text)]">
                    Sub skills / techniques
                  </span>
                  <select
                    multiple
                    className={`min-h-[140px] ${FORM_CONTROL_CLASS}`}
                    value={techniqueIds}
                    disabled={!skillId}
                    onChange={(e) =>
                      setTechniqueIds(
                        Array.from(e.target.selectedOptions).map((o) => o.value),
                      )
                    }
                  >
                    {techniques.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name || item.id}
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px]">
                    Hold Ctrl/Cmd to select multiple. Filtered by skill.
                  </span>
                </label>
                <InlineCreate
                  label="sub skill"
                  placeholder="e.g. SQLi"
                  busy={busy}
                  onCreate={async (newName) => {
                    if (!skillId) {
                      setError("Select a skill before adding a sub skill.");
                      return;
                    }
                    const created = await createCatalogItem("techniques", {
                      name: newName,
                      description: "",
                      parent_tag: skillId,
                    });
                    setTechniques((prev) => [...prev, created]);
                    setTechniqueIds((prev) => [...prev, created.id]);
                  }}
                />
              </div>
            </div>
          ) : null}

          {!loadingEdit && step === "status" ? (
            <div className="space-y-3">
              <label className="flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-4 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>
                  <strong>Active</strong>
                  <span className="mt-1 block text-xs text-[var(--text-muted)]">
                    New challenges are active by default. You can also toggle
                    this later from the challenges table.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-4 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={isDynamic}
                  onChange={(e) => setIsDynamic(e.target.checked)}
                />
                <span>
                  <strong>Dynamic challenge</strong>
                  <span className="mt-1 block text-xs text-[var(--text-muted)]">
                    Dynamic challenges use docker/VM delivery and skip static
                    question/answer setup. Static challenges require questions
                    and answers in the next step.
                  </span>
                </span>
              </label>
              {isEdit ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Existing questions/answers are unchanged here. Re-open create
                  flow or use question APIs to manage them separately.
                </p>
              ) : null}
            </div>
          ) : null}

          {!loadingEdit && step === "questions" && !isDynamic ? (
            <div className="space-y-4">
              {questions.map((q, index) => (
                <div
                  key={index}
                  className="grid gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-3 sm:grid-cols-2"
                >
                  <div className="sm:col-span-2 flex items-center justify-between">
                    <p className="text-sm font-medium text-[var(--text)]">
                      Question {index + 1}
                    </p>
                    {questions.length > 1 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.filter((_, i) => i !== index),
                          )
                        }
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                  <TextField
                    label="Question name *"
                    name={`q_name_${index}`}
                    value={q.name}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((row, i) =>
                          i === index ? { ...row, name: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <TextField
                    label="Score"
                    name={`q_score_${index}`}
                    type="number"
                    value={q.score}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((row, i) =>
                          i === index ? { ...row, score: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <div className="sm:col-span-2">
                    <MarkdownField
                      label="Description"
                      controlClassName="min-h-[100px]"
                      value={q.description}
                      onChange={(value) =>
                        setQuestions((prev) =>
                          prev.map((row, i) =>
                            i === index ? { ...row, description: value } : row,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <TextField
                      label="Answer *"
                      name={`q_answer_${index}`}
                      value={q.answer}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((row, i) =>
                            i === index
                              ? { ...row, answer: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </div>
                </div>
              ))}
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setQuestions((prev) => [
                    ...prev,
                    { name: "", description: "", score: "100", answer: "" },
                  ])
                }
              >
                Add another question
              </Button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-5 py-3">
          <Button
            variant="secondary"
            disabled={stepIndex <= 0 || busy || loadingEdit}
            onClick={goBack}
          >
            Back
          </Button>
          <div className="flex gap-2">
            {stepIndex < visibleSteps.length - 1 ? (
              <Button
                disabled={busy || loadingEdit || !canProceedCurrent}
                onClick={goNext}
              >
                Next
              </Button>
            ) : (
              <Button
                disabled={busy || loadingEdit || !canProceedCurrent}
                onClick={() => void submit()}
              >
                {busy
                  ? isEdit
                    ? "Saving…"
                    : "Creating…"
                  : isEdit
                    ? "Save changes"
                    : "Create CTF challenge"}
              </Button>
            )}
          </div>
        </div>
    </ModalShell>
  );
}
