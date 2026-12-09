import { database } from "../../data";

export type SearchType = "messages" | "customers" | "contacts";

export interface SearchResult {
  id: string;
  type: SearchType;
  highlight: string;
  preview: string;
  score: number;
}

export class SearchService {
  async query(
    q: string,
    types: SearchType[] = ["messages", "customers", "contacts"],
    userId: string,
    userRole: string
  ) {
    if (!q.trim()) {
      return { data: [] as SearchResult[], meta: { total: 0 } };
    }

    // Apply visibility predicate same as inboxService.list()
    const visibilityWhere = this.buildVisibilityWhere(userRole, userId);

    const results: SearchResult[] = [];

    // Search messages (trigram on body)
    if (types.includes("messages")) {
      const messageResults = await this.searchMessages(q, visibilityWhere);
      results.push(...messageResults);
    }

    // Search customers (GIN on names, phones, emails)
    if (types.includes("customers")) {
      const customerResults = await this.searchCustomers(q, visibilityWhere);
      results.push(...customerResults);
    }

    // Search contacts (GIN on names, phones, emails)
    if (types.includes("contacts")) {
      const contactResults = await this.searchContacts(q, visibilityWhere);
      results.push(...contactResults);
    }

    // Sort by relevance score
    results.sort((a, b) => b.score - a.score);

    return {
      data: results.slice(0, 50), // limit results
      meta: { total: results.length },
    };
  }

  private buildVisibilityWhere(userRole: string, userId: string) {
    // Agents see only their own metrics/unassigned; leads/admins see all
    const isAgent = userRole !== "Admin" && userRole !== "Owner";
    if (isAgent) {
      return `assignee_id = '${userId}' OR assignee_id IS NULL`;
    }
    return "1=1"; // admins see all
  }

  private async searchMessages(
    q: string,
    visibilityWhere: string
  ) {
    // Use trigram similarity on body
    const { data, error } = await database.db
      .from("crm_messages")
      .select("id, conversation_id, body, created_at, crm_conversations(assigned_to)")
      .textSearch("body", q, { threshold: 0.1 })
      .whereRaw(visibilityWhere)
      .limit(20);

    if (error) throw error;

    return (data || []).map((msg) => {
      const body = String(msg.body ?? "");
      return {
        id: String(msg.id ?? ""),
        type: "messages" as SearchType,
        highlight: this.highlightText(body, q),
        preview: body.substring(0, 100) + (body.length > 100 ? "..." : ""),
        score: 1,
      };
    });
  }

  private async searchCustomers(
    q: string,
    visibilityWhere: string
  ) {
    const { data, error } = await database.db
      .from("customers")
      .select("id, name, email, phone, owner_id")
      .textSearch("name", q, { threshold: 0.1 })
      .or("email.textSearch, phone.textSearch", q, { threshold: 0.1 })
      .whereRaw(visibilityWhere)
      .limit(20);

    if (error) throw error;

    return (data || []).map((customer) => {
      const name = String(customer.name ?? "");
      return {
        id: String(customer.id ?? ""),
        type: "customers" as SearchType,
        highlight: this.highlightText(name, q),
        preview: `${name} - ${customer.phone || customer.email || ""}`,
        score: 1,
      };
    });
  }

  private async searchContacts(
    q: string,
    visibilityWhere: string
  ) {
    const { data, error } = await database.db
      .from("crm_contacts")
      .select("id, name, phone, email, agent")
      .textSearch("name", q, { threshold: 0.1 })
      .or("phone.textSearch, email.textSearch", q, { threshold: 0.1 })
      .whereRaw(visibilityWhere)
      .limit(20);

    if (error) throw error;

    return (data || []).map((contact) => {
      const name = String(contact.name ?? "");
      return {
        id: String(contact.id ?? ""),
        type: "contacts" as SearchType,
        highlight: this.highlightText(name, q),
        preview: `${name} - ${contact.phone || contact.email || ""}`,
        score: 1,
      };
    });
  }

  private highlightText(text: string, query: string): string {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return text.replace(
      new RegExp(`(${escaped})`, "gi"),
      "<mark>$1</mark>"
    );
  }
}

export const searchService = new SearchService();