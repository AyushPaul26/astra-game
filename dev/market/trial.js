// Included only in disposable first-visit copies. Never open campaign storage.
(()=>{
  'use strict';
  const memory=new Map();
  const prefix='astra-market-volunteer-';
  window.chapterTrial={
    getItem(k){try{return sessionStorage.getItem(prefix+k)??memory.get(k)??null;}catch{return memory.get(k)??null;}},
    setItem(k,value){try{sessionStorage.setItem(prefix+k,value);}catch{memory.set(k,value);}},
    removeItem(k){try{sessionStorage.removeItem(prefix+k);}catch{}memory.delete(k);}
  };
  const keys=AstraSave.keys,store=window.chapterTrial;
  if(!store.getItem(keys.primary))store.setItem(keys.story,JSON.stringify({
    cursor:'market',choices:{crews:true},seen:{3:{crews:true}},endings:[],record:{kills:0,parries:0,retries:0}
  }));
  window.addEventListener('DOMContentLoaded',()=>{
    const $=id=>document.getElementById(id);
    const current=JSON.parse(store.getItem(keys.primary)||'null')?.campaign?.cursor;
    if(current==='market')$('play').querySelector('span').textContent='Play Chapter III';
    $('save-caption').textContent='Chapter III · Separate practice session in this tab';
    const observer=new MutationObserver(()=>{
      if($('scene-title').textContent!==AstraStory.nodes.reckoning.title)return;
      observer.disconnect();
      const dialog=document.createElement('dialog');
      dialog.style.padding='1.65em';
      dialog.innerHTML='<h2>What do you remember?</h2><p>How would you explain what happened to someone who missed this chapter? Which details led you there?</p>'+
        '<label>Optional response<textarea rows="5" style="display:block;width:100%;font:inherit;padding:.65em;margin:.8em 0" maxlength="3200"></textarea></label>'+
        '<p>Leave out personal details. Your words stay here unless you save a local text file. Nothing is sent.</p>'+
        '<button type="button" class="option" disabled>Save my response on this device</button><form method="dialog"><button class="option">Continue without saving</button></form>';
      document.body.append(dialog);
      const answer=dialog.querySelector('textarea'),save=dialog.querySelector('button');
      answer.oninput=()=>save.disabled=!answer.value.trim();
      save.onclick=()=>{
        if(!answer.value.trim())return;
        const link=document.createElement('a');
        link.download='Astra-Chapter-III-observation.txt';
        link.href=URL.createObjectURL(new Blob([answer.value],{type:'text/plain'}));
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        dialog.close();
      };
      dialog.onclose=()=>dialog.remove();
      dialog.showModal();
    });
    observer.observe($('scene-title'),{childList:true,characterData:true,subtree:true});
  });
})();
