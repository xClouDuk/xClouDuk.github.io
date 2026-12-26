(function () {
  'use strict';
  const C = window.SwiftBillCalc;
  const STORE_KEY = 'swiftbill_saved_docs_v1';
  const $ = (id) => document.getElementById(id);

  let items = [
    { description: 'Website Landing Page Design & Responsive Build', qty: 1, rate: 850, taxable: true },
    { description: 'Discovery & Revision Hours', qty: 4, rate: 65, taxable: true },
  ];

  function todayStr(offsetDays) {
    const d = new Date(Date.now() + (offsetDays || 0) * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function msg(text) { $('status-msg').textContent = text; }

  function renderItems() {
    const cur = $('currency-select').value;
    const tb = $('items-tbody');
    tb.innerHTML = '';
    items.forEach((it, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input type="text" class="it-desc" value="${String(it.description).replace(/"/g, '&quot;')}" aria-label="Item description"></td>
        <td><input type="number" class="it-qty num" min="0" step="0.25" value="${it.qty}" aria-label="Quantity"></td>
        <td><input type="number" class="it-rate num" step="0.5" value="${it.rate}" aria-label="Rate"></td>
        <td style="text-align:center;"><input type="checkbox" class="it-tax" ${it.taxable !== false ? 'checked' : ''} aria-label="Taxable"></td>
        <td class="num line-total">${C.formatMoney(Math.max(0, Number(it.qty) || 0) * (Number(it.rate) || 0), cur)}</td>
        <td class="col-del"><button type="button" class="btn btn-danger it-del" aria-label="Remove item">×</button></td>
      `;
      tr.querySelector('.it-desc').addEventListener('input', (e) => { items[idx].description = e.target.value; });
      tr.querySelector('.it-qty').addEventListener('input', (e) => { items[idx].qty = Math.max(0, parseFloat(e.target.value) || 0); updateTotals(tr, idx); });
      tr.querySelector('.it-rate').addEventListener('input', (e) => { items[idx].rate = parseFloat(e.target.value) || 0; updateTotals(tr, idx); });
      tr.querySelector('.it-tax').addEventListener('change', (e) => { items[idx].taxable = e.target.checked; updateTotals(tr, idx); });
      tr.querySelector('.it-del').addEventListener('click', () => {
        if (items.length <= 1) return;
        items.splice(idx, 1);
        renderItems();
      });
      tb.appendChild(tr);
    });
    updateTotals();
  }

  function updateTotals(rowEl, rowIdx) {
    const cur = $('currency-select').value;
    if (rowEl && rowIdx !== undefined) {
      const lt = Math.max(0, Number(items[rowIdx].qty) || 0) * (Number(items[rowIdx].rate) || 0);
      rowEl.querySelector('.line-total').textContent = C.formatMoney(lt, cur);
    }
    const rawTax = parseFloat($('tax-rate').value);
    const taxRatePct = Math.max(0, Math.min(50, Number.isFinite(rawTax) ? rawTax : 0));
    const res = C.calculateTotals(items, {
      taxRatePct,
      discountType: $('discount-type').value,
      discountVal: Math.max(0, parseFloat($('discount-val').value) || 0),
      amountPaid: Math.max(0, parseFloat($('amount-paid').value) || 0),
    });
    $('out-subtotal').textContent = C.formatMoney(res.subtotal, cur);
    $('out-discount').textContent = `-${C.formatMoney(res.discountAmount, cur)}`;
    $('out-tax-label').textContent = `${$('tax-label').value || 'Tax'} (${taxRatePct}%)`;
    $('out-tax').textContent = C.formatMoney(res.taxAmount, cur);
    $('out-total').textContent = C.formatMoney(res.total, cur);
    $('out-balance').textContent = C.formatMoney(res.balanceDue, cur);
    return res;
  }

  function snapshotDoc() {
    return {
      docType: $('doc-type').value,
      docNumber: $('doc-number').value,
      issueDate: $('issue-date').value,
      dueDate: $('due-date').value,
      taxLabel: $('tax-label').value,
      taxRate: $('tax-rate').value,
      currency: $('currency-select').value,
      theme: $('theme-select').value,
      senderName: $('sender-name').value,
      senderDetails: $('sender-details').value,
      clientDetails: $('client-details').value,
      paymentNotes: $('payment-notes').value,
      footerNotes: $('footer-notes').value,
      discountType: $('discount-type').value,
      discountVal: $('discount-val').value,
      amountPaid: $('amount-paid').value,
      items: JSON.parse(JSON.stringify(items)),
    };
  }

  function loadSnapshot(d) {
    if (!d) return;
    $('doc-type').value = d.docType || 'INVOICE';
    $('doc-number').value = d.docNumber || 'INV-001';
    $('issue-date').value = d.issueDate || todayStr(0);
    $('due-date').value = d.dueDate || todayStr(14);
    $('tax-label').value = d.taxLabel ?? 'VAT';
    $('tax-rate').value = d.taxRate ?? 20;
    $('currency-select').value = d.currency || 'GBP';
    $('theme-select').value = d.theme || 'classic';
    document.body.dataset.theme = d.theme || 'classic';
    $('sender-name').value = d.senderName || '';
    $('sender-details').value = d.senderDetails || '';
    $('client-details').value = d.clientDetails || '';
    $('payment-notes').value = d.paymentNotes || '';
    $('footer-notes').value = d.footerNotes || '';
    $('discount-type').value = d.discountType || 'pct';
    $('discount-val').value = d.discountVal ?? 0;
    $('amount-paid').value = d.amountPaid ?? 0;
    if (Array.isArray(d.items) && d.items.length > 0) items = d.items;
    renderItems();
    syncPrintMirrors();
  }

  const CSS_STORE_KEY = 'swiftbill_pro_css_v1';
  function syncPrintMirrors() {
    document.querySelectorAll('.print-mirror[data-for]').forEach((mirror) => {
      const src = $(mirror.dataset.for);
      if (src) mirror.textContent = src.value;
    });
  }
  function applyProCss(css, save) {
    const styleEl = $('pro-theme-style');
    if (styleEl) styleEl.textContent = String(css || '');
    if (save) {
      try {
        if (css) localStorage.setItem(CSS_STORE_KEY, css);
        else localStorage.removeItem(CSS_STORE_KEY);
      } catch { msg('Browser storage full or blocked.'); }
    }
  }
  function loadProCss() {
    try { return localStorage.getItem(CSS_STORE_KEY) || ''; } catch { return ''; }
  }

  function getSaved() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch { return []; }
  }
  function setSaved(list) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch { msg('Browser storage full or blocked.'); }
  }

  function renderSaved() {
    const list = getSaved();
    const wrap = $('saved-list');
    if (list.length === 0) {
      wrap.innerHTML = '<div style="font-size:0.8rem;color:var(--muted);">No saved invoices yet.</div>';
      return;
    }
    wrap.innerHTML = '';
    list.forEach((doc, idx) => {
      const div = document.createElement('div');
      div.className = 'saved-item';
      const totals = C.calculateTotals(doc.items, { taxRatePct: Number(doc.taxRate) || 0, discountType: doc.discountType, discountVal: Number(doc.discountVal) || 0 });
      const btnLoad = document.createElement('button');
      btnLoad.type = 'button';
      btnLoad.className = 'btn';
      btnLoad.style.cssText = 'border:0;padding:0;text-align:left;font-size:0.82rem;flex:1;';
      btnLoad.textContent = `${doc.docNumber} • ${C.formatMoney(totals.total, doc.currency)}`;
      btnLoad.addEventListener('click', () => { loadSnapshot(doc); msg(`Loaded ${doc.docNumber}`); });
      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-danger';
      btnDel.textContent = '×';
      btnDel.setAttribute('aria-label', `Delete ${doc.docNumber}`);
      btnDel.addEventListener('click', () => {
        setSaved(getSaved().filter((_, i) => i !== idx));
        renderSaved();
      });
      div.appendChild(btnLoad);
      div.appendChild(btnDel);
      wrap.appendChild(div);
    });
  }

  function init() {
    $('issue-date').value = todayStr(0);
    $('due-date').value = todayStr(14);
    renderItems();
    renderSaved();
    syncPrintMirrors();

    const savedCss = loadProCss();
    if (savedCss && $('pro-theme-css')) {
      $('pro-theme-css').value = savedCss;
      applyProCss(savedCss, false);
    }

    document.querySelectorAll('textarea.has-mirror').forEach((ta) => {
      ta.addEventListener('input', syncPrintMirrors);
    });
    window.addEventListener('beforeprint', syncPrintMirrors);

    if ($('apply-pro-css-btn')) {
      $('apply-pro-css-btn').addEventListener('click', () => {
        const css = $('pro-theme-css').value;
        applyProCss(css, true);
        msg(css.trim() ? 'Pro Theme CSS applied & saved locally.' : 'Custom CSS cleared.');
      });
    }
    if ($('clear-pro-css-btn')) {
      $('clear-pro-css-btn').addEventListener('click', () => {
        $('pro-theme-css').value = '';
        applyProCss('', true);
        msg('Custom CSS cleared.');
      });
    }

    $('theme-select').addEventListener('change', (e) => { document.body.dataset.theme = e.target.value; });
    $('currency-select').addEventListener('change', () => renderItems());
    ['tax-rate', 'tax-label', 'discount-type', 'discount-val', 'amount-paid'].forEach((id) => {
      $(id).addEventListener('input', () => updateTotals());
    });
    $('add-row-btn').addEventListener('click', () => {
      items.push({ description: 'New Service / Item', qty: 1, rate: 0, taxable: true });
      renderItems();
    });
    $('new-doc-btn').addEventListener('click', () => {
      $('doc-number').value = C.incrementDocNumber($('doc-number').value);
      $('issue-date').value = todayStr(0);
      $('due-date').value = todayStr(14);
      $('amount-paid').value = 0;
      updateTotals();
      msg(`Ready for ${$('doc-number').value}`);
    });
    $('print-btn').addEventListener('click', () => { syncPrintMirrors(); window.print(); });
    $('save-doc-btn').addEventListener('click', () => {
      const snap = snapshotDoc();
      const list = getSaved();
      list.unshift(snap);
      setSaved(list.slice(0, 50));
      renderSaved();
      msg(`Saved ${snap.docNumber} locally.`);
    });
    $('export-json-btn').addEventListener('click', () => {
      const payload = { exportedAt: new Date().toISOString(), current: snapshotDoc(), saved: getSaved() };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `swiftbill-backup-${todayStr(0)}.json`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      msg('JSON backup exported.');
    });
    $('import-json-btn').addEventListener('click', () => $('import-file').click());
    $('import-file').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const data = JSON.parse(String(r.result || '{}'));
          if (Array.isArray(data.saved)) setSaved(data.saved);
          if (data.current) loadSnapshot(data.current);
          renderSaved();
          msg('Backup imported successfully.');
        } catch { msg('Invalid backup JSON file.'); }
      };
      r.readAsText(f);
      e.target.value = '';
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
