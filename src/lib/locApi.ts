export type DispatchItem = {
  id: string;
  title: string;
  city: string[];
  date: string; // YYYYMMDD
  imageUrl: string;        // primary image (largest pre-baked IIIF size from API)
  imageUrls: string[];     // all available sizes, largest-first — used as fallback chain
  locUrl: string;
  isExactMatch: boolean;
  /** True when sourced from the CA search API — OCR text is guaranteed available */
  hasOcr?: boolean;
};

function buildApiUrl(state: string, dateOrYear: string): string {
  const stateSlug = state.toLowerCase();
  // /api/loc → https://www.loc.gov  (Vite proxy in dev, Vercel rewrite in prod)
  return `/api/loc/collections/chronicling-america/?dates=${dateOrYear}&fa=location_state:${encodeURIComponent(stateSlug)}&dl=page&fo=json`;
}

/**
 * Fetch + parse JSON under a single timeout that covers BOTH the network round-trip
 * AND the body download. Previously, the timer was cleared as soon as headers arrived,
 * leaving res.json() unguarded — a slow LOC response body could hang isLoading forever.
 *
 * Returns null when the server responds with a non-OK status (caller can fall through).
 * Throws 'CANCELLED' on external abort, or a user-facing timeout message on expiry.
 */
async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 7000,
  externalSignal?: AbortSignal
): Promise<any | null> {
  if (externalSignal?.aborted) throw new Error('CANCELLED');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  const cleanup = () => {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  };

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) { cleanup(); return null; }
    const data = await res.json(); // timer still active — body download is also guarded
    cleanup();
    return data;
  } catch (err: any) {
    cleanup();
    if (externalSignal?.aborted) throw new Error('CANCELLED');
    if (err.name === 'AbortError') {
      throw new Error('The archive is taking too long to respond. Try a different date or state.');
    }
    throw err;
  }
}

/**
 * HEAD-only check — just needs response headers, no body. Kept separate so
 * checkOcrAvailable can probe quickly without the overhead of parsing JSON.
 */
async function fetchWithTimeout(
  url: string,
  timeoutMs = 6000,
  externalSignal?: AbortSignal
): Promise<Response> {
  if (externalSignal?.aborted) throw new Error('CANCELLED');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  const cleanup = () => {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  };

  try {
    const res = await fetch(url, { signal: controller.signal });
    cleanup();
    return res;
  } catch (err: any) {
    cleanup();
    if (externalSignal?.aborted) throw new Error('CANCELLED');
    if (err.name === 'AbortError') {
      throw new Error('The archive is taking too long to respond. Try a different date or state.');
    }
    throw err;
  }
}

/**
 * Check between async steps whether the external signal has been fired.
 * Throws 'CANCELLED' so the caller can break cleanly.
 */
function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('CANCELLED');
}

/**
 * Normalize a raw LOC item ID (which may be a full URL, protocol-relative URL,
 * or bare path) into just the pathname, suitable for appending to
 * chroniclingamerica.loc.gov.
 */
function normalizeItemPath(raw: string): string {
  if (!raw) return '';
  try {
    if (raw.startsWith('//') || raw.startsWith('http')) {
      return new URL(raw.startsWith('//') ? 'https:' + raw : raw).pathname;
    }
  } catch {
    // fall through — return as-is
  }
  return raw;
}

/**
 * Derive the word-coordinates service segment path from a Chronicling America
 * IIIF image URL. Both the image service and the text service live on tile.loc.gov
 * (CORS open) and share the same colon-separated identifier — we just swap the
 * separator and add ".xml".
 *
 * IIIF: .../iiif/service:ndnp:{state}:{batch}:data:{lccn}:{reel}:{date}{ed}:{seq}/full/…
 * WC:   /service/ndnp/{state}/{batch}/data/{lccn}/{reel}/{date}{ed}/{seq}.xml
 *
 * Returns "" when the URL doesn't match the expected pattern.
 */
function extractWcSegment(imageUrl: string): string {
  const m = imageUrl.match(/\/iiif\/(service:[^/]+)\/full\//);
  if (!m) return '';
  return '/' + m[1].replace(/:/g, '/') + '.xml';
}

/**
 * Build the word-coordinates URL for a newspaper page.
 * Three required params: segment, format=alto_xml, full_text=1.
 * tile.loc.gov does NOT have CORS headers on text-services, so in dev we piggyback
 * on the already-active /api/loc-img proxy (target: tile.loc.gov, changeOrigin: true).
 * In production a server-side proxy or edge function handles the same forwarding.
 */
function buildWcUrl(imageUrl: string): string {
  const segment = extractWcSegment(imageUrl);
  if (!segment) return '';
  const params = `segment=${segment}&format=alto_xml&full_text=1`;
  // /api/loc-img → https://tile.loc.gov  (Vite proxy in dev, Vercel rewrite in prod)
  return `/api/loc-img/text-services/word-coordinates-service?${params}`;
}

/**
 * Parse the word-coordinates JSON response to plain text.
 * Shape: { "<segment-path>": { "full_text": "...", height, width, words: [...] } }
 */
function extractTextFromWcJson(json: any): string {
  const keys = Object.keys(json);
  if (!keys.length) return '';
  return (json[keys[0]]?.full_text || '').trim();
}


/**
 * Quick check: does OCR text exist for this newspaper page?
 * Pass the IIIF imageUrl from DispatchItem — the segment path is derived from it.
 */
export async function checkOcrAvailable(imageUrl: string, externalSignal?: AbortSignal): Promise<boolean> {
  if (!imageUrl || externalSignal?.aborted) return false;
  const url = buildWcUrl(imageUrl);
  if (!url) return false;
  try {
    const res = await fetchWithTimeout(url, 6000, externalSignal);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Curated pool of well-digitized state/year combos with strong OCR coverage.
 * Used by fetchRandomDispatchWithOcr to maximise the hit rate.
 */
const OCR_POOL: { state: string; year: number }[] = [
  { state: 'New York',      year: 1912 },
  { state: 'New York',      year: 1918 },
  { state: 'Illinois',      year: 1903 },
  { state: 'Illinois',      year: 1915 },
  { state: 'Pennsylvania',  year: 1898 },
  { state: 'Pennsylvania',  year: 1910 },
  { state: 'Ohio',          year: 1905 },
  { state: 'Ohio',          year: 1920 },
  { state: 'California',    year: 1906 },
  { state: 'Virginia',      year: 1865 },
  { state: 'Massachusetts', year: 1900 },
  { state: 'Missouri',      year: 1917 },
  { state: 'Minnesota',     year: 1913 },
  { state: 'Oregon',        year: 1908 },
  { state: 'Indiana',       year: 1916 },
  { state: 'Colorado',      year: 1909 },
  { state: 'Wisconsin',     year: 1911 },
  { state: 'Georgia',       year: 1907 },
];

/**
 * Fetch a random dispatch page that is confirmed to have OCR text.
 * Uses the proven LOC Collections API (same as fetchDispatch) then verifies
 * OCR availability directly — no reliance on any deprecated endpoints.
 */
export async function fetchRandomDispatchWithOcr(signal?: AbortSignal): Promise<DispatchItem> {
  const entry = OCR_POOL[Math.floor(Math.random() * OCR_POOL.length)];
  // Generate a random date within the chosen year (use 28-day max to avoid month-end edge cases)
  const month = String(Math.floor(Math.random() * 12) + 1).padStart(2, '0');
  const day   = String(Math.floor(Math.random() * 28) + 1).padStart(2, '0');
  const dateStr = `${entry.year}${month}${day}`;

  checkCancelled(signal);

  // fetchDispatch uses the LOC Collections API — the same proven path as regular searches.
  // formatItem now stores the lccn-format id (from item.url), so checkOcrAvailable
  // will construct the correct OCR URL.
  const result = await fetchDispatch(entry.state, dateStr, signal);

  checkCancelled(signal);

  const hasOcr = await checkOcrAvailable(result.imageUrl, signal);
  if (!hasOcr) throw new Error('No OCR text available for this page — try another.');

  return { ...result, hasOcr: true };
}

/**
 * Fetch OCR plain-text for a newspaper page.
 * Pass the IIIF imageUrl from DispatchItem.
 */
export async function fetchOcrText(imageUrl: string): Promise<string> {
  const url = buildWcUrl(imageUrl);
  if (!url) throw new Error('Text not available for this page.');

  const json = await fetchJsonWithTimeout(url, 12000);
  if (!json) throw new Error('Text not available for this page.');
  const text = extractTextFromWcJson(json);
  if (!text) throw new Error('Text not available for this page.');
  return text;
}

/**
 * Fetch a dispatch item. Accepts an optional AbortSignal so the caller
 * (home button, global timer) can cancel mid-flight instantly.
 */
export async function fetchDispatch(
  state: string,
  dateYYYYMMDD: string,
  signal?: AbortSignal
): Promise<DispatchItem> {
  const dateFormatted = `${dateYYYYMMDD.substring(0, 4)}-${dateYYYYMMDD.substring(4, 6)}-${dateYYYYMMDD.substring(6, 8)}`;
  const url = buildApiUrl(state, dateFormatted);

  const withImage = (pool: any[]) => pool.filter(r => extractImageUrl(r) !== '');

  try {
    // ── Tier 1: exact date ──────────────────────────────────────────────
    checkCancelled(signal);
    let results: any[] = [];
    try {
      const data = await fetchJsonWithTimeout(url, 7000, signal);
      if (data) results = data.results || [];
    } catch (err: any) {
      if (err.message === 'CANCELLED') throw err;
      // timeout — fall through silently
    }

    const frontPages = results.filter(
      r => r.title?.startsWith('Image 1 of ') || r.number_page?.includes?.('0000000001')
    );
    const bestExact = withImage(frontPages)[0] ?? withImage(results)[0];
    if (bestExact) return formatItem(bestExact);

    // ── Tier 2: whole year ──────────────────────────────────────────────
    checkCancelled(signal);
    const year = dateYYYYMMDD.substring(0, 4);
    let yearResults: any[] = [];
    try {
      const data = await fetchJsonWithTimeout(buildApiUrl(state, year), 7000, signal);
      if (data) yearResults = data.results || [];
    } catch (err: any) {
      if (err.message === 'CANCELLED') throw err;
    }

    if (yearResults.length > 0) {
      const yearFront = yearResults.filter(
        r => r.title?.startsWith('Image 1 of ') || r.number_page?.includes?.('0000000001')
      );
      const pool = yearFront.length > 0 ? yearFront : yearResults;
      const candidates = withImage(pool);
      if (candidates.length > 0) {
        const target = parseInt(dateYYYYMMDD, 10);
        const closest = candidates.reduce((best, item) => {
          const d = Math.abs(parseInt((item.date || '0').replace(/-/g, ''), 10) - target);
          const bd = Math.abs(parseInt((best.date || '0').replace(/-/g, ''), 10) - target);
          return d < bd ? item : best;
        });
        return formatItem(closest, false);
      }
    }

    // ── Tier 3: all time for this state ─────────────────────────────────
    checkCancelled(signal);
    let allTimeResults: any[] = [];
    try {
      const data = await fetchJsonWithTimeout(buildApiUrl(state, '1770-1963'), 7000, signal);
      if (data) allTimeResults = data.results || [];
    } catch (err: any) {
      if (err.message === 'CANCELLED') throw err;
    }

    if (allTimeResults.length === 0) {
      throw new Error(`No newspapers found for ${state}.`);
    }

    const allFront = allTimeResults.filter(
      r => r.title?.startsWith('Image 1 of ') || r.number_page?.includes?.('0000000001')
    );
    const allPool = withImage(allFront.length > 0 ? allFront : allTimeResults);
    if (allPool.length === 0) {
      throw new Error(`No digitized images found for ${state}. Try a different state.`);
    }
    return formatItem(allPool[0], false);

  } catch (error: any) {
    throw new Error(error.message || 'Failed to fetch from Library of Congress');
  }
}

/**
 * Extract all valid IIIF image URLs for an item, largest-first.
 * We use the API's own pre-baked percentage sizes (pct:12.5, pct:6.25, …)
 * rather than transforming to a pixel width like 800, — the API URLs are
 * guaranteed to exist; custom pixel sizes can silently 404 on the IIIF server.
 */
function extractImageUrls(item: any): string[] {
  if (!item.image_url || !Array.isArray(item.image_url)) return [];
  const valid = item.image_url
    .filter((u: string) =>
      u.includes('/iiif/') &&
      !u.includes('word-coordinates') &&
      !u.endsWith('.xml') &&
      u.includes('/full/')
    )
    .map((u: string) => u.split('#')[0]); // strip hash metadata
  // Reverse so largest (last in API array) comes first
  return valid.slice().reverse();
}

function extractImageUrl(item: any): string {
  const urls = extractImageUrls(item);
  return urls[0] ?? '';
}

/**
 * Extract a Chronicling America path from a service:newspapers: IIIF image URL.
 * Only works for the service:newspapers: variant — returns "" otherwise.
 * Example: service:newspapers:sn83030214:00175048560:1912041401:0001
 *       → /lccn/sn83030214/1912-04-14/ed-1/seq-1/
 */
function extractOcrPath(imageUrl: string): string {
  const m = imageUrl.match(/\/iiif\/service:newspapers:([^:]+):[^:]+:(\d{8})(\d{2}):0*(\d+)\/full\//);
  if (!m) return '';
  const [, lccn, date, ed, seq] = m;
  const formattedDate = `${date.substring(0, 4)}-${date.substring(4, 6)}-${date.substring(6, 8)}`;
  return `/lccn/${lccn}/${formattedDate}/ed-${parseInt(ed, 10)}/seq-${parseInt(seq, 10)}/`;
}

function formatItem(item: any, isExactMatch = true): DispatchItem {
  const rawTitle = item.title || 'Unknown Publication';
  const title = rawTitle.replace(/^Image \d+ of /, '').trim();
  let locUrl = item.url || item.id || '';
  if (locUrl.startsWith('//')) locUrl = 'https:' + locUrl;
  else if (locUrl.startsWith('/')) locUrl = 'https://www.loc.gov' + locUrl;

  const imageUrls = extractImageUrls(item);
  const imageUrl = imageUrls[0] ?? '';

  // Primary: use the LOC API's explicit structured fields — these map directly to the
  // Chronicling America OCR URL format and work for ALL IIIF path variants (service:ndnp:
  // and service:newspapers: alike).
  const lccn    = item.number_lccn?.[0];
  const edition = item.number_edition?.[0] || '1';
  const pageNum = parseInt(item.number_page?.[0] || '0', 10);
  // item.date is already YYYY-MM-DD from the LOC API
  const itemDate = item.date;

  let id: string;
  if (lccn && itemDate && pageNum > 0) {
    id = `/lccn/${lccn}/${itemDate}/ed-${edition}/seq-${pageNum}/`;
  } else {
    // Fallback: parse IIIF image URL (only works for service:newspapers: format)
    // or normalise item.id/item.url as a last resort.
    const ocrFromIiif = extractOcrPath(imageUrl);
    const rawId = item.id || item.url || '';
    id = ocrFromIiif || normalizeItemPath(rawId).replace(/\/?$/, '/');
  }

  return {
    id,
    title,
    city: item.location_city || [],
    date: item.date ? item.date.replace(/-/g, '') : '',
    imageUrl,
    imageUrls,
    locUrl,
    isExactMatch,
  };
}
