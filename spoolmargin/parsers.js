/**
 * SpoolMargin Core Parsers & Cost Engine
 * Zero-dependency UMD module (works in browser via window.SpoolMargin and Node.js via require()).
 * All parsing happens 100% locally in memory; no files ever leave the user's device.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SpoolMargin = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MATERIAL_PRESETS = {
    fdm: [
      { id: 'pla', name: 'PLA / PLA+', density: 1.24, defaultPricePerKg: 18, defaultWatts: 130, defaultFailurePct: 5 },
      { id: 'petg', name: 'PETG', density: 1.27, defaultPricePerKg: 20, defaultWatts: 150, defaultFailurePct: 7 },
      { id: 'abs', name: 'ABS', density: 1.04, defaultPricePerKg: 22, defaultWatts: 200, defaultFailurePct: 12 },
      { id: 'asa', name: 'ASA (UV Resistant)', density: 1.07, defaultPricePerKg: 28, defaultWatts: 210, defaultFailurePct: 12 },
      { id: 'tpu', name: 'TPU (Flexible)', density: 1.21, defaultPricePerKg: 28, defaultWatts: 130, defaultFailurePct: 10 },
      { id: 'pacf', name: 'PA-CF (Nylon Carbon)', density: 1.15, defaultPricePerKg: 58, defaultWatts: 230, defaultFailurePct: 15 },
    ],
    resin: [
      { id: 'resin_std', name: 'Standard Photopolymer Resin', density: 1.12, defaultPricePerKg: 26, defaultWatts: 65, defaultFailurePct: 8 },
      { id: 'resin_tough', name: 'ABS-Like / Tough Resin', density: 1.15, defaultPricePerKg: 36, defaultWatts: 65, defaultFailurePct: 10 },
      { id: 'resin_flex', name: 'Flexible / Engineering Resin', density: 1.18, defaultPricePerKg: 52, defaultWatts: 65, defaultFailurePct: 12 },
      { id: 'resin_cast', name: 'Castable Wax Resin', density: 1.10, defaultPricePerKg: 95, defaultWatts: 65, defaultFailurePct: 15 },
    ],
  };

  const MARKETPLACE_PRESETS = {
    direct: { label: 'Direct / Cash / Invoice (0%)', pctFee: 0, flatFee: 0, listingFee: 0 },
    // Etsy fees depend on the seller's country, so they are keyed by currency (excludes VAT on fees).
    // GBP: 6.5% transaction + 4% payment + 0.48% regulatory. USD: 6.5% + 3%.
    // EUR: 6.5% + 4%; the regulatory fee varies by country, so add it manually.
    etsy: {
      byCurrency: {
        GBP: { label: 'Etsy UK (10.98% + 0.20 + 0.15 listing)', pctFee: 10.98, flatFee: 0.20, listingFee: 0.15 },
        USD: { label: 'Etsy US (9.5% + 0.25 + 0.20 listing)', pctFee: 9.5, flatFee: 0.25, listingFee: 0.20 },
        EUR: { label: 'Etsy EU (est. 10.5% + 0.30 + 0.18 listing)', pctFee: 10.5, flatFee: 0.30, listingFee: 0.18 },
      },
    },
    etsy_offsite: {
      byCurrency: {
        GBP: { label: 'Etsy UK w/ Offsite Ads (+15%)', pctFee: 25.98, flatFee: 0.20, listingFee: 0.15 },
        USD: { label: 'Etsy US w/ Offsite Ads (+15%)', pctFee: 24.5, flatFee: 0.25, listingFee: 0.20 },
        EUR: { label: 'Etsy EU w/ Offsite Ads (est. +15%)', pctFee: 25.5, flatFee: 0.30, listingFee: 0.18 },
      },
    },
    ebay: { label: 'eBay (est. 12.8% + 0.30 flat)', pctFee: 12.8, flatFee: 0.30, listingFee: 0 },
    shopify: { label: 'Shopify Payments (2.9% + 0.30 flat)', pctFee: 2.9, flatFee: 0.30, listingFee: 0 },
    craft_fair: { label: 'Square / Zettle Card Reader (1.75%)', pctFee: 1.75, flatFee: 0, listingFee: 0 },
  };

  const CURRENCIES = {
    GBP: { symbol: '£', code: 'GBP', rateFactor: 1 },
    USD: { symbol: '$', code: 'USD', rateFactor: 1.27 },
    EUR: { symbol: '€', code: 'EUR', rateFactor: 1.17 },
  };

  /** Resolve a marketplace preset to its fees for the given currency. */
  function getMarketplacePreset(key, currency) {
    const preset = MARKETPLACE_PRESETS[key];
    if (!preset) return null;
    return preset.byCurrency ? (preset.byCurrency[currency] || preset.byCurrency.GBP) : preset;
  }

  /**
   * Parse human-readable slicer duration strings such as:
   * "1d 2h 15m 30s", "2h 14m 8s", "45m 12s", "01:23:45"
   * Returns seconds or null.
   */
  function parseDurationString(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const s = raw.trim();

    // Format HH:MM:SS or MM:SS
    const colonMatch = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
    if (colonMatch) {
      if (colonMatch[3] !== undefined) {
        return Number(colonMatch[1]) * 3600 + Number(colonMatch[2]) * 60 + Number(colonMatch[3]);
      }
      return Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
    }

    let total = 0;
    let matched = false;
    const dMatch = s.match(/(\d+(?:\.\d+)?)\s*d/i);
    const hMatch = s.match(/(\d+(?:\.\d+)?)\s*h/i);
    const mMatch = s.match(/(\d+(?:\.\d+)?)\s*m(?!m)/i);
    const sMatch = s.match(/(\d+(?:\.\d+)?)\s*s/i);
    if (dMatch) { total += Number(dMatch[1]) * 86400; matched = true; }
    if (hMatch) { total += Number(hMatch[1]) * 3600; matched = true; }
    if (mMatch) { total += Number(mMatch[1]) * 60; matched = true; }
    if (sMatch) { total += Number(sMatch[1]); matched = true; }
    return matched ? Math.round(total) : null;
  }

  /**
   * Sum comma- or space-separated numeric lists from multi-extruder/AMS comments.
   */
  function sumNumericList(raw) {
    if (!raw) return null;
    const nums = raw.match(/\d+(?:\.\d+)?/g);
    if (!nums || nums.length === 0) return null;
    return nums.reduce((acc, n) => acc + Number(n), 0);
  }

  /**
   * Parse G-code slicer metadata from Cura, PrusaSlicer, OrcaSlicer, Bambu Studio, SuperSlicer.
   * Scans head (first 120 KB) and tail (last 120 KB) so even huge files parse in milliseconds.
   */
  function parseGcode(text, options) {
    const opts = options || {};
    const density = opts.densityGcm3 || 1.24;
    const filamentDiameterMm = opts.filamentDiameterMm || 1.75;

    if (typeof text !== 'string' || text.length === 0) {
      return { ok: false, error: 'Empty G-code file.' };
    }

    // Extract header + footer slices for speed on multi-MB G-code files
    const MAX_SLICE = 120000;
    const sample = text.length > MAX_SLICE * 2
      ? text.slice(0, MAX_SLICE) + '\n' + text.slice(-MAX_SLICE)
      : text;

    let slicer = 'Generic G-code';
    if (/BambuStudio|Bambu Studio/i.test(sample)) slicer = 'Bambu Studio';
    else if (/OrcaSlicer/i.test(sample)) slicer = 'OrcaSlicer';
    else if (/SuperSlicer/i.test(sample)) slicer = 'SuperSlicer';
    else if (/PrusaSlicer/i.test(sample)) slicer = 'PrusaSlicer';
    else if (/Cura_SteamEngine|Generated with Cura/i.test(sample)) slicer = 'Ultimaker Cura';

    let seconds = null;
    let grams = null;
    let lengthMm = null;
    let volumeCm3 = null;
    let material = null;
    let layerHeightMm = null;

    // 1. Cura: ";TIME:12345" (seconds)
    const curaTime = sample.match(/^;TIME:\s*(\d+)/m);
    if (curaTime) seconds = Number(curaTime[1]);

    // 2. Prusa/Orca/Bambu: "; estimated printing time (normal mode) = 1h 23m 45s"
    if (seconds === null) {
      const prusaTime = sample.match(/^;\s*estimated printing time\s*(?:\([^)]*\))?\s*=\s*(.+)$/mi);
      if (prusaTime) seconds = parseDurationString(prusaTime[1]);
    }
    // Fallback Bambu/Orca "; total estimated time: 2h 10m 5s", which may share a line:
    // "; model printing time: 2h 4m 1s; total estimated time: 2h 10m 5s"
    if (seconds === null) {
      const totalTime = sample.match(/^;.*?\btotal estimated time:\s*([^;\r\n]+)/mi);
      if (totalTime) seconds = parseDurationString(totalTime[1]);
    }
    // Fallback Simplify3D / generic ";   Build time: 1 hour 12 minutes"
    if (seconds === null) {
      const s3d = sample.match(/^;\s*Build time:\s*(\d+)\s*hours?\s*(\d+)?\s*minutes?/mi);
      if (s3d) seconds = Number(s3d[1]) * 3600 + (Number(s3d[2] || 0) * 60);
    }

    // Weight in grams (supports multi-filament comma-separated values)
    const gMatch =
      sample.match(/^;\s*(?:total filament weight \[g\]|filament used \[g\]|total filament used \[g\])\s*[:=]\s*([^\r\n]+)/mi);
    if (gMatch) {
      grams = sumNumericList(gMatch[1]);
    }

    // Filament length in mm or meters
    const mmMatch = sample.match(/^;\s*filament used \[mm\]\s*[:=]\s*([^\r\n]+)/mi);
    if (mmMatch) {
      lengthMm = sumNumericList(mmMatch[1]);
    } else {
      // One value per extruder: ";Filament used: 1.5m, 2.3m"
      const curaM = sample.match(/^;Filament used:[ \t]*((?:[\d.]+[ \t]*m?[ \t]*,[ \t]*)*[\d.]+[ \t]*m)[ \t]*\r?$/mi);
      if (curaM) {
        const meters = sumNumericList(curaM[1]);
        if (meters !== null) lengthMm = meters * 1000;
      }
    }

    // Volume in cm3
    const cm3Match = sample.match(/^;\s*filament used \[cm3\]\s*[:=]\s*([^\r\n]+)/mi);
    if (cm3Match) {
      volumeCm3 = sumNumericList(cm3Match[1]);
    }

    // Derive grams from volume or length if slicer omitted weight
    if (grams === null && volumeCm3 !== null) {
      grams = volumeCm3 * density;
    } else if (grams === null && lengthMm !== null) {
      const radiusCm = (filamentDiameterMm / 2) / 10;
      const lengthCm = lengthMm / 10;
      volumeCm3 = Math.PI * radiusCm * radiusCm * lengthCm;
      grams = volumeCm3 * density;
    }

    // Material type
    const matMatch = sample.match(/^;\s*filament_type\s*[:=]\s*([^\r\n]+)/mi);
    if (matMatch) {
      material = matMatch[1].split(/[;,]/)[0].trim();
    }

    // Layer height
    const lhMatch = sample.match(/^;\s*(?:layer_height|Layer height)\s*[:=]\s*([\d.]+)/mi);
    if (lhMatch) layerHeightMm = Number(lhMatch[1]);

    if (seconds === null && grams === null && lengthMm === null) {
      return {
        ok: false,
        slicer,
        error: 'No print time or filament metadata comments found. Re-slice with Cura, PrusaSlicer, OrcaSlicer, or Bambu Studio (binary .bgcode files are not supported—export as .gcode).',
      };
    }

    return {
      ok: true,
      slicer,
      printHours: seconds !== null ? Number((seconds / 3600).toFixed(3)) : null,
      printSeconds: seconds,
      weightGrams: grams !== null ? Number(grams.toFixed(2)) : null,
      lengthMm: lengthMm !== null ? Number(lengthMm.toFixed(1)) : null,
      volumeCm3: volumeCm3 !== null ? Number(volumeCm3.toFixed(2)) : null,
      material,
      layerHeightMm,
    };
  }

  /**
   * Determine if an ArrayBuffer holds a binary STL or ASCII STL, then compute exact
   * signed-tetrahedron mesh volume (cm³), surface area (cm²), bounding box (mm), and triangle count.
   */
  function parseStl(arrayBuffer) {
    if (!(arrayBuffer instanceof ArrayBuffer)) {
      return { ok: false, error: 'Invalid STL buffer.' };
    }
    if (arrayBuffer.byteLength < 84) {
      return { ok: false, error: 'File is too small to be a valid STL mesh.' };
    }

    const view = new DataView(arrayBuffer);
    const triCount = view.getUint32(80, true);
    const expectedBinarySize = 84 + triCount * 50;

    // Exact byte-length match reliably identifies binary STL (even if header starts with "solid")
    const isBinary = triCount > 0 && expectedBinarySize === arrayBuffer.byteLength;

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let signedVolMm3 = 0;
    let surfaceAreaMm2 = 0;
    let triangles = 0;

    function accumulateTriangle(x1, y1, z1, x2, y2, z2, x3, y3, z3) {
      if (x1 < minX) minX = x1; if (x1 > maxX) maxX = x1;
      if (y1 < minY) minY = y1; if (y1 > maxY) maxY = y1;
      if (z1 < minZ) minZ = z1; if (z1 > maxZ) maxZ = z1;
      if (x2 < minX) minX = x2; if (x2 > maxX) maxX = x2;
      if (y2 < minY) minY = y2; if (y2 > maxY) maxY = y2;
      if (z2 < minZ) minZ = z2; if (z2 > maxZ) maxZ = z2;
      if (x3 < minX) minX = x3; if (x3 > maxX) maxX = x3;
      if (y3 < minY) minY = y3; if (y3 > maxY) maxY = y3;
      if (z3 < minZ) minZ = z3; if (z3 > maxZ) maxZ = z3;

      // Signed volume of tetrahedron formed with origin
      const v321 = x3 * y2 * z1;
      const v231 = x2 * y3 * z1;
      const v312 = x3 * y1 * z2;
      const v132 = x1 * y3 * z2;
      const v213 = x2 * y1 * z3;
      const v123 = x1 * y2 * z3;
      signedVolMm3 += (1 / 6) * (-v321 + v231 + v312 - v132 - v213 + v123);

      // Triangle surface area via cross product magnitude / 2
      const ax = x2 - x1, ay = y2 - y1, az = z2 - z1;
      const bx = x3 - x1, by = y3 - y1, bz = z3 - z1;
      const cx = ay * bz - az * by;
      const cy = az * bx - ax * bz;
      const cz = ax * by - ay * bx;
      surfaceAreaMm2 += 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz);
      triangles += 1;
    }

    if (isBinary) {
      let offset = 84;
      for (let i = 0; i < triCount; i++) {
        offset += 12; // skip facet normal
        const x1 = view.getFloat32(offset, true);
        const y1 = view.getFloat32(offset + 4, true);
        const z1 = view.getFloat32(offset + 8, true);
        const x2 = view.getFloat32(offset + 12, true);
        const y2 = view.getFloat32(offset + 16, true);
        const z2 = view.getFloat32(offset + 20, true);
        const x3 = view.getFloat32(offset + 24, true);
        const y3 = view.getFloat32(offset + 28, true);
        const z3 = view.getFloat32(offset + 32, true);
        accumulateTriangle(x1, y1, z1, x2, y2, z2, x3, y3, z3);
        offset += 38; // 36 bytes vertices + 2 bytes attribute byte count
      }
    } else {
      const decoder = new TextDecoder('utf-8');
      const text = decoder.decode(arrayBuffer);
      const vertexRegex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
      const verts = [];
      let m;
      while ((m = vertexRegex.exec(text)) !== null) {
        verts.push(Number(m[1]), Number(m[2]), Number(m[3]));
        if (verts.length === 9) {
          accumulateTriangle(verts[0], verts[1], verts[2], verts[3], verts[4], verts[5], verts[6], verts[7], verts[8]);
          verts.length = 0;
        }
      }
    }

    if (triangles === 0) {
      return { ok: false, error: 'Could not read any valid triangles from this STL file.' };
    }

    const volumeCm3 = Math.abs(signedVolMm3) / 1000;
    const surfaceAreaCm2 = surfaceAreaMm2 / 100;
    const sizeMm = {
      x: Number((maxX - minX).toFixed(2)),
      y: Number((maxY - minY).toFixed(2)),
      z: Number((maxZ - minZ).toFixed(2)),
    };

    return {
      ok: true,
      format: isBinary ? 'Binary STL' : 'ASCII STL',
      triangles,
      volumeCm3: Number(volumeCm3.toFixed(3)),
      surfaceAreaCm2: Number(surfaceAreaCm2.toFixed(2)),
      sizeMm,
    };
  }

  /**
   * Estimate part mass in grams from STL solid volume.
   * For FDM: accounts for shell walls (~1.2 mm effective shell thickness) plus interior infill %.
   * For Resin: infillPct is the share of the volume that is solid (100 = not hollowed).
   */
  function estimateMassFromVolumeCm3(volumeCm3, options) {
    const opts = options || {};
    const vol = Math.max(0, Number(volumeCm3) || 0);
    const areaCm2 = Math.max(0, Number(opts.surfaceAreaCm2) || 0);
    const density = Math.max(0.1, Number(opts.densityGcm3) || 1.24);
    const mode = opts.mode || 'fdm';
    const infillPct = Math.min(100, Math.max(0, Number(opts.infillPct ?? (mode === 'resin' ? 100 : 20))));

    if (mode === 'resin') {
      return Number((vol * (infillPct / 100) * density).toFixed(2));
    }

    // Effective shell volume using 0.12 cm (~1.2mm) average wall/top/bottom shell thickness, capped at total volume
    let shellVolCm3 = areaCm2 > 0 ? Math.min(vol, areaCm2 * 0.12) : vol * 0.35;
    if (infillPct >= 100) {
      shellVolCm3 = vol;
    }
    const interiorVolCm3 = Math.max(0, vol - shellVolCm3);
    const effectiveVolCm3 = shellVolCm3 + interiorVolCm3 * (infillPct / 100);
    // Add 10% allowance for skirt/brim/basic supports
    return Number((effectiveVolCm3 * density * 1.1).toFixed(2));
  }

  /**
   * Core unit cost, selling price, profit & batch scaling calculator.
   */
  function calculatePrintCost(rawInputs) {
    const input = rawInputs || {};
    const num = (v, fallback) => {
      if (v === '' || v === null || v === undefined) return fallback;
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return n < 0 ? 0 : n;
    };

    const mode = input.mode === 'resin' ? 'resin' : 'fdm';
    const weightGrams = num(input.weightGrams, 0);
    const materialPricePerKg = num(input.materialPricePerKg, 18);
    const wastePct = Math.min(100, num(input.wastePct, 5));
    const printHours = num(input.printHours, 0);
    const watts = num(input.watts, 130);
    const kwhRate = num(input.kwhRate, 0.24);
    const printerPrice = num(input.printerPrice, 450);
    const printerLifespanHours = Math.max(1, num(input.printerLifespanHours, 3000));
    const maintenancePerHour = num(input.maintenancePerHour, 0.10);
    const failurePct = Math.min(95, num(input.failurePct, 5));

    const setupMinutes = num(input.setupMinutes, 10);
    const postProcessMinutes = num(input.postProcessMinutes, 5);
    const hourlyLaborRate = num(input.hourlyLaborRate, 18);
    const resinConsumables = mode === 'resin' ? num(input.resinConsumables, 0.80) : 0;
    const hardwareCost = num(input.hardwareCost, 0);
    const packagingCost = num(input.packagingCost, 0);

    const marketplacePctFee = Math.min(90, num(input.marketplacePctFee, 0));
    const marketplaceFlatFee = num(input.marketplaceFlatFee, 0);
    const listingFee = num(input.listingFee, 0);
    const targetMarginPct = Math.min(90, Math.max(0, num(input.targetMarginPct, 50)));
    const taxRatePct = Math.min(50, num(input.taxRatePct, 0));

    // Per-unit direct manufacturing costs
    const materialCost = (weightGrams / 1000) * materialPricePerKg * (1 + wastePct / 100);
    const electricityCost = (watts / 1000) * printHours * kwhRate;
    const depreciationCost = (printerPrice / printerLifespanHours) * printHours;
    const maintenanceCost = maintenancePerHour * printHours;
    const machineCost = depreciationCost + maintenanceCost;

    const basePrintCost = materialCost + electricityCost + machineCost + resinConsumables;
    const failureRiskCost = basePrintCost * (failurePct / 100);

    const setupLaborCost = (setupMinutes / 60) * hourlyLaborRate;
    const postLaborCost = (postProcessMinutes / 60) * hourlyLaborRate;
    const laborCost = setupLaborCost + postLaborCost;

    const extrasCost = hardwareCost + packagingCost;
    const totalUnitCost = basePrintCost + failureRiskCost + laborCost + extrasCost;

    // Solve for pre-tax selling price S such that:
    // Net Revenue after fees = S * (1 - feePct) - flatFee - listingFee
    // Profit = Net Revenue - totalUnitCost = margin * S
    // => S * (1 - feePct - margin) = totalUnitCost + flatFee + listingFee
    const marginFrac = targetMarginPct / 100;
    const feeFrac = marketplacePctFee / 100;
    const denominator = 1 - feeFrac - marginFrac;

    let pricePreTax;
    let clampedWarning = false;
    if (denominator <= 0.05) {
      // Prevent division by zero or absurd negative prices when margin + fees >= 95%
      pricePreTax = (totalUnitCost + marketplaceFlatFee + listingFee) / 0.05;
      clampedWarning = true;
    } else {
      pricePreTax = (totalUnitCost + marketplaceFlatFee + listingFee) / denominator;
    }

    const platformFees = pricePreTax * feeFrac + marketplaceFlatFee + listingFee;
    const taxAmount = pricePreTax * (taxRatePct / 100);
    const priceWithTax = pricePreTax + taxAmount;
    const netProfit = pricePreTax - platformFees - totalUnitCost;
    const effectiveMarginPct = pricePreTax > 0 ? (netProfit / pricePreTax) * 100 : 0;
    const breakEvenPrice = (1 - feeFrac) > 0.05
      ? (totalUnitCost + marketplaceFlatFee + listingFee) / (1 - feeFrac)
      : totalUnitCost;

    // Batch scaling table (setup time amortized across the batch + modest bulk packaging/discount)
    const quantities = [1, 5, 10, 25, 50];
    const bulkDiscounts = { 1: 0, 5: 0.05, 10: 0.10, 25: 0.15, 50: 0.20 };
    const batchTable = quantities.map((qty) => {
      const amortizedSetup = setupLaborCost / qty;
      const unitCostBatch = basePrintCost + failureRiskCost + postLaborCost + amortizedSetup + extrasCost;
      const discount = bulkDiscounts[qty];
      const unitPriceBatch = pricePreTax * (1 - discount);
      const batchFees = unitPriceBatch * feeFrac + marketplaceFlatFee + listingFee;
      const unitProfitBatch = unitPriceBatch - batchFees - unitCostBatch;
      const totalRevenue = unitPriceBatch * qty;
      const totalProfit = unitProfitBatch * qty;
      const totalHours = printHours * qty;
      return {
        qty,
        discountPct: Math.round(discount * 100),
        unitCost: unitCostBatch,
        unitPrice: unitPriceBatch,
        unitProfit: unitProfitBatch,
        totalRevenue,
        totalProfit,
        totalHours,
        hourlyProfit: totalHours > 0 ? totalProfit / totalHours : 0,
      };
    });

    return {
      mode,
      breakdown: {
        materialCost,
        electricityCost,
        depreciationCost,
        maintenanceCost,
        machineCost,
        resinConsumables,
        failureRiskCost,
        setupLaborCost,
        postLaborCost,
        laborCost,
        hardwareCost,
        packagingCost,
        extrasCost,
      },
      totalUnitCost,
      platformFees,
      breakEvenPrice,
      pricePreTax,
      taxAmount,
      priceWithTax,
      netProfit,
      effectiveMarginPct,
      profitPerPrintHour: printHours > 0 ? netProfit / printHours : 0,
      clampedWarning,
      batchTable,
    };
  }

  return {
    MATERIAL_PRESETS,
    MARKETPLACE_PRESETS,
    getMarketplacePreset,
    CURRENCIES,
    parseDurationString,
    parseGcode,
    parseStl,
    estimateMassFromVolumeCm3,
    calculatePrintCost,
  };
});
