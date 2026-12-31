'use strict';
// Bundles Three.js for offline use. Usage: node dev/vendor/build.cjs <folder with node_modules/three and esbuild>
const path=require('node:path'),root=path.resolve(process.argv[2]||'.');
const es=require(path.join(root,'node_modules/esbuild')),out=path.resolve(__dirname,'../../engine/vendor');
const base={bundle:true,minify:true,format:'iife',target:['chrome100','firefox100','safari15'],legalComments:'inline',charset:'utf8',
  nodePaths:[path.join(root,'node_modules')],logLevel:'error'};
es.buildSync({...base,entryPoints:[path.join(__dirname,'entry.mjs')],outfile:path.join(out,'three.min.js')});
// The model tools share the page's THREE instead of carrying a second copy.
const shared={name:'page-three',setup(b){
  b.onResolve({filter:/^three$/},()=>({path:'three',namespace:'page'}));
  b.onLoad({filter:/.*/,namespace:'page'},()=>({contents:'module.exports=globalThis.THREE;',loader:'js'}));
}};
es.build({...base,entryPoints:[path.join(__dirname,'tools.mjs')],outfile:path.join(out,'three-actors.min.js'),plugins:[shared]})
  .then(()=>console.log('Built three.min.js and three-actors.min.js'));
