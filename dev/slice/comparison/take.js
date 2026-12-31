// Isolated file:// diagnostic. The game owns movement, combat, follow and HUD.
// Only the publication clock and, in the matched variant, the draw lens differ.
({cursor, quality, edges}) => {
  if (localStorage.getItem('astra-story-01') !== null) throw Error('Profile is not isolated');
  localStorage.setItem('astra-story-01', JSON.stringify({cursor}));
  localStorage.setItem('astra-settings-01', JSON.stringify({
    difficulty:'standard', quality, cameraWide:false, touch:false, motion:false, sound:false
  }));
  const f = window.comparison = {tick:0, events:[]};
  document.addEventListener('DOMContentLoaded', () => {
    const proto = AstraArena.prototype, {tick, enter, sound} = proto;
    proto.tick = () => {};
    proto.sound = function (cue, ...args) {
      f.events.push([f.tick, cue]);
      return sound.call(this, cue, ...args);
    };
    proto.enter = function (...args) {
      const result = enter.apply(this, args);
      const a = this, w = a.world, c = w.camera;
      const gl = w.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
      f.meta = {
        cursor, resident:a.port?.id, quality:a.settings.quality, settings:a.settings,
        internal:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        output:[innerWidth,innerHeight], dpr:devicePixelRatio, three:THREE.REVISION,
        renderer:gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
      };
      const pose = () => ({
        camera:c.position.toArray(), target:w.camTarget.toArray(), rotation:c.quaternion.toArray(),
        fov:c.fov, zoom:c.zoom, aspect:c.aspect, near:c.near, far:c.far
      });
      const state = () => ({
        ...pose(), tick:f.tick, player:a.player.pos.toArray(), hp:a.player.hp, kills:a.stats.kills,
        yaw:a.yaw, pitch:a.pitch, foes:a.foes.map(e=>[e.type,e.hp,...e.pos.toArray()]),
        phase:a.port?.id || cursor
      });
      f.initial = state();
      // Match the exact archived world coordinates or translate both aim and
      // eye by Arun's displacement. Preserve angular shake already in the
      // archived quaternion. Restore the game camera before any further tick.
      f.picture = (ref, worldSpace=false, dt=0) => {
        const restore = c.clone(), target = w.camTarget.clone();
        const offset = worldSpace ? new THREE.Vector3() :
          a.player.pos.clone().sub(new THREE.Vector3().fromArray(ref.player));
        try {
          c.position.fromArray(ref.camera).add(offset);
          w.camTarget.fromArray(ref.target).add(offset);
          c.quaternion.fromArray(ref.rotation);
          for (const k of ['fov','zoom','near','far','aspect']) c[k] = ref[k];
          c.updateProjectionMatrix();
          a.present(dt,1);
          return {...state(),offset:offset.toArray()};
        } finally {
          c.copy(restore);
          w.camTarget.copy(target);
          c.updateMatrixWorld();
        }
      };
      f.advance = (n, refs) => {
        const rows = [];
        while (f.tick<n) {
          if (!a.active || a.paused || a.dead) throw Error('Invalid take at tick '+f.tick);
          for (const [at,key,value,dy] of edges) if (at===f.tick) {
            if (key==='pointer') a.pointer(value,dy);
            else a.input(key,value);
          }
          const ref = refs?.[rows.length];
          tick.call(a,1/60,!!ref);
          f.tick++;
          if (ref && ref.tick!==f.tick) throw Error('Mismatched clock');
          rows.push(ref ? f.picture(ref,false,1/60) : state());
        }
        return rows;
      };
      return result;
    };
  });
}
