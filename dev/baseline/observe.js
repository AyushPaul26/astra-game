// In-memory Playwright observer, installed before the first click in a fresh context.
// Only the fixed-view run supplies a clock. Video uses the application's own loop.
({cursor, fixedTicks}) => {
  const saveKey = 'astra-story-01';
  const settingsKey = 'astra-settings-01';
  const control = window.control = {
    fresh: localStorage.getItem(saveKey) === null,
    frames: [], events: [], fixedTicks, cursor, frozen: false
  };
  if (!control.fresh) throw new Error('Expected an empty test profile');
  if (cursor) {
    localStorage.setItem(settingsKey, JSON.stringify({
      difficulty: 'standard', quality: 'high', cameraWide: false, motion: false, touch: false
    }));
    localStorage.setItem(saveKey, JSON.stringify({cursor}));
  }
  const round = x => Math.round(x * 1000) / 1000;
  const now = () => round(performance.now() - control.started);
  const stats = renderer => {
    const {calls, triangles, points, lines} = renderer.info.render;
    return {calls, triangles, points, lines};
  };

  function observeRenderer(world) {
    const renderer = world.renderer;
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    control.device = {
      renderer: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      vendor: gl.getParameter(info ? info.UNMASKED_VENDOR_WEBGL : gl.VENDOR),
      context: gl.getParameter(gl.VERSION), webglSoftwareDetectedByGame: world.software,
      three: THREE.REVISION, userAgent: navigator.userAgent
    };
    // In r128 the info counter resets AFTER the internal shadow pass, and
    // before drawing the camera scene. Measure that nested pass by subtraction.
    const shadows = renderer.shadowMap;
    const drawShadow = shadows.render;
    shadows.render = function (...args) {
      const before = stats(renderer);
      const start = performance.now();
      const value = drawShadow.apply(this, args);
      const work = stats(renderer);
      for (const key of Object.keys(work)) work[key] -= before[key];
      if (work.calls) {
        const map = world.keyLight.shadow.map;
        control.current.passes.push({name: 'shadow', size: [map.width, map.height],
          ...work, submitMs: round(performance.now() - start)});
      }
      return value;
    };
    const render = renderer.render;
    renderer.render = function (scene, camera, ...rest) {
      const target = renderer.getRenderTarget();
      const size = target ? [target.width, target.height] : [gl.drawingBufferWidth, gl.drawingBufferHeight];
      const name = camera === world.reflectCamera ? 'reflection' : 'main';
      const start = performance.now();
      const value = render.call(this, scene, camera, ...rest);
      control.current.passes.push({name, size, ...stats(renderer), submitMs: round(performance.now() - start)});
      return value;
    };
  }

  function log(arena, type, details) {
    control.events.push({ms: now(), frame: control.frames.length, arenaTime: round(arena.time), type, ...details});
  }
  document.addEventListener('DOMContentLoaded', () => {
    const proto = AstraArena.prototype;
    const enter = proto.enter;
    proto.enter = function (...args) {
      control.arena = this;
      control.current = control.initial = {passes: []};
      control.started = performance.now();
      observeRenderer(this.world);
      const result = enter.apply(this, args);
      control.initial.submitMs = now();
      control.initial.position = this.player.pos.toArray();
      control.initial.camera = this.world.camera.position.toArray();
      return result;
    };
    const tick = proto.tick;
    proto.tick = function (dt, skipDraw) {
      if (control.frozen) return;
      if (!this.active || this.paused) return tick.call(this, dt, skipDraw);
      const frame = control.current = {ms: now(), passes: []};
      const start = performance.now();
      const result = tick.call(this, fixedTicks ? 1 / 60 : dt, skipDraw);
      frame.loopMs = round(performance.now() - start);
      frame.arenaTime = round(this.time);
      frame.position = this.player.pos.toArray().map(round);
      frame.yaw = round(this.yaw);
      frame.speed = round(this.player.speed);
      frame.hp = round(this.player.hp);
      frame.kills = this.stats.kills;
      control.frames.push(frame);
      if (fixedTicks && control.frames.length === fixedTicks) control.frozen = true;
      return result;
    };
    const input = proto.input;
    proto.input = function (code, down) {
      log(this, 'input', {code, down});
      return input.call(this, code, down);
    };
    const pointer = proto.pointer;
    proto.pointer = function (dx, dy) {
      log(this, 'pointer', {dx, dy});
      return pointer.call(this, dx, dy);
    };
    const sound = proto.sound;
    proto.sound = function (id, source) {
      log(this, 'cue', {id});
      return sound.call(this, id, source);
    };
  }, {once: true});

  control.report = () => {
    const a = control.arena;
    const el = id => document.getElementById(id);
    const visible = id => !!el(id).getClientRects().length;
    const canvas = el('arena');
    return {
      device: control.device, initial: control.initial, fixedTicks, cursor,
      timeOrigin: 'milliseconds after Arena.enter began', elapsedMs: now(),
      settings: a.settings, stage: a.node.stage, internal: [canvas.width, canvas.height],
      canvasCss: [canvas.clientWidth, canvas.clientHeight], output: [innerWidth, innerHeight],
      devicePixelRatio, fresh: control.fresh, camera: a.world.camera.position.toArray(),
      target: a.world.camTarget.toArray(), fov: a.world.camera.fov, yaw: a.yaw, pitch: a.pitch,
      hud: {
        hero: el('hero-name').textContent, objective: el('mission-text').textContent,
        hint: el('mission-hint').textContent, controls: el('weapon-strip').innerText,
        visible: ['hud','mission','weapon-strip','pause'].every(visible),
        boss: visible('boss-bar') ? el('boss-name').textContent : null
      },
      outcome: {kills: a.stats.kills, parries: a.stats.parries, hp: a.player.hp,
        wave: a.wave, active: a.active, death: a.dead, complete: a.finished},
      events: control.events, frames: control.frames
    };
  };
}
