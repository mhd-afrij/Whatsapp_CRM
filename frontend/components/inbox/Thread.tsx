"use client";

import type {
  ApprovedTemplate,
  Conversation,
  ConversationStatus,
} from "@/lib/inbox-data";
import { ThreadHeader } from "@/components/inbox/ThreadHeader";
import { SessionBanner } from "@/components/inbox/SessionBanner";
import { MessageList } from "@/components/inbox/MessageList";
import { Composer } from "@/components/inbox/Composer";

export function Thread({
  conversation,
  detailsOpen,
  onToggleDetails,
  onBack,
  onChangeAssignee,
  onChangeStatus,
  onDraftChange,
  onSendMessage,
  onSendTemplate,
  onAddNote,
}: {
  conversation: Conversation | null;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  onBack?: () => void;
  onChangeAssignee: (assignee: string | null) => void;
  onChangeStatus: (status: ConversationStatus) => void;
  onDraftChange: (value: string) => void;
  onSendMessage: (
    body: string,
    attachment?: { file: File; isVoice?: boolean } | null,
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendTemplate: (
    template: ApprovedTemplate,
  ) => Promise<{ ok: boolean; error?: string }>;
  onAddNote: (body: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  if (!conversation) {
    return (
      <section
        aria-label="Conversation thread"
        className="flex h-full flex-1 items-center justify-center bg-[#080C12] p-6 text-xs text-[#8996A8]"
      >
        Select a conversation to view messages.
      </section>
    );
  }

  return (
    <section
      aria-label="Conversation thread"
      className="flex h-full min-w-0 flex-1 flex-col bg-[#080C12]"
    >
      <ThreadHeader
        conversation={conversation}
        detailsOpen={detailsOpen}
        onToggleDetails={onToggleDetails}
        {...(onBack ? { onBack } : {})}
        onChangeAssignee={onChangeAssignee}
        onChangeStatus={onChangeStatus}
      />

      <SessionBanner
        contactName={conversation.contact.name}
        sessionWindow={conversation.sessionWindow}
      />

      <MessageList messages={conversation.messages} />

      <Composer
        draft={conversation.draft}
        onDraftChange={onDraftChange}
        sessionWindow={conversation.sessionWindow}
        onSendMessage={onSendMessage}
        onSendTemplate={onSendTemplate}
        onAddNote={onAddNote}
      />
    </section>
  );
}
