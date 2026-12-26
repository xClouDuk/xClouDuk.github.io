(function () {
  'use strict';
  const T = window.DriftTimer;
  const engine = new window.DriftAudioEngine();
  const STORE_KEY = 'drifttone_mix_v1';
  const $ = (id) => document.getElementById(id);

  let phase = 'focus';
  let remaining = 25 * 60;
  let running = false;
  let completed = 0;
  let intervalId = null;
  let audioOn = false;

  const PRESETS = {
    deep: { brown: 0.65, pink: 0.0, white: 0.0, rain: 0.1, wind: 0.0, drone: 0.25 },
    rain: { brown: 0.25, pink: 0.1, white: 0.0, rain: 0.75, wind: 0.2, drone: 0.0 },
    wind: { brown: 0.45, pink: 0.0, white: 0.0, rain: 0.0, wind: 0.65, drone: 0.15 },
  };

  function getCfg() {
    return {
      focusMin: parseInt($('dur-focus').value, 10) || 25,
      shortMin: parseInt($('dur-short').value, 10) || 5,
      longMin: parseInt($('dur-long').value, 10) || 15,
    };
  }

  function renderClock() {
    $('clock-display').textContent = T.formatMMSS(remaining);
    $('session-count').textContent = `Completed focus blocks: ${completed}`;
    document.querySelectorAll('.phase-tabs .pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.phase === phase);
    });
  }

  function stopTimer() {
    running = false;
    clearInterval(intervalId);
    intervalId = null;
    $('timer-start-btn').textContent = phase === 'focus' ? 'Start Focus' : 'Start Break';
  }

  function setPhase(nextP) {
    stopTimer();
    phase = nextP;
    remaining = T.durationForPhase(phase, getCfg());
    renderClock();
  }

  function tick() {
    remaining -= 1;
    if (remaining <= 0) {
      engine.playChime();
      const res = T.nextPhase(phase, completed);
      phase = res.phase;
      completed = res.completedFocusSessions;
      remaining = T.durationForPhase(phase, getCfg());
    }
    renderClock();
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
      out[el.dataset.ch] = parseFloat(el.value) || 0;
    });
    return out;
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

    document.querySelectorAll('.phase-tabs .pill').forEach((btn) => {
      btn.addEventListener('click', () => setPhase(btn.dataset.phase));
    });

    $('timer-start-btn').addEventListener('click', () => {
      if (running) {
        stopTimer();
      } else {
        running = true;
        $('timer-start-btn').textContent = 'Pause';
        intervalId = setInterval(tick, 1000);
      }
    });

    $('timer-reset-btn').addEventListener('click', () => setPhase(phase));
    $('chime-test-btn').addEventListener('click', () => engine.playChime());
    ['dur-focus', 'dur-short', 'dur-long'].forEach((id) => {
      $(id).addEventListener('change', () => { if (!running) setPhase(phase); });
    });

    $('audio-toggle-btn').addEventListener('click', async () => {
      try {
        if (!audioOn) {
          await engine.resume();
          audioOn = true;
          $('audio-toggle-btn').textContent = 'Pause Audio';
          $('audio-status').textContent = 'Playing live synthesized soundscape (0 network usage).';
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
      const muted = engine.toggleMute(parseFloat($('master-vol').value) || 0.7);
      $('mute-btn').textContent = muted ? 'Unmute' : 'Mute';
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
