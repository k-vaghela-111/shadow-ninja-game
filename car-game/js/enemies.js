/**
 * AAA Enemy Tier Silhouettes, Boss Visuals, Clear Attack Telegraphs,
 * Status Effects (Frozen/Slowed/Poisoned/Stunned), Death Dissolve & Polished Health Bars.
 * Purely visual — never alters gameplay simulation.
 */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  const ENEMY_TIERS = {
    scout:          { tier: 1, name: 'Shadow Scout',      aura: '#f87171', scale: 1.00 },
    archer:         { tier: 1, name: 'Wind Archer',       aura: '#4ade80', scale: 1.00 },
    raider:         { tier: 1, name: 'Frost Raider',      aura: '#67e8f9', scale: 1.02 },
    blood_kunoichi: { tier: 2, name: 'Blood Kunoichi',    aura: '#fb7185', scale: 1.02 },
    bomber:         { tier: 2, name: 'Tengu Bomber',      aura: '#fb923c', scale: 1.04 },
    drone:          { tier: 2, name: 'Arc Cyber-Drone',   aura: '#38bdf8', scale: 1.04 },
    shade:          { tier: 2, name: 'Phantom Shade',     aura: '#a78bfa', scale: 1.04 },
    frost_valkyrie: { tier: 2, name: 'Frost Valkyrie',    aura: '#67e8f9', scale: 1.06 },
    plague_doctor:  { tier: 2, name: 'Plague Alchemist',  aura: '#4ade80', scale: 1.05 },
    pyro_alchemist: { tier: 2, name: 'Pyro Alchemist',    aura: '#f97316', scale: 1.05 },
    samurai:        { tier: 3, name: 'Shadow Samurai',    aura: '#ef4444', scale: 1.08 },
    anbu_captain:   { tier: 3, name: 'ANBU Captain',      aura: '#e2e8f0', scale: 1.08 },
    cyber_ronin:    { tier: 3, name: 'Cyber Ronin',       aura: '#22d3ee', scale: 1.10 },
    cursed_spirit:  { tier: 3, name: 'Cursed Spirit',     aura: '#a855f7', scale: 1.10 },
    thunder_monk:   { tier: 3, name: 'Thunder Monk',      aura: '#fde047', scale: 1.12 },
    onmyoji:        { tier: 3, name: 'Crimson Onmyoji',   aura: '#ec4899', scale: 1.14 },
    warden:         { tier: 4, name: 'Siege Warden',      aura: '#fb923c', scale: 1.22 },
    demon_brute:    { tier: 4, name: 'Oni Demon Brute',   aura: '#ef4444', scale: 1.26 },
    abyss_reaper:   { tier: 4, name: 'Abyss Reaper',      aura: '#2dd4bf', scale: 1.24 },
    shogun:         { tier: 4, name: 'Shadow Shogun',     aura: '#f5c451', scale: 1.34 },
    eclipseLord:    { tier: 5, name: 'Eclipse Sovereign', aura: '#f5c451', scale: 1.58 }
  };

  class EnemyVisualTracker {
    constructor(id) {
      this.id = id;
      this.prevHp = null;
      this.prevDead = false;
      this.trailHp = null;
      this.hurtTimer = 0;
      this.enraged = false;
      this.enrageFlash = 0;
      this.introTimer = 0;
      this.introShown = false;
      this.prevX = null;
      this.blinkGhost = null;
      this.deathShards = [];
    }

    update(e, dt, isVisible, rng) {
      const dts = clamp(dt, 0.0005, 0.05);
      if (this.prevHp === null) {
        this.prevHp = e.hp;
        this.trailHp = e.hp;
        this.prevX = e.x;
        this.prevDead = !!e.dead;
      }

      if (e.hp < this.prevHp) {
        this.hurtTimer = 0.20;
      }
      if (!this.prevDead && e.dead) {
        this.spawnDeathDissolve(e, rng);
      }
      this.prevHp = e.hp;
      this.prevDead = !!e.dead;

      // Smooth HP damage trail
      if (this.trailHp > e.hp) {
        this.trailHp = Math.max(e.hp, this.trailHp - Math.max(1.5, (e.maxHp || 10) * 0.45) * dts);
      } else {
        this.trailHp = e.hp;
      }

      // Detect sudden blink teleport (> 70px jump in 1 frame)
      if (this.prevX !== null && Math.abs(e.x - this.prevX) > 70 && !e.dead) {
        this.blinkGhost = { x: this.prevX, y: e.y, facing: e.facing, life: 0.28, maxLife: 0.28 };
      }
      this.prevX = e.x;
      if (this.blinkGhost) {
        this.blinkGhost.life -= dts;
        if (this.blinkGhost.life <= 0) this.blinkGhost = null;
      }

      // Boss phase-2 enrage at 50% HP
      const isBoss = e.type === 'eclipseLord' || e.type === 'shogun' || !!e.spawnId;
      if (isBoss && !this.enraged && e.hp > 0 && e.hp <= (e.maxHp || 1) * 0.5) {
        this.enraged = true;
        this.enrageFlash = 1.1;
      }
      if (isBoss && isVisible && !this.introShown && !e.dead) {
        this.introShown = true;
        this.introTimer = 1.9;
      }

      this.hurtTimer = Math.max(0, this.hurtTimer - dts);
      this.enrageFlash = Math.max(0, this.enrageFlash - dts);
      this.introTimer = Math.max(0, this.introTimer - dts);

      for (let i = this.deathShards.length - 1; i >= 0; i--) {
        const s = this.deathShards[i];
        s.life -= dts;
        if (s.life <= 0) {
          this.deathShards.splice(i, 1);
          continue;
        }
        s.x += s.vx * dts;
        s.y += s.vy * dts;
        s.vy += 290 * dts;
        s.rot += s.vrot * dts;
      }
    }

    spawnDeathDissolve(e, rng) {
      const info = ENEMY_TIERS[e.type] || { tier: 1, aura: '#f87171' };
      const count = 12 + info.tier * 4;
      const cx = e.x + e.w / 2;
      const cy = e.y + e.h / 2;
      for (let i = 0; i < count; i++) {
        const r1 = rng ? rng.next() : ((i * 0.618) % 1);
        const r2 = rng ? rng.next() : ((i * 0.381) % 1);
        const a = (i / count) * Math.PI * 2 + r1 * 0.5;
        const sp = 90 + r2 * (140 + info.tier * 35);
        this.deathShards.push({
          x: cx + (r1 - 0.5) * e.w * 0.6,
          y: cy + (r2 - 0.5) * e.h * 0.7,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 110,
          size: 3 + (i % 3) * 1.8 + info.tier * 0.5,
          rot: r1 * 6,
          vrot: (r2 - 0.5) * 14,
          color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? info.aura : '#1e293b'),
          life: 0.55 + r1 * 0.3,
          maxLife: 0.85
        });
      }
    }

    drawDeathDissolve(ctx) {
      if (this.deathShards.length === 0) return;
      ctx.save();
      for (const s of this.deathShards) {
        const a = clamp(s.life / s.maxLife, 0, 1);
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(0, -s.size);
        ctx.lineTo(s.size * 0.85, s.size * 0.65);
        ctx.lineTo(-s.size * 0.75, s.size * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  class EnemySystem {
    constructor() {
      this.trackers = new Map();
      this.rng = global.ShadowPipeline ? new global.ShadowPipeline.CosmeticRNG(0xE3E31E) : null;
    }

    getTracker(id) {
      let tr = this.trackers.get(id);
      if (!tr) {
        tr = new EnemyVisualTracker(id);
        this.trackers.set(id, tr);
      }
      return tr;
    }

    getTierInfo(type) {
      return ENEMY_TIERS[type] || { tier: 1, name: type, aura: '#f87171', scale: 1 };
    }

    // Tier-scaled ground sigils, orbiting runes, and Eclipse Sovereign solar wheel
    drawTierAuraAndBossRig(ctx, e, tracker, cx, bottom, scale, rimColor, time) {
      const info = this.getTierInfo(e.type);
      const tier = info.tier;
      if (tier < 3 && !tracker.enraged) return;

      ctx.save();
      // Tier 3-5 ground shadow sigil
      const sigilR = (16 + tier * 5) * scale;
      ctx.strokeStyle = tracker.enraged ? '#ef4444' : rimColor;
      ctx.globalAlpha = tracker.enraged ? 0.55 : (0.18 + tier * 0.06);
      ctx.lineWidth = tier >= 4 ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, bottom + 1, sigilR, sigilR * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Tier 4-5 & Enraged floating aura ring / Eclipse Sovereign solar wheel
      if (e.type === 'eclipseLord') {
        const wy = bottom - 56 * scale;
        ctx.save();
        ctx.translate(cx, wy);
        ctx.rotate(time * (tracker.enraged ? 2.2 : 1.0));
        ctx.strokeStyle = tracker.enraged ? '#fb7185' : '#f5c451';
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 38 * scale, 0, Math.PI * 2);
        ctx.stroke();
        // 8 eclipse spikes around wheel
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.fillStyle = i % 2 === 0 ? '#f5c451' : '#e11d48';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 38 * scale, Math.sin(a) * 38 * scale, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (e.type === 'shogun' || tracker.enraged) {
        const wy = bottom - 46 * scale;
        ctx.save();
        ctx.translate(cx, wy);
        ctx.rotate(-time * 1.4);
        ctx.strokeStyle = tracker.enraged ? '#fb7185' : '#f5c451';
        ctx.globalAlpha = 0.52;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, 28 * scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (tracker.enrageFlash > 0) {
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = '#ef4444';
        ctx.globalAlpha = tracker.enrageFlash * 0.7;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, bottom - 40 * scale, (1.15 - tracker.enrageFlash) * 90, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Crystal-clear attack telegraphs (laser aim sight + melee danger sweep zone + exclamation signet)
    drawAttackTelegraph(ctx, e, cx, bottom, scale, time) {
      if (e.aiState !== 'windup') return;
      ctx.save();
      const pulse = 0.6 + 0.4 * Math.sin(time * 32);

      if (e.telegraphTarget) {
        // Ranged laser aim sight + tightening reticle
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.55 + pulse * 0.35})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(cx, e.y + e.h * 0.4);
        ctx.lineTo(e.telegraphTarget.x, e.telegraphTarget.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const r = Math.max(7, (e.telegraphTimer || 0.2) * 52);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(e.telegraphTarget.x, e.telegraphTarget.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.attackKind === 'melee') {
        // Melee danger strike box preview
        const reach = 42 * scale;
        const bx = e.facing > 0 ? e.x : e.x - reach;
        ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + pulse * 0.14})`;
        ctx.strokeStyle = `rgba(251, 113, 133, ${0.7 + pulse * 0.25})`;
        ctx.lineWidth = 1.6;
        ctx.fillRect(bx, e.y - 2, e.w + reach, e.h + 4);
        ctx.strokeRect(bx, e.y - 2, e.w + reach, e.h + 4);
      }
      ctx.restore();
    }

    // Status effect visuals: Frozen in Time, Chilled/Slowed, Poisoned, Stunned
    drawStatusEffects(ctx, e, cx, bottom, spriteTop, scale, time) {
      ctx.save();
      const cy = e.y + e.h * 0.5;

      if (e.timeFrozen) {
        // Translucent arcane violet crystal shell
        ctx.fillStyle = 'rgba(168, 85, 247, 0.22)';
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, spriteTop - 6);
        ctx.lineTo(cx + 22 * scale, cy);
        ctx.lineTo(cx + 12 * scale, bottom + 2);
        ctx.lineTo(cx - 12 * scale, bottom + 2);
        ctx.lineTo(cx - 22 * scale, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if ((e.slowTimer || 0) > 0) {
        // Frost crystals & orbiting ice shards
        ctx.strokeStyle = '#67e8f9';
        ctx.fillStyle = 'rgba(165, 243, 252, 0.72)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 3; i++) {
          const a = time * 3.5 + (i * Math.PI * 2) / 3;
          const sx = cx + Math.cos(a) * 18 * scale;
          const sy = cy + Math.sin(a) * 12 * scale;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 5);
          ctx.lineTo(sx + 3.5, sy);
          ctx.lineTo(sx, sy + 5);
          ctx.lineTo(sx - 3.5, sy);
          ctx.closePath();
          ctx.fill();
        }
      }

      if ((e.poisonTimer || 0) > 0) {
        // Rising toxic bubbles & green miasma ring
        ctx.fillStyle = '#4ade80';
        for (let i = 0; i < 4; i++) {
          const prog = (time * 1.4 + i * 0.27) % 1;
          const bx = cx + Math.sin(time * 4 + i * 2) * 13 * scale;
          const by = bottom - prog * (e.h * scale + 14);
          ctx.globalAlpha = (1 - prog) * 0.85;
          ctx.beginPath();
          ctx.arc(bx, by, 2.2 + (1 - prog) * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if ((e.stunTimer || 0) > 0) {
        // Dizzy orbiting stars & crackling bolts above head
        const headY = spriteTop - 6;
        for (let i = 0; i < 3; i++) {
          const a = time * 8 + (i * Math.PI * 2) / 3;
          const sx = cx + Math.cos(a) * 14 * scale;
          const sy = headY + Math.sin(a) * 4.5;
          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#ffffff';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Polished enemy health bar with delayed damage trail, tier styling & boss indicator
    drawHealthBar(ctx, e, tracker, cx, spriteTop, time) {
      const isBoss = e.type === 'eclipseLord' || e.type === 'shogun' || !!e.spawnId;
      if (e.hp >= e.maxHp && !isBoss && e.type !== 'onmyoji') return;

      const info = this.getTierInfo(e.type);
      const bw = e.type === 'eclipseLord' ? 102 : (isBoss ? 72 : (info.tier >= 3 ? 46 : 38));
      const bh = isBoss ? 6 : 4.5;
      const bx = cx - bw / 2;
      const by = spriteTop - 16;
      const maxHp = e.maxHp || 1;
      const frac = clamp(e.hp / maxHp, 0, 1);
      const trailFrac = clamp((tracker ? tracker.trailHp : e.hp) / maxHp, frac, 1);

      ctx.save();
      // Dark rounded backing frame
      ctx.fillStyle = 'rgba(4, 6, 14, 0.85)';
      ctx.strokeStyle = isBoss ? '#f5c451' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = isBoss ? 1.2 : 0.8;
      ctx.beginPath();
      ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, bh + 3, 3.5);
      ctx.fill();
      ctx.stroke();

      // Delayed white/amber damage trail
      if (trailFrac > frac) {
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.roundRect(bx, by, Math.max(2, bw * trailFrac), bh, 2);
        ctx.fill();
      }

      // Main HP fill
      if (frac > 0) {
        ctx.fillStyle = tracker && tracker.enraged ? '#f43f5e' : (isBoss ? '#f5c451' : '#ef4444');
        ctx.beginPath();
        ctx.roundRect(bx, by, Math.max(2, bw * frac), bh, 2);
        ctx.fill();
      }

      // Boss phase notch at 50%
      if (isBoss) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(bx + bw * 0.5 - 0.75, by, 1.5, bh);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 8.5px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(info.name.toUpperCase(), cx, by - 4);
      }
      ctx.restore();
    }

    // Viewport-level Boss Intro Banner
    drawBossBanner(ctx, vw, vh, state) {
      if (!state || !state.enemies) return;
      for (const e of state.enemies) {
        if (e.dead) continue;
        const tr = this.trackers.get(e.id);
        if (!tr || tr.introTimer <= 0) continue;
        const info = this.getTierInfo(e.type);
        const a = clamp(Math.min(tr.introTimer * 2.5, (1.9 - tr.introTimer) * 4), 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        const bw = 310;
        const bx = vw / 2 - bw / 2;
        const by = 64;
        ctx.fillStyle = 'rgba(8, 10, 18, 0.88)';
        ctx.strokeStyle = info.aura;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, 42, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = info.aura;
        ctx.font = '800 10px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BOSS ENCOUNTER', vw / 2, by + 16);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 14px Segoe UI, sans-serif';
        ctx.fillText(info.name.toUpperCase(), vw / 2, by + 33);
        ctx.restore();
        break;
      }
    }
  }

  global.ShadowEnemies = new EnemySystem();
})(typeof window !== 'undefined' ? window : globalThis);
