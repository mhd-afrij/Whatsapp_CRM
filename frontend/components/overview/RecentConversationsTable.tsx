"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  MessageSquare,
  MoreHorizontal,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  ConversationRow,
  ConversationStatus,
} from "@/lib/overview-dashboard-data";

type SortColumn =
  | "contact"
  | "stage"
  | "assignee"
  | "lastMessageAt"
  | "responseTimeSec";

interface SortRule {
  column: SortColumn;
  direction: "asc" | "desc";
}

function formatResponseTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

function formatRelativeTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: ConversationStatus }) {
  if (status === "Resolved") {
    return (
      <Badge variant="good">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Resolved
      </Badge>
    );
  }
  if (status === "Waiting") {
    return (
      <Badge variant="warning">
        <Clock className="size-3" aria-hidden="true" />
        Waiting
      </Badge>
    );
  }
  if (status === "Overdue") {
    return (
      <Badge variant="critical">
        <AlertCircle className="size-3" aria-hidden="true" />
        Overdue
      </Badge>
    );
  }
  return (
    <Badge className="border-[#00D6A0]/30 bg-[#00D6A0]/10 text-[#00D6A0]">
      <MessageSquare className="size-3" aria-hidden="true" />
      Open
    </Badge>
  );
}

export function RecentConversationsTable({
  initialRows,
  globalSearch = "",
}: {
  initialRows: ConversationRow[];
  globalSearch?: string;
}) {
  const router = useRouter();
  const [rows, setRows] = React.useState<ConversationRow[]>(initialRows);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("All");
  const [sortRules, setSortRules] = React.useState<SortRule[]>([
    { column: "lastMessageAt", direction: "desc" },
  ]);
  const [page, setPage] = React.useState(1);
  const pageSize = 4;

  const effectiveQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = React.useMemo(() => {
    return rows.filter((row) => {
      if (statusFilter !== "All" && row.status !== statusFilter) {
        return false;
      }
      if (!effectiveQuery) return true;
      return (
        row.contact.toLowerCase().includes(effectiveQuery) ||
        row.phone.toLowerCase().includes(effectiveQuery) ||
        row.stage.toLowerCase().includes(effectiveQuery) ||
        row.assignee.toLowerCase().includes(effectiveQuery)
      );
    });
  }, [rows, statusFilter, effectiveQuery]);

  const sorted = React.useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      for (const rule of sortRules) {
        let cmp = 0;
        if (rule.column === "responseTimeSec") {
          cmp = a.responseTimeSec - b.responseTimeSec;
        } else {
          cmp = String(a[rule.column]).localeCompare(String(b[rule.column]));
        }
        if (cmp !== 0) {
          return rule.direction === "asc" ? cmp : -cmp;
        }
      }
      return 0;
    });
    return copy;
  }, [filtered, sortRules]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (
    column: SortColumn,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    const multi = event.shiftKey;
    setSortRules((prev) => {
      const existing = prev.find((r) => r.column === column);
      const nextDir: "asc" | "desc" =
        existing?.direction === "asc" ? "desc" : "asc";
      if (!multi) {
        return [{ column, direction: nextDir }];
      }
      if (existing) {
        return prev.map((r) =>
          r.column === column ? { ...r, direction: nextDir } : r,
        );
      }
      return [...prev, { column, direction: nextDir }];
    });
  };

  const renderSortIcon = (column: SortColumn) => {
    const rule = sortRules.find((r) => r.column === column);
    if (!rule) return <ArrowUpDown className="size-3 text-[#8996A8]" />;
    return rule.direction === "asc" ? (
      <ArrowUp className="size-3 text-[#00D6A0]" />
    ) : (
      <ArrowDown className="size-3 text-[#00D6A0]" />
    );
  };

  const markResolved = (id: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, status: "Resolved" } : row,
      ),
    );
  };

  return (
    <Card className="border-white/[0.08] bg-[#111923] text-[#F1F5F9] shadow-none">
      <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <CardTitle className="text-[#F1F5F9]">Recent conversations</CardTitle>
          <CardDescription className="text-[#8996A8]">
            Active WhatsApp threads across assigned agents. Hold Shift + click
            headers for multi-column sort.
          </CardDescription>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#8996A8]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Filter recent conversations"
              placeholder="Filter contact, stage, agent..."
              className="border-white/[0.08] bg-[#0B111A] pl-8 text-xs text-[#F1F5F9] placeholder:text-[#8996A8] focus-visible:ring-[#00D6A0]"
            />
          </div>

          <Tabs
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
          >
            <TabsList className="border-white/[0.08] bg-[#0B111A]">
              {["All", "Open", "Waiting", "Resolved"].map((tab) => (
                <TabsTrigger
                  key={tab}
                  value={tab}
                  className="text-[#8996A8] data-[state=active]:bg-[#182330] data-[state=active]:text-[#00D6A0] focus-visible:ring-[#00D6A0]"
                >
                  {tab}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="rounded-[10px] border border-white/[0.08]">
          <Table>
            <TableHeader className="border-white/[0.08]">
              <TableRow className="border-white/[0.08] hover:bg-transparent">
                {(
                  [
                    { col: "contact", label: "Contact" },
                    { col: "stage", label: "Stage" },
                    { col: "assignee", label: "Assignee" },
                    { col: "lastMessageAt", label: "Last message" },
                    { col: "responseTimeSec", label: "Response time" },
                  ] as const
                ).map(({ col, label }) => (
                  <TableHead key={col}>
                    <button
                      type="button"
                      onClick={(e) => toggleSort(col, e)}
                      className="inline-flex items-center gap-1 rounded font-medium text-[#8996A8] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
                    >
                      {label}
                      {renderSortIcon(col)}
                    </button>
                  </TableHead>
                ))}
                <TableHead className="text-[#8996A8]">Status</TableHead>
                <TableHead className="w-10 text-right text-[#8996A8]">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {paged.length === 0 ? (
                <TableRow className="border-white/[0.06] hover:bg-transparent">
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-xs text-[#8996A8]"
                  >
                    No conversations match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((row) => (
                  <TableRow
                    key={row.id}
                    className="border-white/[0.06] hover:bg-[#182330]/60"
                  >
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => router.push("/inbox")}
                        className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
                      >
                        <div className="font-medium text-[#F1F5F9] hover:text-[#00D6A0]">
                          {row.contact}
                        </div>
                        <div className="text-xs text-[#8996A8] tabular-nums">
                          {row.phone}
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[#E2E8F0]">
                      {row.stage}
                    </TableCell>
                    <TableCell className="text-xs text-[#E2E8F0]">
                      {row.assignee}
                    </TableCell>
                    <TableCell className="text-xs text-[#8996A8] tabular-nums">
                      {formatRelativeTime(row.lastMessageAt)}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[#F1F5F9] tabular-nums">
                      {formatResponseTime(row.responseTimeSec)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          aria-label={`Actions for ${row.contact}`}
                          className="inline-flex size-7 items-center justify-center rounded-lg text-[#8996A8] hover:bg-[#182330] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
                        >
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="border-white/[0.08] bg-[#111923] text-[#F1F5F9]"
                        >
                          <DropdownMenuItem
                            onClick={() => router.push("/inbox")}
                            className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                          >
                            Open chat
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => router.push("/inbox")}
                            className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                          >
                            Assign
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => router.push("/tasks")}
                            className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                          >
                            Add follow-up
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => markResolved(row.id)}
                            className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                          >
                            Mark resolved
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8996A8]">
          <span className="tabular-nums">
            Showing {paged.length} of {sorted.length} conversations
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] hover:bg-[#182330] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
            >
              Previous
            </button>
            <span className="px-2 tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] hover:bg-[#182330] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
            >
              Next
            </button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
