/**
 * DriftTone Procedural Web Audio API Engine
 * Synthesizes brown/pink/white noise, rain, wind, ambient drone, and chimes locally.
 * ZERO external audio files — £0 hosting bandwidth forever.
 */
(function (root) {
  'use strict';

  class DriftAudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.gains = {};
      this.started = false;
      this.muted = false;
      this.volumes = { brown: 0.45, pink: 0.0, white: 0.0, rain: 0.35, wind: 0.15, drone: 0.2 };
    }

    init() {
      if (this.started) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Web Audio API is not supported in this browser.');
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);

      const sr = this.ctx.sampleRate;
      const len = sr * 4;

      // 1. White Noise Buffer
      const whiteBuf = this.ctx.createBuffer(1, len, sr);
      const wd = whiteBuf.getChannelData(0);
      for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;

      // 2. Pink Noise Buffer (Paul Kellet 7-tap filter approximation)
      const pinkBuf = this.ctx.createBuffer(1, len, sr);
      const pd = pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
        b6 = w * 0.115926;
      }

      // 3. Brown Noise Buffer (Leaky integrator)
      const brownBuf = this.ctx.createBuffer(1, len, sr);
      const bd = brownBuf.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        bd[i] = (lastOut + 0.02 * w) / 1.02;
        lastOut = bd[i];
        bd[i] *= 2.8;
      }

      const attachNoise = (name, buf, filterType, freq, q) => {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = this.ctx.createGain();
        g.gain.value = this.volumes[name] || 0;
        let tail = src;
        if (filterType) {
          const f = this.ctx.createBiquadFilter();
          f.type = filterType;
          f.frequency.value = freq;
          if (q) f.Q.value = q;
          src.connect(f);
          tail = f;
        }
        tail.connect(g);
        g.connect(this.master);
        src.start();
        this.gains[name] = g;
        return tail;
      };

      attachNoise('white', whiteBuf, 'lowpass', 7500);
      attachNoise('pink', pinkBuf, 'lowpass', 4200);
      attachNoise('brown', brownBuf, 'lowpass', 620);

      // Rain: pink noise bandpass modulated gently
      const rainFilter = attachNoise('rain', pinkBuf, 'bandpass', 1800, 0.45);
      const rainLfo = this.ctx.createOscillator();
      const rainLfoGain = this.ctx.createGain();
      rainLfo.frequency.value = 0.14;
      rainLfoGain.gain.value = 320;
      rainLfo.connect(rainLfoGain);
      rainLfoGain.connect(rainFilter.frequency);
      rainLfo.start();

      // Wind: brown noise bandpass sweeping slowly
      const windFilter = attachNoise('wind', brownBuf, 'bandpass', 360, 1.4);
      const windLfo = this.ctx.createOscillator();
      const windLfoGain = this.ctx.createGain();
      windLfo.frequency.value = 0.08;
      windLfoGain.gain.value = 180;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);
      windLfo.start();

      // Ambient warm drone: two softly detuned sine oscillators
      const droneGain = this.ctx.createGain();
      droneGain.gain.value = (this.volumes.drone || 0) * 0.25;
      const o1 = this.ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 110;
      const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 164.81;
      o1.connect(droneGain); o2.connect(droneGain);
      droneGain.connect(this.master);
      o1.start(); o2.start();
      this.gains.drone = droneGain;

      this.started = true;
    }

    setChannel(name, val) {
      const clamped = Math.max(0, Math.min(1, Number(val) || 0));
      this.volumes[name] = clamped;
      if (this.gains[name] && this.ctx) {
        const scaled = name === 'drone' ? clamped * 0.25 : clamped;
        this.gains[name].gain.setTargetAtTime(scaled, this.ctx.currentTime, 0.06);
      }
    }

    setMaster(val) {
      const clamped = Math.max(0, Math.min(1, Number(val) || 0));
      if (this.master && this.ctx && !this.muted) {
        this.master.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.05);
      }
    }

    toggleMute(masterSliderVal) {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : masterSliderVal, this.ctx.currentTime, 0.04);
      }
      return this.muted;
    }

    async resume() {
      this.init();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    }

    async pause() {
      if (this.ctx && this.ctx.state === 'running') await this.ctx.suspend();
    }

    playChime() {
      try {
        this.init();
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(528, now);
        osc.frequency.exponentialRampToValueAtTime(396, now + 1.4);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.28, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 1.85);
      } catch { /* ignore headless audio restrictions */ }
    }
  }

  root.DriftAudioEngine = DriftAudioEngine;
})(typeof self !== 'undefined' ? self : this);
