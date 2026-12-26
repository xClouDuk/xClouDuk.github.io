(function () {
  'use strict';
  const T = window.DriftTimer;
  const engine = new window.DriftAudioEngine();
  const STORE_KEY = 'drifttone_mix_v1';
  const BASE_TITLE = document.title;
  const $ = (id) => document.getElementById(id);

  let phase = 'focus';
  let remaining = 25 * 60;
  let targetEndMs = null;
  let running = false;
  let completed = 0;
  let intervalId = null;
  let audioOn = false;

  const PRESETS = {
    deep: { brown: 0.65, pink: 0.0, white: 0.0, rain: 0.1, wind: 0.0, drone: 0.25 },
    rain: { brown: 0.25, pink: 0.1, white: 0.0, rain: 0.75, wind: 0.2, drone: 0.0 },
    wind: { brown: 0.45, pink: 0.0, white: 0.0, rain: 0.0, wind: 0.65, drone: 0.15 },
  };

  function clampDur(id, fallback) {
    const raw = $(id).value;
    if (T.clampMinutes) return T.clampMinutes(raw, fallback);
    if (raw === '' || raw === null || raw === undefined) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.min(120, Math.max(1, Math.round(n))) : fallback;
  }

  function getCfg() {
    return {
      focusMin: clampDur('dur-focus', 25),
      shortMin: clampDur('dur-short', 5),
      longMin: clampDur('dur-long', 15),
    };
  }

  function phaseLabel(p) {
    if (p === 'short') return 'Short Break';
    if (p === 'long') return 'Long Break';
    return 'Focus';
  }

  function renderPhaseLabels() {
    const cfg = getCfg();
    const map = {
      focus: `Focus (${cfg.focusMin}m)`,
      short: `Short Break (${cfg.shortMin}m)`,
      long: `Long Break (${cfg.longMin}m)`,
    };
    document.querySelectorAll('.phase-tabs .pill').forEach((b) => {
      if (map[b.dataset.phase]) b.textContent = map[b.dataset.phase];
      b.classList.toggle('active', b.dataset.phase === phase);
    });
  }

  function renderClock() {
    const formatted = T.formatMMSS(remaining);
    $('clock-display').textContent = formatted;
    $('session-count').textContent = `Completed focus blocks: ${completed}`;
    renderPhaseLabels();
    document.title = running ? `${formatted} • ${phaseLabel(phase)} — DriftTone` : BASE_TITLE;
  }

  function stopTimer() {
    running = false;
    targetEndMs = null;
    clearInterval(intervalId);
    intervalId = null;
    $('timer-start-btn').textContent = phase === 'focus' ? 'Start Focus' : 'Start Break';
    document.title = BASE_TITLE;
  }

  function setPhase(nextP) {
    stopTimer();
    phase = nextP;
    remaining = T.durationForPhase(phase, getCfg());
    renderClock();
  }

  function tick() {
    if (!running || targetEndMs === null) return;
    const left = Math.max(0, Math.ceil((targetEndMs - Date.now()) / 1000));
    if (left <= 0) {
      engine.playChime();
      const res = T.nextPhase(phase, completed);
      phase = res.phase;
      completed = res.completedFocusSessions;
      remaining = T.durationForPhase(phase, getCfg());
      targetEndMs = Date.now() + remaining * 1000;
      renderClock();
      return;
    }
    if (left !== remaining) {
      remaining = left;
      renderClock();
    }
  }

  function applyMix(mix) {
    Object.entries(mix).forEach(([ch, val]) => {
      const el = document.querySelector(`input[data-ch="${ch}"]`);
      if (el) el.value = val;
      engine.setChannel(ch, val);
    });
  }

  function currentMix() {
    const out = {};
    document.querySelectorAll('input[data-ch]').forEach((el) => {
      const n = parseFloat(el.value);
      out[el.dataset.ch] = Number.isFinite(n) ? n : 0;
    });
    return out;
  }

  function getMasterVal() {
    const n = parseFloat($('master-vol').value);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.7;
  }

  function renderCustomMix() {
    const wrap = $('custom-presets');
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { saved = null; }
    wrap.innerHTML = '';
    if (saved) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pill'; b.textContent = 'Load Saved Mix';
      b.addEventListener('click', () => { applyMix(saved); $('audio-status').textContent = 'Loaded your saved mix.'; });
      wrap.appendChild(b);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderClock();
    renderCustomMix();

    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    document.addEventListener('visibilitychange', () => {
      if (running) tick();
    });

    document.querySelectorAll('.phase-tabs .pill').forEach((btn) => {
      btn.addEventListener('click', () => setPhase(btn.dataset.phase));
    });

    $('timer-start-btn').addEventListener('click', () => {
      if (running) {
        tick();
        stopTimer();
        renderClock();
      } else {
        running = true;
        targetEndMs = Date.now() + remaining * 1000;
        $('timer-start-btn').textContent = 'Pause';
        renderClock();
        intervalId = setInterval(tick, 250);
      }
    });

    $('timer-reset-btn').addEventListener('click', () => setPhase(phase));
    $('chime-test-btn').addEventListener('click', () => engine.playChime());
    ['dur-focus', 'dur-short', 'dur-long'].forEach((id) => {
      $(id).addEventListener('input', renderPhaseLabels);
      $(id).addEventListener('change', () => {
        if (!running) setPhase(phase);
        else renderPhaseLabels();
      });
    });

    $('audio-toggle-btn').addEventListener('click', async () => {
      try {
        if (!audioOn) {
          await engine.resume(getMasterVal(), currentMix());
          audioOn = true;
          $('audio-toggle-btn').textContent = 'Pause Audio';
          $('audio-status').textContent = engine.muted
            ? 'Audio active (currently muted — click Unmute to hear).'
            : 'Playing live synthesized soundscape (0 network usage).';
        } else {
          await engine.pause();
          audioOn = false;
          $('audio-toggle-btn').textContent = 'Play Audio';
          $('audio-status').textContent = 'Audio paused.';
        }
      } catch (err) {
        $('audio-status').textContent = `Audio unavailable: ${err.message}`;
      }
    });

    $('mute-btn').addEventListener('click', () => {
      const muted = engine.toggleMute(getMasterVal());
      $('mute-btn').textContent = muted ? 'Unmute' : 'Mute';
      if (audioOn) {
        $('audio-status').textContent = muted
          ? 'Audio muted.'
          : 'Playing live synthesized soundscape (0 network usage).';
      }
    });

    document.querySelectorAll('input[data-ch]').forEach((el) => {
      el.addEventListener('input', (e) => engine.setChannel(e.target.dataset.ch, e.target.value));
    });
    $('master-vol').addEventListener('input', (e) => engine.setMaster(e.target.value));

    document.querySelectorAll('.preset-quick').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyMix(PRESETS[btn.dataset.p]);
        $('audio-status').textContent = `Applied "${btn.textContent}" preset.`;
      });
    });

    $('save-mix-btn').addEventListener('click', () => {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(currentMix()));
        renderCustomMix();
        $('audio-status').textContent = 'Custom mix saved locally in your browser.';
      } catch {
        $('audio-status').textContent = 'Could not save mix (storage blocked).';
      }
    });
  });
})();
