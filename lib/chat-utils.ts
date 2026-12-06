import type { UIMessage } from "ai";

export interface ChatSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type ChatDateGroup = "Today" | "Yesterday" | "Previous 7 days" | "Older";

export function getMessageText(message: Pick<UIMessage, "parts">): string {
  return message.parts
    .filter(
      (part): part is Extract<UIMessage["parts"][number], { type: "text" }> =>
        part.type === "text"
    )
    .map((part) => part.text)
    .join("");
}

export function deriveChatTitle(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "New chat";
  if (normalized.length <= 50) return normalized;
  return `${normalized.slice(0, 47).trimEnd()}...`;
}

export function getChatDateGroup(
  dateInput: string | Date,
  now: Date
): ChatDateGroup {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfToday.getDate() - 1);
  const startOfLast7Days = new Date(startOfToday);
  startOfLast7Days.setDate(startOfToday.getDate() - 7);

  if (date >= startOfToday) return "Today";
  if (date >= startOfYesterday) return "Yesterday";
  if (date >= startOfLast7Days) return "Previous 7 days";
  return "Older";
}

export function groupChatsByDate(
  items: ChatSummary[],
  now: Date
): Array<{ label: ChatDateGroup; chats: ChatSummary[] }> {
  const order: ChatDateGroup[] = ["Today", "Yesterday", "Previous 7 days", "Older"];
  const buckets = new Map<ChatDateGroup, ChatSummary[]>(
    order.map((label) => [label, []])
  );

  for (const item of items) {
    const group = getChatDateGroup(item.updatedAt, now);
    buckets.get(group)?.push(item);
  }

  return order
    .map((label) => ({ label, chats: buckets.get(label) ?? [] }))
    .filter((group) => group.chats.length > 0);
}
