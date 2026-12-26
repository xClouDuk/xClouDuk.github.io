(function () {
  'use strict';
  const KS = window.KerfSmart;
  const $ = (id) => document.getElementById(id);
  const STORE_KEY = 'kerfsmart_state_v1';
  const CURRENCIES = { GBP: '£', USD: '$', EUR: '€' };

  const MM_SAMPLE = [
    { label: 'Cabinet Side', w: 720, h: 560, qty: 2, grainLock: true },
    { label: 'Top / Bottom', w: 764, h: 560, qty: 2, grainLock: false },
    { label: 'Shelf', w: 764, h: 540, qty: 2, grainLock: false },
    { label: 'Door Panel', w: 716, h: 396, qty: 2, grainLock: true },
  ];
  const IN_SAMPLE = [
    { label: 'Cabinet Side', w: 30, h: 22, qty: 2, grainLock: true },
    { label: 'Top / Bottom', w: 30, h: 22, qty: 2, grainLock: false },
    { label: 'Shelf', w: 28.5, h: 21, qty: 2, grainLock: false },
    { label: 'Door Panel', w: 28, h: 15.5, qty: 2, grainLock: true },
  ];

  let parts = MM_SAMPLE.map((p) => ({ ...p }));
  let previousSnapshot = null;
  let currency = 'GBP';
  const PALETTE = ['#dbeafe', '#ccfbf1', '#fef3c7', '#fce7f3', '#e0e7ff', '#dcfce7', '#ffedd5'];

  function curSym() {
    return CURRENCIES[currency] || '£';
  }

  function updateCurrencyUI() {
    const s = curSym();
    document.querySelectorAll('.cur-sym').forEach((el) => { el.textContent = s; });
  }

  function saveState() {
    try {
      const payload = {
        stockPreset: $('stock-preset').value,
        unit: $('unit-label').value,
        currency,
        stockW: $('stock-w').value,
        stockH: $('stock-h').value,
        kerf: $('kerf').value,
        sheetPrice: $('sheet-price').value,
        parts,
      };
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
    } catch { /* ignore storage quota/privacy errors */ }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      if (d.currency && CURRENCIES[d.currency]) {
        currency = d.currency;
        $('currency-select').value = currency;
      }
      if (d.stockPreset) $('stock-preset').value = d.stockPreset;
      if (d.unit === 'mm' || d.unit === 'in') $('unit-label').value = d.unit;
      if (Number(d.stockW) > 0) $('stock-w').value = d.stockW;
      if (Number(d.stockH) > 0) $('stock-h').value = d.stockH;
      if (d.kerf !== undefined && Number(d.kerf) >= 0) $('kerf').value = d.kerf;
      if (d.sheetPrice !== undefined && Number(d.sheetPrice) >= 0) $('sheet-price').value = d.sheetPrice;
      if (Array.isArray(d.parts) && d.parts.length > 0) {
        parts = d.parts.map((p) => ({
          label: String(p.label || 'Part'),
          w: Math.max(0, Number(p.w) || 0),
          h: Math.max(0, Number(p.h) || 0),
          qty: Math.max(0, Math.floor(Number(p.qty) || 0)),
          grainLock: Boolean(p.grainLock),
        }));
      }
    } catch { /* ignore malformed state */ }
  }

  function showPresetNote(msg, allowRestore) {
    const box = $('preset-note');
    if (!box) return;
    box.innerHTML = '';
    if (!msg) {
      box.classList.remove('show');
      return;
    }
    const span = document.createElement('span');
    span.textContent = msg;
    box.appendChild(span);
    if (allowRestore && previousSnapshot) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.style.cssText = 'padding:0.25rem 0.6rem;font-size:0.78rem;';
      btn.textContent = 'Restore previous cut list';
      btn.addEventListener('click', () => {
        const snap = previousSnapshot;
        previousSnapshot = null;
        $('stock-preset').value = snap.stockPreset;
        $('unit-label').value = snap.unit;
        $('stock-w').value = snap.stockW;
        $('stock-h').value = snap.stockH;
        $('kerf').value = snap.kerf;
        parts = snap.parts.map((p) => ({ ...p }));
        showPresetNote('', false);
        renderPartsTable();
        runOptimize();
        saveState();
      });
      box.appendChild(btn);
    }
    box.classList.add('show');
  }

  function renderPartsTable() {
    const tb = $('parts-tbody');
    tb.innerHTML = '';
    parts.forEach((p, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input type="text" class="p-lbl" value="${String(p.label).replace(/"/g, '&quot;')}" aria-label="Part label"></td>
        <td><input type="number" class="p-w" value="${p.w}" min="0" step="any" aria-label="Part length"></td>
        <td><input type="number" class="p-h" value="${p.h}" min="0" step="any" aria-label="Part width"></td>
        <td><input type="number" class="p-q" value="${p.qty}" min="0" step="1" aria-label="Part quantity"></td>
        <td style="text-align:center;"><input type="checkbox" class="p-g" ${p.grainLock ? 'checked' : ''} aria-label="Grain lock"></td>
        <td><button type="button" class="btn p-del" aria-label="Remove part">×</button></td>
      `;
      tr.querySelector('.p-lbl').addEventListener('input', (e) => { parts[idx].label = e.target.value; saveState(); });
      tr.querySelector('.p-w').addEventListener('input', (e) => { parts[idx].w = Math.max(0, parseFloat(e.target.value) || 0); saveState(); });
      tr.querySelector('.p-h').addEventListener('input', (e) => { parts[idx].h = Math.max(0, parseFloat(e.target.value) || 0); saveState(); });
      tr.querySelector('.p-q').addEventListener('input', (e) => { parts[idx].qty = Math.max(0, parseInt(e.target.value, 10) || 0); saveState(); });
      tr.querySelector('.p-g').addEventListener('change', (e) => { parts[idx].grainLock = e.target.checked; saveState(); });
      tr.querySelector('.p-del').addEventListener('click', () => {
        parts.splice(idx, 1);
        renderPartsTable();
        runOptimize();
        saveState();
      });
      tb.appendChild(tr);
    });
  }

  function runOptimize() {
    const unit = $('unit-label').value;
    const rawW = parseFloat($('stock-w').value);
    const rawH = parseFloat($('stock-h').value);
    const fallbackW = unit === 'in' ? 96 : 2440;
    const fallbackH = unit === 'in' ? 48 : 1220;
    const invalidDims = (Number.isFinite(rawW) && rawW <= 0) || (Number.isFinite(rawH) && rawH <= 0);
    const stockW = Number.isFinite(rawW) && rawW > 0 ? rawW : fallbackW;
    const stockH = Number.isFinite(rawH) && rawH > 0 ? rawH : fallbackH;
    const stock = {
      w: stockW,
      h: stockH,
      price: Math.max(0, parseFloat($('sheet-price').value) || 0),
    };
    const kerf = Math.max(0, parseFloat($('kerf').value) || 0);
    const res = KS.optimizeCutList(stock, parts, { kerf });

    $('k-sheets').textContent = res.sheetCount;
    $('k-eff').textContent = `${res.efficiencyPct}%`;
    $('k-waste').textContent = `${res.wastePct}%`;
    $('k-cost').textContent = `${curSym()}${res.estimatedCost.toFixed(2)}`;

    const warn = $('unplaced-warn');
    if (invalidDims) {
      warn.classList.add('show');
      warn.textContent = `Sheet dimensions must be positive — previewing with ${stockW} × ${stockH} ${unit}.`;
    } else if (res.unplaced.length > 0) {
      warn.classList.add('show');
      warn.textContent = `${res.unplaced.length} part(s) exceed stock dimensions and could not fit: ` + res.unplaced.map((u) => `${u.label} (${u.w}×${u.h})`).join(', ');
    } else {
      warn.classList.remove('show');
    }

    const wrap = $('diagrams');
    wrap.innerHTML = '';
    res.sheets.forEach((s) => {
      const card = document.createElement('div');
      card.className = 'sheet-card';
      const head = document.createElement('div');
      head.className = 'sheet-head';
      head.innerHTML = `<span>Sheet #${s.index} (${s.w} × ${s.h} ${unit})</span><span>${s.efficiencyPct}% used • ${s.wastePct}% waste</span>`;
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', `0 0 ${s.w} ${s.h}`);
      svg.setAttribute('class', 'sheet-svg');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', `Cut diagram for Sheet ${s.index}`);

      const strokeW = s.w * 0.0022;
      s.placements.forEach((pl, pi) => {
        const rect = document.createElementNS(svgNS, 'rect');
        rect.setAttribute('x', pl.x); rect.setAttribute('y', pl.y);
        rect.setAttribute('width', pl.w); rect.setAttribute('height', pl.h);
        rect.setAttribute('fill', PALETTE[pi % PALETTE.length]);
        rect.setAttribute('stroke', '#1e293b');
        rect.setAttribute('stroke-width', strokeW.toFixed(4));
        svg.appendChild(rect);

        const dimText = `${pl.w}×${pl.h}${pl.rotated ? ' ↻' : ''}`;
        const maxLen = Math.max(pl.label.length, dimText.length, 6);
        const fsW = (pl.w * 0.86) / (maxLen * 0.62);
        const fsH = (pl.h * 0.72) / 2.6;
        const fs = Math.min(fsW, fsH, s.w * 0.032);
        if (pl.w >= s.w * 0.045 && pl.h >= s.h * 0.055 && fs > 0) {
          const txt = document.createElementNS(svgNS, 'text');
          txt.setAttribute('x', pl.x + pl.w / 2);
          txt.setAttribute('y', pl.y + pl.h / 2);
          txt.setAttribute('text-anchor', 'middle');
          txt.setAttribute('fill', '#0f172a');
          txt.setAttribute('font-size', fs.toFixed(3));
          txt.setAttribute('font-weight', '600');
          txt.setAttribute('font-family', 'system-ui, sans-serif');
          const t1 = document.createElementNS(svgNS, 'tspan');
          t1.setAttribute('x', pl.x + pl.w / 2);
          t1.setAttribute('dy', (-fs * 0.35).toFixed(3));
          t1.textContent = pl.label;
          const t2 = document.createElementNS(svgNS, 'tspan');
          t2.setAttribute('x', pl.x + pl.w / 2);
          t2.setAttribute('dy', (fs * 1.15).toFixed(3));
          t2.setAttribute('font-weight', '400');
          t2.textContent = dimText;
          txt.appendChild(t1);
          txt.appendChild(t2);
          svg.appendChild(txt);
        }
      });
      card.appendChild(head);
      card.appendChild(svg);
      wrap.appendChild(card);
    });
    return res;
  }

  function updateBoardFeet() {
    const bf = KS.calcBoardFeet($('bf-t').value, $('bf-w').value, $('bf-l').value, $('bf-q').value, $('bf-p').value);
    $('bf-result').textContent = `${bf.boardFeet.toFixed(2)} BF • ${curSym()}${bf.cost.toFixed(2)}`;
  }

  function exportCsv() {
    const res = runOptimize();
    const lines = ['Sheet,Label,X,Y,Width,Height,Rotated'];
    res.sheets.forEach((s) => s.placements.forEach((p) => {
      lines.push([s.index, `"${p.label.replace(/"/g, '""')}"`, p.x, p.y, p.w, p.h, p.rotated].join(','));
    }));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'kerfsmart-cutlist.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadState();
    let lastPreset = $('stock-preset').value;
    updateCurrencyUI();
    renderPartsTable();
    runOptimize();
    updateBoardFeet();

    $('currency-select').addEventListener('change', (e) => {
      currency = CURRENCIES[e.target.value] ? e.target.value : 'GBP';
      updateCurrencyUI();
      runOptimize();
      updateBoardFeet();
      saveState();
    });

    $('stock-preset').addEventListener('change', (e) => {
      const prevSnap = {
        stockPreset: lastPreset,
        unit: $('unit-label').value,
        stockW: $('stock-w').value,
        stockH: $('stock-h').value,
        kerf: $('kerf').value,
        parts: parts.map((p) => ({ ...p })),
      };
      lastPreset = e.target.value;
      const [w, h] = e.target.value.split('x').map(Number);
      $('stock-w').value = w;
      $('stock-h').value = h;
      if (e.target.value === '96x48') {
        $('unit-label').value = 'in';
        $('kerf').value = 0.125;
        const exceeds = parts.some((p) => p.w > w || p.h > h);
        if (exceeds) {
          previousSnapshot = prevSnap;
          parts = IN_SAMPLE.map((p) => ({ ...p }));
          renderPartsTable();
          showPresetNote('Loaded US inch sample parts (previous mm parts exceeded 96 × 48 in).', true);
        } else {
          showPresetNote('', false);
        }
      } else {
        $('unit-label').value = 'mm';
        $('kerf').value = 3.2;
        showPresetNote('', false);
      }
      runOptimize();
      saveState();
    });

    ['unit-label', 'stock-w', 'stock-h', 'kerf', 'sheet-price'].forEach((id) => {
      $(id).addEventListener('input', () => { runOptimize(); saveState(); });
      $(id).addEventListener('change', () => { runOptimize(); saveState(); });
    });

    $('add-part-btn').addEventListener('click', () => {
      const isIn = $('unit-label').value === 'in';
      parts.push({ label: `Panel ${parts.length + 1}`, w: isIn ? 20 : 500, h: isIn ? 12 : 300, qty: 1, grainLock: false });
      renderPartsTable();
      runOptimize();
      saveState();
    });
    $('optimize-btn').addEventListener('click', () => { runOptimize(); saveState(); });
    $('export-csv-btn').addEventListener('click', exportCsv);
    $('print-btn').addEventListener('click', () => window.print());
    $('reset-sample-btn').addEventListener('click', () => {
      const isIn = $('unit-label').value === 'in';
      parts = (isIn ? IN_SAMPLE : MM_SAMPLE).map((p) => ({ ...p }));
      previousSnapshot = null;
      showPresetNote('', false);
      renderPartsTable();
      runOptimize();
      saveState();
    });
    ['bf-t', 'bf-w', 'bf-l', 'bf-q', 'bf-p'].forEach((id) => $(id).addEventListener('input', updateBoardFeet));
  });
})();
