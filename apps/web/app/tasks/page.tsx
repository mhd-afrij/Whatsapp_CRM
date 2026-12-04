"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { CrmTask } from "@whatsapp-crm/shared";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  List,
  MessageSquare,
  MoreVertical,
  Plus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

const TASK_TABS = [
  "All Tasks (24)",
  "My Tasks (8)",
  "Upcoming (12)",
  "Overdue (3)",
  "Completed (45)",
];

const CALENDAR_DAYS = [
  { day: 25, muted: true },
  { day: 26, muted: true },
  { day: 27, muted: true },
  { day: 28, muted: true },
  { day: 29, muted: true },
  { day: 30, muted: false },
  { day: 1, muted: false },
  { day: 2, muted: false },
  { day: 3, muted: false },
  { day: 4, muted: false },
  { day: 5, muted: false },
  { day: 6, muted: false },
  { day: 7, muted: false },
  { day: 8, muted: false },
  { day: 9, muted: false },
  { day: 10, muted: false },
  { day: 11, muted: false },
  { day: 12, muted: false },
  { day: 13, muted: false },
  { day: 14, muted: false },
  { day: 15, muted: false },
  { day: 16, muted: false },
  { day: 17, muted: false },
  { day: 18, muted: false },
  { day: 19, muted: false },
  { day: 20, muted: false },
  { day: 21, muted: false },
  { day: 22, muted: false },
  { day: 23, muted: false },
  { day: 24, muted: false },
  {
    day: 25,
    muted: false,
    event: { label: "Follow up API demo", tone: "warning" as const },
  },
  {
    day: 26,
    muted: false,
    event: { label: "Send contract PDF", tone: "danger" as const },
  },
  { day: 27, muted: false },
  {
    day: 28,
    muted: false,
    event: { label: "Q3 Review Call", tone: "info" as const },
  },
  { day: 29, muted: false },
];

export default function TasksPage() {
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [activeTab, setActiveTab] = useState(TASK_TABS[0]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [filterText, setFilterText] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("Priority: All");
  const [modalOpen, setModalOpen] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newCustomer, setNewCustomer] = useState("");
  const [newPriority, setNewPriority] = useState<CrmTask["priority"]>("Medium");

  useEffect(() => {
    let active = true;
    apiRequest<{ items: CrmTask[] }>("/api/v1/tasks")
      .then((res) => {
        if (active) setTasks(res.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function toggleComplete(task: CrmTask) {
    const nextCompleted = !task.completed;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id ? { ...t, completed: nextCompleted } : t,
      ),
    );
    await apiRequest(`/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      body: JSON.stringify({ completed: nextCompleted }),
    });
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newCustomer.trim()) return;
    const res = await apiRequest<{ item: CrmTask }>("/api/v1/tasks", {
      method: "POST",
      body: JSON.stringify({
        title: newTitle,
        customer: newCustomer,
        priority: newPriority,
      }),
    });
    setTasks((prev) => [res.item, ...prev]);
    setNewTitle("");
    setNewCustomer("");
    setModalOpen(false);
  }

  const visibleTasks = tasks.filter((t) => {
    const q = filterText.trim().toLowerCase();
    const matchesText =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.customer.toLowerCase().includes(q) ||
      t.relatedLead.toLowerCase().includes(q);
    const matchesPriority =
      priorityFilter === "Priority: All" || t.priority === priorityFilter;
    return matchesText && matchesPriority;
  });

  return (
    <AppShell searchPlaceholder="Search tasks, leads, customers...">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[28px] leading-9 font-semibold text-on-surface">
            Tasks &amp; Calendar
          </h1>
          <p className="text-[14px] leading-5 text-secondary-text">
            Manage your operational follow-ups, synchronized WhatsApp chats, and
            schedule milestones.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="bg-surface border border-border rounded-lg p-1 flex items-center">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "px-3 py-1.5 rounded text-[14px] font-medium transition-all flex items-center gap-1.5",
                viewMode === "list"
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface",
              )}
            >
              <List className="w-4 h-4" />
              <span>List View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={cn(
                "px-3 py-1.5 rounded text-[14px] font-medium transition-all flex items-center gap-1.5",
                viewMode === "calendar"
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface",
              )}
            >
              <CalendarIcon className="w-4 h-4" />
              <span>Calendar View</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="bg-primary text-on-primary px-4 py-2 rounded-lg text-[14px] font-medium flex items-center gap-2 hover:bg-primary-hover transition-all duration-200"
          >
            <Plus className="w-4 h-4" />
            <span>Create Task</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-border mb-6 overflow-x-auto pb-2">
        {TASK_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-4 py-2 border-b-2 text-[16px] leading-6 font-semibold whitespace-nowrap transition-colors",
              activeTab === tab
                ? "border-primary text-primary"
                : "border-transparent text-on-surface-variant hover:text-on-surface",
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {viewMode === "list" ? (
        <div className="space-y-4">
          <div className="bg-surface p-4 rounded-xl border border-border flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-[240px]">
              <Filter className="w-4 h-4 text-outline shrink-0" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter tasks by title, customer or lead..."
                className="w-full bg-surface-container-low border border-border rounded-lg px-3 py-1.5 text-[14px] text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div className="flex items-center gap-3">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="bg-surface-container-low border border-border rounded-lg px-3 py-1.5 text-[14px] text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option>Priority: All</option>
                <option>Urgent</option>
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
              <select className="bg-surface-container-low border border-border rounded-lg px-3 py-1.5 text-[14px] text-on-surface focus:outline-none focus:ring-1 focus:ring-primary">
                <option>Assignee: All Agents</option>
                <option>Sarah Jenkins</option>
                <option>David Ross</option>
                <option>Elena Vance</option>
              </select>
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border text-[12px] text-secondary-text uppercase tracking-wider">
                    <th className="p-4 font-medium w-12 text-center">
                      <input
                        type="checkbox"
                        aria-label="Select all tasks"
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                    </th>
                    <th className="p-4 font-medium">Task Title</th>
                    <th className="p-4 font-medium">Customer</th>
                    <th className="p-4 font-medium">Related Lead</th>
                    <th className="p-4 font-medium">Assigned Agent</th>
                    <th className="p-4 font-medium">Due Date</th>
                    <th className="p-4 font-medium">Priority</th>
                    <th className="p-4 font-medium text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[12px]">
                  {visibleTasks.map((task) => (
                    <tr
                      key={task.id}
                      className="hover:bg-surface-container-low transition-colors"
                    >
                      <td className="p-4 text-center">
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={() => void toggleComplete(task)}
                          aria-label={`Mark ${task.title} complete`}
                          className="rounded border-border text-primary focus:ring-primary"
                        />
                      </td>
                      <td className="p-4">
                        <div
                          className={cn(
                            "font-medium text-on-surface text-[14px]",
                            task.completed && "line-through text-secondary-text",
                          )}
                        >
                          {task.title}
                        </div>
                        <div className="text-secondary-text text-[13px]">
                          {task.description}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-secondary-container flex items-center justify-center text-on-secondary-container font-bold text-[11px] shrink-0">
                            {task.customerInitials}
                          </div>
                          <span>{task.customer}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="bg-surface-container px-2.5 py-1 rounded-full text-on-surface-variant font-medium text-[12px] whitespace-nowrap">
                          {task.relatedLead}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          <span className="w-6 h-6 rounded-full bg-primary/15 text-primary font-bold text-[10px] flex items-center justify-center shrink-0">
                            {task.agentInitials}
                          </span>
                          <span className="whitespace-nowrap">{task.agent}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span
                          className={cn(
                            "font-medium flex items-center gap-1 whitespace-nowrap",
                            task.dueTone === "danger" && "text-danger",
                            task.dueTone === "warning" && "text-warning",
                            task.dueTone === "normal" && "text-secondary-text",
                          )}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {task.dueDate}
                        </span>
                      </td>
                      <td className="p-4">
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-full font-medium text-[12px] inline-block",
                            task.priority === "Urgent" &&
                              "bg-danger/10 text-danger",
                            task.priority === "High" &&
                              "bg-warning/10 text-warning",
                            task.priority === "Medium" &&
                              "bg-info/10 text-info",
                            task.priority === "Low" &&
                              "bg-success/10 text-success",
                          )}
                        >
                          {task.priority}
                        </span>
                      </td>
                      <td className="p-4 text-end">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleComplete(task)}
                            className="p-1.5 rounded hover:bg-surface-container text-secondary-text hover:text-on-surface"
                            title="Mark Complete"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <Link
                            href="/inbox"
                            className="p-1.5 rounded hover:bg-surface-container text-secondary-text hover:text-on-surface"
                            title="Open Chat"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            className="p-1.5 rounded hover:bg-surface-container text-secondary-text hover:text-on-surface"
                            title="More options"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-surface p-4 rounded-xl border border-border flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h2 className="text-[20px] leading-7 font-semibold text-on-surface">
                October 2023
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  className="p-1.5 rounded-lg border border-border hover:bg-surface-container text-on-surface-variant"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-lg border border-border hover:bg-surface-container text-[14px] font-medium"
                >
                  Today
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  className="p-1.5 rounded-lg border border-border hover:bg-surface-container text-on-surface-variant"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-border overflow-hidden">
            <div className="grid grid-cols-7 border-b border-border bg-surface-container-low text-center text-[12px] font-medium text-secondary-text py-2.5">
              <div>Mon</div>
              <div>Tue</div>
              <div>Wed</div>
              <div>Thu</div>
              <div>Fri</div>
              <div>Sat</div>
              <div>Sun</div>
            </div>
            <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-border text-[12px]">
              {CALENDAR_DAYS.map((cell, idx) => (
                <div
                  key={`${cell.day}-${idx}`}
                  className={cn(
                    "min-h-[110px] p-2",
                    cell.muted
                      ? "bg-surface-bright text-secondary-text"
                      : "bg-surface text-on-surface",
                  )}
                >
                  <span className="font-medium text-secondary-text">
                    {cell.day}
                  </span>
                  {cell.event && (
                    <div
                      className={cn(
                        "mt-1 text-[12px] px-2 py-1 rounded truncate font-medium",
                        cell.event.tone === "warning" &&
                          "bg-warning/10 text-warning",
                        cell.event.tone === "danger" &&
                          "bg-danger/10 text-danger",
                        cell.event.tone === "info" && "bg-info/10 text-info",
                      )}
                    >
                      {cell.event.label}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl max-w-md w-full p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-on-surface">
                Create Task
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Task Title"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <input
                required
                value={newCustomer}
                onChange={(e) => setNewCustomer(e.target.value)}
                placeholder="Customer Name"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <select
                value={newPriority}
                onChange={(e) =>
                  setNewPriority(e.target.value as CrmTask["priority"])
                }
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              >
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-border rounded-lg text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white rounded-lg text-[13px] font-medium hover:bg-primary-hover"
                >
                  Save Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
