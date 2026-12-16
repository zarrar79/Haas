"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { PageGate } from "@/components/ui/async-boundary";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { ListPageStat, ListPageStats } from "@/components/ui/list-page-stats";
import { usePlatformDialog } from "@/components/ui/platform-dialog-provider";
import { FilterSelect, FilterTextField, StickyToolbar } from "@/components/ui/sticky-toolbar";
import { useHaasAccess } from "@/features/auth/haas-access-context";
import { useSelectedEvent } from "@/features/events/selected-event-context";
import {
  applySectionSearch,
  useSectionSearch,
  userRowSearchParts,
} from "@/features/search/section-search";
import {
  eventUserDetailPath,
  eventUserLabel,
  listEventUsers,
  teamMembershipStatus,
  type EventUser,
  type EventUserTeam,
} from "@/features/users/users-api";
import { AssignUserToTeamModal } from "@/features/teams/assign-user-to-team-modal";
import {
  approveTeamMembership,
  rejectTeamMembership,
  removeTeamMember,
} from "@/features/teams/team-api";
import { EventUserRowActions } from "@/features/users/event-user-row-actions";
import { UserFormModal } from "@/features/users/user-form-modal";
import { useEventUserActions } from "@/features/users/use-event-user-actions";
import { redirectIfUnauthorized } from "@/lib/client-api";

function MembershipStatusBadge({ team }: { team: EventUserTeam }) {
  const status = teamMembershipStatus(team);
  if (status === "rejected") return <Badge tone="danger">Rejected</Badge>;
  if (status === "pending") return <Badge tone="warning">Pending</Badge>;
  return <Badge tone="success">Approved</Badge>;
}

type Props = { hackathonId: string };

type BlockFilter = "all" | "blocked" | "not_blocked";
type StaffFilter = "all" | "staff" | "non_staff";

type MembershipFilter = "all" | "pending" | "approved" | "rejected" | "none";

export function EventMembersView({ hackathonId }: Props) {
  const router = useRouter();
  const { confirm } = usePlatformDialog();
  const { canMutateEvent } = useHaasAccess();
  const { setSelectedHackathonId } = useSelectedEvent();
  const [activeId, setActiveId] = useState(hackathonId);
  const [allRows, setAllRows] = useState<EventUser[]>([]);
  const { search, setSearch, debouncedSearch, focusId, clearDeepSearch } =
    useSectionSearch();
  const [blockFilter, setBlockFilter] = useState<BlockFilter>("all");
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [staffFilter, setStaffFilter] = useState<StaffFilter>("all");
  const [membershipFilter, setMembershipFilter] =
    useState<MembershipFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<EventUser | null>(null);
  const [assignTeamUser, setAssignTeamUser] = useState<EventUser | null>(null);
  const [membershipBusyKey, setMembershipBusyKey] = useState<string | null>(
    null,
  );
  const [shownCount, setShownCount] = useState(0);
  const onPaginationInfo = useCallback((info: { shown: number }) => {
    setShownCount(info.shown);
  }, []);

  const canWrite = canMutateEvent(activeId);

  useEffect(() => {
    setActiveId(hackathonId);
    if (hackathonId) setSelectedHackathonId(hackathonId);
  }, [hackathonId, setSelectedHackathonId]);

  const load = useCallback(async () => {
    if (!activeId) return;
    setIsLoading(true);
    setError(null);
    try {
      setAllRows(
        await listEventUsers(activeId, {
          search: debouncedSearch || undefined,
          is_block:
            blockFilter === "blocked"
              ? "true"
              : blockFilter === "not_blocked"
                ? "false"
                : undefined,
        }),
      );
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Failed to load members");
    } finally {
      setIsLoading(false);
    }
  }, [activeId, debouncedSearch, blockFilter, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const { busyId, blockUser, unblockUser, activateUser, deactivateUser } =
    useEventUserActions({
    hackathonId: activeId,
    onChanged: load,
  });

  async function handleBlock(row: EventUser) {
    try {
      await blockUser(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to block");
    }
  }

  async function handleUnblock(row: EventUser) {
    try {
      await unblockUser(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to unblock");
    }
  }

  async function handleActivate(row: EventUser) {
    try {
      await activateUser(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to activate");
    }
  }

  async function handleDeactivate(row: EventUser) {
    try {
      await deactivateUser(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate");
    }
  }

  async function handleApproveMembership(user: EventUser, team: EventUserTeam) {
    if (!team.membership_id || !team.id) return;
    const alreadyOnOtherTeam = (user.teams ?? []).some(
      (t) =>
        t.membership_id !== team.membership_id &&
        teamMembershipStatus(t) === "approved",
    );
    if (alreadyOnOtherTeam) {
      setError(
        `${eventUserLabel(user)} is already on a team for this event. Remove them from that team first.`,
      );
      return;
    }
    const teamName = team.name || team.team_code || "this team";
    const ok = await confirm({
      title: "Approve team request",
      message: `Approve ${eventUserLabel(user)}'s request to join ${teamName}?`,
      confirmLabel: "Approve",
    });
    if (!ok) return;
    const busyKey = `${user.id}:${team.membership_id}:approve`;
    setMembershipBusyKey(busyKey);
    setError(null);
    try {
      await approveTeamMembership(activeId, team.id, team.membership_id);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to approve membership",
      );
    } finally {
      setMembershipBusyKey(null);
    }
  }

  async function handleRejectMembership(user: EventUser, team: EventUserTeam) {
    if (!team.membership_id || !team.id) return;
    const teamName = team.name || team.team_code || "this team";
    const ok = await confirm({
      title: "Reject team request",
      message: `Reject ${eventUserLabel(user)}'s request to join ${teamName}?`,
      confirmLabel: "Reject",
      destructive: true,
    });
    if (!ok) return;
    const busyKey = `${user.id}:${team.membership_id}:reject`;
    setMembershipBusyKey(busyKey);
    setError(null);
    try {
      await rejectTeamMembership(activeId, team.id, team.membership_id);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reject membership",
      );
    } finally {
      setMembershipBusyKey(null);
    }
  }

  async function handleRemoveFromTeam(user: EventUser, team: EventUserTeam) {
    if (!team.membership_id || !team.id) return;
    const teamName = team.name || team.team_code || "this team";
    const status = teamMembershipStatus(team);
    const ok = await confirm({
      title: "Remove from team",
      message:
        status === "pending"
          ? `This will cancel ${eventUserLabel(user)}'s pending request to join ${teamName}. This cannot be undone from here.`
          : `Remove ${eventUserLabel(user)} from ${teamName}? They will lose access to that team for this event until you assign them again.`,
      confirmLabel: "Remove from team",
      destructive: true,
    });
    if (!ok) return;
    const busyKey = `${user.id}:${team.membership_id}:remove`;
    setMembershipBusyKey(busyKey);
    setError(null);
    try {
      await removeTeamMember(activeId, team.id, team.membership_id);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove from team",
      );
    } finally {
      setMembershipBusyKey(null);
    }
  }

  const rows = useMemo(() => {
    let filtered = applySectionSearch(
      allRows,
      debouncedSearch,
      focusId,
      userRowSearchParts,
    );
    const orgQuery = organizationFilter.trim().toLowerCase();
    if (orgQuery) {
      filtered = filtered.filter((row) =>
        (row.organization_name || row.organization_info || "")
          .toString()
          .toLowerCase()
          .includes(orgQuery),
      );
    }
    if (staffFilter === "staff") {
      filtered = filtered.filter((row) => row.is_staff === true);
    } else if (staffFilter === "non_staff") {
      filtered = filtered.filter((row) => row.is_staff !== true);
    }
    if (membershipFilter === "none") {
      filtered = filtered.filter((row) => !(row.teams && row.teams.length > 0));
    } else if (membershipFilter !== "all") {
      filtered = filtered.filter((row) =>
        (row.teams ?? []).some(
          (team) => teamMembershipStatus(team) === membershipFilter,
        ),
      );
    }
    return filtered;
  }, [
    allRows,
    organizationFilter,
    staffFilter,
    membershipFilter,
    debouncedSearch,
    focusId,
  ]);

  return (
    <PageGate
      loading={isLoading}
      hasData={allRows.length > 0}
      variant="table"
      label="Loading members…"
    >
    <div className="w-full">
      <PageHeader
        eyebrow="Event workspace"
        title="Members"
        actions={
          canWrite ? (
            <Button
              size="sm"
              onClick={() => {
                setEditingRow(null);
                setModalOpen(true);
              }}
            >
              Create user
            </Button>
          ) : undefined
        }
      />

      <StickyToolbar
        footer={
          <ListPageStats>
            <ListPageStat label="Showing" value={shownCount} />
            <ListPageStat label="Loaded" value={allRows.length} />
            {debouncedSearch || focusId ? (
              <>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--accent)]">
                  {focusId ? "Deep search result" : `Matching “${debouncedSearch}”`}
                </span>
              </>
            ) : null}
          </ListPageStats>
        }
      >
        <FilterTextField
          label="Search"
          name="search"
          value={search}
          onChange={setSearch}
          placeholder="Name, email, username…"
        />

        <FilterSelect
          label="Blocked"
          value={blockFilter}
          onChange={(v) => setBlockFilter(v as BlockFilter)}
        >
          <option value="all">All</option>
          <option value="blocked">Blocked</option>
          <option value="not_blocked">Not blocked</option>
        </FilterSelect>

        <FilterTextField
          label="Organization"
          name="organization"
          value={organizationFilter}
          onChange={setOrganizationFilter}
          placeholder="Filter…"
        />

        <FilterSelect
          label="Staff"
          value={staffFilter}
          onChange={(v) => setStaffFilter(v as StaffFilter)}
        >
          <option value="all">All</option>
          <option value="staff">Staff only</option>
          <option value="non_staff">Non-staff</option>
        </FilterSelect>

        <FilterSelect
          label="Team request"
          value={membershipFilter}
          onChange={(v) => setMembershipFilter(v as MembershipFilter)}
        >
          <option value="all">All</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="none">No team</option>
        </FilterSelect>

        {debouncedSearch || focusId ? (
          <div className="flex shrink-0 items-end pb-0.5">
            <Button size="sm" variant="secondary" onClick={clearDeepSearch}>
              Clear search
            </Button>
          </div>
        ) : null}
      </StickyToolbar>

      {error ? (
        <div className="mb-3">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}

      <DataTable
        isLoading={isLoading}
        rows={rows}
        rowKey={(r) => r.id}
        onPaginationInfo={onPaginationInfo}
        emptyMessage="No members for this event."
        columns={[
          {
            key: "user",
            header: "User",
            render: (row) => (
              <div className="flex items-center gap-3">
                <Avatar
                  src={row.media_url}
                  name={eventUserLabel(row)}
                  size="sm"
                />
                <div>
                  <Link
                    href={eventUserDetailPath(activeId, row.id)}
                    className="font-medium text-[var(--accent)] hover:underline"
                  >
                    {eventUserLabel(row)}
                  </Link>
                  <div className="text-xs text-[var(--text-muted)]">
                    {row.email || row.username}
                  </div>
                </div>
              </div>
            ),
          },
          {
            key: "teams",
            header: "Team",
            render: (row) => {
              if (!row.teams?.length) return "—";
              return (
                <ul className="space-y-2">
                  {row.teams.map((team) => (
                    <li
                      key={team.membership_id || team.id}
                      className="flex min-h-8 flex-wrap items-center gap-1.5"
                    >
                      <span className="text-sm font-medium text-[var(--text)]">
                        {team.name || team.team_code || team.id}
                      </span>
                      {team.is_captain ? (
                        <Badge tone="warning">Captain</Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              );
            },
          },
          {
            key: "membership_status",
            header: "Membership",
            render: (row) => {
              if (!row.teams?.length) return "—";
              return (
                <ul className="space-y-2">
                  {row.teams.map((team) => (
                    <li
                      key={team.membership_id || team.id}
                      className="flex min-h-8 items-center"
                    >
                      <MembershipStatusBadge team={team} />
                    </li>
                  ))}
                </ul>
              );
            },
          },
          {
            key: "blocked",
            header: "Blocked",
            render: (row) =>
              row.is_block ? (
                <Badge tone="danger">Yes</Badge>
              ) : (
                <Badge tone="success">No</Badge>
              ),
          },
          {
            key: "staff",
            header: "Staff",
            render: (row) =>
              row.is_staff ? (
                <Badge tone="success">Yes</Badge>
              ) : (
                <Badge>No</Badge>
              ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) =>
              row.is_active === false ? (
                <Badge>Inactive</Badge>
              ) : (
                <Badge tone="success">Active</Badge>
              ),
          },
          {
            key: "membership_actions",
            header: "Team request",
            render: () => "",
          },
          {
            key: "organization",
            header: "Organization",
            render: (row) => row.organization_name || "—",
          },
          {
            key: "actions",
            header: "",
            className: "text-right w-12",
            render: (row) => (
              <EventUserRowActions
                hackathonId={activeId}
                user={row}
                canWrite={canWrite}
                handlers={{
                  busyId,
                  membershipBusyKey,
                  onEdit: (user) => {
                    setEditingRow(user);
                    setModalOpen(true);
                  },
                  onBlock: (user) => void handleBlock(user),
                  onUnblock: (user) => void handleUnblock(user),
                  onActivate: (user) => void handleActivate(user),
                  onDeactivate: (user) => void handleDeactivate(user),
                  onAssignToTeam: (user) => setAssignTeamUser(user),
                  onApproveTeamRequest: (user, team) =>
                    void handleApproveMembership(user, team),
                  onRejectTeamRequest: (user, team) =>
                    void handleRejectMembership(user, team),
                  onRemoveFromTeam: (user, team) =>
                    void handleRemoveFromTeam(user, team),
                }}
              />
            ),
          },
        ]}
      />

      <UserFormModal
        open={modalOpen}
        mode={editingRow ? "edit" : "create"}
        hackathonId={activeId}
        userId={editingRow?.id}
        row={editingRow}
        onClose={() => {
          setModalOpen(false);
          setEditingRow(null);
        }}
        onSaved={() => void load()}
      />

      <AssignUserToTeamModal
        open={Boolean(assignTeamUser)}
        hackathonId={activeId}
        user={assignTeamUser}
        onClose={() => setAssignTeamUser(null)}
        onSaved={() => void load()}
      />
    </div>
    </PageGate>
  );
}
