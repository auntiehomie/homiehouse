import ViewportSync from "@/components/ViewportSync";
import CastNavigationTracker from "@/components/CastNavigationTracker";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { FarcasterAuthProvider } from "../lib/farcaster-auth";
import MobileNav from "../components/MobileNav";
import ThemeSync from "../components/ThemeSync";
import ScrollToTop from "../components/ScrollToTop";
import LazyClientComponents from "../components/LazyClientComponents";
import PageTransition from "../components/PageTransition";
import { QueryProvider } from "../components/QueryProvider";
import { Analytics } from "@vercel/analytics/next";
import WagmiProviders from "@/components/WagmiProviders";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.lol";

// JSON-LD structured data for SEO
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "HomieHouse",
  url: BASE_URL,
  description:
    "Turn conversations into personalized lessons, plain English answers, and ideas you can build with.",
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${BASE_URL}/search?q={search_term_string}`,
    },
    "query-input": "required name=search_term_string",
  },
};

export const metadata: Metadata = {
  title: {
    default: "HomieHouse — Learn, cast, and connect",
    template: "%s | HomieHouse",
  },
  icons: {
    icon: [
      { url: "/homiehouse-favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/homiehouse-favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/homiehouse-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/homiehouse-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/homiehouse-apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    shortcut: "/homiehouse-favicon-32.png",
  },
  manifest: "/manifest.json",
  applicationName: "HomieHouse",
  appleWebApp: {
    capable: true,
    title: "HomieHouse",
    statusBarStyle: "black-translucent",
  },
  description:
    "Turn conversations into personalized lessons, plain English answers, and ideas you can build with.",
  keywords: [
    "social network",
    "social client",
    "decentralized social",
    "posts",
    "web3 social",
    "Ask Homie",
    "AI assistant",
    "knowledge base",
    "crypto social",
    "decentralized web",
    "blockchain social",
    "HomieHouse",
  ],
  metadataBase: new URL(BASE_URL),
  alternates: {
    canonical: BASE_URL,
    types: { "application/rss+xml": `${BASE_URL}/rss.xml` },
  },
  openGraph: {
    type: "website",
    siteName: "HomieHouse",
    title: "HomieHouse — Learn, cast, and connect",
    description:
      "Turn conversations into personalized lessons, plain English answers, and ideas you can build with.",
    url: BASE_URL,
    images: [
      {
        url: "/api/og",
        width: 1200,
        height: 630,
        alt: "HomieHouse — Learn, cast, and connect",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "HomieHouse — Learn, cast, and connect",
    description:
      "Turn conversations into personalized lessons, plain English answers, and ideas you can build with.",
    images: ["/api/og"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f8f8" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
  // Allow orientation changes — don't lock to portrait
};

// Farcaster auth context requires a live React tree and can't run in a
// static build worker — force-dynamic prevents Next.js from attempting to
// statically prerender any page through this layout.
export const dynamic = "force-dynamic";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('hh_theme');if(!t||t==='default')return;if(t==='custom'){var c=JSON.parse(localStorage.getItem('hh_custom_theme')||'{}'),s=document.documentElement.style;[['bgDark','--bg-dark'],['surface','--surface'],['textOnDark','--text-on-dark'],['accent','--accent'],['navBg','--nav-bg'],['btnPrimaryBg','--btn-primary-bg'],['btnPrimaryColor','--btn-primary-color']].forEach(function(p){if(c[p[0]])s.setProperty(p[1],c[p[0]]);});}else{document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`,
          }}
        />
        {/* Before first paint: tell the home page a signed-in visitor is here, so the server-rendered landing page stays hidden for them. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var p=JSON.parse(localStorage.getItem('hh_profile')||'null');if(p&&p.fid)document.documentElement.setAttribute('data-hh-signed-in','');}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {/* iOS PWA splash screens — required for clean launch experience */}
        <meta name="mobile-web-app-capable" content="yes" />
        <link
          rel="apple-touch-icon-precomposed"
          href="/apple-touch-icon-precomposed.png"
        />
        <link rel="apple-touch-startup-image" href="/splash.png" />
      </head>
      <body className={`antialiased`}>
        <ViewportSync />
        <WagmiProviders>
          <FarcasterAuthProvider>
            <QueryProvider>
              <PageTransition>
                <div className="hh-content-offset">{children}</div>
              </PageTransition>
            </QueryProvider>
            <CastNavigationTracker />
            <MobileNav />
            <ScrollToTop />
            <ThemeSync />
            <LazyClientComponents
              miniAppClientFid={Number(
                process.env.HOMIEHOUSELOL_FID || process.env.APP_FID || 0,
              )}
            />
          </FarcasterAuthProvider>
        </WagmiProviders>
        <Analytics />
      </body>
    </html>
  );
}
