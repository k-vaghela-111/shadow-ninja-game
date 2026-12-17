/**
 * Handcrafted, non-recursive levels (5 massive realms) and 3 unique 1v1 Duel Arenas.
 * Exported for both browser (window.ShadowLevels) and Node.js test validation.
 */
(function (global) {
  'use strict';

  const THEMES = {
    bamboo: {
      name: 'Bamboo Mist Valley',
      skyTop: '#040814',
      skyMid: '#0b1b2b',
      skyBot: '#152e3a',
      moonColor: '#e8f4ff',
      moonGlow: 'rgba(130, 210, 255, 0.25)',
      accent: '#38bdf8',
      stoneTop: '#264653',
      stoneBody: '#111d26',
      stoneEdge: '#52b788',
      fogColor: 'rgba(120, 210, 200, 0.08)',
      particleType: 'blossom'
    },
    shrine: {
      name: 'Sunken Shrine of Torii',
      skyTop: '#060714',
      skyMid: '#131632',
      skyBot: '#1c2444',
      moonColor: '#ffe4c4',
      moonGlow: 'rgba(255, 165, 110, 0.24)',
      accent: '#f59e0b',
      stoneTop: '#333b5c',
      stoneBody: '#121626',
      stoneEdge: '#e76f51',
      fogColor: 'rgba(90, 140, 220, 0.09)',
      particleType: 'rain'
    },
    citadel: {
      name: 'Obsidian Clockwork Citadel',
      skyTop: '#05040d',
      skyMid: '#150d28',
      skyBot: '#21143d',
      moonColor: '#d8b4fe',
      moonGlow: 'rgba(168, 85, 247, 0.28)',
      accent: '#c084fc',
      stoneTop: '#2f294f',
      stoneBody: '#110e1f',
      stoneEdge: '#a855f7',
      fogColor: 'rgba(168, 85, 247, 0.08)',
      particleType: 'spark'
    },
    volcano: {
      name: 'Crimson Volcano Spire',
      skyTop: '#0c0406',
      skyMid: '#260b10',
      skyBot: '#421215',
      moonColor: '#ff7b54',
      moonGlow: 'rgba(255, 68, 34, 0.34)',
      accent: '#fb7185',
      stoneTop: '#4a2328',
      stoneBody: '#1a0c0e',
      stoneEdge: '#f97316',
      fogColor: 'rgba(255, 90, 40, 0.1)',
      particleType: 'ember'
    },
    eclipse: {
      name: "Eclipse Emperor's Sanctum",
      skyTop: '#050308',
      skyMid: '#1c1220',
      skyBot: '#2c1e16',
      moonColor: '#050308',
      moonGlow: 'rgba(245, 196, 81, 0.48)',
      accent: '#f5c451',
      stoneTop: '#3a3040',
      stoneBody: '#141019',
      stoneEdge: '#f5c451',
      fogColor: 'rgba(245, 196, 81, 0.09)',
      particleType: 'goldleaf'
    },
    glacier: {
      name: 'Frostfang Glacier',
      skyTop: '#030b1a',
      skyMid: '#0a2240',
      skyBot: '#153e5c',
      moonColor: '#e0f7ff',
      moonGlow: 'rgba(103, 232, 249, 0.34)',
      accent: '#67e8f9',
      stoneTop: '#2a5876',
      stoneBody: '#0c1c2b',
      stoneEdge: '#a5f3fc',
      fogColor: 'rgba(165, 243, 252, 0.11)',
      particleType: 'snow'
    },
    sakura: {
      name: 'Crimson Sakura Night',
      skyTop: '#0a0414',
      skyMid: '#240c28',
      skyBot: '#3c1432',
      moonColor: '#ffe4ef',
      moonGlow: 'rgba(251, 113, 133, 0.36)',
      accent: '#fb7185',
      stoneTop: '#41253a',
      stoneBody: '#160b16',
      stoneEdge: '#f472b6',
      fogColor: 'rgba(244, 114, 182, 0.10)',
      particleType: 'sakura'
    },
    abyss: {
      name: 'Void Abyssal Rift',
      skyTop: '#04020c',
      skyMid: '#12082a',
      skyBot: '#1d1042',
      moonColor: '#c4b5fd',
      moonGlow: 'rgba(139, 92, 246, 0.38)',
      accent: '#a78bfa',
      stoneTop: '#2c1e4a',
      stoneBody: '#0d071c',
      stoneEdge: '#2dd4bf',
      fogColor: 'rgba(45, 212, 191, 0.09)',
      particleType: 'void'
    },
    jungle: {
      name: 'Emerald Canopy Jungle',
      skyTop: '#02120a',
      skyMid: '#072b1c',
      skyBot: '#104930',
      moonColor: '#d9f99d',
      moonGlow: 'rgba(132, 204, 22, 0.36)',
      accent: '#4ade80',
      stoneTop: '#23533a',
      stoneBody: '#0c1f16',
      stoneEdge: '#84cc16',
      fogColor: 'rgba(74, 222, 128, 0.11)',
      particleType: 'firefly'
    },
    sunlit_canyon: {
      name: 'Amber Sunset Canyon',
      skyTop: '#160818',
      skyMid: '#4f1d28',
      skyBot: '#9a3b24',
      moonColor: '#fde68a',
      moonGlow: 'rgba(251, 146, 60, 0.42)',
      accent: '#fb923c',
      stoneTop: '#78350f',
      stoneBody: '#291208',
      stoneEdge: '#f59e0b',
      fogColor: 'rgba(251, 146, 60, 0.14)',
      particleType: 'dust'
    },
    storm_ocean: {
      name: 'Tempest Sea Cliffs',
      skyTop: '#030812',
      skyMid: '#0b1f30',
      skyBot: '#133548',
      moonColor: '#cbd5e1',
      moonGlow: 'rgba(56, 189, 248, 0.28)',
      accent: '#38bdf8',
      stoneTop: '#263a4a',
      stoneBody: '#0c151f',
      stoneEdge: '#7dd3fc',
      fogColor: 'rgba(148, 163, 184, 0.14)',
      particleType: 'storm'
    },
    neon_cyber: {
      name: 'Midnight Neon Dojo',
      skyTop: '#04030d',
      skyMid: '#120826',
      skyBot: '#1d0d3a',
      moonColor: '#f0abfc',
      moonGlow: 'rgba(232, 121, 249, 0.36)',
      accent: '#22d3ee',
      stoneTop: '#241b40',
      stoneBody: '#090714',
      stoneEdge: '#22d3ee',
      fogColor: 'rgba(34, 211, 238, 0.10)',
      particleType: 'neonrain'
    },
    blood_eclipse: {
      name: 'Crimson Blood-Moon Peak',
      skyTop: '#0a0205',
      skyMid: '#2a0610',
      skyBot: '#4c0b19',
      moonColor: '#dc2626',
      moonGlow: 'rgba(239, 68, 68, 0.48)',
      accent: '#f43f5e',
      stoneTop: '#3d1620',
      stoneBody: '#14060b',
      stoneEdge: '#fb7185',
      fogColor: 'rgba(244, 63, 94, 0.12)',
      particleType: 'ash'
    },
    astral_sky: {
      name: 'Celestial Cloud Citadel',
      skyTop: '#060a24',
      skyMid: '#13214d',
      skyBot: '#293e7a',
      moonColor: '#fef9c3',
      moonGlow: 'rgba(250, 204, 21, 0.38)',
      accent: '#fde047',
      stoneTop: '#3c4a75',
      stoneBody: '#151b33',
      stoneEdge: '#fde047',
      fogColor: 'rgba(224, 242, 254, 0.14)',
      particleType: 'starlight'
    }
  };

  function makeRaceLevels() {
    // Shared long-form blueprint for the five post-Sanctum realms.  Each realm
    // deliberately has a different route, danger mix, gate puzzle and enemy roster.
    function makeExtendedRealm(config) {
      const width = config.width;
      const end = width - 40;
      const gateX = width - 680;
      const floorY = 1080;
      const bossGate = config.boss ? [{
        id: `gate_${config.number}_boss`, x: gateX, y: 840, w: 48, h: 200,
        color: '#f5c451', reqSwitches: [], bossId: config.boss.id, open: false
      }] : [{
        id: `gate_${config.number}_seal`, x: gateX, y: 840, w: 48, h: 200,
        color: config.accent, reqSwitches: [`sw_${config.number}_seal`], open: false
      }];
      const switches = config.boss ? [] : [{
        id: `sw_${config.number}_seal`, type: 'lever', x: width - 1040, y: 760,
        w: 34, h: 40, targetGate: `gate_${config.number}_seal`, active: false, label: 'ANCIENT SEAL'
      }];

      return {
        id: `level${config.number}`,
        number: config.number,
        title: `LEVEL ${config.number} · ${config.name.toUpperCase()}`,
        shortName: config.name,
        subtitle: config.subtitle,
        theme: config.theme,
        width,
        height: 1600,
        p1Spawn: { x: 110, y: 1110 },
        p2Spawn: { x: 170, y: 1110 },
        finish: { x: width - 250, y: 910, w: 90, h: 130 },
        solids: [
          { x: -40, y: 0, w: 40, h: 1600 },
          { x: 0, y: 1160, w: 760, h: 440 },
          { x: 980, y: 1080, w: 860, h: 520 },
          { x: 1160, y: 890, w: 180, h: 26, oneWay: true },
          { x: 1480, y: 730, w: 220, h: 26, oneWay: true },
          { x: 2050, y: 1130, w: 1050, h: 470 },
          { x: 2240, y: 910, w: 170, h: 26, oneWay: true },
          { x: 2580, y: 690, w: 220, h: 28 },
          { x: 3350, y: 1050, w: 1050, h: 550 },
          { x: 3590, y: 820, w: 190, h: 26, oneWay: true },
          { x: 3980, y: 650, w: 180, h: 26, oneWay: true },
          { x: 4650, y: 1100, w: 1160, h: 500 },
          { x: 4870, y: 850, w: 210, h: 26, oneWay: true },
          { x: 5260, y: 660, w: 180, h: 26, oneWay: true },
          { x: 6100, y: 1040, w: width - 6060, h: 560 },
          { x: gateX - 210, y: 640, w: 150, h: 200 },
          { x: end, y: 0, w: 40, h: 1600 }
        ],
        gates: gateGateSafe(gateX, bossGate),
        switches,
        crates: [{ id: `crate_${config.number}`, x: 2710, y: 642, w: 48, h: 48 }],
        movingPlatforms: [
          { x: 780, y: 1120, w: 115, h: 24, startX: 780, startY: 1120, endX: 900, endY: 990, speed: 115 },
          { x: 3160, y: 1080, w: 110, h: 24, startX: 3160, startY: 1080, endX: 3260, endY: 900, speed: 125 },
          { x: 4470, y: 1080, w: 110, h: 24, startX: 4470, startY: 1080, endX: 4540, endY: 890, speed: 120 }
        ],
        crumblingPlatforms: [
          { x: 1880, y: 1060, w: 110, h: 24 },
          { x: 4420, y: 1030, w: 120, h: 24 },
          { x: 5860, y: 1060, w: 110, h: 24 }
        ],
        hazards: config.hazards,
        portals: config.portals || [],
        windVents: config.windVents || [],
        checkpoints: [
          { x: 1010, y: 1010 }, { x: 3380, y: 980 }, { x: 4680, y: 1030 }, { x: 6120, y: 990 }
        ],
        pickups: [
          { type: 'tripleStar', x: 1240, y: 840 }, { type: 'lifeOrb', x: 2670, y: 640 },
          { type: 'fireStar', x: 3650, y: 770 }, { type: 'shield', x: 4940, y: 800 },
          { type: 'chakraOrb', x: width - 880, y: 970 },
          { type: 'lifeOrb', x: width - 2950, y: 675 }
        ],
        enemies: config.enemies.concat(config.boss ? [config.boss] : [])
      };
    }

    // Keeps the gate list explicit while making the wide, repeatable terrain readable.
    function gateGateSafe(gateX, gates) {
      return gates;
    }
    // =========================================================================
    // LEVEL 1: BAMBOO MIST VALLEY (Width: 5200, Height: 1200)
    // =========================================================================
    const level1 = {
      id: 'level1',
      number: 1,
      title: 'LEVEL 1 · BAMBOO MIST VALLEY',
      shortName: 'Bamboo Mist Valley',
      subtitle: 'Pressure plates, stone gate levers, dart statues & scouts',
      theme: 'bamboo',
      width: 5200,
      height: 1200,
      p1Spawn: { x: 110, y: 820 },
      p2Spawn: { x: 170, y: 820 },
      finish: { x: 4960, y: 690, w: 90, h: 130 },
      solids: [
        // Left boundary & start terrace
        { x: -40, y: 0, w: 40, h: 1200 },
        { x: 0, y: 900, w: 720, h: 300 },
        { x: 420, y: 780, w: 160, h: 120 },
        // Pit 1 -> Mid bamboo ridge
        { x: 860, y: 860, w: 540, h: 340 },
        { x: 1020, y: 730, w: 180, h: 32, oneWay: true },
        // Lower vs Upper canopy split (Twin Stones Gate Puzzle)
        { x: 1490, y: 900, w: 940, h: 300 },
        // Ceiling barrier above lower road forcing either lever or upper canopy
        { x: 1850, y: 480, w: 180, h: 250 },
        // Upper bamboo canopy shelves
        { x: 1520, y: 720, w: 140, h: 24, oneWay: true },
        { x: 1680, y: 580, w: 150, h: 24, oneWay: true },
        { x: 1840, y: 450, w: 220, h: 30 },
        { x: 2120, y: 560, w: 170, h: 24, oneWay: true },
        // Wall-jump tower after gate 1a
        { x: 2430, y: 760, w: 450, h: 440 },
        // Poison Dart Ravine (Crate + Pressure Plate Puzzle)
        { x: 2980, y: 880, w: 920, h: 320 },
        { x: 3050, y: 700, w: 210, h: 28, oneWay: true }, // Crate shelf
        { x: 3450, y: 480, w: 180, h: 240 }, // Wall above gate_1b
        { x: 3290, y: 580, w: 140, h: 24, oneWay: true },
        // Tengu Canopy & Final Samurai Bridge
        { x: 4040, y: 840, w: 440, h: 360 },
        { x: 4160, y: 690, w: 170, h: 24, oneWay: true },
        { x: 4590, y: 820, w: 650, h: 380 },
        { x: 5200, y: 0, w: 40, h: 1200 }
      ],
      gates: [
        { id: 'gate_1a', x: 1910, y: 730, w: 44, h: 170, color: '#38bdf8', reqSwitches: ['sw_1a'], open: false },
        { id: 'gate_1b', x: 3510, y: 720, w: 44, h: 160, color: '#52b788', reqSwitches: ['sw_1b'], open: false }
      ],
      switches: [
        { id: 'sw_1a', type: 'lever', x: 1740, y: 540, w: 34, h: 40, targetGate: 'gate_1a', active: false, label: 'GATE LEVER' },
        { id: 'sw_1b', type: 'plate', x: 3330, y: 866, w: 72, h: 14, targetGate: 'gate_1b', active: false, requiresWeight: true, label: 'WEIGHT PLATE' }
      ],
      crates: [
        { id: 'crate_1', x: 3120, y: 652, w: 48, h: 48 }
      ],
      movingPlatforms: [
        { x: 740, y: 860, w: 100, h: 24, startX: 735, startY: 860, endX: 735, endY: 750, speed: 75 },
        { x: 2885, y: 820, w: 85, h: 24, startX: 2885, startY: 820, endX: 2885, endY: 720, speed: 85 }
      ],
      crumblingPlatforms: [
        { x: 1390, y: 870, w: 95, h: 24 },
        { x: 3915, y: 840, w: 110, h: 24 },
        { x: 4490, y: 820, w: 95, h: 24 }
      ],
      hazards: [
        { type: 'spikes', x: 590, y: 880, w: 90, h: 20 },
        { type: 'spikes', x: 1650, y: 880, w: 90, h: 20 },
        { type: 'dartStatue', x: 3790, y: 828, w: 42, h: 52, dir: -1, interval: 2.0, phase: 0.2 },
        { type: 'pendulum', pivotX: 4320, pivotY: 480, length: 230, speed: 2.2, angleRange: 0.85 },
        { type: 'spikes', x: 4650, y: 800, w: 70, h: 20 }
      ],
      portals: [],
      windVents: [],
      checkpoints: [
        { x: 1495, y: 830 },
        { x: 2990, y: 810 },
        { x: 4050, y: 770 }
      ],
      pickups: [
        { type: 'tripleStar', x: 1110, y: 685 },
        { type: 'lifeOrb', x: 1940, y: 405 },
        { type: 'chakraOrb', x: 2560, y: 710 },
        { type: 'shield', x: 4240, y: 645 }
      ],
      enemies: [
        { type: 'scout', x: 480, y: 730, patrolMin: 430, patrolMax: 550 },
        { type: 'scout', x: 1120, y: 800, patrolMin: 900, patrolMax: 1340 },
        { type: 'archer', x: 1290, y: 800, patrolMin: 1180, patrolMax: 1360 },
        { type: 'scout', x: 2150, y: 840, patrolMin: 1980, patrolMax: 2380 },
        { type: 'archer', x: 2740, y: 700, patrolMin: 2470, patrolMax: 2830 },
        { type: 'bomber', x: 3250, y: 540, patrolMin: 3040, patrolMax: 3440 },
        { type: 'archer', x: 3720, y: 820, patrolMin: 3580, patrolMax: 3860 },
        { type: 'bomber', x: 4260, y: 530, patrolMin: 4060, patrolMax: 4440 },
        { type: 'samurai', x: 4780, y: 760, patrolMin: 4680, patrolMax: 4920 }
      ]
    };

    // =========================================================================
    // LEVEL 2: SUNKEN SHRINE OF TORII (Width: 5600, Height: 1300)
    // =========================================================================
    const level2 = {
      id: 'level2',
      number: 2,
      title: 'LEVEL 2 · SUNKEN SHRINE OF TORII',
      shortName: 'Sunken Shrine',
      subtitle: 'Dual-rune locks, shadow portals, rolling blades & water chasms',
      theme: 'shrine',
      width: 5600,
      height: 1300,
      p1Spawn: { x: 100, y: 880 },
      p2Spawn: { x: 165, y: 880 },
      finish: { x: 5360, y: 650, w: 90, h: 130 },
      solids: [
        { x: -40, y: 0, w: 40, h: 1300 },
        { x: 0, y: 960, w: 620, h: 340 },
        { x: 820, y: 900, w: 520, h: 400 },
        { x: 960, y: 740, w: 180, h: 24, oneWay: true },
        // Sequence Seal Chamber
        { x: 1520, y: 920, w: 1080, h: 380 },
        { x: 1680, y: 760, w: 190, h: 24, oneWay: true },
        { x: 1880, y: 600, w: 220, h: 28 },
        { x: 2150, y: 740, w: 190, h: 24, oneWay: true },
        { x: 2300, y: 430, w: 160, h: 310 }, // Wall above Twin-Seal Gate
        // Secret Upper Portal Ledge
        { x: 2560, y: 580, w: 240, h: 28 },
        // Rolling Blade Bridge
        { x: 2740, y: 860, w: 1120, h: 440 },
        { x: 3120, y: 680, w: 200, h: 24, oneWay: true },
        { x: 3480, y: 660, w: 200, h: 24, oneWay: true },
        // Pagoda Courtyard
        { x: 4060, y: 880, w: 580, h: 420 },
        { x: 4220, y: 700, w: 230, h: 24, oneWay: true },
        // Final Shrine Ascent
        { x: 4780, y: 780, w: 860, h: 520 },
        { x: 5600, y: 0, w: 40, h: 1300 }
      ],
      gates: [
        { id: 'gate_2a', x: 2358, y: 740, w: 44, h: 180, color: '#f59e0b', reqSwitches: ['sw_2a', 'sw_2b'], open: false }
      ],
      switches: [
        { id: 'sw_2a', type: 'lever', x: 1970, y: 560, w: 34, h: 40, targetGate: 'gate_2a', active: false, label: 'SEAL I' },
        { id: 'sw_2b', type: 'lever', x: 2230, y: 700, w: 34, h: 40, targetGate: 'gate_2a', active: false, label: 'SEAL II' }
      ],
      crates: [],
      movingPlatforms: [
        { x: 640, y: 940, w: 110, h: 24, startX: 640, startY: 940, endX: 740, endY: 880, speed: 95 },
        { x: 1370, y: 900, w: 110, h: 24, startX: 1370, startY: 900, endX: 1450, endY: 820, speed: 90 },
        { x: 4650, y: 860, w: 105, h: 24, startX: 4650, startY: 860, endX: 4650, endY: 740, speed: 100 }
      ],
      crumblingPlatforms: [
        { x: 3890, y: 860, w: 140, h: 24 },
        { x: 2630, y: 890, w: 95, h: 24 }
      ],
      hazards: [
        { type: 'spikes', x: 460, y: 940, w: 80, h: 20 },
        { type: 'dartStatue', x: 1270, y: 848, w: 42, h: 52, dir: -1, interval: 1.85, phase: 0.4 },
        { type: 'roller', x: 2920, y: 842, minX: 2800, maxX: 3340, speed: 210, radius: 22 },
        { type: 'roller', x: 3550, y: 842, minX: 3380, maxX: 3820, speed: 230, radius: 22 },
        { type: 'pendulum', pivotX: 4330, pivotY: 460, length: 240, speed: 2.5, angleRange: 0.9 },
        { type: 'dartStatue', x: 5220, y: 728, w: 42, h: 52, dir: -1, interval: 1.75, phase: 0.0 }
      ],
      portals: [
        { id: 'p2_a', x: 1740, y: 700, w: 44, h: 60, targetX: 2660, targetY: 510, color: '#f59e0b' },
        { id: 'p2_b', x: 2740, y: 520, w: 44, h: 60, targetX: 1740, targetY: 690, color: '#f59e0b' }
      ],
      windVents: [
        { x: 3940, y: 700, w: 70, h: 220, forceY: -1250 }
      ],
      checkpoints: [
        { x: 1550, y: 850 },
        { x: 2780, y: 790 },
        { x: 4100, y: 810 }
      ],
      pickups: [
        { type: 'tripleStar', x: 1040, y: 695 },
        { type: 'lifeOrb', x: 2620, y: 535 },
        { type: 'fireStar', x: 3570, y: 615 },
        { type: 'shield', x: 4330, y: 655 }
      ],
      enemies: [
        { type: 'scout', x: 430, y: 900, patrolMin: 300, patrolMax: 580 },
        { type: 'archer', x: 1180, y: 840, patrolMin: 900, patrolMax: 1250 },
        { type: 'scout', x: 1820, y: 860, patrolMin: 1620, patrolMax: 2100 },
        { type: 'bomber', x: 2040, y: 470, patrolMin: 1740, patrolMax: 2250 },
        { type: 'archer', x: 3200, y: 620, patrolMin: 3130, patrolMax: 3300 },
        { type: 'bomber', x: 3560, y: 520, patrolMin: 3320, patrolMax: 3800 },
        { type: 'samurai', x: 4440, y: 820, patrolMin: 4180, patrolMax: 4590 },
        { type: 'archer', x: 4980, y: 720, patrolMin: 4840, patrolMax: 5150 },
        { type: 'samurai', x: 5120, y: 720, patrolMin: 4900, patrolMax: 5200 }
      ]
    };

    // =========================================================================
    // LEVEL 3: OBSIDIAN CLOCKWORK CITADEL (Width: 5800, Height: 1400)
    // =========================================================================
    const level3 = {
      id: 'level3',
      number: 3,
      title: 'LEVEL 3 · OBSIDIAN CLOCKWORK CITADEL',
      shortName: 'Obsidian Citadel',
      subtitle: 'Laser vents, crate-drop chimneys, portals & Crimson Onmyoji',
      theme: 'citadel',
      width: 5800,
      height: 1400,
      p1Spawn: { x: 100, y: 940 },
      p2Spawn: { x: 165, y: 940 },
      finish: { x: 5560, y: 690, w: 90, h: 130 },
      solids: [
        { x: -40, y: 0, w: 40, h: 1400 },
        { x: 0, y: 1020, w: 720, h: 380 },
        { x: 920, y: 960, w: 680, h: 440 },
        // Crate-Drop Vertical Chimney
        { x: 1680, y: 1020, w: 980, h: 380 },
        { x: 1680, y: 480, w: 40, h: 360 }, // Left chimney wall (gap at bottom)
        { x: 1960, y: 480, w: 40, h: 380 }, // Right chimney wall (crate drops cleanly from y=450)
        { x: 1720, y: 730, w: 120, h: 24, oneWay: true },
        { x: 1840, y: 590, w: 120, h: 24, oneWay: true },
        { x: 1720, y: 450, w: 240, h: 28, oneWay: true },
        { x: 2420, y: 120, w: 180, h: 730 }, // Wall above gate_3a
        // Laser Gauntlet & Shadow Portals
        { x: 2820, y: 940, w: 760, h: 460 },
        { x: 3000, y: 760, w: 170, h: 24, oneWay: true },
        { x: 3320, y: 720, w: 180, h: 24, oneWay: true },
        { x: 3820, y: 880, w: 640, h: 520 },
        // Onmyoji Outer Sanctum
        { x: 4620, y: 820, w: 1220, h: 580 },
        { x: 4780, y: 650, w: 180, h: 24, oneWay: true },
        { x: 5240, y: 420, w: 160, h: 240 }, // Wall above gate_3b
        { x: 5800, y: 0, w: 40, h: 1400 }
      ],
      gates: [
        { id: 'gate_3a', x: 2488, y: 850, w: 44, h: 170, color: '#c084fc', reqSwitches: ['sw_3a'], open: false },
        { id: 'gate_3b', x: 5298, y: 660, w: 44, h: 160, color: '#f5c451', reqSwitches: ['sw_3b'], open: false }
      ],
      switches: [
        { id: 'sw_3a', type: 'plate', x: 2220, y: 1006, w: 74, h: 14, targetGate: 'gate_3a', active: false, requiresWeight: true, label: 'OBSIDIAN PLATE' },
        { id: 'sw_3b', type: 'lever', x: 4850, y: 610, w: 34, h: 40, targetGate: 'gate_3b', active: false, label: 'SANCTUM SEAL' }
      ],
      crates: [
        { id: 'crate_3', x: 1800, y: 402, w: 48, h: 48 }
      ],
      movingPlatforms: [
        { x: 750, y: 1000, w: 120, h: 24, startX: 750, startY: 1000, endX: 840, endY: 910, speed: 110 },
        { x: 2680, y: 980, w: 105, h: 24, startX: 2680, startY: 980, endX: 2740, endY: 900, speed: 105 },
        { x: 4490, y: 860, w: 100, h: 24, startX: 4490, startY: 860, endX: 4490, endY: 760, speed: 100 }
      ],
      crumblingPlatforms: [
        { x: 3610, y: 900, w: 160, h: 24 }
      ],
      hazards: [
        { type: 'laser', x: 1150, y: 800, w: 22, h: 160, period: 2.8, activeDuration: 1.2, phase: 0.2 },
        { type: 'laser', x: 1400, y: 800, w: 22, h: 160, period: 2.8, activeDuration: 1.2, phase: 1.6 },
        { type: 'roller', x: 2980, y: 922, minX: 2860, maxX: 3500, speed: 240, radius: 24 },
        { type: 'laser', x: 4020, y: 720, w: 22, h: 160, period: 2.5, activeDuration: 1.1, phase: 0.5 },
        { type: 'pendulum', pivotX: 4280, pivotY: 460, length: 250, speed: 2.6, angleRange: 0.9 }
      ],
      portals: [
        { id: 'p3_a', x: 3390, y: 660, w: 44, h: 60, targetX: 3880, targetY: 810, color: '#c084fc' },
        { id: 'p3_b', x: 3880, y: 820, w: 44, h: 60, targetX: 3390, targetY: 650, color: '#c084fc' }
      ],
      windVents: [],
      checkpoints: [
        { x: 1710, y: 950 },
        { x: 2860, y: 870 },
        { x: 4660, y: 750 }
      ],
      pickups: [
        { type: 'tripleStar', x: 1000, y: 910 },
        { type: 'lifeOrb', x: 1890, y: 405 },
        { type: 'fireStar', x: 3070, y: 715 },
        { type: 'chakraOrb', x: 4140, y: 830 },
        { type: 'shield', x: 4800, y: 770 }
      ],
      enemies: [
        { type: 'scout', x: 520, y: 960, patrolMin: 340, patrolMax: 680 },
        { type: 'bomber', x: 1260, y: 750, patrolMin: 980, patrolMax: 1520 },
        { type: 'archer', x: 2140, y: 960, patrolMin: 2020, patrolMax: 2380 },
        { type: 'samurai', x: 3180, y: 880, patrolMin: 2900, patrolMax: 3460 },
        { type: 'archer', x: 3410, y: 660, patrolMin: 3330, patrolMax: 3470 },
        { type: 'bomber', x: 4180, y: 620, patrolMin: 3920, patrolMax: 4400 },
        { type: 'onmyoji', x: 5060, y: 760, patrolMin: 4860, patrolMax: 5220 },
        { type: 'samurai', x: 5420, y: 760, patrolMin: 5360, patrolMax: 5520 }
      ]
    };

    // =========================================================================
    // LEVEL 4: CRIMSON VOLCANO SPIRE (Width: 6000, Height: 1500)
    // =========================================================================
    const level4 = {
      id: 'level4',
      number: 4,
      title: 'LEVEL 4 · CRIMSON VOLCANO SPIRE',
      shortName: 'Volcano Spire',
      subtitle: 'Thermal wind updrafts, dual-crate forge & magma traps',
      theme: 'volcano',
      width: 6000,
      height: 1500,
      p1Spawn: { x: 100, y: 1000 },
      p2Spawn: { x: 165, y: 1000 },
      finish: { x: 5760, y: 690, w: 90, h: 130 },
      solids: [
        { x: -40, y: 0, w: 40, h: 1500 },
        { x: 0, y: 1080, w: 680, h: 420 },
        { x: 960, y: 1000, w: 680, h: 500 },
        // Dual-Path Forge (Lower Crate Puzzle + Upper Wall-Jump)
        { x: 1860, y: 1040, w: 1200, h: 460 },
        { x: 1960, y: 840, w: 220, h: 26, oneWay: true },
        { x: 2280, y: 680, w: 260, h: 28 },
        { x: 2600, y: 820, w: 220, h: 26, oneWay: true },
        { x: 2860, y: 120, w: 160, h: 750 }, // Wall above gate_4a
        // Stalactite Bridge & Samurai Squad
        { x: 3280, y: 960, w: 1060, h: 540 },
        { x: 3640, y: 780, w: 220, h: 24, oneWay: true },
        // Caldera Summit
        { x: 4540, y: 860, w: 1500, h: 640 },
        { x: 4720, y: 690, w: 200, h: 24, oneWay: true },
        { x: 5420, y: 420, w: 160, h: 280 }, // Wall above gate_4b
        { x: 6000, y: 0, w: 40, h: 1500 }
      ],
      gates: [
        { id: 'gate_4a', x: 2918, y: 870, w: 44, h: 170, color: '#fb7185', reqSwitches: ['sw_4a', 'sw_4b'], open: false },
        { id: 'gate_4b', x: 5478, y: 700, w: 44, h: 160, color: '#f97316', reqSwitches: ['sw_4c'], open: false }
      ],
      switches: [
        { id: 'sw_4a', type: 'plate', x: 2220, y: 1026, w: 72, h: 14, targetGate: 'gate_4a', active: false, requiresWeight: true, label: 'FORGE PLATE I' },
        { id: 'sw_4b', type: 'plate', x: 2740, y: 1026, w: 72, h: 14, targetGate: 'gate_4a', active: false, requiresWeight: true, label: 'FORGE PLATE II' },
        { id: 'sw_4c', type: 'lever', x: 4800, y: 650, w: 34, h: 40, targetGate: 'gate_4b', active: false, label: 'CALDERA SEAL' }
      ],
      crates: [
        { id: 'crate_4a', x: 2040, y: 792, w: 48, h: 48 },
        { id: 'crate_4b', x: 2680, y: 772, w: 48, h: 48 }
      ],
      movingPlatforms: [
        { x: 1680, y: 1020, w: 115, h: 24, startX: 1680, startY: 1020, endX: 1740, endY: 940, speed: 110 },
        { x: 4380, y: 940, w: 115, h: 24, startX: 4380, startY: 940, endX: 4380, endY: 820, speed: 115 }
      ],
      crumblingPlatforms: [
        { x: 3110, y: 980, w: 130, h: 24 }
      ],
      hazards: [
        { type: 'spikes', x: 490, y: 1060, w: 90, h: 20 },
        { type: 'laser', x: 1260, y: 840, w: 24, h: 160, period: 2.3, activeDuration: 1.1, phase: 0.0 },
        { type: 'pendulum', pivotX: 2410, pivotY: 380, length: 240, speed: 2.8, angleRange: 0.95 },
        { type: 'roller', x: 3480, y: 942, minX: 3340, maxX: 3920, speed: 255, radius: 24 },
        { type: 'dartStatue', x: 4240, y: 908, w: 42, h: 52, dir: -1, interval: 1.65, phase: 0.5 },
        { type: 'laser', x: 5160, y: 700, w: 24, h: 160, period: 2.2, activeDuration: 1.0, phase: 0.8 }
      ],
      portals: [],
      windVents: [
        { x: 760, y: 760, w: 90, h: 360, forceY: -1350 },
        { x: 4410, y: 740, w: 90, h: 280, forceY: -1250 }
      ],
      checkpoints: [
        { x: 1890, y: 970 },
        { x: 3320, y: 890 },
        { x: 4580, y: 790 }
      ],
      pickups: [
        { type: 'fireStar', x: 1040, y: 950 },
        { type: 'lifeOrb', x: 2400, y: 635 },
        { type: 'shield', x: 3740, y: 735 },
        { type: 'tripleStar', x: 4820, y: 810 },
        { type: 'chakraOrb', x: 5300, y: 810 }
      ],
      enemies: [
        { type: 'scout', x: 400, y: 1020, patrolMin: 260, patrolMax: 470 },
        { type: 'archer', x: 1460, y: 940, patrolMin: 1320, patrolMax: 1600 },
        { type: 'bomber', x: 2380, y: 520, patrolMin: 2040, patrolMax: 2740 },
        { type: 'samurai', x: 3720, y: 900, patrolMin: 3420, patrolMax: 3980 },
        { type: 'archer', x: 4120, y: 900, patrolMin: 3980, patrolMax: 4200 },
        { type: 'onmyoji', x: 5000, y: 800, patrolMin: 4740, patrolMax: 5120 },
        { type: 'bomber', x: 5280, y: 610, patrolMin: 5020, patrolMax: 5400 },
        { type: 'samurai', x: 5620, y: 800, patrolMin: 5540, patrolMax: 5720 }
      ]
    };

    // =========================================================================
    // LEVEL 5: ECLIPSE EMPEROR'S SANCTUM (Width: 6400, Height: 1500)
    // =========================================================================
    const level5 = {
      id: 'level5',
      number: 5,
      title: "LEVEL 5 · ECLIPSE EMPEROR'S SANCTUM",
      shortName: 'Eclipse Sanctum',
      subtitle: 'Triple-seal labyrinth, elite guardians & Shadow Shogun Boss',
      theme: 'eclipse',
      width: 6400,
      height: 1500,
      p1Spawn: { x: 100, y: 1000 },
      p2Spawn: { x: 165, y: 1000 },
      finish: { x: 6160, y: 690, w: 90, h: 130 },
      solids: [
        { x: -40, y: 0, w: 40, h: 1500 },
        { x: 0, y: 1080, w: 720, h: 420 },
        { x: 1040, y: 980, w: 620, h: 520 },
        // Four-Trial Labyrinth
        { x: 1880, y: 1020, w: 1460, h: 480 },
        { x: 2040, y: 840, w: 200, h: 24, oneWay: true },
        { x: 2420, y: 680, w: 240, h: 28 },
        { x: 2820, y: 820, w: 200, h: 24, oneWay: true },
        { x: 3120, y: 120, w: 160, h: 730 }, // Wall above Triple-Lock Gate
        // Guarded Ascent
        { x: 3560, y: 940, w: 1120, h: 560 },
        { x: 3880, y: 760, w: 220, h: 24, oneWay: true },
        { x: 4260, y: 740, w: 220, h: 24, oneWay: true },
        // Throne of the Shadow Shogun
        { x: 4880, y: 820, w: 1560, h: 680 },
        { x: 5180, y: 640, w: 200, h: 24, oneWay: true },
        { x: 5660, y: 640, w: 200, h: 24, oneWay: true },
        { x: 5900, y: 400, w: 140, h: 260 }, // Wall above Imperial Gate
        { x: 6400, y: 0, w: 40, h: 1500 }
      ],
      gates: [
        { id: 'gate_5a', x: 3178, y: 850, w: 44, h: 170, color: '#f5c451', reqSwitches: ['sw_5a', 'sw_5b', 'sw_5c'], open: false },
        { id: 'gate_5b', x: 5948, y: 660, w: 44, h: 160, color: '#ff3b5c', reqSwitches: ['sw_5d'], open: false }
      ],
      switches: [
        { id: 'sw_5a', type: 'lever', x: 2120, y: 800, w: 34, h: 40, targetGate: 'gate_5a', active: false, label: 'TRIAL SEAL I' },
        { id: 'sw_5b', type: 'lever', x: 2520, y: 640, w: 34, h: 40, targetGate: 'gate_5a', active: false, label: 'TRIAL SEAL II' },
        { id: 'sw_5c', type: 'plate', x: 2940, y: 1006, w: 72, h: 14, targetGate: 'gate_5a', active: false, requiresWeight: true, label: 'TRIAL WEIGHT' },
        { id: 'sw_5d', type: 'lever', x: 5750, y: 600, w: 34, h: 40, targetGate: 'gate_5b', active: false, label: 'SHOGUN SEAL' }
      ],
      crates: [
        { id: 'crate_5', x: 2880, y: 772, w: 48, h: 48 }
      ],
      movingPlatforms: [
        { x: 1710, y: 990, w: 115, h: 24, startX: 1710, startY: 990, endX: 1770, endY: 910, speed: 120 },
        { x: 4710, y: 920, w: 115, h: 24, startX: 4710, startY: 920, endX: 4710, endY: 800, speed: 120 }
      ],
      crumblingPlatforms: [
        { x: 770, y: 1040, w: 110, h: 24 },
        { x: 905, y: 1010, w: 110, h: 24 },
        { x: 3390, y: 960, w: 130, h: 24 }
      ],
      hazards: [
        { type: 'laser', x: 1280, y: 820, w: 24, h: 160, period: 2.1, activeDuration: 1.0, phase: 0.0 },
        { type: 'dartStatue', x: 2300, y: 968, w: 42, h: 52, dir: 1, interval: 1.7, phase: 0.2 },
        { type: 'roller', x: 3720, y: 922, minX: 3600, maxX: 4160, speed: 270, radius: 24 },
        { type: 'pendulum', pivotX: 4370, pivotY: 440, length: 260, speed: 2.8, angleRange: 0.95 },
        { type: 'laser', x: 5040, y: 660, w: 24, h: 160, period: 2.4, activeDuration: 0.9, phase: 0.4 }
      ],
      portals: [
        { id: 'p5_a', x: 1520, y: 920, w: 44, h: 60, targetX: 1940, targetY: 950, color: '#f5c451' },
        { id: 'p5_b', x: 1940, y: 960, w: 44, h: 60, targetX: 1520, targetY: 910, color: '#f5c451' }
      ],
      windVents: [
        { x: 4740, y: 740, w: 90, h: 260, forceY: -1250 }
      ],
      checkpoints: [
        { x: 1900, y: 950 },
        { x: 3590, y: 870 },
        { x: 4920, y: 750 }
      ],
      pickups: [
        { type: 'fireStar', x: 1140, y: 930 },
        { type: 'lifeOrb', x: 2460, y: 635 },
        { type: 'tripleStar', x: 3980, y: 715 },
        { type: 'shield', x: 4370, y: 695 },
        { type: 'lifeOrb', x: 5270, y: 595 },
        { type: 'chakraOrb', x: 5500, y: 770 }
      ],
      enemies: [
        { type: 'scout', x: 460, y: 1020, patrolMin: 280, patrolMax: 660 },
        { type: 'archer', x: 1460, y: 920, patrolMin: 1320, patrolMax: 1610 },
        { type: 'bomber', x: 2300, y: 540, patrolMin: 2020, patrolMax: 2740 },
        { type: 'samurai', x: 2660, y: 960, patrolMin: 2440, patrolMax: 2980 },
        { type: 'onmyoji', x: 4000, y: 880, patrolMin: 3740, patrolMax: 4220 },
        { type: 'samurai', x: 4480, y: 880, patrolMin: 4280, patrolMax: 4630 },
        { type: 'shogun', x: 5520, y: 740, patrolMin: 5160, patrolMax: 5860 }
      ]
    };

    const level6 = makeExtendedRealm({
      number: 6, name: 'Frostfang Pass', theme: 'glacier', accent: '#67e8f9', width: 9600,
      subtitle: 'Long ice ravines, Frost Raiders and ricochet stars',
      hazards: [
        { type: 'spikes', x: 500, y: 1140, w: 110, h: 20 },
        { type: 'roller', x: 1230, y: 1058, minX: 1010, maxX: 1740, speed: 260, radius: 24 },
        { type: 'laser', x: 2920, y: 970, w: 24, h: 160, period: 2.5, activeDuration: 1.1, phase: 0.3 },
        { type: 'pendulum', pivotX: 4060, pivotY: 410, length: 300, speed: 2.6, angleRange: 0.92 },
        { type: 'dartStatue', x: 5580, y: 1048, w: 42, h: 52, dir: -1, interval: 1.55, phase: 0.4 }
      ],
      windVents: [{ x: 880, y: 800, w: 82, h: 360, forceY: -1320 }],
      enemies: [
        { type: 'raider', x: 450, y: 1112, patrolMin: 240, patrolMax: 690 },
        { type: 'archer', x: 1310, y: 1030, patrolMin: 1040, patrolMax: 1690 },
        { type: 'raider', x: 1660, y: 1030, patrolMin: 1370, patrolMax: 1780 },
        { type: 'warden', x: 2320, y: 1074, patrolMin: 2110, patrolMax: 2980 },
        { type: 'drone', x: 2730, y: 560, patrolMin: 2500, patrolMax: 3000 },
        { type: 'shade', x: 3540, y: 1002, patrolMin: 3400, patrolMax: 4300 },
        { type: 'warden', x: 3980, y: 994, patrolMin: 3690, patrolMax: 4310 },
        { type: 'drone', x: 5110, y: 750, patrolMin: 4760, patrolMax: 5480 },
        { type: 'samurai', x: 6500, y: 992, patrolMin: 6220, patrolMax: 6840 }
      ]
    });
    const level7 = makeExtendedRealm({
      number: 7, name: 'Thunderhead Monastery', theme: 'citadel', accent: '#a78bfa', width: 10000,
      subtitle: 'Storm lifts, lightning wards and teleporting Shades',
      hazards: [
        { type: 'laser', x: 1120, y: 920, w: 24, h: 160, period: 2.0, activeDuration: 0.85, phase: 0 },
        { type: 'laser', x: 1510, y: 920, w: 24, h: 160, period: 2.0, activeDuration: 0.85, phase: 1.0 },
        { type: 'roller', x: 2520, y: 1108, minX: 2100, maxX: 3000, speed: 290, radius: 25 },
        { type: 'pendulum', pivotX: 3820, pivotY: 360, length: 330, speed: 3.0, angleRange: 1.0 },
        { type: 'laser', x: 5460, y: 940, w: 24, h: 160, period: 2.1, activeDuration: 0.9, phase: 0.5 }
      ],
      portals: [{ id: 'p7a', x: 1770, y: 1020, w: 44, h: 60, targetX: 2160, targetY: 1030, color: '#a78bfa' }, { id: 'p7b', x: 2160, y: 1070, w: 44, h: 60, targetX: 1770, targetY: 980, color: '#a78bfa' }],
      windVents: [{ x: 4440, y: 770, w: 90, h: 330, forceY: -1420 }],
      enemies: [
        { type: 'drone', x: 510, y: 870, patrolMin: 260, patrolMax: 700 }, { type: 'shade', x: 1360, y: 1030, patrolMin: 1040, patrolMax: 1750 },
        { type: 'raider', x: 1600, y: 1030, patrolMin: 1200, patrolMax: 1780 }, { type: 'warden', x: 2390, y: 1074, patrolMin: 2110, patrolMax: 2940 },
        { type: 'shade', x: 2810, y: 1074, patrolMin: 2420, patrolMax: 3030 }, { type: 'drone', x: 3710, y: 610, patrolMin: 3440, patrolMax: 4260 },
        { type: 'onmyoji', x: 4070, y: 980, patrolMin: 3760, patrolMax: 4320 }, { type: 'warden', x: 5060, y: 1044, patrolMin: 4750, patrolMax: 5580 },
        { type: 'shade', x: 6640, y: 992, patrolMin: 6230, patrolMax: 7180 }
      ]
    });
    const level8 = makeExtendedRealm({
      number: 8, name: 'Ashen Skyforge', theme: 'volcano', accent: '#fb923c', width: 10400,
      subtitle: 'Magma forges, Siege Wardens and aerial Arc Drones',
      hazards: [
        { type: 'spikes', x: 490, y: 1140, w: 130, h: 20 }, { type: 'dartStatue', x: 1690, y: 1028, w: 42, h: 52, dir: -1, interval: 1.45, phase: 0 },
        { type: 'roller', x: 2750, y: 1108, minX: 2150, maxX: 3010, speed: 310, radius: 26 }, { type: 'pendulum', pivotX: 3970, pivotY: 350, length: 340, speed: 3.1, angleRange: 1.0 },
        { type: 'laser', x: 5340, y: 940, w: 24, h: 160, period: 1.9, activeDuration: 0.85, phase: 0.6 }, { type: 'laser', x: 5640, y: 940, w: 24, h: 160, period: 1.9, activeDuration: 0.85, phase: 1.4 }
      ],
      windVents: [{ x: 870, y: 760, w: 90, h: 400, forceY: -1450 }, { x: 4510, y: 760, w: 90, h: 340, forceY: -1350 }],
      enemies: [
        { type: 'warden', x: 480, y: 1104, patrolMin: 240, patrolMax: 700 }, { type: 'drone', x: 1210, y: 760, patrolMin: 1040, patrolMax: 1740 },
        { type: 'raider', x: 1600, y: 1030, patrolMin: 1200, patrolMax: 1780 }, { type: 'warden', x: 2390, y: 1074, patrolMin: 2120, patrolMax: 2970 },
        { type: 'drone', x: 2780, y: 560, patrolMin: 2480, patrolMax: 3020 }, { type: 'shade', x: 3630, y: 1002, patrolMin: 3400, patrolMax: 4300 },
        { type: 'samurai', x: 4150, y: 994, patrolMin: 3780, patrolMax: 4320 }, { type: 'onmyoji', x: 4970, y: 1030, patrolMin: 4740, patrolMax: 5500 },
        { type: 'warden', x: 6500, y: 992, patrolMin: 6200, patrolMax: 7540 }, { type: 'drone', x: 7080, y: 760, patrolMin: 6720, patrolMax: 7500 }
      ]
    });
    const level9 = makeExtendedRealm({
      number: 9, name: 'Moonless Necropolis', theme: 'abyss', accent: '#2dd4bf', width: 10800,
      subtitle: 'Cursed tombs, phantom charges and orb storms',
      hazards: [
        { type: 'laser', x: 1260, y: 920, w: 24, h: 160, period: 1.8, activeDuration: 0.8, phase: 0 }, { type: 'roller', x: 2700, y: 1108, minX: 2110, maxX: 3010, speed: 320, radius: 26 },
        { type: 'pendulum', pivotX: 4070, pivotY: 320, length: 370, speed: 3.2, angleRange: 1.05 }, { type: 'dartStatue', x: 5550, y: 1048, w: 42, h: 52, dir: -1, interval: 1.25, phase: 0.2 },
        { type: 'laser', x: 5840, y: 880, w: 24, h: 160, period: 1.75, activeDuration: 0.75, phase: 0.8 }
      ],
      portals: [{ id: 'p9a', x: 1540, y: 1020, w: 44, h: 60, targetX: 3450, targetY: 990, color: '#e879f9' }, { id: 'p9b', x: 3450, y: 990, w: 44, h: 60, targetX: 1540, targetY: 980, color: '#e879f9' }],
      enemies: [
        { type: 'shade', x: 460, y: 1112, patrolMin: 240, patrolMax: 700 }, { type: 'drone', x: 1240, y: 760, patrolMin: 1040, patrolMax: 1720 },
        { type: 'onmyoji', x: 1640, y: 1030, patrolMin: 1250, patrolMax: 1780 }, { type: 'warden', x: 2320, y: 1074, patrolMin: 2110, patrolMax: 2980 },
        { type: 'shade', x: 2850, y: 1074, patrolMin: 2480, patrolMax: 3020 }, { type: 'onmyoji', x: 3650, y: 990, patrolMin: 3410, patrolMax: 4300 },
        { type: 'drone', x: 4110, y: 560, patrolMin: 3810, patrolMax: 4300 }, { type: 'samurai', x: 5000, y: 1044, patrolMin: 4740, patrolMax: 5500 },
        { type: 'shade', x: 6460, y: 992, patrolMin: 6180, patrolMax: 7900 }, { type: 'warden', x: 7370, y: 992, patrolMin: 6800, patrolMax: 8000 }
      ]
    });
    const level10 = makeExtendedRealm({
      number: 10, name: 'Eclipse Citadel: Final Trial', theme: 'eclipse', accent: '#f5c451', width: 11400,
      subtitle: 'The longest trial — defeat the Eclipse Sovereign to open the final gate',
      hazards: [
        { type: 'spikes', x: 520, y: 1140, w: 130, h: 20 }, { type: 'laser', x: 1290, y: 920, w: 24, h: 160, period: 1.7, activeDuration: 0.75, phase: 0 },
        { type: 'roller', x: 2700, y: 1108, minX: 2120, maxX: 3010, speed: 330, radius: 27 }, { type: 'pendulum', pivotX: 4040, pivotY: 300, length: 390, speed: 3.3, angleRange: 1.08 },
        { type: 'laser', x: 5200, y: 940, w: 24, h: 160, period: 1.65, activeDuration: 0.72, phase: 0.4 }, { type: 'laser', x: 5600, y: 940, w: 24, h: 160, period: 1.65, activeDuration: 0.72, phase: 1.15 },
        { type: 'dartStatue', x: 6070, y: 988, w: 42, h: 52, dir: 1, interval: 1.2, phase: 0 }
      ],
      windVents: [{ x: 880, y: 750, w: 90, h: 410, forceY: -1480 }, { x: 4510, y: 760, w: 90, h: 340, forceY: -1400 }],
      enemies: [
        { type: 'raider', x: 460, y: 1112, patrolMin: 240, patrolMax: 700 }, { type: 'drone', x: 1210, y: 760, patrolMin: 1030, patrolMax: 1750 },
        { type: 'shade', x: 1600, y: 1030, patrolMin: 1200, patrolMax: 1780 }, { type: 'warden', x: 2360, y: 1074, patrolMin: 2110, patrolMax: 2980 },
        { type: 'onmyoji', x: 2810, y: 570, patrolMin: 2480, patrolMax: 3010 }, { type: 'shade', x: 3600, y: 1002, patrolMin: 3400, patrolMax: 4300 },
        { type: 'samurai', x: 4140, y: 994, patrolMin: 3780, patrolMax: 4320 }, { type: 'drone', x: 5000, y: 760, patrolMin: 4720, patrolMax: 5500 },
        { type: 'warden', x: 6380, y: 992, patrolMin: 6180, patrolMax: 8100 }, { type: 'shogun', x: 7160, y: 992, patrolMin: 6800, patrolMax: 8100 }
      ],
      boss: { id: 'eclipse_sovereign', type: 'eclipseLord', x: 8050, y: 950, patrolMin: 7740, patrolMax: 8580 }
    });

    // The second campaign is deliberately longer than the first one.  It reuses
    // the established art themes (so the visual language stays intact), but each
    // realm changes its hazard rhythm, puzzle gate and enemy/boss lineup.
    const expansionSpecs = [
      ['Glacier Lantern Road', 'glacier', '#67e8f9', 11600, 'Aurora ice bridges, Frost Raiders and a Frost Warden commander', 'warden'],
      ['Copper Cloud Foundry', 'citadel', '#c084fc', 12000, 'Clockwork lifts, Arc Drones and a Shogun forge-master', 'shogun'],
      ['Emberroot Caverns', 'volcano', '#fb7185', 12400, 'Magma vents, crumbling paths and a relentless Shade pack', 'shade'],
      ['Whispering Sakura Sea', 'sakura', '#f472b6', 12800, 'Moonlit sakura bridges, dart shrines and an Onmyoji ritual', 'onmyoji'],
      ['Black Sun Archive', 'abyss', '#2dd4bf', 13200, 'Void portals, laser libraries and an Eclipse Sovereign echo', 'eclipseLord'],
      ['Frostbite Skybridge', 'glacier', '#7dd3fc', 13600, 'Blizzard wind tunnels, rolling blades and a twin Samurai ambush', 'samurai'],
      ['Violet Gear Cathedral', 'citadel', '#a78bfa', 14000, 'Vertical clock towers, rune crates and a Shogun sentinel', 'shogun'],
      ['Cinderfall Observatory', 'volcano', '#f97316', 14400, 'Meteor pendulums, furnace gates and a Siege Warden titan', 'warden'],
      ['Moonshadow Sakura Shrine', 'sakura', '#fb7185', 14800, 'Blossom canopy routes, hidden portals and a Shade sovereign', 'shade'],
      ['Dawnless Throne: Ascension', 'eclipse', '#f5c451', 15200, 'The ultimate expedition: every puzzle, every threat, the Eclipse Sovereign', 'eclipseLord'],
      ['Verdant Canopy Trail', 'jungle', '#4ade80', 15600, 'Lush treetop bridges, poison dart idols and Jungle Scouts', 'samurai'],
      ['Mossfang River Temple', 'jungle', '#84cc16', 16000, 'Sunken jungle ruins, vine updrafts and Temple Wardens', 'warden'],
      ['Firefly Canopy Spire', 'jungle', '#bef264', 16400, 'Bioluminescent cliffs, shadow portals and Canopy Raiders', 'onmyoji'],
      ['Jade Jaguar Ziggurat', 'jungle', '#22c55e', 16800, 'Ancient step-pyramids, rolling stone discs and Jungle Shogun', 'shogun'],
      ['Heart of the Emerald Abyss', 'jungle', '#a3e635', 17200, 'The ultimate jungle expedition — conquer the Emerald Sovereign', 'eclipseLord'],
      ['Redstone Mesa Gauntlet', 'sunlit_canyon', '#fb923c', 17600, 'Sunset canyon cliffs, wind thermals and Canyon Raiders', 'warden'],
      ['Tempest Sea Lighthouse', 'storm_ocean', '#38bdf8', 18000, 'Lightning-lashed sea stacks, rolling blades and Tide Wardens', 'samurai'],
      ['Neo-Edo Rooftop Run', 'neon_cyber', '#22d3ee', 18400, 'Neon rain towers, laser grids and Cyber Drones', 'shogun'],
      ['Blood Moon Battlefield', 'blood_eclipse', '#f43f5e', 18800, 'Scarlet mist, fallen samurai banners and Phantom Shades', 'shade'],
      ['Celestial Cloud Spire', 'astral_sky', '#fde047', 19200, 'Soaring sky-islands, wind gales and Astral Onmyoji', 'onmyoji'],
      ['Golden Mirage Gorge', 'sunlit_canyon', '#f59e0b', 19600, 'Desert obelisks, portal vaults and Sun Samurai', 'shogun'],
      ['Maelstrom Reef Abyss', 'storm_ocean', '#0ea5e9', 20000, 'Crashing storm waves, crumbling sea bridges and Kraken Wardens', 'warden'],
      ['Kuro-Tech Skyrail', 'neon_cyber', '#e879f9', 20400, 'High-speed holographic rooftops and Arc Shoguns', 'shogun'],
      ['Scarlet Eclipse Sanctuary', 'blood_eclipse', '#fb7185', 20800, 'Crimson lightning monoliths and Blood-Moon Lords', 'eclipseLord'],
      ['Heavenly Throne: Grand Finale', 'astral_sky', '#fde047', 21200, 'The ultimate sky expedition — defeat the Astral Eclipse Sovereign', 'eclipseLord']
    ];

    const themeEnemyRosters = {
      glacier: ['raider', 'frost_valkyrie', 'raider', 'warden', 'frost_valkyrie', 'samurai', 'cyber_ronin', 'warden', 'thunder_monk', 'shogun'],
      citadel: ['drone', 'thunder_monk', 'raider', 'anbu_captain', 'drone', 'onmyoji', 'warden', 'cursed_spirit', 'thunder_monk', 'shogun'],
      volcano: ['pyro_alchemist', 'demon_brute', 'shade', 'warden', 'bomber', 'pyro_alchemist', 'demon_brute', 'abyss_reaper', 'warden', 'shogun'],
      sakura: ['blood_kunoichi', 'archer', 'anbu_captain', 'samurai', 'bomber', 'onmyoji', 'blood_kunoichi', 'shade', 'thunder_monk', 'shogun'],
      abyss: ['cursed_spirit', 'drone', 'abyss_reaper', 'warden', 'cursed_spirit', 'onmyoji', 'plague_doctor', 'abyss_reaper', 'warden', 'shogun'],
      jungle: ['plague_doctor', 'archer', 'blood_kunoichi', 'demon_brute', 'bomber', 'anbu_captain', 'warden', 'pyro_alchemist', 'demon_brute', 'shogun'],
      sunlit_canyon: ['raider', 'pyro_alchemist', 'bomber', 'demon_brute', 'frost_valkyrie', 'anbu_captain', 'pyro_alchemist', 'shade', 'thunder_monk', 'shogun'],
      storm_ocean: ['raider', 'frost_valkyrie', 'cyber_ronin', 'warden', 'drone', 'thunder_monk', 'samurai', 'frost_valkyrie', 'warden', 'shogun'],
      neon_cyber: ['cyber_ronin', 'anbu_captain', 'shade', 'cyber_ronin', 'drone', 'onmyoji', 'cursed_spirit', 'drone', 'cyber_ronin', 'shogun'],
      blood_eclipse: ['blood_kunoichi', 'cursed_spirit', 'demon_brute', 'warden', 'bomber', 'abyss_reaper', 'blood_kunoichi', 'shade', 'demon_brute', 'shogun'],
      astral_sky: ['thunder_monk', 'frost_valkyrie', 'anbu_captain', 'warden', 'frost_valkyrie', 'onmyoji', 'cyber_ronin', 'abyss_reaper', 'thunder_monk', 'shogun'],
      eclipse: ['cursed_spirit', 'cyber_ronin', 'abyss_reaper', 'demon_brute', 'drone', 'plague_doctor', 'blood_kunoichi', 'thunder_monk', 'warden', 'shogun']
    };

    const expandedRealms = expansionSpecs.map((spec, index) => {
      const number = index + 11;
      const [name, theme, accent, width, subtitle, bossType] = spec;
      const roster = themeEnemyRosters[theme] || themeEnemyRosters.eclipse;
      const bossId = `boss_${number}`;
      const realm = makeExtendedRealm({
        number, name, theme, accent, width, subtitle,
        hazards: [
          { type: 'spikes', x: 500, y: 1140, w: 120, h: 20 },
          { type: 'laser', x: 1260, y: 920, w: 24, h: 160, period: 1.65 + (index % 3) * 0.2, activeDuration: 0.75, phase: index * 0.3 },
          { type: 'roller', x: 2700, y: 1108, minX: 2120, maxX: 3010, speed: 285 + index * 7, radius: 25 },
          { type: 'pendulum', pivotX: 4050, pivotY: 320, length: 320 + index * 8, speed: 2.7 + index * 0.06, angleRange: 0.96 },
          { type: 'dartStatue', x: 5570, y: 1048, w: 42, h: 52, dir: index % 2 ? 1 : -1, interval: 1.2 + (index % 3) * 0.14, phase: 0.2 },
          { type: 'laser', x: width - 1480, y: 880, w: 24, h: 160, period: 1.9, activeDuration: 0.8, phase: 0.5 }
        ],
        portals: index % 2 === 0 ? [
          { id: `p${number}a`, x: 1760, y: 1020, w: 44, h: 60, targetX: 3460, targetY: 990, color: accent },
          { id: `p${number}b`, x: 3460, y: 990, w: 44, h: 60, targetX: 1760, targetY: 980, color: accent }
        ] : [],
        windVents: [
          { x: 880, y: 760, w: 90, h: 400, forceY: -1370 - index * 12 },
          { x: 4500, y: 770, w: 86, h: 330, forceY: -1280 - index * 9 }
        ],
        enemies: [
          { type: roster[0], x: 470, y: 1070, patrolMin: 240, patrolMax: 700 },
          { type: roster[1], x: 1210, y: 1020, patrolMin: 1040, patrolMax: 1740 },
          { type: roster[2], x: 1610, y: 1020, patrolMin: 1200, patrolMax: 1780 },
          { type: roster[3], x: 2380, y: 1064, patrolMin: 2110, patrolMax: 2980 },
          { type: roster[4], x: 2780, y: 560, patrolMin: 2480, patrolMax: 3020 },
          { type: roster[5], x: 3630, y: 990, patrolMin: 3400, patrolMax: 4300 },
          { type: roster[6], x: 4150, y: 984, patrolMin: 3780, patrolMax: 4320 },
          { type: roster[7], x: 5000, y: 1020, patrolMin: 4740, patrolMax: 5500 },
          { type: roster[8], x: width - 2050, y: 974, patrolMin: width - 2400, patrolMax: width - 1600 },
          { type: roster[9], x: width - 1280, y: 964, patrolMin: width - 1550, patrolMax: width - 850 }
        ],
        boss: { id: bossId, type: bossType, x: width - 760, y: 950, patrolMin: width - 1120, patrolMax: width - 360 }
      });

      // A final, distinct expedition section keeps each new realm adventurous
      // instead of adding empty distance after the main route.
      const tailStart = width - 2700;
      realm.solids.push(
        { x: tailStart, y: 850, w: 180, h: 26, oneWay: true },
        { x: tailStart + 390, y: 710, w: 170, h: 26, oneWay: true },
        { x: tailStart + 800, y: 820, w: 160, h: 26, oneWay: true }
      );
      realm.movingPlatforms.push({ x: tailStart + 160, y: 1010, w: 110, h: 24, startX: tailStart + 160, startY: 1010, endX: tailStart + 160, endY: 780, speed: 125 + index * 3 });
      realm.crumblingPlatforms.push({ x: tailStart + 1130, y: 1000, w: 120, h: 24 });
      realm.checkpoints.push({ x: tailStart + 40, y: 990 }, { x: width - 1450, y: 990 });
      realm.pickups.push({ type: index % 2 ? 'shield' : 'fireStar', x: tailStart + 435, y: 665 }, { type: 'chakraOrb', x: width - 1180, y: 970 });
      if (width >= 15000) {
        const midX = 7600;
        realm.solids.push(
          { x: midX, y: 860, w: 220, h: 26, oneWay: true },
          { x: midX + 380, y: 720, w: 210, h: 26, oneWay: true },
          { x: midX + 760, y: 840, w: 220, h: 26, oneWay: true }
        );
        realm.windVents.push({ x: midX + 240, y: 740, w: 84, h: 300, forceY: -1340 });
        realm.pickups.push({ type: 'lifeOrb', x: midX + 470, y: 675 });
        realm.checkpoints.push({ x: midX + 820, y: 990 });
        realm.enemies.push(
          { type: roster[2], x: midX + 100, y: 980, patrolMin: midX - 200, patrolMax: midX + 550 },
          { type: roster[6], x: midX + 950, y: 974, patrolMin: midX + 650, patrolMax: midX + 1450 }
        );
      }
      return realm;
    });

    function extendHandcraftedRealm(lvl, extraWidth, bossType, accentColor) {
      const oldW = lvl.width;
      const floorY = lvl.finish.y + lvl.finish.h;
      const newW = oldW + extraWidth;
      lvl.solids = lvl.solids.filter(s => !(s.x === oldW && s.w === 40));
      lvl.width = newW;

      // Checkpoint at the former shrine overlook
      lvl.checkpoints.push({ x: oldW - 180, y: floorY - 70 });

      // Expedition Wing: Wind Canyon, Sky Pagoda Shelves, Moving Gondola, Portal Gate & Boss Courtyard
      const w1 = oldW + 140;
      lvl.solids.push(
        { x: w1, y: floorY - 10, w: 720, h: lvl.height - floorY + 10 },
        { x: w1 + 190, y: floorY - 190, w: 180, h: 24, oneWay: true },
        { x: w1 + 480, y: floorY - 310, w: 170, h: 24, oneWay: true },
        // Portal Vault Island
        { x: oldW + 1240, y: floorY - 20, w: 740, h: lvl.height - floorY + 20 },
        { x: oldW + 1440, y: floorY - 210, w: 170, h: 24, oneWay: true },
        { x: oldW + 1720, y: floorY - 460, w: 160, h: 240 },
        // Final Boss Courtyard
        { x: oldW + 2100, y: floorY, w: newW - (oldW + 2100), h: lvl.height - floorY },
        { x: newW, y: 0, w: 40, h: lvl.height }
      );
      lvl.movingPlatforms.push(
        { x: oldW + 940, y: floorY - 20, w: 110, h: 24, startX: oldW + 930, startY: floorY - 20, endX: oldW + 1110, endY: floorY - 140, speed: 115 }
      );
      lvl.crumblingPlatforms.push(
        { x: oldW + 1990, y: floorY - 15, w: 95, h: 24 }
      );
      lvl.windVents.push(
        { x: oldW + 30, y: floorY - 360, w: 90, h: 360, forceY: -1340 }
      );
      const gateId = `gate_${lvl.number}_exp`;
      const swId = `sw_${lvl.number}_exp`;
      lvl.switches.push(
        { id: swId, type: 'lever', x: oldW + 1500, y: floorY - 250, w: 34, h: 40, targetGate: gateId, active: false, label: 'SANCTUM SEAL' }
      );
      lvl.gates.push(
        { id: gateId, x: oldW + 1780, y: floorY - 220, w: 44, h: 200, color: accentColor, reqSwitches: [swId], open: false }
      );
      lvl.portals.push(
        { id: `p${lvl.number}_expA`, x: w1 + 540, y: floorY - 370, w: 44, h: 60, targetX: oldW + 1310, targetY: floorY - 90, color: accentColor },
        { id: `p${lvl.number}_expB`, x: oldW + 1310, y: floorY - 80, w: 44, h: 60, targetX: w1 + 540, targetY: floorY - 370, color: accentColor }
      );
      lvl.hazards.push(
        { type: 'roller', x: w1 + 360, y: floorY - 34, minX: w1 + 160, maxX: w1 + 680, speed: 245, radius: 24 },
        { type: 'laser', x: oldW + 1620, y: floorY - 180, w: 22, h: 160, period: 2.1, activeDuration: 0.85, phase: 0.4 }
      );
      lvl.checkpoints.push({ x: oldW + 2140, y: floorY - 70 });
      lvl.pickups.push(
        { type: 'chakraOrb', x: w1 + 260, y: floorY - 235 },
        { type: 'lifeOrb', x: oldW + 1480, y: floorY - 255 },
        { type: 'shield', x: oldW + 2240, y: floorY - 45 }
      );
      lvl.enemies.push(
        { type: 'raider', x: w1 + 340, y: floorY - 62, patrolMin: w1 + 100, patrolMax: w1 + 660 },
        { type: 'archer', x: oldW + 1500, y: floorY - 72, patrolMin: oldW + 1280, patrolMax: oldW + 1740 },
        { type: 'warden', x: oldW + 2250, y: floorY - 66, patrolMin: oldW + 2130, patrolMax: oldW + 2520 },
        { type: bossType, x: newW - 540, y: floorY - 92, patrolMin: oldW + 2220, patrolMax: newW - 320 }
      );
      lvl.finish = { x: newW - 250, y: floorY - 130, w: 90, h: 130 };
    }

    extendHandcraftedRealm(level1, 2800, 'samurai', '#38bdf8');
    extendHandcraftedRealm(level2, 2800, 'onmyoji', '#f59e0b');
    extendHandcraftedRealm(level3, 2800, 'shogun', '#c084fc');
    extendHandcraftedRealm(level4, 2800, 'warden', '#fb7185');
    extendHandcraftedRealm(level5, 2800, 'eclipseLord', '#f5c451');

    const extraExtended = [level6, level7, level8, level9, level10];
    for (const r of extraExtended) {
      r.solids.push(
        { x: 6500, y: 820, w: 200, h: 26, oneWay: true },
        { x: 6950, y: 690, w: 190, h: 26, oneWay: true },
        { x: 7450, y: 800, w: 210, h: 26, oneWay: true }
      );
      r.checkpoints.push({ x: 7500, y: 990 });
      r.pickups.push({ type: 'shield', x: 7020, y: 645 });
      r.enemies.push(
        { type: 'raider', x: 6600, y: 980, patrolMin: 6250, patrolMax: 7300 },
        { type: 'onmyoji', x: 7800, y: 970, patrolMin: 7300, patrolMax: 8400 }
      );
    }


    // =========================================================================
    // EMPTY-ROAD FIX
    // The long realms (6-35) were authored for ~6000px of route but stretched to
    // 8,000-21,000px wide, so everything past the hand-placed section was one
    // flat, empty slab ("clean road").  This pass scans every realm for stretches
    // with no enemies / hazards / ledges / pickups and fills them with varied,
    // deterministic platforming segments so the road is never blank.
    // =========================================================================
    function fillEmptyStretches(lvl) {
      const G = 1040; // top of the long final ground slab used by every extended realm
      const hasSlab = lvl.solids.some(sl => sl.y === G && sl.h >= 400 && sl.x <= 6100 && sl.x + sl.w >= lvl.width - 100);
      if (!hasSlab) return;

      // --- 1. where is there already something to do? --------------------------------
      const spans = [];
      const add = (a, b) => { if (Number.isFinite(a) && Number.isFinite(b)) spans.push([Math.min(a, b), Math.max(a, b)]); };
      for (const e of lvl.enemies) add(e.patrolMin !== undefined ? e.patrolMin : e.x, e.patrolMax !== undefined ? e.patrolMax : e.x);
      for (const h of lvl.hazards) {
        if (h.pivotX !== undefined) add(h.pivotX - (h.length || 300), h.pivotX + (h.length || 300));
        else if (h.minX !== undefined) add(h.minX, h.maxX);
        else add(h.x, h.x + (h.w || 0));
      }
      for (const key of ['pickups', 'checkpoints', 'portals', 'switches', 'gates', 'crates', 'windVents', 'crumblingPlatforms']) {
        for (const o of (lvl[key] || [])) add(o.x, o.x + (o.w || 0));
      }
      for (const pt of (lvl.portals || [])) add(pt.targetX, pt.targetX);
      for (const m of (lvl.movingPlatforms || [])) add(Math.min(m.startX, m.endX), Math.max(m.startX, m.endX) + m.w);
      for (const sl of lvl.solids) { if (sl.h < 300) add(sl.x, sl.x + sl.w); }
      if (lvl.finish) add(lvl.finish.x, lvl.finish.x + lvl.finish.w);

      spans.sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const sp of spans) {
        const last = merged[merged.length - 1];
        if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]);
        else merged.push([sp[0], sp[1]]);
      }

      // --- 2. deterministic randomness + enemy pool for this realm --------------------
      let seed = (lvl.number || 1) * 7919 + 13;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
      const flyers = new Set(['drone', 'bomber', 'frost_valkyrie']);
      const bossTypes = new Set(['shogun', 'eclipseLord']);
      for (const e of lvl.enemies) { if (e.id) bossTypes.add(e.type); }
      let pool = [...new Set(lvl.enemies.map(e => e.type))].filter(t => !bossTypes.has(t));
      if (!pool.length) pool = ['raider', 'archer', 'samurai'];
      const groundPool = pool.filter(t => !flyers.has(t));
      const airPool = pool.filter(t => flyers.has(t));
      const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
      const groundFoe = (x0, x1) => ({ type: groundPool.length ? pick(groundPool) : 'raider', x: Math.round((x0 + x1) / 2), y: G - 90, patrolMin: Math.round(x0), patrolMax: Math.round(x1) });
      const airFoe = (x0, x1) => ({ type: airPool.length ? pick(airPool) : (groundPool.length ? pick(groundPool) : 'drone'), x: Math.round((x0 + x1) / 2), y: airPool.length ? G - 330 : G - 90, patrolMin: Math.round(x0), patrolMax: Math.round(x1) });
      const carvePit = (x0, w) => {
        const idx = lvl.solids.findIndex(sl => sl.y === G && sl.h >= 400 && sl.x < x0 && sl.x + sl.w > x0 + w);
        if (idx < 0) return false;
        const g = lvl.solids[idx];
        lvl.solids.splice(idx, 1,
          { x: g.x, y: g.y, w: x0 - g.x, h: g.h },
          { x: x0 + w, y: g.y, w: g.x + g.w - (x0 + w), h: g.h });
        return true;
      };
      const rewards = ['chakraOrb', 'shield', 'tripleStar', 'fireStar'];
      const reward = () => rewards[Math.floor(rnd() * rewards.length)];

      // --- 3. segment catalogue (each fits in ~900px, ground is at G) -----------------
      const segments = [
        // ledge run
        (sx) => {
          lvl.solids.push({ x: sx + 60, y: G - 170, w: 190, h: 26, oneWay: true }, { x: sx + 330, y: G - 300, w: 180, h: 26, oneWay: true }, { x: sx + 610, y: G - 200, w: 190, h: 26, oneWay: true });
          lvl.pickups.push({ type: reward(), x: sx + 420, y: G - 345 });
          lvl.enemies.push(groundFoe(sx, sx + 820));
        },
        // spike garden + dart statue
        (sx) => {
          lvl.hazards.push({ type: 'spikes', x: sx + 160, y: G - 20, w: 120, h: 20 }, { type: 'spikes', x: sx + 440, y: G - 20, w: 120, h: 20 },
            { type: 'dartStatue', x: sx + 780, y: G - 52, w: 42, h: 52, dir: -1, interval: 1.45 + rnd() * 0.3, phase: 0.3 });
          lvl.pickups.push({ type: reward(), x: sx + 350, y: G - 150 });
          lvl.enemies.push(groundFoe(sx + 560, sx + 760));
        },
        // short chasm with a high ledge over it (checkpoint right before it)
        (sx) => {
          if (carvePit(sx + 320, 150)) {
            lvl.checkpoints.push({ x: sx + 40, y: G - 50 });
            lvl.solids.push({ x: sx + 280, y: G - 230, w: 230, h: 26, oneWay: true });
            lvl.pickups.push({ type: reward(), x: sx + 395, y: G - 275 });
            lvl.enemies.push(groundFoe(sx + 540, sx + 900));
          } else {
            lvl.enemies.push(groundFoe(sx + 100, sx + 800));
          }
        },
        // laser lane
        (sx) => {
          lvl.hazards.push({ type: 'laser', x: sx + 220, y: G - 160, w: 24, h: 160, period: 2.1, activeDuration: 0.85, phase: rnd() * 1.5 },
            { type: 'laser', x: sx + 520, y: G - 160, w: 24, h: 160, period: 2.1, activeDuration: 0.85, phase: 1 + rnd() * 1.0 });
          lvl.enemies.push(groundFoe(sx + 620, sx + 960));
        },
        // wind shaft to high ledges
        (sx) => {
          lvl.windVents.push({ x: sx + 300, y: 760, w: 90, h: 340, forceY: -1340 });
          lvl.solids.push({ x: sx + 190, y: G - 330, w: 170, h: 26, oneWay: true }, { x: sx + 520, y: G - 430, w: 180, h: 26, oneWay: true });
          lvl.pickups.push({ type: reward(), x: sx + 610, y: G - 475 });
          lvl.enemies.push(airFoe(sx + 120, sx + 820), groundFoe(sx + 500, sx + 900));
        },
        // roller bridge
        (sx) => {
          lvl.hazards.push({ type: 'roller', x: sx + 450, y: G - 22, minX: sx + 100, maxX: sx + 800, speed: 285 + Math.floor(rnd() * 40), radius: 25 });
          lvl.solids.push({ x: sx + 330, y: G - 210, w: 200, h: 26, oneWay: true });
          lvl.pickups.push({ type: reward(), x: sx + 430, y: G - 255 });
          lvl.enemies.push(groundFoe(sx + 700, sx + 1000));
        },
        // ambush with a checkpoint
        (sx) => {
          lvl.checkpoints.push({ x: sx + 40, y: G - 50 });
          lvl.enemies.push(groundFoe(sx + 150, sx + 480), groundFoe(sx + 520, sx + 900));
          lvl.pickups.push({ type: 'shield', x: sx + 120, y: G - 60 });
        },
        // moving-platform hop
        (sx) => {
          lvl.movingPlatforms.push({ x: sx + 330, y: G - 60, w: 110, h: 24, startX: sx + 330, startY: G - 60, endX: sx + 330, endY: G - 270, speed: 120 });
          lvl.solids.push({ x: sx + 520, y: G - 300, w: 200, h: 26, oneWay: true });
          lvl.pickups.push({ type: reward(), x: sx + 620, y: G - 345 });
          lvl.enemies.push(groundFoe(sx + 60, sx + 300), airFoe(sx + 450, sx + 950));
        }
      ];

      // --- 4. fill every big empty stretch --------------------------------------------
      let n = Math.floor(rnd() * segments.length);
      let sinceCheckpoint = 0;
      for (let i = 0; i < merged.length - 1; i++) {
        const gapStart = Math.max(merged[i][1], 6200) + 120;
        const gapEnd = merged[i + 1][0] - 120;
        for (let sx = gapStart; sx + 950 <= gapEnd; sx += 1000) {
          segments[n % segments.length](sx);
          n++;
          sinceCheckpoint++;
          if (sinceCheckpoint >= 3) {
            lvl.checkpoints.push({ x: sx + 960, y: G - 50 });
            sinceCheckpoint = 0;
          }
        }
      }
    }

    const allRealms = [level1, level2, level3, level4, level5, level6, level7, level8, level9, level10, ...expandedRealms];
    for (const realm of allRealms) fillEmptyStretches(realm);
    return allRealms;
  }

  function makeDuelArenas() {
    const arena1 = {
      id: 'arena1',
      number: 1,
      title: 'ARENA 1 · CRIMSON SAKURA PAGODA',
      shortName: 'Sakura Pagoda',
      subtitle: 'Multi-tier eaves, central wind updraft & falling sakura',
      theme: 'sakura',
      isArena: true,
      width: 1400,
      height: 820,
      p1Spawn: { x: 220, y: 580 },
      p2Spawn: { x: 1140, y: 580 },
      solids: [
        { x: -40, y: 0, w: 40, h: 820 },
        { x: 1400, y: 0, w: 40, h: 820 },
        { x: 0, y: 690, w: 1400, h: 160 },
        { x: 160, y: 520, w: 240, h: 24, oneWay: true },
        { x: 1000, y: 520, w: 240, h: 24, oneWay: true },
        { x: 540, y: 400, w: 320, h: 26, oneWay: true },
        { x: 300, y: 270, w: 180, h: 22, oneWay: true },
        { x: 920, y: 270, w: 180, h: 22, oneWay: true }
      ],
      gates: [],
      switches: [],
      crates: [],
      movingPlatforms: [],
      crumblingPlatforms: [],
      hazards: [],
      portals: [],
      windVents: [
        { x: 655, y: 430, w: 90, h: 260, forceY: -1200 }
      ],
      checkpoints: [],
      pickups: [
        { type: 'tripleStar', x: 690, y: 355 },
        { type: 'chakraOrb', x: 380, y: 225 },
        { type: 'chakraOrb', x: 1000, y: 225 }
      ],
      enemies: []
    };

    const arena2 = {
      id: 'arena2',
      number: 2,
      title: 'ARENA 2 · ABYSSAL VOID SANCTUM',
      shortName: 'Abyssal Sanctum',
      subtitle: 'Ambush shadow portals, moving center lift & laser traps',
      theme: 'abyss',
      isArena: true,
      width: 1400,
      height: 820,
      p1Spawn: { x: 180, y: 580 },
      p2Spawn: { x: 1180, y: 580 },
      solids: [
        { x: -40, y: 0, w: 40, h: 820 },
        { x: 1400, y: 0, w: 40, h: 820 },
        { x: 0, y: 690, w: 500, h: 160 },
        { x: 900, y: 690, w: 500, h: 160 },
        { x: 180, y: 480, w: 260, h: 24, oneWay: true },
        { x: 960, y: 480, w: 260, h: 24, oneWay: true },
        { x: 550, y: 340, w: 300, h: 24, oneWay: true }
      ],
      gates: [],
      switches: [],
      crates: [],
      movingPlatforms: [
        { x: 635, y: 620, w: 130, h: 24, startX: 635, startY: 660, endX: 635, endY: 480, speed: 95 }
      ],
      crumblingPlatforms: [],
      hazards: [
        { type: 'laser', x: 420, y: 530, w: 22, h: 160, period: 3.4, activeDuration: 1.0, phase: 0.4 },
        { type: 'laser', x: 958, y: 530, w: 22, h: 160, period: 3.4, activeDuration: 1.0, phase: 2.1 }
      ],
      portals: [
        { id: 'da_1', x: 90, y: 630, w: 44, h: 60, targetX: 1260, targetY: 410, color: '#c084fc' },
        { id: 'da_2', x: 1260, y: 630, w: 44, h: 60, targetX: 90, targetY: 410, color: '#c084fc' }
      ],
      windVents: [],
      checkpoints: [],
      pickups: [
        { type: 'fireStar', x: 690, y: 295 },
        { type: 'shield', x: 300, y: 435 },
        { type: 'chakraOrb', x: 1080, y: 435 }
      ],
      enemies: []
    };

    const arena3 = {
      id: 'arena3',
      number: 3,
      title: 'ARENA 3 · VOLCANIC ECLIPSE ALTAR',
      shortName: 'Volcanic Altar',
      subtitle: 'Swinging blade pendulum, magma edge pits & thermal vents',
      theme: 'volcano',
      isArena: true,
      width: 1400,
      height: 820,
      p1Spawn: { x: 240, y: 580 },
      p2Spawn: { x: 1120, y: 580 },
      solids: [
        { x: -40, y: 0, w: 40, h: 820 },
        { x: 1400, y: 0, w: 40, h: 820 },
        { x: 120, y: 690, w: 1160, h: 160 },
        { x: 340, y: 510, w: 220, h: 24, oneWay: true },
        { x: 840, y: 510, w: 220, h: 24, oneWay: true },
        { x: 590, y: 340, w: 220, h: 24, oneWay: true }
      ],
      gates: [],
      switches: [],
      crates: [],
      movingPlatforms: [],
      crumblingPlatforms: [],
      hazards: [
        { type: 'pendulum', pivotX: 700, pivotY: 160, length: 300, speed: 2.3, angleRange: 0.9 }
      ],
      portals: [],
      windVents: [
        { x: 20, y: 400, w: 90, h: 380, forceY: -1350 },
        { x: 1290, y: 400, w: 90, h: 380, forceY: -1350 }
      ],
      checkpoints: [],
      pickups: [
        { type: 'fireStar', x: 690, y: 295 },
        { type: 'chakraOrb', x: 440, y: 465 },
        { type: 'chakraOrb', x: 940, y: 465 }
      ],
      enemies: []
    };

    return [arena1, arena2, arena3];
  }

  function cloneLevel(levelDef) {
    return JSON.parse(JSON.stringify(levelDef));
  }

  const exported = {
    THEMES,
    RACE_LEVELS: makeRaceLevels(),
    DUEL_ARENAS: makeDuelArenas(),
    cloneLevel
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  global.ShadowLevels = exported;
})(typeof window !== 'undefined' ? window : globalThis);
