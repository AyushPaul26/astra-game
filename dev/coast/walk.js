// Edges before 60 Hz simulation ticks. Two right-drag equivalents trace the two bends.
(()=>{
  const edges=[];
  const hold=(code,from,to)=>edges.push([from,code,true],[to,code,false]);
  function pan(from,to,yaw,pitch=0){
    function smooth(t){return t*t*(3-2*t);}
    for(let t=from;t<to;t++){
      const f=smooth((t-from+1)/(to-from))-smooth((t-from)/(to-from));
      edges.push([t,'look',[-yaw*f/.006,pitch*f/.0047]]);
    }
  }
  hold('KeyZ',0,1100);
  hold('KeyW',0,466);
  pan(482,535,-Math.PI/2,.036);
  hold('KeyW',544,772);
  pan(789,845,Math.PI/2,-.099);
  hold('KeyW',856,1090);
  pan(1095,1153,-.072,.16);
  hold('KeyE',1174,1176);
  globalThis.shoreWalk=edges.sort((a,b)=>a[0]-b[0]);
})();
