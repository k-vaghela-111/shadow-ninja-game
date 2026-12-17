/**
 * Entities, Realistic Ninja Physics, 3-Hit Combo Combat, Living Enemy Shinobi AI & Puzzle Logic
 * Cleanly decoupled from DOM/Canvas so all gameplay rules can be unit-tested in Node.js.
 */
(function (global) {
  'use strict';

  const PHYSICS = {
    GRAVITY: 1920,
    MOVE_SPEED: 365,
    GROUND_ACCEL: 2700,
    GROUND_DECEL: 2300,
    AIR_ACCEL: 1750,
    AIR_DECEL: 650,
    JUMP_VEL: -660,
    DOUBLE_JUMP_VEL: -605,
    WALL_SLIDE_MAX_VY: 165,
    WALL_JUMP_VX: 390,
    WALL_JUMP_VY: -635,
    DASH_SPEED: 810,
    DASH_DURATION: 0.18,
    DASH_COOLDOWN: 0.68,
    SLIDE_SPEED: 560,
    SLIDE_DURATION: 0.30,
    SHURIKEN_COOLDOWN: 0.22,
    SLASH_COOLDOWN: 0.26,
    SLASH_DURATION: 0.17,
    MAX_FALL: 1120
  };

  // Hero health: raised by +100 (was 135 / Titan 215).
  const HERO_BASE_HP = 235;
  const HERO_GIANT_HP = 315;

  // Every weapon is free.  The loadout screen supplies two ids, and players can
  // swap their active slot during a match without ever opening the menu.
  const WEAPON_LIBRARY = [
    { id: 'shadow_star', name: 'Shadow Star', icon: '✦', color: '#e2e8f0', kind: 'shuriken', trait: 'Rapid precision kunai-star', speed: 800, damage: 1, playerDamage: 14, count: 1, spread: 0, cooldown: 0.20 },
    { id: 'ember_fan', name: 'Ember Fan', icon: '✹', color: '#fb7185', kind: 'shuriken', trait: '3-shot blazing flame burst', speed: 740, damage: 2, playerDamage: 16, count: 3, spread: 0.17, cooldown: 0.31, blastRadius: 42 },
    { id: 'frost_kunai', name: 'Frost Kunai', icon: '◆', color: '#67e8f9', kind: 'dart', trait: 'Chills & slows targets by 55%', speed: 880, damage: 2, playerDamage: 17, count: 1, spread: 0, cooldown: 0.24, slowTimer: 2.5 },
    { id: 'thunder_ring', name: 'Thunder Ring', icon: '◉', color: '#facc15', kind: 'chakram', trait: 'Returning blade arcs lightning', returnAccel: 560, zapRadius: 72, speed: 690, damage: 3, playerDamage: 22, count: 1, spread: 0, cooldown: 0.38 },
    { id: 'wind_crescent', name: 'Wind Crescent', icon: '☽', color: '#a7f3d0', kind: 'wave', trait: 'Twin piercing gale blades', pierce: true, speed: 930, damage: 2, playerDamage: 16, count: 2, spread: 0.10, cooldown: 0.30 },
    { id: 'venom_needle', name: 'Venom Needle', icon: '▸', color: '#4ade80', kind: 'dart', trait: 'Homing dart inflicts poison DoT', homing: true, poisonTimer: 3.5, speed: 980, damage: 2, playerDamage: 16, count: 1, spread: 0, cooldown: 0.34 },
    { id: 'sun_disc', name: 'Sun Disc', icon: '☀', color: '#fbbf24', kind: 'chakram', trait: 'Shield-piercing solar boomerang', pierce: true, pierceShield: true, returnAccel: 680, speed: 650, damage: 3, playerDamage: 24, count: 1, spread: 0, cooldown: 0.44 },
    { id: 'moon_orb', name: 'Moon Orb', icon: '●', color: '#c4b5fd', kind: 'orb', trait: 'Homing lunar AoE shockwave', homing: true, blastRadius: 72, speed: 560, damage: 4, playerDamage: 25, count: 1, spread: 0, cooldown: 0.46 },
    { id: 'dragon_fang', name: 'Dragon Fang', icon: '⌁', color: '#fb923c', kind: 'dragon', trait: 'Piercing dragon-fire wave', pierce: true, pierceShield: true, speed: 740, damage: 3, playerDamage: 23, count: 1, spread: 0, cooldown: 0.40 },
    { id: 'crystal_spear', name: 'Crystal Spear', icon: '▲', color: '#a5b4fc', kind: 'dart', trait: 'Heavy lance shatters shields', pierce: true, pierceShield: true, knockback: 320, speed: 800, damage: 5, playerDamage: 28, count: 1, spread: 0, cooldown: 0.52, radius: 12 },
    { id: 'phantom_cards', name: 'Phantom Cards', icon: '✧', color: '#f0abfc', kind: 'shuriken', trait: '4-card ricochet fan volley', bounces: 1, speed: 820, damage: 1, playerDamage: 12, count: 4, spread: 0.22, cooldown: 0.38 },
    { id: 'magma_bolt', name: 'Magma Bolt', icon: '⬟', color: '#f97316', kind: 'orb', trait: 'Gravity-arcing lava explosion', gravity: 410, blastRadius: 82, speed: 620, damage: 4, playerDamage: 27, count: 1, spread: 0, cooldown: 0.50 },
    { id: 'storm_arc', name: 'Storm Arc', icon: 'ϟ', color: '#38bdf8', kind: 'arc', trait: '3-bolt volley stuns enemies', stunTimer: 0.75, speed: 780, damage: 2, playerDamage: 17, count: 3, spread: 0.18, cooldown: 0.38 },
    { id: 'spirit_seal', name: 'Spirit Seal', icon: '✥', color: '#f5c451', kind: 'orb', trait: 'Homing seals siphon +6 Chakra', homing: true, chakraGain: 6, speed: 520, damage: 3, playerDamage: 22, count: 2, spread: 0.14, cooldown: 0.48 },
    { id: 'void_shard', name: 'Void Shard', icon: '✸', color: '#a855f7', kind: 'dart', trait: 'Homing piercing gravity shard', homing: true, pierce: true, pierceShield: true, vortex: true, speed: 900, damage: 4, playerDamage: 25, count: 1, spread: 0, cooldown: 0.46 }
  ];

  const ABILITY_LIBRARY = [
    { id: 'celestial_dragon', name: 'Celestial Dragon', icon: '✦', color: '#fb7185', duration: 0, cooldown: 15, description: 'Launches a five-flame dragon fan that pierces all shields.' },
    { id: 'kamehameha', name: 'Goku Kamehameha', icon: '☄', color: '#38bdf8', duration: 1.9, cooldown: 16, description: 'Charges a massive ki sphere and fires a colossal screen-sweeping Kamehameha beam.' },
    { id: 'clone_jutsu', name: 'Shadow Clone Jutsu', icon: '👥', color: '#a78bfa', duration: 15, cooldown: 18, description: 'Summons 2 autonomous shadow clones that battle alongside you for 15 seconds.' },
    { id: 'invisibility', name: 'Shadow Invisibility', icon: '👁', color: '#94a3b8', duration: 15, cooldown: 20, description: 'Vanish into pure shadow for 15 seconds; enemies cannot detect you (+18% speed).' },
    { id: 'time_stop', name: 'Chronos Time Stop', icon: '⏳', color: '#c084fc', duration: 6, cooldown: 22, description: 'Freezes all enemies and hostile projectiles in stopped time for 6 seconds.' },
    { id: 'giant_form', name: 'Titan Giant Form', icon: '👹', color: '#f59e0b', duration: 10, cooldown: 20, description: 'Transform into a colossal Titan for 10s with high HP, speed, reach, and massive damage.' },
    { id: 'frost_aegis', name: 'Frost Aegis', icon: '❄', color: '#67e8f9', duration: 1.3, cooldown: 15, description: 'Grants a crystalline barrier, brief invulnerability, and minor healing.' },
    { id: 'thunder_step', name: 'Thunder Step', icon: 'ϟ', color: '#facc15', duration: 0.5, cooldown: 15, description: 'A blinding lightning dash that shocks and blasts nearby foes.' },
    { id: 'spirit_bloom', name: 'Spirit Bloom', icon: '✿', color: '#4ade80', duration: 0.8, cooldown: 15, description: 'Restores 42 HP and 35 Chakra in a sacred lotus burst.' },
    { id: 'void_nova', name: 'Void Nova', icon: '◉', color: '#c084fc', duration: 0, cooldown: 15, description: 'Detonates a devastating close-range dimensional void blast.' },
    { id: 'rasengan', name: 'Naruto Rasengan', icon: '🌀', color: '#38bdf8', duration: 1.05, cooldown: 14, description: 'Surges forward with a high-speed spiraling chakra sphere that blasts enemies.' },
    { id: 'hollow_purple', name: 'Gojo Hollow Purple', icon: '🟣', color: '#c084fc', duration: 1.15, cooldown: 17, description: 'Fuses Red & Blue into a colossal imaginary void orb that pierces everything.' },
    { id: 'hinokami_kagura', name: 'Hinokami Kagura', icon: '🔥', color: '#fb923c', duration: 1.35, cooldown: 15, description: 'Sun Breathing Flame Dance! Sweeps blazing dragon-fire rings & scorches foes.' },
    { id: 'malevolent_shrine', name: 'Malevolent Shrine', icon: '⛩', color: '#e11d48', duration: 4.0, cooldown: 18, description: 'Sukuna Domain Expansion: rains relentless crimson dismantle slashes for 4s.' },
    { id: 'thunderclap_flash', name: 'Thunderclap & Flash', icon: '⚡', color: '#fde047', duration: 0.65, cooldown: 14, description: 'Thunder Breathing Godspeed flash dash that stuns and strikes enemies with bolts.' }
  ];

  const CHARACTER_LIBRARY = [
    { id: 'ninja', name: 'Ninja', icon: '🥷', color: '#ff3b5c', title: 'Shadow Clan Shinobi', description: 'Dark-clad master of the crimson scarf, katana arts, and shadow step.' },
    { id: 'goku', name: 'Goku', icon: '🟠', color: '#fb923c', title: 'Saiyan Martial Artist', description: 'Orange & blue turtle gi, spiky hair, and fierce golden ki aura.' },
    { id: 'doraemon', name: 'Doraemon', icon: '🔔', color: '#38bdf8', title: '22nd-Century Robot Cat', description: 'Blue & white cyber-cat with red collar, golden bell, and 4D pocket.' },
    { id: 'oggy', name: 'Oggy', icon: '🐱', color: '#60a5fa', title: 'Agile Blue Housecat', description: 'Nimble azure cat with white belly, red nose, and lively cat tail.' },
    { id: 'shinchan', name: 'Shinchan', icon: '⚡', color: '#ef4444', title: 'Mischief Action Kid', description: 'Red shirt, yellow shorts, bold eyebrows, and unstoppable energy.' },
    { id: 'chhota_bheem', name: 'Chhota Bheem', icon: '💪', color: '#f59e0b', title: 'Dholakpur Strongman', description: 'Saffron dhoti, golden armlets, tilak mark, and heroic strength.' },
    { id: 'beerus', name: 'Beerus', icon: '🟣', color: '#c084fc', title: 'God of Destruction', description: 'Sleek purple Sphynx warrior with gold Egyptian collar & destruction aura.' },
    { id: 'naruto', name: 'Naruto', icon: '🍥', color: '#f97316', title: 'Hidden Leaf Shinobi', description: 'Orange-black shinobi jumpsuit, Leaf headband, spiky blonde hair & whisker marks.' },
    { id: 'gojo', name: 'Gojo', icon: '♾️', color: '#38bdf8', title: 'Strongest Sorcerer', description: 'Dark Jujutsu high-collar uniform, spiky snow-white hair & iconic blindfold.' },
    { id: 'tanjiro', name: 'Tanjiro', icon: '🌊', color: '#10b981', title: 'Sun Breathing Slayer', description: 'Emerald checkered haori, forehead scar, hanafuda earrings & black Nichirin blade.' },
    { id: 'sukuna', name: 'Sukuna', icon: '🩸', color: '#e11d48', title: 'King of Curses', description: 'White cursed kimono, black obi, dark tattoo marks & crimson domain aura.' },
    { id: 'luffy', name: 'Luffy', icon: '🏴‍☠️', color: '#ef4444', title: 'Straw Hat Captain', description: 'Iconic woven straw hat, open red vest, chest X-scar & fearless pirate spirit.' }
  ];

  function getWeapon(id) { return WEAPON_LIBRARY.find(weapon => weapon.id === id) || WEAPON_LIBRARY[0]; }
  function getAbility(id) { return ABILITY_LIBRARY.find(ability => ability.id === id) || ABILITY_LIBRARY[0]; }
  function getCharacter(id) { return CHARACTER_LIBRARY.find(char => char.id === id) || CHARACTER_LIBRARY[0]; }

  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function approach(val, target, maxDelta) {
    if (val < target) return Math.min(target, val + maxDelta);
    if (val > target) return Math.max(target, val - maxDelta);
    return target;
  }

  function createScarf(x, y, count = 7) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      pts.push({ x: x - i * 5.5, y });
    }
    return pts;
  }

  function createPlayer(id, spawn, color, tag, isAI = false, loadout = {}) {
    const slots = Array.isArray(loadout.weapons) && loadout.weapons.length === 2
      ? loadout.weapons.map(weapon => getWeapon(weapon).id)
      : ['shadow_star', 'ember_fan'];
    return {
      id,
      tag,
      color,
      isAI,
      x: spawn.x,
      y: spawn.y,
      w: 28,
      h: 52,
      vx: 0,
      vy: 0,
      facing: id === 1 ? 1 : -1,
      onGround: false,
      wasOnGround: false,
      onWall: 0,
      crouching: false,
      slideTimer: 0,
      slideCooldown: 0,
      jumpsLeft: 2,
      spinTimer: 0,
      landTimer: 0,
      coyoteTimer: 0,
      jumpBuffer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      parryTimer: 0,
      slashTimer: 0,
      slashCooldown: 0,
      comboStep: 0,
      comboResetTimer: 0,
      throwTimer: 0,
      shurikenCooldown: 0,
      portalCooldown: 0,
      invuln: 0,
      hp: HERO_BASE_HP,
      maxHp: HERO_BASE_HP,
      lives: 3,
      chakra: 30,
      maxChakra: 100,
      shield: 0,
      weaponMode: null,
      weaponTimer: 0,
      weaponSlots: slots,
      activeWeaponIndex: 0,
      abilityId: getAbility(loadout.ability).id,
      characterId: getCharacter(loadout.character).id,
      abilityCooldown: 0,
      abilityCastTimer: 0,
      kamehamehaTimer: 0,
      kamehamehaTick: 0,
      rasenganTimer: 0,
      rasenganTick: 0,
      hollowPurpleTimer: 0,
      hinokamiTimer: 0,
      hinokamiTick: 0,
      shrineTimer: 0,
      shrineTick: 0,
      shrineX: 0,
      shrineY: 0,
      thunderFlashTimer: 0,
      invisTimer: 0,
      giantTimer: 0,
      checkpoint: { x: spawn.x, y: spawn.y },
      eliminated: false,
      kills: 0,
      runPhase: 0,
      scarf: createScarf(spawn.x + 14, spawn.y + 14, 7),
      afterimages: [],
      prevJumpDown: false,
      prevDownDown: false,
      prevShootDown: false,
      prevSlashDown: false,
      prevDashDown: false,
      prevUltDown: false,
      prevSwapDown: false,
      aiTimer: 0
    };
  }

  function createEnemy(def, idx) {
    const stats = {
      scout: { w: 28, h: 48, hp: 2, speed: 155, range: 390, cooldown: 1.55, score: 100 },
      archer: { w: 28, h: 50, hp: 3, speed: 120, range: 540, cooldown: 1.95, score: 150 },
      bomber: { w: 32, h: 46, hp: 4, speed: 175, range: 460, cooldown: 2.1, score: 220 },
      samurai: { w: 34, h: 56, hp: 6, speed: 135, range: 450, cooldown: 1.75, score: 320 },
      onmyoji: { w: 34, h: 60, hp: 10, speed: 145, range: 620, cooldown: 1.65, score: 500 },
      shogun: { w: 44, h: 74, hp: 18, speed: 165, range: 720, cooldown: 1.4, score: 1000 },
      raider: { w: 30, h: 50, hp: 5, speed: 205, range: 500, cooldown: 1.15, score: 280 },
      warden: { w: 40, h: 64, hp: 14, speed: 110, range: 580, cooldown: 1.85, score: 650 },
      shade: { w: 30, h: 52, hp: 7, speed: 245, range: 560, cooldown: 1.3, score: 420 },
      drone: { w: 34, h: 42, hp: 8, speed: 155, range: 600, cooldown: 1.55, score: 480 },
      cursed_spirit: { w: 34, h: 56, hp: 9, speed: 170, range: 580, cooldown: 1.45, score: 450 },
      demon_brute: { w: 42, h: 66, hp: 16, speed: 128, range: 520, cooldown: 1.75, score: 720 },
      anbu_captain: { w: 30, h: 52, hp: 8, speed: 235, range: 560, cooldown: 1.2, score: 480 },
      blood_kunoichi: { w: 28, h: 50, hp: 7, speed: 225, range: 550, cooldown: 1.35, score: 410 },
      pyro_alchemist: { w: 32, h: 54, hp: 9, speed: 135, range: 590, cooldown: 1.65, score: 460 },
      frost_valkyrie: { w: 34, h: 52, hp: 10, speed: 175, range: 620, cooldown: 1.45, score: 540 },
      cyber_ronin: { w: 32, h: 54, hp: 11, speed: 230, range: 560, cooldown: 1.25, score: 580 },
      plague_doctor: { w: 30, h: 54, hp: 8, speed: 140, range: 580, cooldown: 1.7, score: 430 },
      thunder_monk: { w: 34, h: 58, hp: 12, speed: 150, range: 640, cooldown: 1.55, score: 620 },
      abyss_reaper: { w: 38, h: 64, hp: 15, speed: 195, range: 640, cooldown: 1.35, score: 780 },
      eclipseLord: { w: 58, h: 90, hp: 54, speed: 185, range: 820, cooldown: 1.05, score: 3000 }
    }[def.type] || { w: 28, h: 48, hp: 2, speed: 140, range: 360, cooldown: 1.8, score: 100 };

    return {
      id: `enemy_${idx}`,
      spawnId: def.id || null,
      type: def.type,
      x: def.x,
      y: def.y,
      baseY: def.y,
      w: stats.w,
      h: stats.h,
      vx: 0,
      vy: 0,
      facing: -1,
      patrolMin: def.patrolMin,
      patrolMax: def.patrolMax,
      patrolDir: 1,
      speed: stats.speed,
      range: stats.range,
      hp: stats.hp,
      maxHp: stats.hp,
      aiState: 'patrol', // 'patrol' | 'pause' | 'engage' | 'windup' | 'attack' | 'recover'
      stateTimer: 0.4 + Math.random() * 1.1,
      attackCooldown: 0.6 + Math.random() * 0.7,
      baseCooldown: stats.cooldown,
      attackKind: 'ranged', // 'ranged' | 'melee' | 'leap' | 'blink'
      slashTimer: 0,
      throwTimer: 0,
      jumpCooldown: 0,
      blinkCooldown: 0,
      telegraphTimer: 0,
      telegraphTarget: null,
      hitFlash: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonTick: 0,
      stunTimer: 0,
      timeFrozen: false,
      onGround: false,
      runPhase: Math.random() * 6,
      scarf: createScarf(def.x + stats.w / 2, def.y + 12, 5),
      dead: false
    };
  }

  function spawnParticles(state, x, y, color, count = 10, speed = 180, glow = true, kind = 'spark') {
    if (!state.particles) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.75);
      const maxLife = kind === 'smoke' ? (0.35 + Math.random() * 0.35) : (0.24 + Math.random() * 0.32);
      state.particles.push({
        kind,
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (kind === 'smoke' ? 55 : 40),
        size: kind === 'smoke' ? (5 + Math.random() * 6) : (2 + Math.random() * 3.2),
        life: maxLife,
        maxLife,
        color,
        glow
      });
    }
  }

  function spawnRing(state, x, y, color, maxRadius = 60, duration = 0.28, lineWidth = 3.5) {
    if (!state.particles) return;
    state.particles.push({
      kind: 'ring',
      x,
      y,
      vx: 0,
      vy: 0,
      size: 6,
      maxRadius,
      lineWidth,
      life: duration,
      maxLife: duration,
      color,
      glow: true
    });
  }

  function spawnSlashArc(state, x, y, facing, comboStep, color, scale = 1) {
    if (!state.particles) return;
    state.particles.push({
      kind: 'slash_arc',
      x,
      y,
      vx: facing * 35,
      vy: 0,
      facing,
      comboStep,
      size: (comboStep === 3 ? 52 : 40) * scale,
      life: 0.22,
      maxLife: 0.22,
      color,
      glow: true
    });
  }

  function spawnCombatText(state, x, y, text, color = '#fde047') {
    if (!state.particles) return;
    state.particles.push({
      kind: 'text',
      x,
      y,
      vx: (Math.random() - 0.5) * 28,
      vy: -65,
      text,
      size: 13,
      life: 0.65,
      maxLife: 0.65,
      color,
      glow: true
    });
  }

  function spawnLightningBolt(state, x1, y1, x2, y2, color = '#facc15') {
    if (!state.particles) return;
    state.particles.push({
      kind: 'bolt',
      x: x1,
      y: y1,
      x2,
      y2,
      vx: 0,
      vy: 0,
      size: 3,
      life: 0.24,
      maxLife: 0.24,
      color,
      glow: true
    });
  }

  function getSolidList(level) {
    const list = [...level.solids];
    for (const gate of level.gates) {
      if (!gate.open) {
        list.push({ x: gate.x, y: gate.y, w: gate.w, h: gate.h, oneWay: false });
      }
    }
    for (const mp of level.movingPlatforms) {
      list.push({ x: mp.x, y: mp.y, w: mp.w, h: mp.h, oneWay: true, ref: mp });
    }
    for (const cp of level.crumblingPlatforms) {
      if (!cp.broken) {
        list.push({ x: cp.x, y: cp.y, w: cp.w, h: cp.h, oneWay: true, crumbleRef: cp });
      }
    }
    for (const cr of level.crates) {
      list.push({ x: cr.x, y: cr.y, w: cr.w, h: cr.h, oneWay: false, crateRef: cr });
    }
    return list;
  }

  function moveAndCollide(ent, dt, solids, dropThrough = false, crates = []) {
    ent.x += ent.vx * dt;
    ent.onWall = 0;
    for (const s of solids) {
      if (s.oneWay || s.crateRef === ent) continue;
      if (aabb(ent, s)) {
        if (s.crateRef && ent.id && crates.includes(s.crateRef)) {
          const pushDir = ent.vx > 0 ? 1 : -1;
          s.crateRef.vx = pushDir * 175;
        }
        if (ent.vx > 0) {
          ent.x = s.x - ent.w;
          ent.onWall = 1;
        } else if (ent.vx < 0) {
          ent.x = s.x + s.w;
          ent.onWall = -1;
        }
        ent.vx = 0;
      }
    }

    const prevBottom = ent.y + ent.h;
    ent.y += ent.vy * dt;
    ent.onGround = false;
    ent.standingOn = null;

    for (const s of solids) {
      if (s.crateRef === ent) continue;
      if (s.oneWay) {
        if (dropThrough) continue;
        if (ent.vy >= 0 && prevBottom <= s.y + 10 && aabb(ent, s)) {
          ent.y = s.y - ent.h;
          ent.vy = 0;
          ent.onGround = true;
          ent.standingOn = s;
          if (s.crumbleRef && !s.crumbleRef.triggered) {
            s.crumbleRef.triggered = true;
            s.crumbleRef.timer = 0.55;
          }
        }
      } else if (aabb(ent, s)) {
        if (ent.vy > 0) {
          ent.y = s.y - ent.h;
          ent.vy = 0;
          ent.onGround = true;
          ent.standingOn = s;
        } else if (ent.vy < 0) {
          ent.y = s.y + s.h;
          ent.vy = 0;
        }
      }
    }
  }

  function damagePlayer(state, player, amount, knockVx = 0, knockVy = -260) {
    if (player.eliminated || player.invuln > 0 || player.dashTimer > 0) return false;

    if (player.parryTimer > 0) {
      player.chakra = Math.min(player.maxChakra, player.chakra + 25);
      state.sound('parry');
      spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, '#fde047', 18, 280, true, 'spark');
      spawnRing(state, player.x + player.w / 2, player.y + player.h / 2, '#fde047', 74, 0.3, 4);
      spawnCombatText(state, player.x + player.w / 2, player.y - 12, 'PARRY!', '#fde047');
      return false;
    }

    if (player.shield > 0) {
      player.shield = 0;
      player.invuln = 0.9;
      state.sound('parry');
      spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, '#67e8f9', 18, 240, true, 'spark');
      spawnRing(state, player.x + player.w / 2, player.y + player.h / 2, '#67e8f9', 68, 0.28, 3.5);
      spawnCombatText(state, player.x + player.w / 2, player.y - 12, 'AEGIS!', '#67e8f9');
      return false;
    }

    player.hp -= amount;
    player.invuln = 0.9;
    player.vx = knockVx;
    player.vy = knockVy;
    state.sound('hurt');
    state.shake(8);
    spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, player.color, 16, 250, true, 'spark');
    spawnRing(state, player.x + player.w / 2, player.y + player.h / 2, '#ff3b5c', 48, 0.22, 3);

    if (player.hp <= 0) {
      killPlayerLife(state, player);
    }
    return true;
  }

  function killPlayerLife(state, player) {
    if (player.eliminated) return;
    player.lives -= 1;
    state.sound('hurt');
    state.shake(11);
    spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, '#ff3b5c', 26, 280);

    if (player.lives <= 0) {
      player.lives = 0;
      player.hp = 0;
      player.eliminated = true;
      checkWinConditions(state);
    } else {
      player.hp = player.maxHp;
      player.x = player.checkpoint.x;
      player.y = player.checkpoint.y;
      player.vx = 0;
      player.vy = 0;
      player.invuln = 1.8;
      player.scarf = createScarf(player.x + player.w / 2, player.y + 14, 7);
    }
  }

  function checkWinConditions(state) {
    if (state.winner) return;

    const p1 = state.players[0];
    const p2 = state.players[1];

    if (state.mode === 'solo') {
      if (p1.eliminated) {
        state.winner = { id: 0, title: 'DEFEATED IN SHADOW', reason: 'You lost all 3 lives. Rise again, shinobi!' };
        state.sound('defeat');
      }
      return;
    }

    if (state.mode === 'duel1v1') {
      if (p1.eliminated && p2.eliminated) {
        state.winner = { id: 0, title: 'DOUBLE KNOCKOUT!', reason: 'Both shinobi fell simultaneously!' };
        state.sound('victory');
      } else if (p2.eliminated) {
        state.winner = { id: 1, title: 'P1 KURO WINS THE DUEL!', reason: `${p2.tag} lost all 3 lives!` };
        state.sound('victory');
      } else if (p1.eliminated) {
        state.winner = { id: 2, title: `${p2.tag} WINS THE DUEL!`, reason: 'P1 Kuro lost all 3 lives!' };
        state.sound('victory');
      }
      return;
    }

    if (state.mode === 'race2p') {
      if (p2 && p2.eliminated && !p1.eliminated) {
        state.winner = { id: 1, title: 'P1 KURO WINS!', reason: `${p2.tag} lost all 3 lives!` };
        state.sound('victory');
      } else if (p1.eliminated && p2 && !p2.eliminated) {
        state.winner = { id: 2, title: `${p2.tag} WINS!`, reason: 'P1 Kuro lost all 3 lives!' };
        state.sound('victory');
      }
    }
  }

  function firePlayerShuriken(state, player) {
    player.throwTimer = 0.16;
    player.vx += player.facing * 45; // Subtle wrist-flick forward weight shift
    const giantMult = (player.giantTimer || 0) > 0 ? 1.85 : 1;
    const invisBonus = (player.invisTimer || 0) > 0 ? 1 : 0;
    const cx = player.x + player.w / 2 + player.facing * (16 * giantMult);
    const cy = player.y + (player.crouching || player.slideTimer > 0 ? 28 : 18);
    const pickupWeapon = player.weaponMode === 'fire' ? 'ember_fan' : (player.weaponMode === 'triple' ? 'phantom_cards' : null);
    const weapon = getWeapon(pickupWeapon || player.weaponSlots[player.activeWeaponIndex]);
    const angles = weapon.count === 1
      ? [0]
      : Array.from({ length: weapon.count }, (_, index) => (index - (weapon.count - 1) / 2) * weapon.spread);

    for (const ang of angles) {
      state.projectiles.push({
        ownerType: 'player',
        ownerId: player.id,
        kind: weapon.kind,
        x: cx,
        y: cy,
        vx: Math.cos(ang) * weapon.speed * player.facing,
        vy: Math.sin(ang) * weapon.speed,
        r: (weapon.radius || (weapon.kind === 'chakram' ? 13 : 9)) * (giantMult > 1 ? 1.55 : 1),
        damage: weapon.damage * (giantMult > 1 ? 2 : 1) + invisBonus,
        playerDamage: weapon.playerDamage * (giantMult > 1 ? 1.5 : 1) + invisBonus * 4,
        pierce: !!weapon.pierce,
        pierceShield: !!weapon.pierceShield || !!weapon.pierce || weapon.damage >= 4 || giantMult > 1,
        homing: !!weapon.homing,
        targetId: player.id === 1 ? 2 : 1,
        returnAccel: weapon.returnAccel || 0,
        gravity: weapon.gravity || 0,
        blastRadius: weapon.blastRadius || 0,
        zapRadius: weapon.zapRadius || 0,
        slowTimer: weapon.slowTimer || 0,
        poisonTimer: weapon.poisonTimer || 0,
        stunTimer: weapon.stunTimer || 0,
        bounces: weapon.bounces || 0,
        chakraGain: weapon.chakraGain || 0,
        knockback: weapon.knockback || 120,
        vortex: !!weapon.vortex,
        color: weapon.color,
        life: weapon.kind === 'dragon' ? 1.15 : (weapon.returnAccel ? 2.1 : 1.5)
      });
    }
    state.sound('shuriken');
    spawnParticles(state, cx, cy, weapon.color, 7 + weapon.count * 2, 160);
  }

  function performKatanaSlash(state, player) {
    player.comboStep = (player.comboStep % 3) + 1;
    player.comboResetTimer = 0.65;
    player.slashTimer = PHYSICS.SLASH_DURATION;
    player.slashCooldown = player.comboStep === 3 ? 0.38 : PHYSICS.SLASH_COOLDOWN;

    const isGiant = (player.giantTimer || 0) > 0;
    // Realistic forward martial lunge on slash
    const lunge = (player.comboStep === 3 ? 250 : 120) * (isGiant ? 1.25 : 1);
    player.vx = player.facing * Math.max(Math.abs(player.vx), lunge);
    if (player.comboStep === 2 && !player.onGround) {
      player.vy = Math.min(player.vy, -120);
    }

    state.sound('slash');
    if (isGiant) state.shake(6);
    spawnSlashArc(state, player.x + player.w / 2 + player.facing * (isGiant ? 26 : 14), player.y + player.h * (isGiant ? 0.35 : 0.45), player.facing, player.comboStep, isGiant ? '#f59e0b' : player.color, isGiant ? 1.7 : 1);
    if (player.comboStep === 3 || isGiant) {
      spawnRing(state, player.x + player.w / 2 + player.facing * (isGiant ? 34 : 20), player.y + player.h * 0.5, isGiant ? '#f59e0b' : player.color, isGiant ? 105 : 64, 0.24, isGiant ? 4.5 : 3);
    }

    const reach = (player.comboStep === 3 ? 68 : 58) * (isGiant ? 1.75 : 1);
    const slashBox = {
      x: player.facing > 0 ? player.x + player.w - 4 : player.x - reach + 4,
      y: player.y - (isGiant ? 38 : 8),
      w: reach,
      h: player.h + (isGiant ? 48 : 14)
    };

    // Deflect incoming hostile projectiles
    for (const pr of state.projectiles) {
      if (pr.ownerId === player.id) continue;
      if (pr.ownerType === 'player' && !state.friendlyFire) continue;
      const prBox = { x: pr.x - 12, y: pr.y - 12, w: 24, h: 24 };
      if (aabb(slashBox, prBox)) {
        pr.vx = -pr.vx * 1.3;
        pr.vy = -pr.vy * 0.5;
        pr.ownerType = 'player';
        pr.ownerId = player.id;
        pr.color = '#fde047';
        pr.pierceShield = true;
        player.chakra = Math.min(player.maxChakra, player.chakra + 12);
        state.sound('parry');
        state.shake(5);
        spawnParticles(state, pr.x, pr.y, '#fde047', 14, 240, true, 'spark');
        spawnRing(state, pr.x, pr.y, '#fde047', 46, 0.22, 3);
        spawnCombatText(state, pr.x, pr.y - 10, 'DEFLECT!', '#fde047');
      }
    }

    for (const sw of state.level.switches) {
      if (sw.type === 'lever' && aabb(slashBox, sw)) {
        toggleLever(state, sw);
      }
    }

    const dmg = Math.round((player.comboStep === 3 ? 4 : 3) * (isGiant ? 2.5 : 1)) + ((player.invisTimer || 0) > 0 ? 2 : 0);
    for (const en of state.enemies) {
      if (!en.dead && aabb(slashBox, en)) {
        damageEnemy(state, en, dmg, player, true);
        en.vx = player.facing * (player.comboStep === 3 ? 280 : 140) * (isGiant ? 1.5 : 1);
      }
    }

    if (state.friendlyFire) {
      const pvpDmg = Math.round((player.comboStep === 3 ? 32 : 24) * (isGiant ? 1.65 : 1)) + ((player.invisTimer || 0) > 0 ? 8 : 0);
      for (const other of state.players) {
        if (other.id !== player.id && !other.eliminated && aabb(slashBox, other)) {
          if (damagePlayer(state, other, pvpDmg, player.facing * (player.comboStep === 3 ? 380 : 280) * (isGiant ? 1.35 : 1), -260)) {
            player.chakra = Math.min(player.maxChakra, player.chakra + 18);
          }
        }
      }
    }
  }

  function damageAbilityRadius(state, player, radius, damage, knockback) {
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    for (const enemy of state.enemies) {
      if (!enemy.dead && Math.hypot((enemy.x + enemy.w / 2) - cx, (enemy.y + enemy.h / 2) - cy) <= radius) {
        damageEnemy(state, enemy, damage, player, true);
        enemy.vx = Math.sign((enemy.x + enemy.w / 2) - cx || player.facing) * knockback;
      }
    }
    if (state.friendlyFire) {
      for (const other of state.players) {
        if (other.id !== player.id && !other.eliminated && Math.hypot((other.x + other.w / 2) - cx, (other.y + other.h / 2) - cy) <= radius) {
          damagePlayer(state, other, damage * 7, Math.sign((other.x + other.w / 2) - cx || player.facing) * knockback, -300);
        }
      }
    }
  }

  function performUltimate(state, player) {
    if (player.abilityCooldown > 0) return;
    const ability = getAbility(player.abilityId);
    player.abilityCooldown = ability.cooldown || 15;
    player.abilityCastTimer = 0.85;
    state.sound('ultimate');
    state.shake(10);

    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    spawnParticles(state, cx, cy, ability.color, 34, 330, true, 'spark');
    spawnRing(state, cx, cy, ability.color, 130, 0.42, 5);
    spawnCombatText(state, cx, player.y - 22, ability.name.toUpperCase() + '!', ability.color);

    if (ability.id === 'kamehameha') {
      player.kamehamehaTimer = 1.85; // 0.45s charge + 1.40s colossal beam
      player.kamehamehaTick = 0;
      player.invuln = Math.max(player.invuln, 1.85);
      spawnRing(state, cx, cy, '#bae6fd', 150, 0.45, 5);
    } else if (ability.id === 'clone_jutsu') {
      if (!state.clones) state.clones = [];
      // Remove older clones belonging to same player so max 2 active per cast
      state.clones = state.clones.filter(c => c.ownerId !== player.id);
      for (const dir of [-1, 1]) {
        const cloneX = Math.max(20, player.x + dir * 48);
        const cloneY = player.y - 6;
        spawnParticles(state, cloneX + 14, cloneY + 26, '#e2e8f0', 18, 180, false, 'smoke');
        spawnRing(state, cloneX + 14, cloneY + 26, '#a78bfa', 52, 0.28, 3);
        state.clones.push({
          ownerId: player.id,
          characterId: player.characterId || 'ninja',
          color: player.color,
          x: cloneX,
          y: cloneY,
          w: 28,
          h: 52,
          vx: dir * 160,
          vy: -140,
          facing: player.facing,
          onGround: false,
          onWall: 0,
          life: 15.0,
          maxLife: 15.0,
          runPhase: Math.random() * 6,
          slashTimer: 0,
          slashCooldown: 0.25,
          throwTimer: 0,
          shurikenCooldown: 0.3,
          jumpCooldown: 0.3,
          comboStep: 1,
          weaponId: player.weaponSlots[player.activeWeaponIndex],
          scarf: createScarf(cloneX + 14, cloneY + 14, 6)
        });
      }
      spawnCombatText(state, cx, player.y - 42, 'KAGE BUNSHIN ×2!', '#a78bfa');
    } else if (ability.id === 'invisibility') {
      player.invisTimer = 15.0;
      spawnParticles(state, cx, cy, '#94a3b8', 24, 210, false, 'smoke');
      spawnRing(state, cx, cy, '#cbd5e1', 120, 0.4, 4);
      spawnCombatText(state, cx, player.y - 42, 'INVISIBLE 15s!', '#cbd5e1');
    } else if (ability.id === 'time_stop') {
      state.timeStopTimer = 6.0;
      state.timeStopOwnerId = player.id;
      spawnRing(state, cx, cy, '#c084fc', 260, 0.55, 6);
      spawnRing(state, cx, cy, '#f5c451', 180, 0.42, 4);
      spawnCombatText(state, cx, player.y - 42, 'TIME STOPPED 6s!', '#c084fc');
    } else if (ability.id === 'giant_form') {
      player.giantTimer = 10.0;
      player.maxHp = HERO_GIANT_HP;
      player.hp = Math.min(HERO_GIANT_HP, player.hp + 80);
      player.invuln = Math.max(player.invuln, 0.9);
      spawnRing(state, cx, cy, '#f59e0b', 180, 0.48, 6);
      spawnParticles(state, cx, cy, '#fbbf24', 32, 340, true, 'spark');
      spawnCombatText(state, cx, player.y - 44, 'TITAN GIANT 10s!', '#f59e0b');
    } else if (ability.id === 'celestial_dragon') {
      player.vy = Math.min(player.vy, -180);
      spawnRing(state, cx, cy, '#f97316', 110, 0.34, 4.5);
      spawnRing(state, cx, cy, '#fef08a', 70, 0.24, 3);
      spawnParticles(state, cx, cy, '#fb923c', 26, 260, true, 'spark');
      for (let i = -2; i <= 2; i++) {
        state.projectiles.push({ ownerType: 'player', ownerId: player.id, kind: 'dragon', x: cx + player.facing * 18, y: cy + i * 12, vx: player.facing * 680, vy: i * 82, r: 13, damage: 4, playerDamage: 32, pierce: true, pierceShield: true, color: ability.color, life: 1.35 });
      }
    } else if (ability.id === 'frost_aegis') {
      player.shield = 1;
      player.invuln = Math.max(player.invuln, 1.25);
      player.hp = Math.min(player.maxHp, player.hp + 12);
      spawnRing(state, cx, cy, '#a5f3fc', 120, 0.38, 4.5);
      spawnParticles(state, cx, cy, '#e0f2fe', 22, 240, true, 'spark');
    } else if (ability.id === 'thunder_step') {
      const startX = cx;
      const startY = cy;
      player.dashTimer = 0.52;
      player.dashCooldown = 0.52;
      player.vx = player.facing * 1020;
      player.vy = 0;
      spawnRing(state, startX, startY, '#fef08a', 135, 0.32, 5);
      spawnLightningBolt(state, startX, startY, startX + player.facing * 260, startY - 14, '#fef08a');
      spawnLightningBolt(state, startX, startY + 10, startX + player.facing * 260, startY + 12, '#38bdf8');
      damageAbilityRadius(state, player, 125, 3, 470);
    } else if (ability.id === 'spirit_bloom') {
      player.hp = Math.min(player.maxHp, player.hp + 42);
      player.chakra = Math.min(player.maxChakra, player.chakra + 35);
      player.invuln = Math.max(player.invuln, 0.75);
      spawnParticles(state, cx, cy, '#86efac', 26, 200, true, 'smoke');
      spawnParticles(state, cx, cy, '#fde047', 22, 240, true, 'spark');
      spawnRing(state, cx, cy, '#4ade80', 155, 0.52, 4.5);
      spawnRing(state, cx, cy, '#fde047', 95, 0.36, 3);
    } else if (ability.id === 'void_nova') {
      spawnRing(state, cx, cy, '#a855f7', 195, 0.44, 6);
      spawnRing(state, cx, cy, '#f0abfc', 130, 0.32, 4);
      spawnParticles(state, cx, cy, '#c084fc', 36, 360, true, 'spark');
      damageAbilityRadius(state, player, 180, 5, 530);
    } else if (ability.id === 'rasengan') {
      player.rasenganTimer = 1.05;
      player.rasenganTick = 0;
      player.invuln = Math.max(player.invuln, 0.85);
      player.vx = player.facing * 590;
      player.vy = Math.min(player.vy, -80);
      spawnRing(state, cx, cy, '#38bdf8', 110, 0.32, 4.5);
      spawnRing(state, cx, cy, '#e0f2fe', 70, 0.24, 3);
      spawnCombatText(state, cx, player.y - 44, 'RASENGAN!', '#38bdf8');
    } else if (ability.id === 'hollow_purple') {
      player.hollowPurpleTimer = 1.15;
      player.invuln = Math.max(player.invuln, 0.65);
      spawnRing(state, cx - 22, cy - 12, '#ef4444', 64, 0.3, 3.5);
      spawnRing(state, cx + 22, cy - 12, '#3b82f6', 64, 0.3, 3.5);
      spawnCombatText(state, cx, player.y - 46, 'HOLLOW PURPLE!', '#c084fc');
    } else if (ability.id === 'hinokami_kagura') {
      player.hinokamiTimer = 1.35;
      player.hinokamiTick = 0;
      player.invuln = Math.max(player.invuln, 1.35);
      player.vx = player.facing * 430;
      player.vy = Math.min(player.vy, -200);
      spawnRing(state, cx, cy, '#fb923c', 165, 0.42, 5.5);
      spawnRing(state, cx, cy, '#fef08a', 110, 0.32, 3.5);
      spawnCombatText(state, cx, player.y - 44, 'SUN BREATHING!', '#fb923c');
    } else if (ability.id === 'malevolent_shrine') {
      player.shrineTimer = 4.0;
      player.shrineTick = 0;
      player.shrineX = cx;
      player.shrineY = cy;
      player.invuln = Math.max(player.invuln, 0.55);
      spawnRing(state, cx, cy, '#e11d48', 240, 0.55, 6);
      spawnRing(state, cx, cy, '#fda4af', 150, 0.4, 4);
      spawnCombatText(state, cx, player.y - 46, 'DOMAIN EXPANSION!', '#e11d48');
    } else if (ability.id === 'thunderclap_flash') {
      player.thunderFlashTimer = 0.65;
      player.invuln = Math.max(player.invuln, 0.72);
      player.dashTimer = 0.3;
      player.dashCooldown = 0.55;
      player.vx = player.facing * 1240;
      player.vy = 0;
      const destX = cx + player.facing * 380;
      spawnLightningBolt(state, cx, cy, destX, cy - 8, '#fde047');
      spawnLightningBolt(state, cx, cy + 8, destX, cy + 12, '#38bdf8');
      spawnRing(state, cx, cy, '#fde047', 140, 0.32, 5);
      for (const en of state.enemies) {
        if (!en.dead) {
          const ex = en.x + en.w / 2;
          const ey = en.y + en.h / 2;
          const along = (ex - cx) * player.facing;
          if (along >= -40 && along <= 420 && Math.abs(ey - cy) < 110) {
            damageEnemy(state, en, 6, player, true);
            en.stunTimer = Math.max(en.stunTimer || 0, 1.35);
            spawnLightningBolt(state, cx, cy, ex, ey, '#fde047');
            spawnRing(state, ex, ey, '#fde047', 74, 0.28, 3.5);
          }
        }
      }
      if (state.friendlyFire) {
        for (const other of state.players) {
          if (other.id !== player.id && !other.eliminated) {
            const ox = other.x + other.w / 2;
            const oy = other.y + other.h / 2;
            const along = (ox - cx) * player.facing;
            if (along >= -40 && along <= 420 && Math.abs(oy - cy) < 110) {
              damagePlayer(state, other, 36, player.facing * 380, -240);
            }
          }
        }
      }
      spawnCombatText(state, cx, player.y - 44, 'THUNDERCLAP!', '#fde047');
    }
  }

  function toggleLever(state, sw) {
    if (sw.cooldown > 0) return;
    sw.active = !sw.active;
    sw.cooldown = 0.45;
    state.sound('switch');
    spawnParticles(state, sw.x + sw.w / 2, sw.y + 12, '#4ade80', 14, 170);
    updateGates(state);
  }

  function updateGates(state) {
    for (const gate of state.level.gates) {
      const allActive = gate.reqSwitches.every(id => {
        const sw = state.level.switches.find(s => s.id === id);
        return sw && sw.active;
      });
      const bossDefeated = !gate.bossId || state.enemies.some(en => en.spawnId === gate.bossId && en.dead);
      const shouldOpen = allActive && bossDefeated;
      if (shouldOpen !== gate.open) {
        gate.open = shouldOpen;
        state.sound('gate');
        state.shake(5);
      }
    }
  }

  function damageEnemy(state, enemy, dmg, sourcePlayer, bypassShield = false) {
    if (enemy.dead) return;
    // Armored Shadow Ronin (samurai) parries frontal non-piercing shurikens with its katana guard!
    if (enemy.type === 'samurai' && !bypassShield && sourcePlayer) {
      const fromFront = (sourcePlayer.x < enemy.x && enemy.facing === -1) || (sourcePlayer.x > enemy.x && enemy.facing === 1);
      if (fromFront) {
        enemy.slashTimer = 0.14; // Parry swing animation!
        state.sound('parry');
        const sx = enemy.x + enemy.w / 2 + enemy.facing * 14;
        const sy = enemy.y + 24;
        spawnParticles(state, sx, sy, '#fde047', 12, 220, true, 'spark');
        spawnRing(state, sx, sy, '#fde047', 34, 0.18, 2.5);
        spawnCombatText(state, sx, sy - 16, 'BLOCKED', '#e2e8f0');
        return;
      }
    }

    enemy.hp -= dmg;
    enemy.hitFlash = 0.14;
    state.sound('hit');
    const ex = enemy.x + enemy.w / 2;
    const ey = enemy.y + enemy.h / 2;
    spawnParticles(state, ex, ey, '#fb7185', 12, 230, true, 'spark');
    spawnRing(state, ex, ey, '#f87171', 36, 0.18, 2.5);

    if (enemy.hp <= 0) {
      enemy.dead = true;
      state.sound('enemyDie');
      spawnParticles(state, ex, ey, '#cbd5e1', 16, 160, false, 'smoke');
      spawnParticles(state, ex, ey, '#f5c451', 16, 260, true, 'spark');
      spawnRing(state, ex, ey, '#f5c451', 56, 0.3, 3);
      if (sourcePlayer) {
        sourcePlayer.kills += 1;
        sourcePlayer.chakra = Math.min(sourcePlayer.maxChakra, sourcePlayer.chakra + 20);
      }
      updateGates(state);
    }
  }

  function computeAIInput(state, aiPlayer, dt) {
    aiPlayer.aiTimer -= dt;
    const inp = { left: false, right: false, jump: false, down: false, shoot: false, slash: false, dash: false, ult: false };
    if (aiPlayer.eliminated) return inp;

    const p1 = state.players[0];
    if (state.mode === 'duel1v1' && p1 && !p1.eliminated) {
      const dx = p1.x - aiPlayer.x;
      const dy = p1.y - aiPlayer.y;
      if (Math.abs(dx) > 95) {
        inp.left = dx < 0;
        inp.right = dx > 0;
      }
      if (dy < -55 && Math.random() < 0.08) inp.jump = true;
      if (Math.abs(dx) < 85 && Math.abs(dy) < 60 && aiPlayer.slashCooldown <= 0) inp.slash = true;
      else if (Math.abs(dx) < 550 && aiPlayer.shurikenCooldown <= 0 && Math.random() < 0.12) inp.shoot = true;
      if (aiPlayer.chakra >= 50 && Math.abs(dy) < 70 && Math.random() < 0.05) inp.ult = true;
      return inp;
    }

    inp.right = true;
    if (aiPlayer.onWall !== 0 || Math.random() < 0.03) inp.jump = true;
    for (const en of state.enemies) {
      if (!en.dead && en.x > aiPlayer.x && en.x - aiPlayer.x < 340 && Math.abs(en.y - aiPlayer.y) < 90) {
        inp.shoot = true;
        if (en.x - aiPlayer.x < 70) inp.slash = true;
        break;
      }
    }
    return inp;
  }

  function updateScarf(ent, dt, anchorYOffset = 14) {
    const anchorX = ent.x + ent.w / 2 - ent.facing * 4;
    const anchorY = ent.y + anchorYOffset;
    ent.scarf[0].x = anchorX;
    ent.scarf[0].y = anchorY;
    for (let i = 1; i < ent.scarf.length; i++) {
      const prev = ent.scarf[i - 1];
      const cur = ent.scarf[i];
      cur.y += 72 * dt;
      cur.x -= ent.facing * 42 * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      const segLen = 6.2;
      if (dist > segLen) {
        cur.x = prev.x + (dx / dist) * segLen;
        cur.y = prev.y + (dy / dist) * segLen;
      }
    }
  }

  function updatePlayer(state, player, input, dt, solids) {
    if (player.eliminated) return;

    // Safety net: if any value ever turns into NaN/Infinity the hero would be frozen
    // (and the camera would go blank), so snap back to the last checkpoint instead.
    if (!Number.isFinite(player.x) || !Number.isFinite(player.y) || !Number.isFinite(player.vx) || !Number.isFinite(player.vy)) {
      const cp = player.checkpoint || { x: 110, y: 900 };
      player.x = Number.isFinite(cp.x) ? cp.x : 110;
      player.y = Number.isFinite(cp.y) ? cp.y : 900;
      player.vx = 0;
      player.vy = 0;
    }
    if (!Number.isFinite(player.hp)) player.hp = player.maxHp;

    player.wasOnGround = player.onGround;
    player.invuln = Math.max(0, player.invuln - dt);
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.slideTimer = Math.max(0, player.slideTimer - dt);
    player.slideCooldown = Math.max(0, player.slideCooldown - dt);
    player.shurikenCooldown = Math.max(0, player.shurikenCooldown - dt);
    player.slashCooldown = Math.max(0, player.slashCooldown - dt);
    player.slashTimer = Math.max(0, player.slashTimer - dt);
    player.throwTimer = Math.max(0, player.throwTimer - dt);
    player.spinTimer = Math.max(0, player.spinTimer - dt);
    player.landTimer = Math.max(0, player.landTimer - dt);
    player.parryTimer = Math.max(0, player.parryTimer - dt);
    player.portalCooldown = Math.max(0, player.portalCooldown - dt);
    player.abilityCooldown = Math.max(0, player.abilityCooldown - dt);
    player.abilityCastTimer = Math.max(0, player.abilityCastTimer - dt);
    player.invisTimer = Math.max(0, (player.invisTimer || 0) - dt);

    if ((player.giantTimer || 0) > 0) {
      player.giantTimer = Math.max(0, player.giantTimer - dt);
      if (player.giantTimer === 0) {
        player.maxHp = HERO_BASE_HP;
        player.hp = Math.min(HERO_BASE_HP, Math.max(1, player.hp));
        spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, '#f59e0b', 18, 200, true, 'smoke');
      }
    }

    if ((player.kamehamehaTimer || 0) > 0) {
      player.kamehamehaTimer = Math.max(0, player.kamehamehaTimer - dt);
      const beamActive = player.kamehamehaTimer <= 1.4;
      const handX = player.x + player.w / 2 + player.facing * 26;
      const handY = player.y + player.h * 0.44;
      if (!beamActive) {
        // Charge phase: swirling inward ki sparks
        if (Math.random() < 0.7) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 36 + Math.random() * 34;
          state.particles.push({
            kind: 'spark',
            x: handX + Math.cos(ang) * dist,
            y: handY + Math.sin(ang) * dist,
            vx: -Math.cos(ang) * 180,
            vy: -Math.sin(ang) * 180,
            size: 2.8,
            life: 0.22,
            maxLife: 0.22,
            color: '#7dd3fc',
            glow: true
          });
        }
      } else {
        // Firing phase: colossal Kamehameha beam!
        state.shake(5);
        player.kamehamehaTick = (player.kamehamehaTick || 0) - dt;
        const beamLen = 1150;
        const beamBox = {
          x: player.facing > 0 ? handX : handX - beamLen,
          y: handY - 38,
          w: beamLen,
          h: 76
        };
        if (Math.random() < 0.85) {
          spawnParticles(state, handX + player.facing * (60 + Math.random() * 540), handY + (Math.random() - 0.5) * 40, '#e0f2fe', 2, 220, true, 'spark');
        }
        if (player.kamehamehaTick <= 0) {
          player.kamehamehaTick = 0.14;
          for (const en of state.enemies) {
            if (!en.dead && aabb(beamBox, en)) {
              damageEnemy(state, en, 3, player, true);
              en.vx = player.facing * 260;
              spawnRing(state, en.x + en.w / 2, en.y + en.h / 2, '#38bdf8', 56, 0.22, 3.5);
            }
          }
          if (state.friendlyFire) {
            for (const other of state.players) {
              if (other.id !== player.id && !other.eliminated && aabb(beamBox, other)) {
                damagePlayer(state, other, 16, player.facing * 300, -180);
              }
            }
          }
        }
      }
    }

    if ((player.rasenganTimer || 0) > 0) {
      player.rasenganTimer = Math.max(0, player.rasenganTimer - dt);
      player.rasenganTick = (player.rasenganTick || 0) - dt;
      const handX = player.x + player.w / 2 + player.facing * 26;
      const handY = player.y + player.h * 0.44;
      if (player.rasenganTimer > 0.25) {
        player.vx = approach(player.vx, player.facing * 520, 2200 * dt);
      }
      if (Math.random() < 0.7) {
        spawnParticles(state, handX, handY, '#38bdf8', 2, 160, true, 'spark');
      }
      if (player.rasenganTick <= 0) {
        player.rasenganTick = 0.14;
        for (const en of state.enemies) {
          if (!en.dead && Math.hypot((en.x + en.w / 2) - handX, (en.y + en.h / 2) - handY) < 92) {
            damageEnemy(state, en, 3, player, true);
            en.vx = player.facing * 390;
            en.vy = -210;
            spawnRing(state, en.x + en.w / 2, en.y + en.h / 2, '#38bdf8', 78, 0.25, 4);
          }
        }
        if (state.friendlyFire) {
          for (const other of state.players) {
            if (other.id !== player.id && !other.eliminated && Math.hypot((other.x + other.w / 2) - handX, (other.y + other.h / 2) - handY) < 88) {
              damagePlayer(state, other, 18, player.facing * 360, -240);
            }
          }
        }
      }
      if (player.rasenganTimer <= 0) {
        state.sound('explode');
        state.shake(9);
        spawnRing(state, handX, handY, '#38bdf8', 155, 0.36, 5.5);
        spawnRing(state, handX, handY, '#e0f2fe', 95, 0.26, 3.5);
        spawnParticles(state, handX, handY, '#7dd3fc', 24, 320, true, 'spark');
        damageAbilityRadius(state, player, 145, 4, 520);
      }
    }

    if ((player.hollowPurpleTimer || 0) > 0) {
      const prevHpT = player.hollowPurpleTimer;
      player.hollowPurpleTimer = Math.max(0, player.hollowPurpleTimer - dt);
      const handX = player.x + player.w / 2 + player.facing * 28;
      const handY = player.y + player.h * 0.42;
      if (prevHpT > 0.85 && player.hollowPurpleTimer <= 0.85) {
        state.sound('explode');
        state.shake(11);
        spawnRing(state, handX, handY, '#c084fc', 165, 0.4, 5.5);
        state.projectiles.push({
          ownerType: 'player',
          ownerId: player.id,
          kind: 'hollow_purple',
          x: handX,
          y: handY,
          vx: player.facing * 630,
          vy: 0,
          r: 32,
          damage: 11,
          playerDamage: 46,
          pierce: true,
          pierceShield: true,
          passThroughWalls: true,
          knockback: 380,
          color: '#c084fc',
          life: 2.0
        });
      }
    }

    if ((player.hinokamiTimer || 0) > 0) {
      player.hinokamiTimer = Math.max(0, player.hinokamiTimer - dt);
      player.hinokamiTick = (player.hinokamiTick || 0) - dt;
      const pcx = player.x + player.w / 2;
      const pcy = player.y + player.h / 2;
      if (Math.random() < 0.75) {
        spawnParticles(state, pcx + (Math.random() - 0.5) * 90, pcy + (Math.random() - 0.5) * 60, Math.random() < 0.5 ? '#fb923c' : '#fde047', 2, 220, true, 'spark');
      }
      if (player.hinokamiTick <= 0) {
        player.hinokamiTick = 0.22;
        state.sound('slash');
        spawnSlashArc(state, pcx + player.facing * 24, pcy, player.facing, 3, '#fb923c', 1.65);
        spawnRing(state, pcx, pcy, '#f97316', 135, 0.28, 4.5);
        damageAbilityRadius(state, player, 138, 3, 380);
      }
    }

    if ((player.shrineTimer || 0) > 0) {
      player.shrineTimer = Math.max(0, player.shrineTimer - dt);
      player.shrineTick = (player.shrineTick || 0) - dt;
      if (player.shrineTick <= 0) {
        player.shrineTick = 0.24;
        const sx = player.shrineX;
        const sy = player.shrineY;
        for (const en of state.enemies) {
          if (!en.dead && Math.hypot((en.x + en.w / 2) - sx, (en.y + en.h / 2) - sy) <= 440) {
            damageEnemy(state, en, 2, player, true);
            const ex = en.x + en.w / 2;
            const ey = en.y + en.h / 2;
            spawnSlashArc(state, ex, ey, Math.random() < 0.5 ? 1 : -1, 2, '#e11d48', 0.9);
            spawnParticles(state, ex, ey, '#fda4af', 5, 200, true, 'spark');
          }
        }
        if (state.friendlyFire) {
          for (const other of state.players) {
            if (other.id !== player.id && !other.eliminated && Math.hypot((other.x + other.w / 2) - sx, (other.y + other.h / 2) - sy) <= 400) {
              damagePlayer(state, other, 9, (other.x < sx ? -1 : 1) * 140, -120);
              spawnSlashArc(state, other.x + other.w / 2, other.y + other.h / 2, 1, 2, '#e11d48', 0.9);
            }
          }
        }
      }
    }

    if ((player.thunderFlashTimer || 0) > 0) {
      player.thunderFlashTimer = Math.max(0, player.thunderFlashTimer - dt);
      if (Math.random() < 0.65) {
        spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, '#fde047', 2, 240, true, 'spark');
      }
    }

    player.chakra = Math.min(player.maxChakra, player.chakra + 4.5 * dt);

    if (player.comboResetTimer > 0) {
      player.comboResetTimer -= dt;
      if (player.comboResetTimer <= 0) player.comboStep = 0;
    }

    if (player.weaponTimer > 0) {
      player.weaponTimer -= dt;
      if (player.weaponTimer <= 0) player.weaponMode = null;
    }

    for (let i = player.afterimages.length - 1; i >= 0; i--) {
      player.afterimages[i].alpha -= dt * 5.2;
      if (player.afterimages[i].alpha <= 0) player.afterimages.splice(i, 1);
    }

    const jumpPressed = input.jump && !player.prevJumpDown;
    const downPressed = input.down && !player.prevDownDown;
    const shootPressed = input.shoot && !player.prevShootDown;
    const slashPressed = input.slash && !player.prevSlashDown;
    const dashPressed = input.dash && !player.prevDashDown;
    const ultPressed = input.ult && !player.prevUltDown;
    const swapPressed = input.swap && !player.prevSwapDown;

    player.prevJumpDown = !!input.jump;
    player.prevDownDown = !!input.down;
    player.prevShootDown = !!input.shoot;
    player.prevSlashDown = !!input.slash;
    player.prevDashDown = !!input.dash;
    player.prevUltDown = !!input.ult;
    player.prevSwapDown = !!input.swap;

    if (swapPressed && player.weaponMode === null) {
      player.activeWeaponIndex = player.activeWeaponIndex === 0 ? 1 : 0;
      const weapon = getWeapon(player.weaponSlots[player.activeWeaponIndex]);
      state.sound('switch');
      spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, weapon.color, 10, 145);
    }

    // Shadow Slide when pressing Down while moving fast on ground!
    if (downPressed && player.onGround && Math.abs(player.vx) > 190 && player.slideCooldown <= 0) {
      player.slideTimer = PHYSICS.SLIDE_DURATION;
      player.slideCooldown = 0.55;
      player.vx = player.facing * PHYSICS.SLIDE_SPEED;
      state.sound('dash');
      spawnParticles(state, player.x + player.w / 2, player.y + player.h, '#94a3b8', 7, 110, false);
    }

    player.crouching = (!!input.down && player.onGround) || player.slideTimer > 0;

    // Shadow Dash + Parry
    if (dashPressed && player.dashCooldown <= 0) {
      player.dashTimer = PHYSICS.DASH_DURATION;
      player.dashCooldown = PHYSICS.DASH_COOLDOWN;
      player.parryTimer = 0.18;
      player.vx = player.facing * PHYSICS.DASH_SPEED;
      player.vy = 0;
      state.sound('dash');
      spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, player.color, 10, 140);
    }

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.afterimages.push({
        x: player.x,
        y: player.y,
        alpha: 0.9,
        facing: player.facing,
        crouching: player.crouching,
        sliding: player.slideTimer > 0,
        slashTimer: player.slashTimer,
        comboStep: player.comboStep,
        runPhase: player.runPhase,
        onGround: player.onGround,
        vy: player.vy
      });
      player.vx = player.facing * PHYSICS.DASH_SPEED;
      player.vy = 0;
    } else if (player.slideTimer > 0) {
      player.vx = approach(player.vx, 0, 750 * dt);
      player.vy += PHYSICS.GRAVITY * dt;
    } else {
      let moveDir = 0;
      if (input.left) moveDir -= 1;
      if (input.right) moveDir += 1;
      if (moveDir !== 0) {
        // Dust puff on sharp turnaround
        if (player.onGround && Math.sign(player.vx) !== 0 && Math.sign(player.vx) !== moveDir && Math.abs(player.vx) > 180) {
          spawnParticles(state, player.x + player.w / 2, player.y + player.h, '#94a3b8', 4, 80, false);
        }
        player.facing = moveDir;
      }

      const speedMult = ((player.giantTimer || 0) > 0 ? 1.40 : 1) * ((player.invisTimer || 0) > 0 ? 1.18 : 1);
      const targetVx = moveDir * (player.crouching ? PHYSICS.MOVE_SPEED * 0.42 : PHYSICS.MOVE_SPEED * speedMult);
      const accel = player.onGround
        ? (moveDir !== 0 ? PHYSICS.GROUND_ACCEL * speedMult : PHYSICS.GROUND_DECEL)
        : (moveDir !== 0 ? PHYSICS.AIR_ACCEL * speedMult : PHYSICS.AIR_DECEL);
      player.vx = approach(player.vx, targetVx, accel * dt);

      player.vy += PHYSICS.GRAVITY * dt;
      for (const vent of state.level.windVents) {
        if (aabb(player, vent)) {
          player.vy += vent.forceY * dt;
          player.jumpsLeft = Math.max(player.jumpsLeft, 1);
        }
      }

      if (!player.onGround && player.onWall !== 0 && player.vy > PHYSICS.WALL_SLIDE_MAX_VY) {
        player.vy = PHYSICS.WALL_SLIDE_MAX_VY;
        if (Math.random() < 0.35) {
          spawnParticles(state, player.x + (player.onWall > 0 ? player.w : 0), player.y + player.h * 0.5, '#cbd5e1', 1, 55, false, 'smoke');
        }
      }
      player.vy = Math.min(PHYSICS.MAX_FALL, player.vy);
    }

    if (player.onGround) {
      player.runPhase += Math.abs(player.vx) * dt * 0.055;
      if (Math.abs(player.vx) > 250 && Math.random() < 0.25) {
        spawnParticles(state, player.x + player.w / 2 - player.facing * 8, player.y + player.h, (player.giantTimer || 0) > 0 ? '#f59e0b' : '#94a3b8', 1, 55, false, 'smoke');
      }
      player.coyoteTimer = 0.11;
      player.jumpsLeft = 2;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    if (jumpPressed) {
      player.jumpBuffer = 0.12;
    } else {
      player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
    }

    if (player.jumpBuffer > 0) {
      const giantJumpMult = (player.giantTimer || 0) > 0 ? 1.12 : 1;
      if (player.coyoteTimer > 0) {
        player.vy = PHYSICS.JUMP_VEL * giantJumpMult;
        player.onGround = false;
        player.slideTimer = 0;
        player.coyoteTimer = 0;
        player.jumpBuffer = 0;
        player.jumpsLeft = 1;
        state.sound('jump');
        spawnParticles(state, player.x + player.w / 2, player.y + player.h, '#94a3b8', 7, 95, false);
      } else if (player.onWall !== 0) {
        player.vy = PHYSICS.WALL_JUMP_VY;
        player.vx = -player.onWall * PHYSICS.WALL_JUMP_VX;
        player.facing = -player.onWall;
        player.jumpBuffer = 0;
        player.jumpsLeft = 1;
        state.sound('wallJump');
        spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, '#cbd5e1', 7, 110, false);
      } else if (player.jumpsLeft > 0) {
        player.vy = PHYSICS.DOUBLE_JUMP_VEL;
        player.jumpsLeft -= 1;
        player.jumpBuffer = 0;
        player.spinTimer = 0.34; // Ninja somersault flip!
        state.sound('doubleJump');
        spawnParticles(state, player.x + player.w / 2, player.y + player.h, player.color, 9, 130);
        spawnRing(state, player.x + player.w / 2, player.y + player.h, player.color, 44, 0.2, 2.5);
      }
    }

    if (shootPressed && player.shurikenCooldown <= 0) {
      const activeWeapon = getWeapon(player.weaponSlots[player.activeWeaponIndex]);
      player.shurikenCooldown = activeWeapon.cooldown || PHYSICS.SHURIKEN_COOLDOWN;
      firePlayerShuriken(state, player);
    }
    if (slashPressed && player.slashCooldown <= 0) {
      performKatanaSlash(state, player);
    }
    if (ultPressed) {
      performUltimate(state, player);
    }

    if (player.onGround && player.standingOn && player.standingOn.ref) {
      player.x += player.standingOn.ref.dx || 0;
    }

    const preImpactVy = player.vy;
    moveAndCollide(player, dt, solids, !!input.down && !player.onGround, state.level.crates);
    if (!player.wasOnGround && player.onGround && preImpactVy > 340) {
      player.landTimer = 0.14;
      const isGiant = (player.giantTimer || 0) > 0;
      spawnParticles(state, player.x + player.w / 2, player.y + player.h, isGiant ? '#fbbf24' : '#94a3b8', isGiant ? 14 : 6, isGiant ? 170 : 95, isGiant, 'smoke');
      if (isGiant) {
        state.shake(7);
        spawnRing(state, player.x + player.w / 2, player.y + player.h, '#f59e0b', 78, 0.25, 3.5);
      }
    }

    updateScarf(player, dt, player.crouching ? 24 : 14);

    if (player.portalCooldown <= 0) {
      for (const portal of state.level.portals) {
        if (aabb(player, portal)) {
          player.x = portal.targetX;
          player.y = portal.targetY;
          player.portalCooldown = 0.8;
          state.sound('portal');
          spawnParticles(state, player.x + player.w / 2, player.y + player.h / 2, portal.color, 18, 220);
          break;
        }
      }
    }

    for (const cp of state.level.checkpoints) {
      if (!cp.activated && Math.abs(player.x - cp.x) < 48 && Math.abs(player.y - cp.y) < 90) {
        cp.activated = true;
        player.checkpoint = { x: cp.x, y: cp.y - 54 };
        state.sound('checkpoint');
        spawnParticles(state, cp.x, cp.y - 40, '#4ade80', 16, 180);
      }
      if (cp.activated && Math.abs(player.x - cp.x) < 48 && Math.abs(player.y - cp.y) < 90) {
        player.checkpoint = { x: cp.x, y: cp.y - 54 };
      }
    }

    for (const pk of state.level.pickups) {
      if (pk.collected) continue;
      if (Math.abs((player.x + player.w / 2) - pk.x) < 28 && Math.abs((player.y + player.h / 2) - pk.y) < 32) {
        pk.collected = true;
        state.sound('pickup');
        spawnParticles(state, pk.x, pk.y, '#facc15', 16, 200);
        if (pk.type === 'lifeOrb') {
          player.lives = Math.min(5, player.lives + 1);
          player.hp = player.maxHp;
        } else if (pk.type === 'tripleStar') {
          player.weaponMode = 'triple';
          player.weaponTimer = 14;
        } else if (pk.type === 'fireStar') {
          player.weaponMode = 'fire';
          player.weaponTimer = 14;
        } else if (pk.type === 'shield') {
          player.shield = 1;
        } else if (pk.type === 'chakraOrb') {
          player.chakra = Math.min(player.maxChakra, player.chakra + 45);
        }
      }
    }

    if (!state.winner && state.level.finish && aabb(player, state.level.finish)) {
      state.winner = {
        id: player.id,
        title: `${player.tag} REACHED THE TORII GATE!`,
        reason: state.mode === 'solo' ? 'Realm Conquered!' : 'First shinobi to reach the extraction shrine!'
      };
      state.sound('victory');
    }

    if (player.y > state.level.height + 60) {
      killPlayerLife(state, player);
    }
  }

  function updateLevelMechanics(state, dt, solids) {
    const level = state.level;

    for (const mp of level.movingPlatforms) {
      const targetX = mp.reverse ? mp.startX : mp.endX;
      const targetY = mp.reverse ? mp.startY : mp.endY;
      const dx = targetX - mp.x;
      const dy = targetY - mp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 2) {
        mp.reverse = !mp.reverse;
        mp.dx = 0;
        mp.dy = 0;
      } else {
        const step = Math.min(dist, mp.speed * dt);
        mp.dx = (dx / dist) * step;
        mp.dy = (dy / dist) * step;
        mp.x += mp.dx;
        mp.y += mp.dy;
      }
    }

    for (const cp of level.crumblingPlatforms) {
      if (cp.triggered && !cp.broken) {
        cp.timer -= dt;
        if (cp.timer <= 0) {
          cp.broken = true;
          cp.respawnTimer = 3.2;
          spawnParticles(state, cp.x + cp.w / 2, cp.y + 10, '#a8a29e', 12, 160, false);
        }
      } else if (cp.broken) {
        cp.respawnTimer -= dt;
        if (cp.respawnTimer <= 0) {
          cp.broken = false;
          cp.triggered = false;
        }
      }
    }

    for (const cr of level.crates) {
      cr.vy = Math.min(PHYSICS.MAX_FALL, (cr.vy || 0) + PHYSICS.GRAVITY * dt);
      cr.vx = (cr.vx || 0) * Math.max(0, 1 - dt * 10);
      moveAndCollide(cr, dt, solids, false, level.crates);
    }

    let switchChanged = false;
    for (const sw of level.switches) {
      if (sw.cooldown > 0) sw.cooldown -= dt;
      if (sw.type === 'plate') {
        let pressed = false;
        for (const cr of level.crates) {
          if (aabb({ x: sw.x, y: sw.y - 12, w: sw.w, h: sw.h + 16 }, cr)) pressed = true;
        }
        for (const pl of state.players) {
          if (!pl.eliminated && aabb({ x: sw.x, y: sw.y - 12, w: sw.w, h: sw.h + 16 }, pl)) pressed = true;
        }
        if (pressed !== sw.active) {
          sw.active = pressed;
          switchChanged = true;
          if (pressed) state.sound('switch');
        }
      }
    }
    if (switchChanged) updateGates(state);

    for (const hz of level.hazards) {
      if (hz.type === 'spikes') {
        for (const pl of state.players) {
          if (!pl.eliminated && aabb(pl, hz)) {
            damagePlayer(state, pl, 34, -pl.facing * 200, -340);
          }
        }
      } else if ((state.timeStopTimer || 0) > 0) {
        continue;
      } else if (hz.type === 'roller') {
        if (hz.curX === undefined) hz.curX = hz.x;
        if (hz.dir === undefined) hz.dir = 1;
        hz.curX += hz.dir * hz.speed * dt;
        if (hz.curX > hz.maxX) { hz.curX = hz.maxX; hz.dir = -1; }
        if (hz.curX < hz.minX) { hz.curX = hz.minX; hz.dir = 1; }
        const box = { x: hz.curX - hz.radius, y: hz.y - hz.radius, w: hz.radius * 2, h: hz.radius * 2 };
        for (const pl of state.players) {
          if (!pl.eliminated && aabb(pl, box)) {
            damagePlayer(state, pl, 38, hz.dir * 260, -320);
          }
        }
      } else if (hz.type === 'pendulum') {
        const angle = Math.sin(state.time * hz.speed) * hz.angleRange;
        const bx = hz.pivotX + Math.sin(angle) * hz.length;
        const by = hz.pivotY + Math.cos(angle) * hz.length;
        const box = { x: bx - 22, y: by - 22, w: 44, h: 44 };
        for (const pl of state.players) {
          if (!pl.eliminated && aabb(pl, box)) {
            damagePlayer(state, pl, 40, Math.cos(angle) * 280, -300);
          }
        }
      } else if (hz.type === 'laser') {
        const cycle = (state.time + hz.phase) % hz.period;
        if (cycle < hz.activeDuration) {
          for (const pl of state.players) {
            if (!pl.eliminated && aabb(pl, hz)) {
              damagePlayer(state, pl, 42, -pl.facing * 260, -240);
            }
          }
        }
      } else if (hz.type === 'dartStatue') {
        hz.timer = (hz.timer ?? hz.phase) - dt;
        if (hz.timer <= 0) {
          hz.timer = hz.interval;
          state.projectiles.push({
            ownerType: 'hazard',
            ownerId: -1,
            kind: 'dart',
            x: hz.dir > 0 ? hz.x + hz.w + 4 : hz.x - 4,
            y: hz.y + 18,
            vx: hz.dir * 420,
            vy: 0,
            r: 7,
            damage: 0,
            playerDamage: 24,
            color: '#4ade80',
            life: 2.2
          });
        }
      }
    }
  }

  function updateClones(state, dt, solids) {
    if (!state.clones || state.clones.length === 0) return;
    for (let i = state.clones.length - 1; i >= 0; i--) {
      const cl = state.clones[i];
      cl.life -= dt;
      if (cl.life <= 0) {
        state.sound('dash');
        spawnParticles(state, cl.x + cl.w / 2, cl.y + cl.h / 2, '#cbd5e1', 18, 170, false, 'smoke');
        spawnRing(state, cl.x + cl.w / 2, cl.y + cl.h / 2, '#a78bfa', 44, 0.24, 2.5);
        spawnCombatText(state, cl.x + cl.w / 2, cl.y - 8, 'POOF!', '#a78bfa');
        state.clones.splice(i, 1);
        continue;
      }

      cl.slashTimer = Math.max(0, cl.slashTimer - dt);
      cl.slashCooldown = Math.max(0, cl.slashCooldown - dt);
      cl.throwTimer = Math.max(0, cl.throwTimer - dt);
      cl.shurikenCooldown = Math.max(0, cl.shurikenCooldown - dt);
      cl.jumpCooldown = Math.max(0, cl.jumpCooldown - dt);

      const owner = state.players.find(p => p.id === cl.ownerId);
      let target = null;
      let minDist = Infinity;

      if (state.friendlyFire) {
        for (const other of state.players) {
          if (other.id !== cl.ownerId && !other.eliminated) {
            const d = Math.hypot(other.x - cl.x, other.y - cl.y);
            if (d < minDist) { minDist = d; target = other; }
          }
        }
      } else {
        for (const en of state.enemies) {
          if (!en.dead) {
            const d = Math.hypot(en.x - cl.x, en.y - cl.y);
            if (d < minDist) { minDist = d; target = en; }
          }
        }
      }

      let moveDir = 0;
      if (target) {
        const dx = (target.x + target.w / 2) - (cl.x + cl.w / 2);
        const dy = (target.y + target.h / 2) - (cl.y + cl.h / 2);
        cl.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 36) moveDir = cl.facing;
        if (cl.onGround && cl.jumpCooldown <= 0 && (dy < -42 || cl.onWall !== 0 || (Math.abs(dx) > 140 && Math.random() < 0.04))) {
          cl.vy = -640;
          cl.jumpCooldown = 0.55;
        }
        if (Math.abs(dx) < 74 && Math.abs(dy) < 64 && cl.slashCooldown <= 0) {
          cl.slashTimer = PHYSICS.SLASH_DURATION;
          cl.slashCooldown = 0.34;
          cl.comboStep = (cl.comboStep % 3) + 1;
          spawnSlashArc(state, cl.x + cl.w / 2 + cl.facing * 14, cl.y + cl.h * 0.45, cl.facing, cl.comboStep, '#a78bfa', 0.95);
          const slashBox = { x: cl.facing > 0 ? cl.x + cl.w - 4 : cl.x - 60, y: cl.y - 6, w: 64, h: cl.h + 12 };
          if (state.friendlyFire && target.id && aabb(slashBox, target)) {
            damagePlayer(state, target, 14, cl.facing * 220, -190);
          } else if (!state.friendlyFire) {
            for (const en of state.enemies) {
              if (!en.dead && aabb(slashBox, en)) {
                damageEnemy(state, en, 3, owner, true);
              }
            }
          }
        } else if (Math.abs(dx) < 560 && Math.abs(dy) < 260 && cl.shurikenCooldown <= 0) {
          cl.shurikenCooldown = 0.52;
          cl.throwTimer = 0.14;
          const wpn = getWeapon(cl.weaponId);
          state.projectiles.push({
            ownerType: 'player',
            ownerId: cl.ownerId,
            kind: wpn.kind,
            x: cl.x + cl.w / 2 + cl.facing * 14,
            y: cl.y + 18,
            vx: cl.facing * 760,
            vy: (dy / Math.max(60, Math.abs(dx))) * 240,
            r: 8,
            damage: Math.max(1, Math.floor(wpn.damage * 0.85)),
            playerDamage: 12,
            pierceShield: !!wpn.pierce,
            color: '#a78bfa',
            life: 1.3
          });
        }
      } else {
        // No enemies left — scout ahead!
        moveDir = cl.facing;
        if (cl.onGround && cl.onWall !== 0 && cl.jumpCooldown <= 0) {
          cl.vy = -620;
          cl.jumpCooldown = 0.6;
        }
      }

      cl.vx = approach(cl.vx, moveDir * PHYSICS.MOVE_SPEED * 1.22, 2600 * dt);
      cl.vy = Math.min(PHYSICS.MAX_FALL, cl.vy + PHYSICS.GRAVITY * dt);
      moveAndCollide(cl, dt, solids);
      if (cl.onGround) cl.runPhase += Math.abs(cl.vx) * dt * 0.055;
      updateScarf(cl, dt, 14);

      if (cl.y > state.level.height + 80 && owner) {
        cl.x = owner.x;
        cl.y = owner.y;
        cl.vy = 0;
      }
    }
  }

  function updateEnemies(state, dt, solids) {
    const frozenInTime = (state.timeStopTimer || 0) > 0;
    for (const en of state.enemies) {
      if (en.dead) continue;
      en.hitFlash = Math.max(0, en.hitFlash - dt);
      en.timeFrozen = frozenInTime;
      if (frozenInTime) continue;

      en.slowTimer = Math.max(0, (en.slowTimer || 0) - dt);
      en.stunTimer = Math.max(0, (en.stunTimer || 0) - dt);
      if ((en.poisonTimer || 0) > 0) {
        en.poisonTimer = Math.max(0, en.poisonTimer - dt);
        en.poisonTick = (en.poisonTick || 0) - dt;
        if (en.poisonTick <= 0) {
          en.poisonTick = 0.7;
          damageEnemy(state, en, 1, state.players[0], true);
          spawnParticles(state, en.x + en.w / 2, en.y + 12, '#4ade80', 5, 90, true, 'spark');
          if (en.dead) continue;
        }
      }

      en.slashTimer = Math.max(0, en.slashTimer - dt);
      en.throwTimer = Math.max(0, en.throwTimer - dt);
      en.jumpCooldown = Math.max(0, en.jumpCooldown - dt);
      en.blinkCooldown = Math.max(0, en.blinkCooldown - dt);
      en.attackCooldown = Math.max(0, en.attackCooldown - dt);

      if (en.stunTimer > 0) {
        en.vx = approach(en.vx, 0, 1400 * dt);
        if (en.type !== 'bomber' && en.type !== 'drone') {
          en.vy = Math.min(PHYSICS.MAX_FALL, en.vy + PHYSICS.GRAVITY * dt);
          moveAndCollide(en, dt, solids);
        }
        continue;
      }

      let nearest = null;
      let minDist = Infinity;
      for (const pl of state.players) {
        if (pl.eliminated || (pl.invisTimer || 0) > 0) continue;
        const d = Math.hypot((pl.x + pl.w / 2) - (en.x + en.w / 2), (pl.y + pl.h / 2) - (en.y + en.h / 2));
        if (d < minDist) {
          minDist = d;
          nearest = pl;
        }
      }

      const spotted = nearest && minDist < en.range;
      if (!spotted) en.telegraphTarget = null;
      const slowMult = en.slowTimer > 0 ? 0.45 : 1;
      let targetVx = 0;

      if (en.aiState === 'windup') {
        en.telegraphTimer -= dt;
        if (nearest) en.facing = nearest.x >= en.x ? 1 : -1;
        targetVx = 0;
        if (en.telegraphTimer <= 0) {
          if (nearest) executeEnemyAttack(state, en, nearest);
          en.telegraphTarget = null;
          en.aiState = 'recover';
          en.stateTimer = 0.35;
        }
      } else if (en.aiState === 'recover') {
        en.stateTimer -= dt;
        targetVx = 0;
        if (en.stateTimer <= 0) {
          en.aiState = spotted ? 'engage' : 'patrol';
          en.stateTimer = 0.8 + Math.random() * 0.9;
        }
      } else if (spotted) {
        en.aiState = 'engage';
        const dx = (nearest.x + nearest.w / 2) - (en.x + en.w / 2);
        const dy = (nearest.y + nearest.h / 2) - (en.y + en.h / 2);
        const absDx = Math.abs(dx);
        en.facing = dx >= 0 ? 1 : -1;

        if (en.type === 'bomber') {
          // Winged Tengu swoops smoothly above the player and repositions if crowded
          const hoverY = Math.min(en.baseY, nearest.y - 135) + Math.sin(state.time * 3.5 + en.runPhase) * 18;
          en.vy = (hoverY - en.y) * 3.2;
          targetVx = absDx < 75 ? -en.facing * en.speed * 0.9 : en.facing * en.speed;
        } else if (en.type === 'archer') {
          // Shadow Marksman kites back if rushed, holds shooting distance otherwise
          if (absDx < 130) {
            targetVx = -en.facing * en.speed * 1.15;
            if (en.onGround && en.jumpCooldown <= 0) {
              en.vy = -470;
              en.jumpCooldown = 2.0;
            }
          } else if (absDx > 310) {
            targetVx = en.facing * en.speed * 0.85;
          }
        } else if (en.type === 'scout' || en.type === 'samurai' || en.type === 'raider' || en.type === 'warden' || en.type === 'demon_brute' || en.type === 'cyber_ronin' || en.type === 'anbu_captain') {
          // Melee shinobi sprints in, leaps over gaps/obstacles, and lunges in close range
          if (absDx > 52) {
            const mult = (en.type === 'raider' || en.type === 'cyber_ronin' || en.type === 'anbu_captain') ? 1.35 : (en.type === 'scout' ? 1.25 : 1.05);
            targetVx = en.facing * en.speed * mult;
            if (en.onGround && en.jumpCooldown <= 0 && (dy < -48 || absDx > 190 && Math.random() < 0.02)) {
              en.vy = -510;
              en.jumpCooldown = 1.9;
            }
          }
        } else if (en.type === 'onmyoji' || en.type === 'shogun' || en.type === 'shade' || en.type === 'eclipseLord' || en.type === 'cursed_spirit' || en.type === 'abyss_reaper' || en.type === 'thunder_monk') {
          // Master Shinobi / Shogun shadow-blinks when crowded or darts aggressively
          if (absDx < 110 && en.blinkCooldown <= 0) {
            const destX = Math.max(en.patrolMin, Math.min(en.patrolMax, en.x - en.facing * 190));
            spawnParticles(state, en.x + en.w / 2, en.y + en.h / 2, '#94a3b8', 14, 200);
            en.x = destX;
            en.blinkCooldown = 2.8;
            spawnParticles(state, en.x + en.w / 2, en.y + en.h / 2, '#f5c451', 14, 200);
          } else if (absDx > 180) {
            targetVx = en.facing * en.speed;
          }
        } else if (en.type === 'pyro_alchemist' || en.type === 'plague_doctor' || en.type === 'blood_kunoichi') {
          if (absDx < 130) {
            targetVx = -en.facing * en.speed * 1.1;
            if (en.onGround && en.jumpCooldown <= 0) {
              en.vy = en.type === 'blood_kunoichi' ? -560 : -460;
              en.jumpCooldown = 1.65;
            }
          } else if (absDx > 290) {
            targetVx = en.facing * en.speed * 0.9;
          }
        } else if (en.type === 'drone' || en.type === 'frost_valkyrie') {
          // Hovering enemies glide smoothly above the route
          const hoverY = Math.min(en.baseY, nearest.y - 145) + Math.sin(state.time * 4 + en.runPhase) * 24;
          en.vy = (hoverY - en.y) * 3.4;
          targetVx = absDx < 170 ? -en.facing * en.speed * 0.72 : en.facing * en.speed * 0.8;
        }

        // Trigger attack wind-up
        if (en.attackCooldown <= 0) {
          en.attackCooldown = en.baseCooldown * (0.85 + Math.random() * 0.3);
          if ((en.type === 'scout' || en.type === 'samurai' || en.type === 'shogun' || en.type === 'warden' || en.type === 'eclipseLord' || en.type === 'demon_brute' || en.type === 'cyber_ronin' || en.type === 'anbu_captain' || en.type === 'abyss_reaper') && absDx < 92 && Math.abs(dy) < 74) {
            en.attackKind = 'melee';
            en.telegraphTimer = 0.24;
          } else {
            en.attackKind = 'ranged';
            en.telegraphTimer = (en.type === 'archer' || en.type === 'onmyoji' || en.type === 'shogun' || en.type === 'warden' || en.type === 'eclipseLord' || en.type === 'thunder_monk' || en.type === 'abyss_reaper') ? 0.36 : 0.22;
            en.telegraphTarget = { x: nearest.x + nearest.w / 2, y: nearest.y + nearest.h / 2 };
          }
          en.aiState = 'windup';
        }
      } else {
        // Organic stealth patrol with natural look-around pauses (not robotic nonstop walking!)
        if (en.aiState === 'pause') {
          en.stateTimer -= dt;
          targetVx = 0;
          if (en.stateTimer <= 0) {
            en.aiState = 'patrol';
            en.stateTimer = 1.2 + Math.random() * 1.4;
            if (Math.random() < 0.5) en.patrolDir *= -1;
          }
        } else {
          en.aiState = 'patrol';
          en.stateTimer -= dt;
          targetVx = en.patrolDir * en.speed * 0.55;
          en.facing = en.patrolDir;
          if (en.x <= en.patrolMin) { en.patrolDir = 1; en.aiState = 'pause'; en.stateTimer = 0.65; }
          if (en.x >= en.patrolMax) { en.patrolDir = -1; en.aiState = 'pause'; en.stateTimer = 0.65; }
          if (en.stateTimer <= 0) {
            en.aiState = 'pause';
            en.stateTimer = 0.5 + Math.random() * 0.8;
          }
        }
      }

      // Smooth human acceleration/deceleration
      en.vx = approach(en.vx, targetVx * slowMult, 1100 * dt);
      if (en.type === 'bomber' || en.type === 'drone' || en.type === 'frost_valkyrie') {
        en.x = Math.max(en.patrolMin, Math.min(en.patrolMax, en.x + en.vx * dt));
        en.y += en.vy * dt;
      } else {
        en.vy = Math.min(PHYSICS.MAX_FALL, en.vy + PHYSICS.GRAVITY * dt);
        moveAndCollide(en, dt, solids);
        if (en.x < en.patrolMin) { en.x = en.patrolMin; en.vx = Math.max(0, en.vx); }
        if (en.x > en.patrolMax) { en.x = en.patrolMax; en.vx = Math.min(0, en.vx); }
      }

      en.runPhase += (Math.abs(en.vx) * 0.045 + 1.5) * dt;
      updateScarf(en, dt, 12);

      // Melee strike lunge check during slashTimer
      if (en.slashTimer > 0 && nearest && aabb(en, nearest)) {
        damagePlayer(state, nearest, (en.type === 'shogun' || en.type === 'eclipseLord') ? 34 : (en.type === 'warden' ? 28 : 22), en.facing * 280, -270);
      }
    }
  }

  function executeEnemyAttack(state, en, target) {
    const cx = en.x + en.w / 2;
    const cy = en.y + en.h * 0.4;
    const tx = target.x + target.w / 2;
    const ty = target.y + target.h * 0.45;
    const angle = Math.atan2(ty - cy, tx - cx);

    if (en.attackKind === 'melee') {
      en.slashTimer = 0.2;
      en.vx = en.facing * 330; // Lunge strike
      state.sound('slash');
      const hitBox = {
        x: en.facing > 0 ? en.x : en.x - 36,
        y: en.y - 4,
        w: en.w + 36,
        h: en.h + 8
      };
      if (aabb(hitBox, target)) {
        damagePlayer(state, target, (en.type === 'shogun' || en.type === 'eclipseLord') ? 34 : (en.type === 'warden' ? 28 : 22), en.facing * 290, -280);
      }
      return;
    }

    en.throwTimer = 0.18;
    if (en.type === 'scout') {
      state.projectiles.push({
        ownerType: 'enemy', ownerId: -1, kind: 'kunai',
        x: cx, y: cy, vx: Math.cos(angle) * 360, vy: Math.sin(angle) * 360,
        r: 7, playerDamage: 18, color: '#f87171', life: 2.0
      });
    } else if (en.type === 'raider') {
      // Frost Raider: a tight three-kunai fan makes standing still unsafe.
      for (let i = -1; i <= 1; i++) {
        const a = angle + i * 0.16;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'kunai', x: cx, y: cy, vx: Math.cos(a) * 440, vy: Math.sin(a) * 440, r: 7, playerDamage: 17, color: '#67e8f9', life: 1.8 });
      }
    } else if (en.type === 'archer') {
      state.projectiles.push({
        ownerType: 'enemy', ownerId: -1, kind: 'dart',
        x: cx, y: cy, vx: Math.cos(angle) * 540, vy: Math.sin(angle) * 540,
        r: 7, playerDamage: 22, color: '#4ade80', life: 2.0
      });
    } else if (en.type === 'bomber') {
      state.projectiles.push({
        ownerType: 'enemy', ownerId: -1, kind: 'bomb',
        x: cx, y: en.y + en.h, vx: (tx - cx) * 0.72, vy: 70,
        r: 10, fuse: 1.05, blastRadius: 74, playerDamage: 32, color: '#f97316', life: 2.0
      });
    } else if (en.type === 'samurai') {
      state.projectiles.push({
        ownerType: 'enemy', ownerId: -1, kind: 'chakram',
        x: cx + en.facing * 20, y: cy, vx: en.facing * 440, vy: 0,
        returnAccel: -en.facing * 530, r: 13, playerDamage: 28, color: '#e2e8f0', life: 1.7
      });
    } else if (en.type === 'warden') {
      // Siege Warden: a low shockwave travels across the ground and must be jumped.
      state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'wave', x: cx + en.facing * 24, y: en.y + en.h - 13, vx: en.facing * 510, vy: 0, r: 12, playerDamage: 30, color: '#fb923c', life: 1.45 });
    } else if (en.type === 'drone') {
      for (let i = -1; i <= 1; i++) {
        const a = angle + i * 0.20;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'arc', x: cx, y: cy, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, r: 8, playerDamage: 23, color: '#a78bfa', life: 2.0 });
      }
    } else if (en.type === 'shade') {
      // Shade blinks through a target, leaving a delayed strike marker behind.
      const dash = Math.min(170, Math.abs(tx - cx));
      en.x = Math.max(en.patrolMin, Math.min(en.patrolMax, en.x + en.facing * dash));
      state.warnings.push({ x: tx - 30, y: target.y - 18, w: 60, h: 68, timer: 0.32, maxTimer: 0.32, damage: 28 });
    } else if (en.type === 'cursed_spirit') {
      for (let i = -1; i <= 1; i += 2) {
        const a = angle + i * 0.14;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'orb', x: cx, y: cy, vx: Math.cos(a) * 390, vy: Math.sin(a) * 390, r: 9, playerDamage: 24, color: '#9333ea', life: 2.1, homing: true, targetId: target.id });
      }
    } else if (en.type === 'demon_brute') {
      state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'wave', x: cx + en.facing * 26, y: en.y + en.h - 14, vx: en.facing * 540, vy: 0, r: 14, playerDamage: 32, color: '#ef4444', life: 1.5 });
      state.shake(4);
    } else if (en.type === 'anbu_captain') {
      for (let i = -1; i <= 1; i++) {
        const a = angle + i * 0.12;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'kunai', x: cx, y: cy, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, r: 7, playerDamage: 20, color: '#e2e8f0', life: 1.9 });
      }
    } else if (en.type === 'blood_kunoichi') {
      for (let i = -1; i <= 1; i += 2) {
        const a = angle + i * 0.18;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'chakram', x: cx, y: cy, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, r: 10, playerDamage: 21, color: '#fb7185', life: 1.8 });
      }
    } else if (en.type === 'pyro_alchemist') {
      state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'bomb', x: cx, y: cy, vx: Math.cos(angle) * 360, vy: -220, r: 10, fuse: 1.1, blastRadius: 78, playerDamage: 28, color: '#f97316', life: 2.0 });
    } else if (en.type === 'frost_valkyrie') {
      for (let i = -1; i <= 1; i++) {
        const a = angle + i * 0.16;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'dart', x: cx, y: cy, vx: Math.cos(a) * 490, vy: Math.sin(a) * 490, r: 8, playerDamage: 22, color: '#67e8f9', life: 2.0 });
      }
    } else if (en.type === 'cyber_ronin') {
      state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'arc', x: cx + en.facing * 18, y: cy, vx: Math.cos(angle) * 580, vy: Math.sin(angle) * 580, r: 9, playerDamage: 24, color: '#22d3ee', life: 1.8 });
    } else if (en.type === 'plague_doctor') {
      state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'bomb', x: cx, y: cy, vx: (tx - cx) * 0.78, vy: -250, r: 9, fuse: 1.0, blastRadius: 84, playerDamage: 25, color: '#4ade80', life: 1.9 });
    } else if (en.type === 'thunder_monk') {
      for (let i = -1; i <= 1; i += 2) {
        const a = angle + i * 0.2;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'arc', x: cx, y: cy, vx: Math.cos(a) * 440, vy: Math.sin(a) * 440, r: 9, playerDamage: 24, color: '#fde047', life: 2.0 });
      }
      state.warnings.push({ x: tx - 26, y: target.y - 140, w: 52, h: 195, timer: 0.65, maxTimer: 0.65, damage: 34 });
    } else if (en.type === 'abyss_reaper') {
      for (let i = -1; i <= 1; i++) {
        const a = angle + i * 0.22;
        state.projectiles.push({ ownerType: 'enemy', ownerId: -1, kind: 'wave', x: cx, y: cy, vx: Math.cos(a) * 480, vy: Math.sin(a) * 480, r: 12, playerDamage: 28, color: '#2dd4bf', life: 1.8 });
      }
      state.warnings.push({ x: tx - 28, y: target.y - 20, w: 56, h: 72, timer: 0.42, maxTimer: 0.42, damage: 32 });
    } else if (en.type === 'onmyoji' || en.type === 'shogun' || en.type === 'eclipseLord') {
      const count = en.type === 'eclipseLord' ? 5 : (en.type === 'shogun' ? 3 : 2);
      for (let i = 0; i < count; i++) {
        const a = angle + (i - (count - 1) / 2) * 0.24;
        state.projectiles.push({
          ownerType: 'enemy', ownerId: -1, kind: 'orb',
          x: cx, y: cy, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400,
          r: en.type === 'eclipseLord' ? 12 : 10, playerDamage: en.type === 'eclipseLord' ? 31 : 26, color: (en.type === 'shogun' || en.type === 'eclipseLord') ? '#f5c451' : '#ec4899', life: 2.4,
          homing: en.type === 'eclipseLord', targetId: target.id
        });
      }
      state.warnings.push({
        x: tx - 24, y: target.y - 120, w: 48, h: 180,
        timer: en.type === 'eclipseLord' ? 0.58 : 0.75, maxTimer: en.type === 'eclipseLord' ? 0.58 : 0.75, damage: en.type === 'eclipseLord' ? 42 : 34
      });
    }
  }

  function updateProjectilesAndWarnings(state, dt, solids) {
    const timeFrozen = (state.timeStopTimer || 0) > 0;
    for (let i = state.warnings.length - 1; i >= 0; i--) {
      if (timeFrozen) continue;
      const w = state.warnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        state.sound('explode');
        state.shake(7);
        spawnParticles(state, w.x + w.w / 2, w.y + w.h / 2, '#f5c451', 20, 260);
        for (const pl of state.players) {
          if (!pl.eliminated && aabb(pl, w)) {
            damagePlayer(state, pl, w.damage, 0, -320);
          }
        }
        state.warnings.splice(i, 1);
      }
    }

    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      if (timeFrozen && pr.ownerType !== 'player') continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        state.projectiles.splice(i, 1);
        continue;
      }

      if (pr.kind === 'bomb') {
        pr.vy += 980 * dt;
        pr.fuse -= dt;
        if (pr.fuse <= 0) {
          state.sound('explode');
          state.shake(8);
          spawnParticles(state, pr.x, pr.y, '#f97316', 24, 280);
          for (const pl of state.players) {
            if (!pl.eliminated && Math.hypot((pl.x + pl.w / 2) - pr.x, (pl.y + pl.h / 2) - pr.y) < pr.blastRadius) {
              damagePlayer(state, pl, pr.playerDamage, (pl.x < pr.x ? -1 : 1) * 280, -300);
            }
          }
          state.projectiles.splice(i, 1);
          continue;
        }
      } else if (pr.returnAccel) {
        // Returning blades curve back toward their owner after passing the target.
        const owner = state.players.find(pl => pl.id === pr.ownerId);
        if (owner) {
          const towardOwner = Math.sign(owner.x + owner.w / 2 - pr.x);
          pr.vx += towardOwner * pr.returnAccel * dt;
          pr.vy += Math.sign(owner.y + owner.h / 2 - pr.y) * pr.returnAccel * 0.18 * dt;
        }
      }
      if (pr.gravity) pr.vy += pr.gravity * dt;

      if (pr.homing) {
        let target = null;
        if (pr.ownerType === 'player' && !state.friendlyFire) {
          let best = 460;
          for (const en of state.enemies) {
            if (en.dead) continue;
            const d = Math.hypot((en.x + en.w / 2) - pr.x, (en.y + en.h / 2) - pr.y);
            if (d < best) { best = d; target = en; }
          }
        } else {
          target = state.players.find(pl => pl.id === pr.targetId && !pl.eliminated && (pl.invisTimer || 0) <= 0);
        }
        if (target) {
          const a = Math.atan2((target.y + target.h / 2) - pr.y, (target.x + target.w / 2) - pr.x);
          pr.vx += Math.cos(a) * 420 * dt;
          pr.vy += Math.sin(a) * 420 * dt;
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };

      if (pr.ownerType === 'player') {
        const owner = state.players.find(p => p.id === pr.ownerId);
        let consumed = false;

        for (const sw of state.level.switches) {
          if (sw.type === 'lever' && aabb(box, sw)) {
            toggleLever(state, sw);
            consumed = true;
            break;
          }
        }

        if (!consumed) {
          if (!pr.hitIds) pr.hitIds = new Set();
          for (const en of state.enemies) {
            if (!en.dead && !pr.hitIds.has(en.id) && aabb(box, en)) {
              pr.hitIds.add(en.id);
              damageEnemy(state, en, pr.damage || 1, owner, !!pr.pierceShield);
              if (pr.slowTimer) en.slowTimer = Math.max(en.slowTimer || 0, pr.slowTimer);
              if (pr.poisonTimer) en.poisonTimer = Math.max(en.poisonTimer || 0, pr.poisonTimer);
              if (pr.stunTimer) en.stunTimer = Math.max(en.stunTimer || 0, pr.stunTimer);
              if (pr.knockback) en.vx = Math.sign(pr.vx || 1) * pr.knockback;
              if (pr.vortex) en.vx = -Math.sign(pr.vx || 1) * 140;
              if (pr.chakraGain && owner) owner.chakra = Math.min(owner.maxChakra, owner.chakra + pr.chakraGain);
              if (pr.blastRadius) {
                spawnRing(state, pr.x, pr.y, pr.color, pr.blastRadius, 0.25, 3);
                spawnParticles(state, pr.x, pr.y, pr.color, 14, 240, true, 'spark');
                for (const otherEn of state.enemies) {
                  if (!otherEn.dead && otherEn.id !== en.id && Math.hypot((otherEn.x + otherEn.w / 2) - pr.x, (otherEn.y + otherEn.h / 2) - pr.y) <= pr.blastRadius) {
                    damageEnemy(state, otherEn, Math.max(1, Math.floor((pr.damage || 2) * 0.65)), owner, !!pr.pierceShield);
                  }
                }
              }
              if (pr.zapRadius) {
                for (const otherEn of state.enemies) {
                  if (!otherEn.dead && otherEn.id !== en.id && Math.hypot((otherEn.x + otherEn.w / 2) - pr.x, (otherEn.y + otherEn.h / 2) - pr.y) <= pr.zapRadius) {
                    damageEnemy(state, otherEn, 1, owner, true);
                    spawnLightningBolt(state, pr.x, pr.y, otherEn.x + otherEn.w / 2, otherEn.y + otherEn.h / 2, '#facc15');
                    spawnParticles(state, otherEn.x + otherEn.w / 2, otherEn.y + otherEn.h / 2, '#facc15', 8, 180, true, 'spark');
                  }
                }
              }
              if (pr.kind !== 'dragon' && !pr.pierce) consumed = true;
              break;
            }
          }
        }

        if (!consumed && state.friendlyFire) {
          for (const other of state.players) {
            if (other.id !== pr.ownerId && !other.eliminated && aabb(box, other)) {
              if (damagePlayer(state, other, pr.playerDamage || 14, (pr.vx >= 0 ? 1 : -1) * 200, -180) && owner) {
                owner.chakra = Math.min(owner.maxChakra, owner.chakra + 12 + (pr.chakraGain || 0));
              }
              consumed = true;
              break;
            }
          }
        }

        if (consumed) {
          state.projectiles.splice(i, 1);
          continue;
        }
      } else {
        let hitPl = false;
        for (const pl of state.players) {
          if (!pl.eliminated && aabb(box, pl)) {
            damagePlayer(state, pl, pr.playerDamage || 18, (pr.vx >= 0 ? 1 : -1) * 200, -210);
            hitPl = true;
            break;
          }
        }
        if (hitPl) {
          state.projectiles.splice(i, 1);
          continue;
        }
      }

      if (pr.kind !== 'dragon' && pr.kind !== 'wave' && !pr.passThroughWalls) {
        let wallHit = false;
        for (const s of solids) {
          if (!s.oneWay && aabb(box, s)) {
            if (pr.kind === 'bomb') {
              pr.vx *= 0.35;
              pr.vy = -120;
            } else if ((pr.bounces || 0) > 0) {
              pr.bounces -= 1;
              pr.vx = -pr.vx;
              pr.vy = -pr.vy * 0.7;
              spawnParticles(state, pr.x, pr.y, pr.color || '#f0abfc', 4, 120);
            } else {
              wallHit = true;
            }
            break;
          }
        }
        if (wallHit) {
          if (pr.blastRadius && pr.ownerType === 'player') {
            const owner = state.players.find(p => p.id === pr.ownerId);
            spawnRing(state, pr.x, pr.y, pr.color, pr.blastRadius, 0.25, 3);
            spawnParticles(state, pr.x, pr.y, pr.color, 14, 240, true, 'spark');
            for (const en of state.enemies) {
              if (!en.dead && Math.hypot((en.x + en.w / 2) - pr.x, (en.y + en.h / 2) - pr.y) <= pr.blastRadius) {
                damageEnemy(state, en, Math.max(1, Math.floor((pr.damage || 2) * 0.75)), owner, !!pr.pierceShield);
              }
            }
          } else {
            spawnParticles(state, pr.x, pr.y, pr.color || '#cbd5e1', 5, 110);
          }
          state.projectiles.splice(i, 1);
        }
      }
    }
  }

  function updateParticles(state, dt) {
    if (state.particles.length > 220) {
      state.particles.splice(0, state.particles.length - 220);
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'ring') {
        const progress = 1 - pt.life / pt.maxLife;
        pt.size = 6 + (pt.maxRadius - 6) * (1 - Math.pow(1 - progress, 2));
      } else if (pt.kind === 'smoke') {
        pt.vx *= Math.max(0, 1 - dt * 3.5);
        pt.vy -= 45 * dt;
        pt.size += dt * 18;
      } else if (pt.kind === 'text' || pt.kind === 'slash_arc' || pt.kind === 'bolt') {
        // No gravity for floating combat text, slash arcs, or lightning bolts
      } else {
        pt.vy += 320 * dt;
      }
    }
  }

  const exported = {
    PHYSICS,
    WEAPON_LIBRARY,
    ABILITY_LIBRARY,
    CHARACTER_LIBRARY,
    getWeapon,
    getAbility,
    getCharacter,
    aabb,
    createPlayer,
    createEnemy,
    getSolidList,
    updatePlayer,
    updateClones,
    updateLevelMechanics,
    updateEnemies,
    updateProjectilesAndWarnings,
    updateParticles,
    damagePlayer,
    killPlayerLife,
    checkWinConditions,
    computeAIInput
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  global.ShadowEntities = exported;
})(typeof window !== 'undefined' ? window : globalThis);
