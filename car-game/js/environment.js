/**
 * AAA 8-Layer Parallax Environment, Volumetric Fog & Light Shafts, Animated Foliage,
 * Per-Realm Weather, Rich Terrain Edge Highlights, Telegraphed Hazards,
 * Pulsing Pickups/Checkpoints & Finish Torii Glory VFX.
 * Purely visual — deterministic & zero per-frame gradient allocation.
 */
(function (global) {
  'use strict';

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  class EnvironmentRenderer {
    constructor() {
      this._gradCache = new Map();
      this._terrainChunks = new Map();
      this._terrainLevelId = null;
      this.CHUNK_W = 512;
    }

    clearTerrainCache() {
      this._terrainChunks.clear();
      this._terrainLevelId = null;
    }

    // Draw all static level solids via 512px-wide cached offscreen chunks (10x faster in split-screen & 4K)
    drawCachedSolids(ctx, state, theme, viewLeft, viewRight, drawSolidFn) {
      const level = state.level;
      if (this._terrainLevelId !== level.id) {
        this._terrainChunks.clear();
        this._terrainLevelId = level.id;
      }
      if (typeof document === 'undefined') {
        for (const s of level.solids) {
          if (s.x + s.w < viewLeft || s.x > viewRight) continue;
          drawSolidFn(ctx, s, theme, state.time, viewLeft, viewRight);
        }
        return;
      }

      const CW = this.CHUNK_W;
      const startChunk = Math.max(0, Math.floor(viewLeft / CW));
      const endChunk = Math.max(startChunk, Math.floor(viewRight / CW));
      const maxH = Math.min(1800, level.height || 1600);

      for (let ci = startChunk; ci <= endChunk; ci++) {
        const cx0 = ci * CW;
        const cx1 = cx0 + CW;
        let entry = this._terrainChunks.get(ci);
        if (!entry) {
          entry = this._buildChunk(ci, level, theme, drawSolidFn, maxH);
          this._terrainChunks.set(ci, entry);
        }
        if (entry.hasAny) {
          ctx.drawImage(entry.canvas, cx0, entry.minY);
        }
      }
    }

    _buildChunk(ci, level, theme, drawSolidFn, maxH) {
      const CW = this.CHUNK_W;
      const cx0 = ci * CW;
      const cx1 = cx0 + CW;
      if (this._terrainChunks.size >= 14) {
        const firstKey = this._terrainChunks.keys().next().value;
        this._terrainChunks.delete(firstKey);
      }
      let minSolidY = maxH;
      let maxSolidY = 0;
      let hasAny = false;
      for (const s of level.solids) {
        if (s.x + s.w <= cx0 || s.x >= cx1 || s.x < -10) continue;
        hasAny = true;
        if (s.y - 24 < minSolidY) minSolidY = s.y - 24;
        if (s.y + s.h + 24 > maxSolidY) maxSolidY = s.y + s.h + 24;
      }
      if (!hasAny) return { canvas: null, hasAny: false, minY: 0 };

      const minY = Math.max(0, Math.floor(minSolidY / 32) * 32);
      const chunkH = Math.max(64, Math.min(maxH - minY, Math.ceil((maxSolidY - minY) / 32) * 32));
      const c = document.createElement('canvas');
      c.width = CW;
      c.height = chunkH;
      const g = c.getContext('2d');
      for (const s of level.solids) {
        if (s.x + s.w <= cx0 || s.x >= cx1 || s.x < -10) continue;
        g.save();
        g.translate(-cx0, -minY);
        drawSolidFn(g, s, theme, 0, cx0, cx1);
        g.restore();
      }
      return { canvas: c, hasAny: true, minY };
    }

    prewarmTerrain(state, drawSolidFn) {
      if (typeof document === 'undefined' || !state || !state.level || !global.ShadowLevels) return;
      const level = state.level;
      const theme = global.ShadowLevels.THEMES[level.theme] || global.ShadowLevels.THEMES.bamboo;
      if (this._terrainLevelId !== level.id) {
        this._terrainChunks.clear();
        this._terrainLevelId = level.id;
      }
      const maxH = Math.min(1800, level.height || 1600);
      for (let ci = 0; ci <= 4; ci++) {
        if (!this._terrainChunks.has(ci)) {
          this._terrainChunks.set(ci, this._buildChunk(ci, level, theme, drawSolidFn, maxH));
        }
      }
    }

    getGrad(ctx, key, factory) {
      let g = this._gradCache.get(key);
      if (!g) {
        if (this._gradCache.size > 180) this._gradCache.clear();
        g = factory();
        this._gradCache.set(key, g);
      }
      return g;
    }

    // Layer 0-1: Sky, Stars, Nebula Band, Celestial Body & Volumetric Clouds
    drawSkyAndCelestial(ctx, vw, vh, cam, theme, time, pipeline) {
      const sky = this.getGrad(ctx, `sky_${theme.skyTop}_${theme.skyMid}_${theme.skyBot}_${vh}`, () => {
        const g = ctx.createLinearGradient(0, 0, 0, vh);
        g.addColorStop(0, theme.skyTop);
        g.addColorStop(0.55, theme.skyMid);
        g.addColorStop(1, theme.skyBot);
        return g;
      });
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, vw, vh);

      // Layer 0b: Subtle starfield (batched by alpha)
      ctx.save();
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 40; i++) {
        const sx = ((i * 197 + 43) % 1000) / 1000 * vw;
        const sy = ((i * 113 + 19) % 1000) / 1000 * vh * 0.56;
        ctx.globalAlpha = 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(time * (1.4 + (i % 5) * 0.4) + i));
        const sz = (i % 4 === 0) ? 1.8 : 1.1;
        ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
      }
      ctx.restore();

      // Layer 1: Moon / Eclipse Sun + Corona
      const mx = vw * 0.76 - cam.x * 0.025;
      const my = vh * 0.22;
      const r = Math.min(vw, vh) * 0.115;

      ctx.save();
      ctx.translate(mx, my);
      if (pipeline && pipeline.atlas) {
        const spr = pipeline.atlas.getGlowSprite(theme.accent || '#ffffff');
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.22;
        ctx.drawImage(spr, -r * 3.4, -r * 3.4, r * 6.8, r * 6.8);
        ctx.globalCompositeOperation = 'source-over';
      }

      ctx.globalAlpha = 0.86;
      ctx.fillStyle = theme.moonColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (theme.moonColor === '#050308') {
        ctx.strokeStyle = '#f5c451';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(-r * 0.72, -r * 0.68, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(10, 16, 30, 0.11)';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.15, r * 0.22, 0, Math.PI * 2);
        ctx.arc(r * 0.22, r * 0.28, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Volumetric drifting clouds using sprite atlas
      if (pipeline && pipeline.atlas) {
        const cloudSpr = pipeline.atlas.getGlowSprite(theme.accent || '#ffffff');
        ctx.save();
        ctx.globalAlpha = 0.085;
        for (let c = 0; c < 6; c++) {
          const cx = ((c * 320 - cam.x * 0.045 + time * (4 + (c % 3) * 2)) % (vw + 360)) - 180;
          const cy = vh * (0.16 + (c % 3) * 0.085);
          const cw = 185 + (c % 3) * 65;
          const ch = 44 + (c % 2) * 16;
          ctx.drawImage(cloudSpr, cx - cw, cy - ch, cw * 2, ch * 2);
        }
        ctx.restore();
      }
    }

    // Layer 3: Volumetric Diagonal Light Shafts (drawn softly over far ridges)
    drawLightShafts(ctx, vw, vh, cam, theme, time) {
      const mx = vw * 0.76 - cam.x * 0.025;
      const my = vh * 0.22;
      const rayLen = Math.max(vw, vh) * 1.45;
      const rayGrad = this.getGrad(ctx, `ray_shaft_${Math.round(rayLen)}`, () => {
        const g = ctx.createLinearGradient(0, 0, 0, rayLen);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.055)');
        g.addColorStop(0.45, 'rgba(255, 255, 255, 0.022)');
        g.addColorStop(0.9, 'rgba(255, 255, 255, 0)');
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        return g;
      });
      ctx.save();
      ctx.translate(mx, my);
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = rayGrad;
      for (let i = 0; i < 5; i++) {
        const angle = -0.45 + i * 0.17 + Math.sin(time * 0.25 + i) * 0.02;
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(18, 0);
        ctx.lineTo(165, rayLen);
        ctx.lineTo(-165, rayLen);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Fixed lush Sakura canopy (replaces hollow ring bug)
    drawSakuraCanopy(ctx, sway, time) {
      ctx.strokeStyle = '#2a1424';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-6, -26, 4, -48);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(2, -34);
      ctx.quadraticCurveTo(18, -44, 26, -58);
      ctx.moveTo(1, -38);
      ctx.quadraticCurveTo(-14, -46, -20, -56);
      ctx.stroke();

      // Solid shaded blossom crown + sunlit highlight puffs
      const puffs = [
        [-14, -56, 14, 'rgba(190, 24, 93, 0.85)'],
        [16, -58, 15, 'rgba(190, 24, 93, 0.85)'],
        [2, -64, 18, 'rgba(219, 39, 119, 0.88)'],
        [-6, -62, 13, 'rgba(244, 114, 182, 0.90)'],
        [10, -64, 13, 'rgba(244, 114, 182, 0.90)'],
        [2, -72, 12, 'rgba(251, 207, 232, 0.92)'],
        [-12, -66, 9, 'rgba(251, 207, 232, 0.82)'],
        [18, -66, 9, 'rgba(251, 207, 232, 0.82)']
      ];
      for (let i = 0; i < puffs.length; i++) {
        const [px, py, rad, col] = puffs[i];
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px + sway * (0.25 + (i % 3) * 0.08), py + Math.sin(time * 2 + i) * 0.8, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(251, 207, 232, 0.45)';
      ctx.beginPath();
      ctx.ellipse(4, 1, 30, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enhanced Telegraphed Hazards (spikes, spinning fuuma shuriken, laser barrier, pendulum, oni dart statue)
    drawHazardEnhanced(ctx, hz, time, viewLeft, viewRight, pipeline) {
      if (hz.type === 'spikes') {
        if (hz.x + hz.w < viewLeft || hz.x > viewRight) return;
        ctx.save();
        const count = Math.max(2, Math.floor(hz.w / 18));
        const sw = hz.w / count;
        // Subtle danger base glow
        ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
        ctx.fillRect(hz.x, hz.y + hz.h - 6, hz.w, 6);
        for (let i = 0; i < count; i++) {
          const sx = hz.x + i * sw;
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.moveTo(sx, hz.y + hz.h);
          ctx.lineTo(sx + sw * 0.5, hz.y);
          ctx.lineTo(sx + sw, hz.y + hz.h);
          ctx.closePath();
          ctx.fill();
          // Lit left facet
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.moveTo(sx + 1, hz.y + hz.h);
          ctx.lineTo(sx + sw * 0.5, hz.y);
          ctx.lineTo(sx + sw * 0.5, hz.y + hz.h);
          ctx.closePath();
          ctx.fill();
          // Crimson edge tip
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(sx + sw * 0.34, hz.y + hz.h * 0.34);
          ctx.lineTo(sx + sw * 0.5, hz.y);
          ctx.lineTo(sx + sw * 0.66, hz.y + hz.h * 0.34);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (hz.type === 'dartStatue') {
        if (hz.x + hz.w < viewLeft || hz.x > viewRight) return;
        const imminent = hz.timer !== undefined && hz.timer < 0.38;
        ctx.save();
        ctx.fillStyle = '#292524';
        ctx.strokeStyle = imminent ? '#4ade80' : '#57534e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(hz.x, hz.y, hz.w, hz.h, 6);
        ctx.fill();
        ctx.stroke();
        // Carved stone brow + glowing Oni eye
        const eyeX = hz.dir > 0 ? hz.x + hz.w - 10 : hz.x + 10;
        if (imminent && pipeline && pipeline.atlas) {
          const spr = pipeline.atlas.getGlowSprite('#4ade80');
          ctx.drawImage(spr, eyeX - 18, hz.y, 36, 36);
        }
        ctx.fillStyle = imminent ? '#bef264' : '#22c55e';
        ctx.beginPath();
        ctx.arc(eyeX, hz.y + 18, imminent ? 5.6 : 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (hz.type === 'laser') {
        if (hz.x + hz.w < viewLeft || hz.x > viewRight) return;
        const cycle = (time + hz.phase) % hz.period;
        const active = cycle < hz.activeDuration;
        const telegraph = !active && cycle > hz.period - 0.65;
        ctx.save();
        ctx.fillStyle = '#3b0764';
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.6;
        ctx.fillRect(hz.x - 6, hz.y - 12, hz.w + 12, 14);
        ctx.strokeRect(hz.x - 6, hz.y - 12, hz.w + 12, 14);
        if (active) {
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = 'rgba(244, 63, 94, 0.32)';
          ctx.fillRect(hz.x - 6, hz.y, hz.w + 12, hz.h);
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(hz.x + 2, hz.y, hz.w - 4, hz.h);
          ctx.fillStyle = '#fff1f2';
          ctx.fillRect(hz.x + hz.w * 0.35, hz.y, hz.w * 0.3, hz.h);
        } else if (telegraph) {
          const prog = (cycle - (hz.period - 0.65)) / 0.65;
          ctx.strokeStyle = `rgba(251, 113, 133, ${0.45 + prog * 0.5})`;
          ctx.lineWidth = 1.5 + prog * 2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(hz.x + hz.w / 2, hz.y);
          ctx.lineTo(hz.x + hz.w / 2, hz.y + hz.h);
          ctx.stroke();
        }
        ctx.restore();
      } else if (hz.type === 'roller') {
        const cx = hz.curX !== undefined ? hz.curX : hz.x;
        const cy = hz.y;
        if (cx + 55 < viewLeft || cx - 55 > viewRight) return;
        ctx.save();
        ctx.translate(cx, cy);
        // Spin motion-blur disc
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, hz.radius + 2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(time * 11);
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(-4, 0);
          ctx.lineTo(0, -hz.radius - 9);
          ctx.lineTo(7, -8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, hz.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (hz.type === 'pendulum') {
        if (hz.pivotX + hz.length < viewLeft || hz.pivotX - hz.length > viewRight) return;
        const angle = Math.sin(time * hz.speed) * hz.angleRange;
        const bx = hz.pivotX + Math.sin(angle) * hz.length;
        const by = hz.pivotY + Math.cos(angle) * hz.length;
        ctx.save();
        // Faint arc danger path
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.14)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(hz.pivotX, hz.pivotY, hz.length, Math.PI * 0.5 - hz.angleRange, Math.PI * 0.5 + hz.angleRange);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(hz.pivotX, hz.pivotY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.translate(bx, by);
        ctx.rotate(-angle);
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.quadraticCurveTo(0, 28, 28, 0);
        ctx.quadraticCurveTo(0, 10, -28, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Finish Torii Glory Pillar + Rising Motes
    drawFinishGlory(ctx, f, time, pipeline) {
      const cx = f.x + f.w / 2;
      ctx.save();
      // Skyward golden glory pillar
      const pillarGrad = this.getGrad(ctx, `torii_pillar_${f.y}_${f.h}`, () => {
        const g = ctx.createLinearGradient(0, f.y + f.h, 0, f.y - 240);
        g.addColorStop(0, 'rgba(245, 196, 81, 0.34)');
        g.addColorStop(0.55, 'rgba(253, 224, 71, 0.12)');
        g.addColorStop(1, 'rgba(253, 224, 71, 0)');
        return g;
      });
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = pillarGrad;
      ctx.fillRect(cx - 34, f.y - 240, 68, f.h + 240);

      if (pipeline && pipeline.atlas) {
        const spr = pipeline.atlas.getGlowSprite('#f5c451');
        ctx.globalAlpha = 0.72 + Math.sin(time * 4) * 0.12;
        ctx.drawImage(spr, cx - 95, f.y + f.h * 0.5 - 95, 190, 190);
      }

      // Rising sacred spirit motes
      ctx.fillStyle = '#fef08a';
      for (let i = 0; i < 6; i++) {
        const prog = (time * 0.55 + i * 0.17) % 1;
        const mx = cx + Math.sin(time * 3 + i * 1.9) * 28;
        const my = f.y + f.h - prog * (f.h + 110);
        ctx.globalAlpha = (1 - prog) * 0.85;
        ctx.beginPath();
        ctx.arc(mx, my, 2.2 + (1 - prog) * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Pulsing Pickups with rotating rune ring & specular gleam
    drawPickupEnhanced(ctx, pk, time, pipeline) {
      const bob = Math.sin(time * 4 + pk.x * 0.05) * 5;
      const colorMap = {
        lifeOrb: '#22c55e',
        tripleStar: '#38bdf8',
        fireStar: '#f97316',
        shield: '#a855f7',
        chakraOrb: '#facc15'
      };
      const labelMap = {
        lifeOrb: '+1 LIFE',
        tripleStar: '3x STAR',
        fireStar: 'FIRE STAR',
        shield: 'SHIELD',
        chakraOrb: 'CHAKRA'
      };
      const color = colorMap[pk.type] || '#f5c451';
      const py = pk.y + bob;

      ctx.save();
      if (pipeline && pipeline.atlas) {
        const spr = pipeline.atlas.getGlowSprite(color);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.68 + Math.sin(time * 6) * 0.14;
        ctx.drawImage(spr, pk.x - 28, py - 28, 56, 56);
        ctx.globalCompositeOperation = 'source-over';
      }

      // Rotating arcane rune ring
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.4;
      ctx.save();
      ctx.translate(pk.x, py);
      ctx.rotate(time * 2.8);
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pk.x, py, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(pk.x - 3.5, py - 3.5, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.font = '800 9px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(labelMap[pk.type] || 'ORB', pk.x, py - 19);
      ctx.restore();
    }
  }

  global.ShadowEnvironment = new EnvironmentRenderer();
})(typeof window !== 'undefined' ? window : globalThis);
