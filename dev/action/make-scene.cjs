'use strict';
// Never overwrite a revised scene. Each invocation has its own output folder.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),source=path.join(root,'art/source');
const dir=path.join(root,'tmp/action-runs');
fs.mkdirSync(dir,{recursive:true});
const out=fs.mkdtempSync(path.join(dir,'blender-'));
console.log(out);
const file=name=>path.join(out,name);
const dcc=process.env.BLENDER||'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
require('../../assets/animations/arun-study.js');
fs.writeFileSync(file('study.json'),JSON.stringify(ArunStudy));
execFileSync(dcc,['-b','--factory-startup',path.join(source,'strait/Strait.blend'),'-t','3','--python-exit-code','1',
  '-P',path.join(source,'motion/studies.py'),'--',file('study.json'),file('Arun-keys.blend'),file('reopen.json')],
  {cwd:root,stdio:'inherit',windowsHide:true});
