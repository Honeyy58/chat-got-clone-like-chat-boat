import { NextResponse } from "next/server";
import { applyActorCookies, resolveActor } from "@/lib/actor";
import {
  databaseErrorResponse,
  deleteChat,
  getChatWithMessages,
  renameChat,
} from "@/lib/chat-store";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  let resolution: Awaited<ReturnType<typeof resolveActor>> | null = null;
  try {
    resolution = await resolveActor();
    const { id } = await context.params;
    const result = await getChatWithMessages(resolution.actor, id);
    if (!result) {
      return applyActorCookies(
        NextResponse.json({ error: "Chat not found." }, { status: 404 }),
        resolution
      );
    }
    return applyActorCookies(NextResponse.json(result), resolution);
  } catch (error) {
    const res = databaseErrorResponse(error);
    return resolution ? applyActorCookies(res, resolution) : res;
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  let resolution: Awaited<ReturnType<typeof resolveActor>> | null = null;
  try {
    resolution = await resolveActor();
    const { id } = await context.params;
    let body: { title?: unknown };
    try {
      body = (await req.json()) as { title?: unknown };
    } catch {
      return applyActorCookies(
        NextResponse.json(
          { error: "Invalid JSON request body." },
          { status: 400 }
        ),
        resolution
      );
    }

    if (typeof body.title !== "string" || !body.title.trim()) {
      return applyActorCookies(
        NextResponse.json(
          { error: "A non-empty chat title is required." },
          { status: 400 }
        ),
        resolution
      );
    }

    const updated = await renameChat(resolution.actor, id, body.title);
    if (!updated) {
      return applyActorCookies(
        NextResponse.json({ error: "Chat not found." }, { status: 404 }),
        resolution
      );
    }
    return applyActorCookies(NextResponse.json({ chat: updated }), resolution);
  } catch (error) {
    const res = databaseErrorResponse(error);
    return resolution ? applyActorCookies(res, resolution) : res;
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  let resolution: Awaited<ReturnType<typeof resolveActor>> | null = null;
  try {
    resolution = await resolveActor();
    const { id } = await context.params;
    const deleted = await deleteChat(resolution.actor, id);
    if (!deleted) {
      return applyActorCookies(
        NextResponse.json({ error: "Chat not found." }, { status: 404 }),
        resolution
      );
    }
    return applyActorCookies(NextResponse.json({ deleted: true }), resolution);
  } catch (error) {
    const res = databaseErrorResponse(error);
    return resolution ? applyActorCookies(res, resolution) : res;
  }
}
