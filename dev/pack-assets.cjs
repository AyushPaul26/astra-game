'use strict';
// Lists optional files dropped into assets/ and makes a script copy of each for double-click play.
// Usage: node dev/pack-assets.cjs [game root]
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),assets=path.join(root,'assets');
const kinds={hdri:['hdri',/\.hdr$/i],models:['models/characters',/\.glb$/i],music:['audio/music',/\.(ogg|mp3)$/i],
  voice:['audio/voice',/\.(ogg|mp3)$/i]};
const listed={};let count=0;
for(const [kind,[folder,type]] of Object.entries(kinds)){
  listed[kind]={};
  const dir=path.join(assets,folder);
  if(!fs.existsSync(dir))continue;
  for(const file of fs.readdirSync(dir).sort()){
    const from=path.join(dir,file),copy=file.endsWith('.js')?file.slice(0,-3):null;
    // A script copy whose source is gone would keep an old file alive.
    if(copy&&type.test(copy)&&!fs.existsSync(path.join(dir,copy))){fs.unlinkSync(from);continue;}
    if(!type.test(file))continue;
    const place=folder+'/'+file;
    listed[kind][file.replace(/\.\w+$/,'')]=place;count++;
    fs.writeFileSync(from+'.js','(window.AstraDropInData??={})['+JSON.stringify(place)+']="'+fs.readFileSync(from).toString('base64')+'";\n');
  }
}
// Export durations and duplicate IDs only. No voice credentials or authoring data in the player.
const manifest=path.join(root,'dev/audio/manifest.json');
const index=path.join(assets,'drop-in.js');
if(fs.existsSync(manifest)){
  const timings=listed.voiceSeconds={};
  for(const {id,clip,duration} of JSON.parse(fs.readFileSync(manifest))){
    if(!listed.voice[clip])continue;
    listed.voice[id]=listed.voice[clip];timings[id]=duration;
  }
}else if(fs.existsSync(index)){
  // A player-only export has no dev/ folder. Keep the existing aliases when repacking it.
  const match=fs.readFileSync(index,'utf8').match(/window\.AstraDropIn=(\{.*\});/);
  const prior=match&&JSON.parse(match[1]);
  const files=new Set(Object.values(listed.voice));
  for(const [id,length] of Object.entries(prior?.voiceSeconds||{})){
    if(!files.has(prior.voice[id]))continue;
    listed.voice[id]=prior.voice[id];(listed.voiceSeconds??={})[id]=length;
  }
}
fs.writeFileSync(index,'// Written by dev/pack-assets.cjs. Lists the optional files found in assets/.\nwindow.AstraDropIn='+JSON.stringify(listed)+';\n');
console.log(count?count+' optional file(s) listed':'No optional files found. The built-in versions stay in use.');
for(const [kind,items] of Object.entries(listed))for(const [name,place] of Object.entries(items))console.log(' ',kind,name,'<-',place);
