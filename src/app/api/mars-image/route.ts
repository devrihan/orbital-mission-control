import type { NextRequest } from "next/server";
import { isAllowedMarsImage } from "@/lib/mars";

export const dynamic = "force-dynamic";

/** Same-origin copy of a rover photo: mars.nasa.gov sends no CORS header, which would taint the postcard canvas. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url") ?? "";
  if (!isAllowedMarsImage(url)) return new Response("Image not allowed", { status: 400 });
  try {
    const res = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
    });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) throw new Error();
    return new Response(res.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Image unavailable", { status: 502 });
  }
}
