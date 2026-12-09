import { env } from "../../config/env";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

const outbox: MailMessage[] = [];
const OUTBOX_LIMIT = 100;

export async function sendMail(message: MailMessage): Promise<void> {
  if (env.MAIL_DRIVER === "disabled") {
    return;
  }

  outbox.push(message);
  if (outbox.length > OUTBOX_LIMIT) {
    outbox.shift();
  }

  // The console driver is for local development only; production must use a
  // real provider so reset and invite links never sit in process logs.
  if (env.NODE_ENV !== "production") {
    console.info(`[mail] ${message.subject} -> ${message.to}`);
  }
}

export function readOutbox(): MailMessage[] {
  return [...outbox];
}

export function clearOutbox(): void {
  outbox.length = 0;
}
