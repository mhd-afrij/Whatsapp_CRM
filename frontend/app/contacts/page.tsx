"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { CrmContact } from "@whatsapp-crm/shared";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Trash2,
  TrendingUp,
  UserPlus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PhoneNumberInput } from "@/components/ui/PhoneNumberInput";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function ContactsPage() {
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("all");
  const [agentFilter, setAgentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState<string>("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPhoneError, setNewPhoneError] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [newCompany, setNewCompany] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ items?: CrmContact[]; data?: CrmContact[] }>("/api/v1/contacts")
      .then((res) => {
        if (!active) return;
        const list = res.items ?? res.data ?? [];
        setContacts(list);
        if (list[0]) setSelectedId(list[0].id);
      })
      .catch(() => {
        // Keep empty list when unauthenticated or offline
      });
    return () => {
      active = false;
    };
  }, []);

  const allTags = useMemo(
    () => Array.from(new Set(contacts.flatMap((c) => c.tags))).sort(),
    [contacts],
  );
  const allAgents = useMemo(
    () => Array.from(new Set(contacts.map((c) => c.agent))).sort(),
    [contacts],
  );

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      if (tagFilter !== "all" && !c.tags.includes(tagFilter)) return false;
      if (agentFilter !== "all" && c.agent !== agentFilter) return false;
      if (statusFilter !== "all" && c.leadStatus !== statusFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [contacts, tagFilter, agentFilter, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const pagedContacts = filteredContacts.slice(
    (safePage - 1) * rowsPerPage,
    safePage * rowsPerPage,
  );

  const selectedContact =
    contacts.find((c) => c.id === selectedId) ?? contacts[0];

  async function handleCreateContact(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim() || newPhoneError) return;
    const res = await apiRequest<{ item?: CrmContact; data?: CrmContact }>(
      "/api/v1/contacts",
      {
        method: "POST",
        body: JSON.stringify({
          name: newName,
          phone: newPhone,
          email: newEmail,
          company: newCompany,
        }),
      },
    );
    const created = res.item ?? res.data;
    if (created) {
      setContacts((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [created, ...prev],
      );
      setSelectedId(created.id);
    }
    setNewName("");
    setNewPhone("");
    setNewEmail("");
    setNewCompany("");
    setModalOpen(false);
  }

  async function handleDeleteContact(id: string) {
    await apiRequest(`/api/v1/contacts/${id}`, { method: "DELETE" });
    setContacts((prev) => prev.filter((c) => c.id !== id));
    setDrawerOpen(false);
  }

  return (
    <AppShell
      searchPlaceholder="Search contacts, phone, or tags..."
      searchValue={searchQuery}
      onSearchChange={(val) => {
        setSearchQuery(val);
        setPage(1);
      }}
    >
      <div className="flex flex-col gap-6 min-w-0">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="text-[26px] leading-8 font-bold text-[#EAF0F6] tracking-tight">
              Contacts
            </h1>
            <span className="bg-[#16202A] text-[#93A1B0] px-2.5 py-0.5 rounded-full text-[12px] font-medium">
              {contacts.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 bg-[#1FD19A] hover:bg-[#19b887] text-[#04241A] rounded-xl text-[13px] font-semibold flex items-center gap-2 transition cursor-pointer self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Contact</span>
          </button>
        </div>

        {/* Smooth Unified Summary Strip (no boxy card borders) */}
        <div className="bg-[#111820] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
          <div className="p-4 sm:p-5">
            <div className="text-[12px] text-[#93A1B0]">Total Contacts</div>
            <div className="text-[24px] leading-8 font-bold text-[#EAF0F6] mt-1 tabular-nums">
              {contacts.length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] text-[#93A1B0]">Active Leads</div>
            <div className="text-[24px] leading-8 font-bold text-[#EAF0F6] mt-1 tabular-nums">
              {contacts.filter((c) => c.leadStatus !== "New Lead").length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] text-[#93A1B0]">VIP Customers</div>
            <div className="text-[24px] leading-8 font-bold text-[#1FD19A] mt-1 tabular-nums">
              {contacts.filter((c) => c.tags.includes("VIP Lead")).length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] text-[#93A1B0]">Unassigned</div>
            <div className="text-[24px] leading-8 font-bold text-[#F5A524] mt-1 tabular-nums">
              {contacts.filter((c) => c.agent === "Unassigned").length}
            </div>
          </div>
        </div>

        {/* Smooth Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by tag"
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-[#111820] hover:bg-[#16202A] rounded-xl text-[12px] text-[#EAF0F6] focus:outline-none focus:ring-1 focus:ring-[#1FD19A] transition cursor-pointer"
          >
            <option value="all">Tags: All</option>
            {allTags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assigned agent"
            value={agentFilter}
            onChange={(e) => {
              setAgentFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-[#111820] hover:bg-[#16202A] rounded-xl text-[12px] text-[#EAF0F6] focus:outline-none focus:ring-1 focus:ring-[#1FD19A] transition cursor-pointer"
          >
            <option value="all">Assigned Agent: All</option>
            {allAgents.map((agent) => (
              <option key={agent} value={agent}>
                {agent}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by lead status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-[#111820] hover:bg-[#16202A] rounded-xl text-[12px] text-[#EAF0F6] focus:outline-none focus:ring-1 focus:ring-[#1FD19A] transition cursor-pointer"
          >
            <option value="all">Lead Status: All</option>
            <option value="Qualified">Qualified</option>
            <option value="Contacted">Contacted</option>
            <option value="Negotiation">Negotiation</option>
            <option value="New Lead">New Lead</option>
          </select>

          {(tagFilter !== "all" ||
            agentFilter !== "all" ||
            statusFilter !== "all" ||
            searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setTagFilter("all");
                setAgentFilter("all");
                setStatusFilter("all");
                setSearchQuery("");
                setPage(1);
              }}
              className="text-[#1FD19A] text-[12px] font-medium hover:underline ms-auto cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Smooth Data Table */}
        <div className="bg-[#111820] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="bg-[#0E151C] text-[12px] font-medium text-[#93A1B0]">
                  <th className="py-3.5 px-4 text-start">Customer</th>
                  <th className="py-3.5 px-4 text-start">Phone</th>
                  <th className="py-3.5 px-4 text-start">Email</th>
                  <th className="py-3.5 px-4 text-start">Tags</th>
                  <th className="py-3.5 px-4 text-start">Assigned</th>
                  <th className="py-3.5 px-4 text-start">Stage</th>
                  <th className="py-3.5 px-4 text-end">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-[13px]">
                {pagedContacts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-[#93A1B0]"
                    >
                      {contacts.length === 0
                        ? "No contacts yet. Add your first contact to get started."
                        : "No contacts match your current filters."}
                    </td>
                  </tr>
                ) : (
                  pagedContacts.map((contact) => {
                    const isSelected =
                      drawerOpen &&
                      selectedContact &&
                      contact.id === selectedContact.id;
                    return (
                      <tr
                        key={contact.id}
                        onClick={() => {
                          setSelectedId(contact.id);
                          setDrawerOpen(true);
                        }}
                        className={cn(
                          "cursor-pointer transition-colors",
                          isSelected
                            ? "bg-[#16202A]"
                            : "hover:bg-[#16202A]/60",
                        )}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-[#1FD19A]/15 text-[#1FD19A] font-semibold text-xs flex items-center justify-center shrink-0">
                              {contact.initials}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[#EAF0F6] font-medium truncate">
                                {contact.name}
                              </p>
                              {contact.company && (
                                <p className="text-[11px] text-[#93A1B0] truncate">
                                  {contact.company}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[#93A1B0] whitespace-nowrap">
                          {contact.phone}
                        </td>
                        <td className="py-3.5 px-4 text-[#93A1B0] truncate max-w-[200px]">
                          {contact.email || "—"}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {contact.tags.map((tag) => (
                              <span
                                key={tag}
                                className={cn(
                                  "px-2 py-0.5 rounded-md text-[11px] font-medium",
                                  tag === "VIP Lead"
                                    ? "bg-[#1FD19A]/15 text-[#1FD19A]"
                                    : "bg-[#16202A] text-[#93A1B0]",
                                )}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-[#16202A] flex items-center justify-center text-[10px] font-semibold text-[#93A1B0] shrink-0">
                              {contact.agentInitials}
                            </span>
                            <span
                              className={cn(
                                "text-[12px] whitespace-nowrap",
                                contact.agent === "Unassigned"
                                  ? "text-[#F5A524]"
                                  : "text-[#EAF0F6]",
                              )}
                            >
                              {contact.agent}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap",
                              contact.leadStatus === "Qualified" ||
                                contact.leadStatus === "Negotiation"
                                ? "bg-[#1FD19A]/15 text-[#1FD19A]"
                                : contact.leadStatus === "New Lead"
                                  ? "bg-[#F5A524]/15 text-[#F5A524]"
                                  : "bg-[#16202A] text-[#93A1B0]",
                            )}
                          >
                            {contact.leadStatus}
                          </span>
                        </td>
                        <td
                          className="py-3.5 px-4 text-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label={`Delete ${contact.name}`}
                            onClick={() => void handleDeleteContact(contact.id)}
                            className="p-1.5 rounded-lg text-[#93A1B0] hover:text-[#FF8A8F] hover:bg-[#16202A] transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#93A1B0] bg-[#0E151C]">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                aria-label="Rows per page"
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="bg-[#111820] rounded-lg px-2 py-1 text-[12px] text-[#EAF0F6]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
            <div>
              Showing {filteredContacts.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
              {Math.min(safePage * rowsPerPage, filteredContacts.length)} of{" "}
              {filteredContacts.length}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="p-1.5 rounded-lg bg-[#111820] text-[#EAF0F6] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 rounded-lg bg-[#1FD19A] text-[#04241A] font-semibold">
                {safePage}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="p-1.5 rounded-lg bg-[#111820] text-[#EAF0F6] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Smooth Slide-over Customer Profile Drawer */}
      {drawerOpen && selectedContact && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#111820] h-full flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 flex items-center justify-between bg-[#0E151C]">
              <div className="text-[15px] font-semibold text-[#EAF0F6]">
                Customer Profile
              </div>
              <button
                type="button"
                aria-label="Close customer profile"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#16202A] text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              <div className="flex flex-col items-center text-center pb-5 border-b border-white/[0.06]">
                <div className="w-16 h-16 rounded-full bg-[#1FD19A]/15 text-[#1FD19A] font-bold text-lg flex items-center justify-center mb-3">
                  {selectedContact.initials}
                </div>
                <h2 className="text-[18px] font-bold text-[#EAF0F6]">
                  {selectedContact.name}
                </h2>
                <p className="text-[13px] text-[#93A1B0]">
                  {selectedContact.role}
                </p>
                <div className="flex flex-wrap justify-center gap-1.5 mt-3">
                  {selectedContact.tags.map((tag) => (
                    <span
                      key={tag}
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-[11px] font-medium",
                        tag === "VIP Lead"
                          ? "bg-[#1FD19A]/15 text-[#1FD19A]"
                          : "bg-[#16202A] text-[#93A1B0]",
                      )}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Link
                  href="/inbox"
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#0E151C] hover:bg-[#16202A] text-[12px] text-[#EAF0F6] gap-1 transition"
                >
                  <Pencil className="w-4 h-4 text-[#1FD19A]" />
                  <span>Edit in Inbox</span>
                </Link>
                <Link
                  href="/tasks"
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#0E151C] hover:bg-[#16202A] text-[12px] text-[#EAF0F6] gap-1 transition"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#1FD19A]" />
                  <span>Task</span>
                </Link>
                <Link
                  href="/pipeline"
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#0E151C] hover:bg-[#16202A] text-[12px] text-[#EAF0F6] gap-1 transition"
                >
                  <TrendingUp className="w-4 h-4 text-[#1FD19A]" />
                  <span>Lead</span>
                </Link>
              </div>

              <div className="space-y-3 pb-5 border-b border-white/[0.06]">
                <div className="text-[12px] text-[#93A1B0] font-semibold">
                  Contact Information
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#93A1B0] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> Phone
                  </span>
                  <span className="font-medium text-[#1FD19A]">
                    {selectedContact.phone}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#93A1B0] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> Email
                  </span>
                  <span className="font-medium text-[#EAF0F6]">
                    {selectedContact.email || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#93A1B0] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> WhatsApp ID
                  </span>
                  <span className="font-medium text-[#EAF0F6]">
                    {selectedContact.whatsappId}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#93A1B0] flex items-center gap-1.5">
                    <BadgeCheck className="w-3.5 h-3.5" /> Assigned
                  </span>
                  <span className="font-medium text-[#EAF0F6]">
                    {selectedContact.agent}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-[12px] text-[#93A1B0] font-semibold">
                  Details
                </div>
                <div className="grid grid-cols-2 gap-3 text-[13px] bg-[#0E151C] p-3.5 rounded-xl">
                  <div>
                    <div className="text-[11px] text-[#93A1B0]">Company Size</div>
                    <div className="font-medium text-[#EAF0F6] mt-0.5">
                      {selectedContact.companySize || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#93A1B0]">Contract Value</div>
                    <div className="font-medium text-[#1FD19A] mt-0.5">
                      {selectedContact.contractValue || "—"}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-4 bg-[#0E151C] flex items-center justify-between">
              <button
                type="button"
                onClick={() => void handleDeleteContact(selectedContact.id)}
                className="text-[#FF8A8F] text-[12px] font-medium hover:underline cursor-pointer"
              >
                Delete Contact
              </button>
              <Link
                href="/inbox"
                className="px-4 py-2 bg-[#1FD19A] hover:bg-[#19b887] text-[#04241A] rounded-xl text-[12px] font-semibold transition"
              >
                Open Chat
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Add Contact Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#111820] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-[#EAF0F6]">
                Add Contact
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#93A1B0] hover:bg-[#16202A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateContact} className="space-y-3">
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3.5 py-2.5 bg-[#0A0F14] rounded-xl text-[13px] text-[#EAF0F6] placeholder:text-[#93A1B0] focus:outline-none focus:ring-1 focus:ring-[#1FD19A]"
              />
              <PhoneNumberInput
                required
                value={newPhone}
                onChange={setNewPhone}
                onValidationChange={(_valid, err) => setNewPhoneError(err)}
                aria-label="WhatsApp Phone"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Work Email"
                className="w-full px-3.5 py-2.5 bg-[#0A0F14] rounded-xl text-[13px] text-[#EAF0F6] placeholder:text-[#93A1B0] focus:outline-none focus:ring-1 focus:ring-[#1FD19A]"
              />
              <input
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="Company"
                className="w-full px-3.5 py-2.5 bg-[#0A0F14] rounded-xl text-[13px] text-[#EAF0F6] placeholder:text-[#93A1B0] focus:outline-none focus:ring-1 focus:ring-[#1FD19A]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#16202A] text-[#EAF0F6] text-[13px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1FD19A] hover:bg-[#19b887] text-[#04241A] rounded-xl text-[13px] font-semibold cursor-pointer"
                >
                  Save Contact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
