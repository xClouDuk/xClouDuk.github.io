/**
 * DriftTone Pomodoro Timer State & Formatting Module (UMD: browser + Node.js)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DriftTimer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function formatMMSS(totalSeconds) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function nextPhase(currentPhase, completedFocusSessions) {
    if (currentPhase === 'focus') {
      const done = completedFocusSessions + 1;
      return { phase: done % 4 === 0 ? 'long' : 'short', completedFocusSessions: done };
    }
    return { phase: 'focus', completedFocusSessions };
  }

  function clampMinutes(val, fallback) {
    if (val === '' || val === null || val === undefined) return fallback;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(120, Math.max(1, Math.round(n)));
  }

  function durationForPhase(phase, cfg) {
    const c = cfg || { focusMin: 25, shortMin: 5, longMin: 15 };
    if (phase === 'short') return clampMinutes(c.shortMin, 5) * 60;
    if (phase === 'long') return clampMinutes(c.longMin, 15) * 60;
    return clampMinutes(c.focusMin, 25) * 60;
  }

  return { formatMMSS, nextPhase, durationForPhase, clampMinutes };
});
