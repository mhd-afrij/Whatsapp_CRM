import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { crmRepository } from "../../db/crm.repository";
import { AppError } from "../auth/errors";
import { leadStageSchema, createLeadSchema } from "@whatsapp-crm/shared";

export type LeadStage = z.infer<typeof leadStageSchema>;
export type LeadPriority = "High Priority" | "Medium" | "Normal" | "Closed Won" | "Closed Lost";

export interface Customer {
  id: string;
  contact_id: string;
  name: string;
  email: string;
  phone: string;
  owner_id: string;
  custom: Record<string, unknown>;
  deleted_at: Date | null;
}

export interface Lead {
  id: string;
  title: string;
  company: string;
  stage: LeadStage;
  value: string;
  priority: LeadPriority;
  tag: string;
  owner_id: string;
  status: "open" | "closed";
  expected_close: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  position: number;
  is_terminal: boolean;
  type: "prospecting" | "qualification" | "proposal" | "negotiation" | "closing";
}

export interface CustomFieldDef {
  id: string;
  name: string;
  type: "text" | "number" | "date" | "dropdown";
  required: boolean;
}

class CrmService {
  private readonly memCustomers: Customer[] = [];
  private readonly memCustomFields: CustomFieldDef[] = [];
  private readonly memPipelineStages: PipelineStage[] = [
    { id: "New", name: "New", position: 0, is_terminal: false, type: "prospecting" },
    { id: "Contacted", name: "Contacted", position: 1, is_terminal: false, type: "prospecting" },
    { id: "Qualified", name: "Qualified", position: 2, is_terminal: false, type: "qualification" },
    { id: "Proposal Sent", name: "Proposal Sent", position: 3, is_terminal: false, type: "proposal" },
    { id: "Negotiation", name: "Negotiation", position: 4, is_terminal: false, type: "negotiation" },
    { id: "Won", name: "Won", position: 5, is_terminal: true, type: "closing" },
    { id: "Lost", name: "Lost", position: 6, is_terminal: true, type: "closing" },
  ];

  private db() {
    return isSupabaseAdminConfigured() ? getSupabaseAdminClient() : null;
  }

  async listLeads(stage?: string, tag?: string, owner?: string, cursor?: string) {
    const sb = this.db();
    if (!sb) {
      let leads = await crmRepository.listLeads();
      if (stage) leads = leads.filter((l) => l.stage === stage);
      if (tag) leads = leads.filter((l) => l.tag === tag);
      if (owner) leads = leads.filter((l) => l.owner === owner);
      if (cursor) leads = leads.filter((l) => l.id < cursor);
      return leads as unknown as Lead[];
    }

    let query = sb.from("crm_leads").select("*");
    if (stage) query = query.eq("stage", stage);
    if (tag) query = query.eq("tag", tag);
    if (owner) query = query.eq("owner", owner);
    if (cursor) query = query.lt("id", cursor);

    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) throw new AppError(500, "db_error", error.message);
    return data as unknown as Lead[];
  }

  async updateLead(leadId: string, updates: Record<string, unknown>, userId: string, userRole: string) {
    const sb = this.db();
    if (!sb) {
      const leads = await crmRepository.listLeads();
      const existing = leads.find((l) => l.id === leadId);
      if (!existing) {
        throw new AppError(404, "lead_not_found", "Lead not found");
      }
      const isAgent =
        !userRole.toLowerCase().includes("admin") &&
        !userRole.toLowerCase().includes("owner") &&
        !userRole.toLowerCase().includes("lead");
      if (isAgent && existing.owner !== userId) {
        throw new AppError(403, "forbidden", "You cannot update this lead");
      }
      if (typeof updates.stage === "string") {
        const updated = await crmRepository.updateLeadStage(leadId, {
          stage: updates.stage as LeadStage,
        });
        return updated;
      }
      Object.assign(existing, updates);
      return existing;
    }

    const { data: lead, error: leadError } = await sb
      .from("crm_leads")
      .select("*")
      .eq("id", leadId)
      .single();

    if (leadError) throw new AppError(500, "db_error", leadError.message);
    if (!lead) {
      throw new AppError(404, "lead_not_found", "Lead not found");
    }

    const isAgent =
      !userRole.toLowerCase().includes("admin") &&
      !userRole.toLowerCase().includes("owner") &&
      !userRole.toLowerCase().includes("lead");
    if (isAgent && lead.owner_id !== userId && lead.owner !== userId) {
      throw new AppError(403, "forbidden", "You cannot update this lead");
    }

    const { data, error } = await sb
      .from("crm_leads")
      .update(updates)
      .eq("id", leadId)
      .select()
      .single();

    if (error) throw new AppError(500, "db_error", error.message);
    return data;
  }

  async createCustomerFromContact(contactId: string, ownerId: string) {
    const sb = this.db();
    if (!sb) {
      const contacts = await crmRepository.listContacts();
      const contact = contacts.find((c) => c.id === contactId);
      if (!contact) {
        throw new AppError(404, "contact_not_found", "Contact not found");
      }
      const customer: Customer = {
        id: randomUUID(),
        contact_id: contactId,
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        owner_id: ownerId,
        custom: {},
        deleted_at: null,
      };
      this.memCustomers.push(customer);
      return customer;
    }

    const { data, error: contactError } = await sb
      .from("crm_contacts")
      .select("name, phone, email, role")
      .eq("id", contactId)
      .single();

    if (contactError) throw new AppError(500, "db_error", contactError.message);
    if (!data) {
      throw new AppError(404, "contact_not_found", "Contact not found");
    }

    const { data: customer, error: customerError } = await sb
      .from("customers")
      .insert({
        contact_id: contactId,
        name: data.name,
        email: data.email,
        phone: data.phone,
        owner_id: ownerId,
        custom: {},
        deleted_at: null,
      })
      .select()
      .single();

    if (customerError) throw new AppError(500, "db_error", customerError.message);
    return customer;
  }

  async listCustomers(filters: { tag?: string; owner?: string; cursor?: string } = {}) {
    const { tag, owner, cursor } = filters;
    const sb = this.db();
    if (!sb) {
      let list = this.memCustomers.filter((c) => c.deleted_at === null);
      if (tag) list = list.filter((c) => c.custom.tag === tag);
      if (owner) list = list.filter((c) => c.owner_id === owner);
      if (cursor) list = list.filter((c) => c.id < cursor);
      return list;
    }

    let query = sb.from("customers").select("*");
    if (tag) query = query.eq("custom->>tag", tag);
    if (owner) query = query.eq("owner_id", owner);
    if (cursor) query = query.lt("id", cursor);

    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) throw new AppError(500, "db_error", error.message);
    return data as unknown as Customer[];
  }

  async getCustomer(id: string, userId: string, userRole: string) {
    const sb = this.db();
    let customer: Customer | null = null;
    if (!sb) {
      customer = this.memCustomers.find((c) => c.id === id) ?? null;
    } else {
      const { data, error } = await sb.from("customers").select("*").eq("id", id).single();
      if (error) throw new AppError(500, "db_error", error.message);
      customer = data as unknown as Customer | null;
    }

    if (!customer) {
      throw new AppError(404, "customer_not_found", "Customer not found");
    }

    const isAgent =
      !userRole.toLowerCase().includes("admin") &&
      !userRole.toLowerCase().includes("owner") &&
      !userRole.toLowerCase().includes("lead");
    if (isAgent && customer.owner_id !== userId) {
      throw new AppError(403, "forbidden", "You cannot view this customer");
    }

    return customer;
  }

  async createLead(
    title: string,
    company: string,
    stage: LeadStage,
    value: string,
    priority: LeadPriority,
    tag: string,
    ownerId: string,
    _conversationId: string,
    _now = new Date()
  ) {
    const result = createLeadSchema.safeParse({
      title,
      company,
      stage,
      value,
      priority,
      tag,
      owner: ownerId,
    });

    if (!result.success) {
      throw new AppError(400, "validation_error", JSON.stringify(result.error.format()));
    }

    return crmRepository.createLead({
      title,
      company,
      stage,
      value,
      priority,
      tag,
      owner: ownerId,
      expectedClose: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
  }

  async moveLeadStage(
    leadId: string,
    toStage: LeadStage,
    _byUserId: string,
    _now = new Date()
  ) {
    const updated = await crmRepository.updateLeadStage(leadId, {
      stage: toStage,
    });
    if (!updated) {
      throw new AppError(404, "lead_not_found", "Lead not found");
    }
    return updated;
  }

  async listPipelineStages() {
    const sb = this.db();
    if (!sb) {
      return [...this.memPipelineStages].sort((a, b) => a.position - b.position);
    }

    const { data, error } = await sb
      .from("pipeline_stages")
      .select("*")
      .order("position", { ascending: true });

    if (error) throw new AppError(500, "db_error", error.message);
    return data as unknown as PipelineStage[];
  }

  async reorderPipelineStages(stageIds: string[], _byUserId: string) {
    const sb = this.db();
    if (!sb) {
      const leads = await crmRepository.listLeads();
      for (const stageId of stageIds) {
        const count = leads.filter((l) => l.stage === stageId).length;
        if (count > 0 && !["Won", "Lost"].includes(stageId)) {
          throw new AppError(
            400,
            "stage_has_leads",
            `Cannot reorder stage "${stageId}" - it has ${count} lead(s)`,
          );
        }
      }
      stageIds.forEach((id, idx) => {
        const stage = this.memPipelineStages.find((s) => s.id === id);
        if (stage) stage.position = idx;
      });
      return stageIds;
    }

    for (const stageId of stageIds) {
      const { count, error } = await sb
        .from("crm_leads")
        .select("id", { count: "exact", head: true })
        .eq("stage", stageId);

      if (error) throw new AppError(500, "db_error", error.message);
      if ((count ?? 0) > 0 && !["Won", "Lost"].includes(stageId)) {
        throw new AppError(
          400,
          "stage_has_leads",
          `Cannot reorder stage "${stageId}" - it has ${count} lead(s)`,
        );
      }
    }

    for (let i = 0; i < stageIds.length; i++) {
      const { error } = await sb
        .from("pipeline_stages")
        .update({ position: i })
        .eq("id", stageIds[i]);
      if (error) throw new AppError(500, "db_error", error.message);
    }

    return stageIds;
  }

  async createCustomField(
    name: string,
    type: "text" | "number" | "date" | "dropdown",
    required = false,
  ) {
    const sb = this.db();
    if (!sb) {
      const field: CustomFieldDef = {
        id: randomUUID(),
        name,
        type: type ?? "text",
        required,
      };
      this.memCustomFields.push(field);
      return field;
    }

    const { data, error } = await sb
      .from("custom_field_defs")
      .insert({ name, type, required })
      .select()
      .single();

    if (error) throw new AppError(500, "db_error", error.message);
    return data;
  }

  async listCustomFields() {
    const sb = this.db();
    if (!sb) {
      return [...this.memCustomFields];
    }

    const { data, error } = await sb.from("custom_field_defs").select("*");
    if (error) throw new AppError(500, "db_error", error.message);
    return data;
  }

  async validateCustomFields(
    _customerId: string,
    fieldValues: Record<string, unknown>,
  ) {
    const fieldDefs = await this.listCustomFields();

    for (const def of fieldDefs ?? []) {
      const record = def as Record<string, unknown>;
      const name = String(record.name);
      const value = fieldValues[name];

      if (record.required && (!value || value === "")) {
        throw new AppError(
          400,
          "missing_custom_field",
          `Custom field "${name}" is required`,
        );
      }

      if (value !== undefined && value !== null) {
        if (record.type === "number" && isNaN(Number(value))) {
          throw new AppError(
            400,
            "invalid_custom_field_type",
            `Custom field "${name}" must be a number`,
          );
        }
        if (record.type === "date" && isNaN(Date.parse(String(value)))) {
          throw new AppError(
            400,
            "invalid_custom_field_type",
            `Custom field "${name}" must be a valid date`,
          );
        }
      }
    }

    return { valid: true };
  }
}

export const crmService = new CrmService();