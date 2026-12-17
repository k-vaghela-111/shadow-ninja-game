/**
 * AAA Articulated Character Rigging, Verlet Cloth Simulation, Secondary Motion,
 * Material Shading (Cloth/Metal/Skin), and Death/Respawn/Afterimage VFX.
 * Purely visual — observes gameState without modifying gameplay simulation.
 */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function shadeHex(hex, amt) {
    if (typeof hex !== 'string' || hex[0] !== '#') return hex || '#ffffff';
    let h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length !== 6) return hex;
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return hex;
    const f = (v) => clamp(Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)), 0, 255);
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
  }

  // Fixed-capacity verlet cloth chain (zero per-frame heap allocation)
  class VerletRibbon {
    constructor(count = 8, segLen = 5.6) {
      this.count = count;
      this.segLen = segLen;
      this.x = new Float32Array(count);
      this.y = new Float32Array(count);
      this.px = new Float32Array(count);
      this.py = new Float32Array(count);
      this._lx = new Float32Array(count);
      this._ly = new Float32Array(count);
      this._rx = new Float32Array(count);
      this._ry = new Float32Array(count);
      this.initialized = false;
    }

    reset(ax, ay, dir = 1) {
      for (let i = 0; i < this.count; i++) {
        this.x[i] = ax - dir * i * this.segLen;
        this.y[i] = ay + i * 0.6;
        this.px[i] = this.x[i];
        this.py[i] = this.y[i];
      }
      this.initialized = true;
    }

    step(ax, ay, dt, windX, gravityY, time, phaseOffset = 0) {
      if (!this.initialized || Math.hypot(ax - this.x[0], ay - this.y[0]) > 140) {
        this.reset(ax, ay, windX >= 0 ? 1 : -1);
      }
      const dts = clamp(dt, 0.001, 0.033);
      const damp = 0.88;
      this.x[0] = ax;
      this.y[0] = ay;
      this.px[0] = ax;
      this.py[0] = ay;

      for (let i = 1; i < this.count; i++) {
        const vx = (this.x[i] - this.px[i]) * damp;
        const vy = (this.y[i] - this.py[i]) * damp;
        this.px[i] = this.x[i];
        this.py[i] = this.y[i];
        const flutter = Math.sin(time * 10.5 + i * 0.85 + phaseOffset) * (16 + i * 4);
        this.x[i] += vx + (windX * 0.45) * dts;
        this.y[i] += vy + (gravityY + flutter) * dts * dts * 6;
      }

      // 3-iteration distance constraint solver
      for (let iter = 0; iter < 3; iter++) {
        this.x[0] = ax;
        this.y[0] = ay;
        for (let i = 1; i < this.count; i++) {
          const dx = this.x[i] - this.x[i - 1];
          const dy = this.y[i] - this.y[i - 1];
          const dist = Math.hypot(dx, dy) || 0.0001;
          const diff = (dist - this.segLen) / dist;
          if (i === 1) {
            this.x[i] -= dx * diff;
            this.y[i] -= dy * diff;
          } else {
            this.x[i - 1] += dx * diff * 0.35;
            this.y[i - 1] += dy * diff * 0.35;
            this.x[i] -= dx * diff * 0.65;
            this.y[i] -= dy * diff * 0.65;
          }
        }
      }
    }

    draw(ctx, color, baseWidth, tipWidth, outlineColor = 'rgba(4,6,14,0.65)', rimColor = null) {
      if (!this.initialized || this.count < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Tapered cloth body via preallocated dual-side polygon strip (zero per-frame alloc)
      const n = this.count;
      const lx = this._lx;
      const ly = this._ly;
      const rx = this._rx;
      const ry = this._ry;

      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const halfW = (baseWidth + (tipWidth - baseWidth) * t) * 0.5;
        const dx = i < n - 1 ? this.x[i + 1] - this.x[i] : this.x[i] - this.x[i - 1];
        const dy = i < n - 1 ? this.y[i + 1] - this.y[i] : this.y[i] - this.y[i - 1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        lx[i] = this.x[i] + nx * halfW;
        ly[i] = this.y[i] + ny * halfW;
        rx[i] = this.x[i] - nx * halfW;
        ry[i] = this.y[i] - ny * halfW;
      }

      ctx.beginPath();
      ctx.moveTo(lx[0], ly[0]);
      for (let i = 1; i < n; i++) ctx.lineTo(lx[i], ly[i]);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(rx[i], ry[i]);
      ctx.closePath();

      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Top highlight seam for cloth fold readability
      ctx.strokeStyle = rimColor || shadeHex(color, 0.35);
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(lx[0], ly[0]);
      for (let i = 1; i < n - 1; i++) {
        ctx.lineTo(lx[i], ly[i]);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Per-player cosmetic state tracker (never alters gameplay state)
  class PlayerVisualState {
    constructor(playerId) {
      this.id = playerId;
      this.prevHp = null;
      this.prevLives = null;
      this.prevOnGround = false;
      this.prevVy = 0;
      this.prevStrideSign = 1;
      this.hurtTimer = 0;
      this.respawnTimer = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.squashVx = 0;
      this.squashVy = 0;
      this.scarf = new VerletRibbon(9, 5.6);
      this.tail = new VerletRibbon(6, 4.4);
      this.cape = new VerletRibbon(7, 5.2);
      this.cosmeticParticles = []; // dust, wall sparks, shatter shards, respawn motes
    }

    spawnMote(x, y, vx, vy, size, life, color, kind = 'dust') {
      if (this.cosmeticParticles.length >= 64) this.cosmeticParticles.shift();
      this.cosmeticParticles.push({ x, y, vx, vy, size, life, maxLife: life, color, kind, rot: 0, vrot: (vx > 0 ? 1 : -1) * 7 });
    }

    update(p, dt, time, themeAccent, rng) {
      const dts = clamp(dt, 0.0005, 0.05);
      if (this.prevHp === null) {
        this.prevHp = p.hp;
        this.prevLives = p.lives;
        this.prevOnGround = p.onGround;
        this.scarf.reset(p.x + p.w / 2, p.y + 14, p.facing);
        this.tail.reset(p.x + p.w / 2, p.y + 10, p.facing);
        this.cape.reset(p.x + p.w / 2, p.y + 18, p.facing);
      }

      // Detect hurt
      if (p.hp < this.prevHp) {
        this.hurtTimer = 0.24;
        this.squashX = 0.80;
        this.squashY = 1.24;
      }
      // Detect death / respawn
      if (p.lives < this.prevLives) {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        // Dissolve/shatter shards at death/respawn
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2 + (rng ? rng.next() * 0.3 : 0);
          const sp = 110 + (i % 5) * 45;
          this.spawnMote(cx, cy, Math.cos(a) * sp, Math.sin(a) * sp - 90, 3.5 + (i % 3) * 1.5, 0.55, i % 2 ? p.color : '#ffffff', 'shard');
        }
        if (!p.eliminated) {
          this.respawnTimer = 0.65;
          this.scarf.reset(cx, p.y + 14, p.facing);
          this.tail.reset(cx, p.y + 10, p.facing);
          this.cape.reset(cx, p.y + 18, p.facing);
        }
      }
      this.prevHp = p.hp;
      this.prevLives = p.lives;

      // Landing squash & jump stretch
      if (!this.prevOnGround && p.onGround && this.prevVy > 220) {
        const impact = clamp(this.prevVy / 900, 0.12, 0.34);
        this.squashX = 1 + impact * 0.9;
        this.squashY = 1 - impact * 0.72;
        for (let k = -1; k <= 1; k += 2) {
          this.spawnMote(p.x + p.w / 2 + k * 6, p.y + p.h - 1, k * (45 + impact * 90), -28, 4.2, 0.32, 'rgba(203,213,225,0.7)', 'dust');
        }
      } else if (this.prevOnGround && !p.onGround && p.vy < -250) {
        this.squashX = 0.82;
        this.squashY = 1.22;
      }
      this.prevOnGround = p.onGround;
      this.prevVy = p.vy;

      // Slash anticipation/follow-through & dash stretch
      if (p.dashTimer > 0) {
        this.squashX = 1.22;
        this.squashY = 0.84;
      } else if (p.slashTimer > 0.10) {
        this.squashX = 1.14;
        this.squashY = 0.90;
      }

      // Critically damped spring back to (1, 1)
      const k = 190;
      const damp = 20;
      this.squashVx += ((1 - this.squashX) * k - this.squashVx * damp) * dts;
      this.squashVy += ((1 - this.squashY) * k - this.squashVy * damp) * dts;
      this.squashX = clamp(this.squashX + this.squashVx * dts, 0.68, 1.38);
      this.squashY = clamp(this.squashY + this.squashVy * dts, 0.68, 1.38);

      this.hurtTimer = Math.max(0, this.hurtTimer - dts);
      this.respawnTimer = Math.max(0, this.respawnTimer - dts);

      // Run footstep dust synced to stride zero-crossings
      if (p.onGround && Math.abs(p.vx) > 150) {
        const stride = Math.sin(p.runPhase) >= 0 ? 1 : -1;
        if (stride !== this.prevStrideSign) {
          this.prevStrideSign = stride;
          this.spawnMote(p.x + p.w / 2 - p.facing * 5, p.y + p.h - 2, -p.facing * 45, -24, 3.8, 0.28, 'rgba(203,213,225,0.65)', 'dust');
        }
      }

      // Wall-slide sparks
      if (!p.onGround && p.onWall !== 0 && p.vy > 45 && rng && rng.next() < 0.45) {
        const wx = p.x + (p.onWall > 0 ? p.w : 0);
        const wy = p.y + p.h * 0.52;
        this.spawnMote(wx, wy, -p.onWall * rng.range(35, 95), rng.range(-110, -40), 2.2, 0.24, '#fde047', 'spark');
      }

      // Step verlet ribbons
      const giantScale = (p.giantTimer || 0) > 0 ? 1.85 : 1;
      const anchorX = p.x + p.w / 2 - p.facing * 3 * giantScale;
      const crouchOff = p.crouching ? 14 : 0;
      const windX = -p.vx * 0.55 - p.facing * 75;
      const gravY = 140 - Math.min(90, Math.abs(p.vy) * 0.15);

      this.scarf.segLen = 5.6 * giantScale;
      this.scarf.step(anchorX, p.y + (15 + crouchOff) * giantScale, dts, windX, gravY, time, p.id * 1.7);

      this.tail.segLen = 4.4 * giantScale;
      this.tail.step(p.x + p.w / 2 - p.facing * 6 * giantScale, p.y + (6 + crouchOff) * giantScale, dts, windX * 1.15, gravY * 0.65, time, p.id * 3.1);

      this.cape.segLen = 5.4 * giantScale;
      this.cape.step(anchorX - p.facing * 2, p.y + (20 + crouchOff) * giantScale, dts, windX * 0.85, gravY * 1.2, time, p.id * 2.3);

      // Update cosmetic motes
      for (let i = this.cosmeticParticles.length - 1; i >= 0; i--) {
        const m = this.cosmeticParticles[i];
        m.life -= dts;
        if (m.life <= 0) {
          this.cosmeticParticles.splice(i, 1);
          continue;
        }
        m.x += m.vx * dts;
        m.y += m.vy * dts;
        m.rot += m.vrot * dts;
        if (m.kind === 'spark' || m.kind === 'shard') m.vy += 380 * dts;
        else { m.vx *= Math.max(0, 1 - dts * 4); m.size += dts * 7; }
      }
    }

    drawCosmeticParticles(ctx) {
      if (this.cosmeticParticles.length === 0) return;
      ctx.save();
      for (const m of this.cosmeticParticles) {
        const a = clamp(m.life / m.maxLife, 0, 1);
        ctx.globalAlpha = a * (m.kind === 'dust' ? 0.55 : 0.92);
        if (m.kind === 'shard') {
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.rot);
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.moveTo(0, -m.size);
          ctx.lineTo(m.size * 0.8, m.size * 0.7);
          ctx.lineTo(-m.size * 0.8, m.size * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (m.kind === 'spark') {
          ctx.fillStyle = m.color;
          ctx.fillRect(m.x - m.size * 0.5, m.y - m.size * 0.5, m.size * 1.6, m.size * 0.9);
        } else {
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  class CharacterSystem {
    constructor() {
      this.trackers = new Map();
      this.rng = global.ShadowPipeline ? new global.ShadowPipeline.CosmeticRNG(0xC4A7) : null;
    }

    getTracker(playerId) {
      let tr = this.trackers.get(playerId);
      if (!tr) {
        tr = new PlayerVisualState(playerId);
        this.trackers.set(playerId, tr);
      }
      return tr;
    }

    // Ultra-fast AAA limb with rounded joints, outline, cylindrical taper & material specular (zero arc/trig overhead)
    drawLimb(ctx, pts, widths, color, flash, material = 'cloth') {
      if (pts.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (flash) {
        ctx.strokeStyle = '#cbd5e1';
        for (let i = 0; i < pts.length - 1; i++) {
          ctx.lineWidth = (widths[i] + widths[i + 1]) * 0.5;
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]);
          ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }

      // Pass 1: Dark silhouette outline
      ctx.strokeStyle = 'rgba(4,6,14,0.68)';
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.lineWidth = (widths[i] + widths[i + 1]) * 0.5 + 2.1;
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }

      // Pass 2: Base cylindrical fill
      ctx.strokeStyle = color;
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.lineWidth = (widths[i] + widths[i + 1]) * 0.5;
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }

      // Pass 3: Lit edge specular highlight matched to material
      const hiAmt = material === 'metal' ? 0.42 : (material === 'skin' ? 0.22 : 0.28);
      ctx.strokeStyle = shadeHex(color, hiAmt);
      ctx.globalAlpha = material === 'metal' ? 0.85 : 0.52;
      ctx.lineWidth = Math.max(0.8, (widths[0] + widths[1]) * 0.14);
      ctx.beginPath();
      ctx.moveTo(pts[0][0] - 0.8, pts[0][1] - 0.8);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0] - 0.8, pts[i][1] - 0.8);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Crisp P1 / P2 ground ring + overhead badge + silhouette halo so players are ALWAYS distinct
    drawPlayerIdentity(ctx, p, cx, bottom, giantScale, time) {
      const isP1 = p.id === 1;
      const idCol = isP1 ? '#ff3b5c' : '#2de2e6';
      ctx.save();
      // Subtle grounded contact halo ring
      if (p.onGround) {
        ctx.strokeStyle = idCol;
        ctx.globalAlpha = 0.55 + Math.sin(time * 5) * 0.12;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, bottom + 1, 14 * giantScale, 3.6 * giantScale, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Respawn spiral vortex & hurt recoil visual overlays
    drawRespawnAndHurtFX(ctx, tracker, cx, cy, color, time) {
      if (tracker.respawnTimer > 0) {
        const t = tracker.respawnTimer / 0.65;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = color;
        ctx.globalAlpha = t * 0.85;
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 2; i++) {
          const rot = time * 14 + i * Math.PI;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 22 * (1 - t * 0.4), 34 * t, rot * 0.25, 0, Math.PI * 1.4);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  global.ShadowCharacters = new CharacterSystem();
  global.ShadowCharacters.VerletRibbon = VerletRibbon;
  global.ShadowCharacters.shadeHex = shadeHex;
})(typeof window !== 'undefined' ? window : globalThis);
