'use strict';

const assert = require('assert');
const Levels = require('../js/levels.js');
const Entities = require('../js/entities.js');
const Engine = require('../js/engine.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err.stack}`);
    failed++;
  }
}

function stepFrames(state, inputs, frames) {
  for (let i = 0; i < frames; i++) {
    Engine.stepGameState(state, inputs, 1 / 60);
  }
}

// 1. Validate all 35 levels & 3 arenas
test('All 35 race levels are large, unique, and structurally valid', () => {
  assert.strictEqual(Levels.RACE_LEVELS.length, 35);
  const names = new Set();
  for (const lvl of Levels.RACE_LEVELS) {
    assert(lvl.width >= 5200, `${lvl.id} width too small: ${lvl.width}`);
    assert(!names.has(lvl.shortName), `Duplicate level name: ${lvl.shortName}`);
    names.add(lvl.shortName);
    assert(lvl.finish && lvl.finish.x > lvl.width - 400, `${lvl.id} finish gate misplaced`);
    assert(lvl.enemies.length >= 7, `${lvl.id} needs tiered enemies`);
    const tiers = new Set(lvl.enemies.map(e => e.type));
    assert(tiers.size >= 3, `${lvl.id} must have multiple weak-to-strong enemy tiers`);

    // Check no enemy spawns inside a non-oneWay solid
    for (const en of lvl.enemies) {
      const box = { x: en.x, y: en.y, w: 28, h: 44 };
      for (const s of lvl.solids) {
        if (!s.oneWay) {
          assert(!Entities.aabb(box, s), `${lvl.id} enemy ${en.type} at (${en.x},${en.y}) overlaps solid (${s.x},${s.y})`);
        }
      }
    }

    // Check every gate's required switches exist
    const switchIds = new Set(lvl.switches.map(s => s.id));
    for (const gate of lvl.gates) {
      for (const req of gate.reqSwitches) {
        assert(switchIds.has(req), `${lvl.id} gate ${gate.id} references missing switch ${req}`);
      }
    }
  }
});

test('The extended realms are long and introduce the new attack enemy roster', () => {
  const extended = Levels.RACE_LEVELS.slice(5);
  assert(extended.every(level => level.width >= 7200), 'new realms must be long-form journeys');
  const newTypes = new Set(extended.flatMap(level => level.enemies.map(enemy => enemy.type)));
  for (const type of ['raider', 'warden', 'shade', 'drone']) assert(newTypes.has(type), `missing ${type}`);
  const finalBoss = Levels.RACE_LEVELS[9].enemies.find(enemy => enemy.type === 'eclipseLord');
  assert(finalBoss, 'the final realm needs the Eclipse Sovereign boss');
  const expansionBosses = Levels.RACE_LEVELS.slice(10).filter(level => level.enemies.some(enemy => enemy.id && enemy.type)).length;
  assert.strictEqual(expansionBosses, 25, 'every new expedition needs a boss gate encounter');
  const jungleRealms = Levels.RACE_LEVELS.slice(20, 25);
  assert.strictEqual(jungleRealms.length, 5, 'must have 5 jungle realms (21-25)');
  assert(jungleRealms.every(r => r.theme === 'jungle'), 'levels 21-25 must use jungle theme');
  const adventureRealms = Levels.RACE_LEVELS.slice(25, 35);
  assert.strictEqual(adventureRealms.length, 10, 'must have 10 new adventure realms (26-35)');
});

test('All 3 duel arenas are valid and distinct', () => {
  assert.strictEqual(Levels.DUEL_ARENAS.length, 3);
  for (const arena of Levels.DUEL_ARENAS) {
    assert(arena.isArena);
    assert(arena.p1Spawn && arena.p2Spawn);
    assert(arena.p1Spawn.x < arena.p2Spawn.x);
  }
});

// 2. 3-Life System & Race Win Conditions
test('Players start with 3 lives; losing all 3 lives in 2P race grants victory to friend', () => {
  const state = Engine.createGameState({ mode: 'race2p', levelIndex: 0 });
  assert.strictEqual(state.players[0].lives, 3);
  assert.strictEqual(state.players[1].lives, 3);
  assert.strictEqual(state.friendlyFire, false);
  assert.strictEqual(state.splitScreen, true);

  Entities.killPlayerLife(state, state.players[1]);
  assert.strictEqual(state.players[1].lives, 2);
  assert.strictEqual(state.winner, null);

  Entities.killPlayerLife(state, state.players[1]);
  Entities.killPlayerLife(state, state.players[1]);
  assert.strictEqual(state.players[1].lives, 0);
  assert.strictEqual(state.players[1].eliminated, true);
  assert.strictEqual(state.winner.id, 1);
});

test('First player to reach the Torii Finish Gate wins 2P race', () => {
  const state = Engine.createGameState({ mode: 'race2p', levelIndex: 0 });
  const finish = state.level.finish;
  state.players[1].x = finish.x + 10;
  state.players[1].y = finish.y + 10;
  stepFrames(state, [{}, {}], 2);
  assert(state.winner && state.winner.id === 2, 'P2 should win upon reaching Torii Gate');
});

// 3. Friendly Fire Rules (OFF in Race, ON in 1v1 Duel)
test('Friends cannot hurt each other in 2P Race mode', () => {
  const state = Engine.createGameState({ mode: 'race2p', levelIndex: 0 });
  const p1 = state.players[0];
  const p2 = state.players[1];
  p1.x = 200; p1.y = 840; p1.facing = 1;
  p2.x = 240; p2.y = 840;

  // Throw shuriken & slash at P2
  stepFrames(state, [{ shoot: true, slash: true }, {}], 15);
  assert.strictEqual(p2.hp, p2.maxHp);
  assert.strictEqual(p2.lives, 3);
});

test('1v1 Duel enables PvP damage across shuriken, katana, and chakra ultimate until 3-life KO', () => {
  const state = Engine.createGameState({ mode: 'duel1v1', levelIndex: 0 });
  assert.strictEqual(state.friendlyFire, true);
  const p1 = state.players[0];
  const p2 = state.players[1];

  // Position P1 right next to P2 and strike with Katana + Shuriken + Ultimate
  p1.x = 400; p1.y = 638; p1.facing = 1; p1.chakra = 100;
  p2.x = 432; p2.y = 638; p2.facing = -1;

  stepFrames(state, [{ slash: true }, {}], 2);
  assert(p2.hp < p2.maxHp, 'Katana slash should damage opponent in 1v1 Duel');

  p2.invuln = 0;
  const hpBeforeUlt = p2.hp;
  stepFrames(state, [{ ult: true }, {}], 6);
  assert(p2.hp < hpBeforeUlt, 'Chakra ultimate should damage opponent in 1v1 Duel');

  // Drain P2 remaining lives
  p2.invuln = 0;
  Entities.killPlayerLife(state, p2);
  Entities.killPlayerLife(state, p2);
  Entities.killPlayerLife(state, p2);
  assert.strictEqual(state.winner.id, 1);
});

// 4. Enemy Tiers, Shield Mechanics & Projectile Deflection
test('Tiered enemies: Scout takes shuriken damage; Samurai frontal shield blocks basic stars but Katana pierces', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0 });
  const p1 = state.players[0];
  const scout = state.enemies.find(e => e.type === 'scout');
  const samurai = state.enemies.find(e => e.type === 'samurai');
  assert(scout && samurai);

  // Shoot second scout (on open flat ridge x=1120) from left
  const openScout = state.enemies.filter(e => e.type === 'scout')[1];
  p1.x = openScout.x - 100;
  p1.y = openScout.y;
  p1.facing = 1;
  const scoutHp = openScout.hp;
  stepFrames(state, [{ shoot: true }, {}], 15);
  assert(openScout.hp < scoutHp, 'Basic shuriken should damage weak Scout');

  // Samurai facing left blocks frontal basic shuriken
  samurai.facing = -1;
  p1.x = samurai.x - 100;
  p1.y = samurai.y;
  p1.facing = 1;
  const samHp = samurai.hp;
  stepFrames(state, [{ shoot: true }, {}], 15);
  assert.strictEqual(samurai.hp, samHp, 'Samurai frontal shield should block basic frontal shuriken');

  // Katana slash close-range pierces Samurai shield
  p1.x = samurai.x - 36;
  stepFrames(state, [{ slash: true }, {}], 3);
  assert(samurai.hp < samHp, 'Katana slash should damage Samurai through shield');
});

test('Katana slash deflects incoming enemy projectile', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0 });
  const p1 = state.players[0];
  p1.x = 300; p1.y = 840; p1.facing = 1;
  state.projectiles.push({
    ownerType: 'enemy',
    ownerId: -1,
    kind: 'dart',
    x: 335,
    y: 860,
    vx: -400,
    vy: 0,
    r: 7,
    playerDamage: 20,
    color: '#4ade80',
    life: 2.0
  });

  stepFrames(state, [{ slash: true }, {}], 1);
  assert.strictEqual(state.projectiles[0].ownerType, 'player');
  assert(state.projectiles[0].vx > 0, 'Deflected dart should reverse direction');
});

// 5. Puzzle Switch & Gate Logic
test('Crystal lever and weighted crate pressure plate unlock their respective gates', () => {
  const state = Engine.createGameState({ mode: 'race2p', levelIndex: 0 });
  const gateA = state.level.gates.find(g => g.id === 'gate_1a');
  const leverA = state.level.switches.find(s => s.id === 'sw_1a');
  assert.strictEqual(gateA.open, false);

  // Shoot lever with shuriken
  state.players[0].x = leverA.x - 80;
  state.players[0].y = leverA.y - 10;
  state.players[0].facing = 1;
  stepFrames(state, [{ shoot: true }, {}], 15);
  assert.strictEqual(leverA.active, true);
  assert.strictEqual(gateA.open, true);

  // Move crate onto weighted plate sw_1b
  const gateB = state.level.gates.find(g => g.id === 'gate_1b');
  const plateB = state.level.switches.find(s => s.id === 'sw_1b');
  const crate = state.level.crates[0];
  assert.strictEqual(gateB.open, false);
  crate.x = plateB.x + 10;
  crate.y = plateB.y - crate.h;
  stepFrames(state, [{}, {}], 3);
  assert.strictEqual(plateB.active, true);
  assert.strictEqual(gateB.open, true);
});

// 6. Realistic Movement, 3-Hit Katana Combo & Living Ninja Enemy AI
test('Player executes shadow slide burst and 3-hit katana combo progression', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0 });
  const p1 = state.players[0];

  // Run right to gain speed, then press Down to trigger Shadow Slide
  stepFrames(state, [{ right: true }, {}], 15);
  assert(p1.vx > 200);
  stepFrames(state, [{ right: true, down: true }, {}], 2);
  assert(p1.slideTimer > 0, 'Running + Down should trigger Shadow Slide burst');

  // Trigger 3-hit Katana combo
  p1.slashCooldown = 0;
  stepFrames(state, [{ slash: true }, {}], 1);
  assert.strictEqual(p1.comboStep, 1);
  stepFrames(state, [{}], 18);
  stepFrames(state, [{ slash: true }, {}], 1);
  assert.strictEqual(p1.comboStep, 2);
  stepFrames(state, [{}], 18);
  stepFrames(state, [{ slash: true }, {}], 1);
  assert.strictEqual(p1.comboStep, 3);
});

test('Enemy ninjas use organic engage/windup/kite states instead of robotic walking', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0 });
  const p1 = state.players[0];
  const archer = state.enemies.find(e => e.type === 'archer');
  assert(archer);

  // Rush right up to the Wind Archer -> should kite away and wind up an attack
  p1.x = archer.x - 60;
  p1.y = archer.y;
  archer.attackCooldown = 0;
  stepFrames(state, [{}, {}], 5);
  assert(['engage', 'windup', 'recover'].includes(archer.aiState), 'Enemy should enter living combat state when player approaches');
});

// 7. New Abilities (Kamehameha, Clone Jutsu, Invisibility, Time Stop, Giant Form) & Distinct Weapons
test('Kamehameha charges and fires a colossal beam that damages enemies', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { weapons: ['shadow_star', 'ember_fan'], ability: 'kamehameha' } });
  const p1 = state.players[0];
  const scout = state.enemies.filter(e => e.type === 'scout')[1];
  p1.x = scout.x - 180;
  p1.y = scout.y;
  p1.facing = 1;
  const startHp = scout.hp;
  stepFrames(state, [{ ult: true }], 1);
  assert(p1.kamehamehaTimer > 1.4, 'Kamehameha should start in charge phase');
  stepFrames(state, [{}], 40); // Advance past 0.45s charge into beam ticks
  assert(scout.hp < startHp, 'Kamehameha beam should damage enemies in front of player');
});

test('Shadow Clone Jutsu spawns 2 clones that directly hunt distant enemies and vanish after 15 seconds', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { weapons: ['shadow_star', 'ember_fan'], ability: 'clone_jutsu' } });
  const p1 = state.players[0];
  stepFrames(state, [{ ult: true }], 1);
  assert.strictEqual(state.clones.length, 2, 'Clone Jutsu must spawn 2 clones');
  const initialX = state.clones[0].x;
  // Move player far left while enemies remain to the right — clones should still advance toward enemies!
  p1.x = 60;
  stepFrames(state, [{}], 45);
  assert(state.clones[0].x > initialX, 'Clones should chase enemies directly instead of following player');
  stepFrames(state, [{}], 60 * 13);
  assert.strictEqual(state.clones.length, 2, 'Clones should still be active before 15 seconds');
  stepFrames(state, [{}], 100);
  assert.strictEqual(state.clones.length, 0, 'Clones must disappear after 15 seconds');
});

test('Invisibility hides player from enemies for 15 seconds', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { weapons: ['shadow_star', 'ember_fan'], ability: 'invisibility' } });
  const p1 = state.players[0];
  const archer = state.enemies.find(e => e.type === 'archer');
  p1.x = archer.x - 50;
  p1.y = archer.y;
  stepFrames(state, [{ ult: true }], 1);
  assert(p1.invisTimer > 14.5, 'Invisibility should last 15 seconds');
  stepFrames(state, [{}], 10);
  assert(['patrol', 'pause'].includes(archer.aiState), 'Enemies should not detect invisible player');
});

test('Time Stop pauses enemies for 6 seconds', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { weapons: ['shadow_star', 'ember_fan'], ability: 'time_stop' } });
  const enemy = state.enemies[0];
  stepFrames(state, [{ ult: true }], 1);
  assert(state.timeStopTimer > 5.8, 'Time Stop should last 6 seconds');
  const frozenX = enemy.x;
  const frozenY = enemy.y;
  stepFrames(state, [{}], 60);
  assert.strictEqual(enemy.timeFrozen, true);
  assert.strictEqual(enemy.x, frozenX);
  assert.strictEqual(enemy.y, frozenY);
  stepFrames(state, [{}], 60 * 5 + 15);
  assert.strictEqual(state.timeStopTimer, 0, 'Time Stop should expire after 6 seconds');
});

test('Heroes start with 235 HP (+100)', () => {
  for (const mode of ['solo', 'race2p', 'duel1v1']) {
    const state = Engine.createGameState({ mode, levelIndex: 0 });
    for (const pl of state.players) {
      assert.strictEqual(pl.maxHp, 235, `${mode}: maxHp should be 235`);
      assert.strictEqual(pl.hp, 235, `${mode}: hp should be 235`);
    }
  }
});

test('Long realms never contain a long blank stretch of road', () => {
  for (const lvl of Levels.RACE_LEVELS.slice(5)) {
    const L = Levels.cloneLevel(lvl);
    const spans = [];
    const add = (a, b) => { if (Number.isFinite(a) && Number.isFinite(b)) spans.push([Math.min(a, b), Math.max(a, b)]); };
    for (const e of L.enemies) add(e.patrolMin !== undefined ? e.patrolMin : e.x, e.patrolMax !== undefined ? e.patrolMax : e.x);
    for (const h of L.hazards) {
      if (h.pivotX !== undefined) add(h.pivotX - (h.length || 300), h.pivotX + (h.length || 300));
      else if (h.minX !== undefined) add(h.minX, h.maxX);
      else add(h.x, h.x + (h.w || 0));
    }
    for (const key of ['pickups', 'checkpoints', 'portals', 'switches', 'gates', 'crates', 'windVents', 'crumblingPlatforms']) {
      for (const o of (L[key] || [])) add(o.x, o.x + (o.w || 0));
    }
    for (const m of L.movingPlatforms) add(Math.min(m.startX, m.endX), Math.max(m.startX, m.endX) + m.w);
    for (const s of L.solids) { if (s.h < 300) add(s.x, s.x + s.w); }
    add(L.finish.x, L.finish.x + L.finish.w);
    spans.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const sp of spans) {
      const last = merged[merged.length - 1];
      if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]);
      else merged.push([sp[0], sp[1]]);
    }
    for (let i = 0; i < merged.length - 1; i++) {
      const gap = merged[i + 1][0] - merged[i][1];
      assert(gap <= 1300, `${lvl.id}: ${Math.round(gap)}px of blank road starting at x=${Math.round(merged[i][1])}`);
    }
  }
});

test('Frantic button mashing never produces NaN or a stuck hero', () => {
  const state = Engine.createGameState({ mode: 'race2p', levelIndex: 12 });
  for (let f = 0; f < 1800; f++) {
    const inp = { left: f % 40 < 20, right: f % 40 >= 20, jump: f % 7 < 2, shoot: f % 2 === 0, slash: f % 2 === 1, dash: f % 11 === 0, ult: f % 90 === 0 };
    Engine.stepGameState(state, [inp, inp], 1 / 60);
    for (const pl of state.players) {
      assert(Number.isFinite(pl.x) && Number.isFinite(pl.y) && Number.isFinite(pl.vx) && Number.isFinite(pl.vy), 'hero physics must stay finite');
    }
  }
  // after the mash the hero must still respond to a plain walk command
  const hero = state.players[0];
  hero.dashTimer = 0; hero.slideTimer = 0; hero.slashTimer = 0;
  const x0 = hero.x;
  stepFrames(state, [{ right: true }, {}], 45);
  assert(hero.x !== x0 || hero.eliminated, 'hero should still be able to move after mashing');
});

test('Titan Giant Form increases HP, speed, and damage for 10 seconds', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { weapons: ['shadow_star', 'ember_fan'], ability: 'giant_form' } });
  const p1 = state.players[0];
  stepFrames(state, [{ ult: true }], 1);
  assert(p1.giantTimer > 9.8, 'Giant Form should last 10 seconds');
  assert.strictEqual(p1.maxHp, 315, 'Giant Form should raise maxHp to 315');
  assert.strictEqual(p1.hp, 315, 'Giant Form should grant high HP');
  stepFrames(state, [{}], 60 * 10 + 10);
  assert.strictEqual(p1.giantTimer, 0);
  assert.strictEqual(p1.maxHp, 235, 'maxHp should revert safely after 10 seconds');
  assert(p1.hp > 0 && p1.hp <= 235);
});

test('Distinct weapon status effects apply properly (Frost slow, Storm stun)', () => {
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { weapons: ['frost_kunai', 'storm_arc'], ability: 'celestial_dragon' } });
  const p1 = state.players[0];
  const samurai = state.enemies.find(e => e.type === 'samurai');
  p1.x = samurai.x - 100;
  p1.y = samurai.y;
  p1.facing = 1;
  samurai.facing = 1; // back exposed
  stepFrames(state, [{ shoot: true }], 15);
  assert(samurai.slowTimer > 0, 'Frost Kunai should chill/slow enemies');

  p1.shurikenCooldown = 0;
  stepFrames(state, [{ swap: true }], 1);
  stepFrames(state, [{ shoot: true }], 15);
  assert(samurai.stunTimer > 0, 'Storm Arc should stun enemies');
});

test('Character roster includes all 12 heroes and applies selected characterId', () => {
  const ids = Entities.CHARACTER_LIBRARY.map(c => c.id);
  for (const expected of ['goku', 'doraemon', 'oggy', 'shinchan', 'ninja', 'chhota_bheem', 'beerus', 'naruto', 'gojo', 'tanjiro', 'sukuna', 'luffy']) {
    assert(ids.includes(expected), `Missing character ${expected}`);
  }
  const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { character: 'gojo', weapons: ['shadow_star', 'ember_fan'], ability: 'hollow_purple' } });
  assert.strictEqual(state.players[0].characterId, 'gojo');
});

test('All 5 anime abilities (Rasengan, Hollow Purple, Hinokami, Shrine, Thunderclap) damage enemies cleanly', () => {
  const cases = [
    ['rasengan', 100, 45],
    ['hollow_purple', 180, 40],
    ['hinokami_kagura', 85, 35],
    ['malevolent_shrine', 200, 45],
    ['thunderclap_flash', 160, 15]
  ];
  for (const [abilityId, dx, frames] of cases) {
    const state = Engine.createGameState({ mode: 'solo', levelIndex: 0, loadout: { character: 'naruto', weapons: ['shadow_star', 'ember_fan'], ability: abilityId } });
    const p1 = state.players[0];
    const target = state.enemies[0];
    target.hp = 20;
    target.maxHp = 20;
    target.patrolMin = 0;
    target.patrolMax = 4000;
    p1.facing = 1;
    target.x = p1.x + dx;
    target.y = p1.y;
    stepFrames(state, [{ ult: true }], 1);
    stepFrames(state, [{}], frames);
    assert(target.hp < 20 || target.dead, `${abilityId} failed to damage enemy`);
  }
});

test('All 10 new unique villains exist and spawn cleanly across realms', () => {
  const newVillains = ['cursed_spirit', 'demon_brute', 'anbu_captain', 'blood_kunoichi', 'pyro_alchemist', 'frost_valkyrie', 'cyber_ronin', 'plague_doctor', 'thunder_monk', 'abyss_reaper'];
  const spawnedTypes = new Set(Levels.RACE_LEVELS.flatMap(lvl => lvl.enemies.map(e => e.type)));
  for (const v of newVillains) {
    assert(spawnedTypes.has(v), `Villain ${v} missing from realms`);
    const created = Entities.createEnemy({ type: v, x: 500, y: 500, patrolMin: 400, patrolMax: 700 }, 0);
    assert.strictEqual(created.type, v);
    assert(created.hp >= 7);
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
