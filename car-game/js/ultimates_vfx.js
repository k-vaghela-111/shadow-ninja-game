/**
 * AAA 4-Stage Cinematic Ultimate VFX Engine:
 *   1. CHARGE (converging particles, ground cracks, screen desaturation)
 *   2. RELEASE (anamorphic flare, shockwave distortion, turbulent multi-layer beams)
 *   3. IMPACT (hit-stop, camera trauma, debris chunks, scorch decals)
 *   4. AFTERMATH (rising embers, heat haze shimmer)
 * Supports simultaneous dual ultimates with automatic LOD scaling.
 */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  const ABILITY_COLORS = {
    kamehameha: '#38bdf8',
    rasengan: '#38bdf8',
    hollow_purple: '#c084fc',
    hinokami_kagura: '#fb923c',
    malevolent_shrine: '#e11d48',
    thunderclap_flash: '#fde047',
    celestial_dragon: '#fb7185',
    clone_jutsu: '#a78bfa',
    invisibility: '#94a3b8',
    time_stop: '#c084fc',
    giant_form: '#f59e0b',
    frost_aegis: '#67e8f9',
    thunder_step: '#facc15',
    spirit_bloom: '#4ade80',
    void_nova: '#a855f7'
  };

  class UltimatesVFXSystem {
    constructor() {
      this.prevCast = new Map();
      this.sequences = []; // Active 4-stage sequences (max 4 simultaneous)
      this.maxMotes = 260;
      this.motes = new Array(this.maxMotes);
      for (let i = 0; i < this.maxMotes; i++) {
        this.motes[i] = { active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, life: 0, maxLife: 0.5, color: '#fff', kind: 'ember', rot: 0 };
      }
      this.moteCursor = 0;
      this.rng = global.ShadowPipeline ? new global.ShadowPipeline.CosmeticRNG(0xD1714A7E) : null;
    }

    _spawnMote(x, y, vx, vy, size, life, color, kind = 'ember') {
      const m = this.motes[this.moteCursor];
      this.moteCursor = (this.moteCursor + 1) % this.maxMotes;
      m.active = true;
      m.x = x; m.y = y; m.vx = vx; m.vy = vy;
      m.size = size; m.life = life; m.maxLife = life;
      m.color = color; m.kind = kind;
      m.rot = this.rng ? this.rng.range(0, 6.28) : 0;
    }

    _findGroundY(level, x, y) {
      if (!level || !level.solids) return y + 26;
      let best = null;
      for (const s of level.solids) {
        if (x >= s.x && x <= s.x + s.w && s.y >= y - 10 && s.y - y <= 140) {
          if (best === null || s.y < best) best = s.y;
        }
      }
      return best !== null ? best : y + 26;
    }

    update(state, dt, pipeline) {
      const dts = clamp(dt, 0.0005, 0.05);
      const rand = () => (this.rng ? this.rng.next() : 0.5);
      const density = pipeline ? pipeline.settings.particleDensity * pipeline.governor.getConfig().particleScale : 1;

      // Count active ultimates for LOD scaling
      let activeUlts = 0;
      if (state && state.players) {
        for (const p of state.players) {
          if ((p.abilityCastTimer || 0) > 0 || (p.kamehamehaTimer || 0) > 0 || (p.rasenganTimer || 0) > 0 ||
              (p.hollowPurpleTimer || 0) > 0 || (p.hinokamiTimer || 0) > 0 || (p.shrineTimer || 0) > 0) {
            activeUlts++;
          }
        }
      }
      const lod = activeUlts >= 2 ? 0.58 : 1.0;

      if (state && state.players) {
        for (const p of state.players) {
          const prevT = this.prevCast.get(p.id) || 0;
          const curT = p.abilityCastTimer || 0;
          if (curT > prevT + 0.25) {
            // New Ultimate cast detected! Start 4-stage sequence
            const abId = p.abilityId || 'kamehameha';
            const col = ABILITY_COLORS[abId] || p.color || '#38bdf8';
            const cx = p.x + p.w / 2;
            const cy = p.y + p.h / 2;
            const gy = this._findGroundY(state.level, cx, p.y + p.h);
            const hasCharge = abId === 'kamehameha' || abId === 'hollow_purple' || abId === 'malevolent_shrine';

            if (this.sequences.length >= 4) this.sequences.shift();
            this.sequences.push({
              playerId: p.id,
              abilityId: abId,
              color: col,
              x: cx,
              y: cy,
              groundY: gy,
              facing: p.facing,
              age: 0,
              chargeDur: hasCharge ? 0.36 : 0.14,
              releaseDur: abId === 'malevolent_shrine' ? 3.8 : (abId === 'kamehameha' ? 1.45 : 0.85),
              aftermathDur: 1.8,
              released: false,
              impacted: false,
              flareAlpha: 0
            });

            if (pipeline) {
              pipeline.triggerDesaturate(0.45);
            }
          }
          this.prevCast.set(p.id, curT);
        }
      }

      // Step 4-stage sequences
      for (let i = this.sequences.length - 1; i >= 0; i--) {
        const seq = this.sequences[i];
        seq.age += dts;
        const p = state && state.players ? state.players.find(pl => pl.id === seq.playerId) : null;
        if (p && seq.age < seq.chargeDur + 0.3) {
          seq.x = p.x + p.w / 2;
          seq.y = p.y + p.h * 0.48;
          seq.facing = p.facing;
        }

        const releaseEnd = seq.chargeDur + seq.releaseDur;
        const totalEnd = releaseEnd + seq.aftermathDur;

        if (seq.age < seq.chargeDur) {
          // STAGE 1: CHARGE — converging vortex motes + screen desaturation
          if (pipeline) pipeline.triggerDesaturate(0.35);
          if (rand() < 0.85 * lod * density) {
            const a = rand() * Math.PI * 2;
            const dist = 55 + rand() * 55;
            this._spawnMote(
              seq.x + Math.cos(a) * dist, seq.y + Math.sin(a) * dist,
              -Math.cos(a) * 210, -Math.sin(a) * 210,
              2.6 + rand() * 2, 0.24, seq.color, 'converge'
            );
          }
        } else if (!seq.released) {
          // STAGE 2: RELEASE — soft anamorphic flare + shockwave ripple
          seq.released = true;
          seq.flareAlpha = 0.72;
          if (pipeline) {
            pipeline.triggerFlash(0.06 * lod);
            pipeline.triggerChroma(0.0024 * lod);
            pipeline.triggerShockwave(0.5, 0.5, 0.014 * lod);
          }
        } else if (seq.age < releaseEnd) {
          seq.flareAlpha = Math.max(0, seq.flareAlpha - dts * 2.2);
          // STAGE 3: IMPACT — hit-stop + debris chunks at peak release
          if (!seq.impacted && seq.age >= seq.chargeDur + 0.14) {
            seq.impacted = true;
            if (pipeline && lod > 0.7) {
              pipeline.hitStopTimer = Math.max(pipeline.hitStopTimer, 0.042);
            }
            const debrisCount = Math.max(4, Math.round(12 * lod * density));
            for (let d = 0; d < debrisCount; d++) {
              const ang = -Math.PI * (0.15 + rand() * 0.7);
              const sp = 140 + rand() * 220;
              this._spawnMote(seq.x + seq.facing * 24, seq.groundY - 4, Math.cos(ang) * sp, Math.sin(ang) * sp, 3.2 + rand() * 2.4, 0.55, d % 2 ? seq.color : '#475569', 'debris');
            }
            if (global.ShadowWeaponsVFX && state && state.level) {
              global.ShadowWeaponsVFX._spawnDecal(seq.x + seq.facing * 42, seq.groundY, 82, '#090d16', 'magma');
            }
          }
        } else if (seq.age < totalEnd) {
          // STAGE 4: AFTERMATH — rising embers & heat haze
          seq.flareAlpha = 0;
          if (rand() < 0.45 * lod * density) {
            this._spawnMote(
              seq.x + (rand() - 0.5) * 140 + seq.facing * 45,
              seq.groundY - rand() * 25,
              (rand() - 0.5) * 28,
              -42 - rand() * 55,
              2.2 + rand() * 2,
              0.75,
              seq.color,
              'ember'
            );
          }
        } else {
          this.sequences.splice(i, 1);
        }
      }

      // Step pooled motes
      for (let i = 0; i < this.maxMotes; i++) {
        const m = this.motes[i];
        if (!m.active) continue;
        m.life -= dts;
        if (m.life <= 0) { m.active = false; continue; }
        m.x += m.vx * dts;
        m.y += m.vy * dts;
        m.rot += 8 * dts;
        if (m.kind === 'debris') m.vy += 580 * dts;
        else if (m.kind === 'ember') m.vx += Math.sin(m.rot) * 18 * dts;
      }
    }

    // World-space pre-entity layer: ground cracks, Malevolent Shrine domain, aftermath heat-haze
    drawWorldBack(ctx, viewLeft, viewRight, time) {
      for (const seq of this.sequences) {
        if (seq.x + 300 < viewLeft || seq.x - 300 > viewRight) continue;
        const releaseEnd = seq.chargeDur + seq.releaseDur;
        const totalEnd = releaseEnd + seq.aftermathDur;

        // Ground cracks radiating beneath caster during Charge -> Impact -> Aftermath
        const crackAlpha = seq.age < seq.chargeDur
          ? clamp(seq.age / seq.chargeDur, 0, 1)
          : clamp((totalEnd - seq.age) / seq.aftermathDur, 0, 1);

        if (crackAlpha > 0.05) {
          ctx.save();
          ctx.strokeStyle = seq.color;
          ctx.globalAlpha = crackAlpha * 0.78;
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let k = -3; k <= 3; k++) {
            const sx = seq.x + k * 8;
            ctx.moveTo(sx, seq.groundY);
            ctx.lineTo(sx + k * 14, seq.groundY + 7);
            ctx.lineTo(sx + k * 21, seq.groundY + 3);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Stage 4 Aftermath: subtle shimmering heat-haze ribbons rising above blast zone
        if (seq.age >= releaseEnd) {
          const hazeA = clamp((totalEnd - seq.age) / seq.aftermathDur, 0, 1) * 0.16;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.strokeStyle = seq.color;
          ctx.globalAlpha = hazeA;
          ctx.lineWidth = 3;
          for (let w = -2; w <= 2; w++) {
            const hx = seq.x + seq.facing * 45 + w * 28;
            ctx.beginPath();
            ctx.moveTo(hx, seq.groundY);
            ctx.quadraticCurveTo(hx + Math.sin(time * 9 + w) * 12, seq.groundY - 40, hx - Math.sin(time * 7 + w) * 8, seq.groundY - 82);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // World-space post-entity layer: anamorphic flares, pooled motes & debris
    drawWorldFront(ctx, viewLeft, viewRight, time, pipeline) {
      // Pooled motes
      ctx.save();
      for (let i = 0; i < this.maxMotes; i++) {
        const m = this.motes[i];
        if (!m.active || m.x < viewLeft - 40 || m.x > viewRight + 40) continue;
        const a = clamp(m.life / m.maxLife, 0, 1);
        ctx.globalAlpha = a;
        if (m.kind === 'debris') {
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.rot);
          ctx.fillStyle = m.color;
          ctx.fillRect(-m.size * 0.6, -m.size * 0.4, m.size * 1.2, m.size * 0.8);
          ctx.restore();
        } else {
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size * (m.kind === 'ember' ? a : 1), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Anamorphic Lens Flare on Stage 2 Release
      if (pipeline && pipeline.atlas && pipeline.atlas.flareSprite) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const seq of this.sequences) {
          if (seq.flareAlpha <= 0.02 || seq.x + 300 < viewLeft || seq.x - 300 > viewRight) continue;
          ctx.globalAlpha = seq.flareAlpha * 0.45 * pipeline.settings.flashIntensity;
          const fw = 320;
          const fh = 48;
          ctx.drawImage(pipeline.atlas.flareSprite, seq.x - fw * 0.5, seq.y - fh * 0.5, fw, fh);
        }
        ctx.restore();
      }
    }

    // Upgraded Turbulent Multi-Layer Kamehameha Beam
    drawKamehameha(ctx, p, time, pipeline) {
      const t = p.kamehamehaTimer;
      const charging = t > 1.4;
      const handX = p.x + p.w / 2 + (charging ? -p.facing * 8 : p.facing * 26);
      const handY = p.y + p.h * 0.44;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      if (charging) {
        const chargeProg = 1 - (t - 1.4) / 0.45;
        const orbR = 10 + chargeProg * 28 + Math.sin(time * 42) * 3.5;
        if (pipeline && pipeline.atlas) {
          const spr = pipeline.atlas.getGlowSprite('#38bdf8');
          ctx.globalAlpha = 0.85;
          ctx.drawImage(spr, handX - orbR * 2.6, handY - orbR * 2.6, orbR * 5.2, orbR * 5.2);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(handX, handY, orbR * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.2;
        for (let b = 0; b < 5; b++) {
          const a = time * 20 + b * (Math.PI * 2 / 5);
          ctx.beginPath();
          ctx.moveTo(handX + Math.cos(a) * orbR * 0.55, handY + Math.sin(a) * orbR * 0.55);
          ctx.lineTo(handX + Math.cos(a + 0.35) * orbR * 1.55, handY + Math.sin(a + 0.35) * orbR * 1.55);
          ctx.stroke();
        }
      } else {
        const fireProg = Math.min(1, (1.4 - t) / 0.14);
        const fadeOut = Math.min(1, t / 0.25);
        const beamLen = 1150 * fireProg;
        const x0 = p.facing > 0 ? handX : handX - beamLen;
        const wobble = Math.sin(time * 46) * 5.5;
        const outerH = (38 + wobble) * fadeOut;
        const midH = (22 + wobble * 0.5) * fadeOut;
        const coreH = 9.5 * fadeOut;

        // Layer 1: Outer atmospheric plasma bloom
        ctx.fillStyle = 'rgba(14, 165, 233, 0.22)';
        ctx.beginPath();
        ctx.roundRect(x0, handY - outerH * 1.45, beamLen, outerH * 2.9, outerH * 1.45);
        ctx.fill();

        // Layer 2: Electric cyan energy sheath
        ctx.fillStyle = 'rgba(56, 189, 248, 0.58)';
        ctx.beginPath();
        ctx.roundRect(x0, handY - outerH, beamLen, outerH * 2, outerH);
        ctx.fill();

        // Layer 3: Turbulent twin-helix ki waves inside beam
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
        ctx.lineWidth = 3.2 * fadeOut;
        for (let s = -1; s <= 1; s += 2) {
          ctx.beginPath();
          for (let dx = 0; dx <= beamLen; dx += 48) {
            const wx = handX + p.facing * dx;
            const wy = handY + Math.sin(dx * 0.035 - time * 28) * midH * 0.9 * s;
            if (dx === 0) ctx.moveTo(wx, wy);
            else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
        }

        // Layer 4: Inner white-hot laser core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(x0, handY - coreH, beamLen, coreH * 2, coreH);
        ctx.fill();

        // Muzzle anamorphic star flare
        if (pipeline && pipeline.atlas) {
          const spr = pipeline.atlas.getGlowSprite('#7dd3fc');
          const fr = (56 + Math.sin(time * 36) * 7) * fadeOut;
          ctx.drawImage(spr, handX - fr, handY - fr, fr * 2, fr * 2);
        }

        // Traveling shockwave compression rings
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.84)';
        ctx.lineWidth = 3;
        for (let rIdx = 0; rIdx < 5; rIdx++) {
          const offset = ((time * 980 + rIdx * 220) % Math.max(40, beamLen));
          const rx = handX + p.facing * offset;
          ctx.beginPath();
          ctx.ellipse(rx, handY, 10, outerH * 1.18, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  global.ShadowUltimatesVFX = new UltimatesVFXSystem();
})(typeof window !== 'undefined' ? window : globalThis);
