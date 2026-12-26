/* ClipClean pure URL sanitizer module (browser + Node CommonJS compatible). */
(function (root) {
  const TRACKING_EXACT = new Set([
    'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'yclid', 'msclkid', 'twclid',
    'igshid', 'igsh', 'mc_cid', 'mc_eid', 'mkt_tok', 'oly_anon_id', 'oly_enc_id',
    'rb_clickid', 's_kwcid', 'si', 'spm', 'scm', 'aff_id', 'affiliate_id',
    'hsctatracking', '_hsenc', '_hsmi'
  ]);

  const AMAZON_EXACT = new Set([
    'keywords', 'sr', 'qid', 'th', 'psc', 'crid', 'sprefix', 'dib', 'dib_tag',
    'ref', 'ref_', 'tag', 'linkcode', 'linkid', 'ascsubtag', 'pf_rd_r', 'pf_rd_p',
    'pd_rd_r', 'pd_rd_w', 'pd_rd_wg', 'cv_ct_cx'
  ]);

  const TRACKING_PREFIXES = ['utm_', 'ga_', 'pk_', 'mtm_', 'vero_', 'wicked'];

  function isAmazonHost(hostname) {
    return /(^|\.)(amazon|amzn)\./i.test(String(hostname || ''));
  }

  function isTrackingParam(key, hostname) {
    const k = String(key || '').toLowerCase();
    if (TRACKING_EXACT.has(k)) return true;
    if (hostname && isAmazonHost(hostname) && AMAZON_EXACT.has(k)) return true;
    return TRACKING_PREFIXES.some((p) => k.startsWith(p));
  }

  function normalizeInput(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    // Preserve explicit schemes so non-http(s) protocols like javascript:/ftp: are rejected cleanly.
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed;
    if (/^\/\//.test(trimmed)) return 'https:' + trimmed;
    return 'https://' + trimmed;
  }

  function cleanUrl(rawInput, customParams = []) {
    const raw = String(rawInput || '').trim();
    if (!raw) {
      return { ok: false, error: 'Paste a URL to clean.', original: '', cleaned: '', removed: [], kept: [], charsSaved: 0, changed: false };
    }

    const candidate = normalizeInput(raw);
    let parsed;
    try {
      parsed = new URL(candidate);
    } catch {
      return { ok: false, error: 'Invalid URL — enter a valid domain or https:// link.', original: raw, cleaned: raw, removed: [], kept: [], charsSaved: 0, changed: false };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only http:// and https:// URLs are supported.', original: raw, cleaned: raw, removed: [], kept: [], charsSaved: 0, changed: false };
    }

    if (!parsed.hostname || (parsed.hostname !== 'localhost' && !parsed.hostname.includes('.'))) {
      return { ok: false, error: 'Invalid URL — include a domain (e.g. example.com).', original: raw, cleaned: raw, removed: [], kept: [], charsSaved: 0, changed: false };
    }

    const customSet = new Set(customParams.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean));
    const removedSet = new Set();
    const kept = [];

    // Strip Amazon /ref=... path tail cleanly
    if (isAmazonHost(parsed.hostname)) {
      const refMatch = parsed.pathname.match(/\/ref=[^/]*$/i);
      if (refMatch) {
        parsed.pathname = parsed.pathname.replace(/\/ref=[^/]*$/i, '') || '/';
        removedSet.add(refMatch[0]);
      }
    }

    // Snapshot entries so deletions never skip keys during iteration
    const entries = [...parsed.searchParams.entries()];
    const toDelete = new Set();
    for (const [key, value] of entries) {
      const lower = key.toLowerCase();
      if (isTrackingParam(key, parsed.hostname) || customSet.has(lower)) {
        removedSet.add(key);
        toDelete.add(key);
      } else {
        kept.push({ key, value });
      }
    }
    for (const key of toDelete) {
      parsed.searchParams.delete(key);
    }

    const removed = [...removedSet];
    const cleaned = parsed.toString();
    const charsSaved = Math.max(0, candidate.length - cleaned.length);
    return {
      ok: true,
      original: raw,
      normalized: candidate,
      cleaned,
      removed,
      kept,
      charsSaved,
      changed: cleaned !== candidate
    };
  }

  const api = { cleanUrl, isTrackingParam, isAmazonHost, TRACKING_PREFIXES, AMAZON_EXACT };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ClipClean = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
