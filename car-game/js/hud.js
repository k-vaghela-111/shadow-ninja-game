/**
 * AAA Vector HUD, Smoothed HP Bars with Damage Trails, Circular Cooldown Rings,
 * Eased Floating Damage Numbers, Combo Pops & Race/Boss Progress Bar.
 * Purely visual — observes gameState diffs without modifying simulation.
 */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  class HUDSystem {
    constructor() {
      this.canvas = null;
      this.ctx = null;
      this.playerHud = new Map();
      this.enemyPrevHp = new Map();
      this.playerPrevHp = new Map();
      this.playerPrevSlash = new Map();
      this.comboCount = new Map();
      this.comboTimer = new Map();
      this._lastStateRef = null;
      this._lastStateTime = 0;
      this.rng = global.ShadowPipeline ? new global.ShadowPipeline.CosmeticRNG(0x40D123) : null;

      // Pooled floating damage / combo numbers (zero per-frame alloc)
      this.maxPopups = 48;
      this.popups = new Array(this.maxPopups);
      for (let i = 0; i < this.maxPopups; i++) {
        this.popups[i] = { active: false, x: 0, y: 0, vx: 0, vy: 0, text: '', color: '#fff', size: 15, life: 0, maxLife: 0.8, isPlayerHurt: false };
      }
      this.popupCursor = 0;
    }

    initCanvas() {
      if (this.canvas || typeof document === 'undefined') return;
      this.canvas = document.getElementById('hud-canvas');
      if (this.canvas) this.ctx = this.canvas.getContext('2d');
    }

    resize(cssW, cssH, dpr) {
      this.initCanvas();
      if (!this.canvas || !this.ctx) return;
      const w = Math.max(1, Math.floor(cssW * dpr));
      const h = Math.max(1, Math.floor(cssH * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _spawnPopup(x, y, text, color, size = 15, life = 0.78, isPlayerHurt = false) {
      const p = this.popups[this.popupCursor];
      this.popupCursor = (this.popupCursor + 1) % this.maxPopups;
      p.active = true;
      p.x = x + (this.rng ? this.rng.range(-12, 12) : 0);
      p.y = y;
      p.vx = this.rng ? this.rng.range(-18, 18) : 0;
      p.vy = -78;
      p.text = text;
      p.color = color;
      p.size = size;
      p.life = life;
      p.maxLife = life;
      p.isPlayerHurt = isPlayerHurt;
    }

    reset() {
      this.playerHud.clear();
      this.enemyPrevHp.clear();
      this.playerPrevHp.clear();
      this.playerPrevSlash.clear();
      this.comboCount.clear();
      this.comboTimer.clear();
      for (let i = 0; i < this.maxPopups; i++) this.popups[i].active = false;
    }

    update(state, dt) {
      const dts = clamp(dt, 0.0005, 0.05);
      if (!state) return;
      if (state !== this._lastStateRef || (state.time || 0) < this._lastStateTime - 0.05) {
        this.reset();
        this._lastStateRef = state;
      }
      this._lastStateTime = state.time || 0;

      // Track player smoothed HP & damage trail + combo pops
      if (state.players) {
        for (const p of state.players) {
          let ph = this.playerHud.get(p.id);
          if (!ph) {
            ph = { smoothHp: p.hp, trailHp: p.hp, smoothChakra: p.chakra };
            this.playerHud.set(p.id, ph);
          }
          ph.smoothHp += (p.hp - ph.smoothHp) * Math.min(1, dts * 18);
          if (ph.trailHp > p.hp) {
            ph.trailHp = Math.max(p.hp, ph.trailHp - Math.max(20, p.maxHp * 0.25) * dts);
          } else {
            ph.trailHp = p.hp;
          }
          ph.smoothChakra += (p.chakra - ph.smoothChakra) * Math.min(1, dts * 12);

          const prevHp = this.playerPrevHp.get(p.id);
          if (prevHp !== undefined && p.hp < prevHp) {
            const dmg = Math.round(prevHp - p.hp);
            if (dmg > 0) {
              this._spawnPopup(p.x + p.w / 2, p.y - 8, `-${dmg}`, '#fb7185', dmg >= 30 ? 18 : 14, 0.85, true);
            }
          }
          this.playerPrevHp.set(p.id, p.hp);

          // Combo tracking
          const ct = Math.max(0, (this.comboTimer.get(p.id) || 0) - dts);
          this.comboTimer.set(p.id, ct);
          if (ct <= 0) this.comboCount.set(p.id, 0);
        }
      }

      // Track enemy damage popups
      if (state.enemies) {
        for (const e of state.enemies) {
          const prevHp = this.enemyPrevHp.get(e.id);
          if (prevHp !== undefined && e.hp < prevHp) {
            const dmg = Math.round((prevHp - Math.max(0, e.hp)) * 10);
            const p1 = state.players && state.players[0];
            if (p1) {
              const cnt = (this.comboCount.get(p1.id) || 0) + 1;
              this.comboCount.set(p1.id, cnt);
              this.comboTimer.set(p1.id, 2.2);
            }
            this._spawnPopup(e.x + e.w / 2, e.y - 6, `${dmg}`, dmg >= 40 ? '#fde047' : '#ffffff', dmg >= 40 ? 17 : 14, 0.72, false);
          }
          this.enemyPrevHp.set(e.id, e.hp);
        }
      }

      for (let i = 0; i < this.maxPopups; i++) {
        const pop = this.popups[i];
        if (!pop.active) continue;
        pop.life -= dts;
        if (pop.life <= 0) { pop.active = false; continue; }
        pop.x += pop.vx * dts;
        pop.y += pop.vy * dts;
        pop.vy += 120 * dts;
      }
    }

    _drawRing(ctx, x, y, r, frac, color, label, ready) {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 9, 18, 0.86)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r - 2, 0, Math.PI * 2);
      ctx.stroke();

      if (frac > 0) {
        ctx.strokeStyle = ready ? color : '#64748b';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, y, r - 2, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clamp(frac, 0, 1));
        ctx.stroke();
      }

      ctx.fillStyle = ready ? '#ffffff' : '#94a3b8';
      ctx.font = '800 9px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y + 0.5);
      ctx.restore();
    }

    _projectWorld(wx, wy, cam, vw, vh, offsetY = 0) {
      const zoom = cam.zoom || 1;
      return {
        x: (wx - cam.x) * zoom,
        y: (wy - cam.y) * zoom + offsetY
      };
    }

    renderToCtx(ctx, cssW, cssH, state, isGameplay) {
      if (!ctx || !isGameplay || !state || !state.players) return;
      if (!this.canvas && typeof document !== 'undefined') this.canvas = document.getElementById('hud-canvas');
      if (this.canvas && this.canvas.style.display !== 'none') {
        this.canvas.style.display = 'none';
      }

      ctx.save();

      // 1. World-projected eased floating damage numbers
      const split = state.splitScreen && state.players.length === 2;
      const halfH = Math.floor(cssH / 2);
      for (let i = 0; i < this.maxPopups; i++) {
        const pop = this.popups[i];
        if (!pop.active) continue;
        const prog = 1 - pop.life / pop.maxLife;
        const scale = prog < 0.22 ? easeOutBack(prog / 0.22) : 1.0;
        const alpha = prog > 0.65 ? (1 - (prog - 0.65) / 0.35) : 1;

        const drawAt = (cam, vy, maxH) => {
          const sp = this._projectWorld(pop.x, pop.y, cam, cssW, maxH, vy);
          if (sp.x < 0 || sp.x > cssW || sp.y < vy || sp.y > vy + maxH) return;
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.scale(scale, scale);
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.font = `900 ${pop.size}px Segoe UI, sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = 'rgba(4, 6, 14, 0.9)';
          ctx.strokeText(pop.text, 0, 0);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, 0, 0);
          ctx.restore();
        };

        if (split) {
          drawAt(state.cameras[0], 0, halfH);
          drawAt(state.cameras[1], halfH, halfH);
        } else {
          drawAt(state.cameras[0], 0, cssH);
        }
      }

      // 2. Cooldown Rings & Weapon Indicators below corner HUD panels
      const p1 = state.players[0];
      const p2 = state.players[1];
      const Entities = global.ShadowEntities;

      if (p1 && Entities) {
        const ab = Entities.getAbility(p1.abilityId);
        const abMax = ab.cooldown || 15;
        const abFrac = 1 - (p1.abilityCooldown || 0) / abMax;
        const dashFrac = 1 - (p1.dashCooldown || 0) / 0.68;
        const wpn = Entities.getWeapon(p1.weaponSlots[p1.activeWeaponIndex]);

        this._drawRing(ctx, 36, 98, 16, abFrac, ab.color || '#f5c451', p1.abilityCooldown > 0 ? `${Math.ceil(p1.abilityCooldown)}` : 'ULT', (p1.abilityCooldown || 0) <= 0);
        this._drawRing(ctx, 74, 98, 14, dashFrac, '#ff3b5c', 'DASH', (p1.dashCooldown || 0) <= 0);

        // Active weapon pill
        ctx.save();
        ctx.fillStyle = 'rgba(8, 10, 18, 0.84)';
        ctx.strokeStyle = wpn.color || '#fff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(96, 86, 122, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = wpn.color || '#fff';
        ctx.font = '800 10px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${wpn.icon} ${wpn.name.toUpperCase()}`, 157, 100);
        ctx.restore();

        // Combo Pop for P1
        const combo = this.comboCount.get(p1.id) || 0;
        const cTimer = this.comboTimer.get(p1.id) || 0;
        if (combo >= 2 && cTimer > 0) {
          const popScale = 1 + Math.min(0.35, (cTimer > 2.0 ? (cTimer - 2.0) * 1.5 : 0));
          ctx.save();
          ctx.translate(32, 134);
          ctx.scale(popScale, popScale);
          ctx.fillStyle = '#fde047';
          ctx.font = '900 14px Segoe UI, sans-serif';
          ctx.strokeStyle = 'rgba(4,6,14,0.9)';
          ctx.lineWidth = 3;
          const cTxt = `${combo} HIT COMBO!`;
          ctx.strokeText(cTxt, 0, 0);
          ctx.fillText(cTxt, 0, 0);
          ctx.restore();
        }
      }

      if (p2 && Entities && state.mode !== 'solo') {
        const ab = Entities.getAbility(p2.abilityId);
        const abMax = ab.cooldown || 15;
        const abFrac = 1 - (p2.abilityCooldown || 0) / abMax;
        const dashFrac = 1 - (p2.dashCooldown || 0) / 0.68;
        const wpn = Entities.getWeapon(p2.weaponSlots[p2.activeWeaponIndex]);

        this._drawRing(ctx, cssW - 36, 98, 16, abFrac, ab.color || '#2de2e6', p2.abilityCooldown > 0 ? `${Math.ceil(p2.abilityCooldown)}` : 'ULT', (p2.abilityCooldown || 0) <= 0);
        this._drawRing(ctx, cssW - 74, 98, 14, dashFrac, '#2de2e6', 'DASH', (p2.dashCooldown || 0) <= 0);

        ctx.save();
        ctx.fillStyle = 'rgba(8, 10, 18, 0.84)';
        ctx.strokeStyle = wpn.color || '#2de2e6';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(cssW - 218, 86, 122, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = wpn.color || '#2de2e6';
        ctx.font = '800 10px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${wpn.icon} ${wpn.name.toUpperCase()}`, cssW - 157, 100);
        ctx.restore();
      }

      // 3. Center Realm & Race Progress Bar (or Duel Banner)
      if (state.level) {
        const cw = Math.min(340, cssW * 0.34);
        const cx = cssW / 2;
        ctx.save();
        ctx.fillStyle = 'rgba(8, 10, 18, 0.82)';
        ctx.strokeStyle = 'rgba(245, 196, 81, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cx - cw / 2, 12, cw, 38, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f5c451';
        ctx.font = '800 10px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(state.level.title || 'SHADOW ARENA', cx, 26);

        if (!state.level.isArena && state.level.finish) {
          const trackW = cw - 36;
          const tx = cx - trackW / 2;
          const ty = 38;
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.beginPath();
          ctx.roundRect(tx, ty - 2, trackW, 4, 2);
          ctx.fill();

          const finishX = Math.max(1, state.level.finish.x);
          for (let i = state.players.length - 1; i >= 0; i--) {
            const pl = state.players[i];
            if (pl.eliminated) continue;
            const prog = clamp(pl.x / finishX, 0, 1);
            ctx.fillStyle = pl.id === 1 ? '#ff3b5c' : '#2de2e6';
            ctx.beginPath();
            ctx.arc(tx + trackW * prog, ty, 5, 0, Math.PI * 2);
            ctx.fill();
          }
          // Crisp vector Torii icon (zero font-emoji fallback rasterization)
          const gx = tx + trackW + 9;
          ctx.fillStyle = '#f5c451';
          ctx.fillRect(gx - 5, ty - 5, 10, 2);
          ctx.fillRect(gx - 4, ty - 2, 8, 1.5);
          ctx.fillRect(gx - 3, ty - 4, 1.6, 8);
          ctx.fillRect(gx + 1.4, ty - 4, 1.6, 8);
        } else {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '700 10px Segoe UI, sans-serif';
          ctx.fillText('1v1 SHADOW DUEL · FIRST TO 3 KOs', cx, 40);
        }
        ctx.restore();
      }

      ctx.restore();
    }

    render(cssW, cssH, state, isGameplay) {
      this.initCanvas();
      if (!this.ctx || !this.canvas) return;
      if (this.canvas.style.display === 'none') this.canvas.style.display = '';
      this.ctx.clearRect(0, 0, cssW, cssH);
      this.renderToCtx(this.ctx, cssW, cssH, state, isGameplay);
    }
  }

  global.ShadowHUD = new HUDSystem();
})(typeof window !== 'undefined' ? window : globalThis);
