"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { CrmContact } from "@whatsapp-crm/shared";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Mail,
  MessageSquare,
  MoreVertical,
  Pencil,
  Phone,
  TrendingUp,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function ContactsPage() {
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCompany, setNewCompany] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ items: CrmContact[] }>("/api/v1/contacts")
      .then((res) => {
        if (!active) return;
        setContacts(res.items);
        if (res.items.length > 0) {
          setSelectedId((prev) => prev || res.items[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filteredContacts = contacts.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const selectedContact =
    contacts.find((c) => c.id === selectedId) ?? contacts[0];

  async function handleCreateContact(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;
    const res = await apiRequest<{ item: CrmContact }>("/api/v1/contacts", {
      method: "POST",
      body: JSON.stringify({
        name: newName,
        phone: newPhone,
        email: newEmail,
        company: newCompany,
      }),
    });
    setContacts((prev) => [res.item, ...prev]);
    setSelectedId(res.item.id);
    setNewName("");
    setNewPhone("");
    setNewEmail("");
    setNewCompany("");
    setModalOpen(false);
  }

  async function handleDeleteContact(id: string) {
    await apiRequest(`/api/v1/contacts/${id}`, { method: "DELETE" });
    setContacts((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? "");
      }
      return next;
    });
  }

  return (
    <AppShell
      searchPlaceholder="Search contacts, phone, or tags..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <div className="flex gap-6 items-start">
        <div className="flex-1 flex flex-col gap-6 min-w-0">
          {/* Page Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h1 className="text-[28px] leading-9 font-bold text-on-background">
                Contacts
              </h1>
              <span className="bg-secondary-container text-on-secondary-container px-2.5 py-0.5 rounded-full text-[12px] font-medium">
                {contacts.length} contacts
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="px-3 py-2 bg-surface border border-border rounded-lg text-[12px] font-medium text-on-surface hover:bg-surface-container flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="px-4 py-2 bg-primary text-on-primary rounded-lg text-[12px] font-medium hover:bg-primary-hover flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Contact</span>
              </button>
            </div>
          </div>

          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-surface p-4 rounded-xl border border-border flex flex-col gap-1">
              <div className="text-[12px] font-medium text-on-surface-variant">
                Total Contacts
              </div>
              <div className="text-[20px] leading-7 font-bold">
                {contacts.length}
              </div>
              <div className="text-on-surface-variant text-[12px]">
                All workspace contacts
              </div>
            </div>
            <div className="bg-surface p-4 rounded-xl border border-border flex flex-col gap-1">
              <div className="text-[12px] font-medium text-on-surface-variant">
                Active Leads
              </div>
              <div className="text-[20px] leading-7 font-bold">
                {contacts.filter((c) => c.leadStatus !== "New Lead").length}
              </div>
              <div className="text-on-surface-variant text-[12px]">
                In pipeline stages
              </div>
            </div>
            <div className="bg-surface p-4 rounded-xl border border-border flex flex-col gap-1">
              <div className="text-[12px] font-medium text-on-surface-variant">
                VIP Customers
              </div>
              <div className="text-[20px] leading-7 font-bold">
                {contacts.filter((c) => c.tags.includes("VIP Lead")).length}
              </div>
              <div className="text-info text-[12px]">High value tier</div>
            </div>
            <div className="bg-surface p-4 rounded-xl border border-border flex flex-col gap-1">
              <div className="text-[12px] font-medium text-on-surface-variant">
                Unassigned
              </div>
              <div className="text-[20px] leading-7 font-bold text-warning">
                {contacts.filter((c) => c.agent === "Unassigned").length}
              </div>
              <div className="text-warning text-[12px]">Action required</div>
            </div>
          </div>

          {/* Filter Dropdowns Bar */}
          <div className="flex flex-wrap items-center gap-3">
            {[
              "Tags: All",
              "Assigned Agent: All",
              "Lead Status: Active",
              "Date Range: Last 30 Days",
            ].map((filterLabel) => (
              <button
                key={filterLabel}
                type="button"
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-[12px] font-medium flex items-center gap-2 hover:bg-surface-container"
              >
                <span>{filterLabel}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-primary text-[12px] font-medium hover:underline ms-auto"
            >
              Reset Filters
            </button>
          </div>

          {/* Comprehensive Data Table */}
          <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border text-[12px] font-medium text-on-surface-variant">
                    <th className="p-3 w-10 text-center">
                      <input
                        type="checkbox"
                        aria-label="Select all contacts"
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                    </th>
                    <th className="p-3">Customer Name</th>
                    <th className="p-3">Phone Number</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Tags</th>
                    <th className="p-3">Assigned Agent</th>
                    <th className="p-3">Last Interaction</th>
                    <th className="p-3">Lead Status</th>
                    <th className="p-3 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[13px]">
                  {filteredContacts.map((contact) => {
                    const isSelected =
                      selectedContact && contact.id === selectedContact.id;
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
                            ? "bg-surface-container-low"
                            : "hover:bg-surface-container-low",
                        )}
                      >
                        <td
                          className="p-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(isSelected)}
                            onChange={() => {
                              setSelectedId(contact.id);
                              setDrawerOpen(true);
                            }}
                            aria-label={`Select ${contact.name}`}
                            className="rounded border-border text-primary focus:ring-primary"
                          />
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-primary/15 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                              {contact.initials}
                            </div>
                            <span
                              className={cn(
                                "text-on-background",
                                isSelected && "font-semibold",
                              )}
                            >
                              {contact.name}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-on-surface-variant whitespace-nowrap">
                          {contact.phone}
                        </td>
                        <td className="p-3 text-on-surface-variant">
                          {contact.email}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {contact.tags.map((tag) => (
                              <span
                                key={tag}
                                className={cn(
                                  "px-2 py-0.5 rounded text-xs",
                                  tag === "VIP Lead"
                                    ? "bg-tertiary-fixed text-on-tertiary-fixed font-semibold"
                                    : tag === "Inbound"
                                      ? "bg-surface-variant text-on-surface-variant"
                                      : "bg-secondary-fixed text-on-secondary-fixed",
                                )}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-surface-variant flex items-center justify-center text-[11px] font-bold text-on-surface-variant shrink-0">
                              {contact.agentInitials}
                            </span>
                            <span
                              className={cn(
                                "text-xs whitespace-nowrap",
                                contact.agent === "Unassigned" && "text-warning",
                              )}
                            >
                              {contact.agent}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-on-surface-variant whitespace-nowrap">
                          {contact.lastInteraction}
                        </td>
                        <td className="p-3">
                          <span
                            className={cn(
                              "px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap",
                              (contact.leadStatus === "Qualified" ||
                                contact.leadStatus === "Negotiation") &&
                                "bg-primary-fixed text-on-primary-fixed",
                              contact.leadStatus === "Contacted" &&
                                "bg-surface-variant text-on-surface-variant",
                              contact.leadStatus === "New Lead" &&
                                "bg-error-container text-on-error-container",
                            )}
                          >
                            {contact.leadStatus}
                          </span>
                        </td>
                        <td className="p-3 text-end">
                          <button
                            type="button"
                            aria-label="Contact actions"
                            className="p-1 hover:bg-surface-container rounded"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-border flex flex-wrap items-center justify-between gap-3 text-[12px] text-on-surface-variant bg-surface-container-low">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select className="bg-surface border border-border rounded px-2 py-1 text-[12px]">
                  <option>10</option>
                  <option>25</option>
                  <option>50</option>
                </select>
              </div>
              <div>
                Showing 1-{filteredContacts.length} of {contacts.length}{" "}
                contacts
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled
                  aria-label="Previous page"
                  className="p-1.5 rounded border border-border bg-surface disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className="px-3 py-1 rounded bg-primary text-on-primary"
                >
                  1
                </button>
                <button
                  type="button"
                  aria-label="Next page"
                  className="p-1.5 rounded border border-border bg-surface hover:bg-surface-container"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Slide-over Customer Profile Drawer */}
        {drawerOpen && selectedContact && (
          <aside className="fixed inset-y-0 right-0 z-40 w-80 sm:w-96 xl:static xl:w-80 bg-surface border border-border rounded-none xl:rounded-xl flex flex-col shadow-xl xl:shadow-sm overflow-hidden shrink-0">
            <div className="p-4 border-b border-border flex items-center justify-between bg-surface-container-low">
              <div className="text-[16px] leading-6 font-semibold">
                Customer Profile
              </div>
              <button
                type="button"
                aria-label="Close customer profile"
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded-lg hover:bg-surface-container text-on-surface-variant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              <div className="flex flex-col items-center text-center pb-4 border-b border-border">
                <div className="w-20 h-20 rounded-full bg-primary/15 text-primary font-bold text-xl flex items-center justify-center mb-3 border-2 border-primary">
                  {selectedContact.initials}
                </div>
                <h2 className="text-[20px] leading-7 font-bold">
                  {selectedContact.name}
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  {selectedContact.role}
                </p>
                <div className="flex items-center gap-2 mt-3">
                  {selectedContact.tags.map((tag) => (
                    <span
                      key={tag}
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-xs font-semibold",
                        tag === "VIP Lead"
                          ? "bg-tertiary-fixed text-on-tertiary-fixed"
                          : "bg-secondary-fixed text-on-secondary-fixed",
                      )}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  className="flex flex-col items-center justify-center p-2 rounded-lg bg-surface-container-low hover:bg-surface-container text-[12px] gap-1 border border-border"
                >
                  <Pencil className="w-4 h-4 text-primary" />
                  <span>Edit</span>
                </button>
                <Link
                  href="/tasks"
                  className="flex flex-col items-center justify-center p-2 rounded-lg bg-surface-container-low hover:bg-surface-container text-[12px] gap-1 border border-border"
                >
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  <span>Task</span>
                </Link>
                <Link
                  href="/pipeline"
                  className="flex flex-col items-center justify-center p-2 rounded-lg bg-surface-container-low hover:bg-surface-container text-[12px] gap-1 border border-border"
                >
                  <TrendingUp className="w-4 h-4 text-primary" />
                  <span>Lead</span>
                </Link>
              </div>

              <div className="space-y-3 pb-4 border-b border-border">
                <div className="text-[12px] text-on-surface-variant font-semibold">
                  Contact Information
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-on-surface-variant flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> Phone
                  </span>
                  <span className="font-medium text-primary">
                    {selectedContact.phone}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-on-surface-variant flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> Email
                  </span>
                  <span className="font-medium">{selectedContact.email}</span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-on-surface-variant flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> WhatsApp ID
                  </span>
                  <span className="font-medium">
                    {selectedContact.whatsappId}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-on-surface-variant flex items-center gap-1.5">
                    <BadgeCheck className="w-3.5 h-3.5" /> Assigned Agent
                  </span>
                  <span className="font-medium flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-surface-variant flex items-center justify-center text-[9px] font-bold">
                      {selectedContact.agentInitials}
                    </span>
                    {selectedContact.agent}
                  </span>
                </div>
              </div>

              <div className="space-y-3 pb-4 border-b border-border">
                <div className="text-[12px] text-on-surface-variant font-semibold">
                  Custom CRM Fields
                </div>
                <div className="grid grid-cols-2 gap-2 text-[13px] bg-surface-container-low p-3 rounded-lg border border-border">
                  <div>
                    <div className="text-xs text-on-surface-variant">
                      Company Size
                    </div>
                    <div className="font-medium">
                      {selectedContact.companySize}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-on-surface-variant">
                      Contract Value
                    </div>
                    <div className="font-medium text-success">
                      {selectedContact.contractValue}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-[12px] text-on-surface-variant font-semibold">
                  Activity Timeline
                </div>
                <div className="space-y-4 ps-2 border-s-2 border-border ms-2">
                  <div className="relative ps-4">
                    <span className="absolute -start-[21px] top-0 w-3 h-3 rounded-full bg-primary ring-4 ring-surface" />
                    <div className="text-xs text-on-surface-variant">
                      {selectedContact.lastInteraction}
                    </div>
                    <div className="text-[13px] font-medium">
                      WhatsApp Message Sent
                    </div>
                    <div className="text-xs text-on-surface-variant bg-surface-container-low p-2 rounded mt-1">
                      {selectedContact.lastMessagePreview}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-border bg-surface-container-low flex items-center justify-between">
              <button
                type="button"
                onClick={() => void handleDeleteContact(selectedContact.id)}
                className="text-danger text-[12px] font-medium hover:underline"
              >
                Delete Contact
              </button>
              <Link
                href="/inbox"
                className="px-4 py-2 bg-primary text-on-primary rounded-lg text-[12px] font-medium hover:bg-primary-hover"
              >
                Open Chat
              </Link>
            </div>
          </aside>
        )}
      </div>

      {/* Add Contact Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl max-w-md w-full p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-on-surface">
                Add Contact
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-surface-container"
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
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <input
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="WhatsApp Phone (+1 555 ...)"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Work Email"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <input
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="Company"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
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
