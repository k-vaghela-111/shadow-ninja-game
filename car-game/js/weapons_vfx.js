/**
 * AAA Weapon, Projectile, Elemental VFX, Katana Crescent Slash, Impact Burst & Decal System.
 * Purely visual — observes projectiles & players via WeakMap and fixed ObjectPools.
 */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function classifyElement(pr) {
    const col = (pr.color || '').toLowerCase();
    if (pr.kind === 'hollow_purple' || pr.vortex || col === '#a855f7' || col === '#c4b5fd' || col === '#9333ea') return 'void';
    if (pr.gravity || col === '#f97316') return 'magma';
    if (pr.slowTimer || col === '#67e8f9') return 'frost';
    if (pr.poisonTimer || col === '#4ade80') return 'poison';
    if (pr.stunTimer || pr.zapRadius || pr.kind === 'arc' || col === '#facc15' || col === '#fde047' || col === '#38bdf8' || col === '#22d3ee') return 'lightning';
    if (col === '#fbbf24' || col === '#f5c451') return 'solar';
    if (pr.kind === 'dragon' || col === '#fb7185' || col === '#fb923c' || col === '#ef4444') return 'fire';
    return 'steel';
  }

  class WeaponVFXSystem {
    constructor() {
      this.projData = new WeakMap();
      this.prevProjectiles = new Set();
      this.prevPlayerSlash = new Map();
      this.prevPlayerChakra = new Map();
      this.rng = global.ShadowPipeline ? new global.ShadowPipeline.CosmeticRNG(0x5A7A9A) : null;

      // Fixed-capacity pools (zero per-frame allocations)
      this.maxMotes = 220;
      this.motes = new Array(this.maxMotes);
      for (let i = 0; i < this.maxMotes; i++) {
        this.motes[i] = { active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, life: 0, maxLife: 0.3, color: '#fff', elem: 'fire', rot: 0 };
      }
      this.moteCursor = 0;

      this.maxBursts = 40;
      this.bursts = new Array(this.maxBursts);
      for (let i = 0; i < this.maxBursts; i++) {
        this.bursts[i] = { active: false, x: 0, y: 0, r: 10, maxR: 48, life: 0, maxLife: 0.28, color: '#fff', elem: 'fire', kind: 'impact' };
      }
      this.burstCursor = 0;

      this.maxDecals = 48;
      this.decals = new Array(this.maxDecals);
      for (let i = 0; i < this.maxDecals; i++) {
        this.decals[i] = { active: false, x: 0, y: 0, w: 28, life: 0, maxLife: 6.0, color: '#111827', elem: 'fire' };
      }
      this.decalCursor = 0;
    }

    _spawnMote(x, y, vx, vy, size, life, color, elem) {
      const m = this.motes[this.moteCursor];
      this.moteCursor = (this.moteCursor + 1) % this.maxMotes;
      m.active = true;
      m.x = x; m.y = y; m.vx = vx; m.vy = vy;
      m.size = size; m.life = life; m.maxLife = life;
      m.color = color; m.elem = elem;
      m.rot = this.rng ? this.rng.range(0, 6.28) : 0;
    }

    _spawnBurst(x, y, maxR, life, color, elem, kind = 'impact') {
      const b = this.bursts[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % this.maxBursts;
      b.active = true;
      b.x = x; b.y = y; b.r = 4; b.maxR = maxR;
      b.life = life; b.maxLife = life;
      b.color = color; b.elem = elem; b.kind = kind;
    }

    _spawnDecal(x, y, w, color, elem) {
      const d = this.decals[this.decalCursor];
      this.decalCursor = (this.decalCursor + 1) % this.maxDecals;
      d.active = true;
      d.x = x; d.y = y; d.w = w;
      d.life = 5.5; d.maxLife = 5.5;
      d.color = color; d.elem = elem;
    }

    _findGroundBelow(level, x, y, maxDist = 42) {
      if (!level || !level.solids) return null;
      let bestY = null;
      for (const s of level.solids) {
        if (x >= s.x && x <= s.x + s.w && s.y >= y - 10 && s.y - y <= maxDist) {
          if (bestY === null || s.y < bestY) bestY = s.y;
        }
      }
      return bestY;
    }

    update(state, dt, pipeline) {
      const dts = clamp(dt, 0.0005, 0.05);
      const density = pipeline ? pipeline.settings.particleDensity * pipeline.governor.getConfig().particleScale : 1;
      const rand = () => (this.rng ? this.rng.next() : 0.5);

      // Observe perfect parry / deflect freeze-frames
      if (state && state.players) {
        for (const p of state.players) {
          const prevCh = this.prevPlayerChakra.get(p.id);
          if (prevCh !== undefined && p.parryTimer > 0 && p.chakra >= prevCh + 20) {
            // Perfect Parry triggered!
            if (pipeline) {
              pipeline.hitStopTimer = 0.048;
              pipeline.triggerFlash(0.24);
              pipeline.triggerChroma(0.012);
            }
            this._spawnBurst(p.x + p.w / 2, p.y + p.h / 2, 84, 0.32, '#fde047', 'solar', 'parry');
          }
          this.prevPlayerChakra.set(p.id, p.chakra);
        }
      }

      // Track live projectiles: launch flashes, ribbon histories, ricochets, deflect clangs, and elemental trail motes
      const currentSet = new Set();
      if (state && state.projectiles) {
        for (const pr of state.projectiles) {
          currentSet.add(pr);
          let meta = this.projData.get(pr);
          const elem = classifyElement(pr);

          if (!meta) {
            meta = {
              elem,
              pts: [{ x: pr.x, y: pr.y }],
              prevVx: pr.vx,
              prevOwner: pr.ownerType,
              lastX: pr.x,
              lastY: pr.y,
              lastLife: pr.life
            };
            this.projData.set(pr, meta);
            // Launch flash burst
            this._spawnBurst(pr.x, pr.y, Math.max(22, (pr.r || 8) * 2.4), 0.14, pr.color || '#ffffff', elem, 'launch');
          } else {
            // Detect deflect (enemy -> player) or wall ricochet (vx sign flip without returnAccel)
            if (meta.prevOwner !== 'player' && pr.ownerType === 'player') {
              this._spawnBurst(pr.x, pr.y, 58, 0.25, '#fde047', 'solar', 'clang');
              if (pipeline) pipeline.hitStopTimer = Math.max(pipeline.hitStopTimer, 0.032);
            } else if (!pr.returnAccel && Math.sign(meta.prevVx) !== 0 && Math.sign(pr.vx) === -Math.sign(meta.prevVx)) {
              this._spawnBurst(pr.x, pr.y, 34, 0.18, pr.color || '#f0abfc', elem, 'clang');
              for (let s = 0; s < 5; s++) {
                this._spawnMote(pr.x, pr.y, (rand() - 0.5) * 220, (rand() - 0.5) * 220, 2.4, 0.22, '#fde047', 'lightning');
              }
            }
            meta.prevVx = pr.vx;
            meta.prevOwner = pr.ownerType;
            meta.lastX = pr.x;
            meta.lastY = pr.y;
            meta.lastLife = pr.life;

            const head = meta.pts[0];
            if (Math.hypot(pr.x - head.x, pr.y - head.y) > 4) {
              meta.pts.unshift({ x: pr.x, y: pr.y });
              if (meta.pts.length > 9) meta.pts.pop();
            }
          }

          // Emit elemental trail motes (LOD-scaled)
          if (rand() < 0.65 * density) {
            const col = pr.color || '#ffffff';
            if (elem === 'fire' || elem === 'magma') {
              this._spawnMote(pr.x + (rand() - 0.5) * 6, pr.y + (rand() - 0.5) * 6, -pr.vx * 0.12 + (rand() - 0.5) * 40, -35 - rand() * 55, 2.6 + rand() * 2, 0.28, elem === 'magma' ? '#fb923c' : col, elem);
            } else if (elem === 'frost') {
              this._spawnMote(pr.x + (rand() - 0.5) * 8, pr.y + (rand() - 0.5) * 8, (rand() - 0.5) * 30, 15 + rand() * 25, 3.4, 0.34, '#bae6fd', 'frost');
            } else if (elem === 'poison') {
              this._spawnMote(pr.x + (rand() - 0.5) * 8, pr.y + (rand() - 0.5) * 8, (rand() - 0.5) * 24, -20 - rand() * 25, 4.2, 0.42, '#4ade80', 'poison');
            } else if (elem === 'void') {
              const a = rand() * 6.28;
              this._spawnMote(pr.x + Math.cos(a) * 14, pr.y + Math.sin(a) * 14, -Math.cos(a) * 48, -Math.sin(a) * 48, 2.8, 0.24, '#c084fc', 'void');
            } else if (elem === 'lightning') {
              this._spawnMote(pr.x + (rand() - 0.5) * 10, pr.y + (rand() - 0.5) * 10, (rand() - 0.5) * 90, (rand() - 0.5) * 90, 2.2, 0.16, '#fde047', 'lightning');
            } else if (elem === 'solar') {
              this._spawnMote(pr.x, pr.y, -pr.vx * 0.08 + (rand() - 0.5) * 30, (rand() - 0.5) * 30, 3.0, 0.24, '#fef08a', 'solar');
            }
          }
        }
      }

      // Detect projectiles that impacted (disappeared before life ran out)
      for (const oldPr of this.prevProjectiles) {
        if (!currentSet.has(oldPr)) {
          const meta = this.projData.get(oldPr);
          if (meta && meta.lastLife > 0.06) {
            const elem = meta.elem;
            const col = oldPr.color || '#f8fafc';
            const r = oldPr.blastRadius ? Math.min(95, oldPr.blastRadius) : Math.max(32, (oldPr.r || 8) * 3.8);
            this._spawnBurst(meta.lastX, meta.lastY, r, 0.26, col, elem, 'impact');

            const sparkCount = Math.max(3, Math.round((oldPr.blastRadius ? 12 : 6) * density));
            for (let i = 0; i < sparkCount; i++) {
              const a = rand() * Math.PI * 2;
              const sp = (oldPr.blastRadius ? 210 : 140) * (0.4 + rand() * 0.7);
              this._spawnMote(meta.lastX, meta.lastY, Math.cos(a) * sp, Math.sin(a) * sp - 50, 2.6 + rand() * 2.2, 0.30, col, elem);
            }

            // Deposit ground scorch / frost / poison decal if impact is near terrain
            if (state && state.level) {
              const gy = this._findGroundBelow(state.level, meta.lastX, meta.lastY, 44);
              if (gy !== null) {
                const decCol = elem === 'frost' ? '#67e8f9' : (elem === 'poison' ? '#22c55e' : (elem === 'void' ? '#9333ea' : '#0f172a'));
                this._spawnDecal(meta.lastX, gy, oldPr.blastRadius ? 54 : 26, decCol, elem);
              }
            }
          }
        }
      }
      this.prevProjectiles = currentSet;

      // Step motes, bursts, decals
      for (let i = 0; i < this.maxMotes; i++) {
        const m = this.motes[i];
        if (!m.active) continue;
        m.life -= dts;
        if (m.life <= 0) { m.active = false; continue; }
        m.x += m.vx * dts;
        m.y += m.vy * dts;
        m.rot += 6 * dts;
        if (m.elem === 'magma' || m.elem === 'steel') m.vy += 320 * dts;
        else if (m.elem === 'poison' || m.elem === 'frost') { m.vx *= 0.96; m.size += dts * 6; }
      }

      for (let i = 0; i < this.maxBursts; i++) {
        const b = this.bursts[i];
        if (!b.active) continue;
        b.life -= dts;
        if (b.life <= 0) { b.active = false; continue; }
        const p = 1 - b.life / b.maxLife;
        b.r = 4 + (b.maxR - 4) * (1 - Math.pow(1 - p, 2));
      }

      for (let i = 0; i < this.maxDecals; i++) {
        const d = this.decals[i];
        if (!d.active) continue;
        d.life -= dts;
        if (d.life <= 0) d.active = false;
      }
    }

    drawDecals(ctx, viewLeft, viewRight) {
      ctx.save();
      for (let i = 0; i < this.maxDecals; i++) {
        const d = this.decals[i];
        if (!d.active || d.x + d.w < viewLeft || d.x - d.w > viewRight) continue;
        const a = clamp(d.life / 1.5, 0, 1) * 0.55;
        ctx.globalAlpha = a;
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y + 1.5, d.w * 0.5, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        if (d.elem === 'fire' || d.elem === 'magma') {
          ctx.fillStyle = '#fb923c';
          ctx.globalAlpha = a * 0.65;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y + 1.5, d.w * 0.25, 1.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawProjectileEnhanced(ctx, pr, time, pipeline) {
      const meta = this.projData.get(pr);
      const elem = meta ? meta.elem : classifyElement(pr);
      const col = pr.color || '#38bdf8';

      ctx.save();

      // 1. Smooth Quadratic Spline Ribbon Trail
      if (meta && meta.pts.length >= 2) {
        const pts = meta.pts;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < pts.length - 1; i++) {
          const t = 1 - i / pts.length;
          ctx.strokeStyle = col;
          ctx.globalAlpha = t * 0.52;
          ctx.lineWidth = Math.max(1.5, (pr.r || 8) * 1.15 * t);
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
          ctx.stroke();

          // White-hot inner core ribbon
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = t * 0.35;
          ctx.lineWidth = Math.max(0.8, (pr.r || 8) * 0.38 * t);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.translate(pr.x, pr.y);

      // 2. Glowing Core Halo (sprite-based, zero gradient alloc)
      if (pipeline && pipeline.atlas) {
        const spr = pipeline.atlas.getGlowSprite(col);
        const gr = (pr.r || 9) * 2.6;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.62;
        ctx.drawImage(spr, -gr, -gr, gr * 2, gr * 2);
        ctx.restore();
      }

      // 3. Elemental & Weapon-Specific Visual Identity
      if (elem === 'void' && pr.kind === 'hollow_purple') {
        const rad = pr.r || 32;
        // Gravity-lensing black hole core + distortion ring
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.25 + Math.sin(time * 22) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#581c87';
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090314';
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.12, time * 16, time * 16 + Math.PI * 1.4);
        ctx.stroke();
      } else if (elem === 'void') {
        // Gravity lensing halo around void shard / moon orb
        const r = pr.r || 9;
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, time * 10, time * 10 + Math.PI * 1.3);
        ctx.stroke();
        ctx.fillStyle = '#1e0538';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else if (elem === 'lightning' && pr.kind === 'arc') {
        // Procedural forked lightning arc
        ctx.strokeStyle = col;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        for (let k = -8; k <= 12; k += 5) {
          ctx.lineTo(k, Math.sin(time * 75 + k) * 7);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (pr.kind === 'shuriken' || pr.kind === 'chakram') {
        const r = pr.kind === 'chakram' ? 14 : 9.5;
        // Spin motion blur ring
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.rotate(time * 32);
        if (elem === 'solar') {
          // Solar flare spikes
          ctx.fillStyle = '#fef08a';
          for (let i = 0; i < 6; i++) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.moveTo(-2, -r * 0.4);
            ctx.lineTo(0, -r * 1.25);
            ctx.lineTo(2, -r * 0.4);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.fillStyle = col;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, -2.6);
          ctx.lineTo(r, 0);
          ctx.lineTo(0, 2.6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, pr.kind === 'chakram' ? 3.5 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'wave') {
        const angle = Math.atan2(pr.vy || 0, pr.vx || 1);
        ctx.rotate(angle);
        ctx.strokeStyle = col;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, 14, -1.1, 1.1);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(2, 0, 11, -0.9, 0.9);
        ctx.stroke();
      } else if (pr.kind === 'dragon') {
        const angle = Math.atan2(pr.vy || 0, pr.vx || 1);
        ctx.rotate(angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(4, -10);
        ctx.lineTo(-16, -6 + Math.sin(time * 28) * 3);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-16, 6 - Math.sin(time * 28) * 3);
        ctx.lineTo(4, 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(6, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'bomb') {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = Math.floor(time * 16) % 2 === 0 ? '#ef4444' : '#fde047';
        ctx.beginPath();
        ctx.arc(0, -10, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'orb') {
        const r = pr.r || 9;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Kunai / Frost Kunai / Venom Needle / Crystal Spear
        const angle = Math.atan2(pr.vy || 0, pr.vx || 1);
        ctx.rotate(angle);
        const len = (pr.r || 8) > 10 ? 16 : 12;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(-len * 0.7, -4.2);
        ctx.lineTo(-len * 0.45, 0);
        ctx.lineTo(-len * 0.7, 4.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(len * 0.85, 0);
        ctx.lineTo(-2, -1.6);
        ctx.lineTo(-2, 1.6);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    drawMotesAndBursts(ctx, viewLeft, viewRight) {
      ctx.save();
      for (let i = 0; i < this.maxMotes; i++) {
        const m = this.motes[i];
        if (!m.active || m.x < viewLeft - 40 || m.x > viewRight + 40) continue;
        const a = clamp(m.life / m.maxLife, 0, 1);
        ctx.globalAlpha = a * (m.elem === 'poison' ? 0.45 : 0.9);
        if (m.elem === 'frost') {
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.rot);
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.moveTo(0, -m.size);
          ctx.lineTo(m.size * 0.65, 0);
          ctx.lineTo(0, m.size);
          ctx.lineTo(-m.size * 0.65, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (m.elem === 'lightning') {
          ctx.strokeStyle = m.color;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(m.x - 4, m.y - 3);
          ctx.lineTo(m.x, m.y + 2);
          ctx.lineTo(m.x + 5, m.y - 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size * (m.elem === 'fire' ? a : 1), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < this.maxBursts; i++) {
        const b = this.bursts[i];
        if (!b.active || b.x + b.r < viewLeft || b.x - b.r > viewRight) continue;
        const a = clamp(b.life / b.maxLife, 0, 1);
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = Math.max(1.2, (b.kind === 'parry' ? 5 : 3.2) * a);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();

        // Cross star-flare on clang / parry / launch
        if (b.kind === 'clang' || b.kind === 'parry' || b.kind === 'launch') {
          const sp = b.r * 0.95;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2 * a;
          ctx.beginPath();
          ctx.moveTo(b.x - sp, b.y); ctx.lineTo(b.x + sp, b.y);
          ctx.moveTo(b.x, b.y - sp * 0.65); ctx.lineTo(b.x, b.y + sp * 0.65);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Swept crescent moon slash arc with outer aura, mid blade sweep & white-hot cutting edge
    drawCrescentSlash(ctx, x, y, facing, comboStep, radius, alpha, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(facing || 1, 1);
      ctx.globalCompositeOperation = 'screen';
      const isFinisher = comboStep === 3;
      const startA = comboStep === 2 ? -1.25 : -1.35;
      const endA = comboStep === 2 ? 1.05 : 1.2;

      // Outer swept bloom arc
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * 0.38;
      ctx.lineWidth = (isFinisher ? 18 : 13) * alpha;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, radius, startA, endA);
      ctx.stroke();

      // Crescent tapered body
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha * 0.78;
      ctx.beginPath();
      ctx.arc(0, 0, radius + (isFinisher ? 5 : 3) * alpha, startA, endA);
      ctx.arc(-4 * alpha, 0, Math.max(4, radius - (isFinisher ? 7 : 5) * alpha), endA, startA, true);
      ctx.closePath();
      ctx.fill();

      // White-hot blade edge
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.96;
      ctx.lineWidth = (isFinisher ? 3.4 : 2.4) * alpha;
      ctx.beginPath();
      ctx.arc(1, 0, radius + (isFinisher ? 2.5 : 1.5) * alpha, startA + 0.12, endA - 0.12);
      ctx.stroke();
      ctx.restore();
    }
  }

  global.ShadowWeaponsVFX = new WeaponVFXSystem();
})(typeof window !== 'undefined' ? window : globalThis);
