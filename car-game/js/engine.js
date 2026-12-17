/**
 * Fixed-Timestep Simulation Engine & Split-Screen / Dynamic Duel Camera
 * Exported for both browser (window.ShadowEngine) and Node.js testing.
 */
(function (global) {
  'use strict';

  const Levels = global.ShadowLevels || (typeof require !== 'undefined' ? require('./levels.js') : null);
  const Entities = global.ShadowEntities || (typeof require !== 'undefined' ? require('./entities.js') : null);

  function createGameState(options = {}) {
    const mode = options.mode || 'race2p'; // 'race2p' | 'duel1v1' | 'solo'
    const levelIndex = options.levelIndex || 0;
    const p2IsAI = !!options.p2IsAI;
    const soundFn = options.soundFn || (global.ShadowAudio ? (name) => global.ShadowAudio.play(name) : () => {});

    const pool = mode === 'duel1v1' ? Levels.DUEL_ARENAS : Levels.RACE_LEVELS;
    const def = pool[levelIndex % pool.length];
    const level = Levels.cloneLevel(def);

    const p1Loadout = options.loadout || {};
    const p1Char = Entities.getCharacter ? Entities.getCharacter(p1Loadout.character) : { color: '#ff3b5c' };
    const p2CharId = options.p2Character || (p1Loadout.character === 'beerus' ? 'goku' : (p1Loadout.character && p1Loadout.character !== 'ninja' ? 'beerus' : 'ninja'));
    const p2Loadout = { ...p1Loadout, character: p2CharId };

    const players = [
      Entities.createPlayer(1, level.p1Spawn, p1Loadout.character ? p1Char.color : '#ff3b5c', 'P1 KURO', false, p1Loadout)
    ];

    if (mode !== 'solo') {
      players.push(
        Entities.createPlayer(2, level.p2Spawn, '#2de2e6', p2IsAI ? 'AI SHADOW' : 'P2 AOI', p2IsAI, p2Loadout)
      );
    }

    const enemies = (level.enemies || []).map((e, i) => Entities.createEnemy(e, i));

    const cameras = players.map(p => ({
      x: Math.max(0, p.x - 320),
      y: Math.max(0, p.y - 240),
      zoom: 1,
      shakeMag: 0,
      shakeX: 0,
      shakeY: 0
    }));

    const state = {
      mode,
      levelIndex,
      level,
      players,
      enemies,
      projectiles: [],
      warnings: [],
      particles: [],
      clones: [],
      timeStopTimer: 0,
      timeStopOwnerId: 0,
      cameras,
      splitScreen: mode === 'race2p',
      friendlyFire: mode === 'duel1v1',
      p2IsAI,
      time: 0,
      paused: false,
      winner: null,
      sound: soundFn,
      shake: (mag) => {
        for (const c of state.cameras) {
          c.shakeMag = Math.max(c.shakeMag, mag);
        }
      }
    };

    return state;
  }

  function stepGameState(state, inputs, dt) {
    if (state.paused || state.winner) return;
    state.time += dt;

    const solids = Entities.getSolidList(state.level);

    if (state.timeStopTimer > 0) {
      state.timeStopTimer = Math.max(0, state.timeStopTimer - dt);
    }

    Entities.updateLevelMechanics(state, dt, solids);

    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      const inp = pl.isAI ? Entities.computeAIInput(state, pl, dt) : (inputs[i] || {});
      Entities.updatePlayer(state, pl, inp, dt, solids);
    }

    if (Entities.updateClones) Entities.updateClones(state, dt, solids);
    Entities.updateEnemies(state, dt, solids);
    Entities.updateProjectilesAndWarnings(state, dt, solids);
    Entities.updateParticles(state, dt);
    Entities.checkWinConditions(state);
  }

  function springStep(curr, target, vel, omega, dt) {
    const n1 = vel - (curr - target) * (omega * omega * dt);
    const n2 = 1 + omega * dt;
    const nextVel = n1 / (n2 * n2);
    return [curr + nextVel * dt, nextVel];
  }

  function updateCameraSpring(cam, targetX, targetY, omega, dt) {
    if (!cam._springInit) {
      cam.x = targetX;
      cam.y = targetY;
      cam.vx = 0;
      cam.vy = 0;
      cam.zoomPunch = 0;
      cam.trauma = 0;
      cam.shakeRot = 0;
      cam.shakePhase = 0;
      cam._springInit = true;
      return;
    }
    const cdt = Math.min(0.05, Math.max(0.0001, dt));
    // Snap cleanly on sudden arena transitions / portals (> 550 px)
    if (Math.hypot(targetX - cam.x, targetY - cam.y) > 550) {
      cam.x = targetX;
      cam.y = targetY;
      cam.vx = 0;
      cam.vy = 0;
      return;
    }
    const sx = springStep(cam.x, targetX, cam.vx || 0, omega, cdt);
    const sy = springStep(cam.y, targetY, cam.vy || 0, omega * 1.12, cdt);
    cam.x = sx[0];
    cam.vx = sx[1];
    cam.y = sy[0];
    cam.vy = sy[1];
  }

  function updateCameras(state, vw, vh, dt) {
    const cdt = Math.min(0.05, Math.max(0.0001, dt));
    if (state.splitScreen && state.players.length === 2) {
      const halfH = vh / 2;
      const baseZoom = Math.max(0.75, Math.min(1.25, vh / 920));
      for (let i = 0; i < 2; i++) {
        const pl = state.players[i];
        const cam = state.cameras[i];
        applyShake(cam, cdt);
        const zoom = baseZoom * (1 + (cam.zoomPunch || 0));
        cam.zoom = zoom;
        const viewW = vw / zoom;
        const viewH = halfH / zoom;
        const lookX = clamp((pl.vx || 0) * 0.20 + (pl.facing || 1) * 42, -110, 110);
        const lookY = clamp((pl.vy || 0) * 0.08, -42, 42);
        const targetX = clamp(pl.x + pl.w / 2 + lookX - viewW * 0.42, 0, Math.max(0, state.level.width - viewW));
        const targetY = clamp(pl.y + pl.h / 2 + lookY - viewH * 0.56, 0, Math.max(0, state.level.height - viewH));
        updateCameraSpring(cam, targetX, targetY, 8.8, cdt);
      }
    } else if (state.mode === 'duel1v1' && state.players.length === 2) {
      const p1 = state.players[0];
      const p2 = state.players[1];
      const cam = state.cameras[0];
      applyShake(cam, cdt);
      const baseZoom = Math.min(vw / state.level.width, vh / state.level.height);
      const zoom = baseZoom * (1 + (cam.zoomPunch || 0));
      cam.zoom = zoom;
      const viewW = vw / zoom;
      const viewH = vh / zoom;
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const targetX = clamp(midX - viewW / 2, 0, Math.max(0, state.level.width - viewW));
      const targetY = clamp(midY - viewH / 2, 0, Math.max(0, state.level.height - viewH));
      updateCameraSpring(cam, targetX, targetY, 7.2, cdt);
    } else {
      const pl = state.players[0];
      const cam = state.cameras[0];
      applyShake(cam, cdt);
      const baseZoom = Math.max(0.85, Math.min(1.35, vh / 780));
      const zoom = baseZoom * (1 + (cam.zoomPunch || 0));
      cam.zoom = zoom;
      const viewW = vw / zoom;
      const viewH = vh / zoom;
      const lookX = clamp((pl.vx || 0) * 0.22 + (pl.facing || 1) * 46, -120, 120);
      const lookY = clamp((pl.vy || 0) * 0.08, -45, 45);
      const targetX = clamp(pl.x + pl.w / 2 + lookX - viewW * 0.42, 0, Math.max(0, state.level.width - viewW));
      const targetY = clamp(pl.y + pl.h / 2 + lookY - viewH * 0.56, 0, Math.max(0, state.level.height - viewH));
      updateCameraSpring(cam, targetX, targetY, 9.0, cdt);
    }
  }

  function applyShake(cam, dt) {
    if (cam.shakeMag > 0.1) {
      const targetTrauma = Math.min(1, cam.shakeMag / 16);
      cam.trauma = Math.max(cam.trauma || 0, targetTrauma);
      if (cam.shakeMag >= 7) {
        cam.zoomPunch = Math.max(cam.zoomPunch || 0, Math.min(0.055, cam.shakeMag * 0.0038));
      }
      cam.shakeMag *= Math.max(0, 1 - dt * 13);
      if (cam.shakeMag <= 0.1) cam.shakeMag = 0;
    } else {
      cam.shakeMag = 0;
    }

    if ((cam.trauma || 0) > 0.005) {
      const t2 = cam.trauma * cam.trauma;
      cam.shakePhase = (cam.shakePhase || 0) + dt * 52;
      cam.shakeX = t2 * 17 * Math.sin(cam.shakePhase * 1.13 + 0.7);
      cam.shakeY = t2 * 13 * Math.sin(cam.shakePhase * 1.49 + 2.1);
      cam.shakeRot = t2 * 0.0085 * Math.sin(cam.shakePhase * 0.91);
      cam.trauma = Math.max(0, cam.trauma - dt * 2.2);
    } else {
      cam.trauma = 0;
      cam.shakeX = 0;
      cam.shakeY = 0;
      cam.shakeRot = 0;
    }

    if ((cam.zoomPunch || 0) > 0.0005) {
      cam.zoomPunch *= Math.max(0, 1 - dt * 11);
    } else {
      cam.zoomPunch = 0;
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  const exported = {
    createGameState,
    stepGameState,
    updateCameras
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  global.ShadowEngine = exported;
})(typeof window !== 'undefined' ? window : globalThis);
