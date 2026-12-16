"use client";

import { UserSearchAddPicker } from "@/components/ui/user-search-add-picker";
import type { SystemUser } from "@/features/system/system-api";

type Props = {
  selectedIds: string[];
  selectedUsers?: SystemUser[];
  onChange: (ids: string[], users: SystemUser[]) => void;
  disabled?: boolean;
  /** Pass empty string when the parent already renders a section heading. */
  label?: string;
};

export function HackathonUserAssignmentSection({
  selectedIds,
  selectedUsers,
  onChange,
  disabled = false,
  label = "Event administrators",
}: Props) {
  return (
    <UserSearchAddPicker
      selectedIds={selectedIds}
      selectedUsers={selectedUsers}
      onChange={onChange}
      disabled={disabled}
      label={label}
    />
  );
}
