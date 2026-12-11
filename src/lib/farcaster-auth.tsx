"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import {
  getPendingDisplayName,
  isPlaceholderName,
  pickDisplayName,
  retryPendingDisplayName,
} from "@/lib/display-name";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FarcasterProfile {
  fid: number;
  username: string | null;
  displayName: string | null;
  pfpUrl: string | null;
}

export interface FarcasterAuthState {
  fid: number | null;
  username: string | null;
  displayName: string | null;
  pfpUrl: string | null;
  isAuthenticated: boolean;
  isAuthenticating: boolean;
  signIn: (fid: number) => Promise<void>;
  signOut: () => void;
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const FarcasterAuthContext = createContext<FarcasterAuthState>({
  fid: null,
  username: null,
  displayName: null,
  pfpUrl: null,
  isAuthenticated: false,
  isAuthenticating: false,
  signIn: async () => {},
  signOut: () => {},
});

export function useFarcasterAuth(): FarcasterAuthState {
  return useContext(FarcasterAuthContext);
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function FarcasterAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [fid, setFid] = useState<number | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [pfpUrl, setPfpUrl] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // ── Read profile + check signer state ──

  const refreshAuth = useCallback(() => {
    try {
      const sessionRaw = sessionStorage.getItem("hh_session_v1");
      const session = sessionRaw ? JSON.parse(sessionRaw) : null;
      const sessionValid =
        !!session?.fid && Number(session.expiresAt) > Date.now();
      const raw = localStorage.getItem("hh_profile");
      if (raw) {
        const profile = JSON.parse(raw);
        if (profile?.fid && typeof profile.fid === "number") {
          setFid(profile.fid);
          setUsername(profile.username || null);
          setDisplayName(profile.displayName || null);
          setPfpUrl(profile.pfpUrl || null);

          // Check if signer key exists and is approved
          const signerRaw = localStorage.getItem(`signer_${profile.fid}`);
          if (signerRaw) {
            const signer = JSON.parse(signerRaw);
            setIsAuthenticated(
              (sessionValid && Number(session.fid) === profile.fid) ||
                (signer.status === "approved" && !!signer.private_key),
            );
          } else {
            setIsAuthenticated(
              sessionValid && Number(session.fid) === profile.fid,
            );
          }
          return;
        }
      }
      if (sessionValid) {
        setFid(Number(session.fid));
        setUsername(null);
        setDisplayName(null);
        setPfpUrl(null);
        setIsAuthenticated(true);
        return;
      }
    } catch {
      // corrupted storage — treat as signed-out
    }
    setFid(null);
    setUsername(null);
    setDisplayName(null);
    setPfpUrl(null);
    setIsAuthenticated(false);
  }, []);

  useEffect(() => {
    refreshAuth();

    const onSignerApproved = () => {
      refreshAuth();
      setIsAuthenticating(false);
    };
    const onAuthChanged = () => refreshAuth();

    window.addEventListener("hh:signer:approved", onSignerApproved);
    window.addEventListener("hh:auth:changed", onAuthChanged);
    // A display name saved in Settings or published later updates hh_profile.
    window.addEventListener("hh:profile:updated", onAuthChanged);
    return () => {
      window.removeEventListener("hh:signer:approved", onSignerApproved);
      window.removeEventListener("hh:auth:changed", onAuthChanged);
      window.removeEventListener("hh:profile:updated", onAuthChanged);
    };
  }, [refreshAuth]);

  // Publish a display name that couldn't be published earlier (e.g. right
  // after signup), retrying with backoff while the app is open.
  useEffect(() => {
    if (!fid) return;
    const retry = () => {
      void retryPendingDisplayName(fid);
    };
    retry();
    const timer = window.setInterval(retry, 60_000);
    window.addEventListener("hh:signer:approved", retry);
    window.addEventListener("online", retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("hh:signer:approved", retry);
      window.removeEventListener("online", retry);
    };
  }, [fid]);

  // Revalidate the cached profile against Hypersnap so updated names and PFPs
  // appear without requiring the user to sign out and back in.
  useEffect(() => {
    if (!fid) return;
    let active = true;
    fetch(`/api/profile?fid=${encodeURIComponent(String(fid))}`, {
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((fresh) => {
        if (!active || !fresh?.fid || Number(fresh.fid) !== fid) return;
        try {
          const raw = localStorage.getItem("hh_profile");
          const current = raw ? JSON.parse(raw) : null;
          if (!current || Number(current.fid) !== fid) return;
          // Native Hypersnap accounts have no username, and until a display name
          // is published the network only has placeholders like "fid:123".
          // Never let those replace a name the user chose.
          const updated = {
            ...current,
            username: isPlaceholderName(fresh.username, fid)
              ? isPlaceholderName(current.username, fid)
                ? ""
                : current.username
              : fresh.username,
            displayName: pickDisplayName(
              fid,
              fresh.display_name,
              fresh.username,
              getPendingDisplayName(fid),
              current.displayName,
            ),
            pfpUrl: fresh.pfp_url || current.pfpUrl || "",
            bio: fresh.profile?.bio?.text || current.bio || "",
            verified_addresses:
              fresh.verified_addresses || current.verified_addresses,
          };
          if (JSON.stringify(updated) === JSON.stringify(current)) return;
          localStorage.setItem("hh_profile", JSON.stringify(updated));
          setUsername(updated.username || null);
          setDisplayName(updated.displayName || null);
          setPfpUrl(updated.pfpUrl || null);
          window.dispatchEvent(new Event("hh:profile:updated"));
        } catch {
          // A malformed cached profile should not break a valid session.
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fid]);

  // ── signIn: fetch profile → trigger signer creation ──

  const signIn = useCallback(async (targetFid: number) => {
    setIsAuthenticating(true);
    try {
      const res = await fetch(`/api/profile?fid=${targetFid}`);
      if (res.ok) {
        const data = await res.json();
        const profile: FarcasterProfile = {
          fid: targetFid,
          username: isPlaceholderName(data.username, targetFid)
            ? null
            : data.username,
          displayName:
            pickDisplayName(
              targetFid,
              data.display_name,
              data.username,
              getPendingDisplayName(targetFid),
            ) || null,
          pfpUrl: data.pfp_url || null,
        };
        localStorage.setItem("hh_profile", JSON.stringify(profile));
        setFid(profile.fid);
        setUsername(profile.username);
        setDisplayName(profile.displayName);
        setPfpUrl(profile.pfpUrl);
      }
    } catch {
      // continue with signer creation even if profile fetch fails
    }
    window.dispatchEvent(
      new CustomEvent("hh:request:signer", { detail: { fid: targetFid } }),
    );
  }, []);

  // ── signOut: clear localStorage state ──

  const signOut = useCallback(() => {
    try {
      const sessionRaw = sessionStorage.getItem("hh_session_v1");
      const session = sessionRaw ? JSON.parse(sessionRaw) : null;
      if (session?.token) {
        void fetch("/api/auth/session", {
          method: "DELETE",
          headers: { "x-session-token": session.token },
        }).catch(() => {});
      }
      sessionStorage.removeItem("hh_session_v1");
      const raw = localStorage.getItem("hh_profile");
      if (raw) {
        const profile = JSON.parse(raw);
        if (profile?.fid) {
          localStorage.removeItem(`signer_${profile.fid}`);
        }
      }
      localStorage.removeItem("hh_profile");
    } catch {
      // best-effort cleanup
    }
    setFid(null);
    setUsername(null);
    setDisplayName(null);
    setPfpUrl(null);
    setIsAuthenticated(false);
    setIsAuthenticating(false);
    window.dispatchEvent(new Event("hh:auth:changed"));
  }, []);

  return (
    <FarcasterAuthContext.Provider
      value={{
        fid,
        username,
        displayName,
        pfpUrl,
        isAuthenticated,
        isAuthenticating,
        signIn,
        signOut,
      }}
    >
      {children}
    </FarcasterAuthContext.Provider>
  );
}
