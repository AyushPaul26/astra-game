'use strict';
// Lists optional files dropped into assets/ and makes a script copy of each for double-click play.
// Usage: node dev/pack-assets.cjs [game root]
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),assets=path.join(root,'assets');
const kinds={hdri:['hdri',/\.hdr$/i],models:['models/characters',/\.glb$/i],music:['audio/music',/\.(ogg|mp3)$/i]};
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
fs.writeFileSync(path.join(assets,'drop-in.js'),'// Written by dev/pack-assets.cjs. Lists the optional files found in assets/.\nwindow.AstraDropIn='+JSON.stringify(listed)+';\n');
console.log(count?count+' optional file(s) listed':'No optional files found. The built-in versions stay in use.');
for(const [kind,items] of Object.entries(listed))for(const [name,place] of Object.entries(items))console.log(' ',kind,name,'<-',place);
