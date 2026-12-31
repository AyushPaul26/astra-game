// Only included in a new, isolated copy made by trial.py. No network or real save keys.
(()=>{
  const key='astra-gate-trial-round';
  const first=JSON.parse(sessionStorage.getItem(key)||'null');
  localStorage.setItem('astra-gate-trial-save',JSON.stringify({cursor:'gateFight'}));
  localStorage.setItem('astra-gate-trial-settings',JSON.stringify({motion:true,threatRings:false,combatHints:false,
    difficulty:'standard',quality:'high',sound:true,combatSeed:90741,touch:false}));
  document.addEventListener('DOMContentLoaded',()=>{
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(36rem,92vw);padding:2rem;background:#0e1c23;color:#ffecd2;border:1px solid #a87a4a;margin:auto';
    document.body.appendChild(dialog);
    for(const name of ['keydown','keyup'])dialog.addEventListener(name,e=>e.stopPropagation());
    dialog.addEventListener('cancel',e=>e.preventDefault());
    function screen(title,body,button,callback,question=false){
      dialog.innerHTML='<small style="color:#edb271;letter-spacing:.15em">ASTRA &nbsp; / &nbsp; FIRST PLAY</small>'+
        '<h2 style="font:2rem Georgia;margin:.6rem 0"></h2><p style="line-height:1.6;white-space:pre-wrap"></p>'+
        '<textarea aria-label="Playtest observations" rows="4" style="width:100%;padding:.6rem;margin:1rem 0;color:#132633;background:#fff3d9"></textarea>'+
        '<button style="display:block;padding:.55rem 1rem;background:#973d29;color:#fff4d5;margin-top:1rem"></button>';
      dialog.querySelector('h2').textContent=title;dialog.querySelector('p').textContent=body;
      const area=dialog.querySelector('textarea'),go=dialog.querySelector('button');
      area.hidden=!question;
      go.textContent=button;
      go.onclick=()=>{
        if(question&&!area.value.trim()){area.focus();return;}
        dialog.close();callback(area.value.trim());
      };
      dialog.showModal();
    }
    let running=false,finished=false;
    const events=[];
    const proto=AstraArena.prototype,enter=proto.enter;
    proto.enter=function(...args){
      const result=enter.apply(this,args);
      if(!this.port||running)return result;
      running=true;
      const finish=()=>{
        if(finished)return;
        finished=true;this.paused=true;
        screen(first?'Second attempt':'What happened?',first?
          'What did you try this time? What happened, and what would you do next?':
          'Describe the hit in your own words. What did you notice before it landed? What will you try differently?',
          first?'Review both attempts':'Save and retry',response=>{
            const result={response,events};
            if(!first){sessionStorage.setItem(key,JSON.stringify(result));location.reload();return;}
            sessionStorage.removeItem(key);
            const text=JSON.stringify({first,second:result},null,2);
            screen('Observations',first.response+'\n\n'+response+'\n\nSave your notes locally and pass them to the reviewer if you wish. Nothing is sent automatically.',
              'Save notes',()=>{
                const link=document.createElement('a');
                link.download='Astra-first-play.json';link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
                link.click();this.paused=false;
              });
          },true);
      };
      this.hooks.combat=e=>{
        if(finished)return;
        if(['wind','commit','deflect','block','arc','rush','arrow','contact','punish','recover','breakBrace'].includes(e.kind))
          events.push({tick:e.step,kind:e.kind,who:e.who,action:e.action,direction:e.direction});
        const hit=['arc','rush','arrow'].includes(e.kind);
        if(hit||first&&['deflect','block','breakBrace','recover'].includes(e.kind))
          setTimeout(finish,500);
      };
      return result;
    };
    screen(first?'Try another response':'The red gate',first?
      'The same encounter will start again. Try the response you described.':
      'Play normally. After a hit the game will pause for your observations. You can try again immediately.\n\nWASD moves. Right-drag looks. J and K attack, Q guards, Shift dodges and L draws the bow. Release L to shoot.\n\nYour normal save stays separate.',
      first?'Try again':'Begin',()=>document.getElementById('play').click());
  });
})();
