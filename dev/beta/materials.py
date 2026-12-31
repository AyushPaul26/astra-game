"""Attribute first-use shader links to draws. Data collection only, no gameplay overrides."""
import sys,json
from pathlib import Path
from graphics import sync_playwright,args
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'release'))
import pacing as profile
observe="""()=>{
    const A=AstraArena.prototype,enter=A.enter;
    window.drawLinks=[];
    A.enter=function(...args){
      const r=this.world.renderer;
      if(!r.__tracked){
        r.__tracked=true;
        const original=r.renderBufferDirect,gl=r.getContext(),link=gl.linkProgram;
        let current;
        gl.linkProgram=function(...params){
          const row={step:window.profile.step};
          if(current){
            const [c,s,g,m,o]=current;
            const hierarchy=[];
            for(let p=o;p;p=p.parent)hierarchy.push([p.type,p.name,p.position.toArray().map(q=>q.toFixed(2))]);
            Object.assign(row,{type:m.type,material:m.name,colour:m.color?.getHexString(),vertexColors:m.vertexColors,
                instanced:!!o.isInstancedMesh,geometry:g.type,vertices:g.attributes.position?.count,attributes:Object.keys(g.attributes),
                hierarchy,shadow:m.type==='MeshDepthMaterial',id:m.id,settings:[m.side,m.opacity,m.transparent,!!m.map,m.roughness,m.metalness]});
          }
          window.drawLinks.push(row);
          return link.apply(this,params);
        };
        r.renderBufferDirect=function(...params){const saved=current;current=params;try{return original.apply(this,params)}finally{current=saved}};
      }
      return enter.apply(this,args)
    };
}"""
def run(game,out):
    out.mkdir(parents=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=profile.GPU_ARGS)
        for level in ['burningPier','oniFight']:
            ctx,p,log=profile.page(b,game.resolve(),level,'performance')
            p.evaluate(observe)
            profile.sample(p,log,out,level,350)
            links=p.evaluate('drawLinks')
            (out/(level+'.json')).write_text(json.dumps(links,indent=1))
            print(level,[q for q in links if q['step']>0],flush=True)
            ctx.close()
        b.close()
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]))
