/**
 * KerfSmart — 2D Guillotine Cut-List Optimizer & Board-Foot Calculator (UMD)
 * Accounts accurately for saw kerf width, grain-direction locking, and multi-sheet stock.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.KerfSmart = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * Expand part entries with qty into individual pieces sorted largest-area-first (FFDH/guillotine heuristic).
   */
  function expandParts(parts) {
    const out = [];
    (Array.isArray(parts) ? parts : []).forEach((p, idx) => {
      const w = Number(p.w);
      const h = Number(p.h);
      const qty = Math.max(0, Math.floor(Number(p.qty) || 0));
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 || qty <= 0) return;
      for (let i = 0; i < qty; i++) {
        out.push({
          id: `${idx}-${i}`,
          label: String(p.label || `Part ${idx + 1}`).trim(),
          w,
          h,
          grainLock: Boolean(p.grainLock),
          area: w * h,
        });
      }
    });
    // Sort by largest side then area descending for clean sheet utilization
    out.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.area - a.area);
    return out;
  }

  function tryFitInSheet(sheet, piece, kerf) {
    let best = null;
    for (let i = 0; i < sheet.freeRects.length; i++) {
      const r = sheet.freeRects[i];
      const orientations = [{ w: piece.w, h: piece.h, rotated: false }];
      if (!piece.grainLock && piece.w !== piece.h) {
        orientations.push({ w: piece.h, h: piece.w, rotated: true });
      }
      for (const o of orientations) {
        if (o.w <= r.w + 1e-6 && o.h <= r.h + 1e-6) {
          // Best-short-side-fit score
          const leftoverX = Math.max(0, r.w - o.w);
          const leftoverY = Math.max(0, r.h - o.h);
          const score = Math.min(leftoverX, leftoverY);
          const areaWaste = r.w * r.h - o.w * o.h;
          if (!best || score < best.score || (score === best.score && areaWaste < best.areaWaste)) {
            best = { rectIndex: i, x: r.x, y: r.y, w: o.w, h: o.h, rotated: o.rotated, rect: r, score, areaWaste };
          }
        }
      }
    }
    if (!best) return false;

    const r = best.rect;
    sheet.placements.push({
      label: piece.label,
      x: Number(best.x.toFixed(3)),
      y: Number(best.y.toFixed(3)),
      w: Number(best.w.toFixed(3)),
      h: Number(best.h.toFixed(3)),
      rotated: best.rotated,
      grainLock: piece.grainLock,
    });

    // Remove used freeRect and perform guillotine split WITH saw kerf subtracted
    sheet.freeRects.splice(best.rectIndex, 1);
    const remRightW = r.w - best.w - kerf;
    const remBottomH = r.h - best.h - kerf;

    // Split along whichever axis leaves the larger contiguous offcut rectangle
    if (remRightW * r.h >= r.w * remBottomH) {
      if (remRightW > 0.01) {
        sheet.freeRects.push({ x: r.x + best.w + kerf, y: r.y, w: remRightW, h: r.h });
      }
      if (remBottomH > 0.01) {
        sheet.freeRects.push({ x: r.x, y: r.y + best.h + kerf, w: best.w, h: remBottomH });
      }
    } else {
      if (remBottomH > 0.01) {
        sheet.freeRects.push({ x: r.x, y: r.y + best.h + kerf, w: r.w, h: remBottomH });
      }
      if (remRightW > 0.01) {
        sheet.freeRects.push({ x: r.x + best.w + kerf, y: r.y, w: remRightW, h: best.h });
      }
    }
    return true;
  }

  function optimizeCutList(stock, parts, options) {
    const sw = Math.max(1, Number(stock?.w) || 2440);
    const sh = Math.max(1, Number(stock?.h) || 1220);
    const sheetPrice = Math.max(0, Number(stock?.price) || 0);
    const kerf = Math.max(0, Number(options?.kerf) || 0);
    const pieces = expandParts(parts);

    const sheets = [];
    const unplaced = [];

    for (const piece of pieces) {
      const fitsNormal = piece.w <= sw + 1e-6 && piece.h <= sh + 1e-6;
      const fitsRot = !piece.grainLock && piece.h <= sw + 1e-6 && piece.w <= sh + 1e-6;
      if (!fitsNormal && !fitsRot) {
        unplaced.push({ label: piece.label, w: piece.w, h: piece.h, grainLock: piece.grainLock });
        continue;
      }

      let placed = false;
      for (const sheet of sheets) {
        if (tryFitInSheet(sheet, piece, kerf)) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        const newSheet = {
          index: sheets.length + 1,
          w: sw,
          h: sh,
          placements: [],
          freeRects: [{ x: 0, y: 0, w: sw, h: sh }],
        };
        if (tryFitInSheet(newSheet, piece, kerf)) {
          sheets.push(newSheet);
        } else {
          unplaced.push({ label: piece.label, w: piece.w, h: piece.h, grainLock: piece.grainLock });
        }
      }
    }

    const sheetArea = sw * sh;
    let totalUsedArea = 0;
    const sheetSummaries = sheets.map((s) => {
      const usedArea = s.placements.reduce((acc, p) => acc + p.w * p.h, 0);
      totalUsedArea += usedArea;
      const eff = sheetArea > 0 ? (usedArea / sheetArea) * 100 : 0;
      return {
        index: s.index,
        w: s.w,
        h: s.h,
        placements: s.placements,
        usedArea,
        wastePct: Number(Math.max(0, 100 - eff).toFixed(1)),
        efficiencyPct: Number(eff.toFixed(1)),
      };
    });

    const totalStockArea = sheets.length * sheetArea;
    const overallEff = totalStockArea > 0 ? (totalUsedArea / totalStockArea) * 100 : 0;

    return {
      sheets: sheetSummaries,
      sheetCount: sheets.length,
      totalPartsPlaced: pieces.length - unplaced.length,
      unplaced,
      efficiencyPct: Number(overallEff.toFixed(1)),
      wastePct: Number(Math.max(0, 100 - overallEff).toFixed(1)),
      estimatedCost: Number((sheets.length * sheetPrice).toFixed(2)),
    };
  }

  /**
   * Standard hardwood Board-Foot calculator: BF = (Thickness_in * Width_in * Length_ft * Qty) / 12
   */
  function calcBoardFeet(thicknessIn, widthIn, lengthFt, qty, pricePerBf) {
    const t = Math.max(0, Number(thicknessIn) || 0);
    const w = Math.max(0, Number(widthIn) || 0);
    const l = Math.max(0, Number(lengthFt) || 0);
    const q = Math.max(0, Number(qty) || 0);
    const p = Math.max(0, Number(pricePerBf) || 0);
    const bf = (t * w * l * q) / 12;
    return {
      boardFeet: Number(bf.toFixed(2)),
      cost: Number((bf * p).toFixed(2)),
    };
  }

  return { expandParts, optimizeCutList, calcBoardFeet };
});
