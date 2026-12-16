"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { PageGate } from "@/components/ui/async-boundary";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ModalShell } from "@/components/ui/modal-shell";
import { ListPageStat, ListPageStats } from "@/components/ui/list-page-stats";
import { FilterSelect, FilterTextField, StickyToolbar } from "@/components/ui/sticky-toolbar";
import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import { StaffUserCreateForm } from "@/components/ui/staff-user-create-form";
import { usePlatformDialog } from "@/components/ui/platform-dialog-provider";
import {
  applySectionSearch,
  useSectionSearch,
  userRowSearchParts,
} from "@/features/search/section-search";
import {
  listReferers,
  type RefererItem,
} from "@/features/catalog/catalog-api";
import {
  approveSystemUser,
  blockSystemUser,
  listSystemUsers,
  rejectSystemUserRegistration,
  unblockSystemUser,
  type SystemUser,
} from "@/features/system/system-api";
import { staffCreatorLabel } from "@/lib/user-creator";
import { redirectIfUnauthorized } from "@/lib/client-api";
import { userLabel } from "@/lib/assigned-events";

type BlockFilter = "all" | "blocked" | "not_blocked";
type StaffFilter = "all" | "staff" | "non_staff";
type ApprovalFilter = "all" | "pending" | "approved";

export function SystemUsersView() {
  const router = useRouter();
  const { prompt } = usePlatformDialog();
  const [allRows, setAllRows] = useState<SystemUser[]>([]);
  const [referers, setReferers] = useState<RefererItem[]>([]);
  const { search, setSearch, debouncedSearch, focusId, clearDeepSearch } =
    useSectionSearch();
  const [blockFilter, setBlockFilter] = useState<BlockFilter>("all");
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>("all");
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [staffFilter, setStaffFilter] = useState<StaffFilter>("all");
  const [refererFilter, setRefererFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [shownCount, setShownCount] = useState(0);
  const onPaginationInfo = useCallback((info: { shown: number }) => {
    setShownCount(info.shown);
  }, []);

  useEffect(() => {
    void listReferers()
      .then(setReferers)
      .catch(() => setReferers([]));
  }, []);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setAllRows(
        await listSystemUsers({
          search: debouncedSearch || undefined,
          is_block:
            blockFilter === "blocked"
              ? "true"
              : blockFilter === "not_blocked"
                ? "false"
                : undefined,
          admin_approved:
            approvalFilter === "pending"
              ? "false"
              : approvalFilter === "approved"
                ? "true"
                : undefined,
          referer: refererFilter || undefined,
        }),
      );
    } catch (err) {
      if (redirectIfUnauthorized(err, router)) return;
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setIsLoading(false);
    }
  }, [approvalFilter, blockFilter, debouncedSearch, refererFilter, router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onBlock(user: SystemUser) {
    const reason = await prompt({
      title: "Block user",
      message: `Provide a global block reason for ${user.username || user.email || user.id}.`,
      label: "Block reason",
      defaultValue: "Blocked in HAS",
      confirmLabel: "Block",
    });
    if (reason == null) return;
    setBusyId(user.id);
    try {
      await blockSystemUser(user.id, reason);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Block failed");
    } finally {
      setBusyId(null);
    }
  }

  async function onUnblock(user: SystemUser) {
    setBusyId(user.id);
    try {
      await unblockSystemUser(user.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unblock failed");
    } finally {
      setBusyId(null);
    }
  }

  async function onApprove(user: SystemUser) {
    setBusyId(user.id);
    try {
      await approveSystemUser(user.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusyId(null);
    }
  }

  async function onRejectRegistration(user: SystemUser) {
    const reason = await prompt({
      title: "Reject registration",
      message: `Reject registration for ${user.username || user.email || user.id}? They will not be able to sign in.`,
      label: "Rejection reason",
      defaultValue: "Registration rejected by administrator.",
      confirmLabel: "Reject",
    });
    if (reason == null) return;
    setBusyId(user.id);
    try {
      await rejectSystemUserRegistration(user.id, reason);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reject failed");
    } finally {
      setBusyId(null);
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
    return filtered;
  }, [allRows, organizationFilter, staffFilter, debouncedSearch, focusId]);

  return (
<PageGate
      loading={isLoading}
      hasData={rows.length > 0}
      variant="table"
      label="Loading users…"
    >
    <div className="space-y-3">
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

        <FilterSelect
          label="Approval"
          value={approvalFilter}
          onChange={(v) => setApprovalFilter(v as ApprovalFilter)}
        >
          <option value="all">All</option>
          <option value="pending">Pending approval</option>
          <option value="approved">Approved</option>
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
          label="Referer"
          value={refererFilter}
          onChange={setRefererFilter}
        >
          <option value="">All</option>
          <option value="none">Unset</option>
          {referers.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </FilterSelect>

        <div className="flex shrink-0 items-end gap-2 pb-0.5">
          {debouncedSearch || focusId ? (
            <Button size="sm" variant="secondary" onClick={clearDeepSearch}>
              Clear search
            </Button>
          ) : null}
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            Create user
          </Button>
        </div>
      </StickyToolbar>

      {error ? (
        <Alert variant="error">{error}</Alert>
      ) : null}

      <DataTable
        isLoading={isLoading}
        rows={rows}
        rowKey={(r) => r.id}
        onPaginationInfo={onPaginationInfo}
        emptyMessage="No users."
        columns={[
          {
            key: "user",
            header: "User",
            render: (row) => (
              <div className="flex items-center gap-3">
                <Avatar src={row.media_url} name={userLabel(row)} size="sm" />
                <div>
                  <Link
                    href={`/users/${row.id}`}
                    className="font-medium text-[var(--text)] hover:underline"
                  >
                    {userLabel(row)}
                  </Link>
                  <div className="text-xs text-[var(--text-muted)]">
                    {row.email || row.username}
                  </div>
                </div>
              </div>
            ),
          },
          {
            key: "organization",
            header: "Organization",
            render: (row) => row.organization_name || "—",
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
            key: "approval",
            header: "Approval",
            render: (row) =>
              row.admin_approved === false ? (
                <Badge tone="warning">Pending</Badge>
              ) : (
                <Badge tone="success">Approved</Badge>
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
            key: "type",
            header: "Type",
            render: (row) => row.user_type || "—",
          },
          {
            key: "created_by",
            header: "Created by",
            render: (row) => staffCreatorLabel(row) ?? "—",
          },
          {
            key: "otp",
            header: "OTP",
            render: (row) => {
              if (!row.otp) return "—";
              const expired =
                row.otp_expires_at && new Date(row.otp_expires_at) < new Date();
              return (
                <span
                  className={`font-mono text-xs ${expired ? "text-[var(--text-muted)] line-through" : ""}`}
                  title={
                    row.otp_expires_at
                      ? `Expires ${new Date(row.otp_expires_at).toLocaleString()}`
                      : undefined
                  }
                >
                  {row.otp}
                </span>
              );
            },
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
            key: "actions",
            header: "",
            className: "text-right w-12",
            render: (row) => (
              <RowActionsMenu
                label={`Actions for ${row.email || row.username || row.id}`}
                items={[
                  {
                    id: "view",
                    label: "View details",
                    onClick: () => router.push(`/users/${row.id}`),
                  },
                  {
                    id: "edit",
                    label: "Edit",
                    onClick: () => router.push(`/users/${row.id}?edit=1`),
                  },
                  row.is_block
                    ? {
                        id: "unblock",
                        label: "Unblock",
                        disabled: busyId === row.id,
                        onClick: () => void onUnblock(row),
                      }
                    : {
                        id: "block",
                        label: "Block",
                        disabled: busyId === row.id,
                        onClick: () => void onBlock(row),
                      },
                  ...(row.admin_approved === false
                    ? [
                        {
                          id: "approve",
                          label: "Approve registration",
                          disabled: busyId === row.id,
                          onClick: () => void onApprove(row),
                        },
                        {
                          id: "reject",
                          label: "Reject registration",
                          disabled: busyId === row.id,
                          onClick: () => void onRejectRegistration(row),
                        },
                      ]
                    : []),
                ]}
              />
            ),
          },
        ]}
      />

      <ModalShell
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        ariaLabel="Create user"
      >
        <div className="border-b border-[var(--border)] px-5 py-4">
          <h2 className="text-lg font-bold text-[var(--text)]">Create user</h2>
        </div>
        <div className="px-5 py-4">
          <StaffUserCreateForm
            onCreated={() => {
              setCreateOpen(false);
              void load();
            }}
          />
        </div>
      </ModalShell>
    </div>
    </PageGate>
  );
}
