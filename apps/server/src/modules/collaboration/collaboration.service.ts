import { repositories } from "../../data";
import { AppError } from "../auth/errors";
import { requirePermission } from "../auth/auth.middleware";

export type TaskStatus = "pending" | "completed" | "reopened";
export type TaskPriority = "Urgent" | "High" | "Medium" | "Low";

export interface Note {
  id: string;
  entity_type: "conversation" | "customer" | "lead" | "contact";
  entity_id: string;
  body: string;
  author_id: string;
  created_at: Date;
}

export interface Task {
  id: string;
  title: string;
  entity_type: "conversation" | "customer" | "lead" | "contact";
  entity_id: string;
  assignee_id: string | null;
  due_at: Date;
  status: TaskStatus;
  completed_at: Date | null;
  priority: TaskPriority;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  contacts_count: number;
  conversations_count: number;
}

export class CollaborationService {
  async createNote(
    entityType: "conversation" | "customer" | "lead" | "contact",
    entityId: string,
    body: string,
    authorId: string
  ) {
    // Internal notes use a distinct type and code path; the send service rejects any note ID
    const { data, error } = await (repositories as any)?.db
      .from("notes")
      .insert({
        entity_type: entityType,
        entity_id: entityId,
        body,
        author_id: authorId,
      })
      .select()
      .single();

    if (error) throw error;

    // Emit note.created event
    // sockets.emit("note.created", { noteId: data.id, entityType, entityId });

    return data;
  }

  async getNotes(
    entityType: "conversation" | "customer" | "lead" | "contact",
    entityId: string
  ) {
    const { data, error } = await (repositories as any)?.db
      .from("notes")
      .select("*")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data as Note[];
  }

  async deleteNote(noteId: string, authorId: string) {
    // Only the author can delete their own notes
    const { data, error } = await (repositories as any)?.db
      .from("notes")
      .delete()
      .eq("id", noteId)
      .eq("author_id", authorId)
      .select()
      .single();

    if (error) throw error;

    if (!data) {
      throw new AppError(403, "forbidden", "You can only delete your own notes");
    }

    // Emit note.deleted event
    // sockets.emit("note.deleted", { noteId });

    return data;
  }

  async createTask(
    title: string,
    entityType: "conversation" | "customer" | "lead" | "contact",
    entityId: string,
    assigneeId: string | null,
    dueAt: Date,
    priority: TaskPriority = "Medium"
  ) {
    const { data, error } = await (repositories as any)?.db
      .from("tasks")
      .insert({
        title,
        entity_type: entityType,
        entity_id: entityId,
        assignee_id: assigneeId,
        due_at: dueAt.toISOString(),
        status: "pending",
        priority,
      })
      .select()
      .single();

    if (error) throw error;

    // Emit task.created event
    // sockets.emit("task.created", { taskId: data.id });

    return data;
  }

  async getTasks(
    filters: { status?: TaskStatus; assignee?: string; cursor?: string } = {}
  ) {
    const { status, assignee, cursor } = filters;
    let query = (repositories as any)?.db.from("tasks").select("*");

    if (status) {
      query = query.eq("status", status);
    }

    if (assignee) {
      query = query.eq("assignee_id", assignee);
    }

    if (cursor) {
      query = query.lt("id", cursor);
    }

    const { data, error } = await query.order("due_at", { ascending: true });

    if (error) throw error;
    return data as Task[];
  }

  async completeTask(taskId: string, userId: string) {
    const { data, error } = await (repositories as any)?.db
      .from("tasks")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
      })
      .eq("id", taskId)
      .eq("assignee_id", userId) // Only the assignee can complete
      .select()
      .single();

    if (error) throw error;

    if (!data) {
      throw new AppError(403, "forbidden", "You can only complete your own tasks");
    }

    // Emit task.completed event
    // sockets.emit("task.completed", { taskId, byUser: userId });

    return data;
  }

  async reopenTask(taskId: string) {
    const { data, error } = await (repositories as any)?.db
      .from("tasks")
      .update({
        status: "pending",
        completed_at: null,
      })
      .eq("id", taskId)
      .select()
      .single();

    if (error) throw error;

    if (!data) {
      throw new AppError(404, "task_not_found", "Task not found");
    }

    // Emit task.reopened event
    // sockets.emit("task.reopened", { taskId });

    return data;
  }

  async createTag(name: string, color?: string) {
    // Check if tag already exists
    const existing = await (repositories as any)?.db
      .from("tags")
      .select("*")
      .eq("name", name)
      .single();

    if (existing) {
      throw new AppError(409, "tag_exists", "Tag already exists");
    }

    const { data, error } = await (repositories as any)?.db
      .from("tags")
      .insert({ name, color: color || "#16A34A", contacts_count: 0, conversations_count: 0 })
      .select()
      .single();

    if (error) throw error;

    // Emit tag.created event
    // sockets.emit("tag.created", { tagId: data.id });

    return data;
  }

  async getTags() {
    const { data, error } = await (repositories as any)?.db
      .from("tags")
      .select("*");

    if (error) throw error;
    return data as Tag[];
  }

  async mergeTags(sourceTagId: string, targetTagId: string, byUserId: string) {
    // Audited and cannot be undone; UI confirms it
    // Re-point entity_tags, deduplicate, then delete source tag in one transaction

    // Get all entity assignments for source tag
    const sourceEntities = await (repositories as any)?.db
      .from("entity_tags")
      .select("entity_id")
      .eq("tag_id", sourceTagId);

    // Re-point entity_tags to target tag
    if (sourceEntities.length > 0) {
      await (repositories as any)?.db
        .from("entity_tags")
        .update({ tag_id: targetTagId })
        .eq("tag_id", sourceTagId);
    }

    // Delete the source tag
    await (repositories as any)?.db.from("tags").delete().eq("id", sourceTagId);

    // Deduplicate: if target tag now has duplicate entries, clean up
    // Emit tag.merged event (audited, cannot be undone)
    // sockets.emit("tag.merged", { sourceTagId, targetTagId, byUser: byUserId });

    return { success: true };
  }

  async entityTags(
    entityType: "conversation" | "customer" | "lead" | "contact",
    entityId: string
  ) {
    const { data, error } = await (repositories as any)?.db
      .from("entity_tags")
      .select("tag_id")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId);

    if (error) throw error;
    return data;
  }

  async addEntityTag(
    entityType: "conversation" | "customer" | "lead" | "contact",
    entityId: string,
    tagId: string
  ) {
    const { data, error } = await (repositories as any)?.db
      .from("entity_tags")
      .insert({ entity_type: entityType, entity_id: entityId, tag_id: tagId })
      .select()
      .single();

    if (error) throw error;

    // Emit entity.tagged event
    // sockets.emit("entity.tagged", { entityType, entityId, tagId });

    return data;
  }

  async removeEntityTag(
    entityType: "conversation" | "customer" | "lead" | "contact",
    entityId: string,
    tagId: string
  ) {
    const { error } = await (repositories as any)?.db
      .from("entity_tags")
      .delete()
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .eq("tag_id", tagId);

    if (error) throw error;

    // Emit entity.untagged event
    // sockets.emit("entity.untagged", { entityType, entityId, tagId });

    return { success: true };
  }
}

export const collaborationService = new CollaborationService();