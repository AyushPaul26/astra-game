// One localStorage value publishes a complete campaign, Chronicle and preferences.
// No browser storage is opened when this script loads. Tests supply a disposable store.
(()=>{
  'use strict';
  const keys=Object.freeze({
    primary:'astra-profile-02',good:'astra-profile-02-good',backup:'astra-legacy-backup-01',
    story:'astra-story-01',settings:'astra-settings-01'
  });
  const VERSION=2, LIMIT=128*1024;
  const copy=x=>JSON.parse(JSON.stringify(x));
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const inRange=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
  const counts=(r={})=>{
    const result={kills:0,parries:0,retries:0};
    for(const key of Object.keys(result))
      if(Number.isSafeInteger(r?.[key])&&r[key]>=0)result[key]=r[key];
    return result;
  };
  const campaign=()=>({cursor:null,choices:{},record:counts()});
  function bool(x,fallback=false){
    if(x===true||x===1||x==='true'||x==='1')return true;
    if(x===false||x===0||x==='false'||x==='0')return false;
    return fallback;
  }
  function same(a,b){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const fields=Object.keys(a);
    return fields.length===Object.keys(b).length&&fields.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  }
  const defaults={
    sound:true,volume:.66,motion:false,cameraWide:false,difficulty:'story',quality:'auto',
    lookX:1,lookY:1,aimScale:1,lookDeadZone:1,characterStudy:'off',authoredMotion:true,
    coastalRoute:true,waterReflection:true,residentPort:true,castScenes:true,combatHints:true,threatRings:true,
    renderScale:'preset',reflections:'preset',guidance:'auto',captions:true,captionScale:1,
    contrast:false,invertY:false,padDeadZone:.18,guardToggle:false,bowToggle:false,walkToggle:false,
    timingAssist:false,ambienceVolume:.8,dialogueVolume:1,actionVolume:1,uiVolume:.8,
    touch:false,aimAssist:true,bowTap:'cancel'
  };
  const ranges={
    volume:[0,1],ambienceVolume:[0,1],dialogueVolume:[0,1],actionVolume:[0,1],uiVolume:[0,1],
    lookX:[.25,2],lookY:[.25,2],aimScale:[.25,1.5],lookDeadZone:[0,6],padDeadZone:[.1,.45],
    captionScale:[.85,1.6]
  };
  const options={
    difficulty:['story','standard'],quality:['auto','native','balanced','performance','ultra','custom'],
    renderScale:['preset','1','0.9','0.8','0.7','0.6','0.5'],reflections:['preset','off','local','mirror'],
    characterStudy:['off','medium','reduced'],guidance:['auto','always','clean'],bowTap:['cancel','assist']
  };

  // Reuse the action layer's reserved controls and duplicate checks. Preserve sparse
  // overrides on disk. A corrupt device map cannot disable the other two devices.
  function controls(value,scheme){
    if(!object(value)||!window.AstraActions)return;
    const selected={};
    const original=new window.AstraActions({scheme},{}).map;
    for(const device of Object.keys(original)){
      if(!object(value[device]))continue;
      const fields={};
      for(const name of Object.keys(original[device])){
        if(!Object.hasOwn(value[device],name))continue;
        const key=value[device][name];
        if(device==='keys'?typeof key==='string':Number.isInteger(key)||device==='mouse'&&key===null)
          fields[name]=key;
      }
      const checked=new window.AstraActions({scheme,bindings:{[device]:fields}},{}).map[device];
      if(Object.keys(fields).every(name=>fields[name]===checked[name]))selected[device]=fields;
    }
    return selected;
  }
  function settings(raw,base){
    const prefs={...base};
    if(!object(raw))return prefs;
    for(const name of Object.keys(defaults))
      if(typeof defaults[name]==='boolean')prefs[name]=bool(raw[name],prefs[name]);
    for(const [name,limits] of Object.entries(ranges))
      if(inRange(raw[name],...limits))prefs[name]=raw[name];
    for(const [name,choices] of Object.entries(options)){
      let value=raw[name];
      if(name==='quality')value=value==='high'?'native':value==='low'?'performance':value;
      if(choices.includes(value))prefs[name]=value;
    }
    if(!prefs.waterReflection)prefs.reflections='off';
    if(prefs.reflections==='off')prefs.waterReflection=false;
    for(const name of ['showGeometry','greybox','rigTest'])
      if(Object.hasOwn(raw,name))prefs[name]=bool(raw[name]);
    if(Number.isInteger(raw.combatSeed)&&inRange(raw.combatSeed,0,0xffffffff))prefs.combatSeed=raw.combatSeed;
    if(inRange(raw.combatBufferMs,0,1000))prefs.combatBufferMs=raw.combatBufferMs;
    // Sparse extension. Untouched v2 exports retain their exact schema.
    if(object(raw.display)){
      const d={},src=raw.display;
      const values={
        base:['auto','performance','balanced','native','ultra'],
        shadow:['economy','standard','fine','ultra'],texture:['compact','full','sharp'],
        aa:['off','edge','hardware'],ao:['off','on'],post:['off','glow','detail'],
        particles:['light','full'],vegetation:['sparse','full'],fps:[0,30,45,60,90,120,144]
      };
      for(const [k,allowed] of Object.entries(values))if(allowed.includes(src[k]))d[k]=src[k];
      if(inRange(src.fov,45,75))d.fov=src.fov;
      if(inRange(src.shake,0,1))d.shake=src.shake;
      if(Object.keys(d).length)prefs.display=d;
    }
    // Sparse too. A profile from before the mouse layout has no scheme and stays Classic.
    if(['action','classic'].includes(raw.scheme))prefs.scheme=raw.scheme;
    // Sparse. Missing means on.
    if(typeof raw.music==='boolean')prefs.music=raw.music;
    if(typeof raw.voices==='boolean')prefs.voices=raw.voices;
    const bindings=controls(raw.bindings,raw.scheme);
    if(bindings)prefs.bindings=bindings;
    return prefs;
  }

  function portState(id,p){
    if(!object(p)||p.id!==id||!['arrival','lamp','bellRings','gateFight','twoKnocks'].includes(id))return;
    const fight=id==='gateFight',post=id==='twoKnocks',early=id==='arrival'||id==='lamp';
    const wave=post?2:fight?(p.wave===2?2:1):0;
    const lost=fight||post||id==='bellRings'&&bool(p.lost);
    const safe=wave===2||fight&&bool(p.safe);
    const scraped=post&&bool(p.scraped);
    const knocks=scraped?2:post&&Number.isInteger(p.knocks)&&inRange(p.knocks,0,2)?p.knocks:0;
    const saved={id,wave,lost,safe,knocks,scraped,argued:!early||id==='lamp'&&bool(p.argued),stats:counts(p.stats)};
    // Exact walkability is resolved by Port.restorePosition using the loaded level.
    if(inRange(p.x,-9,10)&&inRange(p.z,-16,19.8)){saved.x=p.x;saved.z=p.z;}
    for(const key of ['face','yaw'])if(inRange(p[key],-1e6,1e6))saved[key]=p[key];
    if(inRange(p.pitch,.035,.59))saved.pitch=p.pitch;
    const allowed={
      queuedLight:early,pinReady:fight&&wave===2&&safe,skipStroke:id==='bellRings'&&lost,
      waterPrompt:scraped,looked:scraped&&bool(p.waterPrompt)
    };
    for(const [key,ok] of Object.entries(allowed))
      if(Object.hasOwn(p,key))saved[key]=ok&&bool(p[key]);
    return saved;
  }
  function flags(id,raw,story){
    const chapter=story.nodes[id].chapter;
    const result=story.entryFlags(chapter,{crews:bool(raw?.crews),testimony:bool(raw?.testimony)});
    if(chapter===2){
      if(id==='rescueCrews'||id==='crewsSafe')result.crews=true;
      if(id==='rescueTower'||id==='towerSafe')result.crews=false;
      if(id==='blackWater')result.crews=bool(raw?.crews);
    }
    if(chapter===4){
      if(id==='escort'||id==='escortDone')result.testimony=true;
      if(id==='signed')result.testimony=false;
    }
    return result;
  }
  function normalize(doc,story,base){
    const c=doc?.campaign,l=doc?.lifetime;
    const active=campaign();
    if(typeof c?.cursor==='string'&&Object.hasOwn(story.nodes,c.cursor)){
      active.cursor=c.cursor;
      active.choices=flags(c.cursor,c.choices,story);
      if(['shared','endShared'].includes(c.cursor)&&!(active.choices.crews&&active.choices.testimony))
        active.cursor='lastChoice';
      active.record=counts(c.record);
      const port=portState(active.cursor,c.port);
      if(port)active.port=port;
      // Preserve the exact v2 shape for pre-market profiles. The route derives
      // legacy progress from its cursor only when the player enters Chapter III.
      if(object(c.market)){
        const market=story.marketState(active.cursor,c.market);
        if(market){
          if(!Object.hasOwn(c.market,'placed'))delete market.placed;
          active.market=market;
        }
      }
    }
    const seen={},endings=[];
    if(object(l?.seen)){
      story.chapters.forEach((chapter,i)=>{
        if(object(l.seen[i]))seen[i]=flags(chapter[3],l.seen[i],story);
      });
    }
    const valid=new Set(Object.values(story.nodes).filter(n=>n.type==='end').map(n=>n.title));
    if(Array.isArray(l?.endings))
      for(const title of l.endings)if(valid.has(title)&&!endings.includes(title))endings.push(title);
    return {version:VERSION,campaign:active,lifetime:{seen,endings},settings:settings(doc?.settings,base)};
  }
  function open(config={}){
    const story=config.story||window.AstraStory;
    const base=settings(config.defaults,defaults);
    const clean=doc=>normalize(doc,story,base);
    const empty=clean(null);
    // Only legacy saves get repaired field by field. Current saves and imports
    // must already match the complete schema, including choice prerequisites.
    function validate(doc){
      const result=clean(doc);
      if(!same(doc,result))throw Error('This is not a complete ASTRA version 2 profile.');
      return result;
    }
    function parseImport(text){
      if(typeof text!=='string'||text.length>LIMIT)throw Error('Invalid ASTRA save size.');
      let doc;
      try{doc=JSON.parse(text);}catch{throw Error('The save file is incomplete or unreadable.');}
      // Pre-performance v2 files predate exactly this preference. Upgrade the
      // decoded copy only, so an unreadable sibling field still rejects it and
      // the original serialized checkpoint remains available for recovery.
      if(doc?.version===VERSION&&object(doc.settings)&&!Object.hasOwn(doc.settings,'castScenes'))
        doc.settings.castScenes=defaults.castScenes;
      return validate(doc);
    }
    function current(text){
      try{return parseImport(text);}catch{return null;}
    }
    function legacy(raw){
      if(!raw)return null;
      const read=text=>{
        try{const value=JSON.parse(text);return object(value)?value:null;}catch{return null;}
      };
      const old=read(raw.story),prefs=read(raw.settings);
      if(!old&&!prefs)return null;
      return clean({campaign:old,lifetime:old,settings:prefs});
    }
    function unpack(text){
      try{
        const v=JSON.parse(text);
        if(object(v)&&['story','settings'].every(k=>v[k]===null||typeof v[k]==='string'))return v;
      }catch{}
      return null;
    }

    let storage=null,loaded=false,durable=null,previous=null,originals=null,backup=null;
    let known=null,warning='',unreadable=false;
    const failed='Save failed. Progress may be lost when you close the game. Export a copy.';
    const denied='Storage unavailable. Progress stays in this window. Export a copy before closing.';
    function put(key,text){
      storage.setItem(key,text);
      if(storage.getItem(key)!==text)throw Error('Storage did not retain the save.');
    }
    function ensureBackup(){
      if(!originals||backup)return;
      put(keys.backup,JSON.stringify(originals));
      backup=originals;
    }
    function publish(text,old){
      // A single setItem publishes the checkpoint. Save its predecessor first.
      const before=storage.getItem(keys.good);
      const rotate=old&&before!==known;
      if(rotate)put(keys.good,known);
      try{put(keys.primary,text);}
      catch(error){
        // Undo only our rotation, and only if the prior primary is still intact.
        if(rotate&&storage.getItem(keys.primary)===known&&storage.getItem(keys.good)===known){
          if(before===null)storage.removeItem(keys.good);
          else put(keys.good,before);
        }
        throw error;
      }
      if(old)previous=old;
      known=text;
    }
    function commit(doc){
      if(!loaded)load();
      if(unreadable){warning=denied;return false;}
      let profile;
      try{profile=validate(doc);}catch{
        warning='Save failed validation. The previous checkpoint is unchanged.';
        return false;
      }
      const text=JSON.stringify(profile);
      try{
        if(storage.getItem(keys.primary)!==known){
          warning='Save changed in another window. Export this run before reloading.';
          return false;
        }
        ensureBackup();
        const old=current(known);
        if(!same(old,profile))publish(text,old);
        durable=profile;
        warning='';
        // On the first save there is no predecessor. Only mirror a checkpoint
        // after its publication has been verified, never a pending first write.
        if(!previous){
          try{put(keys.good,known);previous=profile;}
          catch{warning='Checkpoint saved, but backup failed. Export a copy.';}
        }
        return true;
      }catch{warning=failed;return false;}
    }
    function load(){
      if(loaded)return copy(durable||empty);
      loaded=true;
      try{
        storage=Object.hasOwn(config,'storage')?config.storage:window.localStorage;
        known=storage.getItem(keys.primary);
        durable=current(known);
        previous=current(storage.getItem(keys.good));
        backup=unpack(storage.getItem(keys.backup));
        if(durable)return copy(durable);
        if(previous){
          durable=previous;
          warning='Checkpoint unreadable. Loaded the last good save. Export a copy.';
          return copy(durable);
        }
        if(!backup){
          const raw={story:storage.getItem(keys.story),settings:storage.getItem(keys.settings)};
          if(raw.story!==null||raw.settings!==null)originals=raw;
        }
        durable=legacy(backup||originals);
        if(known!==null){
          warning=durable?'Checkpoint unreadable. Loaded the original backup. Export a copy.':
            'Checkpoint unreadable. No valid backup found. Import a save or start a new story.';
        }else if(backup||originals){
          // Keep both original strings, even if one cannot be parsed.
          ensureBackup();
          if(durable)commit(durable);
          else warning='The old save was unreadable. Its original data is backed up.';
        }
      }catch{
        // If migration failed after reading the old data, retry on the next save.
        unreadable=!originals&&!backup||known!==null;
        warning=unreadable?denied:failed;
      }
      return copy(durable||empty);
    }
    function prior(){
      const primary=current(known);
      if(previous&&!same(primary,previous))return previous;
      const original=legacy(backup);
      return same(primary,original)?null:original;
    }
    return {
      load,commit,parseImport,
      get stored(){return !!(durable||originals||backup||known);},get warning(){return warning;},
      saved:()=>copy(durable),
      previous:()=>copy(prior()),
      exportText:(doc=durable||empty)=>JSON.stringify(validate(doc),null,2),
      restore:()=>{const doc=prior();return !!doc&&commit(doc);},
      restoreLegacy:()=>{const doc=legacy(backup);return !!doc&&commit(doc);}
    };
  }
  window.AstraSave=Object.freeze({open,keys,campaign,same,version:VERSION});
})();
