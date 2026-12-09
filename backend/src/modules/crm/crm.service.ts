import { z } from "zod";
import { database } from "../../data";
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

class CrmService {
  async listLeads(stage?: string, tag?: string, owner?: string, cursor?: string) {
    let query = database.db.from("leads").select("*");

    if (stage) {
      query = query.eq("stage", stage);
    }

    if (tag) {
      query = query.eq("tag", tag);
    }

    if (owner) {
      query = query.eq("owner_id", owner);
    }

    if (cursor) {
      query = query.lt("id", cursor);
    }

    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) throw error;
    return data as unknown as Lead[];
  }

  async updateLead(leadId: string, updates: Record<string, unknown>, userId: string, userRole: string) {
    // Check permission: crm.lead.edit
    const { data: lead, error: leadError } = await database.db
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .single();

    if (leadError) throw leadError;
    if (!lead) {
      throw new AppError(404, "lead_not_found", "Lead not found");
    }

    // Visibility enforcement
    const isAgent = userRole !== "Admin" && userRole !== "Owner";
    if (isAgent && lead.owner_id !== userId) {
      throw new AppError(403, "forbidden", "You cannot update this lead");
    }

    const { data, error } = await database.db
      .from("leads")
      .update(updates)
      .eq("id", leadId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async createCustomerFromContact(contactId: string, ownerId: string) {
    // Create customer from contact, enforced by unique constraint on contact_id
    // Soft delete customers; keep their messages and conversations
    const { data } = await database.db
      ?.from("crm_contacts")
      .select("name, phone, email, role")
      .eq("id", contactId)
      .single();

    if (!data) {
      throw new AppError(404, "contact_not_found", "Contact not found");
    }

    const { data: customer, error: customerError } = await database.db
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

    if (customerError) throw customerError;
    return customer;
  }

  async listCustomers(filters: { tag?: string; owner?: string; cursor?: string } = {}) {
    const { tag, owner, cursor } = filters;
    let query = database.db.from("customers").select("*");

    if (tag) {
      query = query.eq("custom->>tag", tag);
    }

    if (owner) {
      query = query.eq("owner_id", owner);
    }

    if (cursor) {
      query = query.lt("id", cursor);
    }

    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) throw error;
    return data as unknown as Customer[];
  }

  async getCustomer(id: string, userId: string, userRole: string) {
    const query = database.db.from("customers").select("*").eq("id", id);
    const { data: customer, error } = await query.single();

    if (error) throw error;
    if (!customer) {
      throw new AppError(404, "customer_not_found", "Customer not found");
    }

    // Visibility: agents see their own customers; leads/admins see all
    const isAgent = userRole !== "Admin" && userRole !== "Owner";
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
    conversationId: string,
    now = new Date()
  ) {
    // Validation using Zod schema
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

    const { data, error } = await database.db
      .from("leads")
      .insert({
        title,
        company,
        stage,
        value,
        priority,
        tag,
        owner_id: ownerId,
        status: "open",
        expected_close: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        conversation_id: conversationId,
      })
      .select()
      .single();

    if (error) throw error;
    if (!data) {
      throw new AppError(500, "lead_create_failed", "Failed to create lead");
    }

    // Insert into lead_stage_history
    await database.db.from("lead_stage_history").insert({
      lead_id: data.id,
      from_stage: null,
      to_stage: stage,
      by_user: ownerId,
      at: now,
    });

    // Emit lead.moved event
    // sockets.emit("lead.moved", { leadId: data.id, fromStage: null, toStage: stage });

    return data;
  }

  async moveLeadStage(
    leadId: string,
    toStage: LeadStage,
    byUserId: string,
    now = new Date()
  ) {
    // Transaction: update stage, insert history row, audit log, emit lead.moved
    const { data: lead, error: leadError } = await database.db
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .single();

    if (leadError) throw leadError;
    if (!lead) {
      throw new AppError(404, "lead_not_found", "Lead not found");
    }

    // Update lead stage
    const { data: updatedLead, error: updateError } = await database.db
      .from("leads")
      .update({ stage: toStage })
      .eq("id", leadId)
      .select()
      .single();

    if (updateError) throw updateError;

    // Insert into lead_stage_history
    await database.db.from("lead_stage_history").insert({
      lead_id: leadId,
      from_stage: lead.stage,
      to_stage: toStage,
      by_user: byUserId,
      at: now,
    });

    // Emit lead.moved event
    // sockets.emit("lead.moved", { leadId, fromStage: lead.stage, toStage, byUser: byUserId });

    // Update funnel metrics in M7
    return updatedLead;
  }

  async listPipelineStages() {
    const { data, error } = await database.db
      .from("pipeline_stages")
      .select("*")
      .order("position", { ascending: true });

    if (error) throw error;
    return data as unknown as PipelineStage[];
  }

  async reorderPipelineStages(
    stageIds: string[],
    _byUserId: string
  ) {
    // Validate: stages with leads cannot be deleted; archive or force move first
    for (const stageId of stageIds) {
      const { count } = await database.db
        .from("leads")
        .select("id", { count: "exact" })
        .eq("stage", stageId);

      if ((count ?? 0) > 0 && !["Won", "Lost"].includes(stageId)) {
        throw new AppError(
          400,
          "stage_has_leads",
          `Cannot reorder stage "${stageId}" - it has ${count} lead(s)`,
        );
      }
    }

    // Update positions
    for (let i = 0; i < stageIds.length; i++) {
      await database.db
        .from("pipeline_stages")
        .update({ position: i })
        .eq("id", stageIds[i]);
    }

    // Emit pipeline.stages.updated event
    // sockets.emit("pipeline.stages.updated", { stageIds });

    return stageIds;
  }

  async createCustomField(
    name: string,
    type: "text" | "number" | "date" | "dropdown",
    required = false,
  ) {
    const { data, error } = await database.db
      .from("custom_field_defs")
      .insert({ name, type, required })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async listCustomFields() {
    const { data, error } = await database.db
      .from("custom_field_defs")
      .select("*");

    if (error) throw error;
    return data;
  }

  async validateCustomFields(
    customerId: string,
    fieldValues: Record<string, unknown>,
  ) {
    const { data: fieldDefs, error } = await database.db
      .from("custom_field_defs")
      .select("*");
    if (error) throw error;

    for (const def of fieldDefs ?? []) {
      const name = String(def.name);
      const value = fieldValues[name];

      // Check required fields
      if (def.required && (!value || value === "")) {
        throw new AppError(
          400,
          "missing_custom_field",
          `Custom field "${name}" is required`,
        );
      }

      // Type validation
      if (value !== undefined && value !== null) {
        if (def.type === "number" && isNaN(Number(value))) {
          throw new AppError(
            400,
            "invalid_custom_field_type",
            `Custom field "${name}" must be a number`,
          );
        }
        if (def.type === "date" && isNaN(Date.parse(String(value)))) {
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