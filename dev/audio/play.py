"""Play through the regular Action controls, driven by read-only scene observations.
No game ticks, actor transforms, health, progression or puzzle state are set here.
"""
from take import ROOT, run, T
import math,sys,traceback
from types import SimpleNamespace

OBSERVE="""([x,z])=>{
 const a=window.room,p=a?.player,q=p?.pos,r=a?.port,m=a?.market,h=a?.hall,s=a?.summit,
 db=JSON.parse(localStorage.getItem('astra-profile-02'));
 const aim=(v)=>Math.atan2(q.x-v.x,q.z-v.z);
 const dist=v=>Math.hypot(q.x-v.x,q.z-v.z);
 const point=v=>[v.x,v.z,v.y];
 const foe=e=>[e.type,dist(e.pos),aim(e.pos),e.mode,e.timer,e.hp,e.stagger,...point(e.pos)];
 const b=a?.active&&x!=null?a.world.space.steer(q,Astra3D.v(x,q.y,z)):null;
 const wave=a?.effects?.filter(e=>e.damage&&!e.used).map(e=>e.mesh.position.distanceTo(q)*e.time/e.radius-(e.time-e.ttl));
 return {id:db.campaign.cursor,live:a?.active&&!a.paused, menu:document.querySelector('dialog[open]')?.dataset.page,
    lock:!!document.pointerLockElement, t:a?.time,hp:p?.hp,act:p?.action.kind,combo:p?.combo,ready:!!a?.combat?.riposte,
    enemies:a?.active?a.foes.filter(e=>e.hp>0).map(foe).sort((u,v)=>u[1]-v[1]):[],
    marks:a?.active?a.markers.filter(v=>!v.done).map(v=>point(v.root.position)):[],
    x:q?.x,y:q?.y,z:q?.z,cam:a?.yaw,pt:a?.pitch,turn:b?aim(b):null,keys:window.moves,
    signal:r?.signalAt!=null,safe:r?.safe,spared:!!r?.spared,open:!!r?.opening,age:r?.age,
    knocks:r?.knocks,after:r?.after,look:r?.looked,water:r?.waterPrompt,clip:r?.clip,
    wave:r?.wave||a?.wave,stats:a?.stats,dead:a?.dead,st:a?.world?.stage,
    reading:mix.line?.id||'',line:document.querySelector('#line')?.textContent,
    scene:!document.querySelector('#dialogue').hidden,
    hall:h?.phase,cords:h?.cords,motion:h?.move,edge:h?.duration-h?.elapsed,
    passed:m?.state.passed,desk:m?.points,ring:!!m?.ring,place:m?.closeStation(),beat:!!(m?.beat||a?.tide?.beat),
    wind:wave,slams:s?.slams,nao:s?.safe,aim:!!a?.opening};
}"""
class Player:
    def __init__(self,p,r):
        self.p=p;self.r=r;self.held=set();self.x=960;self.y=540
        self.log=(r.folder/'route.txt').open('w',encoding='utf-8')
        self.last=0;self.status=None
    def mark(self,*msg):
        print(round(T()-self.r.t0,2),*msg,file=self.log,flush=True)
    def see(self,target=None):
        if T()>self.r.end-.45:raise TimeoutError('end of raw recording')
        s=SimpleNamespace(**self.p.evaluate(OBSERVE,target or [None,None]))
        status=(s.id,getattr(s,'wave',None),s.reading,getattr(s,'act',None),getattr(s,'hall',None),s.menu)
        if status!=self.status or T()>self.last+.8:
            self.status=status;self.last=T()
            self.mark(*status, *[round(getattr(s,k,0) or 0,2) for k in ['x','z','cam','hp']],getattr(s,'stats',None),
                [(e[0],round(e[1],2),e[3],e[5]) for e in s.enemies])
        if getattr(s,'dead',False):raise RuntimeError('defeat')
        return s
    def key(self,k,on=True):
        if (k in self.held)==on:return
        if k in ('left','right','middle'):
            (self.p.mouse.down if on else self.p.mouse.up)(button=k)
        else:(self.p.keyboard.down if on else self.p.keyboard.up)(k)
        (self.held.add if on else self.held.discard)(k)
    def tap(self,k):
        self.key(k);self.key(k,False)
    def clear(self):
        for k in list(self.held):self.key(k,False)
    def wait(self,t):
        self.p.wait_for_timeout(max(1,t*1000))
    def until(self,test,limit=10):
        end=T()+limit
        while T()<end:
            s=self.see()
            if test(s):return s
            self.wait(.045)
        raise RuntimeError('timed out '+str(self.status))
    def start(self,title=0):
        if title:self.wait(title)
        self.p.click('#play')
        self.wait(.14)
        s=self.until(lambda s:s.scene or s.live,12)
        if s.live:self.lock()
        return s
    def lock(self):
        self.wait(.12)
        if not self.p.evaluate('!!document.pointerLockElement'):
            self.p.mouse.click(960,540);self.wait(.15)
        if not self.p.evaluate('!!document.pointerLockElement'):
            self.p.bring_to_front()
            self.wait(.25)
            if not self.p.evaluate('!!document.pointerLockElement'):
                self.tap('m');self.wait(.18)
        assert self.p.evaluate('!!document.pointerLockElement'),'no pointer capture'
        self.x=960;self.y=540
    def aim(self,s,yaw,pitch=.24,rate=.09):
        delta=math.remainder(s.cam-yaw,math.tau)
        dx=round(max(-rate,min(rate,delta))/.00252)
        dy=round(max(-rate*.55,min(rate*.55,pitch-s.pt))/.001974)
        if abs(dx)>1 or abs(dy)>1:
            self.x+=dx;self.y+=dy
            self.p.mouse.move(self.x,self.y)
        return delta
    def face(self,x,z,pitch=.24,rate=.055,time=2.5):
        end=T()+time
        while T()<end:
            s=self.see()
            if not s.live:return
            if abs(self.aim(s,math.atan2(s.x-x,s.z-z),pitch,rate))<.024 and abs(s.pt-pitch)<.022:break
            self.wait(.016)
    def walk(self,x,z,r=.65,slow=False,steer=False,pitch=.24,limit=13):
        end=T()+limit
        self.key('z',slow)
        while T()<end:
            s=self.see([x,z] if steer else None)
            if not s.live:break
            d=math.hypot(x-s.x,z-s.z)
            if d<=r:break
            dy=self.aim(s,s.turn if steer else math.atan2(s.x-x,s.z-z),pitch,.059 if slow else .089)
            self.key('w',abs(dy)<.48)
            self.wait(.022)
        self.clear();self.wait(.19)
        self.mark('walk to',x,z,'reached',s.x,s.z)
        if s.live and d>r+.75:raise RuntimeError('walk failed')
    def story(self,stop=None,count=50,hold=.8):
        for _ in range(count):
            s=self.until(lambda s:s.scene or s.live or s.menu)
            if not s.scene or s.id==stop:return
            self.wait(.26)
            self.until(lambda q:not q.reading,20)
            self.wait(hold)
            self.tap('Enter');self.wait(.2)
    def option(self,text):
        self.p.get_by_text(text,exact=True).first.click(timeout=3500)
    def pan(self,yaw,pitch,seconds):
        s=self.see();a=s.cam;p=s.pt;delta=math.remainder(yaw-a,math.tau)
        start=T()
        while T()<start+seconds:
            s=self.see()
            if not s.live:return
            blend=.5-.5*math.cos(math.pi*min(1,(T()-start)/seconds))
            self.aim(s,a+delta*blend,p+(pitch-p)*blend,.052)
            self.wait(.014)
    def enter(self,name,limit=12):
        s=self.until(lambda s:s.id==name and s.live,limit)
        self.lock()
        return s
    def intro(self):
        self.start(title=20.22)
        self.story(count=5,hold=1.48)
        self.enter('moor')
        self.pan(-.39,.14,1.58)
        self.pan(.03,.26,1.52)
        self.walk(0,-3.45,1.57,pitch=.28)
        self.face(0,-3.45,.34)
        self.wait(.36);self.tap('left')
        self.until(lambda s:s.id=='cut' and s.scene)
        self.story(count=4,hold=1.34)
        self.wait(.55);self.until(lambda s:not s.reading)
    def quay(self):
        self.harbor(east=True)
    def harbor(self,east=False):
        self.start()
        self.pan(.34 if east else .25,.18,3.3 if east else 2.9)
        self.pan(1.12 if east else .82,.32,4.35 if east else 3.9)
        self.pan(.17 if east else .28,.21,3.35 if east else 2.65)
        self.walk(-6.6,9.25,.3,True,pitch=.19)
        self.pan(-.7,.195,2.6)
        self.pan(.04,.165,2.2)
        self.walk(-6.6,1.53,.25,True,pitch=.2)
        self.pan(-1.54,.28,2.33)
        if east:
            self.walk(7.68,1.64,.26,True,pitch=.246)
            self.pan(-.18,.157,3.37)
            self.walk(7.75,-6.43,.32,True,pitch=.199)
            self.pan(1.23,.20,3.45)
        else:
            self.walk(1,1.58,.21,True,pitch=.265)
            self.pan(.43,.185,2.51)
            self.pan(.06,.207,1.37)
        self.walk(1,-5.77,.21,True,pitch=.195)
        self.pan(.81,.18,3.6 if east else 2.3)
        self.pan(-.01,.23,2.28)
        self.until(lambda s:s.id=='lamp' and not s.reading)
        self.tap('f')
        self.until(lambda s:s.id=='bellRings',5)
        self.pan(.36,.2,4.65)
        self.pan(.05,.121,3.2)
        self.pan(.46,.21,5.98)
        self.pan(.08,.18,4.25)
        self.pan(0,.24,3.8)
        self.until(lambda s:s.id=='gateFight',6)
        self.fight(gate=True)
    def fight(self,gate=False,stairs=False,deliberate=True,limit=50):
        start=T();attack=0;nextHit=0;lastDeflect=0;nextCall=0;side=1
        while T()<start+limit:
            s=self.see()
            if not s.live or s.spared or (not gate and not s.enemies and s.wave>=(2 if stairs else 1)):break
            if gate and not s.signal and not s.safe and T()>nextCall and s.act=='idle' and not s.reading and T()>start+4.1 and (s.stats['parries'] or s.stats['kills']):
                self.tap('f');nextCall=T()+.5
            if not s.enemies:
                self.clear();self.wait(.055);continue
            hot=next((e for e in s.enemies if e[3] in ['wind','strike'] and e[0]!='archer' and e[1]<4.6),None)
            e=hot or s.enemies[0]
            kind,d,yaw,mode,timer,hp,stagger,x,z,y=e
            delta=math.remainder(s.cam-yaw,math.tau)
            going=d>(2.42 if stairs else 2.02)
            if going and gate and d>3.2 and not hot:
                yaw=self.see([x,z]).turn or yaw
            self.aim(s,yaw,.245 if going else .31,.108)
            imminent=hot and (mode=='strike' or timer<.18)
            self.key('q',bool(imminent))
            counter=s.ready and d<2.8 and not imminent
            circle=deliberate and attack<9 and not going and not counter and not hot and T()<nextHit+.55
            avoid=s.id=='rescueCrews' and (s.x< -1.52 or (s.z<7.58 and s.x<-.7))
            self.key('w',going and abs(delta)<.66 and not imminent and not avoid)
            self.key('a',circle and side==-1 and abs(delta)<.45)
            self.key('d',circle and side==1 and abs(delta)<.45)
            if counter and T()>lastDeflect+.25:
                self.tap('left');lastDeflect=T();nextHit=T()+.33;attack+=1;side=-side
            elif not going and not hot and abs(delta)<.9 and T()>nextHit and (not deliberate or attack>0 or T()>start+6.8):
                k='e' if attack%5==2 and s.act=='idle' else 'left'
                self.tap(k);attack+=1;nextHit=T()+(.95 if k=='e' else .36)
                if deliberate and attack%4==0:nextHit+=1.16;side=-side
            self.wait(.022)
        self.clear();self.mark('end fight',s.stats)
    def gate(self):
        s=self.start()
        self.until(lambda s:s.id=='gateFight',28)
        self.fight(gate=True)
        s=self.see();assert s.spared
        self.walk(2.45,-8.97,.52,steer=True)
        s=self.see()
        pitch=.24-math.atan2(3.59-s.y-1.15,math.hypot(3.52-s.x,-12.53-s.z))/1.35
        self.face(3.52,-12.53,pitch)
        self.until(lambda s:s.open,4)
        self.key('right');self.wait(.86);self.key('right',False)
        self.wait(.83)
        if self.see().id=='gateFight':
            self.face(3.52,-12.53,pitch);self.tap('f')
        self.until(lambda s:s.id=='twoKnocks',4)
        self.wait(1.98);self.walk(1.91,-11.47,.44,True,True,.23)
        self.face(3.52,-12.53,.185)
        self.until(lambda s:s.knocks==2 and not s.reading)
        self.tap('f');self.wait(8.96)
        self.walk(1,-15.22,.32,True,True,.36)
        self.face(1.42,-20,.47)
        self.until(lambda s:s.look,4)
        self.wait(.9);self.tap('f');self.wait(.65)
        self.story(count=5,hold=1.02)
    def fire(self):
        self.start()
        for area in ('burningPier','rescueCrews'):
            self.until(lambda s:s.live and s.id==area)
            if area=='rescueCrews':
                self.walk(-.36,9.44,.55)
                self.face(-1,3,.255)
            self.fight(deliberate=True,limit=27)
            for i in range(2):
                s=self.see()
                if not s.live or not s.marks:break
                x,z,y=s.marks[0]
                self.mark('target',s.marks)
                if x==-4.8:
                    self.walk(-1,-10.25);self.walk(-4.8,-10)
                else:self.walk(x,z,1.32)
                self.tap('f');self.wait(.85)
            if area=='burningPier':
                self.until(lambda s:s.id=='harborTurn')
                self.wait(1.54);self.option('Free the crews')
                self.enter('rescueCrews')
        self.until(lambda s:s.id=='crewsSafe')
        self.story(count=5,hold=1.35)
    def menuVoice(self):
        self.wait(.45)
        self.until(lambda s:not s.reading,15)
        self.wait(.52)
    def market(self):
        s=self.start()
        self.walk(0,6,.44)
        self.walk(-3.52,4.7,.32)
        self.face(-5.1,4.7)
        self.tap('f')
        self.until(lambda s:s.menu=='market',3)
        self.menuVoice()
        self.option('Back to the market');self.lock()
        self.kitchen()
    def crossing(self):
        self.start()
        self.pan(.38,.22,1.65)
        self.walk(0,6,.32)
        self.pan(-.42,.26,1.22)
        self.kitchen()
    def kitchen(self):
        self.walk(0,2.3,.35)
        self.face(0,-6,.23)
        self.key('w');self.tap('ShiftLeft');self.wait(.35);self.clear();self.wait(.52)
        for i in range(7):
            s=self.see()
            if not s.enemies:break
            self.face(*s.enemies[0][7:9],.265)
            self.tap('left')
            self.wait(.42);self.until(lambda s:not s.ring,3)
            self.wait(.45)
        self.walk(0,-9,.4)
        self.walk(-4.7,-9.15,.35)
        self.face(-4.7,-10.8)
        self.tap('f');self.until(lambda s:s.scene and s.id=='hatch')
        self.story(count=5,hold=.82)
        self.enter('tokens')
        self.walk(0,-9,.38)
        self.walk(0,-10.85,.38)
        self.face(0,-12.5)
        self.tap('f')
        self.until(lambda s:s.menu=='market',3)
        self.wait(1.25)
        self.option('Cricket');self.menuVoice()
        self.option('Token 07');self.wait(1.75)
        self.option('Kavi');self.wait(2.55)
        self.option('Back to the market');self.lock()
        self.pan(-.52,.19,2.5)
    def tomoe(self):
        self.start()
        self.story(count=10,hold=.92)
        self.enter('duel')
        self.cords()
    def duel(self):
        self.start()
        self.cords()
    def cords(self):
        last=0
        while True:
            s=self.see()
            if not s.live:break
            if not s.enemies:self.clear();self.wait(.07);continue
            e=s.enemies[0];d=e[1]
            self.aim(s,e[2],.29,.069)
            defend=s.hall=='strike' or (s.hall=='wind' and s.edge<.09 and s.motion!='sweep')
            self.key('q',defend)
            self.key('w',s.hall=='open' and d>1.35)
            if s.hall=='open' and d<=1.35 and s.act=='idle' and T()>last+.42:
                self.tap('left');last=T()
            self.wait(.015)
        self.clear();self.until(lambda s:s.id=='keyConfession')
        self.story(count=2,hold=1)
    def river(self):
        self.start()
        self.story(count=3,hold=1.2)
        self.enter('tidalSteps')
        self.pan(-.48,.17,2.46)
        for i in range(2):
            s=self.see();self.mark('targets',s.marks)
            x,z,y=s.marks[0]
            self.walk(x,z+1.08,.22,True,pitch=.23)
            self.face(x,z,.28)
            self.tap('f');self.wait(.65)
            self.until(lambda s:not s.beat)
        self.until(lambda s:s.id=='exchange')
        self.story(count=3,hold=1.24)
    def finale(self):
        self.start()
        self.story(count=7,hold=1.16)
        self.wait(.56)
        self.until(lambda s:not s.reading)
        self.mark('end before choice')
    def stairs(self):
        self.start()
        self.story(count=3,hold=1.3)
        self.enter('stairs')
        self.fight(stairs=True,limit=35)
        s=self.see()
        if s.live and not s.nao:self.walk(1,-7.3,.73)
        self.until(lambda s:s.id=='ironTalk' and s.scene,14)
        self.story(count=3,hold=1.25)
        self.enter('oniFight')
        self.boss()
    def iron(self):
        self.start()
        self.boss()
    def boss(self):
        self.key('a');self.wait(.88);self.clear();self.wait(.34)
        for i in range(5):
            s=self.see()
            if not s.live or not s.marks:break
            if len(s.marks)==1 and s.x<0:
                self.pan(.015,.205,.31)
                self.key('d')
                self.until(lambda q:q.x>=2.83,2)
                self.clear()
            x,z,y=s.marks[0]
            self.face(x,z,.235,.034)
            self.until(lambda q:q.wind and q.slams>s.slams,8)
            guard=i==1
            t=.16 if guard else .305
            s=self.until(lambda q:q.wind and min(q.wind)<t,3)
            self.mark('guard' if guard else 'jump',s.wind,s.slams)
            if guard:
                self.key('q');self.wait(.31);self.clear()
            else:
                self.tap('Space');self.wait(.398)
            self.key('right');self.wait(.337);self.clear()
            self.wait(.72)
            self.mark('shot',self.see().marks)
        self.until(lambda s:s.id=='names',5)
        self.story(count=1,hold=1.12)
    def drive(self,method):
        try:getattr(self,method)()
        except Exception as e:
            self.mark('ERROR',str(e));print('ROUTE',str(e),flush=True)
            traceback.print_exc(limit=3)
        finally:self.clear();self.log.close()
plans={'gate':('bellRings',105),'intro':('title',92),'harbor':('arrival',93),'quay':('arrival',110)}
plans.update(fire=('burningPier',77),market=('paperGuard',95),crossing=('paperGuard',80),tomoe=('reckoning',111),duel=('duel',38),
             river=('lowTide',68),finale=('lowerBow',50),stairs=('dawn',93),iron=('oniFight',34))
if __name__=='__main__':
    for label in sys.argv[1:]:
        method=label.split('-')[0];entry,seconds=plans[method]
        run(label,entry,seconds,lambda p,r:Player(p,r).drive(method),ROOT/'dist/astra-web')
