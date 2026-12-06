import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { GUEST_COOKIE_NAME } from "@/lib/actor";

export default clerkMiddleware(async (auth, request) => {
  const { userId } = await auth();
  const hasGuestCookie = Boolean(
    request.cookies.get(GUEST_COOKIE_NAME)?.value?.trim()
  );

  if (!userId && !hasGuestCookie) {
    const response = NextResponse.next();
    response.cookies.set(GUEST_COOKIE_NAME, crypto.randomUUID(), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
