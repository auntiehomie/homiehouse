import type { Metadata } from "next";
import { Suspense } from "react";
import HomeClient from "@/app/_page-clients/HomeClient";
import SentryErrorBoundary from "@/components/SentryErrorBoundary";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.lol";

export const metadata: Metadata = {
  title: "HomieHouse — Learn, keep, and share in the digital-first world",
  description:
    "Your cozy corner of the internet: learn to grow online, keep your notes yours, and share what you grow on Hypersnap.",
  alternates: { canonical: BASE_URL },
  openGraph: {
    type: "website",
    title: "HomieHouse — Learn, keep, and share in the digital-first world",
    description:
      "Your cozy corner of the internet: learn to grow online, keep your notes yours, and share what you grow on Hypersnap.",
    url: BASE_URL,
    siteName: "HomieHouse",
    images: [{ url: `${BASE_URL}/api/og`, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "HomieHouse — Learn, keep, and share in the digital-first world",
    description:
      "Your cozy corner of the internet: learn to grow online, keep your notes yours, and share what you grow on Hypersnap.",
    images: [`${BASE_URL}/api/og`],
  },
};

export default function HomePage() {
  return (
    <SentryErrorBoundary label="Home">
      <Suspense>
        <HomeClient />
      </Suspense>
    </SentryErrorBoundary>
  );
}
