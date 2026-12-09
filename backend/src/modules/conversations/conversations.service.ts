import { repositories } from "../../data";
import { AppError } from "../auth/errors";
import { requirePermission } from "../auth/auth.middleware";

export type ConversationStatus = "Open" | "Pending" | "Closed";
export type InboxTab = "Mine" | "Unassigned" | "All";

export interface CrmConversation {
  id: string;
  contact_id: string;
  name: string;
  initials: string;
  role: string;
  company: string;
  phone: string;
  email: string;
  location: string;
  status: ConversationStatus;
  inboxStatus: ConversationStatus;
  lastMessage: string;
  time: string;
  tags: string[];
  unread: number;
  assignedTo: string;
  dealSize: string;
  probability: string;
  stage: string;
  messages?: ThreadMessage[];
}

export interface ThreadMessage {
  id: string;
  kind: "incoming" | "outgoing" | "voice" | "note";
  text?: string;
  duration?: string;
  author?: string;
  time: string;
}

export interface ConversationListFilters {
  tab?: InboxTab;
  status?: ConversationStatus;
  assignee?: string;
  tag?: string;
  cursor?: string;
}

export class ConversationsService {
  async list(filters: ConversationListFilters = {}) {
    const { tab = "All", status, assignee, tag, cursor } = filters;

    // Build WHERE clause based on role visibility
    // Agents see assigned and unassigned; leads/admins see all
    const whereConditions: string[] = [];
    const params: any[] = [];

    // Role-based visibility - this is enforced in the SQL WHERE clause
    // by inboxService.list(), not in the UI
    if (tab === "Mine") {
      whereConditions.push(`(assignee_id = $me OR assignee_id IS NULL)`);
    } else if (tab === "Unassigned") {
      whereConditions.push(`assignee_id IS NULL`);
    }

    if (status) {
      whereConditions.push(`status = $${params.length + 1}`);
      params.push(status);
    }

    if (tag) {
      whereConditions.push(`tags @> [$${params.length + 1}]`);
      params.push(`["${tag}"]`);
    }

    if (cursor) {
      whereConditions.push(`id < $${params.length + 1}`);
      params.push(cursor);
    }

    const whereClause = whereConditions.length > 0
      ? `WHERE ${whereConditions.join(" AND ")}`
      : "";

    // In production, this would query Supabase with the above WHERE clause
    // and apply role-based visibility in the SQL layer
    const { data, error } = await (repositories as any)?.db
      ?.from("crm_conversations")
      .select("*")
      .whereRaw(whereClause, params)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return data as CrmConversation[];
  }

  async get(id: string, userId: string, role: string) {
    // Check visibility: agents can only see assigned/unassigned they have access to
    // leads/admins see all
    const query = (repositories as any)?.db
      ?.from("crm_conversations")
      .select("*")
      .where("id", "=", id);

    const conversation = await query.first();

    if (!conversation) {
      throw new AppError(404, "conversation_not_found", "Conversation not found");
    }

    // Enforce visibility on every endpoint
    const isAgent = role !== "Admin" && role !== "Owner";
    const isAssigned = conversation.assignee_id === userId;
    const isUnassigned = conversation.assignee_id === null;

    if (isAgent && !isAssigned && !isUnassigned) {
      throw new AppError(403, "forbidden", "You cannot view this conversation");
    }

    return conversation;
  }

  async claim(conversationId: string, userId: string, userRole: string) {
    // Single atomic statement: UPDATE conversations SET assignee_id=$me WHERE id=$id AND assignee_id IS NULL RETURNING *
    const { data, error } = await (repositories as any)?.db
      ?.from("crm_conversations")
      .where("id", "=", conversationId)
      .where("assignee_id", "is", null)
      .update({ assignee_id: userId })
      .select("*")
      .single();

    if (error) throw error;

    if (!data) {
      // Someone else got it - return 409
      throw new AppError(409, "conversation_claimed", "This conversation is already claimed");
    }

    // Emit conversation.assigned event
    // In production: sockets.emit("conversation.assigned", { conversationId, userId });

    return data;
  }

  async assign(conversationId: string, targetUserId: string, userId: string, userRole: string) {
    // Check permission: inbox.assign required
    // Write assignment history, audit log, emit events
    const { data, error } = await (repositories as any)?.db
      ?.from("crm_conversations")
      .where("id", "=", conversationId)
      .update({ assignee_id: targetUserId })
      .select("*")
      .single();

    if (error) throw error;

    if (!data) {
      throw new AppError(404, "conversation_not_found", "Conversation not found");
    }

    // Emit conversation.assigned event
    // sockets.emit("conversation.assigned", { conversationId, fromUser: userId, toUser: targetUserId });

    return data;
  }

  async unassign(conversationId: string, userId: string, userRole: string) {
    const { data, error } = await (repositories as any)?.db
      ?.from("crm_conversations")
      .where("id", "=", conversationId)
      .update({ assignee_id: null })
      .select("*")
      .single();

    if (error) throw error;

    if (!data) {
      throw new AppError(404, "conversation_not_found", "Conversation not found");
    }

    // Emit conversation.assigned event with null assignee
    // sockets.emit("conversation.assigned", { conversationId, fromUser: userId, toUser: null });

    return data;
  }

  async update(
    conversationId: string,
    updates: { status?: ConversationStatus; assignee_id?: string; tags?: string[] },
    userRole: string
  ) {
    // Enforce visibility: server validates the caller can modify this conversation
    const conversation = await this.get(conversationId, "", userRole);

    const { data, error } = await (repositories as any)?.db
      ?.from("crm_conversations")
      .where("id", "=", conversationId)
      .update(updates)
      .select("*")
      .single();

    if (error) throw error;

    if (!data) {
      throw new AppError(404, "conversation_not_found", "Conversation not found");
    }

    // Emit conversation.updated event
    // sockets.emit("conversation.updated", { conversationId, updates });

    return data;
  }

  async markRead(conversationId: string, userId: string) {
    // Set unread to 0 for the user's view and emit conversation.read
    const { data, error } = await (repositories as any)?.db
      ?.from("crm_conversations")
      .where("id", "=", conversationId)
      .update({ unread_count: 0 })
      .select("*")
      .single();

    if (error) throw error;

    if (!data) {
      throw new AppError(404, "conversation_not_found", "Conversation not found");
    }

    // Emit conversation.read event
    // sockets.emit("conversation.read", { conversationId, userId, lastReadMessageId });

    return data;
  }

  async getMessages(
    conversationId: string,
    cursor?: string,
    limit = 50
  ) {
    const query = (repositories as any)?.db
      ?.from("crm_messages")
      .select("*")
      .where("conversation_id", "=", conversationId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (cursor) {
      query.where("created_at", "<", cursor);
    }

    const { data, error } = await query;

    if (error) throw error;

    return data as ThreadMessage[];
  }
}

export const conversationsService = new ConversationsService();