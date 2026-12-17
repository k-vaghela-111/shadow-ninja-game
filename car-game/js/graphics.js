/**
 * 4K Ultra-Realistic Shadow Ninja Atmospheric Canvas Renderer
 * Articulated human-proportioned shinobi rigs, dynamic weapon poses,
 * 3-hit katana arcs, flowing scarves, and atmospheric shadow lighting.
 */
(function (global) {
  'use strict';

  class ShadowRenderer {
    constructor() {
      this.ambientParticles = [];
      this.stonePattern = null;
      this.stoneCanvas = null;
      this._gradCache = new Map();
      this.pipeline = global.ShadowPipeline ? new global.ShadowPipeline.RenderPipeline() : null;
      this._prevPlayerHp = new Map();
      this._prevUltState = new Map();
      this._interpMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
      this._rng = global.ShadowPipeline ? new global.ShadowPipeline.CosmeticRNG(0x9E3779B9) : null;
      this.initAmbientParticles();
      this.initRealisticTextures();
    }

    getCachedGrad(key, factory) {
      let g = this._gradCache.get(key);
      if (!g) {
        if (this._gradCache.size > 240) this._gradCache.clear();
        g = factory();
        this._gradCache.set(key, g);
      }
      return g;
    }

    initRealisticTextures() {
      if (typeof document === 'undefined') return;
      try {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const g = c.getContext('2d');
        // Procedural granite / weathered stone grain & strata cracks
        g.clearRect(0, 0, 128, 128);
        for (let i = 0; i < 650; i++) {
          const x = (i * 73) % 128;
          const y = (i * 41 + Math.floor(i / 17) * 19) % 128;
          const bright = i % 3 === 0;
          g.fillStyle = bright ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.14)';
          g.fillRect(x, y, 1 + (i % 3), 1 + ((i >> 1) % 2));
        }
        // Subtle diagonal mineral veins / rock fractures
        g.strokeStyle = 'rgba(0, 0, 0, 0.16)';
        g.lineWidth = 1;
        for (let v = 0; v < 8; v++) {
          const sx = (v * 31) % 128;
          const sy = (v * 53) % 128;
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx + 18, sy + 7);
          g.lineTo(sx + 34, sy + 4);
          g.stroke();
        }
        this.stoneCanvas = c;
      } catch (_err) {
        this.stoneCanvas = null;
      }
    }

    initAmbientParticles() {
      this.ambientParticles = [];
      const rand = () => (this._rng ? this._rng.next() : 0.5);
      for (let i = 0; i < 85; i++) {
        this.ambientParticles.push({
          x: rand(),
          y: rand(),
          size: 1.5 + rand() * 3.5,
          speedX: -0.02 - rand() * 0.04,
          speedY: 0.02 + rand() * 0.06,
          phase: rand() * Math.PI * 2,
          alpha: 0.25 + rand() * 0.55
        });
      }
    }

    capturePrevState(state) {
      if (!this._interpMap || !state) return;
      const snapList = (arr) => {
        if (!arr) return;
        for (let i = 0; i < arr.length; i++) {
          const ent = arr[i];
          if (!ent) continue;
          let rec = this._interpMap.get(ent);
          if (!rec) {
            this._interpMap.set(ent, { px: ent.x, py: ent.y });
          } else {
            rec.px = ent.x;
            rec.py = ent.y;
          }
        }
      };
      snapList(state.players);
      snapList(state.enemies);
      snapList(state.clones);
      snapList(state.projectiles);
      if (state.level) snapList(state.level.movingPlatforms);
    }

    _withInterp(ctx, ent, alpha, drawFn) {
      if (!this._interpMap || alpha >= 0.999 || !ent) {
        drawFn();
        return;
      }
      const rec = this._interpMap.get(ent);
      if (!rec) {
        drawFn();
        return;
      }
      const dx = (rec.px - ent.x) * (1 - alpha);
      const dy = (rec.py - ent.y) * (1 - alpha);
      if (Math.abs(dx) > 140 || Math.abs(dy) > 140 || (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.02)) {
        drawFn();
        return;
      }
      ctx.save();
      ctx.translate(-dx, -dy);
      drawFn();
      ctx.restore();
    }

    _observePostFXTriggers(state) {
      if (!this.pipeline || !state || !state.players) return;
      for (const pl of state.players) {
        const prevHp = this._prevPlayerHp.get(pl.id);
        if (prevHp !== undefined && pl.hp < prevHp) {
          const drop = prevHp - pl.hp;
          if (drop >= 18) {
            this.pipeline.triggerChroma(Math.min(0.0024, drop * 0.00008));
            this.pipeline.triggerFlash(Math.min(0.055, drop * 0.0014));
            if (drop >= 28) this.pipeline.triggerHitStop(0.036);
          }
        }
        this._prevPlayerHp.set(pl.id, pl.hp);

        // Ultimate activation shockwave, slow-mo release & subtle chromatic edge
        const activeUlt = (pl.kamehamehaTimer > 0) || (pl.hollowPurpleTimer > 0) ||
          (pl.rasenganTimer > 0) || (pl.hinokamiTimer > 0) || (pl.shrineTimer > 0) ||
          (pl.thunderFlashTimer > 0) || (pl.abilityCastTimer > 0.72);
        const wasUlt = this._prevUltState.get(pl.id);
        if (activeUlt && !wasUlt) {
          this.pipeline.triggerChroma(0.0026);
          this.pipeline.triggerFlash(0.06);
          this.pipeline.triggerShockwave(0.5, 0.5, 0.013);
          this.pipeline.triggerHitStop(0.035);
          this.pipeline.triggerSlowMo(0.45, 0.22);
        }
        // Charge phase desaturation for Kamehameha / Hollow Purple
        if (pl.kamehamehaTimer > 1.4 || pl.hollowPurpleTimer > 0.85) {
          this.pipeline.triggerDesaturate(0.32);
        }
        this._prevUltState.set(pl.id, activeUlt);
      }
    }

    render(ctx, width, height, state, dt, alpha = 1) {
      const theme = global.ShadowLevels.THEMES[state.level.theme] || global.ShadowLevels.THEMES.bamboo;
      this.updateAmbient(dt, theme.particleType);

      if (!this.pipeline) {
        ctx.save();
        ctx.clearRect(0, 0, width, height);
        this._renderScene(ctx, width, height, state, theme, dt, alpha);
        ctx.restore();
        return;
      }

      this.pipeline.updatePostFX(dt);
      this._observePostFXTriggers(state);

      const dpr = (ctx.canvas && width > 0) ? (ctx.canvas.width / width) : 1;
      const targetCtx = this.pipeline.ensureOffscreenSize(
        ctx.canvas ? ctx.canvas.width : Math.floor(width * dpr),
        ctx.canvas ? ctx.canvas.height : Math.floor(height * dpr),
        dpr
      ) || ctx;

      this.pipeline.safeDraw(targetCtx, () => {
        this.pipeline.resetContextState(targetCtx);
        targetCtx.clearRect(0, 0, width, height);
        this._renderScene(targetCtx, width, height, state, theme, dt, alpha);
        if (global.ShadowHUD && state && !state._isMenuPreview && state.players) {
          global.ShadowHUD.renderToCtx(targetCtx, width, height, state, true);
        }
        this.pipeline.resetContextState(targetCtx);
      });

      this.pipeline.compositeToTarget(
        ctx,
        ctx.canvas ? ctx.canvas.width : width,
        ctx.canvas ? ctx.canvas.height : height,
        state.level.theme,
        state.time || 0,
        (state.timeStopTimer || 0) > 0
      );
      this.pipeline.resetContextState(ctx);
    }

    _renderScene(ctx, width, height, state, theme, dt, alpha) {
      if (global.ShadowCharacters && state && state.players) {
        for (const p of state.players) {
          global.ShadowCharacters.getTracker(p.id).update(p, dt, state.time || 0, theme.accent, this._rng);
        }
      }
      if (global.ShadowEnemies && state && state.enemies) {
        const cam0 = state.cameras && state.cameras[0];
        const minX = cam0 ? cam0.x - 160 : -Infinity;
        const maxX = cam0 ? cam0.x + width + 160 : Infinity;
        for (const e of state.enemies) {
          const isVis = e.x + 120 >= minX && e.x - 120 <= maxX;
          global.ShadowEnemies.getTracker(e.id).update(e, dt, isVis, this._rng);
        }
      }
      if (global.ShadowWeaponsVFX && state) {
        global.ShadowWeaponsVFX.update(state, dt, this.pipeline);
      }
      if (global.ShadowUltimatesVFX && state) {
        global.ShadowUltimatesVFX.update(state, dt, this.pipeline);
      }
      if (state.splitScreen && state.players.length === 2) {
        const halfH = Math.floor(height / 2);
        this.renderViewport(ctx, 0, 0, width, halfH - 2, state.cameras[0], state, theme, 'P1 KURO', alpha);
        this.renderViewport(ctx, 0, halfH + 2, width, height - halfH - 2, state.cameras[1], state, theme, state.p2IsAI ? 'AI SHADOW' : 'P2 AOI', alpha);

        const divGrad = this.getCachedGrad(`splitdiv_${width}`, () => {
          const g = ctx.createLinearGradient(0, halfH - 2, width, halfH + 2);
          g.addColorStop(0, '#ff3b5c');
          g.addColorStop(0.5, '#f5c451');
          g.addColorStop(1, '#2de2e6');
          return g;
        });
        ctx.fillStyle = divGrad;
        ctx.fillRect(0, halfH - 2, width, 4);
      } else {
        this.renderViewport(ctx, 0, 0, width, height, state.cameras[0], state, theme, null, alpha);
      }
    }

    updateAmbient(dt, type) {
      const rand = () => (this._rng ? this._rng.next() : 0.5);
      for (const p of this.ambientParticles) {
        p.phase += dt * 2.1;
        if (type === 'ember' || type === 'spark' || type === 'void' || type === 'ash' || type === 'starlight') {
          p.y -= p.speedY * dt * (type === 'void' || type === 'starlight' ? 1.05 : 1.45);
          p.x += Math.sin(p.phase) * 0.025 * dt;
          if (p.y < -0.05) { p.y = 1.05; p.x = rand(); }
        } else if (type === 'rain' || type === 'storm' || type === 'neonrain') {
          p.y += (0.55 + p.speedY * 2.4) * dt;
          p.x -= (type === 'storm' ? 0.24 : 0.14) * dt;
          if (p.y > 1.05) { p.y = -0.05; p.x = rand(); }
          if (p.x < -0.05) p.x = 1.05;
        } else if (type === 'dust') {
          p.x -= (0.08 + Math.abs(p.speedX)) * dt;
          p.y += Math.sin(p.phase) * 0.015 * dt;
          if (p.x < -0.05) { p.x = 1.05; p.y = rand(); }
        } else if (type === 'snow') {
          p.y += (p.speedY * 0.8 + 0.03) * dt;
          p.x += (Math.sin(p.phase * 0.8) * 0.035 - 0.02) * dt;
          if (p.y > 1.05) { p.y = -0.05; p.x = rand(); }
          if (p.x < -0.05) p.x = 1.05;
        } else if (type === 'firefly') {
          p.y += Math.sin(p.phase * 1.4) * 0.025 * dt;
          p.x += Math.cos(p.phase * 0.9) * 0.03 * dt;
          if (p.y < -0.05) p.y = 1.05;
          if (p.y > 1.05) p.y = -0.05;
          if (p.x < -0.05) p.x = 1.05;
          if (p.x > 1.05) p.x = -0.05;
        } else {
          p.y += p.speedY * dt;
          p.x += (p.speedX + Math.sin(p.phase) * 0.028) * dt;
          if (p.y > 1.05) { p.y = -0.05; p.x = rand(); }
          if (p.x < -0.05) p.x = 1.05;
        }
      }
    }

    _collectLights(state, theme, viewLeft, viewRight) {
      if (!this.pipeline) return;
      const lights = this.pipeline.lights;
      lights.reset();
      const cfg = this.pipeline.governor.getConfig();
      if (!cfg.lighting) return;

      const time = state.time || 0;
      for (const p of state.players) {
        if (p.eliminated) continue;
        const px = p.x + p.w / 2;
        const py = p.y + p.h / 2;
        if (px + 220 < viewLeft || px - 220 > viewRight) continue;
        const boost = (p.kamehamehaTimer > 0 || p.rasenganTimer > 0 || p.hinokamiTimer > 0 || p.hollowPurpleTimer > 0 || p.giantTimer > 0) ? 1.15 : 0.45;
        const rad = boost > 0.8 ? 190 : 92;
        lights.add(px, py, rad, p.color, boost);
        if (p.kamehamehaTimer > 0 && p.kamehamehaTimer <= 1.4) {
          lights.add(px + p.facing * 180, py, 240, '#38bdf8', 1.1);
          lights.add(px + p.facing * 420, py, 210, '#7dd3fc', 0.9);
        }
      }
      for (const pr of state.projectiles) {
        if (pr.x + 120 < viewLeft || pr.x - 120 > viewRight) continue;
        lights.add(pr.x, pr.y, Math.max(54, (pr.r || 9) * 5.2), pr.color || theme.accent, 0.72);
      }
      for (const en of state.enemies) {
        if (en.dead || en.x + 140 < viewLeft || en.x - 140 > viewRight) continue;
        if (en.type === 'eclipseLord' || en.type === 'shogun' || en.type === 'onmyoji' || en.type === 'warden' || en.type === 'thunder_monk' || en.type === 'abyss_reaper') {
          const info = global.ShadowEnemies ? global.ShadowEnemies.getTierInfo(en.type) : { tier: 3, aura: theme.accent };
          lights.add(en.x + en.w / 2, en.y + en.h / 2, 70 + info.tier * 22, info.aura, 0.32 + info.tier * 0.08);
        }
      }
      for (const portal of state.level.portals) {
        if (portal.x + portal.w < viewLeft || portal.x > viewRight) continue;
        lights.add(portal.x + portal.w / 2, portal.y + portal.h / 2, 115, portal.color || theme.accent, 0.78);
      }
      for (const cp of state.level.checkpoints) {
        if (cp.x + 60 < viewLeft || cp.x - 60 > viewRight) continue;
        if (cp.activated) lights.add(cp.x, cp.y - 54, 95, '#4ade80', 0.65);
      }
      for (const pk of state.level.pickups) {
        if (pk.collected || pk.x + 60 < viewLeft || pk.x - 60 > viewRight) continue;
        lights.add(pk.x, pk.y, 58, theme.accent, 0.48);
      }
      for (const hz of state.level.hazards) {
        if (hz.type === 'laser' && hz.x + hz.w >= viewLeft && hz.x <= viewRight) {
          const cycle = (time + hz.phase) % hz.period;
          if (cycle < hz.activeDuration) {
            lights.add(hz.x + hz.w / 2, hz.y + hz.h * 0.5, 110, '#fb7185', 0.75);
          }
        }
      }
      if (state.level.finish && state.level.finish.x + 220 >= viewLeft && state.level.finish.x - 160 <= viewRight) {
        const f = state.level.finish;
        lights.add(f.x + f.w / 2, f.y + f.h * 0.5, 165, '#f5c451', 0.85);
      }
      for (const s of state.level.solids) {
        if (s.w < 420 || s.h < 120 || s.x + s.w < viewLeft || s.x > viewRight) continue;
        const lStart = s.x + 190 + Math.max(0, Math.ceil((viewLeft - 60 - (s.x + 190)) / 440) * 440);
        for (let lx = lStart; lx < Math.min(s.x + s.w - 140, viewRight + 60); lx += 440) {
          const flicker = 0.65 + 0.35 * Math.sin(time * 7 + lx);
          lights.add(lx, s.y - 37, 105 * (0.9 + flicker * 0.2), theme.accent || '#fbbf24', 0.62);
        }
      }
    }

    renderViewport(ctx, vx, vy, vw, vh, cam, state, theme, label, alpha = 1) {
      const pip = this.pipeline;
      const cfg = pip ? pip.governor.getConfig() : { godRays: true, fogLayers: 3, reflections: true, lighting: true };
      const snap = (v) => (pip ? pip.snap(v) : v);

      ctx.save();
      ctx.beginPath();
      ctx.rect(vx, vy, vw, vh);
      ctx.clip();
      ctx.translate(vx, vy);

      const safe = (fn) => (pip ? pip.safeDraw(ctx, fn) : fn());
      if (global.ShadowEnvironment) {
        safe(() => global.ShadowEnvironment.drawSkyAndCelestial(ctx, vw, vh, cam, theme, state.time, pip));
      } else {
        const sky = this.getCachedGrad(`sky_${theme.skyTop}_${theme.skyMid}_${theme.skyBot}_${vh}`, () => {
          const g = ctx.createLinearGradient(0, 0, 0, vh);
          g.addColorStop(0, theme.skyTop);
          g.addColorStop(0.55, theme.skyMid);
          g.addColorStop(1, theme.skyBot);
          return g;
        });
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, vw, vh);
        safe(() => this.drawCelestial(ctx, vw, vh, cam, theme, state.time, cfg));
      }
      safe(() => this.drawParallaxLayers(ctx, vw, vh, cam, theme, state.time, cfg));

      ctx.save();
      const shakeScale = pip ? pip.settings.screenShake : 1;
      const shakeX = (cam.shakeX || 0) * shakeScale;
      const shakeY = (cam.shakeY || 0) * shakeScale;
      const shakeRot = (cam.shakeRot || 0) * shakeScale;
      const zoom = cam.zoom || 1;
      const camX = cam.x - shakeX;
      const camY = cam.y - shakeY;
      if (Math.abs(shakeRot) > 0.0001) {
        ctx.translate(vw * 0.5, vh * 0.5);
        ctx.rotate(shakeRot);
        ctx.translate(-vw * 0.5, -vh * 0.5);
      }
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);

      const viewLeft = cam.x - 180;
      const viewRight = cam.x + vw / zoom + 180;

      this._collectLights(state, theme, viewLeft, viewRight);

      safe(() => this.drawAbyssGlow(ctx, state.level, viewLeft, viewRight));
      if (cfg.reflections) {
        safe(() => this.drawWaterReflections(ctx, state, theme, viewLeft, viewRight, state.time));
      }

      for (const vent of state.level.windVents) {
        if (vent.x + vent.w < viewLeft || vent.x > viewRight) continue;
        safe(() => this.drawWindVent(ctx, vent, state.time, theme));
      }

      for (const portal of state.level.portals) {
        if (portal.x + portal.w < viewLeft || portal.x > viewRight) continue;
        safe(() => this.drawPortal(ctx, portal, state.time));
      }

      for (const cp of state.level.checkpoints) {
        if (cp.x + 60 < viewLeft || cp.x - 60 > viewRight) continue;
        safe(() => this.drawCheckpoint(ctx, cp, state.time));
      }

      if (state.level.finish) {
        safe(() => this.drawFinishTorii(ctx, state.level.finish, state.time));
      }

      if (global.ShadowEnvironment) {
        safe(() => global.ShadowEnvironment.drawCachedSolids(ctx, state, theme, viewLeft, viewRight, (c, s, th, tm, vl, vr) => this.drawSolid(c, s, th, tm, vl, vr)));
      } else {
        for (const solid of state.level.solids) {
          if (solid.x + solid.w < viewLeft || solid.x > viewRight) continue;
          safe(() => this.drawSolid(ctx, solid, theme, state.time, viewLeft, viewRight));
        }
      }

      for (const mp of state.level.movingPlatforms) {
        if (mp.x + mp.w < viewLeft || mp.x > viewRight) continue;
        safe(() => this._withInterp(ctx, mp, alpha, () => this.drawMovingPlatform(ctx, mp, theme, state.time)));
      }

      for (const cp of state.level.crumblingPlatforms) {
        if (cp.x + cp.w < viewLeft || cp.x > viewRight || cp.broken) continue;
        safe(() => this.drawCrumblingPlatform(ctx, cp, theme, state.time));
      }

      for (const sw of state.level.switches) {
        if (sw.x + sw.w < viewLeft || sw.x > viewRight) continue;
        safe(() => this.drawSwitch(ctx, sw, state.time));
      }
      for (const gate of state.level.gates) {
        if (gate.x + gate.w < viewLeft || gate.x > viewRight) continue;
        safe(() => this.drawGate(ctx, gate, state.time));
      }
      for (const crate of state.level.crates) {
        if (crate.x + crate.w < viewLeft || crate.x > viewRight) continue;
        safe(() => this.drawCrate(ctx, crate, theme));
      }

      for (const hz of state.level.hazards) {
        safe(() => this.drawHazard(ctx, hz, state.time, viewLeft, viewRight));
      }

      for (const pk of state.level.pickups) {
        if (pk.collected || pk.x + 40 < viewLeft || pk.x - 40 > viewRight) continue;
        safe(() => this.drawPickup(ctx, pk, state.time));
      }

      if (global.ShadowUltimatesVFX) {
        safe(() => global.ShadowUltimatesVFX.drawWorldBack(ctx, viewLeft, viewRight, state.time));
      }

      for (const enemy of state.enemies) {
        if (enemy.x + 160 < viewLeft || enemy.x - 160 > viewRight) continue;
        safe(() => this._withInterp(ctx, enemy, alpha, () => this.drawEnemyNinja(ctx, enemy, state.time, state.level.theme)));
      }

      if (state.clones) {
        for (const cl of state.clones) {
          if (cl.x + 120 < viewLeft || cl.x - 120 > viewRight) continue;
          safe(() => this._withInterp(ctx, cl, alpha, () => this.drawCloneNinja(ctx, cl, state.time)));
        }
      }

      for (const player of state.players) {
        safe(() => this._withInterp(ctx, player, alpha, () => this.drawNinja(ctx, player, state.time, theme)));
      }

      for (const warn of state.warnings) {
        if (warn.x + warn.w < viewLeft || warn.x > viewRight) continue;
        safe(() => this.drawWarning(ctx, warn));
      }
      if (global.ShadowWeaponsVFX) {
        safe(() => global.ShadowWeaponsVFX.drawDecals(ctx, viewLeft, viewRight));
      }
      for (const proj of state.projectiles) {
        if (proj.x + 120 < viewLeft || proj.x - 120 > viewRight) continue;
        safe(() => this._withInterp(ctx, proj, alpha, () => this.drawProjectile(ctx, proj, state.time)));
      }
      if (global.ShadowWeaponsVFX) {
        safe(() => global.ShadowWeaponsVFX.drawMotesAndBursts(ctx, viewLeft, viewRight));
      }
      if (global.ShadowUltimatesVFX) {
        safe(() => global.ShadowUltimatesVFX.drawWorldFront(ctx, viewLeft, viewRight, state.time, pip));
      }

      safe(() => this.drawWorldParticles(ctx, state.particles, viewLeft, viewRight));

      ctx.restore();

      // Screen-space Dynamic 2D Colored Lighting Pass
      if (pip && cfg.lighting) {
        safe(() => pip.lights.renderLightPass(ctx, pip.atlas, vw, vh, { x: camX, y: camY }, zoom));
      }

      safe(() => this.drawGroundFog(ctx, vw, vh, cam, theme, state.time, cfg.fogLayers));
      safe(() => this.drawForegroundDepth(ctx, vw, vh, cam, theme));

      if ((state.timeStopTimer || 0) > 0) {
        safe(() => this.drawTimeStopOverlay(ctx, vw, vh, state.timeStopTimer, state.time));
      }

      safe(() => this.drawAmbientParticles(ctx, vw, vh, theme));
      if (global.ShadowEnemies) {
        safe(() => global.ShadowEnemies.drawBossBanner(ctx, vw, vh, state));
      }
      safe(() => this.drawVignette(ctx, vw, vh));

      if (label) {
        ctx.save();
        ctx.fillStyle = 'rgba(8, 10, 18, 0.72)';
        ctx.strokeStyle = label.startsWith('P1') ? '#ff3b5c' : '#2de2e6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(14, vh - 36, 112, 24, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = '700 11px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 70, vh - 20);
        ctx.restore();
      }

      ctx.restore();
    }

    drawCelestial(ctx, vw, vh, cam, theme, time, cfg = { godRays: true }) {
      // Subtle twinkling starfield in upper sky (batched single alpha passes)
      ctx.save();
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 197 + 43) % 1000) / 1000 * vw;
        const sy = ((i * 113 + 19) % 1000) / 1000 * vh * 0.55;
        const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * (1.5 + (i % 5) * 0.4) + i));
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = twinkle;
        const sz = (i % 4 === 0) ? 1.8 : 1.1;
        ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
      }
      ctx.restore();

      const mx = vw * 0.76 - cam.x * 0.03;
      const my = vh * 0.23;
      const r = Math.min(vw, vh) * 0.12;

      ctx.save();
      ctx.translate(mx, my);
      const glow = this.getCachedGrad(`moon_${theme.moonGlow}_${theme.fogColor}_${Math.round(r)}`, () => {
        const g = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 4.0);
        g.addColorStop(0, theme.moonGlow);
        g.addColorStop(0.5, theme.fogColor || 'rgba(255,255,255,0.04)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        return g;
      });
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 4.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.moonColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      if (theme.moonColor === '#050308') {
        ctx.strokeStyle = '#f5c451';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(-r * 0.72, -r * 0.68, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(10, 16, 30, 0.10)';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.15, r * 0.22, 0, Math.PI * 2);
        ctx.arc(r * 0.22, r * 0.28, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }

      if (cfg.godRays !== false) {
        ctx.globalCompositeOperation = 'screen';
        const rayLen = Math.max(vw, vh) * 1.45;
        const rayGrad = this.getCachedGrad(`ray_soft_${Math.round(rayLen)}`, () => {
          const g = ctx.createLinearGradient(0, 0, 0, rayLen);
          g.addColorStop(0, 'rgba(255, 255, 255, 0.065)');
          g.addColorStop(0.42, 'rgba(255, 255, 255, 0.028)');
          g.addColorStop(0.85, 'rgba(255, 255, 255, 0)');
          g.addColorStop(1, 'rgba(255, 255, 255, 0)');
          return g;
        });
        ctx.fillStyle = rayGrad;
        for (let i = 0; i < 5; i++) {
          const angle = -0.44 + i * 0.17 + Math.sin(time * 0.22 + i) * 0.025;
          ctx.save();
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.moveTo(-18, 0);
          ctx.lineTo(18, 0);
          ctx.lineTo(175, rayLen);
          ctx.lineTo(-175, rayLen);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();

      // Volumetric drifting atmospheric cloud banks using pre-baked glow sprite (zero per-frame gradient allocations)
      ctx.save();
      const cloudSpr = this.pipeline ? this.pipeline.atlas.getGlowSprite(theme.accent || '#ffffff') : null;
      if (cloudSpr) {
        ctx.globalAlpha = 0.09;
        for (let c = 0; c < 6; c++) {
          const cx = ((c * 320 - cam.x * 0.05 + time * (4 + (c % 3) * 2)) % (vw + 360)) - 180;
          const cy = vh * (0.18 + (c % 3) * 0.09);
          const cw = 180 + (c % 3) * 65;
          const ch = 46 + (c % 2) * 18;
          ctx.drawImage(cloudSpr, cx - cw, cy - ch, cw * 2, ch * 2);
        }
      }
      ctx.restore();
    }

    drawParallaxLayers(ctx, vw, vh, cam, theme, time, cfg = { parallaxDetail: 2, godRays: true }) {
      // Far mountain ridge
      ctx.fillStyle = 'rgba(10, 15, 28, 0.68)';
      this.drawMountainStrip(ctx, vw, vh, cam.x * 0.08, vh * 0.50, 125, 290);

      // Volumetric light shafts framed cleanly over far ridge
      if (global.ShadowEnvironment && cfg.godRays !== false) {
        global.ShadowEnvironment.drawLightShafts(ctx, vw, vh, cam, theme, time);
      }

      // Biome-specific distant architecture / phenomena
      if (theme.particleType === 'spark') {
        // Citadel: Giant rotating clockwork gears in the mist
        ctx.save();
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.14)';
        ctx.lineWidth = 3;
        for (let g = 0; g < 3; g++) {
          const gx = ((g * 460 - cam.x * 0.14) % (vw + 320)) - 100;
          const gy = vh * (0.38 + (g % 2) * 0.18);
          const gr = 75 + g * 28;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(time * (g % 2 === 0 ? 0.15 : -0.11));
          ctx.beginPath();
          ctx.arc(0, 0, gr, 0, Math.PI * 2);
          ctx.stroke();
          for (let t = 0; t < 12; t++) {
            const a = (t / 12) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * (gr - 8), Math.sin(a) * (gr - 8));
            ctx.lineTo(Math.cos(a) * (gr + 10), Math.sin(a) * (gr + 10));
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      } else if (theme.particleType === 'goldleaf') {
        // Eclipse: Floating shattered monoliths
        ctx.save();
        ctx.fillStyle = 'rgba(24, 16, 30, 0.72)';
        ctx.strokeStyle = 'rgba(245, 196, 81, 0.22)';
        ctx.lineWidth = 1.5;
        for (let m = 0; m < 5; m++) {
          const mx = ((m * 310 - cam.x * 0.16) % (vw + 240)) - 60;
          const my = vh * 0.34 + Math.sin(time * 0.9 + m * 1.7) * 14;
          ctx.beginPath();
          ctx.moveTo(mx, my - 46);
          ctx.lineTo(mx + 16, my);
          ctx.lineTo(mx, my + 48);
          ctx.lineTo(mx - 16, my);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Mid mountain ridge
      ctx.fillStyle = 'rgba(7, 11, 22, 0.84)';
      this.drawMountainStrip(ctx, vw, vh, cam.x * 0.22, vh * 0.66, 85, 195);

      // Foreground biome silhouettes
      if (theme.particleType === 'blossom' || theme.particleType === 'goldleaf') {
        // Segmented swaying bamboo stalks with leaf clusters
        ctx.save();
        const spacing = 135;
        const offset = -(cam.x * 0.38) % spacing;
        for (let x = offset - spacing; x < vw + spacing; x += spacing) {
          const sway = Math.sin(time * 1.15 + x * 0.02) * 9;
          ctx.strokeStyle = 'rgba(4, 9, 16, 0.82)';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(x, vh);
          ctx.quadraticCurveTo(x + sway * 0.5, vh * 0.5, x + sway, 0);
          ctx.stroke();
          // Bamboo nodes
          ctx.strokeStyle = 'rgba(82, 183, 136, 0.16)';
          ctx.lineWidth = 1.5;
          for (let ny = vh * 0.18; ny < vh * 0.9; ny += 88) {
            const nx = x + sway * (1 - ny / vh);
            ctx.beginPath();
            ctx.moveTo(nx - 5, ny);
            ctx.lineTo(nx + 5, ny);
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (theme.particleType === 'snow') {
        // Glacier: Shimmering Aurora Borealis Ribbons in the night sky
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let b = 0; b < 2; b++) {
          const auroraGrad = ctx.createLinearGradient(0, vh * 0.08, 0, vh * 0.48);
          auroraGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
          auroraGrad.addColorStop(0.5, b === 0 ? 'rgba(45, 212, 191, 0.16)' : 'rgba(56, 189, 248, 0.14)');
          auroraGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
          ctx.fillStyle = auroraGrad;
          ctx.beginPath();
          ctx.moveTo(0, vh * 0.45);
          for (let sx = 0; sx <= vw + 40; sx += 40) {
            const wave = Math.sin(sx * 0.006 + time * (0.7 + b * 0.3) + cam.x * 0.001) * 42;
            ctx.lineTo(sx, vh * (0.24 + b * 0.07) + wave);
          }
          ctx.lineTo(vw, vh * 0.48);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (theme.particleType === 'sakura') {
        // Sakura Night: Multi-tiered Pagoda silhouettes & warm glowing paper lanterns
        ctx.save();
        const spacing = 460;
        const offset = -(cam.x * 0.22) % spacing;
        for (let px = offset - spacing; px < vw + spacing; px += spacing) {
          const base = vh * 0.68;
          ctx.fillStyle = 'rgba(14, 6, 18, 0.85)';
          for (let tier = 0; tier < 3; tier++) {
            const tw = 74 - tier * 16;
            const ty = base - tier * 36;
            ctx.fillRect(px - tw * 0.35, ty - 28, tw * 0.7, 30);
            ctx.beginPath();
            ctx.moveTo(px - tw * 0.6, ty - 24);
            ctx.quadraticCurveTo(px, ty - 38, px + tw * 0.6, ty - 24);
            ctx.lineTo(px + tw * 0.45, ty - 18);
            ctx.lineTo(px - tw * 0.45, ty - 18);
            ctx.closePath();
            ctx.fill();
          }
          // Glowing red paper lantern (fast glow without shadowBlur)
          ctx.fillStyle = 'rgba(251, 113, 133, 0.28)';
          ctx.beginPath();
          ctx.ellipse(px + 26, base - 20, 9, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.ellipse(px + 26, base - 20, 4, 6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (theme.particleType === 'void') {
        // Abyss: Floating void islands with glowing teal rune fissures
        ctx.save();
        for (let m = 0; m < 4; m++) {
          const mx = ((m * 360 - cam.x * 0.18) % (vw + 260)) - 80;
          const my = vh * 0.38 + Math.sin(time * 0.8 + m * 2.1) * 16;
          ctx.fillStyle = 'rgba(15, 10, 34, 0.82)';
          ctx.beginPath();
          ctx.moveTo(mx - 42, my);
          ctx.lineTo(mx + 42, my);
          ctx.lineTo(mx + 14, my + 44);
          ctx.lineTo(mx - 12, my + 38);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.42)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();
      } else if (theme.particleType === 'firefly') {
        // Jungle: Towering Rainforest Canopy, Ancient Step Ziggurats & Hanging Liana Vines
        ctx.save();
        const zSpacing = 580;
        const zOff = -(cam.x * 0.20) % zSpacing;
        ctx.fillStyle = 'rgba(6, 22, 13, 0.85)';
        for (let zx = zOff - zSpacing; zx < vw + zSpacing; zx += zSpacing) {
          const base = vh * 0.68;
          ctx.fillRect(zx - 68, base - 26, 136, 30);
          ctx.fillRect(zx - 48, base - 50, 96, 26);
          ctx.fillRect(zx - 26, base - 72, 52, 24);
          // Glowing temple brazier
          ctx.fillStyle = 'rgba(74, 222, 128, 0.55)';
          ctx.fillRect(zx - 6, base - 78, 12, 6);
          ctx.fillStyle = 'rgba(6, 22, 13, 0.85)';
        }
        // Swaying jungle canopy vines & trunks
        const vSpacing = 175;
        const vOff = -(cam.x * 0.36) % vSpacing;
        for (let x = vOff - vSpacing; x < vw + vSpacing; x += vSpacing) {
          const sway = Math.sin(time * 1.2 + x * 0.02) * 10;
          ctx.strokeStyle = 'rgba(3, 16, 9, 0.86)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(x, vh);
          ctx.quadraticCurveTo(x + sway * 0.4, vh * 0.5, x + sway, 0);
          ctx.stroke();
          // Hanging liana vine
          ctx.strokeStyle = 'rgba(34, 197, 94, 0.25)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x + 42, 0);
          ctx.quadraticCurveTo(x + 42 + sway * 1.2, vh * 0.25, x + 48 + sway, vh * 0.46);
          ctx.stroke();
        }
        ctx.restore();
      } else if (theme.particleType === 'dust') {
        // Sunlit Canyon: Towering warm sandstone mesas & desert buttes
        ctx.save();
        const spacing = 480;
        const offset = -(cam.x * 0.22) % spacing;
        for (let mx = offset - spacing; mx < vw + spacing; mx += spacing) {
          const base = vh * 0.70;
          ctx.fillStyle = 'rgba(66, 24, 14, 0.85)';
          ctx.beginPath();
          ctx.moveTo(mx - 110, base);
          ctx.lineTo(mx - 72, base - 135);
          ctx.lineTo(mx + 62, base - 135);
          ctx.lineTo(mx + 108, base);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.28)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      } else if (theme.particleType === 'storm') {
        // Tempest Ocean: Stone lighthouse with sweeping volumetric searchlight beam
        ctx.save();
        const lx = ((vw * 0.68 - cam.x * 0.12) % (vw + 300));
        const ly = vh * 0.50;
        ctx.fillStyle = 'rgba(8, 18, 28, 0.88)';
        ctx.fillRect(lx - 14, ly, 28, vh - ly);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(lx - 10, ly - 10, 20, 10);
        ctx.globalCompositeOperation = 'screen';
        const beamAngle = Math.sin(time * 0.85) * 0.45;
        ctx.translate(lx, ly - 5);
        ctx.rotate(beamAngle);
        const beamG = ctx.createLinearGradient(0, 0, 380, 0);
        beamG.addColorStop(0, 'rgba(125, 211, 252, 0.25)');
        beamG.addColorStop(1, 'rgba(125, 211, 252, 0)');
        ctx.fillStyle = beamG;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(380, -75);
        ctx.lineTo(380, 75);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (theme.particleType === 'neonrain') {
        // Midnight Neon Dojo: Cyber-Edo skyline towers & soft glowing signage
        ctx.save();
        const spacing = 360;
        const offset = -(cam.x * 0.26) % spacing;
        for (let bx = offset - spacing; bx < vw + spacing; bx += spacing) {
          const bh = 160 + ((Math.abs(Math.floor(bx / spacing)) * 53) % 90);
          const by = vh * 0.72 - bh;
          ctx.fillStyle = 'rgba(10, 8, 24, 0.88)';
          ctx.fillRect(bx - 42, by, 84, bh + vh * 0.3);
          ctx.fillStyle = 'rgba(34, 211, 238, 0.32)';
          ctx.fillRect(bx - 30, by + 22, 60, 4);
          ctx.fillStyle = 'rgba(232, 121, 249, 0.35)';
          ctx.fillRect(bx - 20, by + 44, 14, 34);
        }
        ctx.restore();
      } else if (theme.particleType === 'ash') {
        // Blood Moon Peak: Samurai battle banners (nobori) & planted katanas in mist
        ctx.save();
        const spacing = 320;
        const offset = -(cam.x * 0.28) % spacing;
        for (let bx = offset - spacing; bx < vw + spacing; bx += spacing) {
          const base = vh * 0.70;
          ctx.strokeStyle = 'rgba(15, 5, 10, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(bx, base + 20);
          ctx.lineTo(bx, base - 95);
          ctx.stroke();
          ctx.fillStyle = 'rgba(185, 28, 28, 0.45)';
          const wave = Math.sin(time * 3.5 + bx) * 5;
          ctx.beginPath();
          ctx.moveTo(bx, base - 92);
          ctx.lineTo(bx + 26 + wave, base - 88);
          ctx.lineTo(bx + 22 + wave * 0.6, base - 34);
          ctx.lineTo(bx, base - 38);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (theme.particleType === 'starlight') {
        // Celestial Cloud Citadel: Soaring cloud sea & distant golden floating temple arches
        ctx.save();
        const spacing = 480;
        const offset = -(cam.x * 0.18) % spacing;
        for (let ax = offset - spacing; ax < vw + spacing; ax += spacing) {
          const ay = vh * 0.44 + Math.sin(time * 0.8 + ax * 0.01) * 10;
          ctx.fillStyle = 'rgba(20, 28, 60, 0.75)';
          ctx.fillRect(ax - 32, ay, 8, 54);
          ctx.fillRect(ax + 24, ay, 8, 54);
          ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
          ctx.fillRect(ax - 44, ay - 6, 88, 8);
        }
        ctx.restore();
      } else if (theme.particleType === 'rain') {
        // Shrine: Distant torii gate silhouettes
        ctx.save();
        ctx.fillStyle = 'rgba(8, 10, 20, 0.78)';
        const spacing = 420;
        const offset = -(cam.x * 0.3) % spacing;
        for (let tx = offset - spacing; tx < vw + spacing; tx += spacing) {
          const ty = vh * 0.68;
          ctx.fillRect(tx - 28, ty - 64, 7, 68);
          ctx.fillRect(tx + 21, ty - 64, 7, 68);
          ctx.fillRect(tx - 38, ty - 68, 76, 8);
          ctx.fillRect(tx - 30, ty - 52, 60, 5);
        }
        ctx.restore();
      }

      // Biome Waterfalls / Magma Falls in Midground
      if (theme.particleType === 'blossom' || theme.particleType === 'rain' || theme.particleType === 'ember' || theme.particleType === 'firefly') {
        const isLava = theme.particleType === 'ember';
        const spacing = 540;
        const offset = -(cam.x * 0.25) % spacing;
        ctx.save();
        for (let wx = offset - spacing; wx < vw + spacing; wx += spacing) {
          const fy = vh * 0.52;
          const fallGrad = ctx.createLinearGradient(wx, fy, wx, vh);
          fallGrad.addColorStop(0, isLava ? 'rgba(251, 146, 60, 0.35)' : 'rgba(125, 211, 252, 0.20)');
          fallGrad.addColorStop(1, isLava ? 'rgba(239, 68, 68, 0.08)' : 'rgba(56, 189, 248, 0.03)');
          ctx.fillStyle = fallGrad;
          ctx.fillRect(wx - 10, fy, 20, vh - fy);
          // Animated shimmer streaks
          ctx.strokeStyle = isLava ? 'rgba(253, 224, 71, 0.35)' : 'rgba(224, 242, 254, 0.30)';
          ctx.lineWidth = 1.5;
          for (let s = 0; s < 3; s++) {
            const sy = fy + ((time * (140 + s * 35) + s * 65) % (vh - fy));
            ctx.beginPath();
            ctx.moveTo(wx - 6 + s * 6, sy);
            ctx.lineTo(wx - 6 + s * 6, Math.min(vh, sy + 26));
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      const fog = this.getCachedGrad(`fog_${theme.fogColor}_${vh}`, () => {
        const g = ctx.createLinearGradient(0, vh * 0.46, 0, vh);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.55, theme.fogColor);
        g.addColorStop(1, theme.fogColor);
        return g;
      });
      ctx.fillStyle = fog;
      ctx.fillRect(0, vh * 0.46, vw, vh * 0.54);
    }

    drawMountainStrip(ctx, vw, vh, scroll, baseY, amp, period) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, vh);
      const pts = [];
      for (let sx = 0; sx <= vw + 40; sx += 28) {
        const wx = sx + scroll;
        const h = Math.sin(wx / period) * amp
          + Math.cos(wx / (period * 0.43)) * (amp * 0.42)
          + Math.sin(wx / (period * 0.19)) * (amp * 0.18);
        const py = baseY - Math.abs(h);
        pts.push([sx, py]);
        ctx.lineTo(sx, py);
      }
      ctx.lineTo(vw, vh);
      ctx.closePath();
      ctx.fill();
      // Subtle atmospheric rim highlight along sunlit mountain crests
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
        else ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawAbyssGlow(ctx, level, viewLeft, viewRight) {
      const y = level.height - 95;
      const abyssCol = level.theme === 'volcano'
        ? 'rgba(255, 68, 20, 0.58)'
        : (level.theme === 'storm_ocean'
          ? 'rgba(14, 116, 144, 0.65)'
          : (level.theme === 'jungle'
            ? 'rgba(20, 83, 45, 0.65)'
            : 'rgba(12, 20, 38, 0.78)'));
      const g = this.getCachedGrad(`abyss_${level.height}_${abyssCol}`, () => {
        const grad = ctx.createLinearGradient(0, y, 0, level.height + 60);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, abyssCol);
        return grad;
      });
      ctx.fillStyle = g;
      ctx.fillRect(viewLeft, y, viewRight - viewLeft, 160);
    }

    // Water & wet-stone specular shimmer + entity silhouette reflections in water-themed realms
    drawWaterReflections(ctx, state, theme, viewLeft, viewRight, time) {
      const t = state.level.theme;
      if (t !== 'shrine' && t !== 'glacier' && t !== 'sakura' && t !== 'storm_ocean' && t !== 'jungle' && t !== 'neon_cyber' && t !== 'bamboo') return;
      const waterY = state.level.height - 76;
      const w = viewRight - viewLeft;
      ctx.save();
      const wg = this.getCachedGrad(`water_${t}_${waterY}`, () => {
        const g = ctx.createLinearGradient(0, waterY, 0, state.level.height + 20);
        g.addColorStop(0, theme.moonGlow || 'rgba(56, 189, 248, 0.22)');
        g.addColorStop(0.35, 'rgba(8, 18, 36, 0.45)');
        g.addColorStop(1, 'rgba(2, 6, 16, 0.88)');
        return g;
      });
      ctx.fillStyle = wg;
      ctx.fillRect(viewLeft, waterY, w, 96);

      // Animated horizontal water specular ripples
      ctx.strokeStyle = theme.accent || '#7dd3fc';
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.4;
      const step = 110;
      const startX = Math.floor(viewLeft / step) * step;
      ctx.beginPath();
      for (let x = startX; x < viewRight; x += step) {
        const wave = Math.sin(time * 2.4 + x * 0.02) * 14;
        const ry = waterY + 5 + ((Math.abs(x) * 7) % 14);
        ctx.moveTo(x + wave, ry);
        ctx.lineTo(x + wave + 38, ry);
      }
      ctx.stroke();

      // Mirrored player & projectile glow reflections on the water surface
      if (this.pipeline) {
        ctx.globalCompositeOperation = 'screen';
        for (const pl of state.players) {
          if (pl.eliminated) continue;
          const px = pl.x + pl.w / 2;
          if (px < viewLeft || px > viewRight || Math.abs((pl.y + pl.h) - waterY) > 360) continue;
          const spr = this.pipeline.atlas.getGlowSprite(pl.color);
          ctx.globalAlpha = 0.22;
          ctx.drawImage(spr, px - 22, waterY + 2, 44, 24);
        }
      }
      ctx.restore();
    }

    drawSolid(ctx, s, theme, time = 0, viewLeft = -Infinity, viewRight = Infinity) {
      if (s.x < -10) return;
      const drawStartX = Math.max(s.x, viewLeft - 40);
      const drawEndX = Math.min(s.x + s.w, viewRight + 40);
      if (drawEndX <= drawStartX) return;
      const drawW = drawEndX - drawStartX;
      ctx.save();
      if (s.oneWay) {
        const grad = this.getCachedGrad(`ow_${s.y}_${s.h}_${theme.stoneEdge}_${theme.stoneTop}`, () => {
          const g = ctx.createLinearGradient(0, s.y, 0, s.y + s.h);
          g.addColorStop(0, theme.stoneEdge);
          g.addColorStop(0.28, theme.stoneTop);
          g.addColorStop(1, '#090b12');
          return g;
        });
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(s.x, s.y, s.w, s.h, 6);
        ctx.fill();
        // Top bevel highlight
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(s.x + 4, s.y + 1, Math.max(0, s.w - 8), 2);
        // Timber / stone plank seams + chamfered underside support brackets
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1;
        const plankStart = Math.max(s.x + 28, Math.ceil((drawStartX - s.x) / 28) * 28 + s.x);
        ctx.beginPath();
        for (let bx = plankStart; bx < Math.min(s.x + s.w - 10, drawEndX); bx += 28) {
          ctx.moveTo(bx, s.y + 3);
          ctx.lineTo(bx, s.y + s.h - 3);
        }
        ctx.stroke();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.moveTo(s.x + 12, s.y + s.h);
        ctx.lineTo(s.x + 28, s.y + s.h);
        ctx.lineTo(s.x + 12, s.y + s.h + 12);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s.x + s.w - 12, s.y + s.h);
        ctx.lineTo(s.x + s.w - 28, s.y + s.h);
        ctx.lineTo(s.x + s.w - 12, s.y + s.h + 12);
        ctx.closePath();
        ctx.fill();
        this.drawUnderside(ctx, s, theme, time);
      } else {
        const bodyGrad = this.getCachedGrad(`sb_${s.y}_${s.h}_${theme.stoneTop}_${theme.stoneBody}`, () => {
          const g = ctx.createLinearGradient(0, s.y, 0, s.y + s.h);
          g.addColorStop(0, theme.stoneTop);
          g.addColorStop(0.14, theme.stoneBody);
          g.addColorStop(1, '#040509');
          return g;
        });
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(drawStartX, s.y, drawW, s.h);
        // Procedural weathered stone & rock grain texture (cached per theme)
        const pat = this.pipeline ? this.pipeline.atlas.getStonePattern(ctx, theme.name || 'default', theme) : null;
        if (pat) {
          ctx.fillStyle = pat;
          ctx.fillRect(drawStartX, s.y, drawW, Math.min(s.h, 320));
        } else if (this.stoneCanvas) {
          if (!this.stonePattern) this.stonePattern = ctx.createPattern(this.stoneCanvas, 'repeat');
          if (this.stonePattern) {
            ctx.fillStyle = this.stonePattern;
            ctx.fillRect(drawStartX, s.y, drawW, Math.min(s.h, 320));
          }
        }
        // Ambient occlusion drop shadow beneath top ledge (fast solid bands)
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(drawStartX, s.y + 5, drawW, 7);
        ctx.fillStyle = 'rgba(0,0,0,0.20)';
        ctx.fillRect(drawStartX, s.y + 12, drawW, 10);
        // Top rim + crisp highlight
        ctx.fillStyle = theme.stoneEdge;
        ctx.fillRect(drawStartX, s.y, drawW, 5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(drawStartX, s.y, drawW, 1.5);
        // Carved ashlar stone courses (batched path)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        const maxDrawH = Math.min(s.h, 220);
        ctx.beginPath();
        for (let by = s.y + 36; by < s.y + maxDrawH; by += 36) {
          ctx.moveTo(drawStartX, by);
          ctx.lineTo(drawEndX, by);
        }
        const firstCol = s.x + Math.max(64, Math.ceil((drawStartX - s.x) / 64) * 64);
        for (let bx = firstCol; bx < drawEndX; bx += 64) {
          ctx.moveTo(bx, s.y + 6);
          ctx.lineTo(bx, s.y + maxDrawH);
        }
        ctx.stroke();
        // Theme-specific Platform Surface Details (Icicles / Magma Fissures / Moss & Vines / Neon Runes)
        if (theme.particleType === 'snow') {
          ctx.fillStyle = 'rgba(224, 247, 255, 0.45)';
          ctx.fillRect(drawStartX, s.y + 4, drawW, 3);
          ctx.fillStyle = 'rgba(165, 243, 252, 0.55)';
          const iStart = s.x + 24 + Math.max(0, Math.ceil((drawStartX - (s.x + 24)) / 58) * 58);
          ctx.beginPath();
          for (let ix = iStart; ix < Math.min(s.x + s.w - 20, drawEndX); ix += 58) {
            const ih = 10 + ((ix * 7) % 12);
            ctx.moveTo(ix - 4, s.y + 5);
            ctx.lineTo(ix + 4, s.y + 5);
            ctx.lineTo(ix, s.y + 5 + ih);
          }
          ctx.fill();
        } else if (theme.particleType === 'ember') {
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
          ctx.lineWidth = 1.6;
          const fStart = s.x + 48 + Math.max(0, Math.ceil((drawStartX - (s.x + 48)) / 120) * 120);
          ctx.beginPath();
          for (let fx = fStart; fx < Math.min(s.x + s.w - 30, drawEndX); fx += 120) {
            ctx.moveTo(fx, s.y + 6);
            ctx.lineTo(fx - 10, s.y + 28);
            ctx.lineTo(fx + 6, s.y + 48);
          }
          ctx.stroke();
        } else if (theme.particleType === 'void' || theme.particleType === 'spark') {
          ctx.fillStyle = theme.accent;
          ctx.globalAlpha = 0.28 + 0.15 * Math.sin(time * 4);
          const rx = Math.max(s.x + 12, drawStartX);
          const rw = Math.max(0, Math.min(s.x + s.w - 12, drawEndX) - rx);
          ctx.fillRect(rx, s.y + 12, rw, 2);
          ctx.globalAlpha = 1;
        } else if (theme.particleType === 'blossom' || theme.particleType === 'sakura' || theme.particleType === 'firefly') {
          if (theme.particleType === 'firefly') {
            ctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
            ctx.fillRect(drawStartX, s.y + 4, drawW, 4);
            if (s.w >= 320 && s.h >= 120) {
              const mStart = s.x + 110 + Math.max(0, Math.ceil((drawStartX - (s.x + 110)) / 260) * 260);
              ctx.fillStyle = '#a3e635';
              for (let mx = mStart; mx < Math.min(s.x + s.w - 80, drawEndX); mx += 260) {
                ctx.beginPath();
                ctx.arc(mx, s.y - 5, 4, Math.PI, 0);
                ctx.fill();
              }
            }
          }
          ctx.strokeStyle = theme.particleType === 'sakura' ? 'rgba(244, 114, 182, 0.42)' : 'rgba(74, 222, 128, 0.45)';
          ctx.lineWidth = theme.particleType === 'firefly' ? 2.4 : 2;
          const vStart = s.x + 30 + Math.max(0, Math.ceil((drawStartX - (s.x + 30)) / 85) * 85);
          ctx.beginPath();
          for (let vx = vStart; vx < Math.min(s.x + s.w - 20, drawEndX); vx += 85) {
            const len = 14 + ((vx * 5) % 20);
            ctx.moveTo(vx, s.y + 5);
            ctx.quadraticCurveTo(vx + Math.sin(time * 2 + vx) * 4, s.y + 5 + len * 0.6, vx, s.y + 5 + len);
          }
          ctx.stroke();
        }
        // Organic surface grass/reed tufts & stone pebbles along wide ground ledges
        if (s.w >= 260 && s.h >= 80 && (theme.particleType === 'firefly' || theme.particleType === 'blossom' || theme.particleType === 'sakura' || theme.particleType === 'dust')) {
          ctx.strokeStyle = theme.stoneEdge;
          ctx.lineWidth = 1.6;
          const gStart = s.x + 18 + Math.max(0, Math.ceil((drawStartX - (s.x + 18)) / 46) * 46);
          ctx.beginPath();
          for (let gx = gStart; gx < Math.min(s.x + s.w - 18, drawEndX); gx += 46) {
            const lean = Math.sin(time * 2.2 + gx) * 2.5;
            ctx.moveTo(gx, s.y);
            ctx.lineTo(gx - 3 + lean, s.y - 7);
            ctx.moveTo(gx + 3, s.y);
            ctx.lineTo(gx + 5 + lean, s.y - 9);
          }
          ctx.stroke();
        }
        this.drawTerrainDetail(ctx, s, theme, time, drawStartX, drawEndX);
        if (s.h < 300) this.drawUnderside(ctx, s, theme, time);
        // Environmental Stone Toro Lanterns on wide ground platforms
        if (s.w >= 420 && s.h >= 120) {
          const lStart = s.x + 190 + Math.max(0, Math.ceil((drawStartX - 60 - (s.x + 190)) / 440) * 440);
          for (let lx = lStart; lx < Math.min(s.x + s.w - 140, drawEndX + 60); lx += 440) {
            ctx.fillStyle = '#1e2436';
            ctx.fillRect(lx - 4, s.y - 34, 8, 34);
            ctx.fillRect(lx - 10, s.y - 42, 20, 10);
            ctx.beginPath();
            ctx.moveTo(lx - 14, s.y - 42);
            ctx.lineTo(lx, s.y - 52);
            ctx.lineTo(lx + 14, s.y - 42);
            ctx.closePath();
            ctx.fill();
            const flicker = 0.65 + 0.35 * Math.sin(time * 7 + lx);
            if (this.pipeline) {
              this.pipeline.lights.add(lx, s.y - 37, 105 * (0.9 + flicker * 0.2), theme.accent || '#fbbf24', 0.62);
            }
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.translate(lx, s.y - 37);
            const haloSpr = this.pipeline ? this.pipeline.atlas.getGlowSprite(theme.accent || '#fbbf24') : null;
            if (haloSpr) {
              ctx.globalAlpha = 0.34 * flicker;
              ctx.drawImage(haloSpr, -74, -74, 148, 148);
            }
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = theme.accent;
            ctx.globalAlpha = flicker * 0.32;
            ctx.fillRect(-9, -6, 18, 12);
            ctx.globalAlpha = flicker;
            ctx.fillRect(-5, -3, 10, 6);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    _h(n) {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    }

    /**
     * Rich terrain pass for big ground slabs: layered strata, embedded stones/ore,
     * rounded surface lip, shaded cliff edges and per-world props. Deterministic (world-x hashed)
     * so nothing pops or shimmers while scrolling.
     */
    drawTerrainDetail(ctx, s, theme, time, x0, x1) {
      const pt = theme.particleType;
      const top = s.y;
      const depth = Math.min(s.h, 360);
      const body = theme.stoneBody, topC = theme.stoneTop, edge = theme.stoneEdge;
      const G = 48; // grid for world-anchored features
      const gStart = Math.floor(x0 / G) * G;
      const sL = s.x, sR = s.x + s.w;
      const clampX = (x) => Math.max(sL, Math.min(sR, x));

      // 1) wavy sediment strata
      ctx.save();
      ctx.lineWidth = 1.2;
      for (let d = 44, band = 0; d < depth - 10; d += 34 + (band % 3) * 9, band++) {
        ctx.strokeStyle = band % 2 ? 'rgba(0,0,0,0.20)' : 'rgba(255,255,255,0.045)';
        ctx.beginPath();
        let first = true;
        for (let x0s = gStart; x0s <= x1 + G; x0s += 24) {
          const x = clampX(x0s);
          const y = top + d + Math.sin(x * 0.011 + band * 1.7) * 3.2 + Math.sin(x * 0.037 + band) * 1.4;
          if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
          if (x0s >= sR) break;
        }
        ctx.stroke();
      }
      ctx.restore();

      // 2) embedded boulders, pebbles and theme ore / veins
      for (let gx = gStart; gx < x1 + G; gx += G) {
        const seed = gx * 0.173 + s.y * 0.031;
        const r1 = this._h(seed), r2 = this._h(seed + 9.1), r3 = this._h(seed + 4.7);
        if (gx < s.x + 6 || gx > s.x + s.w - 6) continue;
        if (r1 < 0.42) continue;
        const bx = gx + r2 * (G - 8), by = top + 24 + r3 * Math.min(depth - 44, 170);
        const rx = 5 + r1 * 13, ry = rx * (0.55 + r2 * 0.3);
        const glowTheme = (pt === 'spark' || pt === 'void' || pt === 'neonrain' || pt === 'starlight' || pt === 'goldleaf');
        if (glowTheme && r3 > 0.62) {
          // glowing embedded crystal
          ctx.save();
          ctx.fillStyle = theme.accent;
          ctx.globalAlpha = 0.22 + 0.12 * Math.sin(time * 2.4 + gx);
          ctx.beginPath(); ctx.arc(bx, by, rx * 1.9, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.moveTo(bx, by - ry * 1.5); ctx.lineTo(bx + rx * 0.55, by); ctx.lineTo(bx, by + ry * 1.1); ctx.lineTo(bx - rx * 0.55, by);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath(); ctx.moveTo(bx - rx * 0.1, by - ry * 1.2); ctx.lineTo(bx + rx * 0.2, by - ry * 0.1); ctx.lineTo(bx - rx * 0.15, by - ry * 0.1); ctx.closePath(); ctx.fill();
          ctx.restore();
          continue;
        }
        ctx.fillStyle = this._shade(topC, -0.08);
        ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, (r2 - 0.5) * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = this._shade(topC, 0.16);
        ctx.beginPath(); ctx.ellipse(bx - rx * 0.22, by - ry * 0.25, rx * 0.55, ry * 0.45, (r2 - 0.5) * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, (r2 - 0.5) * 0.5, 0, Math.PI * 2); ctx.stroke();
        if (pt === 'ember' && r3 > 0.5) {
          ctx.strokeStyle = 'rgba(251,146,60,' + (0.45 + 0.25 * Math.sin(time * 3 + gx)) + ')';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(bx - rx * 0.7, by + ry * 0.2); ctx.lineTo(bx - rx * 0.1, by - ry * 0.3); ctx.lineTo(bx + rx * 0.6, by + ry * 0.1); ctx.stroke();
        }
      }

      // 3) hairline cracks
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = gStart; gx < x1 + G * 3; gx += G * 3) {
        const r = this._h(gx * 0.091 + s.y * 0.013);
        if (r < 0.55 || gx < s.x + 12 || gx > s.x + s.w - 12) continue;
        let cx = gx + r * 40, cy = top + 10;
        ctx.moveTo(cx, cy);
        for (let k = 0; k < 4; k++) { cx += (this._h(gx + k) - 0.5) * 22; cy += 14 + this._h(gx + k * 3) * 12; ctx.lineTo(cx, cy); }
      }
      ctx.stroke();
      ctx.restore();

      // 4) irregular surface lip (moss / frost / ash / sand) with lit edge
      const lipMain = pt === 'snow' ? '#e0f2fe' : (pt === 'ember' ? '#3b1a1c' : (pt === 'dust' ? '#d97706' : edge));
      ctx.save();
      ctx.fillStyle = lipMain;
      ctx.globalAlpha = pt === 'snow' ? 0.92 : 0.78;
      ctx.beginPath();
      const lipL = Math.max(sL, x0), lipR = Math.min(sR, x1);
      ctx.moveTo(lipL, top - 1);
      for (let x = Math.ceil(lipL / 12) * 12; x < lipR; x += 12) {
        const r = this._h(x * 0.37 + s.y);
        ctx.lineTo(x, top + 3 + r * (pt === 'snow' ? 9 : 6));
      }
      ctx.lineTo(lipR, top + 2);
      ctx.lineTo(lipR, top - 1);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = this._shade(lipMain, 0.4);
      ctx.fillRect(lipL, top - 0.5, Math.max(0, lipR - lipL), 1.6);
      ctx.restore();

      // 5) cliff-face edge shading (volume at slab ends)
      const edgeW = 22;
      if (s.x >= x0 - 1) {
        const g = ctx.createLinearGradient(s.x, 0, s.x + edgeW, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(s.x, top + 4, edgeW, depth);
      }
      if (s.x + s.w <= x1 + 1) {
        const g = ctx.createLinearGradient(s.x + s.w - edgeW, 0, s.x + s.w, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
        ctx.fillStyle = g; ctx.fillRect(s.x + s.w - edgeW, top + 4, edgeW, depth);
      }

      // 6) world props standing on wide ledges
      if (s.w >= 300) this._drawLedgeProps(ctx, s, theme, time, x0, x1);
    }

    _drawLedgeProps(ctx, s, theme, time, x0, x1) {
      const pt = theme.particleType, top = s.y, accent = theme.accent, edge = theme.stoneEdge;
      const STEP = 150;
      const start = Math.floor((x0 - 80) / STEP) * STEP;
      for (let gx = start; gx < x1 + 80; gx += STEP) {
        if (gx < s.x + 36 || gx > s.x + s.w - 36) continue;
        const r = this._h(gx * 0.211 + s.y * 0.07);
        const r2 = this._h(gx * 0.077 + 3.3);
        const px = gx + r * 70;
        if (px < s.x + 30 || px > s.x + s.w - 30) continue;
        ctx.save();
        ctx.translate(px, top);
        const sway = Math.sin(time * 1.6 + px * 0.01) * 2;

        if (pt === 'blossom') {
          // bamboo cluster
          for (let k = 0; k < 3; k++) {
            const bxk = (k - 1) * 9 + (r2 - 0.5) * 6, hh = 70 + this._h(px + k) * 70;
            const bg = ctx.createLinearGradient(bxk - 3, 0, bxk + 3, 0);
            bg.addColorStop(0, '#1f6a4a'); bg.addColorStop(0.5, '#4dbb85'); bg.addColorStop(1, '#14452f');
            ctx.fillStyle = bg;
            ctx.beginPath(); ctx.moveTo(bxk - 3, 0); ctx.lineTo(bxk - 2.4 + sway * 0.2, -hh); ctx.lineTo(bxk + 2.4 + sway * 0.2, -hh); ctx.lineTo(bxk + 3, 0); ctx.fill();
            ctx.strokeStyle = 'rgba(8,40,26,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath();
            for (let n = 16; n < hh; n += 22) { ctx.moveTo(bxk - 3, -n); ctx.lineTo(bxk + 3, -n); }
            ctx.stroke();
            ctx.fillStyle = '#5fd39a';
            for (let n = 0; n < 3; n++) {
              const ly = -hh + 10 + n * 14, dir = n % 2 ? 1 : -1;
              ctx.beginPath(); ctx.moveTo(bxk, ly); ctx.quadraticCurveTo(bxk + dir * 14 + sway, ly - 7, bxk + dir * 24 + sway, ly + 3); ctx.quadraticCurveTo(bxk + dir * 12, ly + 1, bxk, ly); ctx.fill();
            }
          }
        } else if (pt === 'rain' || pt === 'storm') {
          // wooden fence posts with rope + wet puddle shine
          ctx.fillStyle = '#2b2f44';
          for (const dx of [-26, 0, 26]) { ctx.fillRect(dx - 3, -30, 6, 30); ctx.fillStyle = '#3a405c'; ctx.fillRect(dx - 3.6, -33, 7.2, 4); ctx.fillStyle = '#2b2f44'; }
          ctx.strokeStyle = pt === 'rain' ? '#e76f51' : '#7dd3fc'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-26, -22); ctx.quadraticCurveTo(-13, -17, 0, -22); ctx.quadraticCurveTo(13, -17, 26, -22); ctx.stroke();
          ctx.fillStyle = 'rgba(160,200,255,0.16)'; ctx.beginPath(); ctx.ellipse(r2 * 40 - 20, 3, 26, 3.2, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(r2 * 40 - 34, 2, 16, 1);
        } else if (pt === 'spark' || pt === 'void' || pt === 'starlight') {
          // glowing crystal cluster + rune ring
          const spr = this.pipeline ? this.pipeline.atlas.getGlowSprite(accent) : null;
          if (spr) {
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = 0.42;
            ctx.drawImage(spr, -54, -68, 108, 108);
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'source-over';
          }
          for (const [dx, hh, w] of [[-12, 30, 7], [0, 46, 9], [13, 26, 6], [24, 16, 5]]) {
            const cg = ctx.createLinearGradient(dx - w, 0, dx + w, 0);
            cg.addColorStop(0, this._shade(accent, -0.45)); cg.addColorStop(0.5, accent); cg.addColorStop(1, this._shade(accent, -0.2));
            ctx.fillStyle = cg;
            ctx.beginPath(); ctx.moveTo(dx - w, 0); ctx.lineTo(dx - w * 0.6, -hh * 0.78); ctx.lineTo(dx, -hh); ctx.lineTo(dx + w * 0.6, -hh * 0.78); ctx.lineTo(dx + w, 0); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.moveTo(dx - w * 0.5, -hh * 0.7); ctx.lineTo(dx, -hh); ctx.lineTo(dx - w * 0.1, -hh * 0.35); ctx.closePath(); ctx.fill();
          }
          ctx.strokeStyle = accent; ctx.globalAlpha = 0.35 + 0.2 * Math.sin(time * 2 + px); ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.ellipse(-34, 1, 22, 3.2, 0, 0, Math.PI * 2); ctx.stroke();
        } else if (pt === 'ember' || pt === 'ash') {
          // jagged volcanic spires with glowing fissure
          const hot = pt === 'ember' ? '#fb923c' : '#fb7185';
          for (const [dx, hh, w] of [[-8, 38, 9], [8, 56, 11], [24, 24, 7]]) {
            const rg = ctx.createLinearGradient(dx - w, 0, dx + w, 0);
            rg.addColorStop(0, '#1a0b0d'); rg.addColorStop(0.6, '#3b1a1c'); rg.addColorStop(1, '#120709');
            ctx.fillStyle = rg;
            ctx.beginPath(); ctx.moveTo(dx - w, 0); ctx.lineTo(dx - w * 0.5, -hh * 0.6); ctx.lineTo(dx - w * 0.1, -hh); ctx.lineTo(dx + w * 0.5, -hh * 0.55); ctx.lineTo(dx + w, 0); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = hot; ctx.globalAlpha = 0.55 + 0.3 * Math.sin(time * 3 + dx + px); ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(dx - 2, -4); ctx.lineTo(dx + 1, -hh * 0.4); ctx.lineTo(dx - 1, -hh * 0.72); ctx.stroke(); ctx.globalAlpha = 1;
          }
          ctx.globalCompositeOperation = 'screen';
          const hotSpr = this.pipeline ? this.pipeline.atlas.getGlowSprite(hot) : null;
          if (hotSpr) {
            ctx.globalAlpha = 0.36;
            ctx.drawImage(hotSpr, -38, -50, 92, 92);
            ctx.globalAlpha = 1;
          }
        } else if (pt === 'snow') {
          // snow-dusted pine + ice shards
          ctx.fillStyle = '#12303f'; ctx.fillRect(-2.5, -10, 5, 10);
          for (let t = 0; t < 4; t++) {
            const ty = -10 - t * 17, tw = 26 - t * 5;
            ctx.fillStyle = '#17415a'; ctx.beginPath(); ctx.moveTo(-tw, ty); ctx.lineTo(0, ty - 26); ctx.lineTo(tw, ty); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(235,250,255,0.85)'; ctx.beginPath(); ctx.moveTo(-tw * 0.62, ty - 10); ctx.lineTo(0, ty - 26); ctx.lineTo(tw * 0.62, ty - 10); ctx.quadraticCurveTo(0, ty - 14, -tw * 0.62, ty - 10); ctx.fill();
          }
          ctx.fillStyle = 'rgba(165,243,252,0.75)';
          ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(38, -22); ctx.lineTo(43, 0); ctx.moveTo(42, 0); ctx.lineTo(48, -14); ctx.lineTo(52, 0); ctx.fill();
        } else if (pt === 'sakura') {
          if (global.ShadowEnvironment) {
            global.ShadowEnvironment.drawSakuraCanopy(ctx, sway, time);
          } else {
            ctx.strokeStyle = '#2a1424'; ctx.lineWidth = 7; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-6, -26, 4, -48); ctx.stroke();
          }
        } else if (pt === 'firefly') {
          // ferns, toadstool, glowing flowers
          ctx.strokeStyle = '#2f7d4e'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          for (let f = -3; f <= 3; f++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(f * 9 + sway, -22 - Math.abs(f) * -2, f * 15 + sway * 1.5, -30 + Math.abs(f) * 6); ctx.stroke(); }
          ctx.fillStyle = '#e8e2c8'; ctx.fillRect(30, -9, 4, 9);
          ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.ellipse(32, -10, 11, 7, 0, Math.PI, 0); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(29, -14, 1.6, 0, Math.PI * 2); ctx.arc(35, -13, 1.3, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = 'rgba(190,255,120,' + (0.5 + 0.3 * Math.sin(time * 3 + px)) + ')';
          ctx.beginPath(); ctx.arc(-24, -14, 3, 0, Math.PI * 2); ctx.fill();
        } else if (pt === 'dust') {
          // sandstone pillars + dry tufts
          for (const [dx, hh, w] of [[-10, 54, 12], [10, 34, 9]]) {
            const sg = ctx.createLinearGradient(dx - w, 0, dx + w, 0);
            sg.addColorStop(0, '#5b2a10'); sg.addColorStop(0.45, '#b45309'); sg.addColorStop(1, '#4a1f0b');
            ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(dx - w, 0); ctx.lineTo(dx - w + 2, -hh); ctx.quadraticCurveTo(dx, -hh - 6, dx + w - 2, -hh); ctx.lineTo(dx + w, 0); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath();
            for (let y = 10; y < hh; y += 11) { ctx.moveTo(dx - w + 1, -y); ctx.lineTo(dx + w - 1, -y - 2); }
            ctx.stroke();
          }
          ctx.strokeStyle = '#d6a14a'; ctx.lineWidth = 1.4; ctx.beginPath();
          for (let k = 0; k < 6; k++) { ctx.moveTo(30 + k * 3, 0); ctx.lineTo(27 + k * 4 + sway, -12 - (k % 3) * 3); }
          ctx.stroke();
        } else if (pt === 'neonrain') {
          // neon sign pole, vent and cables
          ctx.fillStyle = '#141028'; ctx.fillRect(-3, -64, 6, 64); ctx.fillRect(-16, -22, 14, 22);
          ctx.strokeStyle = '#2a2250'; ctx.lineWidth = 1; for (let y = -18; y < 0; y += 5) { ctx.beginPath(); ctx.moveTo(-15, y); ctx.lineTo(-3, y); ctx.stroke(); }
          const neon = r2 > 0.5 ? '#22d3ee' : '#e879f9';
          const flick = Math.sin(time * 9 + px) > -0.85 ? 1 : 0.1;
          ctx.strokeStyle = neon; ctx.lineWidth = 7; ctx.globalAlpha = 0.18 * flick;
          ctx.strokeRect(2, -62, 26, 15);
          ctx.lineWidth = 2.6; ctx.globalAlpha = 0.72 * flick;
          ctx.strokeRect(2, -62, 26, 15); ctx.beginPath(); ctx.moveTo(8, -54); ctx.lineTo(22, -54); ctx.stroke();
        } else if (pt === 'goldleaf') {
          // broken marble column with gold trim
          const mg = ctx.createLinearGradient(-9, 0, 9, 0);
          mg.addColorStop(0, '#2a2433'); mg.addColorStop(0.5, '#6b5f7a'); mg.addColorStop(1, '#241f2c');
          ctx.fillStyle = mg; ctx.fillRect(-9, -52, 18, 52);
          ctx.fillStyle = '#f5c451'; ctx.fillRect(-12, -4, 24, 4); ctx.fillRect(-11, -56, 22, 4);
          ctx.fillStyle = '#0c0a10'; ctx.beginPath(); ctx.moveTo(-9, -52); ctx.lineTo(-2, -44); ctx.lineTo(3, -50); ctx.lineTo(9, -42); ctx.lineTo(9, -52); ctx.fill();
        } else {
          // generic stone cairn + grass
          ctx.fillStyle = this._shade(theme.stoneTop, -0.1);
          ctx.beginPath(); ctx.ellipse(0, -5, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(1, -14, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = this._shade(theme.stoneTop, 0.1); ctx.beginPath(); ctx.ellipse(2, -22, 5, 3.4, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    /** Hanging roots / stalactites / struts under floating and one-way platforms. */
    drawUnderside(ctx, s, theme, time) {
      const pt = theme.particleType, y = s.y + s.h;
      ctx.save();
      const stoneUnder = this._shade(theme.stoneBody, -0.15);
      ctx.fillStyle = stoneUnder;
      for (let x = s.x + 10, i = 0; x < s.x + s.w - 10; x += 22 + this._h(x) * 14, i++) {
        const len = 6 + this._h(x * 0.3 + s.y) * 16;
        const w = 4 + this._h(x + 2) * 5;
        ctx.beginPath(); ctx.moveTo(x - w, y - 1); ctx.lineTo(x, y + len); ctx.lineTo(x + w, y - 1); ctx.closePath(); ctx.fill();
      }
      if (pt === 'blossom' || pt === 'firefly' || pt === 'sakura') {
        ctx.strokeStyle = pt === 'sakura' ? 'rgba(244,114,182,0.5)' : 'rgba(74,222,128,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
        for (let x = s.x + 16; x < s.x + s.w - 12; x += 30) {
          const len = 12 + this._h(x * 0.6) * 22;
          ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.sin(time * 1.8 + x) * 3.5, y + len * 0.55, x + 1, y + len);
        }
        ctx.stroke();
      } else if (pt === 'spark' || pt === 'void' || pt === 'neonrain' || pt === 'starlight') {
        ctx.fillStyle = theme.accent; ctx.globalAlpha = 0.45 + 0.25 * Math.sin(time * 3 + s.x);
        ctx.fillRect(s.x + 6, y - 2, s.w - 12, 1.6);
      } else if (pt === 'ember' || pt === 'ash') {
        ctx.fillStyle = 'rgba(251,146,60,' + (0.28 + 0.14 * Math.sin(time * 4 + s.x)) + ')';
        ctx.fillRect(s.x + 6, y - 1, s.w - 12, 2);
      } else if (pt === 'snow') {
        ctx.fillStyle = 'rgba(190,240,255,0.7)';
        for (let x = s.x + 14; x < s.x + s.w - 10; x += 26) { const l = 8 + this._h(x) * 14; ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x, y + l); ctx.lineTo(x + 3, y); ctx.fill(); }
      }
      ctx.restore();
    }

    /** Low drifting fog banks, drawn over the world for depth. */
    drawGroundFog(ctx, vw, vh, cam, theme, time, fogLayers = 3) {
      const tint = {
        snow: '170,225,255', ember: '255,110,60', void: '90,60,170', spark: '150,90,230', blossom: '110,200,170',
        sakura: '240,150,200', firefly: '90,200,120', dust: '255,170,90', storm: '130,170,210', neonrain: '120,90,220',
        rain: '130,150,200', ash: '230,90,120', starlight: '170,170,255', goldleaf: '255,205,110'
      }[theme.particleType] || '140,160,200';
      ctx.save();
      const layers = Math.max(1, Math.min(3, fogLayers | 0));
      for (let layer = 0; layer < layers; layer++) {
        const speed = 0.04 + layer * 0.035;
        const y = vh * (0.66 + layer * 0.1);
        const grad = this.getCachedGrad(`fog_${tint}_${layer}_${vh}`, () => {
          const g = ctx.createLinearGradient(0, y - 90, 0, y + 70);
          g.addColorStop(0, `rgba(${tint},0)`);
          g.addColorStop(0.55, `rgba(${tint},${0.075 - layer * 0.014})`);
          g.addColorStop(1, `rgba(${tint},0)`);
          return g;
        });
        ctx.fillStyle = grad;
        const drift = (cam.x * speed + time * (6 + layer * 4)) % 420;
        ctx.beginPath();
        ctx.moveTo(-40, y + 80);
        for (let x = -40; x <= vw + 80; x += 60) ctx.lineTo(x, y - 40 + Math.sin((x + drift) * 0.012 + layer * 2) * 26 + Math.sin((x - drift) * 0.025) * 10);
        ctx.lineTo(vw + 80, y + 80);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    /** Dark foreground silhouettes at the very bottom edge (parallax > 1) for depth. */
    drawForegroundDepth(ctx, vw, vh, cam, theme) {
      ctx.save();
      ctx.fillStyle = 'rgba(2,4,10,0.78)';
      const par = cam.x * 1.35;
      const base = vh + 2;
      ctx.beginPath();
      ctx.moveTo(0, base);
      for (let x = 0; x <= vw + 18; x += 18) {
        const wx = x + par;
        const blade = this._h(Math.floor(wx / 18) * 0.7);
        const hgt = 8 + blade * 22 + (blade > 0.82 ? 16 : 0);
        ctx.lineTo(x, base - hgt);
        ctx.lineTo(x + 9, base - hgt * 0.35);
      }
      ctx.lineTo(vw + 18, base);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawMovingPlatform(ctx, mp, theme, time) {
      ctx.save();
      // Subtle guide rail track showing lift path
      if (mp.startX !== undefined && mp.endX !== undefined) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(mp.startX + mp.w / 2, mp.startY + mp.h / 2);
        ctx.lineTo(mp.endX + mp.w / 2, mp.endY + mp.h / 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = theme.stoneTop;
      ctx.beginPath();
      ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 7);
      ctx.fill();
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + pulse * 0.4})`;
      ctx.fillRect(mp.x + mp.w * 0.25, mp.y + mp.h * 0.4, mp.w * 0.5, 4);
      ctx.restore();
    }

    drawCrumblingPlatform(ctx, cp, theme, time = 0) {
      ctx.save();
      const shake = cp.triggered ? Math.sin(time * 55 + cp.x) * 2.4 : 0;
      ctx.translate(shake, 0);
      ctx.fillStyle = cp.triggered ? '#7f1d1d' : '#4a3b32';
      ctx.beginPath();
      ctx.roundRect(cp.x, cp.y, cp.w, cp.h, 4);
      ctx.fill();
      ctx.strokeStyle = cp.triggered ? '#ef4444' : theme.stoneEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.beginPath();
      ctx.moveTo(cp.x + cp.w * 0.3, cp.y);
      ctx.lineTo(cp.x + cp.w * 0.4, cp.y + cp.h * 0.6);
      ctx.lineTo(cp.x + cp.w * 0.25, cp.y + cp.h);
      ctx.stroke();
      ctx.restore();
    }

    drawSwitch(ctx, sw, time) {
      ctx.save();
      if (sw.type === 'plate') {
        const yOff = sw.active ? 5 : 0;
        const pCol = sw.active ? '#22c55e' : '#ef4444';
        ctx.fillStyle = pCol;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(sw.x - 3, sw.y + yOff - 3, sw.w + 6, sw.h - yOff + 5);
        ctx.globalAlpha = 1;
        ctx.fillRect(sw.x, sw.y + yOff, sw.w, sw.h - yOff);
      } else {
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(sw.x + 6, sw.y + sw.h - 10, sw.w - 12, 10);
        const cx = sw.x + sw.w / 2;
        const cy = sw.y + 14;
        const bob = Math.sin(time * 4) * 2;
        ctx.fillStyle = sw.active ? '#4ade80' : '#fbbf24';
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(cx, cy + bob, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 14 + bob);
        ctx.lineTo(cx + 11, cy + bob);
        ctx.lineTo(cx, cy + 14 + bob);
        ctx.lineTo(cx - 11, cy + bob);
        ctx.closePath();
        ctx.fill();
      }
      if (sw.label) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = '700 9px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sw.label, sw.x + sw.w / 2, sw.y - 8);
      }
      ctx.restore();
    }

    drawGate(ctx, gate, time) {
      if (gate.open) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = '#22c55e';
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(gate.x, gate.y, gate.w, gate.h);
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.fillStyle = '#141724';
      ctx.fillRect(gate.x, gate.y, gate.w, gate.h);
      ctx.strokeStyle = gate.color;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 7;
      ctx.strokeRect(gate.x, gate.y, gate.w, gate.h);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.strokeRect(gate.x, gate.y, gate.w, gate.h);

      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * 3.5));
      ctx.fillStyle = gate.color;
      ctx.globalAlpha = pulse;
      for (let gy = gate.y + 18; gy < gate.y + gate.h - 14; gy += 28) {
        ctx.fillRect(gate.x + 6, gy, gate.w - 12, 6);
      }
      ctx.restore();
    }

    drawCrate(ctx, crate, theme) {
      ctx.save();
      ctx.fillStyle = '#2b2438';
      ctx.fillRect(crate.x, crate.y, crate.w, crate.h);
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(crate.x, crate.y, crate.w, crate.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(crate.x + 6, crate.y + 6);
      ctx.lineTo(crate.x + crate.w - 6, crate.y + crate.h - 6);
      ctx.moveTo(crate.x + crate.w - 6, crate.y + 6);
      ctx.lineTo(crate.x + 6, crate.y + crate.h - 6);
      ctx.stroke();
      ctx.fillStyle = theme.accent;
      ctx.font = '700 16px serif';
      ctx.textAlign = 'center';
      ctx.fillText('◆', crate.x + crate.w / 2, crate.y + crate.h / 2 + 6);
      ctx.restore();
    }

    drawPortal(ctx, portal, time) {
      ctx.save();
      const cx = portal.x + portal.w / 2;
      const cy = portal.y + portal.h / 2;
      ctx.translate(cx, cy);
      ctx.rotate(time * 2.5);
      ctx.strokeStyle = portal.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, portal.w * 0.45, portal.h * 0.48, 0, 0, Math.PI * 2);
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
      ctx.restore();
    }

    drawWindVent(ctx, vent, time, theme) {
      ctx.save();
      const cx = vent.x + vent.w * 0.5;
      const bot = vent.y + vent.h;
      const accent = theme.accent || '#38bdf8';

      // Etched stone shrine nozzle at the base of the updraft
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(vent.x + 8, bot - 10, vent.w - 16, 12, 4);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Soft feathered updraft plumes (no rectangular hard box edges)
      ctx.globalCompositeOperation = 'screen';
      const grad = this.getCachedGrad(`windvent_${Math.round(vent.h)}_${accent}`, () => {
        const g = ctx.createLinearGradient(0, bot, 0, vent.y);
        g.addColorStop(0, accent);
        g.addColorStop(0.35, accent);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        return g;
      });
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.08 + 0.03 * Math.sin(time * 4);
      ctx.beginPath();
      ctx.moveTo(cx - vent.w * 0.36, bot - 8);
      ctx.quadraticCurveTo(cx - vent.w * 0.44, vent.y + vent.h * 0.5, cx - vent.w * 0.18, vent.y);
      ctx.lineTo(cx + vent.w * 0.18, vent.y);
      ctx.quadraticCurveTo(cx + vent.w * 0.44, vent.y + vent.h * 0.5, cx + vent.w * 0.36, bot - 8);
      ctx.closePath();
      ctx.fill();

      // Animated rising air-stream ribbons
      ctx.strokeStyle = accent;
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 5; i++) {
        const lane = ((i + 0.5) / 5 - 0.5) * vent.w * 0.68;
        const frac = ((time * 1.15 + i * 0.23) % 1);
        const py = bot - 10 - frac * (vent.h - 24);
        const fade = Math.sin(frac * Math.PI);
        ctx.globalAlpha = fade * 0.52;
        const sway = Math.sin(time * 6 + i * 1.7 + frac * 5) * 7;
        ctx.beginPath();
        ctx.moveTo(cx + lane + sway, py);
        ctx.quadraticCurveTo(cx + lane - sway * 0.5, py - 18, cx + lane + sway * 0.6, Math.max(vent.y, py - 38));
        ctx.stroke();
      }
      ctx.restore();
    }

    drawCheckpoint(ctx, cp, time) {
      ctx.save();
      const color = cp.activated ? '#4ade80' : '#94a3b8';
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cp.x - 4, cp.y - 54, 8, 54);
      const bobY = cp.y - 72 + Math.sin(time * 3) * 2;
      if (cp.activated) {
        if (this.pipeline && this.pipeline.atlas) {
          const spr = this.pipeline.atlas.getGlowSprite('#4ade80');
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.65;
          ctx.drawImage(spr, cp.x - 28, bobY - 17, 56, 56);
          ctx.restore();
        }
        // Orbiting spirit wisp
        const wx = cp.x + Math.cos(time * 4.5) * 18;
        const wy = bobY + 11 + Math.sin(time * 4.5) * 7;
        ctx.fillStyle = '#bef264';
        ctx.beginPath();
        ctx.arc(wx, wy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(cp.x - 14, bobY, 28, 22, 6);
      ctx.fill();
      ctx.strokeStyle = cp.activated ? '#bbf7d0' : '#475569';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    drawFinishTorii(ctx, f, time) {
      if (global.ShadowEnvironment) {
        global.ShadowEnvironment.drawFinishGlory(ctx, f, time, this.pipeline);
      }
      ctx.save();
      const cx = f.x + f.w / 2;
      ctx.save();
      ctx.translate(cx, f.y + f.h * 0.55);
      const aura = this.getCachedGrad('torii_aura', () => {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 85);
        g.addColorStop(0, 'rgba(245, 196, 81, 0.55)');
        g.addColorStop(1, 'rgba(245, 196, 81, 0)');
        return g;
      });
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(f.x + 12, f.y + 18, 14, f.h - 18);
      ctx.fillRect(f.x + f.w - 26, f.y + 18, 14, f.h - 18);

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(f.x - 12, f.y + 8);
      ctx.quadraticCurveTo(cx, f.y + 20, f.x + f.w + 12, f.y + 8);
      ctx.lineTo(f.x + f.w + 8, f.y + 24);
      ctx.quadraticCurveTo(cx, f.y + 32, f.x - 8, f.y + 24);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#111827';
      ctx.fillRect(f.x - 10, f.y + 4, f.w + 20, 6);
      ctx.fillStyle = '#f5c451';
      ctx.fillRect(f.x + 4, f.y + 38, f.w - 8, 9);

      // Shimenawa sacred rope & swaying white shide paper charms
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(f.x + 18, f.y + 49);
      ctx.quadraticCurveTo(cx, f.y + 57, f.x + f.w - 18, f.y + 49);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      for (let s = -1; s <= 1; s++) {
        const sx = cx + s * 16 + Math.sin(time * 3 + s) * 2;
        ctx.fillRect(sx - 2, f.y + 52, 4, 10);
      }

      ctx.fillStyle = '#fff';
      ctx.font = '800 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FINISH ⛩', cx, f.y - 10 + Math.sin(time * 4) * 3);
      ctx.restore();
    }

    drawHazard(ctx, hz, time, viewLeft, viewRight) {
      if (global.ShadowEnvironment) {
        global.ShadowEnvironment.drawHazardEnhanced(ctx, hz, time, viewLeft, viewRight, this.pipeline);
        return;
      }
      if (hz.type === 'spikes') {
        if (hz.x + hz.w < viewLeft || hz.x > viewRight) return;
        ctx.save();
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.5;
        const count = Math.max(2, Math.floor(hz.w / 18));
        const sw = hz.w / count;
        for (let i = 0; i < count; i++) {
          const sx = hz.x + i * sw;
          ctx.beginPath();
          ctx.moveTo(sx, hz.y + hz.h);
          ctx.lineTo(sx + sw / 2, hz.y);
          ctx.lineTo(sx + sw, hz.y + hz.h);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else if (hz.type === 'dartStatue') {
        if (hz.x + hz.w < viewLeft || hz.x > viewRight) return;
        ctx.save();
        ctx.fillStyle = '#292524';
        ctx.strokeStyle = '#57534e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(hz.x, hz.y, hz.w, hz.h, 6);
        ctx.fill();
        ctx.stroke();
        // Oni stone mask eyes
        ctx.fillStyle = '#22c55e';
        const eyeX = hz.dir > 0 ? hz.x + hz.w - 10 : hz.x + 10;
        ctx.beginPath();
        ctx.arc(eyeX, hz.y + 18, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (hz.type === 'laser') {
        // Crimson Chakra Seal Barrier (carved talisman pillar + pulsing spirit energy)
        if (hz.x + hz.w < viewLeft || hz.x > viewRight) return;
        const cycle = (time + hz.phase) % hz.period;
        const active = cycle < hz.activeDuration;
        const telegraph = !active && cycle > hz.period - 0.55;
        ctx.save();
        ctx.fillStyle = '#3b0764';
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.5;
        ctx.fillRect(hz.x - 5, hz.y - 12, hz.w + 10, 14);
        ctx.strokeRect(hz.x - 5, hz.y - 12, hz.w + 10, 14);
        if (active) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
          ctx.fillRect(hz.x - 4, hz.y, hz.w + 8, hz.h);
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(hz.x + 3, hz.y, hz.w - 6, hz.h);
          ctx.fillStyle = '#fff1f2';
          ctx.fillRect(hz.x + hz.w * 0.36, hz.y, hz.w * 0.28, hz.h);
        } else if (telegraph) {
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.78)';
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(hz.x + hz.w / 2, hz.y);
          ctx.lineTo(hz.x + hz.w / 2, hz.y + hz.h);
          ctx.stroke();
        }
        ctx.restore();
      } else if (hz.type === 'roller') {
        // Giant Spinning Fuuma Shuriken Trap
        const cx = hz.curX !== undefined ? hz.curX : hz.x;
        const cy = hz.y;
        if (cx + 45 < viewLeft || cx - 45 > viewRight) return;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(time * 9);
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(-4, 0);
          ctx.lineTo(0, -hz.radius - 8);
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
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(hz.pivotX, hz.pivotY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.translate(bx, by);
        ctx.rotate(-angle);
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.quadraticCurveTo(0, 26, 26, 0);
        ctx.quadraticCurveTo(0, 10, -26, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    drawPickup(ctx, pk, time) {
      if (global.ShadowEnvironment) {
        global.ShadowEnvironment.drawPickupEnhanced(ctx, pk, time, this.pipeline);
        return;
      }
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
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(pk.x - 4, pk.y + bob - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = '700 9px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labelMap[pk.type] || 'ORB', pk.x, pk.y - 18 + bob);
      ctx.restore();
    }

    /**
     * Shared articulated shinobi limb/torso/weapon renderer used by BOTH players & enemy ninjas
     * so every character moves with fluid knees, elbows, posture lean, and authentic martial form.
     */
    _shade(hex, amt) {
      // Memoized color shade helper (zero per-frame string/array alloc in character rigs)
      if (typeof hex !== 'string' || hex[0] !== '#') return hex;
      if (!this._shadeCache) this._shadeCache = new Map();
      const key = `${hex}_${Math.round(amt * 100)}`;
      const cached = this._shadeCache.get(key);
      if (cached) return cached;
      let h = hex.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      if (h.length !== 6) return hex;
      const n = parseInt(h, 16);
      const r = (n >> 16) & 255;
      const g = (n >> 8) & 255;
      const b = n & 255;
      const f = (v) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
      const out = '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
      if (this._shadeCache.size > 400) this._shadeCache.clear();
      this._shadeCache.set(key, out);
      return out;
    }

    /**
     * Tapered, outlined and cylindrically shaded limb through 2-3 joints.
     * pts: [[x,y],[x,y],...]  widths: one width per point (tapers between joints)
     */
    _limb(ctx, pts, widths, color, flash, outline, material = 'cloth') {
      if (global.ShadowCharacters) {
        global.ShadowCharacters.drawLimb(ctx, pts, widths, color, flash, material);
        return;
      }
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.strokeStyle = flash ? '#ffffff' : color;
        ctx.lineWidth = (widths[i] + widths[i + 1]) * 0.5;
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }
      ctx.restore();
    }

    _softShadow(ctx, scale) {
      const rKey = Math.round(20 * scale);
      const g = this.getCachedGrad(`shadow_${rKey}`, () => {
        const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, rKey);
        grad.addColorStop(0, 'rgba(0,0,0,0.58)');
        grad.addColorStop(0.6, 'rgba(0,0,0,0.26)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        return grad;
      });
      ctx.save();
      ctx.scale(1, 0.24);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rKey, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawArticulatedShinobi(ctx, opts) {
      const {
        cx, bottom, facing, color, rimColor, dynRim, speedRatio, runPhase, onGround,
        vy, crouching, sliding, spinAngle, landSquash, slashTimer, comboStep,
        throwTimer, windupRatio, hatType, hasWings, hasShieldGuard, scale = 1,
        flash = false, bowAim = false, time = 0, abilityId = null, abilityCastTimer = 0,
        onWall = 0, enemyType = null, kamehamehaTimer = 0, characterId = 'ninja',
        squashX = 1, squashY = 1, hurtRatio = 0, isGhost = false
      } = opts;

      const breath = onGround && speedRatio < 0.08 && !crouching && !sliding ? Math.sin(time * 3.4) * 1.2 : 0;

      ctx.save();
      ctx.translate(cx, bottom);
      if (onGround && !isGhost) {
        this._softShadow(ctx, scale);
      }
      // Subtle silhouette separation halo behind player fighters so dark suits always pop
      if (!enemyType && !isGhost && !flash && this.pipeline) {
        const spr = this.pipeline.atlas.getGlowSprite(rimColor);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.24;
        ctx.drawImage(spr, -34 * scale, -64 * scale, 68 * scale, 68 * scale);
        ctx.restore();
      }
      ctx.scale(facing * scale * squashX, scale * squashY);

      if (spinAngle) {
        ctx.translate(0, -26);
        ctx.rotate(spinAngle);
        ctx.translate(0, 26);
      }

      // Dedicated Mechanical Chassis for Arc Cyber-Drone
      if (enemyType === 'drone') {
        const hover = Math.sin(time * 7 + runPhase) * 3.5;
        ctx.translate(0, -24 + hover);
        ctx.rotate(speedRatio * 0.18);

        // Dual Articulated Thruster Wings
        const flap = Math.sin(time * 22) * 5;
        ctx.fillStyle = flash ? '#fff' : '#0f172a';
        ctx.strokeStyle = flash ? '#fff' : rimColor;
        ctx.lineWidth = 1.6;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * 8, -4);
          ctx.lineTo(s * 24, -14 + flap * 0.5);
          ctx.lineTo(s * 20, 4 + flap * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Armored Sphere Core
        const coreGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16);
        coreGrad.addColorStop(0, flash ? '#fff' : '#334155');
        coreGrad.addColorStop(1, flash ? '#fff' : '#090d16');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing Cyclops Optic Eye
        ctx.fillStyle = flash ? '#fff' : (windupRatio > 0 ? '#fde047' : rimColor);
        ctx.beginPath();
        ctx.ellipse(6, -1, 5.5, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(7.5, -1.5, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Crackling Arc Emitter Underneath
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-4, 13);
        ctx.lineTo(0, 20 + Math.sin(time * 32) * 3);
        ctx.lineTo(4, 13);
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Dynamic martial posture: lean into sprints, crouch on landings/slides, twist on combo, recoil on hurt
      const crouchFactor = sliding ? 0.56 : (crouching ? 0.68 : (1 - landSquash * 0.16));
      const slashLean = slashTimer > 0 ? (slashTimer > 0.12 ? -0.14 : (comboStep === 3 ? 0.36 : 0.22)) : 0;
      const hurtLean = hurtRatio > 0 ? -0.32 * hurtRatio : 0;
      const wallLean = (!onGround && onWall !== 0) ? -0.14 : 0;
      const lean = (sliding ? 0.48 : (crouching ? 0.25 : speedRatio * 0.25 + slashLean + (windupRatio > 0 ? -0.16 : 0))) + hurtLean + wallLean;
      ctx.scale(1, crouchFactor);
      ctx.rotate(lean);

      const charId = enemyType ? 'ninja' : (characterId || 'ninja');
      const charStyles = {
        goku: { torso: '#f97316', torsoShade: '#c2410c', trim: '#1d4ed8', thigh: '#ea580c', shin: '#1e3a8a', boot: '#1e40af', arm: '#fdba74', head: '#fed7aa' },
        doraemon: { torso: '#0ea5e9', torsoShade: '#0284c7', trim: '#0f172a', thigh: '#0284c7', shin: '#0ea5e9', boot: '#ffffff', arm: '#0ea5e9', head: '#0ea5e9' },
        oggy: { torso: '#3b82f6', torsoShade: '#1d4ed8', trim: '#0f172a', thigh: '#2563eb', shin: '#3b82f6', boot: '#ffffff', arm: '#3b82f6', head: '#3b82f6' },
        shinchan: { torso: '#ef4444', torsoShade: '#b91c1c', trim: '#0f172a', thigh: '#facc15', shin: '#fed7aa', boot: '#facc15', arm: '#fed7aa', head: '#fed7aa' },
        chhota_bheem: { torso: '#e08e45', torsoShade: '#b45309', trim: '#fbbf24', thigh: '#ea580c', shin: '#d97706', boot: '#92400e', arm: '#e08e45', head: '#e08e45' },
        beerus: { torso: '#9333ea', torsoShade: '#6b21a8', trim: '#facc15', thigh: '#1e1b4b', shin: '#312e81', boot: '#facc15', arm: '#9333ea', head: '#9333ea' },
        naruto: { torso: '#f97316', torsoShade: '#c2410c', trim: '#18181b', thigh: '#ea580c', shin: '#18181b', boot: '#0f172a', arm: '#f97316', head: '#fed7aa' },
        gojo: { torso: '#111827', torsoShade: '#030712', trim: '#38bdf8', thigh: '#1f2937', shin: '#111827', boot: '#09090b', arm: '#111827', head: '#fde8d7' },
        tanjiro: { torso: '#10b981', torsoShade: '#064e3b', trim: '#090d16', thigh: '#1e293b', shin: '#f8fafc', boot: '#1e293b', arm: '#0f172a', head: '#fed7aa' },
        sukuna: { torso: '#f1f5f9', torsoShade: '#cbd5e1', trim: '#e11d48', thigh: '#0f172a', shin: '#18181b', boot: '#09090b', arm: '#fed7aa', head: '#fed7aa' },
        luffy: { torso: '#dc2626', torsoShade: '#991b1b', trim: '#facc15', thigh: '#1d4ed8', shin: '#fed7aa', boot: '#92400e', arm: '#fed7aa', head: '#fed7aa' }
      };
      const enemyStyles = {
        cursed_spirit: { torso: '#1e1035', torsoShade: '#090414', trim: '#a855f7', thigh: '#140b24', shin: '#2e1065', boot: '#090414', arm: '#1e1035', head: '#f8fafc' },
        demon_brute: { torso: '#991b1b', torsoShade: '#450a0a', trim: '#f59e0b', thigh: '#18181b', shin: '#27272a', boot: '#09090b', arm: '#b91c1c', head: '#b91c1c' },
        anbu_captain: { torso: '#334155', torsoShade: '#0f172a', trim: '#e2e8f0', thigh: '#1e293b', shin: '#0f172a', boot: '#020617', arm: '#1e293b', head: '#0f172a' },
        blood_kunoichi: { torso: '#881337', torsoShade: '#4c0519', trim: '#fb7185', thigh: '#1f2937', shin: '#881337', boot: '#09090b', arm: '#4c0519', head: '#fed7aa' },
        pyro_alchemist: { torso: '#7c2d12', torsoShade: '#431407', trim: '#fb923c', thigh: '#292524', shin: '#44403c', boot: '#1c1917', arm: '#7c2d12', head: '#292524' },
        frost_valkyrie: { torso: '#0e7490', torsoShade: '#083344', trim: '#a5f3fc', thigh: '#164e63', shin: '#e2e8f0', boot: '#cffafe', arm: '#155e75', head: '#e0f2fe' },
        cyber_ronin: { torso: '#1e293b', torsoShade: '#020617', trim: '#22d3ee', thigh: '#0f172a', shin: '#334155', boot: '#020617', arm: '#334155', head: '#0f172a' },
        plague_doctor: { torso: '#14532d', torsoShade: '#052e16', trim: '#4ade80', thigh: '#0f172a', shin: '#1e293b', boot: '#020617', arm: '#14532d', head: '#1e293b' },
        thunder_monk: { torso: '#312e81', torsoShade: '#1e1b4b', trim: '#fde047', thigh: '#1e1b4b', shin: '#f8fafc', boot: '#78350f', arm: '#fdba74', head: '#fed7aa' },
        abyss_reaper: { torso: '#042f2e', torsoShade: '#020617', trim: '#2dd4bf', thigh: '#042f2e', shin: '#0f172a', boot: '#020617', arm: '#0f172a', head: '#0f172a' }
      };
      const cs = charStyles[charId] || (enemyType ? enemyStyles[enemyType] : null) || null;
      const fill = flash ? '#ffffff' : (cs ? cs.torso : color);
      const stroke = flash ? '#ffffff' : (cs ? cs.trim : rimColor);
      const armorDark = flash ? '#ffffff' : (cs ? cs.shin : '#161b2e');

      // Ability Cast Chakra Aura & Runic Ring
      if (abilityCastTimer > 0 && !flash) {
        ctx.save();
        const castAlpha = Math.min(1, abilityCastTimer / 0.5);
        ctx.globalAlpha = castAlpha * 0.72;
        const auraColors = {
          celestial_dragon: '#fb7185',
          frost_aegis: '#67e8f9',
          thunder_step: '#facc15',
          spirit_bloom: '#4ade80',
          void_nova: '#c084fc',
          kamehameha: '#38bdf8',
          rasengan: '#38bdf8',
          hollow_purple: '#c084fc',
          hinokami_kagura: '#fb923c',
          malevolent_shrine: '#e11d48',
          thunderclap_flash: '#fde047'
        };
        const aCol = auraColors[abilityId] || rimColor;
        ctx.strokeStyle = aCol;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, -26, 24 + Math.sin(time * 24) * 3, 34, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 3; k++) {
          const ang = time * 12 + (k * Math.PI * 2) / 3;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * 22, -26 + Math.sin(ang) * 14, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Boss / Warlord / Reaper / Alchemist Billowing Capes & Ribbons
      if (enemyType === 'shogun' || enemyType === 'eclipseLord' || enemyType === 'abyss_reaper' || enemyType === 'plague_doctor' || enemyType === 'pyro_alchemist' || enemyType === 'anbu_captain') {
        ctx.save();
        const wave = Math.sin(time * 6 + runPhase) * 5;
        ctx.fillStyle = flash ? '#fff' : (enemyType === 'eclipseLord' ? '#2e1065' : (enemyType === 'abyss_reaper' ? '#042f2e' : (enemyType === 'plague_doctor' ? '#052e16' : (enemyType === 'pyro_alchemist' ? '#431407' : (enemyType === 'anbu_captain' ? '#1e293b' : '#450a0a')))));
        ctx.strokeStyle = (enemyType === 'shogun' || enemyType === 'eclipseLord') ? '#f5c451' : stroke;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-5, -39);
        ctx.quadraticCurveTo(-22, -21 + wave, -28 - speedRatio * 10, -2 + wave);
        ctx.lineTo(-9, -6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Raijin Floating Taiko Thunder Drum Ring for Thunder Monk
      if (enemyType === 'thunder_monk' && !flash) {
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-4, -36 + breath, 22, Math.PI * 0.65, Math.PI * 2.15);
        ctx.stroke();
        for (let d = 0; d < 4; d++) {
          const ang = Math.PI * 0.8 + d * 0.42 + Math.sin(time * 3) * 0.05;
          const dx = -4 + Math.cos(ang) * 22;
          const dy = -36 + breath + Math.sin(ang) * 22;
          ctx.fillStyle = '#78350f';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Articulated Multi-Feather / Crystalline Wings
      if (hasWings) {
        const flap = Math.sin(runPhase * 2.4 + time * 8) * 10;
        const isValkyrie = enemyType === 'frost_valkyrie';
        ctx.save();
        ctx.fillStyle = flash ? '#fff' : (isValkyrie ? 'rgba(165, 243, 252, 0.72)' : '#1e1b4b');
        ctx.strokeStyle = isValkyrie ? '#e0f2fe' : rimColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-4, -34);
        ctx.quadraticCurveTo(-28, -56 + flap, -35, -34 + flap);
        ctx.lineTo(-27, -27 + flap * 0.7);
        ctx.lineTo(-31, -22 + flap * 0.4);
        ctx.lineTo(-10, -21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-8, -31); ctx.lineTo(-27, -33 + flap * 0.7);
        ctx.moveTo(-8, -27); ctx.lineTo(-23, -24 + flap * 0.45);
        ctx.stroke();
        ctx.restore();
      }

      // Legs (Spectral Floating Cloak for Shade / Cursed Spirit / Abyss Reaper vs Articulated 2-Segment Legs)
      if (enemyType === 'shade' || enemyType === 'cursed_spirit' || enemyType === 'abyss_reaper') {
        ctx.save();
        const drift = Math.sin(time * 8 + runPhase) * 4;
        ctx.fillStyle = flash ? '#fff' : (enemyType === 'cursed_spirit' ? '#1e1035' : (enemyType === 'abyss_reaper' ? '#042f2e' : fill));
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-9, -23);
        ctx.lineTo(9, -23);
        ctx.lineTo(12 + drift * 0.5, -2);
        ctx.lineTo(3, -8);
        ctx.lineTo(-2, -1);
        ctx.lineTo(-12 - drift * 0.5, -6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        const heavyBody = enemyType === 'warden' || enemyType === 'demon_brute';
        const drawLeg = (hipX, phaseOffset, dark) => {
          const s = onGround ? Math.sin(runPhase + phaseOffset) * speedRatio : (phaseOffset === 0 ? 0.52 : -0.42);
          const kneeX = hipX + s * 11 + (crouching ? 6 : 2);
          const kneeY = -12 - Math.max(0, s) * 3.5;
          const footX = hipX + s * 15 - (s < 0 ? 4 : 0);
          const footY = onGround ? -1.5 : -3.5 - Math.max(0, -s) * 4;

          const thighCol = dark ? this._shade(cs ? cs.torsoShade : '#05060b', 0.04) : (cs ? cs.thigh : fill);
          const shinCol = dark ? (cs ? cs.shin : '#080b14') : armorDark;
          const wHip = heavyBody ? 8.6 : 7.2, wKnee = heavyBody ? 7 : 5.8, wAnkle = heavyBody ? 5.6 : 4.4;
          // thigh then shin; knee drawn once so the joint is seamless
          this._limb(ctx, [[hipX, -22], [kneeX, kneeY]], [wHip, wKnee], thighCol, flash);
          this._limb(ctx, [[kneeX, kneeY], [footX, footY + 0.6]], [wKnee, wAnkle], shinCol, flash);

          // Batched cloth leg wraps (single path instead of 4 separate strokes per leg)
          if (!flash && !opts.isGhost && (charId === 'ninja' || enemyType) && enemyType !== 'frost_valkyrie') {
            ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.2)';
            ctx.lineWidth = 0.9;
            ctx.lineCap = 'round';
            const hw = (wKnee + wAnkle) * 0.25;
            ctx.beginPath();
            for (let k = 0; k < 4; k++) {
              const t = 0.28 + k * 0.17;
              const qx = kneeX + (footX - kneeX) * t, qy = kneeY + (footY - kneeY) * t;
              ctx.moveTo(qx - hw, qy - 0.9);
              ctx.lineTo(qx + hw, qy + 0.9);
            }
            ctx.stroke();
          }
          // Knee guard / shin highlight
          if (!dark && !flash && !opts.isGhost) {
            ctx.strokeStyle = stroke;
            ctx.globalAlpha = 0.8;
            ctx.lineWidth = 1.1;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(kneeX + 1.6, kneeY + 1.6);
            ctx.lineTo(footX + 1.4, footY - 2.4);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // Boot / shoe with sole, toe cap and ankle cuff
          const bootCol = flash ? '#ffffff' : (dark ? (cs ? cs.boot : '#05060b') : (cs ? cs.boot : fill));
          ctx.save();
          ctx.translate(footX, footY);
          ctx.rotate(onGround ? 0 : (phaseOffset === 0 ? 0.35 : -0.15));
          ctx.fillStyle = bootCol;
          ctx.strokeStyle = flash ? '#ffffff' : 'rgba(4,6,14,0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-3.2, -2.6);
          ctx.quadraticCurveTo(0, -3.4, 3.2, -2.2);
          ctx.quadraticCurveTo(7.6, -1.4, 7.4, 1.1);
          ctx.lineTo(-3.4, 1.5);
          ctx.quadraticCurveTo(-4.6, -0.5, -3.2, -2.6);
          ctx.closePath();
          ctx.fill();
          if (!flash) {
            ctx.stroke();
            ctx.fillStyle = 'rgba(0,0,0,0.38)';
            ctx.fillRect(-3.4, 0.2, 10.8, 1.3);
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.beginPath();
            ctx.ellipse(3.4, -1.7, 2.6, 0.8, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        };

        drawLeg(-3, Math.PI, true);
        drawLeg(3, 0, false);
        // Pelvis block so thighs always attach to the torso, whatever the stride
        ctx.save();
        ctx.fillStyle = flash ? '#ffffff' : (cs ? cs.thigh : fill);
        ctx.beginPath();
        ctx.moveTo(-(heavyBody ? 8.4 : 6.8), -26);
        ctx.quadraticCurveTo(0, -18.2, (heavyBody ? 8.4 : 6.8), -26);
        ctx.closePath();
        ctx.fill();
        if (!flash) {
          ctx.strokeStyle = 'rgba(4,6,14,0.45)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Swaying Cat Tail for Oggy & Beerus
      if ((charId === 'oggy' || charId === 'beerus') && !flash) {
        ctx.save();
        ctx.strokeStyle = charId === 'oggy' ? '#2563eb' : '#9333ea';
        ctx.lineWidth = charId === 'beerus' ? 2.6 : 3.5;
        ctx.lineCap = 'round';
        const tailSway = Math.sin(time * 7 + runPhase) * 6;
        ctx.beginPath();
        ctx.moveTo(-6, -24);
        ctx.quadraticCurveTo(-19, -29 + tailSway, -25, -17 + tailSway);
        ctx.stroke();
        ctx.restore();
      }

      // Back Arm + White Mitts for Doraemon/Oggy
      const armSwing = Math.sin(runPhase) * speedRatio * 11;
      const armW = enemyType === 'warden' ? 1.2 : 1;
      const backElbowX = -8 - armSwing * 0.35;
      const backHandX = slashTimer > 0 ? -12 : (-10 - armSwing * 0.65);
      this._limb(ctx, [[-4, -36 + breath], [backElbowX, -29 + breath], [backHandX, -23 + breath]], [5.6 * armW, 4.8 * armW, 4 * armW], this._shade(cs ? cs.arm : '#070910', flash ? 0 : -0.1), flash);
      if (!flash && !(charId === 'doraemon' || charId === 'oggy')) {
        ctx.fillStyle = this._shade(cs ? cs.head : '#fed7aa', -0.18);
        ctx.beginPath();
        ctx.arc(backHandX, -23 + breath, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if ((charId === 'doraemon' || charId === 'oggy') && !flash) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(backHandX, -23 + breath, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Waist Sash / Belt Ties / Ribbons
      if (charId === 'ninja' || charId === 'goku' || charId === 'beerus' || charId === 'sukuna' || charId === 'luffy' || enemyType === 'blood_kunoichi') {
        ctx.fillStyle = charId === 'goku' ? '#1d4ed8' : (charId === 'luffy' ? '#facc15' : stroke);
        ctx.beginPath();
        ctx.moveTo(-6, -23);
        ctx.lineTo(-15 - speedRatio * 6, -11 + Math.sin(time * 9 + runPhase) * 2);
        ctx.lineTo(-8 - speedRatio * 4, -10 + Math.sin(time * 9 + runPhase) * 2);
        ctx.closePath();
        ctx.fill();
      }

      // Neck & Collar Connection for clean realistic proportions
      if (!flash) {
        ctx.fillStyle = cs ? cs.head : fill;
        ctx.fillRect(-2.5, -41 + breath, 5, 4);
      }

      // Shaded Torso Silhouette
      ctx.fillStyle = flash ? '#cbd5e1' : fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;

      if (charId === 'doraemon') {
        ctx.beginPath();
        ctx.roundRect(-10.5, -39 + breath, 21, 19.5, 8.5);
        ctx.fill();
        ctx.stroke();
        // White Belly + 4D Pocket
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(2.5, -29 + breath, 7.5, 7.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(2.5, -29 + breath, 4.8, 0, Math.PI);
        ctx.closePath();
        ctx.stroke();
        // Red Collar + 3D Golden Bell
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-9.5, -40 + breath, 19, 3.2);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(5, -37 + breath, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const heavyTorso = enemyType === 'warden' || enemyType === 'demon_brute';
        const bossTorso = enemyType === 'shogun' || enemyType === 'eclipseLord' || enemyType === 'abyss_reaper';
        const topW = heavyTorso ? 13 : (bossTorso ? 11.8 : 10.2);
        const botW = heavyTorso ? 9.5 : 7.2;
        const torsoPath = () => {
          ctx.beginPath();
          ctx.moveTo(-topW + 2.4, -39.4 + breath);
          ctx.quadraticCurveTo(0, -40.6 + breath, topW - 2.4, -39.4 + breath);
          ctx.quadraticCurveTo(topW + 0.6, -38.6 + breath, topW - 0.4, -35 + breath);
          ctx.quadraticCurveTo(botW + 1.8, -28, botW, -21);
          ctx.quadraticCurveTo(0, -19.6, -botW, -21);
          ctx.quadraticCurveTo(-botW - 1.8, -28, -topW + 0.4, -35 + breath);
          ctx.quadraticCurveTo(-topW - 0.6, -38.6 + breath, -topW + 2.4, -39.4 + breath);
          ctx.closePath();
        };
        if (!flash) {
          ctx.fillStyle = this.getCachedGrad(`torso_${fill}_${topW}`, () => {
            const tg = ctx.createLinearGradient(-topW, 0, topW, 0);
            tg.addColorStop(0, this._shade(fill, 0.16));
            tg.addColorStop(0.55, fill);
            tg.addColorStop(1, this._shade(fill, -0.34));
            return tg;
          });
        }
        torsoPath();
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = flash ? '#ffffff' : 'rgba(4,6,14,0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (!flash && !opts.isGhost) {
          // Soft sheen on lit chest without per-frame ctx.clip() or gradient allocation
          ctx.fillStyle = this.getCachedGrad('torso_sheen', () => {
            const sheen = ctx.createLinearGradient(0, -40, 0, -21);
            sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
            sheen.addColorStop(0.45, 'rgba(255,255,255,0.04)');
            sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
            return sheen;
          });
          ctx.fill();
          // Batched fabric folds: soft dark creases + lit ridge beside each
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(0,0,0,0.20)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (const fx of [-5.2, 0.4, 5.6]) {
            const bend = Math.sin(runPhase * 1.0 + fx) * speedRatio * 1.6;
            ctx.moveTo(fx, -36.5 + breath);
            ctx.quadraticCurveTo(fx + 1.6 + bend, -29.5, fx - 0.8, -22.4);
          }
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.09)';
          ctx.beginPath();
          for (const fx of [-5.2, 0.4, 5.6]) {
            const bend = Math.sin(runPhase * 1.0 + fx) * speedRatio * 1.6;
            ctx.moveTo(fx + 1.2, -36 + breath);
            ctx.quadraticCurveTo(fx + 2.8 + bend, -29.5, fx + 0.4, -22.6);
          }
          ctx.stroke();
          ctx.strokeStyle = stroke;
          ctx.globalAlpha = 0.7;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(topW - 0.6, -37.5 + breath);
          ctx.quadraticCurveTo(botW + 1.6, -28, botW + 0.2, -21.6);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Character & Enemy Specific Torso Armor / Outfit Details
      if (!flash) {
        if (charId === 'oggy') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(3.5, -30 + breath, 5.2, 7.8, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (charId === 'beerus') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(-10, -39 + breath); ctx.lineTo(10, -39 + breath);
          ctx.lineTo(5.5, -32 + breath); ctx.lineTo(-5.5, -32 + breath);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(-5, -37.5 + breath, 10, 2);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(0, -35 + breath, 3, 2.5);
        } else if (charId === 'chhota_bheem') {
          ctx.strokeStyle = 'rgba(120, 53, 15, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-4, -34 + breath); ctx.lineTo(5, -34 + breath);
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-10.5, -38 + breath, 4.5, 2.8);
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(-7.5, -26, 15, 5.5);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(-7.5, -26, 15, 1.5);
        } else if (charId === 'goku') {
          ctx.fillStyle = '#1e3a8a';
          ctx.beginPath();
          ctx.moveTo(-4.5, -39 + breath); ctx.lineTo(1, -29 + breath); ctx.lineTo(5.5, -39 + breath);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#1d4ed8';
          ctx.fillRect(-7.5, -25.5, 15, 3.8);
        } else if (charId === 'naruto') {
          // Black shoulder chest trim + white collar + red Uzumaki spiral
          ctx.fillStyle = '#18181b';
          ctx.fillRect(-10, -39 + breath, 20, 6);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-4, -40 + breath, 8, 2.2);
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(-5, -33 + breath, 2.6, 0, Math.PI * 1.75);
          ctx.stroke();
        } else if (charId === 'gojo') {
          // High dark collar & gold button
          ctx.fillStyle = '#09090b';
          ctx.fillRect(-6, -42 + breath, 12, 5);
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(3.5, -36 + breath, 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (charId === 'tanjiro') {
          // Emerald & Black Checkered Haori Pattern + White Belt
          ctx.fillStyle = '#090d16';
          ctx.fillRect(-9.5, -39 + breath, 5, 5);
          ctx.fillRect(0.5, -39 + breath, 5, 5);
          ctx.fillRect(-4.5, -34 + breath, 5, 5);
          ctx.fillRect(5, -34 + breath, 4, 5);
          ctx.fillRect(-8, -29 + breath, 5, 5);
          ctx.fillRect(1, -29 + breath, 5, 5);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-7.5, -25, 15, 2.8);
        } else if (charId === 'sukuna') {
          // Crimson kimono lapel & black cursed wrist/chest bands + obi
          ctx.strokeStyle = '#9f1239';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-4, -39 + breath); ctx.lineTo(1, -28 + breath); ctx.lineTo(6, -39 + breath);
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-8, -26, 16, 5);
        } else if (charId === 'luffy') {
          // Open red vest revealing skin & chest X scar + gold sash
          ctx.fillStyle = '#fed7aa';
          ctx.fillRect(-3.2, -39 + breath, 7.5, 13);
          ctx.strokeStyle = '#7f1d1d';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-1.5, -36 + breath); ctx.lineTo(3, -31 + breath);
          ctx.moveTo(3, -36 + breath); ctx.lineTo(-1.5, -31 + breath);
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-7.5, -25.5, 15, 4);
        } else if (charId === 'shinchan') {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-7.2, -24.5, 14.4, 4);
        } else if (charId === 'ninja') {
          if (enemyType === 'samurai' || enemyType === 'warden' || enemyType === 'shogun' || enemyType === 'eclipseLord' || enemyType === 'cyber_ronin') {
            ctx.strokeStyle = enemyType === 'shogun' || enemyType === 'eclipseLord' ? '#f5c451' : stroke;
            ctx.lineWidth = 1.4;
            for (let py = -35; py <= -26; py += 4.5) {
              ctx.beginPath();
              ctx.moveTo(-8, py + breath); ctx.lineTo(8, py + breath);
              ctx.stroke();
            }
            if (enemyType === 'cyber_ronin') {
              ctx.fillStyle = '#22d3ee';
              ctx.beginPath();
              ctx.arc(3, -32 + breath, 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (enemyType === 'demon_brute') {
            // Braided white shimenawa rope sash & fierce oni pec plate
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(-9, -26); ctx.lineTo(9, -26);
            ctx.stroke();
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(-2, -28, 4, 4);
          } else if (enemyType === 'anbu_captain') {
            // Tactical Anbu Grey Flak Vest plates
            ctx.fillStyle = '#475569';
            ctx.fillRect(-8, -38 + breath, 16, 10);
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.1;
            ctx.strokeRect(-8, -38 + breath, 16, 10);
          } else if (enemyType === 'plague_doctor') {
            // Glowing toxic vial belt
            ctx.fillStyle = '#4ade80';
            ctx.fillRect(-5, -26, 3, 5);
            ctx.fillRect(0, -26, 3, 5);
            ctx.fillRect(5, -26, 3, 5);
          } else if (enemyType === 'pyro_alchemist') {
            // Back furnace canister glow
            ctx.fillStyle = '#f97316';
            ctx.fillRect(-13, -37 + breath, 4, 11);
            ctx.fillStyle = '#fde047';
            ctx.fillRect(-12, -34 + breath, 2, 5);
          } else if (enemyType === 'thunder_monk') {
            // Prayer bead necklace
            ctx.fillStyle = '#f59e0b';
            for (let b = -5; b <= 6; b += 3) {
              ctx.beginPath();
              ctx.arc(b, -36 + breath + Math.abs(b) * 0.4, 1.8, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (enemyType === 'onmyoji') {
            ctx.fillStyle = '#f5f3ff';
            ctx.fillRect(0, -36 + breath, 4, 9);
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 1.3;
            ctx.strokeRect(0, -36 + breath, 4, 9);
          } else {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-4, -39 + breath);
            ctx.lineTo(1, -29 + breath);
            ctx.lineTo(5, -39 + breath);
            ctx.stroke();
          }
        }
      }

      // Shoulder Pauldrons (Sode)
      if (charId === 'ninja' && enemyType !== 'onmyoji' && enemyType !== 'cursed_spirit' && enemyType !== 'plague_doctor') {
        ctx.fillStyle = armorDark;
        ctx.strokeStyle = (enemyType === 'shogun' || enemyType === 'eclipseLord') ? '#f5c451' : stroke;
        ctx.lineWidth = 1.4;
        const pW = (enemyType === 'warden' || enemyType === 'demon_brute') ? 10 : 7.5;
        ctx.beginPath();
        ctx.roundRect(-12, -41 + breath, pW, 6.2, 2.2);
        ctx.fill();
        ctx.stroke();
      }

      // Belt / Obi Sash
      if (charId !== 'doraemon' && charId !== 'shinchan' && charId !== 'goku' && charId !== 'luffy' && charId !== 'tanjiro' && charId !== 'sukuna') {
        ctx.fillStyle = stroke;
        ctx.fillRect(-7.5, -25, 15, 3.2);
      }

      // Head + Sculpted Facial Features (cached gradients in breath-translated frame)
      const headR = charId === 'doraemon' ? 11 : (charId === 'shinchan' ? 9.8 : 9.2);
      const headBase = cs ? cs.head : fill;
      ctx.save();
      ctx.translate(0, breath);
      if (flash) ctx.fillStyle = '#cbd5e1';
      else {
        ctx.fillStyle = this.getCachedGrad(`head_${headBase}_${headR}`, () => {
          const hg = ctx.createRadialGradient(-1.6, -48.6, 1.2, 1, -46, headR * 1.08);
          hg.addColorStop(0, this._shade(headBase, 0.22));
          hg.addColorStop(0.6, headBase);
          hg.addColorStop(1, this._shade(headBase, -0.3));
          return hg;
        });
      }
      ctx.strokeStyle = flash ? '#e2e8f0' : 'rgba(4,6,14,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(1, -46, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!flash && !opts.isGhost) {
        // faint rim light on the facing edge keeps the head readable against dark worlds
        ctx.strokeStyle = stroke;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(1, -46, headR - 0.4, -0.9, 0.9);
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (['goku', 'shinchan', 'chhota_bheem', 'naruto', 'gojo', 'tanjiro', 'sukuna', 'luffy'].includes(charId) || enemyType === 'thunder_monk' || enemyType === 'blood_kunoichi') {
          ctx.fillStyle = this._shade(headBase, -0.1);
          ctx.strokeStyle = 'rgba(4,6,14,0.4)'; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.ellipse(-6.6, -45, 2.1, 3, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = this._shade(headBase, -0.32);
          ctx.beginPath(); ctx.ellipse(-6.4, -44.6, 0.8, 1.6, 0.15, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = this.getCachedGrad('jaw_shadow', () => {
            const jg = ctx.createLinearGradient(0, -41, 0, -37);
            jg.addColorStop(0, 'rgba(0,0,0,0)'); jg.addColorStop(1, 'rgba(0,0,0,0.22)');
            return jg;
          });
          ctx.beginPath(); ctx.arc(1, -46, headR - 0.2, 0.25, Math.PI - 0.25); ctx.fill();
        }
      }
      ctx.restore();

      if (charId === 'ninja' && !enemyType) {
        if (!hatType || hatType === 'none') {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(-8, -49 + breath);
          ctx.lineTo(9, -49 + breath);
          ctx.stroke();
          const tailWave = Math.sin(time * 11 + runPhase) * 3;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-8, -49 + breath);
          ctx.quadraticCurveTo(-16, -51 + tailWave, -22 - speedRatio * 6, -47 + tailWave);
          ctx.stroke();
        }
        ctx.fillStyle = flash ? '#fff' : stroke;
        ctx.save();
        ctx.translate(5, -47 + breath);
        if (slashTimer > 0 || windupRatio > 0) ctx.rotate(-0.18);
        ctx.fillRect(-2, -1.3, 6, 2.5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(1, -0.8, 2.2, 1.4);
        if (!flash) {
          ctx.fillStyle = '#05060a';
          ctx.beginPath(); ctx.ellipse(2.1, -0.1, 0.95, 1.05, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(1.8, -0.5, 0.4, 0, Math.PI * 2); ctx.fill();
          // furrowed brow above the eye
          ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.moveTo(-2, -2.6); ctx.lineTo(4.4, -1.9); ctx.stroke();
        }
        ctx.restore();
      } else if (enemyType && !flash) {
        // Specialized Villain Face & Mask Models
        if (enemyType === 'cursed_spirit') {
          // Pale Jagged Curse Skull Mask with 3 glowing purple eyes
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.ellipse(2.5, -46 + breath, 8.5, 9.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(2, -49 + breath, 3.5, 2.5);
          ctx.fillRect(6, -46 + breath, 3.5, 2.5);
          ctx.fillRect(2, -44 + breath, 3.5, 2.5);
        } else if (enemyType === 'demon_brute') {
          // Curved Ivory Oni Horns & Glowing Yellow Eyes
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.moveTo(-2, -53 + breath); ctx.lineTo(-9, -66 + breath); ctx.lineTo(2, -55 + breath);
          ctx.moveTo(4, -53 + breath); ctx.lineTo(12, -65 + breath); ctx.lineTo(8, -51 + breath);
          ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.fillRect(4, -47 + breath, 5, 2.5);
        } else if (enemyType === 'anbu_captain') {
          // Porcelain White Fox Anbu Mask with Crimson Markings
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(3.5, -46 + breath, 7.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(6, -45 + breath, 3, 1.8);
          ctx.fillRect(1, -51 + breath, 4, 1.5);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(4.5, -48 + breath, 3.5, 1.8);
        } else if (enemyType === 'plague_doctor') {
          // Leather Beak Mask + Wide Brim Hat + Glowing Toxic Eyes
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.moveTo(6, -48 + breath);
          ctx.lineTo(18, -44 + breath);
          ctx.lineTo(6, -42 + breath);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.arc(6.5, -48 + breath, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#020617';
          ctx.fillRect(-12, -53 + breath, 26, 3);
          ctx.fillRect(-6, -60 + breath, 14, 8);
        } else if (enemyType === 'cyber_ronin') {
          // Glowing Cyan Cybernetic Helmet Visor
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(2, -48.5 + breath, 9, 3.2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(6, -48 + breath, 4, 1.8);
        } else if (enemyType === 'pyro_alchemist') {
          // Brass Burner Goggles + Hood
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(5.5, -47 + breath, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(6, -47 + breath, 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (enemyType === 'frost_valkyrie') {
          // Silver Frost Tiara + Glowing Cyan Eyes
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.moveTo(-4, -53 + breath); ctx.lineTo(0, -64 + breath); ctx.lineTo(4, -55 + breath); ctx.lineTo(8, -62 + breath); ctx.lineTo(9, -52 + breath);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(4.5, -47 + breath, 4.5, 2.2);
        } else if (enemyType === 'abyss_reaper') {
          // Spectral Hood + Hollow Skull Half-Mask
          ctx.fillStyle = '#f1f5f9';
          ctx.fillRect(3, -45 + breath, 7, 5);
          ctx.fillStyle = '#2dd4bf';
          ctx.fillRect(4.5, -48.5 + breath, 4.5, 2.2);
        } else {
          ctx.fillStyle = stroke;
          ctx.fillRect(3, -48 + breath, 6, 2.5);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(6, -47.5 + breath, 2.2, 1.4);
        }
      } else if (charId === 'naruto' && !flash) {
        // Leaf Headband Plate + Golden Spiky Hair + Whiskers + Cyan Eyes
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-8, -50 + breath); ctx.lineTo(-14, -56 + breath); ctx.lineTo(-6, -56 + breath);
        ctx.lineTo(-9, -64 + breath); ctx.lineTo(-1, -57 + breath); ctx.lineTo(4, -65 + breath);
        ctx.lineTo(7, -56 + breath); ctx.lineTo(13, -59 + breath); ctx.lineTo(9, -50 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(-8, -52 + breath, 18, 3.5);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(1, -52 + breath, 8, 3.5);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(4.5, -47 + breath, 4.2, 2.2);
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(2, -43.5 + breath); ctx.lineTo(6, -43.5 + breath);
        ctx.moveTo(2, -41.5 + breath); ctx.lineTo(6, -41.5 + breath);
        ctx.stroke();
      } else if (charId === 'gojo' && !flash) {
        // Spiky Snow-White Hair + Sleek Black Blindfold
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(-8, -50 + breath); ctx.lineTo(-12, -59 + breath); ctx.lineTo(-4, -57 + breath);
        ctx.lineTo(0, -67 + breath); ctx.lineTo(5, -58 + breath); ctx.lineTo(12, -62 + breath);
        ctx.lineTo(9, -50 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-7.5, -50.5 + breath, 17, 5);
        if (abilityCastTimer > 0) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(4.5, -49 + breath, 4, 2);
        }
      } else if (charId === 'tanjiro' && !flash) {
        // Burgundy Spiky Hair + Forehead Mark + Hanafuda Earring
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.moveTo(-8, -49 + breath); ctx.lineTo(-13, -56 + breath); ctx.lineTo(-5, -57 + breath);
        ctx.lineTo(-1, -63 + breath); ctx.lineTo(4, -57 + breath); ctx.lineTo(11, -58 + breath);
        ctx.lineTo(8, -49 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(4, -51 + breath, 3, 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-1, -43 + breath, 2.5, 4.5);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-0.5, -42 + breath, 1.5, 1.5);
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(4.5, -47 + breath, 4, 2.2);
      } else if (charId === 'sukuna' && !flash) {
        // Rose-Pink Spiky Hair + Black Cursed Markings + Glowing Crimson Eyes
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(-8, -50 + breath); ctx.lineTo(-11, -58 + breath); ctx.lineTo(-3, -58 + breath);
        ctx.lineTo(1, -64 + breath); ctx.lineTo(6, -58 + breath); ctx.lineTo(12, -57 + breath);
        ctx.lineTo(9, -50 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(1, -52 + breath); ctx.lineTo(6, -51 + breath);
        ctx.moveTo(2, -42 + breath); ctx.lineTo(7, -42 + breath);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(4.5, -48 + breath, 4, 1.8);
        ctx.fillRect(4.5, -45 + breath, 3.2, 1.5);
      } else if (charId === 'luffy' && !flash) {
        // Dark Hair + Iconic Woven Straw Hat with Crimson Ribbon
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-6, -53 + breath, 13, 4);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(1, -54 + breath, 8.5, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(-11, -54 + breath, 24, 3);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-7.5, -56 + breath, 17, 2.2);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(4.5, -47 + breath, 3.8, 2.2);
      } else if (charId === 'goku' && !flash) {
        // Super Saiyan Gold transformation during Kamehameha / Ability Cast
        const isSSJ = kamehamehaTimer > 0 || abilityCastTimer > 0;
        ctx.fillStyle = isSSJ ? '#facc15' : '#0f172a';
        ctx.strokeStyle = isSSJ ? '#fef08a' : '#020617';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-7, -50 + breath);
        ctx.lineTo(-17, -54 + breath);
        ctx.lineTo(-8, -55 + breath);
        ctx.lineTo(-15, -64 + breath);
        ctx.lineTo(-3, -57 + breath);
        ctx.lineTo(1, -68 + breath);
        ctx.lineTo(5, -56 + breath);
        ctx.lineTo(14, -62 + breath);
        ctx.lineTo(9, -52 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Fierce Saiyan eyes & brow
        ctx.fillStyle = isSSJ ? '#06b6d4' : '#0f172a';
        ctx.fillRect(4, -48 + breath, 4.8, 2.2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(6, -48 + breath, 1.5, 1.4);
      } else if (charId === 'doraemon' && !flash) {
        // White lower face mask
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(3.2, -44 + breath, 7.6, 0, Math.PI * 2);
        ctx.fill();
        // Big dual-oval cartoon eyes
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(4.5, -50.5 + breath, 2.7, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(5.6, -50.5 + breath, 1.2, 0, Math.PI * 2);
        ctx.fill();
        // Glossy Red Nose + Whiskers + Smile
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(9.2, -46.5 + breath, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(9.8, -47.2 + breath, 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(4, -45.5 + breath); ctx.lineTo(-2.5, -46.8 + breath);
        ctx.moveTo(4, -43.5 + breath); ctx.lineTo(-2.5, -43.5 + breath);
        ctx.moveTo(4, -41.5 + breath); ctx.lineTo(-2, -40.5 + breath);
        ctx.stroke();
      } else if (charId === 'oggy' && !flash) {
        // Pointed cat ears with pink inner ear
        ctx.fillStyle = '#3b82f6';
        ctx.beginPath();
        ctx.moveTo(-4, -53 + breath); ctx.lineTo(-7, -65 + breath); ctx.lineTo(0, -54 + breath);
        ctx.moveTo(2, -53 + breath); ctx.lineTo(5.5, -65 + breath); ctx.lineTo(7, -53 + breath);
        ctx.fill();
        // White muzzle + big Oggy oval eyes with bright green irises + red nose
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(5, -44 + breath, 4.8, 3.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(5, -49.5 + breath, 2.8, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(5.5, -49.5 + breath, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(9.2, -45 + breath, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (charId === 'shinchan' && !flash) {
        // Chubby cheek silhouette + short spiky black hair + iconic thick eyebrows
        ctx.fillStyle = '#fed7aa';
        ctx.beginPath();
        ctx.arc(6.5, -43.5 + breath, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, -51 + breath, 8.2, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(2, -51.5 + breath);
        ctx.quadraticCurveTo(5.5, -54 + breath, 9.5, -50.5 + breath);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(5.5, -47 + breath, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(6.2, -47 + breath, 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (charId === 'chhota_bheem' && !flash) {
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.moveTo(-7, -50 + breath);
        ctx.lineTo(-4.5, -58.5 + breath);
        ctx.lineTo(1, -59.5 + breath);
        ctx.lineTo(6.5, -57.5 + breath);
        ctx.lineTo(9.5, -51 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(6.2, -51.5 + breath, 2.1, 3.5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(4.5, -47 + breath, 4, 2.2);
      } else if (charId === 'beerus' && !flash) {
        // Tall pointed Sphynx ears with pink inner slit
        ctx.fillStyle = '#9333ea';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-4, -52 + breath); ctx.lineTo(-8.5, -72 + breath); ctx.lineTo(1, -54 + breath);
        ctx.moveTo(2, -52 + breath); ctx.lineTo(7.5, -72 + breath); ctx.lineTo(8, -51 + breath);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.moveTo(-5, -54 + breath); ctx.lineTo(-7, -65 + breath); ctx.lineTo(-1, -55 + breath);
        ctx.fill();
        // Glowing golden God of Destruction eyes
        ctx.fillStyle = '#fde047';
        ctx.fillRect(4, -48 + breath, 5.2, 2.5);
      }

      // Enemy Headgear Variants
      if (hatType === 'kasa') {
        ctx.fillStyle = flash ? '#fff' : '#78350f';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-20, -48 + breath);
        ctx.quadraticCurveTo(0, -66 + breath, 20, -48 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (hatType === 'kabuto') {
        ctx.fillStyle = flash ? '#fff' : (enemyType === 'warden' ? '#334155' : '#7f1d1d');
        ctx.beginPath();
        ctx.moveTo(-13, -49 + breath);
        ctx.lineTo(0, -63 + breath);
        ctx.lineTo(13, -49 + breath);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f5c451';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(2, -55 + breath);
        ctx.lineTo(10, -66 + breath);
        ctx.moveTo(-2, -55 + breath);
        ctx.lineTo(-9, -64 + breath);
        ctx.stroke();
      } else if (hatType === 'shogun') {
        ctx.fillStyle = '#f5c451';
        ctx.beginPath();
        ctx.moveTo(-10, -52 + breath);
        ctx.lineTo(-18, -70 + breath);
        ctx.lineTo(-3, -55 + breath);
        ctx.moveTo(10, -52 + breath);
        ctx.lineTo(18, -70 + breath);
        ctx.lineTo(3, -55 + breath);
        ctx.fill();
      } else if (hatType === 'tengu') {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(8, -47 + breath);
        ctx.lineTo(18, -45 + breath);
        ctx.lineTo(8, -42 + breath);
        ctx.closePath();
        ctx.fill();
      }

      // Onmyoji Orbiting Spirit Talismans
      if (enemyType === 'onmyoji' && !flash) {
        ctx.save();
        for (let t = 0; t < 3; t++) {
          const ang = time * 3.4 + (t * Math.PI * 2) / 3;
          const ox = Math.cos(ang) * 20;
          const oy = -32 + Math.sin(ang) * 10;
          ctx.fillStyle = '#fdf2f8';
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 1.2;
          ctx.fillRect(ox - 3, oy - 5, 6, 10);
          ctx.strokeRect(ox - 3, oy - 5, 6, 10);
        }
        ctx.restore();
      }

      // Front Arm & Weapon Pose
      const frontArmCol = this._shade(cs ? cs.arm : fill, flash ? 0 : 0.04);
      const frontArmK = enemyType === 'warden' ? 1.2 : 1;
      const frontArm = (pts) => {
        this._limb(ctx, pts, [5.8 * frontArmK, 5 * frontArmK, 4.2 * frontArmK].slice(0, pts.length), frontArmCol, flash);
        if (!flash && !(charId === 'doraemon' || charId === 'oggy')) {
          const h = pts[pts.length - 1];
          ctx.fillStyle = this._shade(cs ? cs.head : '#fed7aa', 0.04);
          ctx.strokeStyle = 'rgba(4,6,14,0.45)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(h[0], h[1], 2.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      };
      ctx.strokeStyle = cs ? cs.arm : fill;
      ctx.lineWidth = enemyType === 'warden' ? 5.8 : 4.8;
      ctx.lineCap = 'round';
      if (kamehamehaTimer > 0) {
        const charging = kamehamehaTimer > 1.4;
        if (charging) frontArm([[4, -35 + breath], [-4, -27 + breath], [-9, -29 + breath]]);
        else frontArm([[4, -35 + breath], [14, -31 + breath], [26, -30 + breath]]);
      } else if (slashTimer > 0) {
        const slashProgress = 1 - Math.min(1, slashTimer / 0.17);
        {
          const hy = comboStep === 2 ? -40 : (comboStep === 3 ? -31 : -26);
          frontArm([[4, -35 + breath], [11.5, (-35 + hy) / 2 - 1.5], [19, hy]]);
        }

        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(19, comboStep === 2 ? -40 : -28);
        ctx.lineTo(comboStep === 3 ? 48 : 38, comboStep === 2 ? -56 : (comboStep === 3 ? -31 : -14));
        ctx.stroke();

        if (global.ShadowWeaponsVFX) {
          global.ShadowWeaponsVFX.drawCrescentSlash(ctx, 8, -28, 1, comboStep, comboStep === 3 ? 46 : 36, Math.max(0.25, 1 - slashProgress * 0.55), rimColor);
        } else {
          ctx.save();
          const r = comboStep === 3 ? 45 : 35;
          const startA = comboStep === 2 ? 0.95 : -1.25;
          const endA = comboStep === 2 ? -1.15 : 1.1;
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = comboStep === 3 ? 7 : 5;
          ctx.globalAlpha = 0.7 * (1 - slashProgress * 0.4);
          ctx.beginPath();
          ctx.arc(8, -28, r, Math.min(startA, endA), Math.max(startA, endA));
          ctx.stroke();
          ctx.restore();
        }
      } else if (throwTimer > 0) {
        frontArm([[4, -35 + breath], [12.5, -34.5 + breath], [21, -34 + breath]]);
      } else if (bowAim) {
        frontArm([[4, -36 + breath], [9.5, -36 + breath], [15, -36 + breath]]);
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(13, -34 + breath, 16, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(15, -50 + breath);
        ctx.lineTo(8, -35 + breath);
        ctx.lineTo(15, -18 + breath);
        ctx.stroke();
      } else if (hasShieldGuard) {
        frontArm([[4, -35 + breath], [8.5, -31.5 + breath], [13, -29 + breath]]);
        if (enemyType === 'warden') {
          // Massive Siege Tower War-Shield
          ctx.fillStyle = flash ? '#fff' : '#1e293b';
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(11, -46, 9, 34, 3);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.moveTo(13, -15);
          ctx.lineTo(16, -50);
          ctx.stroke();
        }
      } else if (onWall !== 0 && !onGround) {
        frontArm([[4, -35], [9, -39.5], [14, -44]]);
      } else {
        const handX = 8 + armSwing * 0.7;
        const handY = -23 + breath;
        frontArm([[3, -35 + breath], [(3 + handX) / 2 + 2.2, (-35 + breath + handY) / 2], [handX, handY]]);
        if ((charId === 'doraemon' || charId === 'oggy') && !flash) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(handX, handY, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else if ((charId === 'goku' || charId === 'sukuna') && !flash) {
          ctx.fillStyle = charId === 'goku' ? '#1d4ed8' : '#0f172a';
          ctx.fillRect(handX - 2.5, handY - 2.5, 5, 4);
        }

        if (enemyType === 'demon_brute') {
          ctx.strokeStyle = '#3f3f46';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(handX - 2, handY + 4);
          ctx.lineTo(handX + 18, handY - 26);
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(handX + 9, handY - 19, 3, 3);
          ctx.fillRect(handX + 14, handY - 24, 3, 3);
        } else if (enemyType === 'abyss_reaper') {
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(handX - 4, handY + 12);
          ctx.lineTo(handX + 10, handY - 34);
          ctx.stroke();
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 3.6;
          ctx.beginPath();
          ctx.arc(handX + 2, handY - 25, 16, -Math.PI * 0.6, Math.PI * 0.15);
          ctx.stroke();
        } else if (enemyType === 'pyro_alchemist') {
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(handX, handY + 8);
          ctx.lineTo(handX + 8, handY - 28);
          ctx.stroke();
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(handX + 8, handY - 30, 5.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (enemyType === 'frost_valkyrie') {
          ctx.strokeStyle = '#a5f3fc';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(handX - 8, handY + 6);
          ctx.lineTo(handX + 22, handY - 14);
          ctx.stroke();
        } else if (enemyType === 'cyber_ronin') {
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(handX, handY);
          ctx.lineTo(handX + 20, handY - 18);
          ctx.stroke();
        } else if (enemyType === 'blood_kunoichi') {
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.moveTo(handX, handY);
          ctx.arc(handX, handY, 11, -0.9, 0.2);
          ctx.closePath();
          ctx.fill();
        } else if ((charId === 'ninja' && !enemyType) || charId === 'tanjiro') {
          ctx.strokeStyle = charId === 'tanjiro' ? '#0f172a' : '#94a3b8';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(-6, -34 + breath);
          ctx.lineTo(-18, -54 + breath);
          ctx.stroke();
          ctx.strokeStyle = charId === 'tanjiro' ? '#10b981' : stroke;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(-15, -49 + breath);
          ctx.lineTo(-19, -56 + breath);
          ctx.stroke();
          if (!flash) {
            // tsuba (guard) + diamond grip wrap
            ctx.fillStyle = '#facc15';
            ctx.beginPath(); ctx.ellipse(-14.2, -48 + breath, 3, 1.3, -0.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8;
            ctx.beginPath();
            for (let k = 0; k < 3; k++) { const ty = -50.5 - k * 2 + breath; ctx.moveTo(-15.6 - k * 0.5, ty); ctx.lineTo(-13.6 - k * 0.5, ty - 1.2); }
            ctx.stroke();
            // blade edge glint
            ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.moveTo(-6.6, -35 + breath); ctx.lineTo(-17.2, -52.5 + breath); ctx.stroke();
          }
        }
      }

      if (dynRim && dynRim.intensity > 0.08 && !flash) {
        const localDir = dynRim.dir * facing;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = Math.min(0.65, dynRim.intensity * 0.6);
        ctx.strokeStyle = dynRim.color;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(localDir * 9.5, -52 + breath);
        ctx.quadraticCurveTo(localDir * 12.5, -36 + breath, localDir * 8.5, -20);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    drawNinja(ctx, p, time, theme = null) {
      const tracker = global.ShadowCharacters ? global.ShadowCharacters.getTracker(p.id) : null;
      if (tracker) tracker.drawCosmeticParticles(ctx);
      if (p.eliminated) return;

      if (p.afterimages) {
        for (let idx = 0; idx < p.afterimages.length; idx++) {
          const ghost = p.afterimages[idx];
          const gAlpha = Math.max(0, ghost.alpha);
          ctx.save();
          ctx.globalAlpha = gAlpha * 0.42;
          // Speed-blur horizontal streak behind dash ghost
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(ghost.x + p.w / 2, ghost.y + p.h * 0.35);
          ctx.lineTo(ghost.x + p.w / 2 - (ghost.facing || p.facing) * 26, ghost.y + p.h * 0.35);
          ctx.moveTo(ghost.x + p.w / 2, ghost.y + p.h * 0.65);
          ctx.lineTo(ghost.x + p.w / 2 - (ghost.facing || p.facing) * 20, ghost.y + p.h * 0.65);
          ctx.stroke();

          this.drawArticulatedShinobi(ctx, {
            cx: ghost.x + p.w / 2,
            bottom: ghost.y + p.h,
            facing: ghost.facing || p.facing,
            color: p.color,
            rimColor: '#ffffff',
            speedRatio: 0.95,
            runPhase: ghost.runPhase || p.runPhase,
            onGround: ghost.onGround !== undefined ? ghost.onGround : p.onGround,
            vy: ghost.vy || 0,
            crouching: !!ghost.crouching,
            sliding: !!ghost.sliding,
            spinAngle: 0,
            landSquash: 0,
            slashTimer: ghost.slashTimer || 0,
            comboStep: ghost.comboStep || 1,
            throwTimer: 0,
            windupRatio: 0,
            onWall: p.onWall || 0,
            time,
            characterId: p.characterId || 'ninja',
            squashX: 1.18,
            squashY: 0.88,
            isGhost: true
          });
          ctx.restore();
        }
      }

      const cx = p.x + p.w / 2;
      const bottom = p.y + p.h;
      const blinkFade = p.invuln > 0 && Math.floor(time * 18) % 2 === 0;
      const isInvisible = (p.invisTimer || 0) > 0;
      const isGiant = (p.giantTimer || 0) > 0;
      const giantScale = isGiant ? 1.85 : 1;

      if (global.ShadowCharacters) {
        global.ShadowCharacters.drawPlayerIdentity(ctx, p, cx, bottom, giantScale, time);
      }

      ctx.save();
      if (isInvisible) ctx.globalAlpha = 0.24 + Math.sin(time * 8) * 0.05;
      else if (blinkFade) ctx.globalAlpha = 0.52;

      // Towering Titan Giant Chakra Susanoo Aura
      if (isGiant) {
        ctx.save();
        ctx.translate(cx, bottom);
        const pulse = 1 + Math.sin(time * 12) * 0.06;
        if (this.pipeline) {
          const spr = this.pipeline.atlas.getGlowSprite('#fbbf24');
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.45;
          ctx.drawImage(spr, -76 * pulse, -120 * pulse, 152 * pulse, 152 * pulse);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, -48, 54 * pulse, -Math.PI * 0.85, -Math.PI * 0.15);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // Verlet-Simulated Flowing Cloth (Scarf, Haori Tails, Headband Tails, Waist Ribbon)
      const clothColor = isGiant ? '#fbbf24' : (p.characterId === 'tanjiro' ? '#10b981' : (p.characterId === 'naruto' ? '#1e3a8a' : (p.characterId === 'goku' ? '#1d4ed8' : p.color)));
      if (tracker && tracker.scarf.initialized) {
        tracker.scarf.draw(ctx, clothColor, isGiant ? 10 : 6.5, isGiant ? 3.5 : 2.2, 'rgba(4,6,14,0.65)', p.color);
        if (p.characterId === 'naruto' || p.characterId === 'ninja') {
          tracker.tail.draw(ctx, p.characterId === 'naruto' ? '#1e3a8a' : p.color, 3.2 * giantScale, 1.2 * giantScale, 'rgba(4,6,14,0.5)');
        } else if (p.characterId === 'tanjiro' || p.characterId === 'sukuna' || p.characterId === 'luffy') {
          tracker.cape.draw(ctx, p.characterId === 'tanjiro' ? '#064e3b' : (p.characterId === 'sukuna' ? '#e2e8f0' : '#dc2626'), 7.5 * giantScale, 3.8 * giantScale);
        }
      } else if (p.scarf && p.scarf.length > 1) {
        ctx.save();
        ctx.strokeStyle = isGiant ? '#fbbf24' : p.color;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(p.scarf[0].x, p.scarf[0].y);
        for (let i = 1; i < p.scarf.length; i++) ctx.lineTo(p.scarf[i].x, p.scarf[i].y);
        ctx.lineWidth = isGiant ? 10 : 6.5;
        ctx.stroke();
        ctx.restore();
      }

      if (p.shield > 0) {
        // Crystalline Hexagonal Frost Aegis Barrier
        ctx.save();
        ctx.translate(cx, p.y + p.h / 2);
        ctx.rotate(time * 1.2);
        ctx.strokeStyle = '#67e8f9';
        ctx.fillStyle = 'rgba(103, 232, 249, 0.12)';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const r = 34 * giantScale;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      if (p.parryTimer > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, p.y + p.h / 2, 30 * giantScale, -Math.PI * 0.55, Math.PI * 0.55, p.facing < 0);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        ctx.restore();
      }

      const speedRatio = Math.min(1, Math.abs(p.vx) / 350);
      const spinAngle = p.spinTimer > 0 ? (1 - p.spinTimer / 0.34) * Math.PI * 2 : 0;
      const landSquash = p.landTimer > 0 ? p.landTimer / 0.14 : 0;
      const dynRim = this.pipeline ? this.pipeline.lights.sampleRimLight(cx, p.y + p.h / 2, p.color) : { color: p.color, intensity: 0, dir: 1 };

      this.drawArticulatedShinobi(ctx, {
        cx,
        bottom,
        facing: p.facing,
        color: isGiant ? '#2b1208' : '#0b0d16',
        rimColor: isGiant ? '#fbbf24' : (isInvisible ? '#94a3b8' : p.color),
        dynRim,
        speedRatio,
        runPhase: p.runPhase,
        onGround: p.onGround,
        vy: p.vy,
        crouching: p.crouching,
        sliding: p.slideTimer > 0,
        spinAngle,
        landSquash,
        slashTimer: p.slashTimer,
        comboStep: p.comboStep,
        throwTimer: p.throwTimer,
        windupRatio: 0,
        scale: giantScale,
        time,
        abilityId: p.abilityId,
        abilityCastTimer: p.abilityCastTimer || 0,
        onWall: p.onWall || 0,
        kamehamehaTimer: p.kamehamehaTimer || 0,
        characterId: p.characterId || 'ninja',
        squashX: tracker ? tracker.squashX : 1,
        squashY: tracker ? tracker.squashY : 1,
        hurtRatio: tracker ? tracker.hurtTimer / 0.24 : 0,
        flash: tracker ? (tracker.hurtTimer > 0.14) : false
      });

      if (tracker && global.ShadowCharacters) {
        global.ShadowCharacters.drawRespawnAndHurtFX(ctx, tracker, cx, p.y + p.h / 2, p.color, time);
      }

      // Goku Kamehameha & Anime Ability Signature VFX!
      if ((p.kamehamehaTimer || 0) > 0) {
        this.drawKamehamehaVFX(ctx, p, time);
      }
      if ((p.rasenganTimer || 0) > 0) {
        this.drawRasenganVFX(ctx, p, time);
      }
      if ((p.hollowPurpleTimer || 0) > 0) {
        this.drawHollowPurpleVFX(ctx, p, time);
      }
      if ((p.hinokamiTimer || 0) > 0) {
        this.drawHinokamiVFX(ctx, p, time);
      }
      if ((p.shrineTimer || 0) > 0) {
        this.drawMalevolentShrineVFX(ctx, p, time);
      }
      if ((p.thunderFlashTimer || 0) > 0) {
        this.drawThunderFlashVFX(ctx, p, time);
      }

      // Crisp readable P1/P2 identity badge pill
      const labelY = p.y - (isGiant ? 54 : 16);
      let tagText = p.tag;
      if (isInvisible) tagText += ` · INVIS ${Math.ceil(p.invisTimer)}s`;
      if (isGiant) tagText += ` · TITAN ${Math.ceil(p.giantTimer)}s`;
      const badgeCol = isGiant ? '#fbbf24' : p.color;
      ctx.font = '800 9.5px Segoe UI, sans-serif';
      const tw = ctx.measureText(tagText).width + 12;
      ctx.fillStyle = 'rgba(6, 8, 16, 0.78)';
      ctx.strokeStyle = badgeCol;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, labelY - 10, tw, 14, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = badgeCol;
      ctx.textAlign = 'center';
      ctx.fillText(tagText, cx, labelY);
      ctx.restore();
    }

    drawRasenganVFX(ctx, p, time) {
      const hx = p.x + p.w / 2 + p.facing * 26;
      const hy = p.y + p.h * 0.44;
      const r = 18 + Math.sin(time * 36) * 2.5;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if (this.pipeline && this.pipeline.atlas) {
        const spr = this.pipeline.atlas.getGlowSprite('#38bdf8');
        ctx.globalAlpha = 0.72;
        ctx.drawImage(spr, hx - r * 2.4, hy - r * 2.4, r * 4.8, r * 4.8);
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      // Counter-rotating turbulent wind shells
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = time * (i % 2 === 0 ? 20 : -16) + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(hx, hy, r * (0.88 + i * 0.14), a, a + 1.45);
        ctx.stroke();
      }
      // Forward Mach compression cone
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(hx, hy, r * 1.35, p.facing > 0 ? -0.9 : Math.PI - 0.9, p.facing > 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
      ctx.restore();
    }

    drawHollowPurpleVFX(ctx, p, time) {
      if (p.hollowPurpleTimer <= 0.85) return;
      const prog = 1 - (p.hollowPurpleTimer - 0.85) / 0.30;
      const hx = p.x + p.w / 2 + p.facing * 28;
      const hy = p.y + p.h * 0.42;
      const gap = (1 - prog) * 34;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if (this.pipeline && this.pipeline.atlas) {
        const rSpr = this.pipeline.atlas.getGlowSprite('#ef4444');
        const bSpr = this.pipeline.atlas.getGlowSprite('#38bdf8');
        ctx.globalAlpha = 0.78;
        ctx.drawImage(rSpr, hx - gap - 26, hy - gap * 0.3 - 26, 52, 52);
        ctx.drawImage(bSpr, hx + gap - 26, hy + gap * 0.3 - 26, 52, 52);
      }
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.beginPath();
      ctx.arc(hx - gap, hy - gap * 0.3, 10 + prog * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(59, 130, 246, 0.85)';
      ctx.beginPath();
      ctx.arc(hx + gap, hy + gap * 0.3, 10 + prog * 6, 0, Math.PI * 2);
      ctx.fill();
      if (prog > 0.55) {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.88)';
        ctx.beginPath();
        ctx.arc(hx, hy, 26 * prog, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, 11 * prog, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawHinokamiVFX(ctx, p, time) {
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if (this.pipeline && this.pipeline.atlas) {
        const spr = this.pipeline.atlas.getGlowSprite('#fb923c');
        ctx.globalAlpha = 0.48;
        ctx.drawImage(spr, cx - 72, cy - 72, 144, 144);
      }
      ctx.globalAlpha = 1;
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const rad = 42 + rIdx * 18 + Math.sin(time * 24 + rIdx) * 5;
        ctx.strokeStyle = rIdx === 0 ? 'rgba(239, 68, 68, 0.85)' : (rIdx === 1 ? 'rgba(251, 146, 60, 0.9)' : 'rgba(254, 240, 138, 0.85)');
        ctx.lineWidth = rIdx === 2 ? 3.5 : 7;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, time * 15 + rIdx * 2.1, time * 15 + rIdx * 2.1 + Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawMalevolentShrineVFX(ctx, p, time) {
      const sx = p.shrineX;
      const sy = p.shrineY;
      const fade = Math.min(1, p.shrineTimer / 0.5);
      ctx.save();
      ctx.globalAlpha = 0.34 * fade;
      // Domain crimson aura + towering bone-horned Shrine silhouette
      ctx.fillStyle = '#881337';
      ctx.fillRect(sx - 64, sy - 125, 16, 125);
      ctx.fillRect(sx + 48, sy - 125, 16, 125);
      ctx.beginPath();
      ctx.moveTo(sx - 96, sy - 118);
      ctx.quadraticCurveTo(sx, sy - 154, sx + 96, sy - 118);
      ctx.lineTo(sx + 80, sy - 102);
      ctx.quadraticCurveTo(sx, sy - 130, sx - 80, sy - 102);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 12, 220 + Math.sin(time * 6) * 10, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Rapid crimson dismantle slash flashes inside domain
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.65 * fade;
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const rx = sx + Math.sin(time * 19 + k * 2.7) * 165;
        const ry = sy - 35 + Math.cos(time * 23 + k * 1.9) * 45;
        const ang = (time * 8 + k) % Math.PI;
        ctx.beginPath();
        ctx.moveTo(rx - Math.cos(ang) * 26, ry - Math.sin(ang) * 26);
        ctx.lineTo(rx + Math.cos(ang) * 26, ry + Math.sin(ang) * 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawThunderFlashVFX(ctx, p, time) {
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 4; i++) {
        const yOff = (i - 1.5) * 12;
        ctx.beginPath();
        ctx.moveTo(cx - p.facing * 120, cy + yOff);
        ctx.lineTo(cx - p.facing * 70, cy + yOff + Math.sin(time * 68 + i) * 12);
        ctx.lineTo(cx - p.facing * 32, cy + yOff - Math.cos(time * 54 + i) * 10);
        ctx.lineTo(cx, cy + yOff);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - p.facing * 120, cy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();
    }

    drawKamehamehaVFX(ctx, p, time) {
      if (global.ShadowUltimatesVFX) {
        global.ShadowUltimatesVFX.drawKamehameha(ctx, p, time, this.pipeline);
        return;
      }
      const t = p.kamehamehaTimer;
      const charging = t > 1.4;
      const handX = p.x + p.w / 2 + (charging ? -p.facing * 8 : p.facing * 26);
      const handY = p.y + p.h * 0.44;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      if (charging) {
        const chargeProg = 1 - (t - 1.4) / 0.45;
        const orbR = 8 + chargeProg * 26 + Math.sin(time * 38) * 3;
        const grad = ctx.createRadialGradient(handX, handY, 2, handX, handY, orbR * 2.2);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, '#bae6fd');
        grad.addColorStop(0.7, '#0ea5e9');
        grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(handX, handY, orbR * 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Crackling electric ki bolts around hands
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        for (let b = 0; b < 4; b++) {
          const a = time * 18 + b * (Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(handX + Math.cos(a) * orbR * 0.6, handY + Math.sin(a) * orbR * 0.6);
          ctx.lineTo(handX + Math.cos(a + 0.3) * orbR * 1.4, handY + Math.sin(a + 0.3) * orbR * 1.4);
          ctx.stroke();
        }
      } else {
        const fireProg = Math.min(1, (1.4 - t) / 0.14);
        const fadeOut = Math.min(1, t / 0.25);
        const beamLen = 1150 * fireProg;
        const endX = handX + p.facing * beamLen;
        const wobble = Math.sin(time * 42) * 5;
        const outerH = (36 + wobble) * fadeOut;
        const midH = (21 + wobble * 0.5) * fadeOut;
        const coreH = 9 * fadeOut;

        // Outer electric-blue plasma aura (layered without shadowBlur)
        ctx.fillStyle = 'rgba(14, 165, 233, 0.24)';
        ctx.beginPath();
        ctx.roundRect(Math.min(handX, endX), handY - outerH * 1.35, beamLen, outerH * 2.7, outerH * 1.35);
        ctx.fill();
        ctx.fillStyle = 'rgba(14, 165, 233, 0.52)';
        ctx.beginPath();
        ctx.roundRect(Math.min(handX, endX), handY - outerH, beamLen, outerH * 2, outerH);
        ctx.fill();

        // Mid cyan ki layer
        ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
        ctx.beginPath();
        ctx.roundRect(Math.min(handX, endX), handY - midH, beamLen, midH * 2, midH);
        ctx.fill();

        // Inner white-hot laser core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(Math.min(handX, endX), handY - coreH, beamLen, coreH * 2, coreH);
        ctx.fill();

        // Muzzle flare at hands
        const flareR = (42 + Math.sin(time * 36) * 6) * fadeOut;
        const flareGrad = ctx.createRadialGradient(handX, handY, 4, handX, handY, flareR);
        flareGrad.addColorStop(0, '#ffffff');
        flareGrad.addColorStop(0.5, '#38bdf8');
        flareGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = flareGrad;
        ctx.beginPath();
        ctx.arc(handX, handY, flareR, 0, Math.PI * 2);
        ctx.fill();

        // Traveling shockwave rings down the beam
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
        ctx.lineWidth = 3;
        for (let rIdx = 0; rIdx < 5; rIdx++) {
          const offset = ((time * 950 + rIdx * 220) % Math.max(40, beamLen));
          const rx = handX + p.facing * offset;
          ctx.beginPath();
          ctx.ellipse(rx, handY, 9, outerH * 1.12, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawCloneNinja(ctx, cl, time) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.88, Math.max(0.3, cl.life / 1.5));
      if (cl.scarf && cl.scarf.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cl.scarf[0].x, cl.scarf[0].y);
        for (let i = 1; i < cl.scarf.length; i++) ctx.lineTo(cl.scarf[i].x, cl.scarf[i].y);
        ctx.stroke();
        ctx.restore();
      }
      this.drawArticulatedShinobi(ctx, {
        cx: cl.x + cl.w / 2,
        bottom: cl.y + cl.h,
        facing: cl.facing,
        color: '#141129',
        rimColor: '#a78bfa',
        speedRatio: Math.min(1, Math.abs(cl.vx) / 340),
        runPhase: cl.runPhase,
        onGround: cl.onGround,
        vy: cl.vy,
        crouching: false,
        sliding: false,
        spinAngle: 0,
        landSquash: 0,
        slashTimer: cl.slashTimer,
        comboStep: cl.comboStep || 1,
        throwTimer: cl.throwTimer,
        windupRatio: 0,
        time,
        characterId: cl.characterId || 'ninja'
      });
      ctx.fillStyle = '#c4b5fd';
      ctx.font = '800 9px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`CLONE ${Math.ceil(cl.life)}s`, cl.x + cl.w / 2, cl.y - 8);
      ctx.restore();
    }

    drawTimeStopOverlay(ctx, vw, vh, remaining, time) {
      ctx.save();
      // Cool violet-indigo frozen time tint
      const veil = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.15, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
      veil.addColorStop(0, 'rgba(88, 28, 135, 0.10)');
      veil.addColorStop(1, 'rgba(30, 27, 75, 0.34)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, vw, vh);

      // Giant translucent arcane clock face in center
      const cx = vw / 2;
      const cy = vh / 2;
      const cr = Math.min(vw, vh) * 0.34;
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, cr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, cr * 0.86, 0, Math.PI * 2);
      ctx.stroke();

      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * cr * 0.86, Math.sin(a) * cr * 0.86);
        ctx.lineTo(Math.cos(a) * cr, Math.sin(a) * cr);
        ctx.stroke();
      }
      // Frozen clock hands
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(-Math.PI / 3) * cr * 0.72, Math.sin(-Math.PI / 3) * cr * 0.72);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = 'rgba(15, 10, 32, 0.82)';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(vw / 2 - 92, 16, 184, 26, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e9d5ff';
      ctx.font = '800 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`⏳ TIME STOPPED · ${remaining.toFixed(1)}s`, vw / 2, 33);
      ctx.restore();
    }

    drawEnemyNinja(ctx, e, time, levelTheme = 'bamboo') {
      const tracker = global.ShadowEnemies ? global.ShadowEnemies.getTracker(e.id) : null;
      if (tracker) tracker.drawDeathDissolve(ctx);
      if (e.dead) return;

      const cx = e.x + e.w / 2;
      const bottom = e.y + e.h;

      const scaleMap = {
        eclipseLord: 1.58,
        shogun: 1.34,
        demon_brute: 1.26,
        abyss_reaper: 1.24,
        warden: 1.22,
        onmyoji: 1.14,
        thunder_monk: 1.12,
        cyber_ronin: 1.10,
        samurai: 1.08,
        anbu_captain: 1.08,
        frost_valkyrie: 1.06
      };
      const scale = scaleMap[e.type] || 1;

      if (global.ShadowEnemies) {
        global.ShadowEnemies.drawAttackTelegraph(ctx, e, cx, bottom, scale, time);
      } else if (e.telegraphTarget) {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, e.y + e.h * 0.4);
        ctx.lineTo(e.telegraphTarget.x, e.telegraphTarget.y);
        ctx.stroke();
        ctx.restore();
      }

      const themeBodyMap = {
        bamboo: '#0c1c18',
        shrine: '#121832',
        citadel: '#1a1236',
        volcano: '#280c0d',
        eclipse: '#1b1324',
        glacier: '#0c2338',
        sakura: '#280e1f',
        abyss: '#120929',
        jungle: '#091f13',
        sunlit_canyon: '#2b1309',
        storm_ocean: '#0d1b28',
        neon_cyber: '#0b081c',
        blood_eclipse: '#26070d',
        astral_sky: '#151c38'
      };
      const themeRimTint = {
        bamboo: '#52b788',
        shrine: '#f59e0b',
        citadel: '#c084fc',
        volcano: '#fb923c',
        eclipse: '#f5c451',
        glacier: '#67e8f9',
        sakura: '#fb7185',
        abyss: '#2dd4bf',
        jungle: '#4ade80',
        sunlit_canyon: '#fb923c',
        storm_ocean: '#38bdf8',
        neon_cyber: '#22d3ee',
        blood_eclipse: '#f43f5e',
        astral_sky: '#fde047'
      };
      const rimMap = {
        scout: themeRimTint[levelTheme] || '#f87171',
        archer: levelTheme === 'glacier' ? '#7dd3fc' : (levelTheme === 'volcano' ? '#fbbf24' : '#4ade80'),
        bomber: levelTheme === 'glacier' ? '#bae6fd' : '#fb923c',
        samurai: levelTheme === 'glacier' ? '#38bdf8' : (levelTheme === 'sakura' ? '#f43f5e' : '#ef4444'),
        onmyoji: levelTheme === 'abyss' ? '#2dd4bf' : '#ec4899',
        shogun: '#f5c451',
        raider: themeRimTint[levelTheme] || '#67e8f9',
        warden: levelTheme === 'glacier' ? '#a5f3fc' : '#fb923c',
        shade: levelTheme === 'abyss' ? '#2dd4bf' : '#a78bfa',
        drone: levelTheme === 'volcano' ? '#fb7185' : '#38bdf8',
        cursed_spirit: '#a855f7',
        demon_brute: '#ef4444',
        anbu_captain: '#e2e8f0',
        blood_kunoichi: '#fb7185',
        pyro_alchemist: '#fb923c',
        frost_valkyrie: '#67e8f9',
        cyber_ronin: '#22d3ee',
        plague_doctor: '#4ade80',
        thunder_monk: '#fde047',
        abyss_reaper: '#2dd4bf',
        eclipseLord: '#fff1a8'
      };
      const hatMap = {
        scout: 'kasa',
        archer: 'none',
        bomber: 'tengu',
        samurai: 'kabuto',
        onmyoji: 'shogun',
        shogun: 'shogun',
        raider: 'kasa',
        warden: 'kabuto',
        shade: 'none',
        drone: 'tengu',
        cursed_spirit: 'none',
        demon_brute: 'none',
        anbu_captain: 'none',
        blood_kunoichi: 'none',
        pyro_alchemist: 'none',
        frost_valkyrie: 'none',
        cyber_ronin: 'kabuto',
        plague_doctor: 'none',
        thunder_monk: 'none',
        abyss_reaper: 'none',
        eclipseLord: 'shogun'
      };

      const bodyColor = themeBodyMap[levelTheme] || '#101320';
      const rimColor = e.timeFrozen ? '#c084fc' : ((e.slowTimer || 0) > 0 ? '#67e8f9' : ((e.poisonTimer || 0) > 0 ? '#4ade80' : (rimMap[e.type] || '#f87171')));

      // Enemy flowing scarf
      if (e.scarf && e.scarf.length > 1) {
        ctx.save();
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(e.scarf[0].x, e.scarf[0].y);
        for (let i = 1; i < e.scarf.length; i++) ctx.lineTo(e.scarf[i].x, e.scarf[i].y);
        ctx.stroke();
        ctx.restore();
      }

      const speedRatio = Math.min(1, Math.abs(e.vx) / (e.speed || 140));
      const windupRatio = e.aiState === 'windup' ? 1 : 0;
      const dynRim = this.pipeline ? this.pipeline.lights.sampleRimLight(cx, e.y + e.h / 2, rimColor) : { color: rimColor, intensity: 0, dir: 1 };

      if (tracker && tracker.blinkGhost) {
        const bg = tracker.blinkGhost;
        ctx.save();
        ctx.globalAlpha = (bg.life / bg.maxLife) * 0.45;
        this.drawArticulatedShinobi(ctx, {
          cx: bg.x + e.w / 2, bottom: bg.y + e.h, facing: bg.facing, color: bodyColor, rimColor,
          speedRatio: 0.9, runPhase: e.runPhase, onGround: true, vy: 0, crouching: false, sliding: false,
          spinAngle: 0, landSquash: 0, slashTimer: 0, comboStep: 1, throwTimer: 0, windupRatio: 0,
          hatType: hatMap[e.type], hasWings: false, hasShieldGuard: false, scale, time, enemyType: e.type, isGhost: true
        });
        ctx.restore();
      }

      if (global.ShadowEnemies && tracker) {
        global.ShadowEnemies.drawTierAuraAndBossRig(ctx, e, tracker, cx, bottom, scale, rimColor, time);
      }

      const stunWobble = (e.stunTimer || 0) > 0 ? Math.sin(time * 28) * 2.5 : 0;
      this.drawArticulatedShinobi(ctx, {
        cx: cx + stunWobble,
        bottom,
        facing: e.facing,
        color: bodyColor,
        rimColor,
        dynRim,
        speedRatio,
        runPhase: e.runPhase,
        onGround: (e.type === 'bomber' || e.type === 'drone' || e.type === 'frost_valkyrie') ? false : e.onGround,
        vy: e.vy,
        crouching: e.aiState === 'windup' && e.type === 'archer',
        sliding: false,
        spinAngle: 0,
        landSquash: 0,
        slashTimer: e.slashTimer,
        comboStep: 1,
        throwTimer: e.throwTimer,
        windupRatio,
        hatType: hatMap[e.type],
        hasWings: e.type === 'bomber' || e.type === 'drone' || e.type === 'frost_valkyrie',
        hasShieldGuard: e.type === 'samurai' || e.type === 'warden',
        scale,
        flash: e.hitFlash > 0,
        hurtRatio: tracker ? tracker.hurtTimer / 0.20 : 0,
        bowAim: e.type === 'archer' && (e.aiState === 'windup' || e.aiState === 'engage'),
        time,
        enemyType: e.type
      });

      const spriteTop = Math.min(e.y, bottom - 71 * scale);
      const iconY = spriteTop - 8;

      if (global.ShadowEnemies) {
        global.ShadowEnemies.drawStatusEffects(ctx, e, cx, bottom, spriteTop, scale, time);
        global.ShadowEnemies.drawHealthBar(ctx, e, tracker, cx, spriteTop, time);
      }

      if (e.timeFrozen) {
        ctx.save();
        ctx.fillStyle = '#e9d5ff';
        ctx.font = '900 11px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⏳ FROZEN', cx, iconY - 12);
        ctx.restore();
      } else if ((e.stunTimer || 0) > 0) {
        ctx.save();
        ctx.fillStyle = '#facc15';
        ctx.font = '900 10.5px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ϟ STUNNED', cx, iconY - 12);
        ctx.restore();
      } else if (e.aiState === 'windup') {
        ctx.save();
        ctx.fillStyle = '#fde047';
        ctx.font = '900 14px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚠', cx, iconY - 10);
        ctx.restore();
      }
    }

    drawWarning(ctx, w) {
      ctx.save();
      const progress = 1 - Math.max(0, w.timer / w.maxTimer);
      ctx.strokeStyle = '#f43f5e';
      ctx.fillStyle = `rgba(244, 63, 94, ${0.15 + progress * 0.35})`;
      ctx.lineWidth = 2;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeRect(w.x, w.y, w.w, w.h);
      ctx.restore();
    }

    drawProjectile(ctx, pr, time) {
      if (global.ShadowWeaponsVFX) {
        global.ShadowWeaponsVFX.drawProjectileEnhanced(ctx, pr, time, this.pipeline);
        return;
      }
      ctx.save();
      ctx.translate(pr.x, pr.y);
      const col = pr.color || '#38bdf8';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, (pr.r || 9) * 1.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      const trailLength = Math.min(34, Math.hypot(pr.vx || 0, pr.vy || 0) * 0.035);
      if (trailLength > 2) {
        const angle = Math.atan2(pr.vy || 0, pr.vx || 1);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = Math.max(2, (pr.r || 7) * 0.65);
        ctx.beginPath();
        ctx.moveTo(-Math.cos(angle) * trailLength, -Math.sin(angle) * trailLength);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (pr.kind === 'hollow_purple') {
        const rad = pr.r || 32;
        ctx.fillStyle = 'rgba(168, 85, 247, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7e22ce';
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e0538';
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.15, time * 14, time * 14 + Math.PI * 1.3);
        ctx.stroke();
      } else if (pr.kind === 'wave') {
        ctx.strokeStyle = pr.color || '#a7f3d0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 13 + Math.sin(time * 18) * 3, -1.05, 1.05);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 7, -0.85, 0.85);
        ctx.stroke();
      } else if (pr.kind === 'arc') {
        ctx.strokeStyle = pr.color || '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-13, 0); ctx.lineTo(-5, -7); ctx.lineTo(0, 5); ctx.lineTo(6, -8); ctx.lineTo(14, 0);
        ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (pr.kind === 'shuriken' || pr.kind === 'chakram') {
        ctx.rotate(time * 28);
        ctx.fillStyle = pr.color || '#e2e8f0';
        const r = pr.kind === 'chakram' ? 14 : 9;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, -2.5);
          ctx.lineTo(r, 0);
          ctx.lineTo(0, 2.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, pr.kind === 'chakram' ? 4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'bomb') {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = Math.floor(time * 14) % 2 === 0 ? '#ef4444' : '#facc15';
        ctx.beginPath();
        ctx.arc(0, -9, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, pr.blastRadius || 68, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pr.kind === 'dragon') {
        const angle = Math.atan2(pr.vy || 0, pr.vx || 1);
        ctx.rotate(angle);
        ctx.fillStyle = pr.color || '#fb7185';
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(4, -9);
        ctx.lineTo(-14, -5 + Math.sin(time * 24) * 3);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 5 - Math.sin(time * 24) * 3);
        ctx.lineTo(4, 9);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(6, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'orb') {
        ctx.fillStyle = pr.color || '#ec4899';
        ctx.beginPath();
        ctx.arc(0, 0, pr.r || 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, 0, (pr.r || 9) * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const angle = Math.atan2(pr.vy, pr.vx);
        ctx.rotate(angle);
        ctx.fillStyle = pr.color || '#4ade80';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-8, -4);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-8, 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawWorldParticles(ctx, particles, viewLeft = -Infinity, viewRight = Infinity) {
      ctx.save();
      for (const pt of particles) {
        if (pt.x + 80 < viewLeft || pt.x - 80 > viewRight) continue;
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;

        if (pt.kind === 'ring') {
          ctx.strokeStyle = pt.color;
          if (pt.glow) {
            ctx.globalAlpha = alpha * 0.28;
            ctx.lineWidth = Math.max(2, (pt.lineWidth || 3.5) * alpha * 2.4);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = alpha;
          }
          ctx.lineWidth = Math.max(1, (pt.lineWidth || 3.5) * alpha);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pt.kind === 'slash_arc') {
          if (global.ShadowWeaponsVFX) {
            global.ShadowWeaponsVFX.drawCrescentSlash(ctx, pt.x, pt.y, pt.facing || 1, pt.comboStep || 1, pt.size, alpha, pt.color);
            continue;
          }
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.scale(pt.facing || 1, 1);
          const startA = pt.comboStep === 2 ? -1.15 : -1.25;
          const endA = pt.comboStep === 2 ? 0.95 : 1.1;
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = (pt.comboStep === 3 ? 9 : 6) * alpha;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, pt.size, startA, endA);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.4 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, pt.size, startA + 0.15, endA - 0.15);
          ctx.stroke();
          ctx.restore();
        } else if (pt.kind === 'bolt') {
          const x1 = pt.x;
          const y1 = pt.y;
          const x2 = pt.x2 !== undefined ? pt.x2 : pt.x + 60;
          const y2 = pt.y2 !== undefined ? pt.y2 : pt.y;
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 4 * alpha;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          const steps = 6;
          for (let s = 1; s < steps; s++) {
            const t = s / steps;
            const jitter = (Math.sin(s * 17 + pt.life * 90) * 14);
            ctx.lineTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + jitter);
          }
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6 * alpha;
          ctx.stroke();
        } else if (pt.kind === 'smoke') {
          ctx.fillStyle = pt.color;
          ctx.globalAlpha = alpha * 0.42;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind === 'text') {
          ctx.font = `900 ${pt.size || 13}px Segoe UI, sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(4, 6, 12, 0.85)';
          ctx.strokeText(pt.text, pt.x, pt.y);
          ctx.fillStyle = pt.color;
          ctx.fillText(pt.text, pt.x, pt.y);
        } else if (pt.kind === 'spark') {
          const speed = Math.hypot(pt.vx || 0, pt.vy || 0);
          if (speed > 40) {
            const len = Math.min(18, speed * 0.045);
            const nx = (pt.vx || 0) / speed;
            const ny = (pt.vy || 0) / speed;
            ctx.strokeStyle = pt.color;
            ctx.lineWidth = Math.max(1.5, pt.size * 0.75);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(pt.x - nx * len, pt.y - ny * len);
            ctx.lineTo(pt.x, pt.y);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size * 0.35, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawAmbientParticles(ctx, vw, vh, theme) {
      ctx.save();
      const pt = theme.particleType;
      const density = this.pipeline ? this.pipeline.settings.particleDensity * this.pipeline.governor.getConfig().particleScale : 1;
      const count = Math.max(8, Math.floor(this.ambientParticles.length * density));
      for (let idx = 0; idx < count; idx++) {
        const p = this.ambientParticles[idx];
        const px = p.x * vw;
        const py = p.y * vh;
        ctx.globalAlpha = p.alpha;
        if (pt === 'rain' || pt === 'storm' || pt === 'neonrain') {
          ctx.strokeStyle = pt === 'neonrain'
            ? (p.phase % 2 > 1 ? 'rgba(34, 211, 238, 0.55)' : 'rgba(232, 121, 249, 0.50)')
            : 'rgba(180, 220, 255, 0.48)';
          ctx.lineWidth = pt === 'storm' ? 1.6 : 1.2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - (pt === 'storm' ? 7 : 4), py + 16);
          ctx.stroke();
        } else if (pt === 'snow') {
          ctx.fillStyle = 'rgba(103, 232, 249, 0.25)';
          ctx.beginPath();
          ctx.arc(px, py, p.size * 1.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e0f7ff';
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.9, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt === 'dust') {
          ctx.fillStyle = 'rgba(253, 186, 116, 0.55)';
          ctx.beginPath();
          ctx.ellipse(px, py, p.size * 1.4, p.size * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt === 'firefly') {
          const glowPulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase * 2.5));
          ctx.fillStyle = p.phase % 2 > 1 ? '#bef264' : '#4ade80';
          ctx.globalAlpha = p.alpha * glowPulse * 0.24;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = p.alpha * glowPulse;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.95, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt === 'ember' || pt === 'spark' || pt === 'void' || pt === 'ash' || pt === 'starlight') {
          const col = pt === 'void'
            ? (p.phase % 2 > 1 ? '#2dd4bf' : '#a78bfa')
            : (pt === 'ash' ? '#fb7185' : theme.accent);
          ctx.fillStyle = col;
          ctx.globalAlpha = p.alpha * 0.24;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 1.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = pt === 'goldleaf' ? '#f5c451' : (pt === 'sakura' ? '#fb7185' : '#fbcfe8');
          ctx.beginPath();
          ctx.ellipse(px, py, p.size * 1.5, p.size * 0.72, p.phase, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawVignette(ctx, vw, vh) {
      const vig = this.getCachedGrad(`vig_${vw}_${vh}`, () => {
        const g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.48)');
        return g;
      });
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  global.ShadowRenderer = new ShadowRenderer();
})(typeof window !== 'undefined' ? window : globalThis);
