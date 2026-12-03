/**
 * Every link HomieHouse puts into the world carries UTM tags, so Vercel
 * Analytics (UTM Parameters tab) shows which shares bring people in.
 * Links opened inside Farcaster clients and installed PWAs usually arrive with
 * no referrer, so without these tags that traffic is invisible.
 */

const OWN_HOSTS = new Set(['homiehouse.app', 'www.homiehouse.app', 'homiehouse.lol', 'www.homiehouse.lol']);

export type ShareSource = 'farcaster' | 'share_sheet' | 'copy_link';
export type ShareMedium = 'share' | 'bot';
export type ShareCampaign = 'cast' | 'course' | 'course_complete' | 'takeaway' | 'quiz' | 'homie_reply' | 'learning_checkin';

function isOwnHost(host: string, extraHost?: string) {
  const h = host.toLowerCase();
  return OWN_HOSTS.has(h) || (extraHost ? h === extraHost.toLowerCase() : false);
}

/**
 * Add utm_source/medium/campaign to a HomieHouse URL. Leaves other sites'
 * URLs, relative/invalid URLs, and URLs that already carry UTM tags untouched.
 */
export function withUtm(
  url: string,
  campaign: ShareCampaign,
  options: { source?: ShareSource; medium?: ShareMedium; content?: string; host?: string } = {},
): string {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return url; }
  const host = options.host ?? (typeof window !== 'undefined' ? window.location.host : undefined);
  if (!isOwnHost(parsed.host, host)) return url;
  if ([...parsed.searchParams.keys()].some(key => key.startsWith('utm_'))) return url;
  parsed.searchParams.set('utm_source', options.source ?? 'farcaster');
  parsed.searchParams.set('utm_medium', options.medium ?? 'share');
  parsed.searchParams.set('utm_campaign', campaign);
  if (options.content) parsed.searchParams.set('utm_content', options.content.slice(0, 64));
  return parsed.toString();
}
