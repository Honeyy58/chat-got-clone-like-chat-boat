import { NextResponse } from "next/server";
import { applyActorCookies, GUEST_CHAT_LIMIT, resolveActor } from "@/lib/actor";
import {
  countActorChats,
  createChat,
  databaseErrorResponse,
  listChats,
} from "@/lib/chat-store";

export async function GET(req: Request) {
  let resolution: Awaited<ReturnType<typeof resolveActor>> | null = null;
  try {
    resolution = await resolveActor();
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") ?? undefined;
    const [items, totalCount] = await Promise.all([
      listChats(resolution.actor, query),
      countActorChats(resolution.actor),
    ]);

    const res = NextResponse.json({
      chats: items,
      actor: {
        type: resolution.actor.type,
        chatCount: totalCount,
        chatLimit: resolution.actor.type === "guest" ? GUEST_CHAT_LIMIT : null,
      },
    });
    return applyActorCookies(res, resolution);
  } catch (error) {
    const res = databaseErrorResponse(error);
    return resolution ? applyActorCookies(res, resolution) : res;
  }
}

export async function POST(req: Request) {
  let resolution: Awaited<ReturnType<typeof resolveActor>> | null = null;
  try {
    resolution = await resolveActor();
    let body: { id?: string; title?: string } = {};
    try {
      body = (await req.json()) as { id?: string; title?: string };
    } catch {
      body = {};
    }

    const chat = await createChat(resolution.actor, {
      id: typeof body.id === "string" ? body.id : undefined,
      title: typeof body.title === "string" ? body.title : undefined,
    });
    const res = NextResponse.json({ chat }, { status: 201 });
    return applyActorCookies(res, resolution);
  } catch (error) {
    const res = databaseErrorResponse(error);
    return resolution ? applyActorCookies(res, resolution) : res;
  }
}
