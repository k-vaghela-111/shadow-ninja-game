/**
 * AAA 2D Render Pipeline, Pre-Warmed Sprite Atlas, Dynamic 2D Lighting,
 * WebGL2 Post-Processing (with Canvas 2D Fallback) & Auto-Adaptive Quality Governor.
 * Purely visual — never alters gameplay simulation or gameplay RNG.
 */
(function (global) {
  'use strict';

  // Polyfill roundRect if missing on older browser engines
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rad = Math.min(typeof r === 'number' ? r : (Array.isArray(r) ? r[0] : 0), Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
      return this;
    };
  }

  // Dedicated deterministic PRNG for cosmetic VFX only (never touches Math.random)
  class CosmeticRNG {
    constructor(seed = 0x5EED1234) {
      this.state = seed >>> 0;
    }
    seed(s) {
      this.state = (s >>> 0) || 0x5EED1234;
    }
    next() {
      let t = (this.state += 0x6D2B79F5) | 0;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    range(min, max) {
      return min + (max - min) * this.next();
    }
    int(min, maxInclusive) {
      return min + Math.floor(this.next() * (maxInclusive - min + 1));
    }
  }

  // Zero-allocation fixed-capacity pool
  class ObjectPool {
    constructor(capacity, factory) {
      this.items = new Array(capacity);
      this.active = 0;
      this.capacity = capacity;
      for (let i = 0; i < capacity; i++) {
        this.items[i] = factory();
      }
    }
    alloc() {
      if (this.active < this.capacity) {
        return this.items[this.active++];
      }
      // Overwrite oldest slot when full (graceful LOD degradation)
      const recycled = this.items[0];
      this.items[0] = this.items[this.active - 1];
      this.items[this.active - 1] = recycled;
      return recycled;
    }
    releaseAt(index) {
      const last = --this.active;
      if (index !== last) {
        const tmp = this.items[index];
        this.items[index] = this.items[last];
        this.items[last] = tmp;
      }
    }
    clear() {
      this.active = 0;
    }
  }

  const TIER_ORDER = ['low', 'medium', 'high', 'ultra'];
  const TIER_CONFIG = {
    low: {
      resScale: 0.72,
      maxDpr: 1.0,
      bloomPasses: 0,
      bloomScale: 0.25,
      particleScale: 0.35,
      lighting: false,
      reflections: false,
      grain: false,
      godRays: false,
      fogLayers: 1,
      parallaxDetail: 0
    },
    medium: {
      resScale: 0.88,
      maxDpr: 1.15,
      bloomPasses: 1,
      bloomScale: 0.25,
      particleScale: 0.65,
      lighting: true,
      reflections: false,
      grain: false,
      godRays: true,
      fogLayers: 2,
      parallaxDetail: 1
    },
    high: {
      resScale: 1.0,
      maxDpr: 1.35,
      bloomPasses: 2,
      bloomScale: 0.35,
      particleScale: 0.85,
      lighting: true,
      reflections: true,
      grain: true,
      godRays: true,
      fogLayers: 3,
      parallaxDetail: 2
    },
    ultra: {
      resScale: 1.0,
      maxDpr: 2.0,
      bloomPasses: 2,
      bloomScale: 0.5,
      particleScale: 1.0,
      lighting: true,
      reflections: true,
      grain: true,
      godRays: true,
      fogLayers: 3,
      parallaxDetail: 2
    }
  };

  // Balanced cinematic color grading & atmospheric tuning per realm theme
  const REALM_GRADING = {
    bamboo:       { tint: [0.96, 1.01, 1.01], contrast: 1.01, sat: 0.98, bloomMul: 0.68, fogHeight: 0.42, waterY: 1120 },
    shrine:       { tint: [0.97, 0.99, 1.04], contrast: 1.02, sat: 0.98, bloomMul: 0.72, fogHeight: 0.45, waterY: 1150 },
    citadel:      { tint: [1.01, 0.96, 1.05], contrast: 1.03, sat: 1.00, bloomMul: 0.80, fogHeight: 0.40, waterY: null },
    volcano:      { tint: [1.05, 0.96, 0.92], contrast: 1.04, sat: 1.02, bloomMul: 0.85, fogHeight: 0.44, waterY: null },
    eclipse:      { tint: [1.03, 1.00, 0.95], contrast: 1.04, sat: 0.98, bloomMul: 0.82, fogHeight: 0.42, waterY: null },
    glacier:      { tint: [0.94, 1.00, 1.06], contrast: 1.02, sat: 0.96, bloomMul: 0.74, fogHeight: 0.46, waterY: 1460 },
    sakura:       { tint: [1.04, 0.97, 1.02], contrast: 1.02, sat: 1.02, bloomMul: 0.78, fogHeight: 0.42, waterY: 790 },
    abyss:        { tint: [0.96, 0.97, 1.06], contrast: 1.04, sat: 1.00, bloomMul: 0.86, fogHeight: 0.44, waterY: null },
    jungle:       { tint: [0.95, 1.04, 0.97], contrast: 1.02, sat: 1.00, bloomMul: 0.72, fogHeight: 0.46, waterY: 1480 },
    sunlit_canyon:{ tint: [1.06, 0.99, 0.93], contrast: 1.03, sat: 1.02, bloomMul: 0.75, fogHeight: 0.40, waterY: null },
    storm_ocean:  { tint: [0.93, 0.99, 1.05], contrast: 1.03, sat: 0.96, bloomMul: 0.75, fogHeight: 0.48, waterY: 1450 },
    neon_cyber:   { tint: [0.98, 0.96, 1.05], contrast: 1.05, sat: 1.06, bloomMul: 0.90, fogHeight: 0.36, waterY: 1510 },
    blood_eclipse:{ tint: [1.07, 0.93, 0.95], contrast: 1.05, sat: 1.02, bloomMul: 0.84, fogHeight: 0.44, waterY: null },
    astral_sky:   { tint: [1.01, 1.01, 1.04], contrast: 1.01, sat: 1.00, bloomMul: 0.82, fogHeight: 0.50, waterY: null }
  };

  class VisualSettings {
    constructor() {
      const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.reducedMotion = !!reduced;
      this.quality = 'auto';        // 'auto' | 'low' | 'medium' | 'high' | 'ultra'
      this.bloom = true;
      this.screenShake = reduced ? 0.25 : 1.0;
      this.flashIntensity = reduced ? 0.35 : 1.0;
      this.particleDensity = reduced ? 0.5 : 1.0;
      this.motionBlur = !reduced;
      this.storageKey = 'kage_visual_settings_v2';
      this.load();
    }

    load() {
      try {
        if (typeof localStorage === 'undefined') return;
        const raw = localStorage.getItem(this.storageKey);
        if (!raw) return;
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          if (['auto', 'low', 'medium', 'high', 'ultra'].includes(s.quality)) this.quality = s.quality;
          if (typeof s.bloom === 'boolean') this.bloom = s.bloom;
          if (typeof s.screenShake === 'number') this.screenShake = Math.max(0, Math.min(1, s.screenShake));
          if (typeof s.flashIntensity === 'number') this.flashIntensity = Math.max(0.1, Math.min(1, s.flashIntensity));
          if (typeof s.particleDensity === 'number') this.particleDensity = Math.max(0.25, Math.min(1, s.particleDensity));
          if (typeof s.motionBlur === 'boolean') this.motionBlur = s.motionBlur;
        }
      } catch (_) {}
    }

    save() {
      try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(this.storageKey, JSON.stringify({
          quality: this.quality,
          bloom: this.bloom,
          screenShake: this.screenShake,
          flashIntensity: this.flashIntensity,
          particleDensity: this.particleDensity,
          motionBlur: this.motionBlur
        }));
      } catch (_) {}
    }
  }

  class QualityGovernor {
    constructor(settings) {
      this.settings = settings;
      this.effectiveTier = settings.quality === 'auto' ? 'ultra' : settings.quality;
      this.overBudgetFrames = 0;
      this.underBudgetFrames = 0;
      this.avgFrameMs = 16.0;
      this.onTierChange = null;
      this._cooldown = 0;
    }

    getConfig() {
      const tier = this.settings.quality === 'auto' ? this.effectiveTier : this.settings.quality;
      return TIER_CONFIG[tier] || TIER_CONFIG.high;
    }

    getEffectiveTier() {
      return this.settings.quality === 'auto' ? this.effectiveTier : this.settings.quality;
    }

    setManualQuality(q) {
      this.settings.quality = q;
      if (q !== 'auto') {
        this.effectiveTier = q;
      } else {
        this.effectiveTier = 'ultra';
      }
      this.overBudgetFrames = 0;
      this.underBudgetFrames = 0;
      this.settings.save();
    }

    recordFrame(frameMs) {
      if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return;
      this.avgFrameMs = this.avgFrameMs * 0.90 + frameMs * 0.10;
      if (this.settings.quality !== 'auto') return;
      if (this._cooldown > 0) { this._cooldown--; return; }

      if (frameMs > 19.2) {
        this.overBudgetFrames++;
        this.underBudgetFrames = 0;
        if (this.overBudgetFrames >= 24) {
          this.overBudgetFrames = 0;
          const idx = TIER_ORDER.indexOf(this.effectiveTier);
          if (idx > 0) {
            this.effectiveTier = TIER_ORDER[idx - 1];
            this._cooldown = 45;
            if (this.onTierChange) this.onTierChange(this.effectiveTier);
          }
        }
      } else if (frameMs < 17.2) {
        this.underBudgetFrames++;
        this.overBudgetFrames = Math.max(0, this.overBudgetFrames - 1);
        if (this.underBudgetFrames >= 110) {
          this.underBudgetFrames = 0;
          const idx = TIER_ORDER.indexOf(this.effectiveTier);
          if (idx < TIER_ORDER.length - 1) {
            this.effectiveTier = TIER_ORDER[idx + 1];
            this._cooldown = 90;
            if (this.onTierChange) this.onTierChange(this.effectiveTier);
          }
        }
      } else {
        this.overBudgetFrames = Math.max(0, this.overBudgetFrames - 1);
      }
    }
  }

  // Pre-warmed offscreen sprite & texture atlas
  class SpriteAtlas {
    constructor() {
      this.warmed = false;
      this.glowSprites = new Map();
      this.stonePatterns = new Map();
      this.stoneCanvases = new Map();
      this.flareSprite = null;
      this.ringSprites = new Map();
      this.smokeSprite = null;
      this.rng = new CosmeticRNG(0xA71A5);
    }

    prewarm() {
      if (this.warmed || typeof document === 'undefined') return;
      this.warmed = true;
      try {
        // Pre-bake white + common accent soft radial glow sprites (64x64 and 128x128)
        const baseColors = [
          '#ffffff', '#38bdf8', '#ff3b5c', '#2de2e6', '#f5c451', '#fb923c',
          '#c084fc', '#4ade80', '#fb7185', '#fde047', '#67e8f9', '#e11d48',
          '#a78bfa', '#2dd4bf', '#f97316', '#22d3ee'
        ];
        for (const col of baseColors) {
          this.getGlowSprite(col);
        }
        this._buildSmokeSprite();
        this._buildAnamorphicFlare();
        this._buildStoneTexture('default', '#1c2434', '#0b101b', '#38bdf8');
      } catch (_) {}
    }

    _makeCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }

    _parseHex(hex) {
      if (typeof hex !== 'string' || hex[0] !== '#') return [255, 255, 255];
      let h = hex.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const n = parseInt(h, 16);
      if (!Number.isFinite(n)) return [255, 255, 255];
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    getGlowSprite(color) {
      const key = color || '#ffffff';
      let spr = this.glowSprites.get(key);
      if (spr) return spr;
      if (this.glowSprites.size > 64) {
        // Keep bounded cache
        const firstKey = this.glowSprites.keys().next().value;
        this.glowSprites.delete(firstKey);
      }
      const size = 96;
      const c = this._makeCanvas(size, size);
      const g = c.getContext('2d');
      const [r, gr, b] = this._parseHex(key);
      const grad = g.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
      grad.addColorStop(0, `rgba(255, 255, 255, 0.95)`);
      grad.addColorStop(0.22, `rgba(${r}, ${gr}, ${b}, 0.72)`);
      grad.addColorStop(0.55, `rgba(${r}, ${gr}, ${b}, 0.24)`);
      grad.addColorStop(1, `rgba(${r}, ${gr}, ${b}, 0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      this.glowSprites.set(key, c);
      return c;
    }

    _buildSmokeSprite() {
      const size = 64;
      const c = this._makeCanvas(size, size);
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(226, 232, 240, 0.55)');
      grad.addColorStop(0.55, 'rgba(148, 163, 184, 0.24)');
      grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      this.smokeSprite = c;
    }

    _buildAnamorphicFlare() {
      const w = 256, h = 48;
      const c = this._makeCanvas(w, h);
      const g = c.getContext('2d');
      const hg = g.createLinearGradient(0, 0, w, 0);
      hg.addColorStop(0, 'rgba(255,255,255,0)');
      hg.addColorStop(0.35, 'rgba(186,230,253,0.45)');
      hg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      hg.addColorStop(0.65, 'rgba(186,230,253,0.45)');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hg;
      g.fillRect(0, h * 0.4, w, h * 0.2);

      const vg = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, h * 0.5);
      vg.addColorStop(0, 'rgba(255,255,255,0.95)');
      vg.addColorStop(0.4, 'rgba(186,230,253,0.35)');
      vg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = vg;
      g.beginPath();
      g.arc(w / 2, h / 2, h * 0.5, 0, Math.PI * 2);
      g.fill();
      this.flareSprite = c;
    }

    _buildStoneTexture(themeId, topCol, bodyCol, accentCol) {
      const size = 128;
      const c = this._makeCanvas(size, size);
      const g = c.getContext('2d');
      const rng = new CosmeticRNG(themeId.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17));
      g.clearRect(0, 0, size, size);

      // Subtle mineral grain
      for (let i = 0; i < 420; i++) {
        const x = rng.int(0, size - 2);
        const y = rng.int(0, size - 2);
        const bright = rng.next() > 0.62;
        g.fillStyle = bright ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.16)';
        g.fillRect(x, y, rng.int(1, 3), rng.int(1, 2));
      }
      // Natural strata fractures (seamless-friendly diagonal chips)
      g.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      g.lineWidth = 1;
      for (let v = 0; v < 7; v++) {
        const sx = rng.range(0, size);
        const sy = rng.range(0, size);
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + rng.range(10, 22), sy + rng.range(-5, 8));
        g.lineTo(sx + rng.range(24, 38), sy + rng.range(-4, 10));
        g.stroke();
      }
      this.stoneCanvases.set(themeId, c);
      return c;
    }

    getStonePattern(ctx, themeId, theme) {
      let pat = this.stonePatterns.get(themeId);
      if (pat) return pat;
      const c = this.stoneCanvases.get(themeId) || this._buildStoneTexture(themeId, theme.stoneTop, theme.stoneBody, theme.accent);
      pat = ctx.createPattern(c, 'repeat');
      if (pat) this.stonePatterns.set(themeId, pat);
      return pat;
    }
  }

  // Dynamic 2D colored lighting system (zero per-frame allocations)
  class LightSystem {
    constructor(maxLights = 64) {
      this.lights = new Array(maxLights);
      for (let i = 0; i < maxLights; i++) {
        this.lights[i] = { x: 0, y: 0, r: 100, color: '#ffffff', intensity: 1 };
      }
      this.count = 0;
      this.maxLights = maxLights;
    }

    reset() {
      this.count = 0;
    }

    add(x, y, r, color, intensity = 0.7) {
      if (this.count >= this.maxLights || r <= 4 || intensity <= 0.02) return;
      const l = this.lights[this.count++];
      l.x = x;
      l.y = y;
      l.r = r;
      l.color = color || '#ffffff';
      l.intensity = Math.min(1.5, intensity);
    }

    // Query nearest strong light affecting an entity for dynamic rim-lighting
    sampleRimLight(x, y, fallbackColor) {
      let bestScore = 0;
      let bestColor = fallbackColor;
      let bestDir = 1;
      for (let i = 0; i < this.count; i++) {
        const l = this.lights[i];
        const dx = l.x - x;
        const dy = l.y - y;
        const d2 = dx * dx + dy * dy;
        const maxD = l.r * 1.45;
        if (d2 < maxD * maxD) {
          const atten = (1 - Math.sqrt(d2) / maxD) * l.intensity;
          if (atten > bestScore) {
            bestScore = atten;
            bestColor = l.color;
            bestDir = dx >= 0 ? 1 : -1;
          }
        }
      }
      return { color: bestColor, intensity: Math.min(1, bestScore), dir: bestDir };
    }

    renderLightPass(ctx, atlas, vw, vh, cam, zoom, ambientAlpha = 0.12) {
      if (this.count === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const invZoom = 1 / (zoom || 1);
      const minX = cam.x - 180;
      const maxX = cam.x + vw * invZoom + 180;
      const minY = cam.y - 180;
      const maxY = cam.y + vh * invZoom + 180;

      for (let i = 0; i < this.count; i++) {
        const l = this.lights[i];
        if (l.x + l.r < minX || l.x - l.r > maxX || l.y + l.r < minY || l.y - l.r > maxY) continue;
        const sx = (l.x - cam.x) * zoom;
        const sy = (l.y - cam.y) * zoom;
        const sr = l.r * zoom;
        const spr = atlas.getGlowSprite(l.color);
        ctx.globalAlpha = Math.min(0.85, l.intensity * (0.42 + ambientAlpha));
        ctx.drawImage(spr, sx - sr, sy - sr, sr * 2, sr * 2);
      }
      ctx.restore();
    }
  }

  // WebGL2 Post-Processing Compositor (Real multi-pass bloom, grading, chroma, shockwave distortion, vignette, grain)
  class WebGL2PostProcessor {
    constructor(displayCanvas = null) {
      this.supported = false;
      this.canvas = displayCanvas;
      this.gl = null;
      this.texScene = null;
      this.texPrev = null;
      this.hasPrev = false;
      this.fboBright = null;
      this.texBright = null;
      this.fboBlurA = null;
      this.texBlurA = null;
      this.fboBlurB = null;
      this.texBlurB = null;
      this.progBright = null;
      this.progBlur = null;
      this.progComp = null;
      this.vao = null;
      this.w = 0;
      this.h = 0;
      this.bw = 0;
      this.bh = 0;
      this._init();
    }

    _init() {
      if (typeof document === 'undefined') return;
      try {
        const c = this.canvas || document.getElementById('gl-post-canvas') || document.createElement('canvas');
        const gl = c.getContext('webgl2', {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance'
        });
        if (!gl) return;

        const vs = `#version 300 es
          in vec2 aPos;
          out vec2 vUv;
          void main() {
            vUv = aPos * 0.5 + 0.5;
            gl_Position = vec4(aPos, 0.0, 1.0);
          }`;

        const fsBright = `#version 300 es
          precision mediump float;
          in vec2 vUv;
          uniform sampler2D uScene;
          uniform float uThreshold;
          out vec4 fragColor;
          void main() {
            vec3 col = texture(uScene, vUv).rgb;
            float luma = max(col.r, max(col.g, col.b));
            float soft = clamp((luma - uThreshold + 0.18) / 0.36, 0.0, 1.0);
            float contrib = max(0.0, luma - uThreshold) + soft * soft * 0.14;
            fragColor = vec4(col * (contrib / max(luma, 0.001)), 1.0);
          }`;

        const fsBlur = `#version 300 es
          precision mediump float;
          in vec2 vUv;
          uniform sampler2D uTex;
          uniform vec2 uDir;
          out vec4 fragColor;
          void main() {
            vec3 sum = texture(uTex, vUv).rgb * 0.227027;
            sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
            sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
            sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
            sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
            fragColor = vec4(sum, 1.0);
          }`;

        const fsComp = `#version 300 es
          precision mediump float;
          in vec2 vUv;
          uniform sampler2D uScene;
          uniform sampler2D uBloom;
          uniform sampler2D uPrev;
          uniform vec2 uResolution;
          uniform float uTime;
          uniform float uBloomStrength;
          uniform float uMotionBlend;
          uniform float uChroma;
          uniform float uDesaturate;
          uniform float uGrainStrength;
          uniform float uVignette;
          uniform vec3 uGradeTint;
          uniform float uContrast;
          uniform float uSat;
          uniform vec4 uShock; // xy = uv center, z = radius, w = strength
          uniform float uFlash;
          out vec4 fragColor;

          float hash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }

          void main() {
            vec2 uv = vUv;
            // Radial shockwave refraction on big impacts / ultimates
            if (uShock.w > 0.001) {
              vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
              vec2 d = (uv - uShock.xy) * aspect;
              float dist = length(d);
              float ring = exp(-pow((dist - uShock.z) * 14.0, 2.0));
              uv += normalize(d + vec2(0.0001)) * ring * uShock.w;
            }

            vec2 dir = (uv - 0.5) * uChroma;
            vec3 col;
            if (uChroma > 0.0002) {
              col.r = texture(uScene, clamp(uv + dir, 0.0, 1.0)).r;
              col.g = texture(uScene, clamp(uv, 0.0, 1.0)).g;
              col.b = texture(uScene, clamp(uv - dir, 0.0, 1.0)).b;
            } else {
              col = texture(uScene, clamp(uv, 0.0, 1.0)).rgb;
            }

            if (uMotionBlend > 0.001) {
              col = mix(col, texture(uPrev, clamp(uv, 0.0, 1.0)).rgb, uMotionBlend);
            }

            if (uBloomStrength > 0.001) {
              vec3 bloom = texture(uBloom, clamp(uv, 0.0, 1.0)).rgb;
              col += bloom * uBloomStrength;
            }

            // Balanced realm color grading + soft highlight roll-off (prevents harsh white/neon blowout)
            float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col = mix(vec3(luma), col, uSat * (1.0 - uDesaturate * 0.68));
            col = (col - 0.48) * uContrast + 0.48;
            col *= uGradeTint;
            // Filmic soft shoulder so bright VFX stay detailed instead of blinding white
            vec3 excess = max(col - vec3(0.78), vec3(0.0));
            col = min(col, vec3(0.78)) + excess / (vec3(1.0) + excess * 1.45);

            // Subtle photosensitivity-safe flash boost
            col += vec3(uFlash * 0.45);

            // Gentle atmospheric vignette
            vec2 vigUv = vUv - 0.5;
            float vig = 1.0 - dot(vigUv, vigUv) * uVignette;
            col *= clamp(vig, 0.56, 1.0);

            // Subtle temporal film grain
            if (uGrainStrength > 0.0001) {
              float g = (hash12(vUv * uResolution + fract(uTime * 60.0) * 137.0) - 0.5) * uGrainStrength;
              col += g;
            }

            fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
          }`;

        this.progBright = this._buildProgram(gl, vs, fsBright);
        this.progBlur = this._buildProgram(gl, vs, fsBlur);
        this.progComp = this._buildProgram(gl, vs, fsComp);
        if (!this.progBright || !this.progBlur || !this.progComp) return;

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);

        this.vao = vao;
        this.canvas = c;
        this.gl = gl;
        this.texScene = this._createTex(gl, 4, 4);
        this.texPrev = this._createTex(gl, 4, 4);
        this.hasPrev = false;
        this.supported = true;
      } catch (_) {
        this.supported = false;
      }
    }

    _buildProgram(gl, vsSrc, fsSrc) {
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, vsSrc);
      gl.compileShader(vs);
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) return null;

      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, fsSrc);
      gl.compileShader(fs);
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) return null;

      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.bindAttribLocation(p, 0, 'aPos');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      p.u = {};
      return p;
    }

    _loc(gl, prog, name) {
      if (!(name in prog.u)) prog.u[name] = gl.getUniformLocation(prog, name);
      return prog.u[name];
    }

    _createTex(gl, w, h) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      return tex;
    }

    _ensureSize(w, h, bloomScale) {
      const gl = this.gl;
      const bw = Math.max(32, Math.floor(w * bloomScale));
      const bh = Math.max(32, Math.floor(h * bloomScale));
      if (this.w === w && this.h === h && this.bw === bw && this.bh === bh) return;
      this.w = w; this.h = h; this.bw = bw; this.bh = bh;
      this.canvas.width = w;
      this.canvas.height = h;
      this.hasPrev = false;
      if (this.texPrev) gl.deleteTexture(this.texPrev);
      this.texPrev = this._createTex(gl, w, h);

      const makeFbo = (oldFbo, oldTex) => {
        if (oldFbo) gl.deleteFramebuffer(oldFbo);
        if (oldTex) gl.deleteTexture(oldTex);
        const tex = this._createTex(gl, bw, bh);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        return [fbo, tex];
      };
      [this.fboBright, this.texBright] = makeFbo(this.fboBright, this.texBright);
      [this.fboBlurA, this.texBlurA] = makeFbo(this.fboBlurA, this.texBlurA);
      [this.fboBlurB, this.texBlurB] = makeFbo(this.fboBlurB, this.texBlurB);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    process(sourceCanvas, params) {
      if (!this.supported) return null;
      const gl = this.gl;
      const w = sourceCanvas.width;
      const h = sourceCanvas.height;
      if (w < 2 || h < 2) return null;

      try {
        this._ensureSize(w, h, params.bloomScale || 0.35);
        gl.bindVertexArray(this.vao);

        // Upload 2D scene canvas
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texScene);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

        const passes = params.bloomEnabled ? (params.bloomPasses || 0) : 0;
        if (passes > 0) {
          // 1. Bright-pass extract to 1/4-res FBO
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboBright);
          gl.viewport(0, 0, this.bw, this.bh);
          gl.useProgram(this.progBright);
          gl.uniform1i(this._loc(gl, this.progBright, 'uScene'), 0);
          gl.uniform1f(this._loc(gl, this.progBright, 'uThreshold'), 0.76);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // 2. Separable Gaussian blur ping-pong
          gl.useProgram(this.progBlur);
          let srcTex = this.texBright;
          for (let p = 0; p < passes; p++) {
            const spread = 1.15 + p * 0.85;
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboBlurA);
            gl.bindTexture(gl.TEXTURE_2D, srcTex);
            gl.uniform1i(this._loc(gl, this.progBlur, 'uTex'), 0);
            gl.uniform2f(this._loc(gl, this.progBlur, 'uDir'), spread / this.bw, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

            gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboBlurB);
            gl.bindTexture(gl.TEXTURE_2D, this.texBlurA);
            gl.uniform2f(this._loc(gl, this.progBlur, 'uDir'), 0, spread / this.bh);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            srcTex = this.texBlurB;
          }
        }

        // 3. Final composite to WebGL canvas
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        gl.useProgram(this.progComp);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texScene);
        gl.uniform1i(this._loc(gl, this.progComp, 'uScene'), 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.texBlurB);
        gl.uniform1i(this._loc(gl, this.progComp, 'uBloom'), 1);

        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, this.texPrev);
        gl.uniform1i(this._loc(gl, this.progComp, 'uPrev'), 2);

        gl.uniform2f(this._loc(gl, this.progComp, 'uResolution'), w, h);
        gl.uniform1f(this._loc(gl, this.progComp, 'uTime'), params.time || 0);
        gl.uniform1f(this._loc(gl, this.progComp, 'uBloomStrength'), passes > 0 ? params.bloomStrength : 0);
        gl.uniform1f(this._loc(gl, this.progComp, 'uMotionBlend'), (this.hasPrev && params.motionBlend) ? params.motionBlend : 0);
        gl.uniform1f(this._loc(gl, this.progComp, 'uChroma'), params.chroma || 0);
        gl.uniform1f(this._loc(gl, this.progComp, 'uDesaturate'), params.desaturate || 0);
        gl.uniform1f(this._loc(gl, this.progComp, 'uGrainStrength'), params.grain ? 0.022 : 0);
        gl.uniform1f(this._loc(gl, this.progComp, 'uVignette'), params.vignette !== undefined ? params.vignette : 0.72);
        const tint = params.gradeTint || [1, 1, 1];
        gl.uniform3f(this._loc(gl, this.progComp, 'uGradeTint'), tint[0], tint[1], tint[2]);
        gl.uniform1f(this._loc(gl, this.progComp, 'uContrast'), params.contrast || 1.05);
        gl.uniform1f(this._loc(gl, this.progComp, 'uSat'), params.sat || 1.05);
        const sh = params.shock || [0.5, 0.5, 0, 0];
        gl.uniform4f(this._loc(gl, this.progComp, 'uShock'), sh[0], sh[1], sh[2], sh[3]);
        gl.uniform1f(this._loc(gl, this.progComp, 'uFlash'), params.flash || 0);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
        // Zero-copy GPU previous-frame swap for 0.05ms motion blur echo
        const prevTex = this.texPrev;
        this.texPrev = this.texScene;
        this.texScene = prevTex;
        this.hasPrev = true;
        return this.canvas;
      } catch (_) {
        this.supported = false;
        return null;
      }
    }
  }

  // Layered offscreen canvas manager + Canvas 2D post fallback
  class RenderPipeline {
    constructor() {
      this.settings = new VisualSettings();
      this.governor = new QualityGovernor(this.settings);
      this.atlas = new SpriteAtlas();
      this.lights = new LightSystem(64);
      this.webgl = null;
      this.rng = new CosmeticRNG(0xC053E71C);

      // Offscreen layers (resized on demand, zero per-frame allocations)
      this.sceneCanvas = null;
      this.sceneCtx = null;
      this.bloomCanvasA = null;
      this.bloomCtxA = null;
      this.bloomCanvasB = null;
      this.bloomCtxB = null;
      this.motionCanvas = null;
      this.motionCtx = null;

      // Transient post-FX state (purely visual)
      this.chromaPulse = 0;
      this.flashPulse = 0;
      this.desaturatePulse = 0;
      this.shockwave = { active: false, u: 0.5, v: 0.5, radius: 0, strength: 0 };
      this.hitStopTimer = 0;
      this.slowMoTimer = 0;
      this.slowMoScale = 1.0;

      this._initLayers();
    }

    _initLayers() {
      if (typeof document === 'undefined') return;
      this.atlas.prewarm();
      this.sceneCanvas = document.createElement('canvas');
      this.sceneCtx = this.sceneCanvas.getContext('2d', { alpha: false });
      this.bloomCanvasA = document.createElement('canvas');
      this.bloomCtxA = this.bloomCanvasA.getContext('2d');
      this.bloomCanvasB = document.createElement('canvas');
      this.bloomCtxB = this.bloomCanvasB.getContext('2d');
      this.motionCanvas = document.createElement('canvas');
      this.motionCtx = this.motionCanvas.getContext('2d');
      this.webgl = new WebGL2PostProcessor(document.getElementById('gl-post-canvas'));
      if (this.webgl && this.webgl.supported && this.webgl.canvas && this.webgl.canvas.parentElement) {
        this.webgl.canvas.classList.remove('hidden');
      }
    }

    getBackendName() {
      return (this.webgl && this.webgl.supported) ? 'WebGL2+Canvas2D' : 'Canvas2D-Fallback';
    }

    triggerChroma(amount) {
      const scaled = amount * this.settings.flashIntensity;
      this.chromaPulse = Math.min(0.0026, Math.max(this.chromaPulse, scaled));
    }

    triggerFlash(amount) {
      const cap = this.settings.flashIntensity * 0.14; // Comfort-safe anti-flash cap
      this.flashPulse = Math.min(cap, Math.max(this.flashPulse, amount * this.settings.flashIntensity));
    }

    triggerDesaturate(amount) {
      this.desaturatePulse = Math.min(0.85, Math.max(this.desaturatePulse, amount));
    }

    triggerShockwave(u, v, strength = 0.014) {
      this.shockwave.active = true;
      this.shockwave.u = Math.max(0, Math.min(1, u));
      this.shockwave.v = Math.max(0, Math.min(1, v));
      this.shockwave.radius = 0.02;
      this.shockwave.strength = strength * this.settings.flashIntensity;
    }

    triggerHitStop(duration = 0.04) {
      if (this.settings.reducedMotion) return;
      this.hitStopTimer = Math.max(this.hitStopTimer, Math.min(0.08, duration));
    }

    triggerSlowMo(scale = 0.45, duration = 0.22) {
      if (this.settings.reducedMotion) return;
      this.slowMoScale = Math.max(0.35, Math.min(1.0, scale));
      this.slowMoTimer = Math.max(this.slowMoTimer, Math.min(0.45, duration));
    }

    updatePostFX(dt) {
      this.chromaPulse = Math.max(0, this.chromaPulse - dt * 0.045);
      this.flashPulse = Math.max(0, this.flashPulse - dt * 1.8);
      this.desaturatePulse = Math.max(0, this.desaturatePulse - dt * 1.4);
      if (this.shockwave.active) {
        this.shockwave.radius += dt * 1.35;
        this.shockwave.strength *= Math.max(0, 1 - dt * 4.8);
        if (this.shockwave.radius > 1.2 || this.shockwave.strength < 0.001) {
          this.shockwave.active = false;
          this.shockwave.strength = 0;
        }
      }
      if (this.hitStopTimer > 0) this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      if (this.slowMoTimer > 0) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
        if (this.slowMoTimer <= 0) this.slowMoScale = 1.0;
      }
    }

    ensureOffscreenSize(pixelW, pixelH, dpr) {
      if (!this.sceneCanvas) return null;
      const w = Math.max(1, pixelW | 0);
      const h = Math.max(1, pixelH | 0);
      if (this.sceneCanvas.width !== w || this.sceneCanvas.height !== h) {
        this.sceneCanvas.width = w;
        this.sceneCanvas.height = h;
        this.motionCanvas.width = w;
        this.motionCanvas.height = h;
        const bw = Math.max(32, Math.floor(w * 0.25));
        const bh = Math.max(32, Math.floor(h * 0.25));
        this.bloomCanvasA.width = bw;
        this.bloomCanvasA.height = bh;
        this.bloomCanvasB.width = bw;
        this.bloomCanvasB.height = bh;
      }
      this.sceneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return this.sceneCtx;
    }

    // Pixel snap helper to eliminate sub-pixel shimmer on platforms and edges
    snap(v) {
      return Math.round(v * 2) * 0.5;
    }

    // Fault-isolated draw wrapper: ensures balanced save/restore and clean state even if a VFX throws
    safeDraw(ctx, fn) {
      ctx.save();
      try {
        fn();
      } catch (err) {
        if (!this._loggedErrCount) this._loggedErrCount = 0;
        if (this._loggedErrCount < 3) {
          this._loggedErrCount++;
          console.error('Render layer error:', err);
        }
      } finally {
        ctx.restore();
      }
    }

    resetContextState(ctx) {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      if ('filter' in ctx) ctx.filter = 'none';
    }

    getRealmGrading(themeId) {
      return REALM_GRADING[themeId] || REALM_GRADING.bamboo;
    }

    // Finalize offscreen sceneCanvas -> target display canvas with Bloom + Color Grading + Post FX
    compositeToTarget(targetCtx, targetW, targetH, themeId, stateTime, isTimeStopped) {
      if (!this.sceneCanvas) return;
      const cfg = this.governor.getConfig();
      const grade = this.getRealmGrading(themeId);
      const bloomEnabled = this.settings.bloom && cfg.bloomPasses > 0;
      const desat = Math.max(this.desaturatePulse, isTimeStopped ? 0.55 : 0);

      // GPU-accelerated motion blur echo inside WebGL2 shader (avoids 11ms 2D canvas readback/copy)
      const tier = this.governor.getEffectiveTier();
      const motionBlend = (this.settings.motionBlur && tier === 'ultra') ? 0.08 : 0.0;

      // Path A: Hardware-accelerated WebGL2 post-process directly to DOM gl-post-canvas (zero ReadPixels!)
      if (this.webgl && this.webgl.supported) {
        const glOut = this.webgl.process(this.sceneCanvas, {
          time: stateTime,
          bloomEnabled,
          bloomPasses: cfg.bloomPasses,
          bloomScale: cfg.bloomScale,
          bloomStrength: 0.18 * (grade.bloomMul || 1),
          motionBlend,
          chroma: this.chromaPulse + (isTimeStopped ? 0.0014 : 0),
          desaturate: desat,
          grain: cfg.grain,
          vignette: 0.42,
          gradeTint: isTimeStopped ? [0.88, 0.84, 1.15] : grade.tint,
          contrast: grade.contrast,
          sat: grade.sat,
          shock: this.shockwave.active ? [this.shockwave.u, 1 - this.shockwave.v, this.shockwave.radius, this.shockwave.strength] : [0.5, 0.5, 0, 0],
          flash: this.flashPulse
        });
        if (glOut) {
          if (glOut.parentElement) {
            glOut.classList.remove('hidden');
            if (targetCtx && targetCtx.canvas && targetCtx.canvas.style.visibility !== 'hidden') {
              targetCtx.canvas.style.visibility = 'hidden';
            }
            return;
          }
          targetCtx.save();
          targetCtx.setTransform(1, 0, 0, 1, 0, 0);
          targetCtx.drawImage(glOut, 0, 0, targetW, targetH);
          targetCtx.restore();
          return;
        }
      }
      if (targetCtx && targetCtx.canvas && targetCtx.canvas.style.visibility === 'hidden') {
        targetCtx.canvas.style.visibility = 'visible';
      }
      if (this.webgl && this.webgl.canvas && this.webgl.canvas.parentElement) {
        this.webgl.canvas.classList.add('hidden');
      }

      // Path B: Automatic Canvas 2D Fallback (downsampled multi-pass bloom + grading + flash)
      targetCtx.save();
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
      targetCtx.drawImage(this.sceneCanvas, 0, 0, targetW, targetH);

      if (bloomEnabled && this.bloomCtxA && this.bloomCtxB) {
        const bw = this.bloomCanvasA.width;
        const bh = this.bloomCanvasA.height;
        this.bloomCtxA.clearRect(0, 0, bw, bh);
        this.bloomCtxA.drawImage(this.sceneCanvas, 0, 0, bw, bh);
        // Box downsample + upsample ping-pong creates smooth additive bloom without expensive per-pixel filter
        this.bloomCtxB.clearRect(0, 0, bw, bh);
        if ('filter' in this.bloomCtxB) {
          this.bloomCtxB.filter = 'blur(4px) brightness(1.15)';
          this.bloomCtxB.drawImage(this.bloomCanvasA, 0, 0, bw, bh);
          this.bloomCtxB.filter = 'none';
        } else {
          this.bloomCtxB.drawImage(this.bloomCanvasA, 0, 0, bw, bh);
        }
        targetCtx.globalCompositeOperation = 'lighter';
        targetCtx.globalAlpha = 0.12 * (grade.bloomMul || 1);
        targetCtx.drawImage(this.bloomCanvasB, 0, 0, targetW, targetH);
      }

      if (desat > 0.05) {
        targetCtx.globalCompositeOperation = 'saturation';
        targetCtx.globalAlpha = desat * 0.65;
        targetCtx.fillStyle = '#808080';
        targetCtx.fillRect(0, 0, targetW, targetH);
      }
      if (this.flashPulse > 0.005) {
        targetCtx.globalCompositeOperation = 'screen';
        targetCtx.globalAlpha = this.flashPulse;
        targetCtx.fillStyle = '#ffffff';
        targetCtx.fillRect(0, 0, targetW, targetH);
      }
      targetCtx.restore();
    }
  }

  const exported = {
    CosmeticRNG,
    ObjectPool,
    VisualSettings,
    QualityGovernor,
    SpriteAtlas,
    LightSystem,
    WebGL2PostProcessor,
    RenderPipeline,
    TIER_CONFIG,
    REALM_GRADING
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  global.ShadowPipeline = exported;
})(typeof window !== 'undefined' ? window : globalThis);
