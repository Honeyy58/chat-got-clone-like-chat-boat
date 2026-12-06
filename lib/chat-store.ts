import type { UIMessage } from "ai";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  ilike,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { NextResponse } from "next/server";
import { DatabaseNotConfiguredError, getDb } from "@/db";
import { chats, messages, type ChatRow } from "@/db/schema";
import {
  deriveChatTitle,
  getMessageText,
  type ChatSummary,
} from "@/lib/chat-utils";

export const GUEST_CHAT_LIMIT = 3;

export type ChatActor =
  | { type: "user"; userId: string }
  | { type: "guest"; guestId: string };

export class GuestLimitReachedError extends Error {
  constructor() {
    super(
      "You've used your 3 free guest chats. Sign in with Google or email to continue."
    );
    this.name = "GuestLimitReachedError";
  }
}

export class ChatAccessDeniedError extends Error {
  constructor() {
    super("You do not have permission to access this chat.");
    this.name = "ChatAccessDeniedError";
  }
}

function ownershipFilter(actor: ChatActor): SQL {
  if (actor.type === "user") {
    return eq(chats.userId, actor.userId);
  }
  return and(eq(chats.guestId, actor.guestId), isNull(chats.userId))!;
}

export function serializeChat(row: ChatRow): ChatSummary {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function migrateGuestChatsToUser(
  guestId: string,
  userId: string
): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  const db = getDb();
  await db
    .update(chats)
    .set({ userId, guestId: null })
    .where(and(eq(chats.guestId, guestId), isNull(chats.userId)));
}

export async function countActorChats(actor: ChatActor): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ total: count() })
    .from(chats)
    .where(ownershipFilter(actor));
  return Number(row?.total ?? 0);
}

export async function listChats(
  actor: ChatActor,
  query?: string
): Promise<ChatSummary[]> {
  const db = getDb();
  const ownerWhere = ownershipFilter(actor);
  const trimmed = query?.trim();

  if (!trimmed) {
    const rows = await db
      .select()
      .from(chats)
      .where(ownerWhere)
      .orderBy(desc(chats.updatedAt), desc(chats.createdAt));
    return rows.map(serializeChat);
  }

  const pattern = `%${escapeLikePattern(trimmed)}%`;
  const rows = await db
    .select()
    .from(chats)
    .where(
      and(
        ownerWhere,
        or(
          ilike(chats.title, pattern),
          exists(
            db
              .select({ id: messages.id })
              .from(messages)
              .where(
                and(
                  eq(messages.chatId, chats.id),
                  sql`${messages.parts}::text ILIKE ${pattern}`
                )
              )
          )
        )
      )
    )
    .orderBy(desc(chats.updatedAt), desc(chats.createdAt));

  return rows.map(serializeChat);
}

export async function createChat(
  actor: ChatActor,
  options?: { id?: string; title?: string }
): Promise<ChatSummary> {
  const db = getDb();
  if (actor.type === "guest") {
    const existingCount = await countActorChats(actor);
    if (existingCount >= GUEST_CHAT_LIMIT) {
      throw new GuestLimitReachedError();
    }
  }

  const id = options?.id?.trim() || crypto.randomUUID();
  const title = options?.title?.trim() || "New chat";
  const now = new Date();

  const [created] = await db
    .insert(chats)
    .values({
      id,
      userId: actor.type === "user" ? actor.userId : null,
      guestId: actor.type === "guest" ? actor.guestId : null,
      title,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return serializeChat(created);
}

export async function getChatWithMessages(
  actor: ChatActor,
  chatId: string
): Promise<{
  chat: ChatSummary;
  messages: UIMessage[];
} | null> {
  const db = getDb();
  const [chatRow] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, chatId), ownershipFilter(actor)))
    .limit(1);

  if (!chatRow) {
    return null;
  }

  const messageRows = await db
    .select()
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(asc(messages.createdAt), asc(messages.id));

  return {
    chat: serializeChat(chatRow),
    messages: messageRows.map((row) => ({
      id: row.id,
      role: row.role,
      parts: row.parts,
    })),
  };
}

export async function renameChat(
  actor: ChatActor,
  chatId: string,
  title: string
): Promise<ChatSummary | null> {
  const db = getDb();
  const cleanTitle = title.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!cleanTitle) {
    return null;
  }

  const [updated] = await db
    .update(chats)
    .set({ title: cleanTitle })
    .where(and(eq(chats.id, chatId), ownershipFilter(actor)))
    .returning();

  return updated ? serializeChat(updated) : null;
}

export async function deleteChat(
  actor: ChatActor,
  chatId: string
): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(chats)
    .where(and(eq(chats.id, chatId), ownershipFilter(actor)))
    .returning({ id: chats.id });
  return deleted.length > 0;
}

export async function ensureChatAndPersistUserMessage(params: {
  actor: ChatActor;
  chatId: string;
  uiMessages: UIMessage[];
  trigger?: string;
}): Promise<void> {
  const db = getDb();
  const { actor, chatId, uiMessages, trigger } = params;

  const firstUserMessage = uiMessages.find((m) => m.role === "user");
  const lastUserMessage = [...uiMessages]
    .reverse()
    .find((m) => m.role === "user");
  const autoTitle = firstUserMessage
    ? deriveChatTitle(getMessageText(firstUserMessage))
    : "New chat";
  const now = new Date();

  const [existingChat] = await db
    .select()
    .from(chats)
    .where(eq(chats.id, chatId))
    .limit(1);

  if (!existingChat) {
    if (actor.type === "guest") {
      const existingCount = await countActorChats(actor);
      if (existingCount >= GUEST_CHAT_LIMIT) {
        throw new GuestLimitReachedError();
      }
    }

    await db
      .insert(chats)
      .values({
        id: chatId,
        userId: actor.type === "user" ? actor.userId : null,
        guestId: actor.type === "guest" ? actor.guestId : null,
        title: autoTitle,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: chats.id });
  } else {
    const isOwner =
      actor.type === "user"
        ? existingChat.userId === actor.userId
        : existingChat.userId === null &&
          existingChat.guestId === actor.guestId;

    if (!isOwner) {
      throw new ChatAccessDeniedError();
    }

    const nextTitle =
      existingChat.title === "New chat" && autoTitle !== "New chat"
        ? autoTitle
        : existingChat.title;
    await db
      .update(chats)
      .set({ title: nextTitle, updatedAt: now })
      .where(and(eq(chats.id, chatId), ownershipFilter(actor)));
  }

  if (!lastUserMessage) {
    return;
  }

  const [existingUserRow] = await db
    .select()
    .from(messages)
    .where(eq(messages.id, lastUserMessage.id))
    .limit(1);

  if (!existingUserRow) {
    await db
      .insert(messages)
      .values({
        id: lastUserMessage.id,
        chatId,
        role: "user",
        parts: lastUserMessage.parts,
        createdAt: now,
      })
      .onConflictDoNothing({ target: messages.id });
  } else if (trigger === "regenerate-message") {
    await db
      .delete(messages)
      .where(
        and(
          eq(messages.chatId, chatId),
          gt(messages.createdAt, existingUserRow.createdAt)
        )
      );
  }
}

export async function persistAssistantMessage(
  actor: ChatActor,
  chatId: string,
  responseMessage: UIMessage
): Promise<void> {
  if (!responseMessage.parts || responseMessage.parts.length === 0) {
    return;
  }
  const db = getDb();
  const now = new Date(Date.now() + 1);
  const messageId = responseMessage.id || crypto.randomUUID();

  await db
    .insert(messages)
    .values({
      id: messageId,
      chatId,
      role: "assistant",
      parts: responseMessage.parts,
      createdAt: now,
    })
    .onConflictDoUpdate({
      target: messages.id,
      set: {
        parts: responseMessage.parts,
      },
    });

  await db
    .update(chats)
    .set({ updatedAt: now })
    .where(and(eq(chats.id, chatId), ownershipFilter(actor)));
}

export function databaseErrorResponse(error: unknown): NextResponse {
  if (error instanceof GuestLimitReachedError) {
    return NextResponse.json(
      { error: error.message, code: "GUEST_LIMIT_REACHED" },
      { status: 403 }
    );
  }
  if (error instanceof ChatAccessDeniedError) {
    return NextResponse.json(
      { error: error.message, code: "CHAT_ACCESS_DENIED" },
      { status: 403 }
    );
  }
  if (error instanceof DatabaseNotConfiguredError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }
  console.error("Database error:", error);
  return NextResponse.json(
    { error: "Database request failed. Check DATABASE_URL and database schema." },
    { status: 500 }
  );
}
