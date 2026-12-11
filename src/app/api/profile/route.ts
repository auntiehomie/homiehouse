import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import {
  fetchUserByUsername,
  fetchUserByFid,
  fetchUserCastsPage,
  getHypersnapReadDiagnostics,
} from "@/lib/hypersnap";
import { handleApiError } from "@/lib/errors";
import { fetchHypersnapUserData } from "@/lib/hypersnap-user-data";
import { enrichAuthors, rememberUserData } from "@/lib/enrich-authors";
import { isPlaceholderName } from "@/lib/placeholder-name";
import { createApiLogger } from "@/lib/logger";
import { validateFid, validateUsername } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const logger = createApiLogger("/profile");
  logger.start();

  try {
    // Rate limit: 30 requests/minute per IP
    const forwarded = request.headers.get("x-forwarded-for");
    const ip = forwarded?.split(",")[0]?.trim() || "unknown";
    const { success: rateLimitOk } = await rateLimit(`profile:${ip}`, 30, 60);
    if (!rateLimitOk) {
      return NextResponse.json({ error: "Rate limited" }, { status: 429 });
    }
    const { searchParams } = new URL(request.url);
    const fidParam = searchParams.get("fid");
    const usernameParam = searchParams.get("username");
    const includeCasts = searchParams.get("casts") === "true";

    if (!fidParam && !usernameParam) {
      return NextResponse.json(
        { error: "Either fid or username is required" },
        { status: 400 },
      );
    }

    logger.info("Fetching profile", {
      fid: fidParam,
      username: usernameParam,
      includeCasts,
    });

    let user;
    let userFid: number | undefined;

    if (usernameParam) {
      const username = validateUsername(usernameParam);
      const data = await fetchUserByUsername(username);
      user = data.user;
      userFid = user?.fid || user?.id;
      logger.info("Fetched by username", {
        hasUser: !!user,
        extractedFid: userFid,
      });
    } else if (fidParam) {
      userFid = validateFid(fidParam);
      const data = await fetchUserByFid(userFid);
      user = data.user;
      logger.info("Fetched by FID", { hasUser: !!user, fidParam, userFid });
    }

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Native Hypersnap accounts come back from the bulk endpoint with only a
    // placeholder name and no picture. Read their signed profile messages
    // directly so published display names and pictures show up.
    const resolvedFid = Number(userFid);
    if (
      Number.isSafeInteger(resolvedFid) &&
      resolvedFid > 0 &&
      (isPlaceholderName(user.display_name, resolvedFid) ||
        !user.pfp_url ||
        isPlaceholderName(user.username, resolvedFid))
    ) {
      const extra = await fetchHypersnapUserData(resolvedFid);
      rememberUserData(resolvedFid, extra);
      // Native accounts (placeholder username) are only described by these
      // signed messages, so their values win; elsewhere they only fill gaps.
      const native = isPlaceholderName(user.username, resolvedFid);
      const bioText = user.profile?.bio?.text;
      user = {
        ...user,
        display_name:
          (native && extra.displayName) ||
          (isPlaceholderName(user.display_name, resolvedFid)
            ? extra.displayName
            : null) ||
          user.display_name,
        pfp_url: (native && extra.pfpUrl) || user.pfp_url || extra.pfpUrl,
        profile:
          extra.bio !== undefined && (native || !bioText)
            ? { ...user.profile, bio: { text: extra.bio } }
            : user.profile,
      };
    }

    logger.info("User data from Hypersnap", {
      extractedFid: userFid,
      userFidField: user?.fid,
      hasFid: userFid !== undefined,
    });

    // Optionally fetch user's casts
    let casts = null;
    let next = null;
    let castsUnavailable = false;
    let castHistoryReadNode = null;
    if (includeCasts && userFid) {
      try {
        logger.info("Fetching user casts", { fid: userFid });
        const page = await fetchUserCastsPage(
          userFid,
          25,
          searchParams.get("cursor") || undefined,
        );
        casts = page.casts;
        if (Array.isArray(casts)) {
          // Author feeds can include only the parent author's FID, which leaves
          // profile cards rendering the incomplete label "replying to @".
          // Resolve each distinct parent FID once before returning the page.
          const parentFids = [
            ...new Set(
              casts.flatMap((cast: any) => {
                const parentAuthor = cast?.parent_author;
                const fid = Number(
                  parentAuthor?.fid ?? cast?.parent_author_fid,
                );
                return Number.isSafeInteger(fid) &&
                  fid > 0 &&
                  !parentAuthor?.username
                  ? [fid]
                  : [];
              }),
            ),
          ];
          const parentUsers = new Map<number, any>();
          await Promise.all(
            parentFids.map(async (fid) => {
              try {
                const result = await fetchUserByFid(fid);
                if (result?.user) parentUsers.set(fid, result.user);
              } catch {
                // Keep the reply and its parent FID available if lookup fails.
              }
            }),
          );
          casts = casts.map((cast: any) => {
            const fid = Number(
              cast?.parent_author?.fid ?? cast?.parent_author_fid,
            );
            const parentUser = parentUsers.get(fid);
            if (!parentUser) return cast;
            return {
              ...cast,
              parent_author: {
                ...cast.parent_author,
                fid,
                username: cast.parent_author?.username || parentUser.username,
                display_name:
                  cast.parent_author?.display_name || parentUser.display_name,
              },
            };
          });
        }
        next = page.next ?? null;
        castHistoryReadNode = getHypersnapReadDiagnostics(page);
        logger.info("Casts fetched", { count: casts.length });
      } catch (error) {
        logger.warn("Failed to fetch casts", { error: String(error) });
        // Profile identity should remain available when the author's feed is
        // temporarily unavailable on both Hypersnap nodes.
        casts = [];
        castsUnavailable = true;
      }
    }

    logger.success("Profile fetched", { fid: userFid });
    logger.end();

    // Normalize and ensure required fields are always present
    const normalizedUser = {
      fid: userFid || 0,
      username: user?.username || `user_${userFid}`,
      display_name: user?.display_name || user?.username || "Unknown User",
      pfp_url: user?.pfp_url || "",
      follower_count:
        typeof user?.follower_count === "number" ? user.follower_count : 0,
      following_count:
        typeof user?.following_count === "number" ? user.following_count : 0,
      verified_addresses: user?.verified_addresses || { eth_addresses: [] },
      power_badge: user?.power_badge || false,
      profile: user?.profile || { bio: { text: "" } },
    };

    logger.info("Sending normalized profile", {
      fid: normalizedUser.fid,
      username: normalizedUser.username,
      displayName: normalizedUser.display_name,
    });

    if (casts) await enrichAuthors(casts);
    return NextResponse.json(
      {
        ...normalizedUser,
        casts,
        next,
        castsUnavailable,
        ...(includeCasts ? { castHistoryReadNode } : {}),
      },
      {
        headers: {
          "Cache-Control": includeCasts
            ? "no-store"
            : "public, s-maxage=120, stale-while-revalidate=300",
        },
      },
    );
  } catch (error: any) {
    logger.error("Failed to fetch profile", error);
    return handleApiError(error, "GET /profile");
  }
}
