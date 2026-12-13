"use client";

import React from 'react';
import { clipVideoUrl } from '@/lib/clips';
import SmartEmbed from './SmartEmbed';
import FarcasterCastEmbed from './FarcasterCastEmbed';
import { isCastGalleryUrl, parseCastGalleryImages } from '@/lib/cast-gallery';
import { parseFarcasterCastUrl } from '@/lib/cast-links';

// Extract YouTube video ID from various URL formats
function parseYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('?')[0];
    if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/shorts/')[1].split('?')[0];
      return u.searchParams.get('v');
    }
  } catch {}
  return null;
}

// Cast-link parsing lives in @/lib/cast-links; re-exported for existing callers.
export { parseFarcasterCastUrl, findFarcasterCastUrls } from '@/lib/cast-links';

function IpfsImagePreview({ url }: { url: string }) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => { setFailed(false); }, [url]);
  if (failed) return <SmartEmbed url={url} />;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block">
      <img src={url} alt="Cast image" className="max-w-full h-auto rounded-lg border border-zinc-800"
        loading="lazy" onError={() => setFailed(true)} />
    </a>
  );
}

export default function EmbedRenderer({ embed, index }: { embed: any; index: number }) {
  if (!embed) return null;

  const embedUrl: string = typeof embed === 'string' ? embed : embed.url;
  if (!embedUrl || typeof embedUrl !== 'string') return null;

  if (isCastGalleryUrl(embedUrl)) {
    let galleryImages: string[] = [];
    try {
      galleryImages = parseCastGalleryImages(new URL(embedUrl).searchParams.get('photos') ?? undefined);
    } catch {}

    return (
      <a href={embedUrl} target="_blank" rel="noopener noreferrer" className="block max-w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
        {galleryImages.length > 0 && (
          <div className="grid grid-cols-2 gap-1 p-1">
            {galleryImages.slice(0, 4).map((imageUrl, imageIndex) => (
              <img
                key={`${imageUrl}-${imageIndex}`}
                src={imageUrl}
                alt={`Gallery photo ${imageIndex + 1}`}
                loading="lazy"
                className="aspect-square w-full rounded-md object-cover"
                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            ))}
          </div>
        )}
        <div className="px-3 py-2 text-sm font-medium text-violet-300">
          {galleryImages.length
            ? `View all ${galleryImages.length} photos in Homiehouse`
            : 'View photo gallery in Homiehouse'}
        </div>
      </a>
    );
  }

  if (clipVideoUrl(embedUrl)) return <video src={embedUrl} controls playsInline preload="metadata" className="w-full max-h-[75dvh] rounded-lg bg-black" />;

  // IPFS CIDs have no file extension. Try the image without assuming all
  // IPFS content is media; non-images fall back to the regular link preview.
  try {
    const parsed = new URL(embedUrl);
    if (parsed.protocol === 'https:' &&
        (parsed.hostname === 'gateway.pinata.cloud' || parsed.hostname.endsWith('.mypinata.cloud')) &&
        parsed.pathname.startsWith('/ipfs/')) {
      return <IpfsImagePreview url={embedUrl} />;
    }
  } catch {}

  // Image
  let isQStorageObject = false;
  try {
    const host = new URL(embedUrl).hostname.toLowerCase();
    isQStorageObject = host.endsWith('.qstorage.quilibrium.com');
  } catch {}

  const isImage = isQStorageObject || /\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i.test(embedUrl) ||
    embedUrl.includes('imagedelivery.net') ||
    embedUrl.includes('imgur.com') ||
    embedUrl.includes('imgbb.com') ||
    embedUrl.includes('i.ibb.co') ||
    embedUrl.includes('cloudinary.com') ||
    embedUrl.includes('media.discordapp.net') ||
    embedUrl.includes('pbs.twimg.com');

  if (isImage) {
    return (
      <a href={embedUrl} target="_blank" rel="noopener noreferrer" className="block">
        <img
          src={embedUrl}
          alt="Cast embed"
          className="max-w-full h-auto rounded-lg border border-zinc-800"
          loading="lazy"
          onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      </a>
    );
  }

  // Video — mp4/webm/mov + HLS (.m3u8) + Farcaster stream CDN
  const isVideo = /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(embedUrl) ||
    embedUrl.includes('stream.farcaster.xyz') ||
    embedUrl.includes('video.farcaster.xyz');

  if (isVideo) {
    return (
      <video
        className="max-w-full w-full rounded-lg border border-zinc-800 bg-black"
        controls
        playsInline
      >
        <source src={embedUrl} type={embedUrl.includes('.m3u8') ? 'application/x-mpegURL' : undefined} />
      </video>
    );
  }

  if (!embedUrl.startsWith('http')) return null;

  // YouTube embed
  const youtubeId = parseYouTubeId(embedUrl);
  if (youtubeId) {
    return (
      <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, borderRadius: 12, overflow: 'hidden' }}>
        <iframe
          src={`https://www.youtube.com/embed/${youtubeId}`}
          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  // Farcaster cast link → inline quote-cast card
  const fc = parseFarcasterCastUrl(embedUrl);
  if (fc) {
    return <FarcasterCastEmbed hash={fc.hash} username={fc.username} originalUrl={embedUrl} />;
  }

  // SmartEmbed: probes for Frame + Snap in parallel, falls back to UrlPreview
  return <SmartEmbed url={embedUrl} />;
}
