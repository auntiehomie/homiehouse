import { NextResponse } from "next/server";
import { buildFeed } from "@/lib/course-feed";

export function GET() {
  return new NextResponse(buildFeed(), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
