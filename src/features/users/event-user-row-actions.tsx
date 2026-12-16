"use client";

import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import {
  canAssignUserToEventTeam,
  eventUserDetailPath,
  eventUserLabel,
  teamMembershipStatus,
  type EventUser,
  type EventUserTeam,
} from "@/features/users/users-api";

type ActionHandlers = {
  busyId: string | null;
  onEdit: (user: EventUser) => void;
  onBlock: (user: EventUser) => void;
  onUnblock: (user: EventUser) => void;
  onActivate: (user: EventUser) => void;
  onDeactivate: (user: EventUser) => void;
  /** Optional Members-tab team actions */
  membershipBusyKey?: string | null;
  onAssignToTeam?: (user: EventUser) => void;
  onApproveTeamRequest?: (user: EventUser, team: EventUserTeam) => void;
  onRejectTeamRequest?: (user: EventUser, team: EventUserTeam) => void;
  onRemoveFromTeam?: (user: EventUser, team: EventUserTeam) => void;
};

export function buildEventUserRowActionItems(
  hackathonId: string,
  row: EventUser,
  canWrite: boolean,
  handlers: ActionHandlers,
) {
  if (!canWrite) {
    return [
      {
        id: "view",
        label: "View",
        href: eventUserDetailPath(hackathonId, row.id),
      },
    ];
  }

  const isInactive = row.is_active === false;
  const busy = handlers.busyId === row.id || handlers.membershipBusyKey != null;
  const teamItems: Array<{
    id: string;
    label: string;
    disabled?: boolean;
    destructive?: boolean;
    onClick?: () => void;
  }> = [];

  if (handlers.onAssignToTeam && canAssignUserToEventTeam(row)) {
    teamItems.push({
      id: "assign-team",
      label: "Assign to team",
      disabled: busy,
      onClick: () => handlers.onAssignToTeam?.(row),
    });
  }

  for (const team of row.teams ?? []) {
    const status = teamMembershipStatus(team);
    const teamName = team.name || team.team_code || "team";
    const membershipId = team.membership_id;
    if (!membershipId) continue;

    if (
      handlers.onApproveTeamRequest &&
      (status === "pending" || status === "rejected")
    ) {
      teamItems.push({
        id: `approve-${membershipId}`,
        label: `Approve · ${teamName}`,
        disabled: busy,
        onClick: () => handlers.onApproveTeamRequest?.(row, team),
      });
    }
    if (handlers.onRejectTeamRequest && status === "pending") {
      teamItems.push({
        id: `reject-${membershipId}`,
        label: `Reject · ${teamName}`,
        disabled: busy,
        destructive: true,
        onClick: () => handlers.onRejectTeamRequest?.(row, team),
      });
    }
    if (
      handlers.onRemoveFromTeam &&
      (status === "pending" || status === "approved")
    ) {
      teamItems.push({
        id: `remove-${membershipId}`,
        label: `Remove from team · ${teamName}`,
        disabled: busy,
        destructive: true,
        onClick: () => handlers.onRemoveFromTeam?.(row, team),
      });
    }
  }

  return [
    {
      id: "view",
      label: "View",
      href: eventUserDetailPath(hackathonId, row.id),
    },
    {
      id: "edit",
      label: "Edit",
      disabled: handlers.busyId === row.id,
      onClick: () => handlers.onEdit(row),
    },
    ...teamItems,
    row.is_block
      ? {
          id: "unblock",
          label: "Unblock",
          disabled: handlers.busyId === row.id,
          onClick: () => void handlers.onUnblock(row),
        }
      : {
          id: "block",
          label: "Block",
          disabled: handlers.busyId === row.id,
          onClick: () => void handlers.onBlock(row),
        },
    isInactive
      ? {
          id: "activate",
          label: "Activate",
          disabled: handlers.busyId === row.id,
          onClick: () => void handlers.onActivate(row),
        }
      : {
          id: "deactivate",
          label: "Deactivate",
          disabled: handlers.busyId === row.id,
          destructive: true,
          onClick: () => void handlers.onDeactivate(row),
        },
  ];
}

export function EventUserRowActions({
  hackathonId,
  user,
  canWrite,
  handlers,
}: {
  hackathonId: string;
  user: EventUser;
  canWrite: boolean;
  handlers: ActionHandlers;
}) {
  return (
    <RowActionsMenu
      label={`Actions for ${eventUserLabel(user)}`}
      items={buildEventUserRowActionItems(hackathonId, user, canWrite, handlers)}
    />
  );
}
