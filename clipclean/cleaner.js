/* ClipClean pure URL sanitizer module (browser + Node CommonJS compatible). */
(function (root) {
  const TRACKING_EXACT = new Set([
    'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'yclid', 'msclkid', 'twclid',
    'igshid', 'igsh', 'mc_cid', 'mc_eid', 'mkt_tok', 'oly_anon_id', 'oly_enc_id',
    'rb_clickid', 's_kwcid', 'si', 'spm', 'scm', 'aff_id', 'affiliate_id',
    'ref', 'ref_', 'tag', 'linkcode', 'linkid', 'ascsubtag', 'pf_rd_r', 'pf_rd_p',
    'pd_rd_r', 'pd_rd_w', 'pd_rd_wg', 'qid', 'sr', 'dib', 'dib_tag', 'crid',
    'sprefix', 'keywords', 'cv_ct_cx', 'th', 'psc', 'hsctatracking', '_hsenc', '_hsmi'
  ]);

  const TRACKING_PREFIXES = ['utm_', 'ga_', 'pk_', 'mtm_', 'vero_', 'wicked'];

  function isTrackingParam(key) {
    const k = String(key || '').toLowerCase();
    if (TRACKING_EXACT.has(k)) return true;
    return TRACKING_PREFIXES.some((p) => k.startsWith(p));
  }

  function cleanUrl(rawInput, customParams = []) {
    const input = String(rawInput || '').trim();
    if (!input) return { ok: false, error: 'Paste a URL to clean.', cleaned: '', removed: [] };

    let parsed;
    try {
      parsed = new URL(input);
    } catch {
      return { ok: false, error: 'Invalid URL — include https://', cleaned: input, removed: [] };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only http:// and https:// URLs are supported.', cleaned: input, removed: [] };
    }

    const customSet = new Set(customParams.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean));
    const removed = [];

    // Strip Amazon /ref=... path tail cleanly
    if (/(^|\.)amazon\./i.test(parsed.hostname)) {
      const refMatch = parsed.pathname.match(/\/ref=[^/]*$/i);
      if (refMatch) {
        parsed.pathname = parsed.pathname.replace(/\/ref=[^/]*$/i, '') || '/';
        removed.push(refMatch[0]);
      }
    }

    // Collect keys first so deletion doesn't skip entries during iteration
    const keys = [...parsed.searchParams.keys()];
    for (const key of keys) {
      if (isTrackingParam(key) || customSet.has(key.toLowerCase())) {
        removed.push(key);
        parsed.searchParams.delete(key);
      }
    }

    return { ok: true, cleaned: parsed.toString(), removed, changed: parsed.toString() !== input };
  }

  const api = { cleanUrl, isTrackingParam, TRACKING_PREFIXES };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ClipClean = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
