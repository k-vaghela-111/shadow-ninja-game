/**
 * Procedural Web Audio API Sound & Dynamic Ninja Soundtrack Engine
 * Works offline with zero external audio assets and safely no-ops in headless tests.
 */
(function (global) {
  'use strict';

  const PENTATONIC_SCALE = [220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33]; // A minor pentatonic
  const DARK_SCALE = [196.0, 207.65, 261.63, 293.66, 311.13, 392.0, 415.30]; // In-Sen Japanese shadow mode

  class ShadowAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.muted = false;
      this.musicTimer = null;
      this.musicStep = 0;
      this.musicIntensity = 'ambient'; // 'ambient' | 'action' | 'duel'
      this.noiseBuffer = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return true;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.master.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.85;
        this.sfxGain.connect(this.master);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.28;
        this.musicGain.connect(this.master);

        // Subtle atmospheric echo bus for spatial depth on koto, flute, parries & ultimates
        this.echoSend = this.ctx.createGain();
        this.echoSend.gain.value = 0.22;
        const delay = this.ctx.createDelay(0.5);
        delay.delayTime.value = 0.19;
        const echoFilter = this.ctx.createBiquadFilter();
        echoFilter.type = 'lowpass';
        echoFilter.frequency.value = 1900;
        const echoFeedback = this.ctx.createGain();
        echoFeedback.gain.value = 0.28;
        this.echoSend.connect(delay);
        delay.connect(echoFilter);
        echoFilter.connect(echoFeedback);
        echoFeedback.connect(delay);
        echoFilter.connect(this.master);
        this.musicGain.connect(this.echoSend);

        // Pre-bake white noise buffer for wind, smoke, slashes, explosions
        const sampleRate = this.ctx.sampleRate;
        const length = sampleRate * 1.5;
        this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        return true;
      } catch (_err) {
        this.ctx = null;
        return false;
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
      }
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    startMusic(mode = 'action') {
      this.musicIntensity = mode;
      if (!this.init()) return;
      if (this.musicTimer) return;
      this.musicStep = 0;
      this.musicTimer = setInterval(() => this._tickMusic(), 260);
    }

    setMusicMode(mode) {
      this.musicIntensity = mode;
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    _tickMusic() {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      const t = this.ctx.currentTime;
      const step = this.musicStep++;
      const scale = this.musicIntensity === 'duel' ? DARK_SCALE : PENTATONIC_SCALE;

      // Deep taiko pulse on beats 0, 4, 6 (intense) or 0, 8 (ambient)
      const isDuel = this.musicIntensity === 'duel';
      const isAction = this.musicIntensity === 'action';
      if (step % 8 === 0 || (isDuel && (step % 8 === 3 || step % 8 === 6)) || (isAction && step % 8 === 4)) {
        this._taiko(t, step % 8 === 0 ? 0.35 : 0.2);
      }

      // Shamisen / Koto pluck arpeggio
      if (step % 2 === 0 && (isDuel || isAction || step % 4 === 0)) {
        const idx = (step * 3 + Math.floor(step / 8)) % scale.length;
        const freq = scale[idx] * (step % 16 >= 8 ? 1 : 0.5);
        this._kotoPluck(t, freq, isDuel ? 0.14 : 0.09);
      }

      // Shakuhachi-like breath pad every 16 steps
      if (step % 16 === 0) {
        const note = scale[(step / 16) % scale.length] * 2;
        this._fluteBreath(t, note, 0.08);
      }
    }

    _taiko(t, vol) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.22);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.3);
    }

    _kotoPluck(t, freq, vol) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 4, t);
      filter.frequency.exponentialRampToValueAtTime(freq * 1.1, t + 0.22);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.28);
    }

    _fluteBreath(t, freq, vol) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.97, t);
      osc.frequency.linearRampToValueAtTime(freq, t + 0.25);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 1.45);
    }

    _playNoise(duration, filterType, startFreq, endFreq, vol) {
      if (!this.ctx || !this.noiseBuffer || this.muted) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(startFreq, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + duration + 0.02);
    }

    _playTone(type, f1, f2, duration, vol) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + duration);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    }

    play(eventName) {
      // Sound effects are fired from inside the physics step, so they must NEVER throw and must
      // never pile up: frantic button mashing used to stack dozens of oscillators and could abort
      // the simulation step (frozen controls).
      try {
        if (!this.ctx && !this.init()) return;
        if (!this.ctx || this.muted) return;

        const now = this.ctx.currentTime;
        if (!this._lastPlay) { this._lastPlay = Object.create(null); this._recent = []; }
        if (now - (this._lastPlay[eventName] || -1) < 0.05) return;          // same sound at most every 50ms
        this._recent = this._recent.filter(t => now - t < 0.12);
        if (this._recent.length >= 7) return;                                // hard cap on simultaneous voices
        this._lastPlay[eventName] = now;
        this._recent.push(now);

        this._playEvent(eventName);
      } catch (_err) {
        /* audio problems must never interrupt gameplay */
      }
    }

    _playEvent(eventName) {
      switch (eventName) {
        case 'jump':
          this._playNoise(0.11, 'bandpass', 600, 1400, 0.16);
          this._playTone('sine', 210, 420, 0.11, 0.14);
          break;
        case 'doubleJump':
          this._playNoise(0.14, 'bandpass', 900, 2200, 0.2);
          this._playTone('triangle', 320, 680, 0.12, 0.16);
          break;
        case 'wallJump':
          this._playNoise(0.09, 'highpass', 800, 1800, 0.18);
          this._playTone('square', 180, 460, 0.08, 0.08);
          break;
        case 'shuriken':
          this._playNoise(0.09, 'bandpass', 2800, 950, 0.24);
          this._playTone('triangle', 1420, 560, 0.07, 0.12);
          break;
        case 'slash':
          this._playNoise(0.15, 'bandpass', 3200, 480, 0.36);
          this._playTone('sawtooth', 460, 115, 0.12, 0.14);
          this._playTone('sine', 1950, 2600, 0.08, 0.08);
          break;
        case 'parry':
          this._playTone('sine', 1650, 2450, 0.22, 0.28);
          this._playTone('triangle', 2480, 1480, 0.24, 0.22);
          this._playTone('sine', 3320, 2900, 0.18, 0.14);
          break;
        case 'dash':
          this._playNoise(0.16, 'lowpass', 2100, 240, 0.3);
          this._playTone('sine', 360, 95, 0.16, 0.17);
          break;
        case 'ultimate':
          this._playNoise(0.48, 'bandpass', 1600, 300, 0.44);
          this._playTone('sawtooth', 130, 540, 0.38, 0.24);
          this._playTone('sine', 660, 220, 0.48, 0.26);
          this._playTone('sine', 95, 36, 0.42, 0.3);
          break;
        case 'hit':
          this._playNoise(0.11, 'lowpass', 1100, 200, 0.32);
          this._playTone('square', 190, 62, 0.11, 0.2);
          this._playTone('sine', 120, 45, 0.1, 0.24);
          break;
        case 'hurt':
          this._playNoise(0.18, 'lowpass', 700, 150, 0.36);
          this._playTone('sawtooth', 220, 75, 0.22, 0.24);
          break;
        case 'enemyDie':
          this._playNoise(0.22, 'bandpass', 900, 180, 0.3);
          this._playTone('triangle', 280, 70, 0.2, 0.2);
          break;
        case 'explode':
          this._playNoise(0.42, 'lowpass', 620, 65, 0.5);
          this._playTone('sine', 110, 32, 0.38, 0.36);
          break;
        case 'switch':
          this._playTone('triangle', 440, 660, 0.12, 0.2);
          this._playTone('sine', 880, 1174, 0.16, 0.15);
          break;
        case 'gate':
          this._playNoise(0.32, 'lowpass', 320, 90, 0.3);
          this._playTone('sawtooth', 85, 55, 0.32, 0.14);
          break;
        case 'portal':
          this._playTone('sine', 320, 980, 0.25, 0.22);
          this._playTone('triangle', 640, 280, 0.25, 0.14);
          break;
        case 'pickup':
          this._playTone('sine', 587, 880, 0.12, 0.18);
          setTimeout(() => this._playTone('sine', 880, 1174, 0.16, 0.18), 75);
          break;
        case 'checkpoint':
          this._playTone('triangle', 440, 659, 0.18, 0.2);
          setTimeout(() => this._playTone('sine', 659, 880, 0.24, 0.2), 110);
          break;
        case 'victory':
          [440, 587.33, 659.25, 880].forEach((freq, i) => {
            setTimeout(() => this._playTone('triangle', freq, freq * 1.01, 0.32, 0.22), i * 110);
          });
          break;
        case 'defeat':
          [329.63, 293.66, 220, 164.81].forEach((freq, i) => {
            setTimeout(() => this._playTone('sawtooth', freq, freq * 0.96, 0.35, 0.16), i * 140);
          });
          break;
        default:
          break;
      }
    }
  }

  global.ShadowAudio = new ShadowAudio();
})(typeof window !== 'undefined' ? window : globalThis);
