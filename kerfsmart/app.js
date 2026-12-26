(function () {
  'use strict';
  const KS = window.KerfSmart;
  const $ = (id) => document.getElementById(id);

  let parts = [
    { label: 'Cabinet Side', w: 720, h: 560, qty: 2, grainLock: true },
    { label: 'Top / Bottom', w: 764, h: 560, qty: 2, grainLock: false },
    { label: 'Shelf', w: 764, h: 540, qty: 2, grainLock: false },
    { label: 'Door Panel', w: 716, h: 396, qty: 2, grainLock: true },
  ];
  const PALETTE = ['#dbeafe', '#ccfbf1', '#fef3c7', '#fce7f3', '#e0e7ff', '#dcfce7', '#ffedd5'];

  function renderPartsTable() {
    const tb = $('parts-tbody');
    tb.innerHTML = '';
    parts.forEach((p, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input type="text" class="p-lbl" value="${String(p.label).replace(/"/g, '&quot;')}"></td>
        <td><input type="number" class="p-w" value="${p.w}" min="1"></td>
        <td><input type="number" class="p-h" value="${p.h}" min="1"></td>
        <td><input type="number" class="p-q" value="${p.qty}" min="1"></td>
        <td style="text-align:center;"><input type="checkbox" class="p-g" ${p.grainLock ? 'checked' : ''}></td>
        <td><button type="button" class="btn p-del" aria-label="Remove part">×</button></td>
      `;
      tr.querySelector('.p-lbl').addEventListener('input', (e) => { parts[idx].label = e.target.value; });
      tr.querySelector('.p-w').addEventListener('input', (e) => { parts[idx].w = parseFloat(e.target.value) || 0; });
      tr.querySelector('.p-h').addEventListener('input', (e) => { parts[idx].h = parseFloat(e.target.value) || 0; });
      tr.querySelector('.p-q').addEventListener('input', (e) => { parts[idx].qty = parseInt(e.target.value, 10) || 0; });
      tr.querySelector('.p-g').addEventListener('change', (e) => { parts[idx].grainLock = e.target.checked; });
      tr.querySelector('.p-del').addEventListener('click', () => { parts.splice(idx, 1); renderPartsTable(); runOptimize(); });
      tb.appendChild(tr);
    });
  }

  function runOptimize() {
    const unit = $('unit-label').value;
    const stock = {
      w: parseFloat($('stock-w').value) || 2440,
      h: parseFloat($('stock-h').value) || 1220,
      price: parseFloat($('sheet-price').value) || 0,
    };
    const kerf = parseFloat($('kerf').value) || 0;
    const res = KS.optimizeCutList(stock, parts, { kerf });

    $('k-sheets').textContent = res.sheetCount;
    $('k-eff').textContent = `${res.efficiencyPct}%`;
    $('k-waste').textContent = `${res.wastePct}%`;
    $('k-cost').textContent = `£${res.estimatedCost.toFixed(2)}`;

    const warn = $('unplaced-warn');
    if (res.unplaced.length > 0) {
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

      s.placements.forEach((pl, pi) => {
        const rect = document.createElementNS(svgNS, 'rect');
        rect.setAttribute('x', pl.x); rect.setAttribute('y', pl.y);
        rect.setAttribute('width', pl.w); rect.setAttribute('height', pl.h);
        rect.setAttribute('fill', PALETTE[pi % PALETTE.length]);
        rect.setAttribute('stroke', '#1e293b');
        rect.setAttribute('stroke-width', String(Math.max(1.5, s.w * 0.0025)));
        svg.appendChild(rect);

        const dimText = `${pl.w}×${pl.h}${pl.rotated ? ' ↻' : ''}`;
        const maxLen = Math.max(pl.label.length, dimText.length, 6);
        const fsW = (pl.w * 0.86) / (maxLen * 0.62);
        const fsH = (pl.h * 0.72) / 2.6;
        const fs = Math.max(10, Math.min(fsW, fsH, s.w * 0.032));
        if (pl.w >= 90 && pl.h >= 70) {
          const txt = document.createElementNS(svgNS, 'text');
          txt.setAttribute('x', pl.x + pl.w / 2);
          txt.setAttribute('y', pl.y + pl.h / 2);
          txt.setAttribute('text-anchor', 'middle');
          txt.setAttribute('fill', '#0f172a');
          txt.setAttribute('font-size', fs.toFixed(1));
          txt.setAttribute('font-weight', '600');
          txt.setAttribute('font-family', 'system-ui, sans-serif');
          const t1 = document.createElementNS(svgNS, 'tspan');
          t1.setAttribute('x', pl.x + pl.w / 2);
          t1.setAttribute('dy', (-fs * 0.35).toFixed(1));
          t1.textContent = pl.label;
          const t2 = document.createElementNS(svgNS, 'tspan');
          t2.setAttribute('x', pl.x + pl.w / 2);
          t2.setAttribute('dy', (fs * 1.15).toFixed(1));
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
    $('bf-result').textContent = `${bf.boardFeet.toFixed(2)} BF • £${bf.cost.toFixed(2)}`;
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
    renderPartsTable();
    runOptimize();
    updateBoardFeet();
    $('stock-preset').addEventListener('change', (e) => {
      const [w, h] = e.target.value.split('x').map(Number);
      $('stock-w').value = w; $('stock-h').value = h;
      if (e.target.value === '96x48') { $('unit-label').value = 'in'; $('kerf').value = 0.125; }
      else { $('unit-label').value = 'mm'; $('kerf').value = 3.2; }
      runOptimize();
    });
    $('add-part-btn').addEventListener('click', () => { parts.push({ label: `Panel ${parts.length + 1}`, w: 500, h: 300, qty: 1, grainLock: false }); renderPartsTable(); });
    $('optimize-btn').addEventListener('click', runOptimize);
    $('export-csv-btn').addEventListener('click', exportCsv);
    $('print-btn').addEventListener('click', () => window.print());
    ['bf-t', 'bf-w', 'bf-l', 'bf-q', 'bf-p'].forEach((id) => $(id).addEventListener('input', updateBoardFeet));
  });
})();
