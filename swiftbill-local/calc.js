/**
 * SwiftBill Local — Pure Calculation & Formatting Module (UMD: browser + Node.js)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SwiftBillCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CURRENCIES = {
    GBP: { symbol: '£', code: 'GBP' },
    USD: { symbol: '$', code: 'USD' },
    EUR: { symbol: '€', code: 'EUR' },
    CAD: { symbol: 'CA$', code: 'CAD' },
    AUD: { symbol: 'A$', code: 'AUD' },
  };

  function calculateTotals(items, options) {
    const opts = options || {};
    const taxRatePct = Math.max(0, Math.min(50, Number(opts.taxRatePct) || 0));
    const discountType = opts.discountType === 'flat' ? 'flat' : 'pct';
    const discountVal = Math.max(0, Number(opts.discountVal) || 0);
    const amountPaid = Math.max(0, Number(opts.amountPaid) || 0);

    let subtotal = 0;
    let taxableSubtotal = 0;
    const lines = (Array.isArray(items) ? items : []).map((it) => {
      const qty = Math.max(0, Number(it.qty) || 0);
      const rate = Number(it.rate) || 0;
      const lineTotal = qty * rate;
      const taxable = it.taxable !== false;
      subtotal += lineTotal;
      if (taxable) taxableSubtotal += lineTotal;
      return {
        description: String(it.description || ''),
        qty,
        rate,
        taxable,
        lineTotal: Number(lineTotal.toFixed(2)),
      };
    });

    const discountAmount = discountType === 'pct'
      ? Math.max(0, subtotal * (Math.min(100, discountVal) / 100))
      : Math.min(Math.max(0, subtotal), discountVal);

    // Pro-rate discount onto taxable portion proportionally so tax stays accurate
    const discountFactor = subtotal > 0 ? Math.max(0, (subtotal - discountAmount) / subtotal) : 1;
    const taxableAfterDiscount = Math.max(0, taxableSubtotal * discountFactor);
    const taxAmount = taxableAfterDiscount * (taxRatePct / 100);
    const total = Math.max(0, subtotal - discountAmount + taxAmount);
    const balanceDue = Math.max(0, total - amountPaid);

    return {
      lines,
      subtotal: Number(subtotal.toFixed(2)),
      discountAmount: Number(discountAmount.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      total: Number(total.toFixed(2)),
      amountPaid: Number(amountPaid.toFixed(2)),
      balanceDue: Number(balanceDue.toFixed(2)),
    };
  }

  function formatMoney(amount, currencyCode) {
    const sym = (CURRENCIES[currencyCode] || CURRENCIES.GBP).symbol;
    const n = Number.isFinite(amount) ? amount : 0;
    const sign = n < 0 ? '-' : '';
    return `${sign}${sym}${Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function incrementDocNumber(current) {
    const s = String(current || 'INV-001');
    const m = s.match(/^(.*?)(\d+)$/);
    if (!m) return `${s}-2`;
    const nextNum = String(Number(m[2]) + 1).padStart(m[2].length, '0');
    return `${m[1]}${nextNum}`;
  }

  return { CURRENCIES, calculateTotals, formatMoney, incrementDocNumber };
});
