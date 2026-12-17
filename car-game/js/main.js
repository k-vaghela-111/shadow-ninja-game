/**
 * Main UI Controller, 4K Canvas Loop, Keyboard + Gamepad Input Manager & HUD Updater
 */
(function (global) {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const menuOverlay = document.getElementById('menu-overlay');
  const hudOverlay = document.getElementById('hud-overlay');
  const controlsModal = document.getElementById('controls-modal');
  const pauseModal = document.getElementById('pause-modal');
  const victoryModal = document.getElementById('victory-modal');
  const friendRoomModal = document.getElementById('friend-room-modal');
  const charactersPage = document.getElementById('characters-page');
  const weaponsPage = document.getElementById('weapons-page');
  const abilitiesPage = document.getElementById('abilities-page');
  const levelsPage = document.getElementById('levels-page');
  const levelSelector = document.getElementById('level-selector');
  const selectorTitle = document.getElementById('selector-title');
  const opponentGroup = document.getElementById('opponent-toggle-group');

  const STORAGE_KEY = 'kage_shadow_trials_settings_v1';
  const LEVELS_PER_PAGE = 10;

  const keys = new Set();
  // Keys pressed since the last simulation step. A very fast tap (key down AND up between two
  // 60Hz steps) would otherwise be invisible to the simulation and feel like a dropped input.
  const tapLatch = new Set();
  const isDown = (code) => keys.has(code) || tapLatch.has(code);
  const mouseAttacks = { shoot: false, slash: false };
  let selectedMode = 'race2p';
  let selectedLevelIdx = 0;
  let levelPageIdx = 0;
  let levelChosenInPage = false;
  let selectedCharacter = 'ninja';
  let selectedWeapons = ['shadow_star', 'ember_fan'];
  let selectedAbility = 'kamehameha';
  let selectingWeaponSlot = 0;
  let activeWeaponFilter = 'all';
  let p2IsAI = false;
  let onlineEnabled = false;
  let roomIntent = 'create';
  let onlineRole = null;
  let networkFrame = 0;
  let renderQuality = 'ultra'; // 'ultra' (up to 4K DPR) | 'high'
  let gameState = null;
  let lastFrameTime = 0;
  let accumulator = 0;
  let victoryShown = false;
  let cssWidth = window.innerWidth;
  let cssHeight = window.innerHeight;

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        selectedMode,
        selectedLevelIdx,
        selectedCharacter,
        selectedWeapons,
        selectedAbility,
        selectingWeaponSlot,
        p2IsAI,
        renderQuality,
        muted: !!ShadowAudio.muted
      }));
    } catch (_) {}
  }

  function applySettingsUI() {
    document.querySelectorAll('.mode-card').forEach(c => {
      c.classList.toggle('active', c.dataset.mode === selectedMode);
    });
    document.getElementById('opt-p2-human').classList.toggle('active', !p2IsAI);
    document.getElementById('opt-p2-ai').classList.toggle('active', !!p2IsAI);
    document.getElementById('opt-scale-ultra').classList.toggle('active', renderQuality === 'ultra');
    document.getElementById('opt-scale-high').classList.toggle('active', renderQuality !== 'ultra');
    const qBtn = document.getElementById('btn-quality');
    if (qBtn) qBtn.textContent = renderQuality === 'ultra' ? '4K' : 'HD';
    const aBtn = document.getElementById('btn-audio');
    if (aBtn) aBtn.textContent = ShadowAudio.muted ? '🔇' : '🔊';
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        if (['race2p', 'duel1v1', 'solo'].includes(saved.selectedMode)) selectedMode = saved.selectedMode;
        const pool = selectedMode === 'duel1v1' ? ShadowLevels.DUEL_ARENAS : ShadowLevels.RACE_LEVELS;
        if (Number.isInteger(saved.selectedLevelIdx) && saved.selectedLevelIdx >= 0 && saved.selectedLevelIdx < pool.length) {
          selectedLevelIdx = saved.selectedLevelIdx;
        }
        if (saved.selectedCharacter) selectedCharacter = ShadowEntities.getCharacter(saved.selectedCharacter).id;
        if (Array.isArray(saved.selectedWeapons) && saved.selectedWeapons.length === 2) {
          selectedWeapons = saved.selectedWeapons.map(id => ShadowEntities.getWeapon(id).id);
        }
        if (saved.selectedAbility) selectedAbility = ShadowEntities.getAbility(saved.selectedAbility).id;
        if (saved.selectingWeaponSlot === 0 || saved.selectingWeaponSlot === 1) selectingWeaponSlot = saved.selectingWeaponSlot;
        if (typeof saved.p2IsAI === 'boolean') p2IsAI = saved.p2IsAI;
        if (saved.renderQuality === 'ultra' || saved.renderQuality === 'high') renderQuality = saved.renderQuality;
        if (typeof saved.muted === 'boolean') ShadowAudio.setMuted(saved.muted);
      }
    } catch (_) {}
    applySettingsUI();
  }

  // Atmospheric demo preview state behind main menu
  let bgPreviewState = null;

  function resizeCanvas() {
    cssWidth = window.innerWidth;
    cssHeight = window.innerHeight;
    const area = Math.max(1, cssWidth * cssHeight);
    const gov = global.ShadowRenderer && global.ShadowRenderer.pipeline ? global.ShadowRenderer.pipeline.governor : null;
    const cfg = gov ? gov.getConfig() : null;
    const tier = gov ? gov.getEffectiveTier() : (renderQuality === 'ultra' ? 'ultra' : 'high');
    const pixelCap = tier === 'ultra' ? 8300000 : (tier === 'high' ? 2300000 : (tier === 'medium' ? 1400000 : 950000));
    const maxDpr = cfg ? cfg.maxDpr : (renderQuality === 'ultra' ? 2.0 : 1.0);
    const resScale = cfg ? cfg.resScale : 1.0;
    const rawDpr = (renderQuality === 'high' ? 1.0 : Math.min(window.devicePixelRatio || 1, maxDpr)) * resScale;
    const dpr = Math.max(0.65, Math.min(rawDpr, Math.sqrt(pixelCap / area)));
    canvas.width = Math.max(1, Math.floor(cssWidth * dpr));
    canvas.height = Math.max(1, Math.floor(cssHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (global.ShadowHUD) global.ShadowHUD.resize(cssWidth, cssHeight, Math.min(1.25, dpr));
  }

  function renderLevelSelector() {
    const pool = selectedMode === 'duel1v1' ? ShadowLevels.DUEL_ARENAS : ShadowLevels.RACE_LEVELS;
    if (selectedLevelIdx >= pool.length) selectedLevelIdx = 0;
    const totalPages = Math.max(1, Math.ceil(pool.length / LEVELS_PER_PAGE));
    if (levelPageIdx >= totalPages) levelPageIdx = totalPages - 1;
    if (levelPageIdx < 0) levelPageIdx = 0;

    const activeLvl = pool[selectedLevelIdx];
    const kindLabel = selectedMode === 'duel1v1' ? 'ARENA' : 'REALM';
    selectorTitle.textContent = selectedMode === 'duel1v1'
      ? 'SELECTED 1v1 SHADOW ARENA (3 ARENAS)'
      : `SELECTED REALM (${pool.length} UNIQUE PUZZLE LEVELS)`;
    document.getElementById('levels-count-badge').textContent = `${pool.length} ${selectedMode === 'duel1v1' ? 'ARENAS' : 'LEVELS'}`;
    document.getElementById('menu-level-summary').innerHTML =
      `<strong style="color:#4ade80">${kindLabel} ${activeLvl.number} · ${activeLvl.shortName}</strong> <small>(${activeLvl.subtitle})</small>`;

    document.getElementById('levels-page-title').textContent = selectedMode === 'duel1v1' ? '🗺️ SELECT 1v1 ARENA' : '🗺️ SELECT LEVEL / REALM';
    const startIdx = levelPageIdx * LEVELS_PER_PAGE;
    const endIdx = Math.min(pool.length, startIdx + LEVELS_PER_PAGE);
    document.getElementById('levels-page-subtitle').textContent =
      `Showing ${kindLabel.toLowerCase()}s ${startIdx + 1}–${endIdx} of ${pool.length} (${LEVELS_PER_PAGE} per page).`;

    opponentGroup.classList.toggle('hidden', selectedMode === 'solo');
    document.getElementById('online-options-group').classList.toggle('hidden', selectedMode === 'solo');
    document.querySelectorAll('.room-intent-btn').forEach(button => {
      button.classList.toggle('active', selectedMode === 'duel1v1' && button.dataset.intent === roomIntent);
    });

    levelSelector.innerHTML = '';
    for (let idx = startIdx; idx < endIdx; idx++) {
      const lvl = pool[idx];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-card ${idx === selectedLevelIdx ? 'active' : ''}`;
      btn.innerHTML = `
        <div class="lvl-tag">${kindLabel} ${lvl.number}</div>
        <div class="lvl-name">${lvl.shortName}</div>
        <div class="lvl-desc">${lvl.subtitle}</div>
      `;
      btn.addEventListener('click', () => {
        selectedLevelIdx = idx;
        levelChosenInPage = true;
        saveSettings();
        renderLevelSelector();
        initMenuPreview();
      });
      levelSelector.appendChild(btn);
    }

    const backBtn = document.getElementById('btn-levels-back');
    const startBtn = document.getElementById('btn-levels-start');
    backBtn.classList.toggle('hidden', levelChosenInPage);
    startBtn.classList.toggle('hidden', !levelChosenInPage);
    startBtn.textContent = `▶ START ${kindLabel} ${activeLvl.number}`;

    const prevBtn = document.getElementById('btn-levels-prev');
    const nextBtn = document.getElementById('btn-levels-next');
    prevBtn.disabled = levelPageIdx <= 0;
    nextBtn.disabled = levelPageIdx >= totalPages - 1;
    document.getElementById('levels-page-status').textContent = `PAGE ${levelPageIdx + 1} / ${totalPages}`;

    const dotsWrap = document.getElementById('levels-page-dots');
    dotsWrap.innerHTML = '';
    for (let p = 0; p < totalPages; p++) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = `pill-btn ${p === levelPageIdx ? 'active' : ''}`;
      const pStart = p * LEVELS_PER_PAGE + 1;
      const pEnd = Math.min(pool.length, (p + 1) * LEVELS_PER_PAGE);
      pBtn.textContent = `${pStart}-${pEnd}`;
      pBtn.addEventListener('click', () => {
        levelPageIdx = p;
        renderLevelSelector();
      });
      dotsWrap.appendChild(pBtn);
    }
  }

  function matchesWeaponFilter(weapon, filter) {
    if (filter === 'all') return true;
    if (filter === 'pierce') return !!(weapon.pierce || weapon.pierceShield || weapon.kind === 'dragon');
    if (filter === 'homing') return !!weapon.homing;
    if (filter === 'spread') return (weapon.count || 1) > 1 || !!weapon.blastRadius;
    if (filter === 'boomerang') return !!weapon.returnAccel || !!weapon.bounces;
    return true;
  }

  function renderLoadoutSelector() {
    const charGrid = document.getElementById('character-loadout-grid');
    const weaponGrid = document.getElementById('weapon-loadout-grid');
    const abilityGrid = document.getElementById('ability-loadout-grid');
    const characters = ShadowEntities.CHARACTER_LIBRARY;
    const weapons = ShadowEntities.WEAPON_LIBRARY;
    const abilities = ShadowEntities.ABILITY_LIBRARY;

    const ch = ShadowEntities.getCharacter(selectedCharacter);
    const w0 = ShadowEntities.getWeapon(selectedWeapons[0]);
    const w1 = ShadowEntities.getWeapon(selectedWeapons[1]);
    const ab = ShadowEntities.getAbility(selectedAbility);

    document.getElementById('characters-count-badge').textContent = `${characters.length} FIGHTERS`;
    document.getElementById('weapons-count-badge').textContent = `${weapons.length} WEAPONS`;
    document.getElementById('abilities-count-badge').textContent = `${abilities.length} JUTSU`;
    document.getElementById('menu-character-summary').innerHTML =
      `<span style="color:${ch.color}">${ch.icon} ${ch.name}</span> <small>(${ch.title})</small>`;
    document.getElementById('menu-weapons-summary').innerHTML =
      `<span style="color:${w0.color}">1: ${w0.icon} ${w0.name}</span> · <span style="color:${w1.color}">2: ${w1.icon} ${w1.name}</span>`;
    document.getElementById('menu-ability-summary').innerHTML =
      `<span style="color:${ab.color}">${ab.icon} ${ab.name}</span> <small>(${ab.description})</small>`;

    charGrid.innerHTML = '';
    characters.forEach(char => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `loadout-card ${selectedCharacter === char.id ? 'selected' : ''}`;
      card.style.setProperty('--card-color', char.color);
      card.innerHTML = `<span class="loadout-icon">${char.icon}</span><strong>${char.name}</strong><small>${char.description}</small><div class="loadout-meta"><span class="loadout-stat-pill">${char.title}</span></div><em>${selectedCharacter === char.id ? 'SELECTED FIGHTER' : 'SELECT CHARACTER'}</em>`;
      card.addEventListener('click', () => {
        selectedCharacter = char.id;
        saveSettings();
        renderLoadoutSelector();
        initMenuPreview();
      });
      charGrid.appendChild(card);
    });

    for (let index = 0; index < 2; index++) {
      const weapon = ShadowEntities.getWeapon(selectedWeapons[index]);
      const slot = document.getElementById(`weapon-slot-${index}`);
      slot.classList.toggle('active', selectingWeaponSlot === index);
      slot.innerHTML = `SLOT ${index + 1}: <span style="color:${weapon.color}">${weapon.icon} ${weapon.name}</span>`;
    }

    weaponGrid.innerHTML = '';
    weapons.filter(w => matchesWeaponFilter(w, activeWeaponFilter)).forEach(weapon => {
      const card = document.createElement('button');
      const activeSlot = selectedWeapons.indexOf(weapon.id);
      card.type = 'button';
      card.className = `loadout-card ${activeSlot >= 0 ? 'selected' : ''}`;
      card.style.setProperty('--card-color', weapon.color);
      const tags = [];
      tags.push(`DMG ${weapon.damage}`);
      if (weapon.count > 1) tags.push(`${weapon.count}× SHOT`);
      if (weapon.pierce || weapon.pierceShield) tags.push('PIERCE');
      if (weapon.homing) tags.push('HOMING');
      if (weapon.returnAccel) tags.push('RETURN');
      if (weapon.blastRadius) tags.push('BLAST');
      if (weapon.slowTimer) tags.push('FROST SLOW');
      if (weapon.poisonTimer) tags.push('VENOM');
      if (weapon.stunTimer) tags.push('STUN');
      if (weapon.bounces) tags.push('RICOCHET');
      if (weapon.chakraGain) tags.push(`+${weapon.chakraGain} CHAKRA`);
      card.innerHTML = `<span class="loadout-icon">${weapon.icon}</span><strong>${weapon.name}</strong><small>${weapon.trait || weapon.kind}</small><div class="loadout-meta">${tags.map(t => `<span class="loadout-stat-pill">${t}</span>`).join('')}</div><em>${activeSlot >= 0 ? `EQUIPPED SLOT ${activeSlot + 1}` : `EQUIP TO SLOT ${selectingWeaponSlot + 1}`}</em>`;
      card.addEventListener('click', () => {
        if (activeSlot >= 0) {
          selectingWeaponSlot = activeSlot;
        } else {
          selectedWeapons[selectingWeaponSlot] = weapon.id;
          selectingWeaponSlot = selectingWeaponSlot === 0 ? 1 : 0;
        }
        saveSettings();
        renderLoadoutSelector();
      });
      weaponGrid.appendChild(card);
    });

    abilityGrid.innerHTML = '';
    abilities.forEach(ability => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `loadout-card ${selectedAbility === ability.id ? 'selected' : ''}`;
      card.style.setProperty('--card-color', ability.color);
      const durPill = ability.duration ? `<span class="loadout-stat-pill">${ability.duration}s DURATION</span>` : '<span class="loadout-stat-pill">INSTANT BURST</span>';
      const cdPill = `<span class="loadout-stat-pill">${ability.cooldown || 15}s CD</span>`;
      card.innerHTML = `<span class="loadout-icon">${ability.icon}</span><strong>${ability.name}</strong><small>${ability.description}</small><div class="loadout-meta">${durPill}${cdPill}</div><em>${selectedAbility === ability.id ? 'EQUIPPED JUTSU' : 'SELECT ABILITY'}</em>`;
      card.addEventListener('click', () => {
        selectedAbility = ability.id;
        saveSettings();
        renderLoadoutSelector();
      });
      abilityGrid.appendChild(card);
    });
  }

  function initMenuPreview() {
    bgPreviewState = ShadowEngine.createGameState({
      mode: selectedMode,
      levelIndex: selectedLevelIdx,
      p2IsAI: true,
      loadout: { character: selectedCharacter, weapons: selectedWeapons, ability: selectedAbility }
    });
    if (bgPreviewState) {
      bgPreviewState.splitScreen = false;
      bgPreviewState._isMenuPreview = true;
    }
  }

  function launchGame() {
    ShadowAudio.init();
    ShadowAudio.startMusic(selectedMode === 'duel1v1' ? 'duel' : 'action');

    gameState = ShadowEngine.createGameState({
      mode: selectedMode,
      levelIndex: selectedLevelIdx,
      p2IsAI: onlineEnabled ? false : p2IsAI,
      loadout: { character: selectedCharacter, weapons: selectedWeapons, ability: selectedAbility }
    });
    if (global.ShadowEnvironment && global.ShadowRenderer) {
      global.ShadowEnvironment.prewarmTerrain(gameState, (c, s, th, tm, vl, vr) => ShadowRenderer.drawSolid(c, s, th, tm, vl, vr));
    }
    victoryShown = false;

    menuOverlay.classList.add('hidden');
    charactersPage.classList.add('hidden');
    weaponsPage.classList.add('hidden');
    abilitiesPage.classList.add('hidden');
    levelsPage.classList.add('hidden');
    pauseModal.classList.add('hidden');
    victoryModal.classList.add('hidden');
    hudOverlay.classList.remove('hidden');

    // Configure minimal HUD for mode (HP, Lives, Ability CC only)
    const isSolo = selectedMode === 'solo';
    document.getElementById('hud-p2-panel').classList.toggle('hidden', isSolo);
  }

  function startGame() {
    if (!onlineEnabled) {
      launchGame();
      return;
    }
    if (selectedMode === 'solo') {
      showToast('Online play needs a 2-player race or duel.');
      return;
    }
    // Restarting while connected preserves the assigned host/guest role.
    if (onlineRole) {
      launchGame();
      return;
    }
    const roomField = document.getElementById('online-room');
    const room = roomField.value.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
    if (!room) {
      showToast('Create a private room or enter your friend\'s code first.');
      roomField.focus();
      return;
    }
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const serverUrl = `${protocol}//${location.host}`;
    showToast(`CONNECTING TO ROOM ${room.toUpperCase()}...`);
    ShadowNetwork.join({
      url: serverUrl,
      room,
      intent: roomIntent,
      onReady: (role) => {
        onlineRole = role;
        friendRoomModal.classList.add('hidden');
        launchGame();
      },
      onState: (snapshot) => {
        if (onlineRole !== 'guest') return;
        // Snapshots have no functions after JSON transport; restore the hooks the engine expects.
        snapshot.sound = (name) => ShadowAudio.play(name);
        snapshot.shake = () => {};
        snapshot.p2IsAI = false;
        gameState = snapshot;
      },
      onStatus: (text) => { document.getElementById('friend-room-status').textContent = text; showToast(text); }
    });
  }

  let toastTimeout = null;
  function showToast(text) {
    const toast = document.getElementById('banner-toast');
    toast.textContent = text;
    toast.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.add('hidden'), 2600);
  }

  function readOnlineLocalInput() {
    // Each online player uses their own computer. Both movement layouts are aliases
    // for the local character; no local key ever controls the remote character.
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    const local = {
      left: isDown('KeyA') || isDown('ArrowLeft') || (pad && pad.axes[0] < -0.35),
      right: isDown('KeyD') || isDown('ArrowRight') || (pad && pad.axes[0] > 0.35),
      jump: isDown('KeyW') || isDown('ArrowUp') || isDown('Space') || (pad && pad.buttons[0]?.pressed),
      down: isDown('KeyS') || isDown('ArrowDown') || (pad && pad.axes[1] > 0.5),
      shoot: mouseAttacks.shoot || isDown('KeyF') || isDown('KeyJ') || (pad && pad.buttons[2]?.pressed),
      slash: mouseAttacks.slash || isDown('KeyG') || isDown('KeyK') || (pad && pad.buttons[3]?.pressed),
      swap: isDown('KeyQ') || isDown('KeyM') || (pad && pad.buttons[4]?.pressed),
      dash: isDown('KeyH') || (pad && pad.buttons[1]?.pressed),
      ult: isDown('KeyE') || isDown('KeyR') || (pad && pad.buttons[5]?.pressed)
    };
    tapLatch.clear();
    return local;
  }

  function readInputs() {
    if (onlineEnabled && onlineRole) {
      const local = readOnlineLocalInput();
      mouseAttacks.shoot = false;
      mouseAttacks.slash = false;
      return onlineRole === 'host' ? [local, {}] : [{}, local];
    }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad1 = pads[0];
    const pad2 = pads[1];
    const solo = selectedMode === 'solo';
    const mouseControlsP2 = onlineEnabled && onlineRole === 'guest';

    const p1 = {
      left: isDown('KeyA') || (solo && isDown('ArrowLeft')) || (pad1 && pad1.axes[0] < -0.35),
      right: isDown('KeyD') || (solo && isDown('ArrowRight')) || (pad1 && pad1.axes[0] > 0.35),
      jump: isDown('KeyW') || (solo && (isDown('Space') || isDown('ArrowUp'))) || (pad1 && pad1.buttons[0]?.pressed),
      down: isDown('KeyS') || (solo && isDown('ArrowDown')) || (pad1 && pad1.axes[1] > 0.5),
      shoot: (!mouseControlsP2 && mouseAttacks.shoot) || isDown('KeyF') || (solo && isDown('KeyJ')) || (pad1 && pad1.buttons[2]?.pressed),
      slash: (!mouseControlsP2 && mouseAttacks.slash) || isDown('KeyG') || (solo && isDown('KeyK')) || (pad1 && pad1.buttons[3]?.pressed),
      swap: isDown('KeyQ') || (pad1 && pad1.buttons[4]?.pressed),
      dash: isDown('KeyH') || (pad1 && pad1.buttons[1]?.pressed),
      ult: isDown('KeyE') || isDown('KeyR') || (pad1 && pad1.buttons[5]?.pressed)
    };

    const p2 = {
      left: isDown('ArrowLeft') || (pad2 && pad2.axes[0] < -0.35),
      right: isDown('ArrowRight') || (pad2 && pad2.axes[0] > 0.35),
      jump: isDown('ArrowUp') || (pad2 && pad2.buttons[0]?.pressed),
      down: isDown('ArrowDown') || (pad2 && pad2.axes[1] > 0.5),
      shoot: (mouseControlsP2 && mouseAttacks.shoot) || isDown('KeyK') || isDown('Numpad1') || isDown('Comma') || (pad2 && pad2.buttons[2]?.pressed),
      slash: (mouseControlsP2 && mouseAttacks.slash) || isDown('KeyL') || isDown('Numpad2') || isDown('Period') || (pad2 && pad2.buttons[3]?.pressed),
      swap: isDown('Numpad4') || isDown('KeyM') || (pad2 && pad2.buttons[4]?.pressed),
      dash: isDown('Semicolon') || isDown('Numpad3') || isDown('Slash') || (pad2 && pad2.buttons[1]?.pressed),
      ult: isDown('Quote') || isDown('Numpad0') || (pad2 && pad2.buttons[5]?.pressed)
    };

    // Clicks are one-shot actions.  This gives each click a clean attack edge
    // without making a held mouse button spam attacks every frame.
    mouseAttacks.shoot = false;
    mouseAttacks.slash = false;
    tapLatch.clear();
    return [p1, p2];
  }

  const hudCache = {
    timerEl: null,
    timerText: '',
    players: {}
  };

  function updateHUD() {
    if (!gameState) return;
    const p1 = gameState.players[0];
    const p2 = gameState.players[1];

    updatePlayerHUD(1, p1);
    if (p2) updatePlayerHUD(2, p2);

    if (gameState.winner && !victoryShown) {
      victoryShown = true;
      showVictoryModal();
    }
  }

  function updatePlayerHUD(num, p) {
    let c = hudCache.players[num];
    if (!c) {
      const prefix = num === 1 ? 'p1' : 'p2';
      c = hudCache.players[num] = {
        hpBar: document.getElementById(`${prefix}-hp-bar`),
        hpTrail: document.getElementById(`${prefix}-hp-trail`),
        abilityEl: document.getElementById(`${prefix}-ability`),
        livesEl: document.getElementById(`${prefix}-lives`),
        hpW: '',
        trailW: '',
        abilityText: '',
        abilityCol: '',
        livesCount: -1
      };
    }

    const hpScale = Math.max(0, Math.min(1, Math.round((p.hp / p.maxHp) * 1000) / 1000));
    const hpW = `scaleX(${hpScale})`;
    if (c.hpW !== hpW) {
      c.hpW = hpW;
      c.hpBar.style.transform = hpW;
    }
    if (c.hpTrail && global.ShadowHUD) {
      const ph = global.ShadowHUD.playerHud.get(p.id);
      const tVal = ph ? ph.trailHp : p.hp;
      const trailScale = Math.max(0, Math.min(1, Math.round((tVal / p.maxHp) * 1000) / 1000));
      const trailW = `scaleX(${trailScale})`;
      if (c.trailW !== trailW) {
        c.trailW = trailW;
        c.hpTrail.style.transform = trailW;
      }
    }

    const ability = ShadowEntities.getAbility(p.abilityId);
    const cooldown = Math.ceil(p.abilityCooldown || 0);
    const abilityText = cooldown > 0 ? `${ability.icon} ${ability.name}: ${cooldown}s` : `${ability.icon} ${ability.name}: READY`;
    const abilityCol = cooldown > 0 ? '#9da3b8' : ability.color;
    if (c.abilityText !== abilityText) {
      c.abilityText = abilityText;
      c.abilityEl.textContent = abilityText;
    }
    if (c.abilityCol !== abilityCol) {
      c.abilityCol = abilityCol;
      c.abilityEl.style.color = abilityCol;
    }

    if (c.livesCount !== p.lives) {
      c.livesCount = p.lives;
      let html = '';
      for (let i = 0; i < 3; i++) {
        html += `<span class="life-orb ${num === 2 ? 'p2' : ''} ${i >= p.lives ? 'lost' : ''}"></span>`;
      }
      if (p.lives > 3) {
        for (let i = 3; i < p.lives; i++) {
          html += `<span class="life-orb ${num === 2 ? 'p2' : ''}"></span>`;
        }
      }
      c.livesEl.innerHTML = html;
    }
  }

  function showVictoryModal() {
    const w = gameState.winner;
    document.getElementById('victory-kanji').textContent = w.id === 0 && selectedMode === 'solo' ? 'DEFEAT' : 'VICTORY';
    document.getElementById('victory-title').textContent = w.title;
    document.getElementById('victory-reason').textContent = w.reason;

    const p1 = gameState.players[0];
    const p2 = gameState.players[1];
    let statsHtml = `
      <div><strong>P1 KURO</strong><br/>Lives: ${p1.lives} · Enemies Slain: ${p1.kills}</div>
    `;
    if (p2) {
      statsHtml += `<div><strong>${p2.tag}</strong><br/>Lives: ${p2.lives} · Enemies Slain: ${p2.kills}</div>`;
    } else {
      const mins = String(Math.floor(gameState.time / 60)).padStart(2, '0');
      const secs = String(Math.floor(gameState.time % 60)).padStart(2, '0');
      statsHtml += `<div><strong>TIME</strong><br/>${mins}:${secs}</div>`;
    }
    document.getElementById('victory-stats').innerHTML = statsHtml;

    const pool = selectedMode === 'duel1v1' ? ShadowLevels.DUEL_ARENAS : ShadowLevels.RACE_LEVELS;
    const nextBtn = document.getElementById('btn-next-level');
    nextBtn.classList.toggle('hidden', selectedLevelIdx >= pool.length - 1);

    victoryModal.classList.remove('hidden');
  }

  function togglePause() {
    if (!gameState || gameState.winner) return;
    gameState.paused = !gameState.paused;
    releaseAllInput();
    accumulator = 0;
    lastFrameTime = 0;
    pauseModal.classList.toggle('hidden', !gameState.paused);
  }

  function returnToMenu() {
    if (onlineEnabled) {
      ShadowNetwork.leave();
      onlineRole = null;
    }
    gameState = null;
    accumulator = 0;
    lastFrameTime = 0;
    ShadowAudio.setMusicMode('ambient');
    hudOverlay.classList.add('hidden');
    pauseModal.classList.add('hidden');
    victoryModal.classList.add('hidden');
    menuOverlay.classList.remove('hidden');
    if (global.ShadowHUD) global.ShadowHUD.reset();
  }

  let loopErrorCount = 0;
  function loop(timestamp) {
    // The next frame is always scheduled, so one bad frame can never freeze the whole game.
    try {
      frame(timestamp);
      loopErrorCount = Math.max(0, loopErrorCount - 0.02);
    } catch (err) {
      loopErrorCount++;
      if (loopErrorCount < 6) console.error('Frame error (game keeps running):', err);
      lastFrameTime = timestamp;
      accumulator = 0;
      // A throw halfway through drawing leaves unbalanced ctx.save() calls (stuck clip/transform),
      // which turns every following frame blank. Reset the canvas state completely.
      try {
        if (typeof ctx.reset === 'function') ctx.reset();
        resizeCanvas();
      } catch (_) { /* ignore */ }
      // NOTE: held keys are intentionally NOT cleared here any more. Clearing them made the
      // heroes stop responding ("freeze") every time a single frame hit an error.
    }
    requestAnimationFrame(loop);
  }

  function frame(timestamp) {
    const rawDeltaMs = lastFrameTime ? (timestamp - lastFrameTime) : 16.67;
    if (!lastFrameTime) lastFrameTime = timestamp;
    // Strict dt clamp prevents physics/animation spikes after tab switches or slow frames
    const frameDt = Math.min(0.05, Math.max(0.0001, (timestamp - lastFrameTime) / 1000));
    lastFrameTime = timestamp;
    const t0 = performance.now();
    const pip = (global.ShadowRenderer && global.ShadowRenderer.pipeline) ? global.ShadowRenderer.pipeline : null;

    if (gameState) {
      const fixedStep = 1 / 60;
      const inHitStop = !onlineEnabled && pip && pip.hitStopTimer > 0 && !gameState.paused && !gameState.winner;
      const timeScale = (!onlineEnabled && pip && pip.slowMoTimer > 0 && !gameState.paused && !gameState.winner)
        ? Math.max(0.35, Math.min(1.0, pip.slowMoScale || 1.0))
        : 1.0;

      if (inHitStop) {
        accumulator = 0;
      } else {
        accumulator = Math.min(0.2, accumulator + (onlineEnabled ? frameDt : frameDt * timeScale));
      }

      if (!onlineEnabled || onlineRole === 'host') {
        // Inputs are sampled once per simulation step (not once per render frame) so a
        // one-shot click can never be consumed on a high-refresh frame that runs no step.
        while (!inHitStop && accumulator >= fixedStep) {
          if (global.ShadowRenderer && global.ShadowRenderer.capturePrevState) {
            ShadowRenderer.capturePrevState(gameState);
          }
          const inputs = readInputs();
          if (onlineEnabled) inputs[1] = ShadowNetwork.getRemoteInput();
          ShadowEngine.stepGameState(gameState, inputs, fixedStep);
          accumulator -= fixedStep;
          if (onlineEnabled && ++networkFrame % 3 === 0) ShadowNetwork.sendState(gameState);
        }
      } else {
        // Guest controls Player 2; the host sends the authoritative simulation snapshots.
        ShadowNetwork.sendInput(readInputs()[1]);
        accumulator = 0;
      }
      const alpha = Math.max(0, Math.min(1, accumulator / fixedStep));
      ShadowEngine.updateCameras(gameState, cssWidth, cssHeight, frameDt);
      if (global.ShadowHUD) global.ShadowHUD.update(gameState, frameDt);
      ShadowRenderer.render(ctx, cssWidth, cssHeight, gameState, frameDt, alpha);
      if (global.ShadowHUD && !ShadowRenderer.pipeline) {
        global.ShadowHUD.render(cssWidth, cssHeight, gameState, true);
      }
      updateHUD();
    } else if (bgPreviewState) {
      bgPreviewState.time += frameDt;
      bgPreviewState.cameras[0].x = (Math.sin(bgPreviewState.time * 0.12) * 0.5 + 0.5) * 600;
      bgPreviewState.cameras[0].y = 260;
      ShadowRenderer.render(ctx, cssWidth, cssHeight, bgPreviewState, frameDt, 1);
    }

    const renderMs = performance.now() - t0;
    if (global.ShadowRenderer && global.ShadowRenderer.pipeline) {
      // Combine JS render CPU cost with wall-clock rAF presentation interval so GPU-bound slowdowns
      // trigger the auto-quality governor before the user feels lag.
      const effectiveMs = Math.max(renderMs, rawDeltaMs > 20.5 && rawDeltaMs < 200 ? rawDeltaMs : renderMs);
      global.ShadowRenderer.pipeline.governor.recordFrame(effectiveMs);
    }
  }

  // Event Listeners
  window.addEventListener('resize', resizeCanvas);
  const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  const isTypingTarget = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

  // Clears every held key and mouse action. Called whenever the page could miss a keyup/mouseup
  // (alt-tab, tab switch, pause, right-click menu, devtools focus, OS shortcuts).
  function releaseAllInput() {
    keys.clear();
    tapLatch.clear();
    mouseAttacks.shoot = false;
    mouseAttacks.slash = false;
  }

  // Every key the game uses. The browser must never act on these (Firefox opens "Quick Find" on
  // ' and /, Space/arrows scroll the page, ...) because that steals focus and swallows the keyup,
  // which is exactly what made the heroes "freeze" while both players were mashing buttons.
  const GAME_KEY_CODES = new Set([
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyH', 'KeyE', 'KeyQ', 'KeyR', 'KeyJ', 'KeyK', 'KeyL', 'KeyM',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'Comma', 'Period', 'Slash', 'Semicolon', 'Quote',
    'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'
  ]);

  window.addEventListener('keydown', (e) => {
    if (isTypingTarget(e.target)) { keys.delete(e.code); return; }   // typing a room code must not move the ninja
    if (e.metaKey && e.code !== 'MetaLeft' && e.code !== 'MetaRight') {
      // macOS never sends keyup for keys pressed while Cmd is held; do not register them at all
      return;
    }
    if (e.ctrlKey || e.altKey) {
      // Browser shortcuts (Ctrl+F, Alt+Tab ...) swallow the matching keyup; never let them latch a key.
      if (GAME_KEY_CODES.has(e.code)) keys.delete(e.code);
      return;
    }
    if (gameState && !gameState.paused) {
      // A focused menu/HUD button would turn Space/Enter into an accidental click.
      const ae = document.activeElement;
      if (ae && ae.tagName === 'BUTTON' && typeof ae.blur === 'function') ae.blur();
    }
    if (!e.repeat) tapLatch.add(e.code);
    keys.add(e.code);
    if (e.code === 'Escape' && !e.repeat && gameState && !gameState.winner) {
      togglePause();
    }
    if (gameState && GAME_KEY_CODES.has(e.code)) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') keys.clear();
    // stop Space from "clicking" whichever menu button still has focus
    if (gameState && GAME_KEY_CODES.has(e.code) && !isTypingTarget(e.target)) e.preventDefault();
  });
  window.addEventListener('blur', () => { releaseAllInput(); lastFrameTime = 0; accumulator = 0; });
  window.addEventListener('focus', () => { releaseAllInput(); lastFrameTime = 0; accumulator = 0; });
  // Rapid mouse clicking must not start a text selection or an image drag (that steals the mouseup).
  document.addEventListener('selectstart', (e) => { if (gameState && !isTypingTarget(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (gameState) e.preventDefault(); });
  window.addEventListener('pagehide', () => { releaseAllInput(); lastFrameTime = 0; accumulator = 0; });
  document.addEventListener('visibilitychange', () => {
    lastFrameTime = 0;
    accumulator = 0;
    if (document.hidden) {
      releaseAllInput();
      if (gameState && !gameState.winner && !gameState.paused) togglePause();   // auto-pause when you leave the tab
    }
  });
  const gameShell = document.getElementById('game-shell') || canvas;
  window.addEventListener('contextmenu', (e) => { if (gameState) e.preventDefault(); });
  gameShell.addEventListener('mousedown', (e) => {
    if (!gameState || gameState.paused || gameState.winner) return;
    if (e.target && e.target.closest && e.target.closest('button, input, select, .overlay-screen:not(.hidden)')) return;
    if (e.button === 0) mouseAttacks.shoot = true;
    if (e.button === 2) mouseAttacks.slash = true;
    if (e.button === 0 || e.button === 2) e.preventDefault();
  });
  gameShell.addEventListener('contextmenu', (e) => { if (gameState) e.preventDefault(); });

  function createRoomCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint32Array(8);
    crypto.getRandomValues(bytes);
    const code = Array.from(bytes, value => alphabet[value % alphabet.length]).join('');
    roomIntent = 'create';
    document.getElementById('online-room').value = code;
    if (!onlineEnabled) document.getElementById('opt-online').click();
    renderLevelSelector();
    document.getElementById('friend-room-status').textContent = `Room created. Share ${code} with your friend, then connect.`;
  }

  function joinRoom() {
    roomIntent = 'join';
    if (!onlineEnabled) document.getElementById('opt-online').click();
    document.getElementById('online-room').value = '';
    renderLevelSelector();
    document.getElementById('online-room').focus();
    document.getElementById('friend-room-status').textContent = 'Enter the room password your friend shared with you.';
  }

  async function copyRoomCode() {
    const field = document.getElementById('online-room');
    const code = field.value.trim();
    if (!code) { createRoomCode(); return; }
    try {
      await navigator.clipboard.writeText(code);
      showToast(`ROOM CODE ${code} COPIED.`);
    } catch (_) {
      field.focus();
      field.select();
      document.execCommand('copy');
      showToast(`ROOM CODE ${code} SELECTED — COPY IT.`);
    }
  }

  document.querySelectorAll('.mode-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.mode-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      selectedMode = card.dataset.mode;
      selectedLevelIdx = 0;
      levelPageIdx = 0;
      saveSettings();
      renderLevelSelector();
      initMenuPreview();
    });
  });

  document.getElementById('opt-p2-human').addEventListener('click', (e) => {
    p2IsAI = false;
    e.target.classList.add('active');
    document.getElementById('opt-p2-ai').classList.remove('active');
    saveSettings();
  });
  document.getElementById('opt-p2-ai').addEventListener('click', (e) => {
    p2IsAI = true;
    e.target.classList.add('active');
    document.getElementById('opt-p2-human').classList.remove('active');
    saveSettings();
  });

  document.getElementById('opt-online').addEventListener('click', (e) => {
    onlineEnabled = !onlineEnabled;
    e.currentTarget.classList.toggle('active', onlineEnabled);
    if (onlineEnabled) {
      p2IsAI = false;
      document.getElementById('opt-p2-human').classList.add('active');
      document.getElementById('opt-p2-ai').classList.remove('active');
    }
  });
  document.getElementById('btn-play-with-friend').addEventListener('click', () => {
    if (selectedMode === 'solo') {
      document.getElementById('card-duel1v1').click();
    }
    friendRoomModal.classList.remove('hidden');
  });
  document.getElementById('btn-close-friend-room').addEventListener('click', () => friendRoomModal.classList.add('hidden'));
  document.getElementById('btn-modal-create').addEventListener('click', createRoomCode);
  document.getElementById('btn-modal-join').addEventListener('click', joinRoom);
  document.getElementById('btn-connect-room').addEventListener('click', () => {
    const code = document.getElementById('online-room').value.trim();
    if (!code) {
      document.getElementById('friend-room-status').textContent = 'Enter a room password first.';
      return;
    }
    if (selectedMode !== 'duel1v1') document.getElementById('card-duel1v1').click();
    onlineEnabled = true;
    document.getElementById('opt-online').classList.add('active');
    document.getElementById('friend-room-status').textContent = 'Connecting to room…';
    startGame();
  });
  document.getElementById('btn-create-room').addEventListener('click', createRoomCode);
  document.getElementById('btn-join-room').addEventListener('click', joinRoom);
  document.getElementById('btn-copy-room').addEventListener('click', copyRoomCode);
  function openLoadoutPage(page) {
    menuOverlay.classList.toggle('hidden', page !== 'menu');
    charactersPage.classList.toggle('hidden', page !== 'characters');
    weaponsPage.classList.toggle('hidden', page !== 'weapons');
    abilitiesPage.classList.toggle('hidden', page !== 'abilities');
    levelsPage.classList.toggle('hidden', page !== 'levels');
    if (page === 'levels') {
      levelChosenInPage = false;
      levelPageIdx = Math.floor(selectedLevelIdx / LEVELS_PER_PAGE);
      renderLevelSelector();
    } else {
      renderLoadoutSelector();
    }
  }
  document.getElementById('btn-open-characters-page').addEventListener('click', () => openLoadoutPage('characters'));
  document.getElementById('btn-open-weapons-page').addEventListener('click', () => openLoadoutPage('weapons'));
  document.getElementById('btn-open-abilities-page').addEventListener('click', () => openLoadoutPage('abilities'));
  document.getElementById('btn-open-levels-page').addEventListener('click', () => openLoadoutPage('levels'));
  document.getElementById('btn-levels-back').addEventListener('click', () => openLoadoutPage('menu'));
  document.getElementById('btn-levels-start').addEventListener('click', startGame);
  document.getElementById('btn-levels-prev').addEventListener('click', () => {
    if (levelPageIdx > 0) {
      levelPageIdx -= 1;
      renderLevelSelector();
    }
  });
  document.getElementById('btn-levels-next').addEventListener('click', () => {
    const pool = selectedMode === 'duel1v1' ? ShadowLevels.DUEL_ARENAS : ShadowLevels.RACE_LEVELS;
    const totalPages = Math.max(1, Math.ceil(pool.length / LEVELS_PER_PAGE));
    if (levelPageIdx < totalPages - 1) {
      levelPageIdx += 1;
      renderLevelSelector();
    }
  });
  document.getElementById('btn-characters-back').addEventListener('click', () => openLoadoutPage('menu'));
  document.getElementById('btn-characters-to-weapons').addEventListener('click', () => openLoadoutPage('weapons'));
  document.getElementById('btn-weapons-back').addEventListener('click', () => openLoadoutPage('menu'));
  document.getElementById('btn-abilities-back').addEventListener('click', () => openLoadoutPage('menu'));
  document.getElementById('btn-weapons-to-abilities').addEventListener('click', () => openLoadoutPage('abilities'));
  document.getElementById('btn-abilities-to-weapons').addEventListener('click', () => openLoadoutPage('weapons'));
  document.querySelectorAll('#weapon-filter-bar [data-wfilter]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeWeaponFilter = btn.dataset.wfilter;
      document.querySelectorAll('#weapon-filter-bar [data-wfilter]').forEach(b => b.classList.toggle('active', b === btn));
      renderLoadoutSelector();
    });
  });

  document.getElementById('weapon-slot-0').addEventListener('click', () => {
    selectingWeaponSlot = 0;
    saveSettings();
    renderLoadoutSelector();
  });
  document.getElementById('weapon-slot-1').addEventListener('click', () => {
    selectingWeaponSlot = 1;
    saveSettings();
    renderLoadoutSelector();
  });

  document.getElementById('opt-scale-ultra').addEventListener('click', (e) => {
    renderQuality = 'ultra';
    e.target.classList.add('active');
    document.getElementById('opt-scale-high').classList.remove('active');
    const qBtn = document.getElementById('btn-quality');
    if (qBtn) qBtn.textContent = '4K';
    if (global.ShadowRenderer?.pipeline) global.ShadowRenderer.pipeline.governor.setManualQuality('auto');
    saveSettings();
    resizeCanvas();
  });
  document.getElementById('opt-scale-high').addEventListener('click', (e) => {
    renderQuality = 'high';
    e.target.classList.add('active');
    document.getElementById('opt-scale-ultra').classList.remove('active');
    const qBtn = document.getElementById('btn-quality');
    if (qBtn) qBtn.textContent = 'HD';
    if (global.ShadowRenderer?.pipeline) global.ShadowRenderer.pipeline.governor.setManualQuality('high');
    saveSettings();
    resizeCanvas();
  });

  // Visual & Comfort Settings Modal
  const visualsModal = document.getElementById('visuals-modal');
  function syncVisualsUI() {
    const pip = global.ShadowRenderer?.pipeline;
    if (!pip) return;
    const s = pip.settings;
    const qSel = document.getElementById('vis-quality');
    if (qSel) qSel.value = s.quality;
    const bChk = document.getElementById('vis-bloom');
    if (bChk) bChk.checked = !!s.bloom;
    const mChk = document.getElementById('vis-motion-blur');
    if (mChk) mChk.checked = !!s.motionBlur;
    const shRng = document.getElementById('vis-shake');
    if (shRng) {
      shRng.value = Math.round(s.screenShake * 100);
      document.getElementById('vis-shake-val').textContent = `${shRng.value}%`;
    }
    const flRng = document.getElementById('vis-flash');
    if (flRng) {
      flRng.value = Math.round(s.flashIntensity * 100);
      document.getElementById('vis-flash-val').textContent = `${flRng.value}%`;
    }
    const ptRng = document.getElementById('vis-particles');
    if (ptRng) {
      ptRng.value = Math.round(s.particleDensity * 100);
      document.getElementById('vis-particles-val').textContent = `${ptRng.value}%`;
    }
    const info = document.getElementById('visuals-backend-info');
    if (info) {
      const tier = pip.governor.getEffectiveTier().toUpperCase();
      info.textContent = `Pipeline: ${pip.getBackendName()} · Active Tier: ${tier}${s.reducedMotion ? ' · Reduced Motion Active' : ''}`;
    }
  }
  function openVisualsModal() {
    syncVisualsUI();
    visualsModal?.classList.remove('hidden');
  }
  document.getElementById('btn-open-visuals')?.addEventListener('click', openVisualsModal);
  document.getElementById('btn-pause-visuals')?.addEventListener('click', openVisualsModal);
  document.getElementById('btn-close-visuals')?.addEventListener('click', () => visualsModal?.classList.add('hidden'));
  document.getElementById('btn-visuals-done')?.addEventListener('click', () => visualsModal?.classList.add('hidden'));
  document.getElementById('vis-quality')?.addEventListener('change', (e) => {
    const pip = global.ShadowRenderer?.pipeline;
    if (!pip) return;
    pip.governor.setManualQuality(e.target.value);
    renderQuality = e.target.value === 'low' || e.target.value === 'medium' ? 'high' : 'ultra';
    applySettingsUI();
    saveSettings();
    resizeCanvas();
    syncVisualsUI();
  });
  document.getElementById('vis-bloom')?.addEventListener('change', (e) => {
    const pip = global.ShadowRenderer?.pipeline;
    if (pip) { pip.settings.bloom = !!e.target.checked; pip.settings.save(); }
  });
  document.getElementById('vis-motion-blur')?.addEventListener('change', (e) => {
    const pip = global.ShadowRenderer?.pipeline;
    if (pip) { pip.settings.motionBlur = !!e.target.checked; pip.settings.save(); }
  });
  document.getElementById('vis-shake')?.addEventListener('input', (e) => {
    const pip = global.ShadowRenderer?.pipeline;
    const v = Number(e.target.value);
    document.getElementById('vis-shake-val').textContent = `${v}%`;
    if (pip) { pip.settings.screenShake = v / 100; pip.settings.save(); }
  });
  document.getElementById('vis-flash')?.addEventListener('input', (e) => {
    const pip = global.ShadowRenderer?.pipeline;
    const v = Number(e.target.value);
    document.getElementById('vis-flash-val').textContent = `${v}%`;
    if (pip) { pip.settings.flashIntensity = v / 100; pip.settings.save(); }
  });
  document.getElementById('vis-particles')?.addEventListener('input', (e) => {
    const pip = global.ShadowRenderer?.pipeline;
    const v = Number(e.target.value);
    document.getElementById('vis-particles-val').textContent = `${v}%`;
    if (pip) { pip.settings.particleDensity = v / 100; pip.settings.save(); }
  });
  if (global.ShadowRenderer?.pipeline) {
    global.ShadowRenderer.pipeline.governor.onTierChange = () => resizeCanvas();
  }

  document.getElementById('btn-start-game').addEventListener('click', startGame);
  document.getElementById('btn-show-controls').addEventListener('click', () => controlsModal.classList.remove('hidden'));
  document.getElementById('btn-close-controls').addEventListener('click', () => controlsModal.classList.add('hidden'));

  document.getElementById('btn-pause')?.addEventListener('click', togglePause);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-restart-level').addEventListener('click', startGame);
  document.getElementById('btn-back-menu').addEventListener('click', returnToMenu);
  document.getElementById('btn-rematch').addEventListener('click', startGame);
  document.getElementById('btn-victory-menu').addEventListener('click', returnToMenu);
  document.getElementById('btn-next-level').addEventListener('click', () => {
    selectedLevelIdx += 1;
    saveSettings();
    startGame();
  });

  document.getElementById('btn-audio')?.addEventListener('click', (e) => {
    const muted = ShadowAudio.toggleMute();
    e.target.textContent = muted ? '🔇' : '🔊';
    saveSettings();
  });

  document.getElementById('btn-quality')?.addEventListener('click', (e) => {
    renderQuality = renderQuality === 'ultra' ? 'high' : 'ultra';
    e.target.textContent = renderQuality === 'ultra' ? '4K' : 'HD';
    applySettingsUI();
    saveSettings();
    resizeCanvas();
  });

  // Boot
  loadSettings();
  resizeCanvas();
  renderLevelSelector();
  renderLoadoutSelector();
  initMenuPreview();
  requestAnimationFrame(loop);
})(window);
