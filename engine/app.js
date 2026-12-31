(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {chapters,nodes,entryFlags,available,inventory}=window.AstraStory;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const development=new URLSearchParams(location.search).get('dev')==='1';
  const timeline=development?document.createElement('pre'):null;
  if(timeline){timeline.id='strike-time';timeline.hidden=true;$('viewport').append(timeline);}
  const portraits=new Set(['Arun','Mira','Tomoe','Kurogane']);
  const saves=AstraSave.open({defaults:{motion:reducedMotion,touch:matchMedia('(pointer: coarse)').matches}});
  const profile=saves.load(),settings=profile.settings;
  // New players start with mouse look. Everyone else keeps the keys they know.
  if(!saves.stored&&!settings.scheme&&!settings.touch)settings.scheme='action';
  const storedDev={};
  if(!development){
    // Keep developer preferences round-trippable, but never apply hidden
    // overrides to release playback, including when importing a study save.
    for(const name of ['showGeometry','greybox','rigTest','characterStudy','authoredMotion','combatSeed','combatBufferMs']){
      if(Object.hasOwn(settings,name))storedDev[name]=settings[name];
      delete settings[name];
    }
    settings.authoredMotion=true;
    settings.characterStudy='off';
  }
  // Replay owns a separate run. Only lifetime unlocks and preferences cross that boundary.
  let progress=profile.campaign,replay=false,unsaved=false;
  let arena, mode='title', storyId=null, lineIndex=0, storyArt='', overlays='', toastTimer=0;
  let transition=0,rigLoad=null;
  let portFailure=false,loadingPort;
  function loadPort(){
    if(Astra3D.Port)return Promise.resolve(true);
    if(loadingPort)return loadingPort;
    loadingPort=new Promise(resolve=>{
      const script=document.createElement('script');
      const done=ok=>{
        clearTimeout(timer);script.remove();
        if(!ok)loadingPort=null;
        resolve(ok);
      };
      const timer=setTimeout(()=>done(false),6000);
      script.onload=()=>done(!!Astra3D.Port);
      script.onerror=()=>done(false);
      script.src='engine/port.js';document.head.appendChild(script);
    });
    return loadingPort;
  }
  async function preloadGate(controller,level,gate){
    const timer=setTimeout(()=>controller.abort(),6000);
    try{
      const lease=await Astra3D.preloadRig(controller.signal,level,gate);
      if(controller.signal.aborted){lease.release();return null;}
      controller.signal.addEventListener('abort',()=>lease.release(),{once:true});
      return lease;
    }catch(e){
      if(!controller.signal.aborted)console.warn('Optional GLB unavailable',e.message);
      return null;
    }finally{clearTimeout(timer);}
  }
  const modal=$('modal');
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text)node.textContent=text;
    return node;
  };

  const audio=new GameAudio(settings);
  let binding=null;
  const controlsMap=new AstraActions(settings,{
    playing:()=>mode==='play'&&!modal.open&&arena?.active&&!arena.paused,
    edge:(code,down,cancelled,time)=>arena.queueInput(code,down,cancelled,time),
    look:(x,y,t)=>arena.queueLook(x,y,t),
    capture:toggleMouse,menuButton,lost:lostFocus,
    changed:()=>{
      document.body.dataset.device=controlsMap.device;
      presentation.cacheKey='';
      if(mode==='scene')scenePrompt();
    }
  });
  const presentation=new AstraPresentation(settings,controlsMap);
  // Sound captions. They also show when sound is off, because these cues carry story.
  const soundWords={motif:'[Two knocks and a long scrape]',knock:'[Two knocks]',bell:'[The great bell sounds]',crack:'[The bronze splits]',
    voiceKavi:'[A whisper · Kavi]',voiceFumi:'[A whisper · Fumi]',voiceEmi:'[A whisper · Emi]'};
  let soundTimer=0,musicDue=0;
  function soundLine(words,ms=2600){
    const line=$('sound-line');
    clearTimeout(soundTimer);
    line.textContent=words;line.hidden=false;
    // The top layer keeps it readable above a puzzle or ending dialog.
    try{line.hidePopover?.();line.showPopover?.();}catch{}
    soundTimer=setTimeout(()=>{try{line.hidePopover?.();}catch{}line.hidden=true;},ms);
  }
  // cues: [seconds, sound]. performed means the staged scene already makes the sound.
  function signal(cues,performed=false){
    const token=transition,muted=!settings.sound||!settings.volume||!settings.dialogueVolume;
    for(const [delay,id] of cues){
      if(!performed)audio.fx(id,0,0,delay);
      if((settings.captions||muted)&&soundWords[id])setTimeout(()=>{if(token===transition)soundLine(soundWords[id]);},delay*1000);
    }
  }
  const names=['voiceKavi','voiceFumi','voiceEmi'];
  // Story lines that carry a sound. The last field marks lines whose staged version plays its own.
  const moments={
    cut:{1:[[[.3,'motif']]]},bellRings:{2:[[[.2,'bell']]]},debt:{2:[[[.2,'voiceEmi']]]},
    hatch:{2:[[[.3,'motif']]]},seal:{0:[names.map((n,i)=>[2.1+i*.95,n])]},
    exchange:{5:[[[.2,'knock'],[.56,'knock']],true]},names:{1:[names.map((n,i)=>[.3+i*.95,n])]},
    lowerBow:{0:[[[.2,'voiceEmi']]],2:[[[.28,'motif']],true]},
    shared:{4:[[[1.29,'bell']],true],9:[[[.37,'motif']],true]},keeper:{3:[[[.36,'bell']],true]},
    silence:{2:[[[1.235,'crack']],true],6:[[[.37,'motif']],true]}
  };
  // A name restored to its token is whispered, then answered with the knock.
  function named(id){
    const voice={cricketToken:'voiceKavi',fumiToken:'voiceFumi',emiToken:'voiceEmi'}[id];
    signal(voice&&id!=='emiToken'?[[.25,voice],[1.7,'motif']]:[[.15,'motif']]);
  }
  const documentState=()=>({...profile,settings:{...settings,...storedDev}});
  function showStorageState(){
    const text=saves.warning||(unsaved?'Changes are in this tab only. Export them from Saves.':'');
    for(const key of ['save-warning','dialog-warning']){
      const notice=$(key);
      if(notice.textContent!==text)notice.textContent=text;
      notice.hidden=!text;
    }
  }
  function save(){
    const ok=saves.commit(documentState());
    unsaved=!ok;
    showStorageState();
    if(mode==='title')titleCaption();
    return ok;
  }
  function applySettings(persist=true){
    document.body.classList.toggle('reduce',settings.motion);
    document.body.classList.toggle('has-touch',settings.touch);
    document.body.classList.toggle('contrast',settings.contrast);
    document.body.dataset.guidance=settings.guidance;
    document.body.dataset.device=controlsMap.device;
    document.body.style.setProperty('--caption-scale',settings.captionScale);
    audio.mix();
    presentation.cacheKey='';
    document.querySelectorAll('.sound-toggle').forEach(b=>{b.textContent=settings.sound?'Sound on':'Sound off';b.setAttribute('aria-pressed',String(settings.sound));});
    if(arena){
      arena.world.reduced=settings.motion;
      arena.world.configure(settings);
      arena.world.camera.fov=performanceScene?49:arena.world.display?.fov??(settings.cameraWide?61:54);
      arena.world.camera.updateProjectionMatrix();
      arena.world.reflectCamera.fov=arena.world.camera.fov;
      arena.world.reflectCamera.updateProjectionMatrix();
    }
    if(mode==='play')$('touch').hidden=!settings.touch;
    if(persist)save();
  }
  function toast(text, ms=1450){
    $('toast').textContent=controlsMap.prompt(text);
    $('toast').hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>{$('toast').hidden=true;},ms);
  }
  function hideToast(){clearTimeout(toastTimer);$('toast').hidden=true;}
  function showAim(sight){
    const aim=$('bow-aim');
    aim.hidden=!sight||mode!=='play';
    if(aim.hidden)return;
    aim.style.setProperty('--x',sight.x+'%');
    aim.style.setProperty('--y',sight.y+'%');
    aim.style.setProperty('--charge',sight.charge*100+'%');
    aim.classList.toggle('ready',sight.ready);
    aim.classList.toggle('assisted',sight.assisted);
    const label=sight.ready?(settings.bowToggle?controlsMap.label('bow')+' · Fire':'Ready'):'Draw';
    if($('bow-state').textContent!==label)$('bow-state').textContent=label;
  }
  function setHUD(values){
    if(mode==='play')presentation.values=values;
  }
  // One renderer for combat and story performances. The scene cursor remains
  // the sole save boundary, including Skip, Continue and illustrated playback.
  let performanceScene=null,artOnly=false;
  function ensureArena(){
    if(!arena)arena=new window.AstraArena($('arena'),{
      hud:setHUD,aim:showAim,toast,sound:(...args)=>audio.fx(...args),
      speak:(...args)=>audio.speak(...args),voiceLength:id=>audio.length(id),
      voiceGroup:id=>audio.prepareLines(id),
      present:a=>{if(mode==='play')presentation.render(a);},
      timeline:text=>{if(timeline){timeline.hidden=!text;timeline.textContent=text;}}
    });
    return arena;
  }
  function closePerformance(){
    const old=performanceScene;performanceScene=null;
    old?.finish?.();
    $('cinematic').classList.remove('performed');
    $('scene-art').hidden=true;
  }
  function sceneFailure(err){
    console.warn('Playing the illustrated scene',err);
    closePerformance();
    arena?.clear();
  }
  function castDirector(){
    if(nodes[storyId]?.chapter===5)return Astra3D.Tide;
    if(nodes[storyId]?.chapter!==6)return;
    return ['shared','keeper','silence'].includes(storyId)?Astra3D.Oath:Astra3D.Summit;
  }
  function playScene(){
    closePerformance();
    const director=castDirector();
    if(!director?.scene)return;
    $('scene-art').hidden=false;
    $('scene-art').textContent=artOnly?'Show performance':'Show illustration';
    if(artOnly)return;
    try{
      const stage=ensureArena();
      stage.settings=settings;
      const w=stage.world;
      w.configure(settings);w.reduced=settings.motion;
      w.load(nodes[storyId].chapter===5?'river':'bell');
      w.setOverlay(false);
      w.camera.zoom=1;w.camera.fov=49;w.camera.updateProjectionMatrix();
      performanceScene=director.scene(stage,storyId,progress.choices);
      $('cinematic').classList.add('performed');
    }catch(e){sceneFailure(e);}
  }
  function renderPerformance(dt,changed=false){
    if(!performanceScene)return;
    try{
      if(changed)performanceScene.line(lineIndex);
      performanceScene.tick(dt);
      const w=arena.world;
      w.camera.getWorldDirection(w.camTarget).add(w.camera.position);
      arena.world.draw(dt);
    }catch(e){sceneFailure(e);}
  }
  $('scene-art').addEventListener('click',()=>{
    if(mode!=='scene'||modal.open)return;
    artOnly=!artOnly;
    closePerformance();arena?.clear();playScene();renderPerformance(0,true);
  });
  function title(){
    closePerformance();
    resetControls();audio.clear();
    portFailure=false;
    transition++;
    AstraMemory.live(null);
    rigLoad?.abort();rigLoad=null;
    $('veil').classList.remove('show');
    storyId=null;
    mode='title';
    arena?.clear();
    closeDialog();
    $('title-screen').hidden=false;
    $('game-screen').hidden=true;
    progress=profile.campaign;replay=false;$('replay-label').hidden=true;
    titleCaption();showStorageState();
  }
  function describe(run){
    const n=nodes[run?.cursor];
    if(!n)return 'No campaign';
    const [number,name]=chapters[n.chapter];
    const beat=run.port?.pinReady?'Sleeve':run.port?.wave&&run.cursor==='gateFight'?'Wave '+run.port.wave:
      run.port?.scraped?'After the scrape':n.type==='end'?n.title:'';
    return [number,name,beat].filter(Boolean).join(' · ');
  }
  function titleCaption(){
    const disk=saves.saved()?.campaign;
    const node=nodes[disk?.cursor],session=!!profile.campaign.cursor;
    $('new-story').hidden=!node&&!session;
    $('play').querySelector('span').textContent=node?(node.type==='end'?'View ending':'Continue'):
      session?'Resume session':'Play';
    $('save-caption').textContent=node?'Saved at '+describe(disk):
      session?'This session only · '+describe(profile.campaign):'';
  }
  function displayGameUI(active){
    presentation.reset();showAim(null);
    if(timeline)timeline.hidden=true;
    $('touch').hidden=!active||!settings.touch;
    document.querySelector('[data-action=astra]').hidden=!active||arena.node.chapter!==6||arena.hero!=='Arun';
    document.querySelector('[data-action=bow]').hidden=active&&arena.hero==='Mira';
    $('viewport').dataset.mode=active?'play':'scene';
    hideToast();
  }
  function portHooks(id,token,stage){
    return {
      id,save:progress.port?.id===id?progress.port:null,
      boundary(state){
        if(token!==transition)return;
        // Construction also reports a checkpoint. Wait for a successful entry.
        if(mode==='loading'){stage.port=state;return;}
        if(mode!=='play'||arena.dead)return;
        storyId=progress.cursor=state.id;
        progress.port=state;
        if(!replay)save();
      },
      caption(name,line,canSkip){
        presentation.caption(name,line,canSkip);
      },
      objective(text){$('mission-text').textContent=text;},
      finish(stats){
        if(token===transition&&mode==='play'&&!arena.dead&&storyId==='twoKnocks')
          next(nodes.twoKnocks.next,{stats});
      }
    };
  }
  function marketHooks(id,token,fromHatch){
    const active=()=>token===transition&&mode==='play'&&!arena.dead;
    return {id,save:progress.market,fromHatch,
      objective:text=>{$('mission-text').textContent=text;},
      boundary(cursor,state){
        if(!active())return;
        progress.cursor=storyId=cursor;
        progress.market=state;
        if(!replay)save();
      },
      finish(to,stats,market){
        if(active())next(to,{stats,market});
      },
      // Puzzle pages keep sound running, so a correct answer can be heard.
      panel(page,index){
        if(active())Astra3D.Market.show(arena.market,page,index,{open:(...page)=>{open(...page);audio.pause(false);},el,optionsList,close:closeDialog,active});
      },
      named
    };
  }
  function publish(id,options,port){
    const node=nodes[id],index=node.chapter,{seen,endings}=profile.lifetime;
    const {flag,stats}=options;
    if(flag)progress.choices[flag[0]]=flag[1];
    if(stats){
      progress.record.kills+=stats.kills;
      progress.record.parries+=stats.parries;
    }
    if(options.retry)progress.record.retries++;
    progress.cursor=id;
    // A temporary illustrated fallback may reopen the very same story ID.
    // Keep its more precise wave/knock checkpoint until the story actually moves.
    if(port)progress.port=port;
    else if(progress.port?.id!==id)delete progress.port;
    if(index!==3)delete progress.market;
    else if(options.market||progress.market||arena?.market){
      progress.market=AstraStory.marketState(id,options.market||arena?.market?.snapshot()||progress.market);
    }
    let unlock=false;
    if(!seen[index]||(!replay&&id===chapters[index][3])){
      seen[index]=entryFlags(index,progress.choices);unlock=true;
    }
    if(node.type==='end'&&!endings.includes(node.title)){
      endings.push(node.title);unlock=true;
    }
    if(!replay||unlock)save();
  }
  function next(id, options={}){
    if(!Object.hasOwn(nodes,id)){title();return;}
    closePerformance();
    const entry=nodes[id],old=nodes[storyId];
    if(replay&&old&&entry.chapter!==old.chapter&&!options.follow){
      const token=++transition;
      arena?.clear();resetControls();audio.clear();mode='replayEnd';
      open('replayEnd','Chapter complete','Chronicle replay',[
        el('p','','Your campaign and its statistics are unchanged.'),
        optionsList([['Return to title','',title],
          ['Replay next chapter',chapters[entry.chapter][1],()=>{
            if(token===transition)next(id,{...options,follow:true});
          }]])
      ],false);
      return;
    }
    resetControls();audio.clear();
    const token=++transition;
    if(development&&arena)AstraMemory.mark('leave '+storyId,arena.world.renderer);
    rigLoad?.abort();rigLoad=null;
    if(id==='arrival'&&old?.chapter!==1)portFailure=false;
    const resident=entry.chapter===1&&settings.residentPort&&settings.coastalRoute&&!settings.greybox&&!portFailure;
    const kitchen=!!(Astra3D.Market&&Astra3D.kitchen&&!options.plain&&entry.chapter===3&&
      (entry.type==='run'||entry.type==='quiz'));
    const node=resident?nodes.lamp:kitchen&&entry.type==='quiz'?nodes.tokens:entry;
    storyId=id;
    const ch=chapters[node.chapter];
    arena?.clear();
    closeDialog();
    $('title-screen').hidden=true;$('game-screen').hidden=false;
    $('veil').classList.remove('show');
    if(node.type!=='run')publish(id,options);
    if(node.type==='scene'){
      audio.prepareLines(id);
      mode='scene';displayGameUI(false);
      $('cinematic').hidden=false;
      $('scene-kicker').textContent=ch[0]+'  ·  '+ch[1];
      $('scene-title').textContent=node.title;
      $('dialogue').hidden=false;$('skip').hidden=false;$('pause').hidden=false;
      $('scene-progress').hidden=false;
      lineIndex=0;storyArt='';artOnly=!settings.castScenes;
      playScene();showLine();
    }else if(node.type==='run'){
      const group=resident?(id==='lamp'?'arrival':id==='gateFight'?'port':id):
        kitchen?'market':id==='flame'?'summit':['tidalSteps','astra'].includes(id)?'tide':null;
      audio.prepareLines(group);
      mode='loading';displayGameUI(false);
      $('cinematic').hidden=true;
      $('veil').textContent='Preparing '+(node.title||ch[1])+'…';
      $('veil').classList.add('show');
      const study=['medium','reduced'].includes(settings.characterStudy)&&(resident||id==='gateFight'||id==='lamp');
      const preview=study||settings.rigTest&&(resident||id==='gateFight');
      const level=study?(settings.characterStudy==='medium'?0:1):null;
      const pending=preview?preloadGate(rigLoad=new AbortController(),level,resident||id==='gateFight'):null;
      const areaScript=resident?loadPort():false;
      const animate=node.chapter===1&&settings.authoredMotion;
      const shore=node.chapter===1&&settings.coastalRoute&&!settings.greybox;
      const dressing=shore?Astra3D.places.preloadShore():false;
      const actions=animate?Astra3D.preloadMotion().then(()=>true,e=>{
        console.warn('Arun motion unavailable',e.message);return false;
      }):false;
      requestAnimationFrame(()=>setTimeout(async()=>{
        const [rig,motion,coast,loaded]=await Promise.all([pending,actions,dressing,areaScript,Astra3D.characters?.preload()]);
        if(token!==transition){rig?.release();return;}
        rigLoad=null;
        if(resident&&(!loaded||!coast)){
          portFailure=true;rig?.release();next(id,options);
          toast('Chapter I · Illustrated route active',2800);return;
        }
        const fallback=()=>{
          $('mission-text').textContent=node.text+' · GLB unavailable. Original fighters active.';
        };
        try {
          ensureArena();
          arena.hooks.complete=stats=>{
            if(token===transition&&mode==='play'&&!arena.dead&&!resident&&!kitchen)
              next(entry.next,{stats});
          };
          arena.hooks.death=()=>{
            if(token===transition&&mode==='play'&&arena.dead)deathMenu();
          };
          $('mission-text').textContent=node.text+(rig&&!study?' · GLB test proxy':'');
          if(rig)rig.onFailure=fallback;
          else if(preview)fallback();
          const stage={};
          arena.enter(node,settings,rig,motion,coast,resident?portHooks(id,token,stage):null,
            kitchen?marketHooks(id,token,old===nodes.hatch):null);
          if(shore&&!coast)$('mission-text').textContent+=' · Original shore active.';
          if(animate&&!motion)$('mission-text').textContent+=' · Original motion active.';
          last=performance.now();
          $('veil').classList.remove('show');
          mode='play';displayGameUI(true);$('pause').hidden=false;grabMouse();
          AstraMemory.live({part:id,stage:arena.world.stage,graphics:arena.world.quality});
          if(development)requestAnimationFrame(()=>AstraMemory.mark('enter '+id,arena.world.renderer));
          setHUD({hp:arena.player.hp,focus:arena.player.focus,hint:'',extra:'',boss:null});
          if(arena.port){
            arena.port.refresh();
            if(preview&&!rig)toast('Cast unavailable · Local fighters active',2400);
            else if(options.retry)toast('Checkpoint restored',950);
          }else if(options.retry)toast('Checkpoint restored',950);
          presentation.render(arena);
          if(!window.AstraMaterials.stone?.map||!window.AstraMaterials.wood?.map)
            toast('Surface maps unavailable · Basic materials active',3800);
          publish(id,options,stage.port);
          if(kitchen&&entry.type==='quiz')arena.market.hooks.panel('book');
        }catch(e){
          arena?.clear();rig?.release();
          if(kitchen){
            console.warn('Kitchen unavailable, using the illustrated investigation',e);
            next(id,{...options,plain:true});return;
          }
          if(resident){
            console.warn('Chapter I staging unavailable',e);
            portFailure=true;next(id,options);toast('Chapter I · Illustrated route active',2800);return;
          }
          mode='error';$('veil').classList.remove('show');
          console.error(e);
          open('error','Astra needs WebGL','Graphics',[
            el('p','','Your browser could not start the 3D renderer. Enable graphics acceleration, then reload the game in a WebGL-enabled browser.'),
            optionsList([['Main menu','',title]])
          ],false);
        }
      },0));
    }else if(node.type==='choice'||node.type==='quiz'){
      mode=node.type;displayGameUI(false);
      $('pause').hidden=true;$('cinematic').hidden=false;
      $('dialogue').hidden=true;$('skip').hidden=true;$('scene-progress').hidden=true;
      $('scene-kicker').textContent=ch[0];$('scene-title').textContent=ch[1];
      setStoryArt(storyArt||ch[2],true);
      if(node.type==='choice')showChoice(node);
      else showQuiz(node);
    }else if(node.type==='end'){
      mode='end';displayGameUI(false);
      $('cinematic').hidden=false;
      $('dialogue').hidden=true;$('skip').hidden=true;$('scene-progress').hidden=true;$('pause').hidden=true;
      $('scene-kicker').textContent='The Bell of Two Shores';
      $('scene-title').textContent=node.title;
      setStoryArt(node.art,true);
      open('end',node.title,replay?'Chronicle replay':'Story complete',[
        el('p','',node.text),
        el('p','',progress.choices.testimony?'Tomoe’s testimony enters the public record.':'Tomoe’s signed confession is bound into the public roll.'),
        el('p','credits','Credits\nStory and artwork  ·  ASTRA project\nGameplay, animation and sound design  ·  ASTRA with Codex\n3D engine  ·  Three.js r188  ·  MIT'),
        el('p','',`${progress.record.kills} foes defeated  ·  ${progress.record.parries} perfect guards`),
        optionsList([['Back to title','',title],['Chronicle','Revisit unlocked chapters and try different choices.',chronicle]])
      ],false);
      signal([[1.5,'motif']]);
    }
  }
  function setStoryArt(art, force=false){
    if(storyArt===art&&!force)return;
    storyArt=art;
    const url=`url("assets/panels/${art}.webp")`;
    const stage=['storm','gate','fire','market','hall','river','bell'][nodes[storyId]?.chapter||0];
    $('cinematic-back').style.backgroundImage=`url("assets/scenes/${stage}.webp")`;
    const image=$('cinematic-art');
    image.style.backgroundImage=url;image.style.animation='none';
    void image.offsetWidth;image.style.animation='';
  }
  function scenePrompt(){
    const button=controlsMap.device==='pad'?'A':controlsMap.device==='touch'?'Tap the arrow':'Enter';
    $('scene-progress').textContent=(lineIndex+1)+' / '+nodes[storyId].lines.length+'  ·  '+button+' to continue';
  }
  function showLine(){
    const node=nodes[storyId];
    const [name,words,art]=node.lines[lineIndex];
    let panel=art||node.art;
    if(!art)for(let i=lineIndex-1;i>=0;i--)if(node.lines[i][2]){panel=node.lines[i][2];break;}
    setStoryArt(panel);
    renderPerformance(0,true);
    $('speaker').textContent=name;
    $('line').textContent=words;
    const moment=moments[storyId]?.[lineIndex];
    if(moment)signal(moment[0],moment[1]&&!!performanceScene);
    // Performances trigger the cues themselves, sometimes after the line appears.
    const lead=moment?.[1]&&performanceScene?Math.max(...moment[0].map(([t,key])=>
      t+({knock:.44,motif:2.1,bell:2,crack:.58}[key]||0))):0;
    audio.speak(storyId+'-'+String(lineIndex).padStart(2,'0'),lead);

    $('speaker-portrait').hidden=!portraits.has(name);
    if(portraits.has(name))$('speaker-portrait').src=`assets/panels/${name}.webp`;
    scenePrompt();
    const there=node.lines.length>lineIndex+1?node.lines[lineIndex+1][2]:nodes[node.next]?.art;
    if(there){const preload=new Image();preload.src=`assets/panels/${there}.webp`;}
  }
  function advance() {
    if(mode!=='scene'||modal.open)return;
    const node=nodes[storyId];
    if(lineIndex+1<node.lines.length){lineIndex++;showLine();}
    else next(node.next);
  }
  function optionsList(items){
    const root=el('div','option-list');
    for(const [title,hint,action,disabled] of items){
      const button=el('button','option');
      button.type='button';
      button.append(el('strong','',title));
      if(hint)button.append(el('small','',hint));
      if(disabled)button.disabled=true;
      if(action)button.addEventListener('click',action);
      root.append(button);
    }
    return root;
  }
  function open(kind,titleText,tag,content,closable=true) {
    overlays=kind;binding=null;modal.dataset.page=kind;
    $('modal-kicker').textContent=tag;
    $('modal-title').textContent=titleText;
    $('close-modal').hidden=!closable;
    $('modal-content').replaceChildren(...content);
    if(arena)arena.paused=true;
    resetControls();
    if(mode==='play'||mode==='scene')audio.pause(true);
    if(!modal.open)modal.showModal();
    modal.scrollTop=0;
    $('modal-content').querySelector('button:enabled,select,input:not([hidden])')?.focus({preventScroll:true});
  }
  function closeDialog(){
    if(graphicsLost&&mode==='play'){toast('Waiting for graphics to reconnect…',2400);return;}
    if(overlays==='market')audio.stopSpeech();
    if(modal.open)modal.close();
    overlays='';binding=null;
    controlsMap.clear();audio.pause(false);
    if(mode==='play')document.activeElement?.blur();
    if(arena?.paused){arena.paused=false;last=performance.now();}
    grabMouse();
  }
  modal.addEventListener('cancel',e=>{
    e.preventDefault();
    if(!$('close-modal').hidden)returnDialog();
  });
  function pause() {
    if(mode==='title'||mode==='error'||mode==='loading')return;
    if(modal.open){
      if(!$('close-modal').hidden)returnDialog();
      return;
    }
    open('pause',replay?'Replay paused':'Paused',mode==='play'?$('mission-text').textContent:'Astra',[
      el('p','inventory',inventoryLine(progress)),
      optionsList([
        ['Resume','',closeDialog],
        ...(mode==='play'&&arena?.market?[['Mira’s notes','Review testimony and the ledger.',()=>arena.market.hooks.panel('notes')]]:[]),
        ...(mode==='play'?[['Restart encounter','Retry from the latest encounter checkpoint.',retry]]:[]),
        ['Controls','',controls],['Settings','',settingsMenu],exitOption()
      ])
    ]);
  }
  function exitOption(){
    return replay?['Leave replay','Return to your campaign on the title screen.',title]:
      ['Main menu',unsaved?'Changes are in this tab only. Export from Saves.':'',title];
  }
  function retry(){
    if(mode!=='play'||!modal.open)return;
    audio.stopSpeech();
    if(arena?.dead&&arena.port?.checkpoint&&settings.residentPort&&settings.coastalRoute&&!settings.greybox){
      // Port.retry publishes one boundary synchronously, including this retry.
      progress.record.retries++;
      if(arena.port.retry()){
        closeDialog();last=performance.now();toast('Wave restored',950);return;
      }
      progress.record.retries--;
    }
    next(storyId,{retry:true});
  }
  function deathMenu(){
    audio.stopSpeech();
    const combat=arena?.port&&arena.combat;
    const cause=combat?.lastHit?combat.lastHit+'. ':'';
    const advice=settings.combatHints&&combat?.lastResponse?controlsMap.prompt(combat.lastResponse)+'. ':'';
    // Encounters outside the resident port name the last damaging blow.
    const harm=arena?.port?null:arena?.lastHarm;
    const blow=harm?harm.cause+'. '+(settings.combatHints!==false?controlsMap.prompt(harm.response)+'. ':''):'';
    open('death','The ferry waits','Try again',[
      el('p','',arena?.port?cause+advice+'Retry this wave. The lamp stays lit.':blow+'Retry from the start of this encounter. Your choices stay with this run.'),
      optionsList([['Retry encounter','',retry],['Settings','Change the difficulty if you’d like.',settingsMenu],exitOption()])
    ],false);
  }
  function controls(){
    const pad=controlsMap.device==='pad',touch=controlsMap.device==='touch';
    const help=el('p','',pad?'Left stick to move, right stick to look. Use the D-pad to navigate, A to select, B to return and Menu to pause.':
      touch?'Swipe to look. Hold an arrow to move. Tap the pause icon to adjust controls.':
      controlsMap.action?'Move the mouse to look. Click the game once if the pointer is free. Escape pauses and frees the pointer. While locked on, flick the mouse sideways to change target.':
      'Move with the assigned keys or arrows. Right-drag to look. Escape releases mouse capture or pauses. Tab and Enter navigate menus.');
    const list=el('dl','controls-list');
    for(const [id,label] of controlsMap.rows){
      if((pad||touch)&&(id==='capture'||id.startsWith('look'))||pad&&['left','forward','right','back'].includes(id))continue;
      const dt=el('dt'),mouse=controlsMap.label(id,'mouse');
      dt.append(el('kbd','',controlsMap.label(id,controlsMap.device)+(mouse!=='—'&&!pad&&!touch?' / '+mouse:'')));
      list.append(dt,el('dd','',label));
    }
    const tips=el('p','combat-notes',controlsMap.prompt(
      'A gold star on a weapon can be deflected. A broken red ring means move or take cover. Face the blow and tap Q to deflect. J answers with a riposte. With the ring, J at the exact catch throws harder. K breaks a brace. Hold L until Ready, then release to shoot. A closed diamond means assisted aim. Interrupt archers as they draw. Guard stops arrows and shields the lamp from wind. Jump waves and avoid fire. Smoke step forward through the shutter. R spends full Focus on Bell Resonance, a brief shield for Arun in Chapter VI. The single Astra carries the final vow.'));
    open('controls','Controls','The Lantern Strait',[
      optionsList([
        ...(pad||touch?[]:[['Layout · '+controlsMap.presets[controlsMap.action?'action':'classic'].name,
          'Switch to '+controlsMap.presets[controlsMap.action?'classic':'action'].name+'. This resets changed keys.',
          ()=>{controlsMap.use(controlsMap.action?'classic':'action');lockRefused=0;applySettings();controls();}]]),
        ['Change bindings','Keyboard, mouse and standard controller',bindings]]),help,list,tips,
      optionsList([['Return','',returnDialog]])]);
  }
  function bindings(){
    const table=el('div','bindings');
    const feedback=el('p','bind-status','Choose a control to change it. Escape cancels.');
    feedback.setAttribute('role','status');
    for(const label of ['Action','Key','Mouse','Pad'])table.append(el('b','',label));
    for(const [action,label] of controlsMap.rows){
      table.append(el('span','',label));
      for(const type of ['keys','mouse','pad']){
        if(!(action in controlsMap.map[type])){table.append(el('span','empty','—'));continue;}
        const b=el('button','',controlsMap.label(action,type));
        b.type='button';b.dataset.bind=action;b.dataset.type=type;
        b.setAttribute('aria-label',label+' · '+type+' · '+b.textContent);
        b.onclick=()=>{
          if(binding)finishBind();
          binding={type,action,b,feedback,label};
          b.classList.add('listening');
          feedback.textContent='Press a '+({keys:'key',mouse:'mouse button',pad:'controller button'})[type]+' for '+label+'. Escape cancels.'+(type==='mouse'?' Delete clears.':'');
        };
        table.append(b);
      }
    }
    open('bindings','Bindings','Controls',[feedback,table,optionsList([
      ['Restore defaults','Reset all bindings to '+controlsMap.presets[controlsMap.action?'action':'classic'].name+'.',()=>{controlsMap.restore();applySettings();bindings();}],
      ['Return','',controls]])]);
  }
  function finishBind(value){
    const {type,action,b,feedback,label}=binding;
    const conflict=value===undefined?'Cancelled.':controlsMap.bind(type,action,value);
    b.classList.remove('listening');
    if(!conflict){
      applySettings();b.textContent=controlsMap.label(action,type);
      b.setAttribute('aria-label',label+' · '+type+' · '+b.textContent);
    }
    feedback.textContent=conflict||(value===null?'Mouse binding cleared.':label+' assigned to '+b.textContent+'.');
    binding=null;b.focus();
  }
  function returnDialog(){
    if(overlays==='bindings'){controls();return;}
    if(mode==='end'){next(storyId);return;}
    if(arena?.dead&&mode==='play'){deathMenu();return;}
    if(['controls','settings'].includes(overlays)&&['play','scene'].includes(mode)){
      modal.close();pause();return;
    }
    closeDialog();
  }
  function settingsMenu(){
    const form=el('div');
    const fields=[
      ['difficulty','Difficulty','select',[['story','Story'],['standard','Standard']]],
      ['quality','Graphics','select',[['auto','Auto'],['performance','Low'],['balanced','Medium'],['native','High'],['ultra','Ultra'],['custom','Custom']]],
      ['renderScale','Render resolution','select',[['preset','Follow preset'],...['1','0.9','0.8','0.7','0.6','0.5'].map(v=>[v,Math.round(v*100)+'%'])]],
      ['texture','Texture quality','select',[['compact','Half size'],['full','Full'],['sharp','Full · up to 8×']]],
      ['shadow','Shadow quality','select',[['economy','Low · 512'],['standard','Medium · 1024'],['fine','High · 1536'],['ultra','Ultra · 2048']]],
      ['reflections','Water reflections','select',[['preset','Follow preset'],['off','Off'],['local','Nearby skiffs'],['mirror','Mirrored']]],
      ['aa','Anti-aliasing','select',[['hardware','Hardware'],['edge','Edge filter'],['off','Off']]],
      ['ao','Ambient occlusion · WebGL 2','select',[['off','Off'],['on','Screen space']]],
      ['post','Post-processing','select',[['off','Off'],['glow','Glow and colour'],['detail','Glow, colour and fine detail']]],
      ['particles','Particles','select',[['light','Reduced'],['full','Full']]],
      ['vegetation','Foliage density','select',[['sparse','Sparse'],['full','Full']]],
      ['fps','Frame-rate limit','select',[0,30,45,60,90,120,144].map(n=>[n,n?n+' fps':'Uncapped'])],
      ['fov','Field of view','range',[45,75,1]],
      ['shake','Camera shake','range',[0,1,.05]],
      ['motion','Reduced motion · no camera shake','checkbox'],
      ['guidance','HUD & guidance','select',[['auto','Contextual'],['always','Always visible'],['clean','Hidden']]],
      ['captions','Story captions · always on when muted','checkbox'],
      ['captionScale','Caption size','range',[.85,1.6,.05]],
      ['contrast','High contrast','checkbox'],
      ['timingAssist','Longer deflect window · +120 ms','checkbox'],
      ['guardToggle','Toggle guard','checkbox'],
      ['bowToggle','Toggle bow · press again to fire','checkbox'],
      ['walkToggle','Toggle walk','checkbox'],
      ['residentPort','Chapter I in-world story · off for illustrated scenes','checkbox'],
      ['castScenes','Chapters V and VI · 3D performances from the next scene','checkbox'],
      ['coastalRoute','Chapter I coastal route · next entry or restart','checkbox'],
      ...(development?[['greybox','Chapter I greybox · overrides coastal route on entry','checkbox'],
      ['authoredMotion','Chapter I keyframe study · next entry or restart','checkbox'],
      ['rigTest','Test GLB · Chapter I gate armor proxy on next entry','checkbox'],
      ['characterStudy','Chapter I character proxies · overrides Test GLB on entry','select',[['off','Off'],['medium','Medium'],['reduced','Reduced']]]]:[]),
      ['bowTap','Short bow taps in Story','select',[['cancel','Cancel'],['assist','Finish draw']]],
      ['aimAssist','Bow aim assist','checkbox'],
      ['combatHints','Combat advice','checkbox'],
      ['threatRings','Attack warnings · rings and glints','checkbox'],
      ['volume','Master','range',[0,1,.01]],
      ['ambienceVolume','Ambience & music','range',[0,1,.01]],
      ['dialogueVolume','Dialogue & signals','range',[0,1,.01]],
      ['actionVolume','Action','range',[0,1,.01]],
      ['uiVolume','Interface','range',[0,1,.01]],
      ['music','Music','checkbox'],
      ['voices','Voices','checkbox'],
      ['sound','Sound','checkbox'],
      ['invertY','Invert vertical look','checkbox'],
      ['padDeadZone','Right stick dead zone','range',[.1,.45,.01]],
      ['lookX','Horizontal look','range',[.25,2,.05]],
      ['lookY','Vertical look','range',[.25,2,.05]],
      ['aimScale','Bow look speed','range',[.25,1.5,.05]],
      ['lookDeadZone','Look dead zone','range',[0,6,.5]],
      ['touch','Show touch controls','checkbox']
    ];
    const tunable=['shadow','texture','aa','ao','post','particles','vegetation'];
    const independent=['fov','shake','fps'];
    const plan=()=>AstraDisplay.resolve(settings,arena?.world.software);
    const read=k=>k==='music'||k==='voices'?settings[k]!==false:k==='shake'?(settings.display?.shake??1):
      tunable.includes(k)||independent.includes(k)?plan()[k]:settings[k];
    function change(k,value){
      if(k==='quality'&&value!=='custom'){
        const keep=Object.entries(settings.display||{}).filter(([key])=>independent.includes(key));
        if(keep.length)settings.display=Object.fromEntries(keep);else delete settings.display;
        settings.quality=value;settings.renderScale='preset';
        settings.reflections='preset';settings.waterReflection=true;
      }else if(independent.includes(k)){
        (settings.display??={})[k]=Number(value);
      }else if(tunable.includes(k)||['quality','renderScale','reflections'].includes(k)){
        const d=settings.display??={};
        if(settings.quality!=='custom'){d.base=settings.quality;settings.quality='custom';}
        if(tunable.includes(k))d[k]=value;
        if(k==='renderScale')settings.renderScale=value;
        if(k==='reflections'){settings.reflections=value;settings.waterReflection=value!=='off';}
      }else settings[k]=value;
    }
    const summary=el('div','resolution-note');
    summary.role='status';
    const buttons=new Map();
    function refresh(){
      const cfg=plan(),w=arena?.world;
      for(const [key,input] of buttons){
        if(input.type==='checkbox')input.checked=read(key);
        else input.value=read(key);
      }
      buttons.get('shake').disabled=settings.motion;
      const legacy=w?!w.renderer.capabilities.isWebGL2:!window.WebGL2RenderingContext;
      buttons.get('ao').disabled=legacy;
      const percent=Math.round(cfg.scale*100);
      const water={off:'off',original:'scene default',mirror:'mirrored',local:'local'}[cfg.reflections];
      summary.textContent=(settings.quality==='auto'&&!w?'Auto · device check on first play':
        (settings.quality==='custom'?'Custom · '+cfg.title+' base':cfg.title)+' · '+percent+'% 3D · '+water+' water reflections')+' · Native interface'+
        (legacy?' · Occlusion unavailable':'')+(settings.motion?' · Shake disabled':'');
    }
    const sections={difficulty:'Adventure',quality:'Display',fps:'Motion',guidance:'Guidance & access',volume:'Audio',invertY:'Controls'};
    for(const [key,label,kind,options] of fields){
      if(sections[key]){
        const head=el('div','setting-head');
        head.append(el('h3','small-label',sections[key]));
        if(key==='quality'){
          const button=el('button','text-button');button.id='toggle-screen';button.type='button';
          button.addEventListener('click',toggleScreen);head.append(button);
        }
        form.append(head);
      }
      const row=el('label','setting');
      const caption=el('span','',label);
      row.append(caption);
      const input=el(kind==='select'?'select':'input');
      input.dataset.option=key;buttons.set(key,input);
      if(kind==='select')for(const [value,text] of options){const option=el('option','',text);option.value=value;input.append(option);}
      else input.type=kind;
      const describe=()=>{
        if(kind!=='range'||!options)return;
        const value=key==='fov'?read(key)+'°':key==='lookDeadZone'?read(key)+' px':Math.round(read(key)*100)+'%';
        caption.textContent=label+' · '+value;input.setAttribute('aria-valuetext',value);
      };
      if(kind==='range'){
        [input.min,input.max,input.step]=options||[0,1,.01];
        input.setAttribute('aria-label',label);describe();
      }
      input.addEventListener(kind==='range'?'input':'change',()=>{
        change(key,kind==='checkbox'?input.checked:kind==='range'?Number(input.value):input.value);
        describe();refresh();
        if(settings.sound)audio.unlock();
        applySettings();
      });
      row.append(input);form.append(row);
      if(key==='quality')form.append(summary);
    }
    refresh();
    open('settings','Settings','Astra',[form,optionsList([['Done','',returnDialog]])],
      !(mode==='play'&&arena?.dead));
    screenLabel();
  }
  function chronicle(){
    const {seen,endings}=profile.lifetime;
    const content=[el('p','','Replay starts at chapter entry. Continue and campaign statistics stay separate.')];
    if(endings.length)content.push(el('p','',`Endings discovered · ${endings.join(' / ')}`));
    const rows=chapters.map(([label,chapter,art,id],index)=>{
      const snapshot=seen[index];
      return [`${label} · ${chapter}`,snapshot?'Replay from the beginning.':'Unlock by playing story mode.',
        ()=>{
          if(!snapshot||overlays!=='chronicle')return;
          progress=AstraSave.campaign();
          progress.choices=entryFlags(index,snapshot);
          replay=true;$('replay-label').hidden=false;
          storyId=null;audio.unlock();next(id);
        },!snapshot];
    });
    content.push(optionsList(rows));
    if(mode==='end')content.push(optionsList([['Main menu','',title]]));
    open('chronicle','Chronicle','The Lantern Strait',content);
  }
  function showChoice(node) {
    const token=transition;
    const rows=node.options.map(opt=>{
      const unmet=opt.requires?.filter(key=>progress.choices[key]!==true)||[];
      const reason=unmet.length?`Requires ${unmet.map(key=>key==='crews'?'the rescued crews':'Tomoe’s public testimony').join(' and ')}.`:opt.hint;
      return [opt.label,reason,()=>{
        if(token!==transition||!available(opt,progress.choices))return;
        next(opt.next,{flag:opt.flag});
      },!available(opt,progress.choices)];
    });
    if(replay)rows.push(exitOption());
    open('choice',node.title,chapters[node.chapter][0],[el('p','',node.intro),optionsList(rows)],false);
  }
  function showQuiz(node) {
    const token=transition;
    const feedback=el('p','');
    feedback.setAttribute('role','status');
    const rows=node.names.map(name=>[name,'',()=>{
      if(token!==transition)return;
      if(name===node.answer){next(node.next);audio.fx('collect');named(node.id||Object.keys(nodes).find(id=>nodes[id]===node));}
      else feedback.textContent=({
        Kavi:'Kavi (Cricket) bartered for a mango.',
        Fumi:'Fumi (Auntie Pickle) brought her own jar.',
        Emi:'Emi, who wore a shell clip, sat by the window.'
      })[name];
    }]);
    if(replay)rows.push(exitOption());
    // The illustrated route can still be played if either optional market script is absent.
    const ledger=el('details','');
    ledger.append(el('summary','','Consult the cook’s ledger'),el('p','','07 · Kavi   /   19 · Fumi   /   36 · Emi'));
    open('quiz',node.title,'Match the meal token',[el('p','',node.intro),ledger,optionsList(rows),feedback],false);
  }
  $('close-modal').addEventListener('click',returnDialog);
  $('pause').addEventListener('click',pause);
  $('dialogue-next').addEventListener('click',advance);
  $('skip').addEventListener('click',()=>{if(mode==='scene')next(nodes[storyId].next);});
  function skipPort(){
    if(mode==='play'&&(arena?.port||arena?.market?.beat||arena?.tide?.beat)&&!modal.open){
      controlsMap.press('skipButton','skip',controlsMap.device,performance.now());
      controlsMap.release('skipButton',performance.now());
    }
  }
  $('port-skip').addEventListener('click',skipPort);
  function inventoryLine(run){
    const gear=inventory(run.cursor,run.choices);
    if(!gear)return '';
    const weapon={sword:'Katana',ring:'Brass ring',naginata:'Naginata'}[gear.kit];
    return [gear.hero,weapon,gear.bow&&'Bow',gear.tokens&&gear.tokens+' tokens',
      gear.ledger&&'Ledger',gear.seal&&'Seal',gear.gateKey&&'Gate key',
      gear.gateOrder&&'Gate order',gear.confession&&'Signed confession',
      gear.roll&&'Corrected roll',gear.astra&&'Astra · one vow arrow'].filter(Boolean).join(' · ');
  }
  function resume(run){
    audio.unlock();
    progress=profile.campaign=run;
    next(run.cursor||'opening');
  }
  $('play').addEventListener('click',()=>{
    if(mode!=='title'||modal.open)return;
    const disk=saves.saved()?.campaign;
    if(unsaved&&disk?.cursor&&!AstraSave.same(disk,profile.campaign)){
      open('resume','Which checkpoint?','Continue',[
        el('p','','Continuing the saved game discards the unsaved run in this tab.'),
        optionsList([
          ['Resume this session',describe(profile.campaign),()=>resume(profile.campaign)],
          ['Continue saved game',describe(disk),()=>resume(disk)],
          ['Cancel','',closeDialog]
        ])
      ]);
    }else resume(profile.campaign);
  });
  $('new-story').addEventListener('click',()=>{
    open('new','Begin again?','New story',[
      el('p','','This replaces Continue and resets campaign choices and statistics. Unlocked chapters, endings and settings stay with you.'),
      optionsList([['Cancel','',closeDialog],['Replace campaign','Start at the prologue.',()=>{
        if(overlays==='new')resume(AstraSave.campaign());
      }]])
    ]);
  });
  function exportSave(){
    const file=new Blob([saves.exportText(documentState())],{type:'application/json'});
    const link=el('a');
    link.download='Astra-save.json';link.href=URL.createObjectURL(file);
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function confirmImport(data,backup){
    const label=el('label','setting'),prefs=el('input');
    prefs.type='checkbox';
    label.append(el('span','','Also replace my settings and bindings'),prefs);
    open('replace',backup?'Restore backup?':'Import campaign?','Replace Continue',[
      el('p','',describe(data.campaign)),el('p','inventory',inventoryLine(data.campaign)),
      el('p','','The current campaign, including unsaved progress, will be replaced. Discovered chapters and endings stay unlocked.'),
      label,optionsList([['Cancel','',()=>saveMenu()],['Replace campaign','Reopen the game with this checkpoint.',()=>{
        if(overlays!=='replace')return;
        const merged={...data,lifetime:{
          seen:{...profile.lifetime.seen,...data.lifetime.seen},
          endings:[...new Set([...profile.lifetime.endings,...data.lifetime.endings])]
        },settings:prefs.checked?data.settings:documentState().settings};
        if(!saves.commit(merged)){
          showStorageState();saveMenu('Replacement failed. Your campaign is unchanged.');return;
        }
        location.reload();
      }]])
    ]);
  }
  function saveMenu(message=''){
    const run=profile.campaign,previous=saves.previous();
    const input=el('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
    input.onchange=async()=>{
      const file=input.files[0];
      if(!file)return;
      try{
        if(file.size>1024*1024)throw Error('Too large');
        const data=saves.parseImport(await file.text());
        if(input.isConnected&&overlays==='saves')confirmImport(data,false);
      }catch{
        if(input.isConnected&&overlays==='saves')saveMenu('Invalid or incompatible save. No changes made.');
      }
    };
    const rows=[
      ['Export save','Download this session, unlocks and settings as JSON.',exportSave],
      ['Import save','Choose a JSON file to review before replacing Continue.',()=>input.click()],
      ['Restore backup',previous?describe(previous.campaign):'No earlier checkpoint on this device.',
        ()=>confirmImport(previous,true),!previous]
    ];
    if(unsaved||saves.warning){
      rows.unshift(['Retry saving','Write this session to browser storage.',()=>{
        saveMenu(save()?'Saved on this device.':'Storage is still unavailable.');
      }]);
    }
    const status=el('p','save-feedback',message);status.setAttribute('role','status');
    open('saves','Saves','Local to this browser',[
      el('p','',(unsaved?'In this tab · ':'')+describe(run)),
      el('p','inventory',inventoryLine(run)),status,input,optionsList(rows)
    ]);
  }
  document.querySelectorAll('[data-open]').forEach(button=>button.addEventListener('click',()=>({
    controls,settings:settingsMenu,chronicle,saves:()=>saveMenu()
  })[button.dataset.open]()));
  document.querySelectorAll('.sound-toggle').forEach(button=>button.addEventListener('click',()=>{
    settings.sound=!settings.sound;
    if(settings.sound)audio.unlock();
    applySettings();
  }));
  function screenLabel(){
    const on=!!document.fullscreenElement,b=$('toggle-screen');
    if(b)b.textContent=on?'Exit fullscreen':'Fullscreen';
    const icon=document.querySelector('.fullscreen');
    icon.title=on?'Exit full screen':'Full screen';
    icon.setAttribute('aria-pressed',String(on));
  }
  async function toggleScreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      screenLabel();
    }catch{
      const msg='Fullscreen unavailable here. Open the game in a new tab.';
      if(modal.open)$('toggle-screen').textContent='Fullscreen unavailable';
      else toast(msg,3600);
    }
  }
  document.addEventListener('fullscreenchange',screenLabel);
  document.querySelector('.fullscreen').addEventListener('click',toggleScreen);
  const canvas=$('arena');
  let lockRefused=0,asking=false,letGo=false;
  let drag=null,padAllowed=true,graphicsLost=false,graphicsWait=0;
  function resetControls(){
    releaseMouse();controlsMap.clear();arena?.resetKeys();
    document.querySelectorAll('[data-action].pressed').forEach(b=>b.classList.remove('pressed'));
  }
  function lostFocus(){
    resetControls();
    if(binding)finishBind();
    if((mode==='play'||mode==='scene')&&!modal.open)pause();
  }
  window.addEventListener('blur',lostFocus);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    graphicsLost=true;
    AstraMemory.note('graphics lost',{part:storyId,stage:arena?.world.stage,graphics:arena?.world.quality,
      reason:event.statusMessage||'',...AstraMemory.describe(arena?.world.renderer)});
    lostFocus();
    toast('Graphics interrupted · Game paused',5000);
    clearTimeout(graphicsWait);
    graphicsWait=setTimeout(()=>{
      if(!graphicsLost)return;
      AstraMemory.note('graphics did not return',{part:storyId});
      open('graphics','Graphics stopped','Your checkpoint is saved',[
        el('p','','The browser has not restarted the 3D picture. Reload to continue from your last checkpoint. If this repeats, choose a lower Graphics setting.'),
        optionsList([['Reload','',()=>location.reload()]])
      ],false);
    },9000);
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    graphicsLost=false;clearTimeout(graphicsWait);
    AstraMemory.note('graphics restored',{part:storyId});
    if(overlays==='graphics'){modal.close();pause();}
    toast('Graphics restored · Resume when ready',3200);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)lostFocus();});
  window.addEventListener('gamepaddisconnected',e=>controlsMap.disconnect(e.gamepad.index));
  function pollPad(now,dt){
    if(!padAllowed||!navigator.getGamepads)return;
    let pads;
    try{pads=navigator.getGamepads();}catch{padAllowed=false;return;}
    controlsMap.poll(now,dt,pads);
  }
  function items(){
    const scope=modal.open?modal:mode==='title'?$('title-screen'):$('cinematic');
    return Array.from(scope.querySelectorAll('button:enabled,input:enabled,select:enabled,a[href]'))
      .filter(el=>el.getClientRects().length);
  }
  function selectItem(step=0){
    const list=items();
    if(!list.length)return;
    const index=list.indexOf(document.activeElement);
    const target=index<0?(mode==='title'&&!modal.open?$('play'):list[0]):list[(index+step+list.length)%list.length];
    target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
    return target;
  }
  function menuButton(i){
    if(binding){
      if(binding.type==='pad')finishBind(i);
      else if(i===1)finishBind();
      return true;
    }
    if(!modal.open&&mode==='play'&&i!==9)return false;
    if(i===9&&!modal.open){pause();return true;}
    if(!modal.open&&mode==='loading')return true;
    if(modal.open&&(i===1||i===9)){
      if(!$('close-modal').hidden||overlays==='settings')returnDialog();
      return true;
    }
    if(mode==='scene'&&!modal.open){
      if(i===0)advance();else if(i===8)$('skip').click();
      return true;
    }
    if(i===0){
      const target=selectItem();
      if(target?.tagName==='SELECT'||target?.type==='range')adjust(target,1);
      else target?.click();
    }
    if([12,13,18,19].includes(i))selectItem(i===12||i===18?-1:1);
    if([14,15,16,17].includes(i)){
      const dir=i===14||i===16?-1:1,target=selectItem();
      if(target?.tagName==='SELECT'||target?.type==='range')adjust(target,dir);
      else selectItem(dir);
    }
    return true;
  }
  function adjust(target,dir){
    if(target.tagName==='SELECT'){
      target.selectedIndex=(target.selectedIndex+dir+target.length)%target.length;
      target.dispatchEvent(new Event('change'));
    }else{
      target.stepUp(dir*(Number(target.step)===.01?5:1));
      target.dispatchEvent(new Event('input'));
    }
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(binding){
      e.preventDefault();
      if(!e.repeat&&e.code==='Escape')finishBind();
      else if(!e.repeat&&e.code==='Delete'&&binding.type==='mouse')finishBind(null);
      else if(!e.repeat&&binding.type==='keys')finishBind(e.code);
      return;
    }
    if(!e.repeat)controlsMap.useDevice('keys');
    if(e.code==='Escape'){
      e.preventDefault();if(e.repeat)return;
      if(mode==='loading'){title();return;}
      if(document.pointerLockElement===canvas){releaseMouse();return;}
      if(modal.open){if(!$('close-modal').hidden||overlays==='settings')returnDialog();}
      else pause();
      return;
    }
    if(modal.open)return;
    if(mode==='scene'&&(e.code==='Enter'||e.code==='Space')){
      if(e.target===$('pause')||e.target===$('skip')||e.target===$('scene-art'))return;
      e.preventDefault();if(!e.repeat)advance();return;
    }
    if(mode==='title'&&e.code==='Enter'&&e.target===document.body){e.preventDefault();if(!e.repeat)$('play').click();return;}
    if(mode!=='play')return;
    if((e.code==='Enter'||e.code==='Space')&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
    if(development&&['KeyG','KeyT'].includes(e.code)){
      if(!e.repeat){arena.queueInput(e.code,true);arena.queueInput(e.code,false);}
      return;
    }
    const action=controlsMap.key(e.code);
    if(!action)return;
    e.preventDefault();
    if(!e.repeat)controlsMap.press('k'+e.code,action,'keys',e.timeStamp);
  });
  window.addEventListener('keyup',e=>controlsMap.release('k'+e.code,e.timeStamp));
  // Mouse look. The browser only gives up the pointer after a click, and takes it
  // back on Escape, which also pauses. A browser that refuses keeps drag-to-look.
  const captured=()=>document.pointerLockElement===canvas;
  function grabMouse(clicked=false){
    if(!controlsMap.action||settings.touch||lockRefused>1||mode!=='play'||modal.open||captured()||
      !clicked&&controlsMap.device!=='keys')return;
    if(!canvas.requestPointerLock){lockRefused=2;return;}
    asking=clicked;
    try{canvas.requestPointerLock()?.catch?.(()=>{});}catch{refused();}
  }
  function refused(){
    if(!controlsMap.action){unavailable();return;}
    if(!asking){toast('Click to look with the mouse',2400);return;}
    asking=false;
    if(++lockRefused>1)toast('Mouse look is blocked here · Hold a mouse button and drag to look',3600);
  }
  function releaseMouse(){
    drag=null;
    if(captured()){letGo=true;document.exitPointerLock();}
    arena?.resetLook();
  }
  function unavailable(){toast('Mouse capture unavailable · Hold the right button to look');}
  async function toggleMouse(){
    if(document.pointerLockElement===canvas){releaseMouse();return;}
    if(!canvas.requestPointerLock){unavailable();return;}
    try{await canvas.requestPointerLock();}catch{unavailable();}
  }
  document.addEventListener('pointerlockerror',refused);
  document.addEventListener('pointerlockchange',()=>{
    drag=null;arena?.resetLook();
    const ours=letGo;letGo=false;
    if(captured())lockRefused=0;
    if(mode!=='play'||modal.open){releaseMouse();return;}
    if(controlsMap.action){if(!captured()&&!ours)pause();return;}
    toast(document.pointerLockElement===canvas?'Mouse captured · Esc to release':'Mouse released · Right drag to look',1800);
  });
  document.addEventListener('mousemove',e=>{
    if(!captured())return;
    // Drivers sometimes report one huge jump. Raw movement also needs a calmer scale.
    const k=controlsMap.action?.42:1,step=n=>Math.max(-260,Math.min(260,n))*k;
    controlsMap.look(step(e.movementX),step(e.movementY),'keys',e.timeStamp);
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('button')&&!e.target.closest('[data-action]')){
      audio.unlock();audio.fx('ui');
    }
  },true);
  document.addEventListener('pointerdown',e=>{
    if(binding?.type==='mouse'&&e.pointerType==='mouse'){
      e.preventDefault();e.stopPropagation();finishBind(e.button);return;
    }
    controlsMap.useDevice(e.pointerType==='mouse'?'keys':'touch');
  },true);
  modal.addEventListener('contextmenu',e=>{if(overlays==='bindings')e.preventDefault();});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  // Mouse uses button edges, since a second pressed button has no pointerdown.
  canvas.addEventListener('mousedown',e=>{
    if(mode!=='play'||modal.open||e.sourceCapabilities?.firesTouchEvents)return;
    if(controlsMap.action&&!captured()&&lockRefused<2&&!settings.touch){
      // The click that captures the pointer is not also a sword stroke.
      e.preventDefault();grabMouse(true);return;
    }
    const action=controlsMap.owner('mouse',e.button);
    if(action){e.preventDefault();controlsMap.press('m'+e.button,action,'keys',e.timeStamp);}
  });
  window.addEventListener('mouseup',e=>controlsMap.release('m'+e.button,e.timeStamp));
  canvas.addEventListener('pointerdown',e=>{
    if(mode!=='play'||modal.open)return;
    if(e.pointerType!=='mouse')e.preventDefault();
    if((e.pointerType!=='mouse'||e.button===2||controlsMap.action&&lockRefused>1)&&!captured()){
      arena.resetLook();drag={id:e.pointerId,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    controlsMap.look(e.clientX-drag.x,e.clientY-drag.y,e.pointerType==='mouse'?'keys':'touch',e.timeStamp);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{
    if(drag?.id===e.pointerId){drag=null;arena.resetLook();}
  });
  document.querySelectorAll('[data-action]').forEach(button=>{
    button.addEventListener('pointerdown',e=>{
      if(mode!=='play'||modal.open)return;
      e.preventDefault();button.setPointerCapture(e.pointerId);
      button.classList.add('pressed');
      controlsMap.press('p'+e.pointerId,button.dataset.action,'touch',e.timeStamp);
    });
    const release=e=>{
      controlsMap.release('p'+e.pointerId,e.timeStamp,e.type!=='pointerup');
      if(!controlsMap.held(button.dataset.action))button.classList.remove('pressed');
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,release);
    button.addEventListener('click',e=>{
      if(e.detail!==0)return;
      controlsMap.press('accessible',button.dataset.action,'touch',e.timeStamp);
      controlsMap.release('accessible',e.timeStamp);
    });
  });

  const embers=$('embers');
  const ctx=embers.getContext('2d');
  const flecks=Array.from({length:64},()=>[Math.random(),Math.random(),Math.random(),Math.random()]);
  function menuFrame(time){
    if(settings.motion)return;
    const w=embers.clientWidth,h=embers.clientHeight;
    if(embers.width!==w||embers.height!==h){embers.width=w;embers.height=h;}
    ctx.clearRect(0,0,w,h);
    for(const [x,y,k,d] of flecks){
      const s=(y+time*(.008+k*.013))%1;
      const sx=(x+time*(.003+d*.002))%1;
      ctx.globalAlpha=Math.max(0,Math.min(.72,k*.5+Math.sin(time*1.4+d*32)*.25));
      ctx.fillStyle=d>.46?'#e1ac73':'#ff6a56';
      ctx.save();ctx.translate(sx*w,(1-s)*h);ctx.rotate(1.1+k*time*.53);ctx.fillRect(0,0,1+k*4,1+k*1.35);ctx.restore();
    }
    ctx.globalAlpha=1;
  }
  let last=performance.now(),sceneDue=0,sceneLast=0;
  function loop(now){
    const dt=Math.max(0,(now-last)/1000);last=Math.max(last,now);
    if(!document.hidden){
      if(now>=musicDue||audio.music?.waiting.length){
        musicDue=now+110;
        const words=audio.score({mode,id:storyId,node:nodes[storyId],arena});
        if(words&&settings.captions&&mode!=='title'&&$('sound-line').hidden)soundLine(words,2200);
      }
      pollPad(now,dt);
      controlsMap.keyboardLook(now,dt);
      if(mode==='title'||mode==='scene'){
        const rate=settings.display?.fps||0,period=rate?1000/rate:0;
        if(!rate||now>=sceneDue-.45||sceneDue-now>period){
          const elapsed=sceneLast?Math.min(.08,(now-sceneLast)/1000):dt;
          sceneDue=(sceneDue&&Math.abs(now-sceneDue)<period?sceneDue:now)+period;sceneLast=now;
          if(mode==='title')menuFrame(now/1000);
          else if(!graphicsLost&&!modal.open)renderPerformance(elapsed);
        }
      }else sceneLast=sceneDue=0;
      if(mode==='play'&&!graphicsLost){
        arena?.tick(dt,false,now);
        if(mode==='play'&&!modal.open)controlsMap.sync(arena);
      }
    }
    requestAnimationFrame(loop);
  }
  const interrupted=AstraMemory.interrupted(); // Read before title() clears it.
  applySettings(false);title();$('boot')?.remove();requestAnimationFrame(loop);
  if(interrupted&&$('save-caption').textContent)$('save-caption').textContent='The last session ended early. '+$('save-caption').textContent;
})();
