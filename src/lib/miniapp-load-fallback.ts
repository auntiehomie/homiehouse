// Some sites refuse to be shown inside another app (X-Frame-Options or a CSP
// frame-ancestors rule). Browsers then leave the Mini App sheet blank white,
// and iOS Safari still fires the iframe's load event, so the host can't tell a
// refusal from a slow app. A Mini App built on the SDK calls
// sdk.actions.ready() once it has drawn; if that hasn't happened after this
// long, offer to open the page in the device browser instead.
export const MINI_APP_STALL_MS = 8000;

/** True when the sheet showing `url` should offer "Open in browser". */
export function shouldOfferBrowserFallback(params: {
  url: string | null;
  stalledUrl: string | null;
  readyUrl: string | null;
}): boolean {
  const { url, stalledUrl, readyUrl } = params;
  if (!url) return false;
  return stalledUrl === url && readyUrl !== url;
}
