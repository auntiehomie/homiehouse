import { NextResponse } from "next/server";
import { dailyHook } from "@/lib/quick-lesson";

/**
 * Today's feed lesson: one course's opening question. The client sends its
 * day number so the response can be cached per day at the edge.
 */
export async function GET(request: Request) {
  const raw = Number(new URL(request.url).searchParams.get("day"));
  const day =
    Number.isInteger(raw) && raw > 0
      ? raw
      : Math.floor(Date.now() / 86_400_000);
  const hook = dailyHook(new Date(day * 86_400_000));
  if (!hook) return NextResponse.json({ hook: null }, { status: 404 });
  return NextResponse.json(
    { hook },
    {
      headers: {
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600",
      },
    },
  );
}
