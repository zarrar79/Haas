/**
 * Haas-Client bindings for Attack & Defence.
 * All calls go through /api/haas/... → src/apps/haas (not /api/ad/).
 */
import {
  haasGet,
  haasList,
  haasListAll,
  haasListPage,
  haasSend,
  toFormData,
} from "@/lib/haas-api";

export type AdEventStatus =
  | "draft"
  | "scheduled"
  | "running"
  | "paused"
  | "ended";

/** Per-event rules (backend `AdEventRules`). Probing rules reach the scorer within
 * seconds; scoring rules apply from the next round. */
export type AdEventRules = {
  // Probing
  uptime_check_interval_sec: number;
  /** Seconds between entitled (direct) checks of each owner-checked service (min 30). */
  direct_check_interval_sec: number;
  direct_probes_enabled: boolean;
  entitled_checks_enabled: boolean;
  machine_warmup_max_sec: number;
  indirect_probe_timeout_sec: number;
  direct_probe_timeout_sec: number;
  entitled_check_timeout_sec: number;
  entitled_retries: number;
  entitled_retry_delay_sec: number;
  // Scoring (copied onto each round when it starts)
  uptime_score_cap: number;
  credit_unmeasured_checks: boolean;
  timeout_counts_as_down: boolean;
  option_a_enabled: boolean;
  option_a_down_ratio: number;
  // Submissions and VM trust
  flag_submit_rate_per_min: number;
  require_vm_pinning: boolean;
  entitled_auto_sync: boolean;
};

export type AdEvent = {
  id: string;
  /** Owning hackathon (PlayingHackathon.attack_defense); null = not linked to an event. */
  hackathon_id?: string | null;
  hackathon_name?: string | null;
  name: string;
  description?: string;
  global_namespace?: string;
  global_namespace_id?: string | null;
  status: AdEventStatus | string;
  total_rounds: number;
  round_duration_sec: number;
  rules?: AdEventRules;
  /** Event's own flag prefix; "" = inherit the hackathon's flag format. */
  flag_prefix?: string;
  /** Prefix newly planted flags use: flag_prefix, else the hackathon's, else CYBERRANGE. */
  effective_flag_prefix?: string;
  start_datetime?: string | null;
  end_datetime?: string | null;
  duration_minutes?: number | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AdEventWrite = {
  name?: string;
  description?: string;
  global_namespace?: string;
  status?: string;
  total_rounds?: number;
  round_duration_sec?: number;
  rules?: Partial<AdEventRules>;
  /** "" = inherit the hackathon's flag format. Applies to flags planted from then on. */
  flag_prefix?: string;
  start_datetime?: string | null;
  is_active?: boolean;
};

/**
 * The prefix the backend stores for `input` (same cleaning as
 * `normalize_flag_format`): trailing braces stripped, only letters, digits,
 * `_` and `-` kept. "" when nothing usable is left (= inherit).
 */
export function cleanAdFlagPrefix(input: string): string {
  return input
    .trim()
    .replace(/[{}]+$/, "")
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "");
}

export type AdPause = {
  id: string;
  ad_event: string;
  type: "scheduled" | "runtime" | string;
  start_time?: string | null;
  end_time?: string | null;
  duration?: string | null;
  duration_seconds?: number;
  after_round?: number | null;
  status: string;
  created_at?: string;
  updated_at?: string;
};

export type AdPauseWrite = {
  start_time?: string | null;
  duration_sec: number;
  after_round?: number | null;
  status?: string;
};

export type AdNamespace = {
  id: string;
  name: string;
  ip_pool?: string;
  is_active?: boolean;
};

export type AdChallenge = {
  id: string;
  name: string;
  description?: string;
  description_markdown?: string;
  base_points?: number;
  yaml_manifest?: string;
  attachment?: string | null;
  attachment_url?: string | null;
  /** Active instances (machines) of this challenge, across events. */
  machine_count?: number;
  service_count?: number;
  machines?: AdMachineSummary[];
  is_active?: boolean;
};

/** One deployed instance of a challenge, as listed on the challenge. */
export type AdMachineSummary = {
  id: string;
  vm_name?: string;
  status?: string;
  ip_address?: string | null;
  ad_playing?: string | null;
  event?: string | null;
  playing_team?: string | null;
  team_name?: string | null;
};

export type AdServiceCategory = {
  id: string;
  name: string;
  default_port: number;
  protocol?: string;
  tier?: string;
  offense_points?: number;
  defense_penalty?: number;
  description?: string;
  is_active?: boolean;
};

export type AdService = {
  id: string;
  challenge: string;
  challenge_name?: string;
  category: string;
  category_name?: string;
  name: string;
  port?: number | null;
  slot: string;
  probe_script?: string;
  /** Entitled-staff credential type; "" = not owner-checked (no staff credential). */
  entitled_type?: EntitledType;
  /** Entitled staff role (names the client certificate). */
  entitled_role?: string;
  /**
   * Read-only, derived server-side for one team's instance: up | compromised
   * (flag captured this round) | down. Services are template rows, so this is
   * null unless the list is scoped by `playing_team` / `machine`.
   */
  service_status?: string | null;
  effective_port?: number;
  /** Time of the uptime check the status came from (null = no check this round). */
  last_up_status_updated?: string | null;
};

export type AdMachine = {
  id: string;
  challenge: string;
  challenge_name?: string;
  /** Playing (and event) this instance serves; fixed at deploy. */
  ad_playing?: string | null;
  event?: string | null;
  event_name?: string | null;
  playing_team?: string | null;
  playing_team_id?: string | null;
  team_id?: string | null;
  team_name?: string | null;
  vm_name?: string;
  hostname?: string;
  ip_address?: string | null;
  namespace?: string | null;
  k8s_namespace?: string;
  deploy_mode?: string;
  /** Instance YAML rendered from the challenge template (read-only). */
  yaml_manifest?: string;
  status?: string;
  /** Soft-deactivate flag; inactive rows are kept and not reused on deploy. */
  is_active?: boolean;
  /** Pepper-mixed 64-character token set on successful deploy; empty until then. */
  auth_token?: string;
  /** SHA-256 hex of auth_token (the value injected into the VM). */
  auth_token_sha256?: string;
  /** Decrypted SSH password for user `organiser`; empty until deployed. */
  organiser_password?: string;
  /** Decrypted SSH password for user `maintainer`; empty until deployed. */
  maintainer_password?: string;
  /**
   * How far the VM management API is trusted:
   * `pinned` (its proven certificate is the only one accepted),
   * `not_enrolled` (can prove it, not done yet: no flags or uptime until it is),
   * `unverified` (image without an enrolment key: TLS like `curl -k`),
   * `cannot_pin` (no enrolment key while pinning is required: no flags or uptime).
   */
  vm_api_trust?: "pinned" | "not_enrolled" | "unverified" | "cannot_pin";
  /** SHA-256 of the pinned VM API certificate. */
  server_cert_sha256?: string;
  server_cert_not_after?: string | null;
  server_cert_enrolled_at?: string | null;
  /** Failed enrolment attempts since the last deploy, and why the last one failed. */
  enrol_attempts?: number;
  enrol_next_attempt_at?: string | null;
  enrol_error?: string;
  /**
   * Automatic entitled-credential sync: failed attempts since it last worked, when it
   * tries next, why the last one failed, and whether it stopped for an operator.
   */
  entitled_sync_attempts?: number;
  entitled_sync_next_attempt_at?: string | null;
  entitled_sync_error?: string;
  entitled_sync_halted?: boolean;
  services?: AdService[];
  services_up?: number;
  services_down?: number;
  services_unknown?: number;
  services_total?: number;
};

export type AdPlaying = {
  id: string;
  event: string;
  is_open?: boolean;
  is_active?: boolean;
  /** Opaque ad-scorer session id when the playing is synced to the scorer. */
  scorer_session_id?: string;
  created_at?: string;
  updated_at?: string;
};

export type AdTeamMember = {
  id: string;
  user_id?: string | null;
  username?: string;
  email?: string | null;
  is_captain?: boolean;
  is_approved?: boolean;
};

export type AdPlayingTeam = {
  id: string;
  ad_playing: string;
  team: string;
  team_name?: string;
  team_code?: string | null;
  challenge: string;
  challenge_name?: string;
  joined_at?: string;
  is_active?: boolean;
  machine_id?: string | null;
  machine_name?: string | null;
  machine_status?: string | null;
  machine_ip?: string | null;
  services_total?: number;
  services_up?: number;
  services_down?: number;
  flags_total?: number;
  flags_captured?: number;
  member_count?: number;
  members?: AdTeamMember[];
};

export type AdFlag = {
  id: string;
  flag: string;
  round: string;
  round_number?: number | null;
  service: string;
  service_name?: string;
  service_slot?: string;
  challenge_id?: string | null;
  challenge_name?: string | null;
  /** Defending team name for the planted flag. */
  team_name?: string | null;
  machine_ip?: string | null;
  is_active?: boolean;
  is_captured?: boolean;
};

export type AdRound = {
  id: string;
  ad_playing: string;
  round_number: number;
  start_time?: string | null;
  end_time?: string | null;
  round_status?: string;
};

export type AdFlagSubmission = {
  id: string;
  /** Round of the flag submitted (``FlagSubmission.round``). */
  round: string;
  round_number?: number;
  defender_team: string;
  defender_team_name?: string | null;
  attacker_team: string;
  attacker_team_name?: string | null;
  service: string;
  service_name?: string | null;
  service_slot?: string | null;
  is_valid: boolean;
  attack_score?: number;
  negative_score?: number;
  submit_time?: string;
  /** Submitted flag value (same as ``flag``). */
  flag?: string;
  submitted_flag?: string | null;
  /** Planted / canonical flag for defender + service + round. */
  correct_flag?: string | null;
};

/** Raw probe blob from scorer drain (`ad_uptime_check`). */
export type AdUptimeCheck = {
  id: string;
  vm_ip?: string | null;
  round: string;
  round_check_count?: number;
  direct_result?: string;
  indirect_result?: string;
  check_time?: string;
};

/** Per-service row expanded from checks (`ad_uptime_final`) — Uptime tab. */
export type AdUptimeFinal = {
  id: string;
  playing_team: string;
  service: string;
  slot?: string;
  round: string;
  /** From ``UptimeFinal.round`` FK → ``Round.round_number``. */
  round_number?: number | null;
  round_check_count?: number;
  service_status?: string;
  /** Raw direct probe for this service slot (from matching UptimeCheck). */
  direct_status?: string | null;
  /** Raw indirect probe for this service slot (from matching UptimeCheck). */
  indirect_status?: string | null;
  check_time?: string;
};

export type AdTeamScore = {
  id: string;
  playing_team: string;
  round: string;
  initial_score?: number;
  uptime_score?: number;
  attack_score?: number;
  negative_score?: number;
  bonus_score?: number;
  total_score?: number;
};

export type AdScoreboardRow = {
  playing_team_id: string;
  team_id: string;
  initial_score: number;
  uptime_score: number;
  attack_score: number;
  negative_score: number;
  bonus_score: number;
  total_score: number;
};

/* ---- Events (CRUD under haas/ad/events) ---- */

export function listAdEvents(filters?: {
  search?: string;
  status?: string;
  is_active?: string;
  /** Only the A&D event owned by this hackathon. */
  hackathon?: string;
  /** "true" → A&D events not linked to any hackathon yet. */
  unlinked?: string;
}) {
  return haasList<AdEvent>("ad/events", {
    search: filters?.search,
    status: filters?.status,
    is_active: filters?.is_active,
    hackathon: filters?.hackathon,
    unlinked: filters?.unlinked,
    limit: "200",
  });
}

export function getAdEvent(id: string) {
  return haasGet<AdEvent>(`ad/events/${id}`);
}

export function createAdEvent(body: AdEventWrite & { name: string }) {
  return haasSend<AdEvent>("ad/events", { method: "POST", body });
}

export function updateAdEvent(id: string, body: AdEventWrite) {
  return haasSend<AdEvent>(`ad/events/${id}`, { method: "PATCH", body });
}

export function deleteAdEvent(id: string) {
  return haasSend<unknown>(`ad/events/${id}`, { method: "DELETE" });
}

export type AdEventReadiness = {
  ready: boolean;
  playing_id?: string;
  /** Problems that leave a team unscored or without flags; start is not refused. */
  warnings?: string[];
};

/** Lifecycle via haas AdEventLifecycleView: readiness|start|pause|resume|stop|reopen */
export function adEventLifecycle(eventId: string, action: string) {
  return haasSend<AdEvent | AdEventReadiness>(
    `ad/events/${eventId}/${action}`,
    { method: "POST", body: {} },
  );
}

/* Also bind the already-defined flat control routes under /haas/events/... */
export function adEventStartFlat(eventId: string) {
  return haasSend<unknown>(`events/${eventId}/start`, { method: "POST", body: {} });
}
export function adEventPauseFlat(eventId: string) {
  return haasSend<unknown>(`events/${eventId}/pause`, { method: "POST", body: {} });
}
export function adEventResumeFlat(eventId: string) {
  return haasSend<unknown>(`events/${eventId}/resume`, { method: "POST", body: {} });
}
export function adEventStopFlat(eventId: string) {
  return haasSend<unknown>(`events/${eventId}/stop`, { method: "POST", body: {} });
}

/* ---- Pauses ---- */

export function listAdPauses(eventId: string) {
  return haasList<AdPause>(`ad/events/${eventId}/pauses`, { limit: "200" });
}

export function createAdPause(eventId: string, body: AdPauseWrite) {
  return haasSend<AdPause>(`ad/events/${eventId}/pauses`, {
    method: "POST",
    body,
  });
}

export function updateAdPause(
  eventId: string,
  pauseId: string,
  body: Partial<AdPauseWrite>,
) {
  return haasSend<AdPause>(`ad/events/${eventId}/pauses/${pauseId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteAdPause(eventId: string, pauseId: string) {
  return haasSend<unknown>(`ad/events/${eventId}/pauses/${pauseId}`, {
    method: "DELETE",
  });
}

/* ---- Namespaces ---- */

export function listAdNamespaces(filters?: {
  search?: string;
  is_active?: string;
  status?: string;
}) {
  return haasList<AdNamespace>("ad/namespaces", {
    search: filters?.search,
    is_active: filters?.is_active,
    status: filters?.status,
    limit: "200",
  });
}

export function createAdNamespace(
  body: Partial<AdNamespace> & { name: string },
) {
  return haasSend<AdNamespace>("ad/namespaces", { method: "POST", body });
}

export function updateAdNamespace(id: string, body: Partial<AdNamespace>) {
  return haasSend<AdNamespace>(`ad/namespaces/${id}`, {
    method: "PATCH",
    body,
  });
}

export function deleteAdNamespace(id: string) {
  return haasSend<unknown>(`ad/namespaces/${id}`, { method: "DELETE" });
}

/* ---- Challenges / categories / machines / services ---- */

export function listAdChallenges(filters?: { search?: string; is_active?: string }) {
  return haasList<AdChallenge>("ad/challenges", {
    search: filters?.search,
    is_active: filters?.is_active,
    limit: "200",
  });
}

export function createAdChallenge(body: Partial<AdChallenge> & { name: string }) {
  return haasSend<AdChallenge>("ad/challenges", { method: "POST", body });
}

export function updateAdChallenge(id: string, body: Partial<AdChallenge>) {
  return haasSend<AdChallenge>(`ad/challenges/${id}`, { method: "PATCH", body });
}

export function deleteAdChallenge(id: string) {
  return haasSend<unknown>(`ad/challenges/${id}`, { method: "DELETE" });
}

export function getAdChallenge(id: string) {
  return haasGet<AdChallenge>(`ad/challenges/${id}`);
}

export function uploadAdChallengeYaml(id: string, file: File) {
  return haasSend<AdChallenge>(`ad/challenges/${id}/upload-yaml`, {
    method: "POST",
    body: toFormData({}, { file, fileField: "yaml" }),
  });
}

/**
 * Deploy one new instance of the challenge into an event: for `playingTeam`
 * (a team with this challenge and no machine yet) or team-less when omitted.
 */
export function spawnAdChallenge(
  id: string,
  eventId: string,
  options?: { playingTeam?: string | null; file?: File | null },
) {
  const fields: Record<string, string> = { event: eventId };
  if (options?.playingTeam) fields.playing_team = options.playingTeam;
  return haasSend<{
    challenge: AdChallenge;
    spawned: AdMachine[];
    errors: { machine_id: string | null; error: string }[];
  }>(`ad/challenges/${id}/spawn`, {
    method: "POST",
    body: options?.file
      ? toFormData(fields, { file: options.file, fileField: "yaml" })
      : fields,
  });
}

/** Stop every deployed instance of the challenge in one event. */
export function stopAdChallenge(id: string, eventId: string) {
  return haasSend<{
    challenge: AdChallenge;
    stopped: AdMachine[];
    errors: { machine_id: string; error: string }[];
  }>(`ad/challenges/${id}/stop`, {
    method: "POST",
    body: { event: eventId },
  });
}

export function listAdServiceCategories(filters?: {
  search?: string;
  is_active?: string;
}) {
  return haasList<AdServiceCategory>("ad/service-categories", {
    search: filters?.search,
    is_active: filters?.is_active,
    limit: "200",
  });
}

export function createAdServiceCategory(
  body: Partial<AdServiceCategory> & { name: string; default_port: number },
) {
  return haasSend<AdServiceCategory>("ad/service-categories", {
    method: "POST",
    body,
  });
}

export function updateAdServiceCategory(
  id: string,
  body: Partial<AdServiceCategory>,
) {
  return haasSend<AdServiceCategory>(`ad/service-categories/${id}`, {
    method: "PATCH",
    body,
  });
}

export function deleteAdServiceCategory(id: string) {
  return haasSend<unknown>(`ad/service-categories/${id}`, { method: "DELETE" });
}

export function listAdMachines(filters?: {
  challenge?: string;
  playing_team?: string;
  event?: string;
  status?: string;
  search?: string;
  /** Default active-only. Use `"all"` to include inactive; `"false"` for inactive only. */
  is_active?: string;
}) {
  return haasList<AdMachine>("ad/machines", {
    challenge: filters?.challenge,
    playing_team: filters?.playing_team,
    event: filters?.event,
    status: filters?.status,
    search: filters?.search,
    is_active: filters?.is_active,
    limit: "200",
  });
}

export function createAdMachine(body: Partial<AdMachine> & { challenge: string }) {
  return haasSend<AdMachine>("ad/machines", { method: "POST", body });
}

export function updateAdMachine(id: string, body: Partial<AdMachine>) {
  return haasSend<AdMachine>(`ad/machines/${id}`, { method: "PATCH", body });
}

/** Soft-deactivate: stops the VM if needed and keeps an inactive history row. */
export function deactivateAdMachine(id: string) {
  return haasSend<unknown>(`ad/machines/${id}`, { method: "DELETE" });
}

/** Reactivate a soft-deactivated machine; a machine-less team of its challenge gets it back. */
export function activateAdMachine(id: string) {
  return updateAdMachine(id, { is_active: true });
}

/** @deprecated Prefer deactivateAdMachine — machines are soft-deactivated only. */
export function deleteAdMachine(id: string) {
  return deactivateAdMachine(id);
}

export function getAdMachine(id: string) {
  return haasGet<AdMachine>(`ad/machines/${id}`);
}

/** (Re)deploy this instance from its challenge's current YAML template. */
export function spawnAdMachine(id: string) {
  return haasSend<AdMachine>(`ad/machines/${id}/spawn`, {
    method: "POST",
    body: {},
  });
}

export function stopAdMachine(id: string) {
  return haasSend<AdMachine>(`ad/machines/${id}/stop`, {
    method: "POST",
    body: {},
  });
}

/**
 * Forget the pinned VM API certificate and enrol again (the VM proves it).
 * Only after investigating a rejected certificate; never needed after a reset.
 */
export function reEnrolAdMachine(id: string) {
  return haasSend<AdMachine>(`ad/machines/${id}/re-enrol`, {
    method: "POST",
    body: {},
  });
}

export type EntitledType = "" | "password" | "ed25519" | "client-cert";

/** One entitled-staff credential the backend holds (operators only: `secret` is decrypted). */
export type AdEntitledCredential = {
  slot: string;
  generation: number;
  type: Exclude<EntitledType, "">;
  role: string;
  /** null = sent but not (yet) confirmed by the VM. */
  acknowledged_at: string | null;
  /** Exactly what the VM holds: digest / public_key / fingerprint. */
  verifier: Record<string, string>;
  /** password | private_key_pem | cert_pem + key_pem; null if it cannot be decrypted. */
  secret: Record<string, string> | null;
  secret_error: string;
};

export type AdEntitledState = {
  declared: { slot: string; type: Exclude<EntitledType, "">; role: string }[];
  credentials: AdEntitledCredential[];
};

/** The VM's view of one slot (`GET /infra/v1/entitled`) compared with the backend's. */
export type AdEntitledSlotCheck = {
  slot: string;
  declared_type: EntitledType;
  vm_generation: number | null;
  vm_type: string | null;
  state: "in_sync" | "not_set" | "type_changed" | "unknown_generation";
};

/** Declared entitled services and held credentials of a machine (audited reveal). */
export function getAdMachineEntitled(id: string) {
  return haasGet<AdEntitledState>(`ad/machines/${id}/entitled`);
}

/** Ask the VM which verifier generations it holds and compare with ours. */
export function checkAdMachineEntitled(id: string) {
  return haasSend<AdEntitledState & { slots: AdEntitledSlotCheck[] }>(
    `ad/machines/${id}/entitled/check`,
    { method: "POST", body: {} },
  );
}

/** Fresh credentials for `slots` (default: every owner-checked service), sent to the VM. */
export function setAdMachineEntitled(id: string, slots?: string[]) {
  return haasSend<
    AdEntitledState & { result: { generation: number; result: string | null; services: string[] } }
  >(`ad/machines/${id}/entitled/set`, { method: "POST", body: slots?.length ? { slots } : {} });
}

/** Fresh credentials only for the slots the VM does not hold in sync (`result` null: none needed). */
export function syncAdMachineEntitled(id: string) {
  return haasSend<
    AdEntitledState & { result: { generation: number; result: string | null; services: string[] } | null }
  >(`ad/machines/${id}/entitled/sync`, { method: "POST", body: {} });
}

export function listAdServices(filters?: {
  challenge?: string;
  category?: string;
  /** Scope `service_status` to this team's instance. */
  playing_team?: string;
  /** Scope `service_status` to this machine's team. */
  machine?: string;
}) {
  return haasList<AdService>("ad/services", {
    challenge: filters?.challenge,
    category: filters?.category,
    playing_team: filters?.playing_team,
    machine: filters?.machine,
    limit: "200",
  });
}

export function createAdService(
  body: Partial<AdService> & {
    challenge: string;
    category: string;
    name: string;
    slot: string;
  },
) {
  return haasSend<AdService>("ad/services", { method: "POST", body });
}

export function updateAdService(id: string, body: Partial<AdService>) {
  return haasSend<AdService>(`ad/services/${id}`, { method: "PATCH", body });
}

export function deleteAdService(id: string) {
  return haasSend<unknown>(`ad/services/${id}`, { method: "DELETE" });
}

export function getAdService(id: string) {
  return haasGet<AdService>(`ad/services/${id}`);
}

export function getAdServiceCategory(id: string) {
  return haasGet<AdServiceCategory>(`ad/service-categories/${id}`);
}

/* ---- Playings / teams / flags ---- */

export function listAdPlayings(filters?: { event?: string; is_active?: string }) {
  return haasList<AdPlaying>("ad/playings", {
    event: filters?.event,
    is_active: filters?.is_active,
    limit: "200",
  });
}

export function createAdPlaying(body: { event: string; is_open?: boolean; is_active?: boolean }) {
  return haasSend<AdPlaying>("ad/playings", { method: "POST", body });
}

export function updateAdPlaying(id: string, body: Partial<AdPlaying>) {
  return haasSend<AdPlaying>(`ad/playings/${id}`, { method: "PATCH", body });
}

export function deleteAdPlaying(id: string) {
  return haasSend<unknown>(`ad/playings/${id}`, { method: "DELETE" });
}

export function listAdPlayingTeams(filters?: {
  ad_playing?: string;
  team?: string;
  is_active?: string;
}) {
  return haasList<AdPlayingTeam>("ad/playing-teams", {
    ad_playing: filters?.ad_playing,
    team: filters?.team,
    is_active: filters?.is_active,
    limit: "200",
  });
}

export function createAdPlayingTeam(body: {
  ad_playing: string;
  team: string;
  challenge: string;
  is_active?: boolean;
}) {
  return haasSend<AdPlayingTeam>("ad/playing-teams", { method: "POST", body });
}

export function updateAdPlayingTeam(id: string, body: Partial<AdPlayingTeam>) {
  return haasSend<AdPlayingTeam>(`ad/playing-teams/${id}`, {
    method: "PATCH",
    body,
  });
}

export function deleteAdPlayingTeam(id: string) {
  return haasSend<unknown>(`ad/playing-teams/${id}`, { method: "DELETE" });
}

export type AdFlagListFilters = {
  round?: string;
  service?: string;
  event?: string;
  ad_playing?: string;
  challenge?: string;
  slot?: string;
  is_active?: string;
  is_captured?: string;
  q?: string;
  page?: number;
  limit?: number;
};

function adFlagQuery(filters?: AdFlagListFilters) {
  return {
    round: filters?.round,
    service: filters?.service,
    event: filters?.event,
    ad_playing: filters?.ad_playing,
    challenge: filters?.challenge,
    slot: filters?.slot,
    is_active: filters?.is_active,
    is_captured: filters?.is_captured,
    q: filters?.q,
    page: filters?.page != null ? String(filters.page) : undefined,
    limit: filters?.limit != null ? String(filters.limit) : undefined,
  };
}

/** One page of flags (server-side filters + pagination). Prefer for the Flags tab. */
export function listAdFlagsPage(filters?: AdFlagListFilters) {
  return haasListPage<AdFlag>("ad/flags", {
    ...adFlagQuery(filters),
    page: String(filters?.page ?? 1),
    limit: String(filters?.limit ?? 20),
  });
}

/** All matching flags (walks pages). Used by small viewers e.g. per-service. */
export function listAdFlags(filters?: AdFlagListFilters) {
  return haasListAll<AdFlag>("ad/flags", adFlagQuery(filters), 500);
}

/* ---- Read-only ops ---- */

export function listAdRounds(filters?: { ad_playing?: string }) {
  return haasList<AdRound>("ad/rounds", {
    ad_playing: filters?.ad_playing,
    limit: "200",
  });
}

export function listAdTeamScores(filters?: {
  round?: string;
  playing_team?: string;
}) {
  return haasList<AdTeamScore>("ad/team-scores", {
    round: filters?.round,
    playing_team: filters?.playing_team,
    limit: "200",
  });
}

/* ---- Score adjustments (manual points per team and round) ---- */

export type AdScoreAdjustment = {
  id: string;
  playing_team: string;
  team_name?: string;
  round: string;
  round_number?: number;
  /** Positive adds points, negative deducts. */
  points: number;
  reason: string;
  /** False once removed (kept for the record, no longer counted). */
  is_active: boolean;
  created_by_username?: string | null;
  created_at?: string;
};

export function listAdScoreAdjustments(filters?: { event?: string; is_active?: string }) {
  return haasList<AdScoreAdjustment>("ad/score-adjustments", {
    event: filters?.event,
    is_active: filters?.is_active,
    limit: "200",
  });
}

/** ``round`` omitted: the playing's ongoing round, else its latest. */
export function createAdScoreAdjustment(body: {
  playing_team: string;
  round?: string;
  points: number;
  reason: string;
}) {
  return haasSend<AdScoreAdjustment>("ad/score-adjustments", { method: "POST", body });
}

/** Removes (deactivates) the adjustment; the team's round score is recomputed. */
export function removeAdScoreAdjustment(id: string) {
  return haasSend<unknown>(`ad/score-adjustments/${id}`, { method: "DELETE" });
}

export function listAdFlagSubmissions(filters?: {
  event?: string;
  attacker_team?: string;
  defender_team?: string;
  service?: string;
}) {
  return haasList<AdFlagSubmission>("ad/flag-submissions", {
    event: filters?.event,
    attacker_team: filters?.attacker_team,
    defender_team: filters?.defender_team,
    service: filters?.service,
    limit: "200",
  });
}

export function listAdUptimeChecks(filters?: {
  round?: string;
  vm_ip?: string;
}) {
  return haasList<AdUptimeCheck>("ad/uptime-checks", {
    round: filters?.round,
    vm_ip: filters?.vm_ip,
    limit: "200",
  });
}

export function listAdUptimeFinals(filters?: {
  event?: string;
  ad_playing?: string;
  round?: string;
  playing_team?: string;
}) {
  return haasList<AdUptimeFinal>("ad/uptime-finals", {
    event: filters?.event,
    ad_playing: filters?.ad_playing,
    round: filters?.round,
    playing_team: filters?.playing_team,
    limit: "500",
  });
}

/** Existing flat HAAS scoreboard route */
export async function getAdPlayingScoreboard(
  playingId: string,
  roundId?: string,
) {
  return haasGet<{ scoreboard: AdScoreboardRow[] }>(
    `playings/${playingId}/scoreboard`,
    { round_id: roundId },
  );
}
