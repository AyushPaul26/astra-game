// Physical controls end here. Arena keeps its canonical codes for saved input tapes.
(() => {
  'use strict';
  const buttons=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','D-up','D-down','D-left','D-right'];
  const mouse=['Left click','Middle click','Right click','Mouse 4','Mouse 5'];
  const clicks=['LMB','MMB','RMB','M4','M5'];
  const rows=[
    ['forward','Move forward','KeyW'],['left','Move left','KeyA'],['back','Move back','KeyS'],['right','Move right','KeyD'],
    ['walk','Walk','KeyZ',10],['strike','Strike / ring','KeyJ',2,0],['heavy','Heavy','KeyK',3],
    ['guard','Guard / deflect','KeyQ',4],['bow','Draw / release','KeyL',6],['dodge','Dodge / smoke','ShiftLeft',1],
    ['jump','Jump','Space',5],['use','Use / answer','KeyE',0],['lock','Lock','KeyF',11,1],
    ['cycle','Change target','KeyX',7],['shoulder','Swap shoulder','KeyC',14],['astra','Bell Resonance','KeyR',12],
    ['skip','Skip dialogue','KeyN',8],['capture','Capture mouse','KeyM'],
    ['lookLeft','Look left','BracketLeft'],['lookRight','Look right','BracketRight'],
    ['lookUp','Look up','Equal'],['lookDown','Look down','Minus']
  ];
  // Two ready-made layouts. Classic is the original keyboard-only map, listed above.
  // Action adds mouse look. It only changes physical keys, never the codes below.
  const presets={
    classic:{name:'Classic · Keyboard only',keys:{},mouse:{}},
    action:{name:'Action · Mouse and keyboard',
      keys:{heavy:'KeyE',use:'KeyF',lock:'KeyX',cycle:'Tab'},
      mouse:{bow:2,lock:1}}
  };
  const fixed={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'forward',ArrowDown:'back'};
  const stick=['left','right','forward','back'];
  const codes=Object.fromEntries(rows.map(([action,,code])=>[action,code]));
  const byKey=Object.fromEntries(rows.map(([action,,code])=>[keyName(code),action]));
  const labels=Object.fromEntries(rows.map(([action,label])=>[action,label.split(' /')[0]]));
  function keyName(key){
    return ({BracketLeft:'[',BracketRight:']',Equal:'=',Minus:'−',Semicolon:';',Backslash:'\\',Period:'.',Comma:',',Slash:'/',Quote:"'"})[key]||
      key.replace(/^Key|^Digit/,'').replace('ShiftLeft','Shift').replace('ShiftRight','R Shift');
  }
  const canBind=key=>/^(Key[A-Z]|Digit\d|ShiftLeft|ShiftRight|Space|Comma|Period|Slash|BracketLeft|BracketRight|Semicolon|Quote|Minus|Equal|Tab)$/.test(key);
  function defaults(scheme){
    const preset=presets[scheme]||presets.classic;
    const map={keys:{},pad:{},mouse:{}};
    for(const [action,,key,pad,click] of rows){
      map.keys[action]=key;
      if(pad!=null)map.pad[action]=pad;
      if(!stick.includes(action)&&!action.startsWith('look')&&action!=='capture')map.mouse[action]=click??null;
    }
    Object.assign(map.keys,preset.keys);Object.assign(map.mouse,preset.mouse);
    return map;
  }
  class Actions {
    constructor(settings,bridge){
      this.settings=settings;this.bridge=bridge;this.rows=rows;this.presets=presets;
      this.device=settings.touch?'touch':'keys';
      this.sources=new Map();this.latched=new Set();
      this.previous=new Set();this.index=null;this.arming=true;
      this.map=defaults(settings.scheme);
      // Only local label overrides persist for this tab. Movement and saved
      // bindings always use KeyboardEvent.code, including on layout changes.
      this.keycaps=new Map();
      if(bridge.changed)window.addEventListener?.('keydown',e=>{
        if(!e.isTrusted||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||
          e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)||
          !/^Key[A-Z]$/.test(e.code)||!/^\p{L}$/u.test(e.key))return;
        const cap=e.key.toUpperCase();
        if(cap===(this.keycaps.get(e.code)||keyName(e.code)))return;
        if(cap===keyName(e.code))this.keycaps.delete(e.code);
        else this.keycaps.set(e.code,cap);
        this.bridge.changed();
      },{capture:true,passive:true});
      for(const [type,set] of Object.entries(this.map)){
        const saved=settings.bindings?.[type];
        if(!saved)continue;
        const values=Object.keys(set).map(k=>Object.hasOwn(saved,k)?saved[k]:set[k]).filter(n=>type!=='mouse'||n!==null);
        if(new Set(values).size!==values.length||!values.every(n=>type==='keys'?canBind(n):
          Number.isInteger(n)&&(type==='pad'?n>=0&&n<16&&n!==9:this.clickable(n))))continue;
        for(const action in set)if(saved[action]!=null||type==='mouse'&&saved[action]===null)set[action]=saved[action];
      }
    }
    get action(){return this.settings.scheme==='action';}
    // The right button looks around in Classic. Mouse look frees it for the bow.
    clickable(n){return [0,1,3,4].includes(n)||n===2&&this.action;}
    use(scheme){
      this.settings.scheme=presets[scheme]?scheme:'classic';
      this.restore();
    }
    useDevice(device){
      if(device===this.device)return;
      this.device=device;this.bridge.changed();
    }
    owner(type,value){
      const map=this.map[type];
      return Object.keys(map).find(k=>map[k]===value);
    }
    key(key){
      return fixed[key]||this.owner('keys',key)||(key==='ShiftRight'&&this.map.keys.dodge==='ShiftLeft'?'dodge':null);
    }
    // Without a device this is the on-screen prompt for the controls in use.
    label(action,device){
      if(!device){
        device=this.device;
        const click=this.map.mouse[action];
        if(device==='keys'&&this.action&&click!=null)return clicks[click];
      }
      if(device==='touch')return action==='forward'?'↑':action==='use'?'Use':labels[action];
      if(device==='pad'){
        if(stick.includes(action))return 'Left stick';
        return buttons[this.map.pad[action]]||'—';
      }
      if(device==='mouse')return mouse[this.map.mouse[action]]||'—';
      const code=this.map.keys[action];
      return this.keycaps.get(code)||keyName(code);
    }
    prompt(text){
      if(!text)return '';
      let t=text.replace(/Right-drag|Drag to aim/g,s=>this.device==='pad'?'Right stick':this.device==='touch'?'Swipe':
        !this.action?s:s==='Right-drag'?'Move the mouse':'Move the mouse to aim');
      if(this.settings.bowToggle)t=t.replace('Hold L until Ready, then release','Tap L to draw and tap again at Ready')
        .replace(/Hold L/g,'Tap L').replace(/Release to pin/g,'Tap again to pin').replace(/Release when ready/g,'Tap again at Ready');
      if(this.settings.guardToggle)t=t.replace('Hold Q','Toggle Q');
      if(this.device==='touch'){
        t=t.replace(/\bR\s+Bell Resonance\b/g,'Resonate')
          .replace(/\bL\s+Draw and release\b/g,this.settings.bowToggle?'Bow · Tap again at Ready':'Bow · Draw and release');
      }
      return t.replace(/\b(Shift|Space|[WASDJLKQEXFRNCZ])\b/g,k=>this.label(byKey[k]));
    }
    bind(type,action,value){
      const set=this.map[type];
      if(!set||!(action in set))return 'Choose a listed action.';
      if(type==='keys'&&!canBind(value))return 'Choose a letter, digit, punctuation, Shift, Tab or Space.';
      if(type==='pad'&&(!Number.isInteger(value)||value<0||value>=16||value===9))return 'Menu is reserved for pause.';
      if(type==='mouse'&&value!==null&&!this.clickable(value))return 'Right drag is reserved for looking.';
      const conflict=value!=null&&this.owner(type,value);
      if(conflict&&conflict!==action)return this.rows.find(([id])=>id===conflict)[1]+' already uses this control. Choose another.';
      set[action]=value;this.settings.bindings=this.map;this.bridge.changed();return '';
    }
    restore(){this.settings.bindings=this.map=defaults(this.settings.scheme);this.bridge.changed();}
    send(action,down,cancelled,time){
      if(action.startsWith('look'))return;
      if(action==='capture'){if(down)this.bridge.capture();return;}
      this.bridge.edge(codes[action],down,cancelled,time);
    }
    // Keep ownership until the last physical control releases. A change of
    // prompt family alone never synthesizes a down edge or a bow release.
    press(source,action,device,time){
      if(!codes[action]||this.sources.has(source)||!this.bridge.playing())return;
      this.useDevice(device);
      const held=this.held(action);
      this.sources.set(source,action);
      if(held)return;
      const toggle=this.settings[action+'Toggle']&&['bow','guard','walk'].includes(action);
      if(toggle&&this.latched.has(action)){
        this.latched.delete(action);this.send(action,false,false,time);
      }else{
        if(toggle)this.latched.add(action);
        this.send(action,true,false,time);
      }
    }
    held(action){for(const a of this.sources.values())if(a===action)return true;return false;}
    keyboardLook(now,dt){
      const x=Number(this.held('lookRight'))-Number(this.held('lookLeft'));
      const y=Number(this.held('lookDown'))-Number(this.held('lookUp'));
      const speed=Math.min(.075,dt)*285;
      if(x||y)this.look(x*speed,y*speed*.58,'keys',now);
    }
    release(source,time,cancelled=false){
      const action=this.sources.get(source);
      if(!action)return;
      this.sources.delete(source);
      if(this.held(action))return;
      if(!cancelled&&this.settings[action+'Toggle'])return;
      this.latched.delete(action);this.send(action,false,cancelled,time);
    }
    sync(a){
      // A stun can cancel a latched action with no physical keyup forthcoming.
      for(const action of this.latched){
        if(action==='walk')continue;
        const code=codes[action];
        if(a.player?.action.kind===(action==='bow'?'draw':'guard')||a.combat?.buffer?.code===code||
          a.pending.some(e=>e.code===code))continue;
        this.latched.delete(action);
        if(a.keys.has(code))this.send(action,false,true,0);
      }
    }
    clear(){this.sources.clear();this.latched.clear();this.arming=true;}
    look(x,y,device,time){
      if(!this.bridge.playing()||!x&&!y)return;
      this.useDevice(device);
      this.bridge.look(x,this.settings.invertY?-y:y,time);
    }
    disconnect(index){
      if(this.index!==index)return;
      this.index=null;this.previous.clear();this.arming=true;
      this.bridge.lost();this.useDevice('keys');
    }
    poll(now,dt,pads){
      if(!pads)return;
      let pad=this.index!=null?pads[this.index]:null;
      if(!pad?.connected){
        if(this.index!=null)this.disconnect(this.index);
        pad=Array.from(pads).find(p=>p?.connected&&p.mapping==='standard');
        if(!pad)return;
        this.index=pad.index;this.arming=true;
      }
      const next=new Set(),axis=i=>pad.axes[i]||0;
      for(let i=0;i<16;i++)if(pad.buttons[i]?.pressed||pad.buttons[i]?.value>.55)next.add(i);
      const analog=[-axis(0),axis(0),-axis(1),axis(1)];
      analog.forEach((v,i)=>{if(v>(this.previous.has(i+16)?.28:.42))next.add(i+16);});
      const x=axis(2),y=axis(3),r=Math.hypot(x,y),dead=this.settings.padDeadZone;
      if(this.arming){
        if(!next.size&&r<=dead){this.arming=false;this.previous.clear();}
        return;
      }
      const was=this.previous;
      this.previous=next;
      // Presses first so two sources of the same action can hand over in one poll.
      for(const i of next)if(!was.has(i)){
        this.useDevice('pad');
        if(this.bridge.menuButton(i)||this.arming)break;
        this.press('pad'+i,i>=16?stick[i-16]:this.owner('pad',i),'pad',now);
      }
      for(const i of was)if(!next.has(i))this.release('pad'+i,now);
      if(!this.arming&&r>dead&&this.bridge.playing()){
        const speed=470*Math.min(.075,dt)*Math.pow((Math.min(r,1)-dead)/(1-dead),1.5)/r;
        this.look(x*speed,y*speed,'pad',now);
      }
    }
  }
  window.AstraActions=Actions;
})();
