import { NextResponse, type NextRequest } from "next/server";
import { findDrill, findResult } from "@/lib/server/drills";

// Pages start streaming with a 200 before they can look a link up, so a real 404 has to be decided here.
export async function proxy(request: NextRequest) {
  const [, kind, token = ""] = request.nextUrl.pathname.split("/");
  try {
    const found = kind === "d" ? await findDrill(token) : await findResult(token);
    if (found) return NextResponse.next();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Unknown error");
    return new NextResponse("Please try again in a few minutes.\nСпробуйте ще раз за кілька хвилин.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  // No page has this address, so every dead link gets the same "not found" page.
  return NextResponse.rewrite(new URL("/link-not-found", request.url));
}

export const config = { matcher: ["/d/:path*", "/r/:path*"] };
