import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { migrateGuestChatsToUser, type ChatActor } from "@/lib/chat-store";

export const GUEST_COOKIE_NAME = "chatgpt_clone_guest_id";
export const GUEST_CHAT_LIMIT = 3;

export interface ActorResolution {
  actor: ChatActor;
  setGuestCookieId: string | null;
  clearGuestCookie: boolean;
}

export async function resolveActor(): Promise<ActorResolution> {
  let userId: string | null = null;
  try {
    const authState = await auth();
    userId = authState.userId ?? null;
  } catch (error) {
    // Allow guest mode when Clerk keys are not yet configured locally.
    if (process.env.CLERK_SECRET_KEY) {
      throw error;
    }
  }

  const cookieStore = await cookies();
  const existingGuestId = cookieStore.get(GUEST_COOKIE_NAME)?.value?.trim();

  if (userId) {
    if (existingGuestId) {
      await migrateGuestChatsToUser(existingGuestId, userId);
    }
    return {
      actor: { type: "user", userId },
      setGuestCookieId: null,
      clearGuestCookie: Boolean(existingGuestId),
    };
  }

  if (existingGuestId) {
    return {
      actor: { type: "guest", guestId: existingGuestId },
      setGuestCookieId: null,
      clearGuestCookie: false,
    };
  }

  const newGuestId = crypto.randomUUID();
  return {
    actor: { type: "guest", guestId: newGuestId },
    setGuestCookieId: newGuestId,
    clearGuestCookie: false,
  };
}

export function applyActorCookies(
  response: NextResponse,
  resolution: ActorResolution
): NextResponse {
  if (resolution.setGuestCookieId) {
    response.cookies.set(GUEST_COOKIE_NAME, resolution.setGuestCookieId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === "production",
    });
  } else if (resolution.clearGuestCookie) {
    response.cookies.delete(GUEST_COOKIE_NAME);
  }
  return response;
}

export function buildActorSetCookieHeader(
  resolution: ActorResolution
): string | null {
  if (resolution.setGuestCookieId) {
    const parts = [
      `${GUEST_COOKIE_NAME}=${encodeURIComponent(resolution.setGuestCookieId)}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${60 * 60 * 24 * 365}`,
    ];
    if (process.env.NODE_ENV === "production") {
      parts.push("Secure");
    }
    return parts.join("; ");
  }
  if (resolution.clearGuestCookie) {
    return `${GUEST_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
  }
  return null;
}
