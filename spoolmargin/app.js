(function () {
  'use strict';

  const SM = window.SpoolMargin;
  const STORAGE_KEY = 'spoolmargin_presets_v1';

  const state = {
    mode: 'fdm',
    currency: 'GBP',
    lastStl: null,
  };

  const $ = (id) => document.getElementById(id);

  function sym() {
    return (SM.CURRENCIES[state.currency] || SM.CURRENCIES.GBP).symbol;
  }

  function fmtMoney(val) {
    const n = Number.isFinite(val) ? val : 0;
    return `${sym()}${n.toFixed(2)}`;
  }

  function populateMaterials() {
    const sel = $('material-preset');
    sel.innerHTML = '';
    const list = SM.MATERIAL_PRESETS[state.mode];
    list.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.name} (${m.density} g/cm³)`;
      sel.appendChild(opt);
    });
  }

  function populateMarketplaces() {
    const sel = $('marketplace-preset');
    const selected = sel.value || 'etsy';
    sel.innerHTML = '';
    Object.keys(SM.MARKETPLACE_PRESETS).forEach((key) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = SM.getMarketplacePreset(key, state.currency).label;
      sel.appendChild(opt);
    });
    sel.value = selected;
  }

  function applyMarketplaceFees() {
    const p = SM.getMarketplacePreset($('marketplace-preset').value, state.currency);
    if (!p) return;
    $('fee-pct').value = p.pctFee;
    $('fee-flat').value = p.flatFee;
    $('fee-listing').value = p.listingFee;
  }

  function setCurrency(code) {
    // Swap in the new currency's preset fees only if the user hasn't edited them
    const p = SM.getMarketplacePreset($('marketplace-preset').value, state.currency);
    const untouched = p && Number($('fee-pct').value) === p.pctFee
      && Number($('fee-flat').value) === p.flatFee
      && Number($('fee-listing').value) === p.listingFee;
    state.currency = code;
    $('currency-select').value = code;
    updateCurrencySymbols();
    populateMarketplaces();
    if (untouched) applyMarketplaceFees();
  }

  function currentMaterial() {
    const list = SM.MATERIAL_PRESETS[state.mode];
    const id = $('material-preset').value;
    return list.find((m) => m.id === id) || list[0];
  }

  function updateCurrencySymbols() {
    document.querySelectorAll('.cur-sym').forEach((el) => {
      el.textContent = sym();
    });
  }

  function readInputs() {
    const nn = (id, fallback = 0) => {
      const raw = $(id).value;
      if (raw === '' || raw === null || raw === undefined) return fallback;
      const n = parseFloat(raw);
      return Number.isFinite(n) ? Math.max(0, n) : fallback;
    };
    return {
      mode: state.mode,
      weightGrams: nn('weight-grams', 0),
      materialPricePerKg: nn('material-price', 0),
      wastePct: Math.min(100, nn('waste-pct', 0)),
      printHours: nn('print-hours', 0),
      watts: nn('watts', 0),
      kwhRate: nn('kwh-rate', 0),
      printerPrice: nn('printer-price', 0),
      printerLifespanHours: Math.max(1, nn('printer-lifespan', 3000) || 3000),
      maintenancePerHour: nn('maintenance-hr', 0),
      failurePct: Math.min(95, nn('failure-pct', 0)),
      resinConsumables: nn('resin-consumables', 0),
      setupMinutes: nn('setup-minutes', 0),
      postProcessMinutes: nn('post-minutes', 0),
      hourlyLaborRate: nn('labor-rate', 0),
      hardwareCost: nn('hardware-cost', 0),
      packagingCost: nn('packaging-cost', 0),
      marketplacePctFee: Math.min(90, nn('fee-pct', 0)),
      marketplaceFlatFee: nn('fee-flat', 0),
      listingFee: nn('fee-listing', 0),
      taxRatePct: Math.min(50, nn('tax-pct', 0)),
      targetMarginPct: Math.min(90, nn('target-margin', 0)),
    };
  }

  function render() {
    const inputs = readInputs();
    const res = SM.calculatePrintCost(inputs);
    const b = res.breakdown;

    $('target-margin-val').textContent = `${inputs.targetMarginPct}%`;

    const displayPrice = inputs.taxRatePct > 0 ? res.priceWithTax : res.pricePreTax;
    $('out-price').textContent = fmtMoney(displayPrice);
    $('out-price-tax').textContent = inputs.taxRatePct > 0
      ? `Inc. ${inputs.taxRatePct}% tax (Pre-tax ${fmtMoney(res.pricePreTax)}) • Break-even: ${fmtMoney(res.breakEvenPrice)}`
      : `Pre-tax price • Break-even: ${fmtMoney(res.breakEvenPrice)}`;

    $('out-unit-cost').textContent = fmtMoney(res.totalUnitCost);
    $('out-fees').textContent = fmtMoney(res.platformFees);
    $('out-profit').textContent = `${fmtMoney(res.netProfit)} (${res.effectiveMarginPct.toFixed(1)}%)`;
    $('out-profit').className = `v ${res.netProfit >= 0 ? 'profit' : 'warn'}`;
    $('out-profit-hr').textContent = fmtMoney(res.profitPerPrintHour);

    $('bd-material').textContent = fmtMoney(b.materialCost);
    $('bd-electricity').textContent = fmtMoney(b.electricityCost);
    $('bd-machine').textContent = fmtMoney(b.machineCost);
    $('bd-resin').textContent = fmtMoney(b.resinConsumables);
    $('bd-failure').textContent = fmtMoney(b.failureRiskCost);
    $('bd-labor').textContent = fmtMoney(b.laborCost);
    $('bd-extras').textContent = fmtMoney(b.extrasCost);
    $('bd-total').textContent = fmtMoney(res.totalUnitCost);

    // Print quote header metadata
    $('print-quote-date').textContent = `Prepared: ${new Date().toISOString().slice(0, 10)} • Mode: ${state.mode.toUpperCase()} • Weight: ${inputs.weightGrams} g • Print time: ${inputs.printHours} hrs`;
    $('print-quote-part').textContent = $('part-name').value || '3D Printed Part';

    // Margin warning
    $('margin-warning').classList.toggle('visible', res.clampedWarning);

    // Stacked breakdown bar
    const total = Math.max(0.0001, res.totalUnitCost);
    const segments = [
      { v: b.materialCost, c: '#0f766e' },
      { v: b.electricityCost, c: '#2563eb' },
      { v: b.machineCost, c: '#7c3aed' },
      { v: b.resinConsumables, c: '#0891b2' },
      { v: b.failureRiskCost, c: '#d97706' },
      { v: b.laborCost, c: '#db2777' },
      { v: b.extrasCost, c: '#64748b' },
    ];
    $('cost-bar').innerHTML = segments
      .filter((s) => s.v > 0)
      .map((s) => `<div class="bar-seg" style="width:${((s.v / total) * 100).toFixed(2)}%;background:${s.c};"></div>`)
      .join('');

    // Batch scaling table
    const tbody = $('batch-tbody');
    tbody.innerHTML = res.batchTable.map((row) => `
      <tr>
        <th>${row.qty}×</th>
        <td>${row.discountPct}%</td>
        <td>${fmtMoney(row.unitCost)}</td>
        <td><strong>${fmtMoney(row.unitPrice)}</strong></td>
        <td style="color:${row.unitProfit >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:600;">${fmtMoney(row.unitProfit)}</td>
        <td>${fmtMoney(row.totalRevenue)}</td>
        <td style="color:${row.totalProfit >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:600;">${fmtMoney(row.totalProfit)}</td>
        <td>${fmtMoney(row.hourlyProfit)}</td>
      </tr>
    `).join('');

    return res;
  }

  function setMode(mode) {
    const nextMode = mode === 'resin' ? 'resin' : 'fdm';
    if (nextMode !== state.mode) {
      // Resin parts print solid unless hollowed; FDM parts default to 20% infill
      $('stl-infill-slider').value = nextMode === 'resin' ? 100 : 20;
      $('stl-infill-val').textContent = `${$('stl-infill-slider').value}%`;
    }
    state.mode = nextMode;
    $('stl-infill-label').textContent = state.mode === 'resin' ? 'Solid Resin (100% = not hollowed):' : 'STL Infill Estimate:';
    $('mode-fdm').setAttribute('aria-pressed', String(state.mode === 'fdm'));
    $('mode-resin').setAttribute('aria-pressed', String(state.mode === 'resin'));
    $('resin-consumables-field').style.display = state.mode === 'resin' ? 'flex' : 'none';
    $('bd-resin-row').style.display = state.mode === 'resin' ? 'flex' : 'none';
    populateMaterials();
    applyMaterialDefaults();
    if (state.lastStl) {
      recalculateFromLastStl();
    }
    render();
  }

  function applyMaterialDefaults() {
    const mat = currentMaterial();
    $('material-price').value = mat.defaultPricePerKg;
    $('watts').value = mat.defaultWatts;
    $('failure-pct').value = mat.defaultFailurePct;
  }

  function showStatus(msg, isError) {
    const box = $('parse-status');
    box.textContent = msg;
    box.className = `parse-status visible ${isError ? 'err' : 'ok'}`;
  }

  function recalculateFromLastStl() {
    if (!state.lastStl) return;
    const infillPct = Number($('stl-infill-slider').value);
    $('stl-infill-val').textContent = `${infillPct}%`;
    const mat = currentMaterial();
    const grams = SM.estimateMassFromVolumeCm3(state.lastStl.volumeCm3, {
      surfaceAreaCm2: state.lastStl.surfaceAreaCm2,
      densityGcm3: mat.density,
      infillPct,
      mode: state.mode,
    });
    $('weight-grams').value = grams;
    showStatus(
      `STL loaded (${state.lastStl.format}, ${state.lastStl.triangles.toLocaleString()} tris) • Box: ${state.lastStl.sizeMm.x}×${state.lastStl.sizeMm.y}×${state.lastStl.sizeMm.z} mm • Solid vol: ${state.lastStl.volumeCm3} cm³ → Est. ${grams} g at ${infillPct}% ${state.mode === 'resin' ? 'solid' : 'infill'} (${mat.name}). Enter slicer print time below.`,
      false
    );
    render();
  }

  function handleFile(file) {
    if (!file) return;
    const name = file.name.toLowerCase();
    const partLabel = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80);

    if (name.endsWith('.stl')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = SM.parseStl(reader.result);
        if (!result.ok) {
          $('stl-infill-row').classList.remove('visible');
          showStatus(result.error, true);
          return;
        }
        state.lastStl = result;
        $('part-name').value = partLabel;
        $('stl-infill-row').classList.add('visible');
        recalculateFromLastStl();
      };
      reader.onerror = () => showStatus('Could not read STL file.', true);
      reader.readAsArrayBuffer(file);
    } else if (name.endsWith('.gcode') || name.endsWith('.gco') || name.endsWith('.g')) {
      const reader = new FileReader();
      reader.onload = () => {
        state.lastStl = null;
        $('stl-infill-row').classList.remove('visible');
        const mat = currentMaterial();
        const result = SM.parseGcode(String(reader.result || ''), { densityGcm3: mat.density });
        if (!result.ok) {
          showStatus(result.error, true);
          return;
        }
        $('part-name').value = partLabel;
        if (result.weightGrams !== null) $('weight-grams').value = result.weightGrams;
        if (result.printHours !== null) $('print-hours').value = result.printHours;
        const parts = [`G-code parsed (${result.slicer})`];
        if (result.weightGrams !== null) parts.push(`Weight: ${result.weightGrams} g`);
        if (result.printHours !== null) parts.push(`Time: ${result.printHours} hrs`);
        if (result.material) parts.push(`Material: ${result.material}`);
        if (result.layerHeightMm) parts.push(`Layer: ${result.layerHeightMm} mm`);
        if (result.weightGrams === null) parts.push(`Weight not found: still using ${$('weight-grams').value || 0} g, enter it below`);
        if (result.printHours === null) parts.push(`Print time not found: still using ${$('print-hours').value || 0} hrs, enter it below`);
        showStatus(parts.join(' • '), result.weightGrams === null || result.printHours === null);
        render();
      };
      reader.onerror = () => showStatus('Could not read G-code file.', true);
      reader.readAsText(file);
    } else {
      showStatus('Unsupported file format. Drop a .gcode, .gco, or .stl file (binary .bgcode is not supported).', true);
    }
  }

  function loadSample() {
    const sampleGcode = [
      '; generated by OrcaSlicer 2.2.0',
      '; layer_height = 0.2',
      '; filament_type = PETG',
      '; filament used [mm] = 14820.5',
      '; filament used [cm3] = 35.65',
      '; filament used [g] = 45.28',
      '; estimated printing time (normal mode) = 2h 18m 40s',
    ].join('\n');
    const result = SM.parseGcode(sampleGcode, { densityGcm3: 1.27 });
    state.lastStl = null;
    $('stl-infill-row').classList.remove('visible');
    $('part-name').value = 'Wall-Mount Router Bracket (Sample)';
    $('weight-grams').value = result.weightGrams;
    $('print-hours').value = result.printHours;
    showStatus(`Sample loaded (${result.slicer}) • Weight: ${result.weightGrams} g • Time: ${result.printHours} hrs • Material: ${result.material}`, false);
    render();
  }

  function loadPresets() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function savePresetsList(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      showStatus('Browser storage is full or disabled.', true);
    }
  }

  function renderPresets() {
    const container = $('preset-list');
    const presets = loadPresets();
    if (presets.length === 0) {
      container.innerHTML = '<span style="font-size:0.82rem;color:var(--text-muted);">No saved presets yet. Save your current machine &amp; fee setup above.</span>';
      return;
    }
    container.innerHTML = '';
    presets.forEach((p, idx) => {
      const chip = document.createElement('span');
      chip.className = 'preset-chip';
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.textContent = p.name;
      loadBtn.title = 'Apply preset';
      loadBtn.addEventListener('click', () => {
        setCurrency(p.currency || state.currency);
        setMode(p.mode || 'fdm');
        if (p.materialId) $('material-preset').value = p.materialId;
        Object.entries(p.fields || {}).forEach(([id, val]) => {
          const el = $(id);
          if (el) el.value = val;
        });
        render();
        showStatus(`Loaded preset "${p.name}".`, false);
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-btn';
      delBtn.textContent = '×';
      delBtn.setAttribute('aria-label', `Delete preset ${p.name}`);
      delBtn.addEventListener('click', () => {
        const next = loadPresets().filter((_, i) => i !== idx);
        savePresetsList(next);
        renderPresets();
      });
      chip.appendChild(loadBtn);
      chip.appendChild(delBtn);
      container.appendChild(chip);
    });
  }

  function exportCsv() {
    const res = render();
    const inputs = readInputs();
    const part = ($('part-name').value || '3D Print').replace(/"/g, '""');
    const lines = [
      'Quantity,Bulk Discount %,Unit Cost,Unit Price,Unit Profit,Total Revenue,Total Profit,Profit per Print Hour',
      ...res.batchTable.map((r) => [
        r.qty,
        r.discountPct,
        r.unitCost.toFixed(2),
        r.unitPrice.toFixed(2),
        r.unitProfit.toFixed(2),
        r.totalRevenue.toFixed(2),
        r.totalProfit.toFixed(2),
        r.hourlyProfit.toFixed(2),
      ].join(',')),
      '',
      `Part,"${part}"`,
      `Currency,${state.currency}`,
      `Mode,${state.mode.toUpperCase()}`,
      `Weight (g),${inputs.weightGrams}`,
      `Print Hours,${inputs.printHours}`,
      `Total Unit Cost,${res.totalUnitCost.toFixed(2)}`,
      `Suggested Price (Pre-Tax),${res.pricePreTax.toFixed(2)}`,
      ...(inputs.taxRatePct > 0 ? [
        `Tax (${inputs.taxRatePct}%),${res.taxAmount.toFixed(2)}`,
        `Suggested Price (Inc. Tax),${res.priceWithTax.toFixed(2)}`,
      ] : []),
      `Platform Fees,${res.platformFees.toFixed(2)}`,
      `Net Profit per Unit,${res.netProfit.toFixed(2)}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spoolmargin-quote-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function copySummary() {
    const res = render();
    const part = $('part-name').value || '3D Printed Part';
    const inputs = readInputs();
    const priceLine = inputs.taxRatePct > 0
      ? `Suggested Unit Price: ${fmtMoney(res.priceWithTax)} (inc. ${inputs.taxRatePct}% tax; pre-tax ${fmtMoney(res.pricePreTax)}) | Net Profit: ${fmtMoney(res.netProfit)} (${res.effectiveMarginPct.toFixed(1)}%)`
      : `Suggested Unit Price: ${fmtMoney(res.pricePreTax)} | Net Profit: ${fmtMoney(res.netProfit)} (${res.effectiveMarginPct.toFixed(1)}%)`;
    const text = [
      `SpoolMargin Quote — ${part}`,
      `Mode: ${state.mode.toUpperCase()} | Weight: ${inputs.weightGrams} g | Time: ${inputs.printHours} hrs`,
      `Total Unit Cost: ${fmtMoney(res.totalUnitCost)} | Platform Fees: ${fmtMoney(res.platformFees)}`,
      priceLine,
      `5-unit bulk price: ${fmtMoney(res.batchTable[1].unitPrice)}/ea | 10-unit: ${fmtMoney(res.batchTable[2].unitPrice)}/ea`,
    ].join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showStatus('Quote summary copied to clipboard.', false);
      }).catch(() => {
        showStatus(text, false);
      });
    } else {
      showStatus(text, false);
    }
  }

  // Event wiring
  function init() {
    populateMaterials();
    populateMarketplaces();
    updateCurrencySymbols();
    renderPresets();

    $('mode-fdm').addEventListener('click', () => setMode('fdm'));
    $('mode-resin').addEventListener('click', () => setMode('resin'));

    $('currency-select').addEventListener('change', (e) => {
      setCurrency(e.target.value);
      render();
    });

    $('material-preset').addEventListener('change', () => {
      applyMaterialDefaults();
      if (state.lastStl) recalculateFromLastStl();
      render();
    });

    $('marketplace-preset').addEventListener('change', () => {
      applyMarketplaceFees();
      render();
    });

    const inputIds = [
      'part-name', 'weight-grams', 'material-price', 'waste-pct', 'print-hours',
      'watts', 'kwh-rate', 'printer-price', 'printer-lifespan', 'maintenance-hr',
      'failure-pct', 'resin-consumables', 'setup-minutes', 'post-minutes',
      'labor-rate', 'hardware-cost', 'packaging-cost', 'fee-pct', 'fee-flat',
      'fee-listing', 'tax-pct', 'target-margin',
    ];
    inputIds.forEach((id) => {
      $(id).addEventListener('input', render);
    });

    $('stl-infill-slider').addEventListener('input', recalculateFromLastStl);

    // Dropzone & file upload
    const dz = $('dropzone');
    const fi = $('file-input');
    $('browse-file-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      fi.click();
    });
    $('load-sample-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      loadSample();
    });
    dz.addEventListener('click', () => fi.click());
    fi.addEventListener('change', () => {
      if (fi.files && fi.files[0]) handleFile(fi.files[0]);
      fi.value = '';
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      dz.addEventListener(evt, (e) => {
        e.preventDefault();
        dz.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dz.addEventListener(evt, (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
      });
    });
    dz.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0]);
      }
    });

    $('print-quote-btn').addEventListener('click', () => window.print());
    $('copy-quote-btn').addEventListener('click', copySummary);
    $('export-csv-btn').addEventListener('click', exportCsv);

    $('save-preset-btn').addEventListener('click', () => {
      const name = $('preset-name-input').value.trim();
      if (!name) {
        showStatus('Enter a preset name first (e.g. "Bambu A1 PLA Etsy").', true);
        return;
      }
      const fieldIds = [
        'material-price', 'waste-pct', 'watts', 'kwh-rate', 'printer-price',
        'printer-lifespan', 'maintenance-hr', 'failure-pct', 'resin-consumables',
        'setup-minutes', 'post-minutes', 'labor-rate', 'hardware-cost',
        'packaging-cost', 'fee-pct', 'fee-flat', 'fee-listing', 'tax-pct', 'target-margin',
      ];
      const fields = {};
      fieldIds.forEach((id) => { fields[id] = $(id).value; });
      const list = loadPresets();
      list.push({
        name,
        mode: state.mode,
        currency: state.currency,
        materialId: $('material-preset').value,
        fields,
      });
      savePresetsList(list);
      $('preset-name-input').value = '';
      renderPresets();
      showStatus(`Saved preset "${name}" locally.`, false);
    });

    $('reset-defaults-btn').addEventListener('click', () => {
      setCurrency('GBP');
      state.lastStl = null;
      $('stl-infill-row').classList.remove('visible');
      setMode('fdm');
      $('weight-grams').value = 65;
      $('waste-pct').value = 8;
      $('print-hours').value = 3.5;
      $('kwh-rate').value = 0.24;
      $('printer-price').value = 450;
      $('printer-lifespan').value = 3000;
      $('maintenance-hr').value = 0.10;
      $('setup-minutes').value = 10;
      $('post-minutes').value = 5;
      $('labor-rate').value = 18;
      $('hardware-cost').value = 0.50;
      $('packaging-cost').value = 0.65;
      $('marketplace-preset').value = 'etsy';
      applyMarketplaceFees();
      $('tax-pct').value = 0;
      $('target-margin').value = 45;
      $('parse-status').className = 'parse-status';
      render();
    });

    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
