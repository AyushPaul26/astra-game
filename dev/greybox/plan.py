"""Draw the live Chapter I plan from check.cjs output, including the first outward walks."""
from pathlib import Path
from html import escape
import sys, os, json, math
from playwright.sync_api import sync_playwright

directory=Path(sys.argv[1]).resolve()
load=lambda name: json.loads((directory/(name+'.json')).read_bytes())
level=load('level')
svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1024" viewBox="0 0 1440 1024">',
     '<style>text{font-family:Segoe UI,Arial,sans-serif} .small{letter-spacing:1.8px}</style>']
emit=svg.append
ink='#182f38'
sea='#e2ece9'
grey='#4e656c'
gold='#a95a10'
teal='#117a78'
red='#b93426'
paper='#fcfaf5'
def text(x,y,t,size=17,color=ink,weight=400,anchor='start',style=''):
    emit(f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-weight="{weight}" class="{style}" font-size="{size}" fill="{color}">{escape(str(t))}</text>')
def rect(x,y,w,h,c,border='none',sw=1,extra=''):
    emit(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{c}" stroke="{border}" stroke-width="{sw}" {extra}/>')
def line(points,c,w=1,dash='none'):
    path=' '.join(f'{x:.2f},{y:.2f}' for x,y in points)
    emit(f'<polyline points="{path}" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="{dash}" fill="none"/>')
def dot(x,y,r,c,border='none',sw=1):
    emit(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" stroke="{border}" stroke-width="{sw}"/>')
def label(x,y,t):text(x,y,t,14,grey,700,'start','small')
scale=21
X=lambda x:355+x*scale
Z=lambda z:499+z*scale
rect(0,0,1440,1024,paper)
label(45,45,'ASTRA    /    CHAPTER I    /    LEVEL STUDY 01')
text(42,96,'Hurry to the shrine court',41,ink,650)
text(1396,56,'Lantern Strait',22,ink,650,'end')
text(1396,89,'Plan in metres   /   Y up   /   North −Z   /   East +X',17,grey,400,'end')
rect(42,126,641,856,sea)
for x in range(-12,13,4):
    line([(X(x),159),(X(x),Z(20))],'#c7d8d4')
    text(X(x),150,x,13,grey,500,'middle')
for z in range(-16,21,4):
    line([(X(-12),Z(z)),(X(13),Z(z))],'#c7d8d4')
    text(87,Z(z)+5,z,13,grey,500,'end')
text(642,150,'X',14,grey,700)
text(81,955,'Z',14,grey,700)
for f in level['surfaces']:
    color=('#e9d4ae' if f['id'] in ['Hurry','jetty'] else '#ebbd80' if f['grade'] else '#f7dfb6' if f['id'].startswith('step') else paper)
    rect(X(f['x0']),Z(f['z0']),scale*(f['x1']-f['x0']),scale*(f['z1']-f['z0']),color,'#9cafaa',1.5)
for b in level['colliders']:
    x,z=X(b['x']),Z(b['z'])
    w,h=scale*b['hx'],scale*b['hz']
    color=red if b['id'].startswith('gate') else ink if not b.get('edge') else '#536a71'
    rect(x-w,z-h,2*w,2*h,color,extra=f'transform="rotate({-math.degrees(b["yaw"])} {x} {z})"')
for wave in level['spawns']['waves']:
    for x,z in wave:dot(X(x),Z(z),5,'none','#9e8b80',2)
def route(name,end):
    data=load(name)
    x,z=level['spawns']['gate']
    r=[(0,x,data['frames'][0][2],z)]
    r.extend(row[:4] for row in data['frames'][:data['inputs'][end][0]])
    profile=[(0,r[0][2])]
    for (_,x,y,z),(_,u,h,v) in zip(r,r[1:]):
        profile.append((profile[-1][0]+math.hypot(u-x,v-z),h))
    return [(X(x),Z(z)) for _,x,y,z in r],profile
stairs,a=route('stairs',6)
ramp,b=route('ramp',8)
line(ramp[246:],teal,4.5,'9 6')
line(stairs,gold,4.5)
dot(*stairs[0],7,gold,paper,2)
dot(*stairs[-1],6,ink,paper,2)
m=level['interactions'][0]
dot(X(m['x']),Z(m['z']),scale*m['reach'],'none',gold,1.2)
dot(X(m['x']),Z(m['z']),6,'#fdc858')
text(376,207,'RED GATE',14,red,700,'middle','small')
text(394,291,'Fight lane',16,ink,600)
text(400,352,'Lamp',16,ink,600)
def callout(x,z,u,v,t,align='start'):
    end=u-6 if align=='start' else u+6
    line([(X(x),Z(z)),(end,v-5)],grey,1.25)
    text(u,v,t,15,ink,600,align)
callout(-4.4,-9,225,312,'Low cover','end')
callout(-2,-1.5,282,473,'3 steps','end')
callout(10,-3.6,584,423,'Ramp')
callout(-6.67,.71,194,456,'Rope rack','end')
callout(-4.2,6.9,325,649,'Post')
callout(-5.25,8.35,325,703,'Gangway')
callout(-4.2,13,325,778,'Jetty')
callout(-4.95,17.55,325,874,'Hurry')
text(466,534,'Turn',14,grey,600)
text(589,798,'N',17,ink,700,'middle')
line([(589,813),(589,854)],ink,2)
line([(581,826),(589,813),(597,826)],ink,2)
for i in range(5):rect(469+scale*i,914,scale,7,ink if i%2==0 else 'white',ink)
text(469,944,'0',14,ink,600,'middle')
text(574,944,'5 m',14,ink,600,'middle')
label(728,150,'01    /    RECORDED OUTBOUND WALKS')
for x,c,t,dash in [(730,gold,'Steps',False),(1057,teal,'Side ramp',True)]:
    length=(b if dash else a)[-1][0]
    line([(x,191),(x+48,191)],c,4,'9 6' if dash else 'none')
    text(x+64,197,f'{t}   ·   {length:.1f} m',19,c,650)
def px(d):return 795+13.0*d
def py(y):return 410-y*78
for h in [-.30,.45,1.50,2.10]:
    line([(px(0),py(h)),(px(46),py(h))],'#bbcdcb',1,'3 4')
    text(778,py(h)+5,f'{h:.2f}',15,grey,500,'end')
for d in range(0,46,5):
    text(px(d),463,d,14,grey,500,'middle')
    line([(px(d),438),(px(d),443)],grey)
line([(px(d),py(y)) for d,y in b],teal,4,'8 6')
line([(px(d),py(y)) for d,y in a],gold,4)
text(1388,421,'Water',14,grey,500,'end')
text(795,493,'Horizontal distance from spawn to interaction range (m)',16,grey)
label(728,552,'02    /    WALKABLE HEIGHTS')
rows=[('Hurry and jetty','0.45 m','Level deck above the tide'),
      ('Gangway','0.45 → 1.50 m','5 m run at 21% grade'),
      ('Turn and lower path','1.50 m','The rope rack marks the bend'),
      ('Steps','1.70 / 1.90 / 2.10 m','Three 1 m treads, 6 m wide'),
      ('Side ramp','1.50 → 2.10 m','3 m run at 20% grade'),
      ('Apron and court','2.10 m','16 × 11 m court')]
for i,(name,h,note) in enumerate(rows):
    y=598+46*i
    line([(728,y-28),(1395,y-28)],'#c7d8d4')
    text(728,y,name,16,ink,600)
    text(927,y,h,16,ink,500)
    text(1115,y,note,16,grey)
label(728,891,'03    /    CLEARANCE')
text(728,926,'Capsule radius 0.34 m   ·   Height 1.90 m   ·   Step 0.24 m   ·   Slope limit 30°',17,ink,500)
text(728,960,'Open circles mark enemy spawns. The gold circle shows lamp reach (2.18 m).',16,grey)
emit('</svg>')
plan=directory/'plan.svg'
plan.write_text('\n'.join(svg),encoding='utf8')
cache=Path.home()/'AppData/Local/ms-playwright'
if cache.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(cache))
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1024},offline=True)
    page.goto(plan.as_uri())
    page.screenshot(path=directory/'plan.png')
    browser.close()
print(plan,a[-1],b[-1])
