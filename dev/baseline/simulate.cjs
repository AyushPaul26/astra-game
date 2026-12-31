'use strict';

// Load the original classic scripts with the real r128 scene graph and physics.
// Only the GPU and image decoding are absent. No application profile is opened.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2]);
const output = path.resolve(process.argv[3]);
fs.mkdirSync(output, {recursive: true});
const write = (name, data) => fs.writeFileSync(path.join(output, name + '.json'), JSON.stringify(data, null, 2) + '\n');
const scripts = Array.from(fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .matchAll(/<script\s+defer\s+src="([^"]+)"/g), match => match[1]);

global.window = globalThis;
global.THREE = require(path.join(root, scripts[0]));
THREE.WebGLRenderer = class NoDraw {
  shadowMap = {};
  getContext() { return {getExtension: () => null}; }
  render() { throw new Error('Unexpected GPU call in simulation'); }
};
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
for (const file of scripts.slice(1)) {
  if (file !== 'engine/app.js') require(path.join(root, file));
}

const {nodes, chapters} = AstraStory;
const rate = 60;
const settings = {difficulty: 'standard', motion: false, quality: 'high', cameraWide: false};
const round = n => Number(n.toFixed(5));
const pos = obj => obj.pos.toArray().map(round);
const options = (node, flags) => node.options.filter(opt => (opt.requires || []).every(flag => flags[flag]));

function graph() {
  const counts = {}, reached = new Set(), routes = [], blocked = [], problems = [];
  const panels = new Set(chapters.map(ch => ch[2]));
  for (const [id, node] of Object.entries(nodes)) {
    counts[node.type] = (counts[node.type] || 0) + 1;
    const targets = node.options ? node.options.map(opt => opt.next) : (node.type === 'end' ? [] : [node.next]);
    for (const dest of targets) if (!nodes[dest]) problems.push([id, 'missing destination', dest]);
    if (node.type === 'quiz' && !node.names.includes(node.answer)) problems.push([id, 'missing answer']);
    if (node.art) panels.add(node.art);
    for (const [speaker, , panel] of node.lines || []) {
      if (panel) panels.add(panel);
      if (['Arun', 'Mira', 'Tomoe', 'Kurogane'].includes(speaker)) panels.add(speaker);
    }
  }
  function visit(id, flags, trail, decisions) {
    if (trail.includes(id)) { problems.push([id, 'cycle', trail]); return; }
    const node = nodes[id];
    if (!node) return;
    reached.add(id);
    const chain = trail.concat(id);
    if (node.type === 'end') {
      routes.push({ending: id, flags, decisions, chain});
    } else if (node.type === 'choice') {
      const legal = options(node, flags);
      if (!legal.length) problems.push([id, 'no legal choice']);
      for (const opt of node.options) {
        if (!legal.includes(opt)) {
          blocked.push({at: id, flags, destination: opt.next, unmet: opt.requires.filter(f => !flags[f])});
          continue;
        }
        const updated = {...flags};
        if (opt.flag) updated[opt.flag[0]] = opt.flag[1];
        visit(opt.next, updated, chain, decisions.concat(opt.label));
      }
    } else {
      visit(node.next, flags, chain, decisions);
    }
  }
  visit('opening', {}, [], []);
  const unreachable = Object.keys(nodes).filter(id => !reached.has(id));
  const outcomes = routes.map(r => [r.flags.crews, r.flags.testimony, r.ending]);
  write('graph', {
    method: 'Static graph traversal. Quizzes follow the correct answer. Retry and menu edges are outside the graph.',
    expected: {nodes: 50, routes: 9}, counts, reachable: reached.size, unreachable, problems, blocked,
    nodes: Object.keys(nodes).length, legalRoutes: routes.length, routes, panels: [...panels].sort()
  });
  return {counts, reachable: reached.size, unreachable, problems, outcomes};
}

class Check {
  constructor(node) {
    this.node = node;
    this.inputs = [];
    this.events = [];
    this.openings = [];
    this.shots = 0;
    this.ticks = 0;
    this.result = 'observed';
    const game = this.game = new AstraArena(null, {
      complete: () => { this.result = 'complete'; },
      death: () => { this.result = 'death'; },
      sound: id => {
        if (id === 'bow') this.shots++;
        if (['bow', 'slam', 'parry', 'hurt', 'guard', 'dodge'].includes(id)) this.soundEvents.push(id);
      }
    });
    this.soundEvents = [];
    // enter() normally draws once, before tick's built-in skipDraw argument applies.
    game.draw = () => {};
    game.enter(nodes[node], {...settings});
    this.initial = this.state();
  }
  state() {
    const a = this.game;
    return {tick: this.ticks, time: round(this.ticks / rate), arenaTime: round(a.time),
      hp: round(a.player.hp), focus: a.player.focus, kills: a.stats.kills, parries: a.stats.parries,
      shots: this.shots, wave: a.wave, position: pos(a.player), smokeOpen: a.smokeOpen,
      objectivesDone: a.markers.filter(m => m.done).length, remainingOpening: round(a.claspsOpen)};
  }
  key(code, down) {
    this.inputs.push([this.ticks, code, down ? 'down' : 'up']);
    this.game.input(code, down);
  }
  step() {
    const a = this.game;
    const before = this.state();
    a.tick(1 / rate, true);
    this.ticks++;
    const after = this.state();
    if (after.remainingOpening > before.remainingOpening) this.openings.push(after.tick);
    if (this.soundEvents.length || ['hp', 'wave', 'kills', 'objectivesDone'].some(k => before[k] !== after[k])) {
      this.events.push({...after, cues: this.soundEvents.splice(0)});
    }
  }
  advance(limit, until = () => false) {
    for (let n = 0; n < limit && this.game.active && !until(); n++) this.step();
  }
  save(file, extra = {}) {
    const final = this.state();
    const summary = {node: this.node, result: this.result, ...final, openingTicks: this.openings, ...extra};
    write(file, {
      settings, tickHz: rate, initial: this.initial, summary,
      inputConvention: '[elapsed ticks before input, key code, down/up]. Events are recorded after each tick.',
      inputs: this.inputs, events: this.events,
      objectives: this.game.markers.map(m => ({name: m.label, done: m.done})),
      enemies: this.game.foes.map(e => ({type: e.type, hp: round(e.hp), position: pos(e)}))
    });
    return summary;
  }
}

function bow(id) {
  const check = new Check(id);
  // Tick 0..4 held. Release before tick 5, every 30 ticks, including empty spawn time.
  for (let t = 0; t < 50 * rate && check.game.active; t++) {
    if (t % 30 === 0) check.key('KeyL', true);
    if (t % 30 === 5) check.key('KeyL', false);
    check.step();
  }
  if (check.game.active) check.result = 'timeout';
  return check.save(id, {openingCount: check.openings.length,
    releaseAttempts: check.inputs.filter(k => k[2] === 'up').length});
}

function towerTaps() {
  const c = new Check('rescueTower');
  for (let tick = 0; tick < 3000 && c.game.active; tick++) {
    if (tick === 0 || tick === 30) {
      c.key('KeyL', true);
      c.key('KeyL', false);
    }
    c.step();
  }
  if (c.game.active) c.result = 'timeout';
  return c.save('tower-taps');
}

function shutter(backwards) {
  const c = new Check('paperGuard');
  const direction = backwards ? 'KeyS' : 'KeyW';
  c.key('KeyW', true);
  c.advance(100, () => c.game.player.pos.z <= 1.76);
  c.key('KeyW', false);
  c.advance(12);
  const start = c.state();
  const planeZ = c.game.markers[0].root.position.z;
  c.key(direction, true);
  c.key('ShiftLeft', true);
  const openedOnPress = c.game.smokeOpen;
  c.key('ShiftLeft', false);
  let minZ = start.position[2];
  for (let tick = 0; tick < 24; tick++) {
    c.step();
    minZ = Math.min(minZ, c.game.player.pos.z);
  }
  c.key(direction, false);
  return c.save(backwards ? 'backward-smoke' : 'forward-smoke',
    {start, planeZ, openedOnPress, minZ: round(minZ), crossedPlane: minZ < planeZ});
}

function fire(mode) {
  const c = new Check('burningPier');
  const a = c.game, h = a.hazards[0];
  // The part opens elsewhere on the deck now. This walk keeps its own start.
  a.player.pos.set(0, 0, 9.3); a.yaw = 0;
  const distance = () => a.player.pos.distanceTo(h.pos);
  c.key('KeyW', true);
  c.key('KeyA', true);
  if (mode === 'held') c.key('KeyQ', true);
  c.advance(115, () => distance() < h.rad + .30);
  const approach = c.state();
  if (mode === 'timed') c.key('KeyQ', true);
  c.advance(25, () => distance() < h.rad);
  const contact = c.state();
  const enemyDistances = a.foes.map(e => round(e.pos.distanceTo(a.player.pos)));
  c.key('KeyW', false);
  c.key('KeyA', false);
  c.advance(3);
  if (mode !== 'none') c.key('KeyQ', false);
  return c.save('fire-' + mode, {approach, contact, enemyDistances, insideFire: distance() < h.rad,
    fireCenter: pos(h), radius: h.rad, damage: round(approach.hp - contact.hp)});
}

function furniture(market) {
  // world.js has a 4.5 x 1.55 desk and a rotated 2.55 x 1.63 counter.
  const c = new Check(market ? 'tokens' : 'duel');
  const a = c.game;
  const box = market ? {x: 9.52, z: 6.1, w: 1.63, d: 2.55, top: .845}
                     : {x: 0, z: -13.35, w: 4.5, d: 1.55, top: .975};
  // Confirm the physical location against the constructed static meshes.
  const ray = new THREE.Raycaster(new THREE.Vector3(box.x, 1.7, box.z), new THREE.Vector3(0,-1,0));
  a.world.scene.updateMatrixWorld(true);
  const surfaces = ray.intersectObjects(a.world.scene.children.filter(o => o !== a.world.dynamic), true)
    .map(hit => round(hit.point.y));
  const furniturePresent = surfaces.some(y => Math.abs(y - box.top) < .01);
  const inside = p => Math.abs(p.x - box.x) < box.w / 2 && Math.abs(p.z - box.z) < box.d / 2;
  c.key('KeyW', true);
  if (market) {
    c.advance(60, () => a.player.pos.z < 6.47);
    c.key('KeyW', false);
    c.key('KeyD', true);
  }
  let closest, best = Infinity, entered = null, left = null;
  c.advance(market ? 125 : 270, () => {
    const p = a.player.pos, dist = Math.hypot(p.x - box.x, p.z - box.z);
    if (dist < best) { best = dist; closest = c.state(); }
    if (!entered && inside(p)) entered = c.state();
    if (entered && !inside(p) && !left) left = c.state();
    return left !== null;
  });
  c.key(market ? 'KeyD' : 'KeyW', false);
  return c.save(market ? 'market-counter' : 'hall-desk',
    {box, surfaces, furniturePresent, entered, closest, left, groundOverlap: !!entered && entered.position[1] < box.top});
}

const summary = {three: THREE.REVISION, scripts, graph: graph(), checks: {}};
for (const id of ['gateFight', 'duel', 'escort', 'stairs', 'oniFight', 'rescueTower']) {
  summary.checks[id] = bow(id);
}
summary.checks.towerTaps = towerTaps();
summary.checks.backwardSmoke = shutter(true);
summary.checks.forwardSmoke = shutter(false);
for (const mode of ['none', 'held', 'timed']) summary.checks['fire-' + mode] = fire(mode);
summary.checks.hallDesk = furniture(false);
summary.checks.marketCounter = furniture(true);
write('baseline', summary);
console.table(Object.values(summary.checks).map(({node,result,hp,kills,shots,tick,time,openingCount}) =>
  ({node,result,hp,kills,shots,tick,time,openingCount})));
