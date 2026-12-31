# ASTRA / Lantern Strait. Original editable wardrobe study. Coordinates here are game X, Y up, -Z facing.
# Run only in a fresh background Blender with --factory-startup, never in an open artist scene.
import bpy, math, random, sys, struct, zlib, json
from math import sin, cos, pi, radians as rad
from mathutils import Vector as V, Euler, Quaternion
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
TEMP=ROOT/'tmp/character-runs'
TEMP.mkdir(exist_ok=True,parents=True)
if not bpy.app.background or bpy.data.filepath: raise RuntimeError('Build in a fresh background scene')
scene=bpy.data.scenes.new('Lantern Strait | Studio')
bpy.context.window.scene=scene
scene.unit_settings.system='METRIC'
scene.render.fps=60
scene.frame_end=146
bpy.context.preferences.filepaths.save_version=0
def xyz(p):return (p[0],-p[2],p[1])
def tint(h):
    return tuple(((int(h[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4))
def mix(a,b,t):return a+(b-a)*t
def sat(t):return max(0,min(1,t))
def col(name,parent):
    c=bpy.data.collections.new(name)
    parent.children.link(c)
    return c
def png(name,n,linear):
    # A continuous tile of crossed thread and salt flecks, shared by each suit's large surfaces.
    rnd=random.Random(401)
    def chunk(kind,data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
    pixels=bytearray()
    for y in range(n):
        pixels.append(0)
        for x in range(n):
            v=rnd.random()
            thread=sin(pi*x/2)*sin(pi*y/3)+.5*cos(y*pi/2)
            d=round(6*thread+14*(v-.5)-24*(v<.04))
            if linear: RGB=(255,214-d,240+d//2)
            else: RGB=(233+d,230+d,227+d)
            pixels.extend(min(255,max(0,k)) for k in RGB)
    path=TEMP/(name+'.png')
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(pixels,9))+chunk(b'IEND',b''))
    im=bpy.data.images.load(str(path))
    im.name=name
    im.colorspace_settings.name='Non-Color' if linear else 'sRGB'
    im.pack()
    return im
# roughness, metalness, whether to tile the broad-surface maps
PBR={'Weave':(.97,0,True),'Urushi':(.565,.27,True),'Hide':(.73,.04,True),'Bronze':(.46,.76,True),
     'Skin':(.60,0,False),'Hair':(.64,.035,False),'Tide':(.19,.28,False)}
def mat(label,kind,images):
    m=bpy.data.materials.new(label+'_'+kind)
    nt=m.node_tree;node=nt.nodes.new;link=nt.links.new
    bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    vertex=node('ShaderNodeVertexColor');vertex.layer_name='Tint';vertex.location=(-830,400)
    r,met,detail=PBR[kind]
    bs.inputs['Roughness'].default_value=r;bs.inputs['Metallic'].default_value=met
    m['surface']=kind
    if detail:
        c=node('ShaderNodeTexImage');c.image=images[0];c.location=(-900,160)
        mul=node('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;mul.location=(-440,250)
        link(vertex.outputs[0],mul.inputs[1]);link(c.outputs[0],mul.inputs[2]);link(mul.outputs[0],bs.inputs['Base Color'])
        d=node('ShaderNodeTexImage');d.image=images[1];d.location=(-920,-190)
        split=node('ShaderNodeSeparateColor');split.location=(-550,-160);link(d.outputs[0],split.inputs[0])
        for i,(socket,k) in enumerate([('Roughness',r),('Metallic',met)]):
            mul=node('ShaderNodeMath');mul.operation='MULTIPLY';mul.inputs[1].default_value=k;mul.location=(-315,-110-150*i)
            link(split.outputs[i+1],mul.inputs[0]);link(mul.outputs[0],bs.inputs[socket])
    else:link(vertex.outputs[0],bs.inputs['Base Color'])
    if kind=='Tide':
        bs.inputs['Emission Color'].default_value=(.004,.073,.091,1)
        bs.inputs['Emission Strength'].default_value=1
    return m
def joints():
    # Locations are in metres, matching the game's combat pivots. No bone scaling.
    table={'Hips':(None,(0,1.04,0)), 'Chest':('Hips',(0,1.3,0)), 'Head':('Chest',(0,1.8,0))}
    for side,s in [('L',-1),('R',1)]:
        table['Arm_'+side]=('Chest',(.267*s,1.645,0))
        table['Elbow_'+side]=('Arm_'+side,(.267*s,1.323,0))
        table['Hand_'+side]=('Elbow_'+side,(.267*s,1.022,0))
        table['Thigh_'+side]=('Hips',(.139*s,1.024,.015))
        table['Shin_'+side]=('Thigh_'+side,(.139*s,.529,.015))
        table['Foot_'+side]=('Shin_'+side,(.139*s,.084,-.003))
    table.update(Scarf1=('Chest',(-.105,1.646,.207)),Scarf2=('Scarf1',(-.127,1.303,.232)),
                 Pony=('Head',(0,1.992,.127)),Cord=('Chest',(.282,1.56,-.126)))
    return table
JOINTS=joints()
def armature():
    sk=bpy.data.armatures.new('SK_'+label)
    arm=bpy.data.objects.new('Rig_'+label,sk);group.objects.link(arm)
    arm.location.x=offset
    arm.show_in_front=False;sk.display_type='STICK'
    ctx=bpy.context;ctx.view_layer.objects.active=arm;arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(parent,head) in JOINTS.items():
        bone=sk.edit_bones.new(name);bone.head=xyz(head);bone.tail=bone.head+V((0,0,.088))
        if parent:bone.parent=sk.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT');arm.select_set(False)
    for k,bone in [('Weapon_R','Hand_R'),('Offhand_L','Hand_L')]:
        p=bpy.data.objects.new(label+'_'+k,None);group.objects.link(p)
        p.parent=arm;p.parent_type='BONE';p.parent_bone=bone;p.location.y=-.088
        p.empty_display_size=.035;p['socket']=k
    return arm
def joint_weights(a,b,t):
    if t<=0:return a
    if t>=1:return b
    return {a:1-t,b:t}
class Part:
    def __init__(self):
        self.P=[];self.F=[];self.W=[];self.uv=[];self.C=[];self.M=[]
    def vertex(self,p,w,c,uv):
        self.P.append(xyz(p));self.W.append(w if isinstance(w,dict) else {w:1})
        self.uv.append(uv);self.C.append((*tint(c),1))
        return len(self.P)-1
    def face(self,f,m):self.F.append(f);self.M.append(m)
    def finish(self,key):
        mesh=bpy.data.meshes.new('SM_'+label+'_'+key)
        mesh.from_pydata(self.P,[],self.F)
        mesh.update()
        if mesh.validate():raise ValueError('Bad mesh '+key)
        ob=bpy.data.objects.new(mesh.name,mesh);group.objects.link(ob);ob.parent=arm
        ob['part']=key
        ob['removable']=key in ('Ferry','Crest','Cloak','Ropes')
        keys=list(dict.fromkeys(self.M))
        for kind in keys:
            if kind not in mats:mats[kind]=mat(label,kind,images)
            ob.data.materials.append(mats[kind])
        ua=mesh.uv_layers.new(name='Surface')
        va=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
        for idx,p in enumerate(mesh.polygons):
            p.material_index=keys.index(self.M[idx]);p.use_smooth=len(p.vertices)<=4
        for loop in mesh.loops:ua.data[loop.index].uv=self.uv[loop.vertex_index]
        groups={}
        for i,w in enumerate(self.W):
            va.data[i].color=self.C[i]
            for bone,amount in w.items():
                if bone not in groups:groups[bone]=ob.vertex_groups.new(name=bone)
                groups[bone].add([i],amount,'REPLACE')
        ob.modifiers.new('Bind to '+label,'ARMATURE').object=arm
        return len(mesh.loop_triangles)
def part(key):
    global obj
    if key not in parts:parts[key]=Part()
    obj=parts[key]
def rings(rows,m,c,wrap=True,caps=True):
    loops=[]
    for j,row in enumerate(rows):
        loop=[obj.vertex(p,w,co or c,(i/len(row),j/max(1,len(rows)-1))) for i,(p,w,co) in enumerate(row)]
        if j:
            for i in range(len(loop) if wrap else len(loop)-1):
                h=(i+1)%len(loop)
                obj.face((prev[i],prev[h],loop[h],loop[i]),m)
        loops.append(loop);prev=loop
    if caps and wrap:
        obj.face(loops[0][::-1],m);obj.face(loops[-1],m)
def loft(w,m,c,profile,x=0,z=0,n=16,fold=0,shape=None,cap=True,arc=None):
    rows=[]
    n=max(6,n//2) if low else n
    a,b=arc or (0,2*pi)
    for j,(h,rx,rz,*extra) in enumerate(profile):
        row=[]
        for i in range(n+int(arc is not None)):
            t=mix(a,b,i/n)
            k=1+fold*(sin(t*7+.22*j)+.36*cos(t*13-.19*j))
            q=(x+(extra[0] if extra else 0)+rx*k*sin(t),h,z+(extra[1] if len(extra)>1 else 0)+rz*k*cos(t))
            q=shape(q,t,j) if shape else q
            row.append((q,w(q) if callable(w) else w,None))
        rows.append(row)
    rings(rows,m,c,not arc,cap)
def band(w,m,c,y,rx,rz,h,x=0,z=0,n=16):
    f=[(-.5,.974),(-.34,1),(.34,1),(.5,.974)] if not low else [(-.5,1),(.5,1)]
    loft(w,m,c,[(y+h*a,rx*k,rz*k) for a,k in f],x,z,n,cap=False)
def orb(w,m,c,p,size,n=10,rot=(0,0,0)):
    r=Euler(rot).to_matrix();count=4 if low else max(5,n//2)
    def shp(q,t,j):return V(p)+r@V(q)
    rows=[]
    for i in range(count+1):
        a=(i/count-.5)*3.03
        rows.append((size[1]*sin(a),size[0]*cos(a),size[2]*cos(a)))
    loft(w,m,c,rows,n=n,shape=shp)
def cord(w,m,c,pts,r=.006,n=6,closed=False):
    pts=[V(p) for p in pts];n=max(3,n//2) if low else n
    rows=[];u=None
    for j,p in enumerate(pts):
        d=(pts[(j+1)%len(pts)]-pts[j-1] if closed else pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
        if u is None:u=V((0,1,0) if abs(d.y)<.85 else (1,0,0))
        u=(u-d*u.dot(d)).normalized();v=d.cross(u)
        radius=r[j] if isinstance(r,list) else r
        weight=w(tuple(p)) if callable(w) else w
        rows.append([(p+radius*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)),weight,None) for i in range(n)])
    if closed:rows.append(rows[0])
    rings(rows,m,c,caps=not closed)
def hoop(w,m,c,p,rx,ry,wire,zs=0,n=18):
    N=n//2 if low else n
    cord(w,m,c,[(p[0]+rx*cos(i*2*pi/N),p[1]+ry*sin(i*2*pi/N),p[2]+zs*sin(i*2*pi/N)) for i in range(N)],wire,6,True)
cloth='Weave';metal='Bronze';leather='Hide';plate='Urushi';skin='Skin';hair='Hair';tide='Tide'
gold='dfab53';shine='ffda83';lemon='a96f30';ink='14182a';red='bc2727';wine='68132a';saffron='e7542f'
dark='2c1c23';rope='b97740';hide='6e3826';face='b6653c';light='da8654';shadow='743023';black='16101c'
def arun_head():
    part('Portrait')
    h='Head'
    # Taper the chin and build a brow, nasal bridge, inset eye band and swept ears.
    def cheeks(q,t,j):
        x,y,z=q
        z-=.009*max(0,-cos(t))**2*abs(sin(2*t))
        return x,y,z
    loft('Chest',skin,face,[(1.586,.102,.082),(1.718,.079,.082),(1.823,.084,.088)],n=20)
    loft(h,skin,face,[(1.707,.031,.049,0,-.063),(1.725,.061,.083,0,-.043),
        (1.751,.082,.098,0,-.023),(1.79,.104,.113,0,-.008),(1.825,.121,.122),
        (1.852,.123,.115),(1.878,.124,.126),(1.917,.131,.122),(1.972,.11,.119),
        (2.006,.069,.074),(2.02,.023,.03)],n=32,shape=cheeks)
    loft(h,skin,'c5764b',[(1.787,.016,.010,0,-.129),(1.8,.022,.021,0,-.137),
          (1.809,.017,.022,0,-.141),(1.83,.012,.012,0,-.13),(1.87,.011,.009,0,-.122)],n=12)
    for s in (-1,1):
        orb(h,skin,face,(s*.12,1.805,.004),(.024,.044,.022),10,(.17,0,-s*.16))
        orb(h,skin,shadow,(s*.134,1.809,-.012),(.009,.025,.011),8)
        # The taper of the eyebrows, lower eyelid and slant of the eyes carry the expression.
        orb(h,skin,'f9d5ac',(s*.049,1.843,-.112),(.030,.008,.008),12,(0,-s*-.36,s*.16))
        orb(h,hair,'381922',(s*.043,1.843,-.121),(.011,.010,.004),10)
        if not low:
            orb(h,skin,'fff2c9',(s*.044-.003,1.847,-.125),(.0028,.0028,.0025),6)
            orb(h,skin,shadow,(s*.014,1.791,-.145),(.006,.003,.003),8)
            cord(h,skin,shadow,[(s*.024,1.832,-.124),(s*.056,1.829,-.113),(s*.086,1.844,-.091)],.0019,4)
        cord(h,hair,black,[(s*.016,1.844,-.127),(s*.047,1.853,-.123),(s*.08,1.853,-.103),(s*.095,1.858,-.092)],[.001,.0038,.0038,.001],5)
        cord(h,hair,'261722',[(s*.012,1.861,-.13),(s*.041,1.871,-.127),(s*.073,1.88,-.11),(s*.099,1.876,-.088)],[.005,.009,.008,.0024],7)
        if not low:
            for k in range(8):
                x=s*(.033+.008*k)
                z=-.114+.058*(k/8)**1.8
                cord(h,hair,'4f2c2b',[(x,1.731+k*.005,z),(x+s*.003,1.741+k*.005,z-.004)],.0012,3)
        hoop(h,metal,gold,(s*.132,1.755,-.006),.011,.022,.003)
    cord(h,skin,'632429',[(-.051,1.756,-.112),(-.022,1.763,-.123),(0,1.761,-.126),(.024,1.763,-.121),(.046,1.754,-.113)],[.001,.004,.004,.004,.001])
    cord(h,skin,'d48461',[(-.024,1.754,-.121),(0,1.752,-.125),(.027,1.753,-.121)],[.001,.004,.001])
    part('Topknot')
    orb(h,hair,'1d1621',(0,1.949,.014),(.143,.092,.144),26)
    loft(h,hair,black,[(1.77,.083,.056,0,.07),(1.852,.136,.113,0,.039),(1.925,.147,.144,0,.016),(1.986,.126,.129,0,.028),(2.026,.066,.063,0,.07)],n=24,fold=.033)
    for s in [-1,1]:
        for k in range(3 if low else 6):
            a=k*.019
            cord(h,hair,['241b28','30202b','1f1621'][k%3],
                [(s*(.021+a),1.947-.012*k,-.118+.008*k),(s*(.079+a*.55),1.989-.017*k,-.062),
                 (s*(.107+.007*k),1.995-.018*k,.017),(s*(.084+.011*k),1.997-.02*k,.086),(s*.084,1.995-.009*k,.138),(.012,2.02,.141)],[.011,.03,.03,.032,.026,.018],8)
        cord(h,hair,black,[(s*.038,1.963,-.111),(s*.1,1.916,-.114),(s*.128,1.865,-.075),(s*.108,1.813,-.084),(s*.089,1.79,-.103)],[.022,.021,.014,.009,.001],8)
    for k in range(2 if low else 4):
        x=.02*k
        cord(h,hair,'271927',[(-.073+x,1.963,-.094),(.009+x,1.937+.014*k,-.125),(.048+x,1.912,-.139+.01*k),(.028+x,1.87-.012*k,-.151+.011*k)],[.016,.024,.015,.001],6)
    orb('Pony',hair,black,(-.012,2.095,.173),(.102,.085,.093),18)
    for k in range(5 if low else 11):
        a=k*2*pi/(5 if low else 11);x=.103*cos(a);z=.077*sin(a)
        cord('Pony',hair,['311f2c','191522','402634'][k%3],
            [(0,2.015,.129),(x,2.063,.182+z),(x*1.08,2.137,.185+z),(x*.6-.044,2.175,.163+z*.6),(-.06,2.145,.173)],
            [.022,.031,.034,.026,.012],7)
    for i in range(3):
        hoop('Pony',metal,gold if i!=1 else lemon,(0,2.023+i*.011,.137),.093,.009,.008,.078)
    for s in [-1,1]:
        cord('Pony',hair,black,[(.013,2.081,.205),(.113*s,2.16,.23),(.156*s,2.14,.264),(.164*s,2.08,.259)],[.038,.022,.011,.001])
def scarf():
    part('Cloak')
    for k in range(3):
        y=1.584+.045*k
        loft('Chest',cloth,[wine,red,'aa1725'][k],[(y-.054,.273-k*.03,.237-.026*k),
            (y-.019,.311-k*.037,.278-.025*k),(y+.038,.28-k*.046,.26-.027*k),(y+.061,.249-k*.044,.192-.029*k)],
            n=32,fold=.031,shape=lambda p,t,j:(p[0],p[1]+.021*cos(t)+sin(t)*(.041-.032*k),p[2]))
    def wave(u,t):
        x=-.078-.09*t+(.414-.123*t)*(u-.5)+.037*sin(5*t+u*2)
        z=.282+.098*t+.024*sin(3*t+u*19)+.019*sin(5*u)
        y=1.714-.98*t+.107*t*t*sin(u*7.2+.46)+.039*t*t*sin(u*22)
        return x,y,z
    def weight(t):
        if t<.19:return joint_weights('Chest','Scarf1',t/.19)
        return joint_weights('Scarf1','Scarf2',(t-.26)/.29)
    N=10 if low else 22;M=9 if low else 20
    # Facing backwards. Back and lining share the drape and have a stitched edge.
    for faceOut in (1,-1):
        grid=[]
        for j in range(M+1):
            row=[];t=j/M
            for i in range(N+1):
                u=i/N if faceOut<0 else 1-i/N
                x,y,z=wave(u,t)
                col='8e1422' if faceOut<0 else ('ff9148' if j==M-1 else ['a21c23','bb2025','ce2b2a','a51c2a'][int(u*15)%4])
                row.append(((x,y,z+.004*faceOut),weight(t),col))
            grid.append(row)
        rings(grid,cloth,red,False,False)
    for u in (0,1):
        cord(lambda p:weight((1.714-p[1])/.98),cloth,'ef8647',[wave(u,i/M) for i in range(M+1)],.005,5)
    # Split lotus embroidery follows the drape, including its second deformation region.
    def thread(points,width):
        pts=[wave(u,t) for u,t in points]
        cord(lambda p:weight((1.714-p[1])/.98),cloth,'ffc163',[(x,y,z+.011) for x,y,z in pts],width,5)
    for side in (-1,1):
        thread([(.5,.257),(.50+side*.086,.201),(.5+side*.19,.188),(.5+side*.147,.231),(.5,.257)],.0041)
        if not low:thread([(.5,.256),(.50+side*.052,.191),(.5,.139)],.0036)
    for u in (.06,.94):
        thread([(u,.31+.058*i) for i in range(10)],.0026)
    # Ferry knot on the free shoulder, split cloth ties trail separately.
    orb('Chest',cloth,red,(-.247,1.621,.146),(.085,.096,.085),12)
    for i in range(2):
        cord('Scarf1',cloth,'d12c29',[(-.24,1.63,.18),(-.275,1.55,.255),(-.334-i*.043,1.49,.32),(-.37,1.34+.081*i,.39)],[.025,.031,.019,.002])
def shell_head():
    part('Helmet')
    h='Head'
    # Floating shikoro with a cut front, through-gap above the water line. No neck or human head.
    for i in range(3):
        y=1.783+.052*i
        loft(h,plate,['203945','284852','193641'][i],[(y,.247-i*.021,.212-i*.016),(y+.042,.221-i*.021,.205-i*.016),(y+.072,.19-i*.021,.173-i*.016)],n=30,arc=(-2.42,2.42))
        cord(h,metal,brass,[((.247-i*.021)*sin(a),y,(.212-i*.016)*cos(a)) for a in [mix(-2.42,2.42,k/20) for k in range(21)]],.005)
    loft(h,plate,'1c3340',[(1.898,.209,.207),(1.928,.205,.191),(2.011,.157,.157),(2.06,.083,.094),(2.068,.041,.05)],n=24,fold=.036)
    loft(h,plate,'101c2c',[(1.888,.27,.242,0,-.034),(1.901,.246,.24,0,-.028),(1.923,.204,.189)],n=26)
    band(h,metal,brass,1.895,.271,.246,.014,0,-.031,28)
    # Eyes in the tide suspended under the brim. Nothing bridges the collar.
    orb(h,plate,'081623',(0,1.855,-.014),(.114,.054,.104),12)
    for s in (-1,1):
        orb(h,tide,'ff2965',(s*.054,1.851,-.112),(.019,.009,.009),10,(0,-.16*s,s*.23))
        cord(h,metal,brass,[(s*.16,1.94,0),(s*.124,2.01,0),(s*.058,2.063,0)],.007)
        if not low:
            cord(h,tide,'80eedd',[(s*.129,1.842,-.095),(s*.132,1.778,-.106),(s*.13,1.759,-.105)],[.008,.002,.001])
    part('Crest')
    for s in (-1,1):
        c=[(0,1.925,-.215),(s*.093,1.945,-.217),(s*.159,2.00,-.215),(s*.187,2.08,-.205),(s*.18,2.16,-.187),(s*.142,2.233,-.172)]
        if s<0:c=c[:-1]
        cord(h,metal,'d29441',c,[.031,.037,.033,.024,.013,.001][:len(c)],10)
    orb(h,metal,'e5b151',(0,1.937,-.242),(.035,.05,.014),10)
def shoulders():
    for s in (-1,1):
        j='Arm_'+('L' if s<0 else 'R');x=.285*s
        part('Pauldrons')
        broken=not hero and s>0
        count=(4 if hero else (1 if broken else 5))
        for k in range(count):
            rx=(.127 if hero else .194)-.008*k
            rz=(.15 if hero else .206)-.008*k
            y=1.614-.062*k+(.047 if not hero else 0)
            dx=x+s*(.006*k if hero else .051+.005*k)
            def tilt(p,t,i):
                return p[0],p[1]-.33*(p[0]-dx)*s+.011*sin(t*2),p[2]
            def surface(a,dy=0):
                return tilt((dx+rx*sin(a),y+dy,rz*cos(a)),a,0)
            loft(j,plate,plates[k%len(plates)],[(y,rx,rz),(y+.016,rx*.995,rz*.995),(y+.074,rx*.84,rz*.83),(y+.104,rx*.52,rz*.5)],dx,n=20,shape=tilt)
            N=12 if low else 24
            cord(j,metal,brass,[surface(i*pi*2/N) for i in range(N)],.0065,6,True)
            for a in [s*.49,2.63*s] if low else [s*.39,s*1.12,s*2.02,s*2.71]:
                bx,by,bz=surface(a,.037)
                orb(j,metal,brass,(bx,by,bz),(.009,.009,.009),7)
                if not low:cord(j,cloth,wine if hero else '65938a',[surface(a,.014),surface(a,.052)],.005,4)
            if not low:
                for a in (s*.77,s*2.38):
                    # Short flecks cut across a few exposed edges of the enamel.
                    cord(j,metal,lemon,[surface(a,.005),surface(a+.09,.012),surface(a+.127,.012)],[.0012,.003,.0008],4)
            if hero and k==1 and not low:
                for z in (-1,1):
                    for leaf in (-1,0,1):
                        orb(j,metal,gold,(dx+leaf*.022,y+.04,rz*z*.97),(.009,.022,.005),7,(0,0,-leaf*.57))
        if broken:
            cord(j,metal,'778576',[(dx-.038,1.58,-.089),(dx+.091,1.455,-.039),(dx+.11,1.464,.071)],.012)
def torso():
    part('Cuirass')
    def bend(q):return joint_weights('Hips','Chest',(q[1]-1.115)/.29)
    if hero:
        loft(bend,cloth,ink,[(.944,.201,.157),(1.11,.194,.136),(1.28,.232,.152),(1.5,.274,.176),(1.62,.291,.169),(1.66,.137,.116)],n=24,fold=.045)
    else:
        loft(bend,tide,'286172',[(1.053,.174,.134),(1.157,.182,.145),(1.247,.168,.123),(1.417,.236,.151),(1.563,.25,.163),(1.605,.225,.139)],n=18,fold=.07)
    for i in range(5):
        if not hero and i==1:continue
        y=1.154+i*(.082 if hero else .087)
        rx=.219+.016*i+(.028 if not hero else 0);rz=.16+.012*i
        def hem(p,t,j):return (p[0],p[1]+.032*abs(sin(t))+.012*sin(t)*(1 if hero else 3),p[2])
        loft(bend,plate,plates[i%len(plates)],[(y,rx,rz),(y+.014,rx*1.014,rz*1.01),(y+(.056 if (i==4 and hero) else .103),rx*(.81 if (i==4 and hero) else .967),rz*.953)],n=32,cap=False,shape=hem)
        N=16 if low else 32
        cord(bend,metal,brass,[hem((rx*sin(a),y,rz*cos(a)),a,0) for a in [k*pi*2/N for k in range(N)]],.005,5,True)
        if not low:
            for k in range(12):
                a=k*pi/6
                cord(bend,leather,hide if hero else '3e5d54',[hem((rx*1.015*sin(a),y+.006,rz*1.017*cos(a)),a,0),hem((rx*.999*sin(a),y+.082,rz*.993*cos(a)),a,0)],.005,4)
    if hero:
        for s in (-1,1):
            cord(bend,leather,hide,[(s*.144,1.54,-.167),(s*.116,1.50,-.186),(0,1.33,-.202),(-s*.16,1.123,-.125)],.019,7)
        # The same gold knot motif reads from the chase camera.
        for sign in (-1,1):
            hoop('Chest',metal,gold,(.016,1.467,.21*sign),.065,.069,.006)
            for k in (-1,0,1):
                orb('Chest',metal,gold,(.016+k*.024,1.467,.216*sign),(.011,.034,.005),8,(0,0,-k*.48))
    else:
        # Thick open collar with a recessed pool of water.
        hoop('Chest',metal,brass,(0,1.637,0),.293,.021,.021,.212,26)
        orb('Chest',tide,'419497',(0,1.597,0),(.268,.019,.178),18)
        for k in range(3):
            hoop('Chest',tide,'87e5cf',(0,1.62+k*.002,0),.127+k*.043,.004,.004,.081+.031*k)
        part('Ropes')
        for k in range(3):
            cord('Cord',cloth,['7f815b','897452','75a699'][k],[(.272,1.617,-.131),(.332+k*.014,1.469,-.201),(.303,1.38-.01*k,-.222),(.253,1.313-.024*k,-.227),(.112,1.276-.031*k,-.226),(-.012,1.304-.026*k,-.219),(-.137,1.448,-.198)],.009)
        for k in range(3):
            cord('Scarf1',cloth,'638577',[(-.29,1.554,.12),(-.384,1.456,.236),(-.289,1.227+.067*k,.243),(-.113,1.381,.16)],.011)
        for n in range(5):
            x=.208-.034*n
            orb('Cord',tide,'42adad',(x,1.266-.036*n,-.189),(.009,.021,.009),8)
    part('Sash')
    band('Hips',leather,dark,1.085,.245,.183,.147,n=26)
    for y in [1.042,1.079,1.116]:
        band('Hips',cloth,red if hero else '405755',y,.25,.19,.032,n=22)
    hoop('Hips',metal,brass,(0,1.086,-.197),.064,.049,.012)
    for s in (-1,1):
        for k in range(3):
            y=.786+k*.081;rx=.311-.016*k
            arc=(.16,2.85) if s>0 else (-2.85,-.16)
            def shape(p,t,j):return (p[0],p[1]+.044*cos(t)+.028*sin(3*t),p[2])
            w=lambda p:joint_weights('Hips','Thigh_'+('R' if s>0 else 'L'),.45*sat((1.05-p[1])/.26))
            loft(w,plate,plates[(k+1)%3],[(y,rx,.225),(y+.025,rx*.981,.217),(y+.119,rx*.90,.184)],n=14,arc=arc,shape=shape)
            cord(w,metal,brass,[shape((rx*sin(a),y,.225*cos(a)),a,0) for a in [mix(*arc,i/13) for i in range(14)]],.006)
    if hero:
        part('Ferry')
        # Coiled mooring line, hook, oil flask. The rear belt is deliberately off centre.
        for j in range(4 if not low else 2):
            hoop('Hips',cloth,['dd9a4a','a85828'][j%2],(.238+.009*j,.939,.133+.012*j),.097+.007*j,.143-.008*j,.013,0,22)
        cord('Hips',leather,dark,[(.183,1.13,.115),(.215,1.085,.186),(.245,1.021,.195)],.023,8)
        cord('Hips',metal,gold,[(.315,1.023,.134),(.37,.954,.147),(.361,.909,.16),(.333,.898,.16),(.314,.923,.169)],[.011,.013,.011,.008,.002])
        orb('Hips',leather,'904625',(-.246,.956,-.086),(.076,.11,.066),12)
        band('Hips',metal,gold,1.073,.029,.026,.05,-.246,-.086)
        hoop('Hips',metal,gold,(-.247,1.11,-.087),.024,.026,.007)
def limbs():
    for side,s in [('L',-1),('R',1)]:
        up,el,hand,leg,knee,foot=[p+'_'+side for p in ['Arm','Elbow','Hand','Thigh','Shin','Foot']]
        x=.267*s
        part('Sleeves')
        if hero:
            loft(lambda p:joint_weights(el,up,(p[1]-1.28)/.10),cloth,'2a2a46',[(1.201,.077,.066),(1.261,.078,.077),(1.307,.089,.08),(1.345,.099,.084),(1.408,.101,.109),(1.576,.096,.107),(1.654,.107,.1)],x,n=14,fold=.07)
            band(up,cloth,'e8b885',1.335,.104,.1,.045,x)
        else:
            loft(up,tide,'195264',[(1.374,.042,.044),(1.54,.071,.058),(1.632,.067,.075)],x,n=10,fold=.07)
            for y in [1.397,1.487,1.558]:band(up,plate,'153647',y,.097,.087,.056,x)
            orb(el,tide,'50c9bc',(x,1.334,0),(.018,.044,.014),8)
        loft(el,plate,plates[0],[(1.074,.062,.068),(1.149,.075,.075),(1.221,.087,.086),(1.302,.094,.095)],x,n=16)
        for y,r in [(1.093,.069),(1.259,.094),(1.295,.099)]:band(el,metal,brass,y,r,r,.019,x)
        for a in [-1,1]:
            cord(el,metal,brass,[(x+a*.034,1.103,-.06),(x+a*.044,1.183,-.072),(x+a*.052,1.269,-.079)],.006)
        part('Grips')
        orb(hand,leather,dark,(x,1.028,.007),(.062,.089,.058),12)
        for k in range(4):
            orb(hand,skin if hero else metal,face if hero else '527173',(x+.004*s,.973+k*.029,-.032),(.053,.018,.037),9)
        orb(hand,leather,hide,(x-.045*s,1.054,-.039),(.024,.047,.021),8,(.42,0,.13*s))
        part('Legs')
        xx=.139*s
        if hero:
            orb(leg,cloth,'29263d',(xx,.953,.018),(.137,.165,.145),14)
            loft(lambda p:joint_weights(knee,leg,(p[1]-.454)/.149),cloth,'302a41',
                [(.363,.088,.082),(.441,.09,.091),(.491,.126,.114),(.535,.124,.135),(.61,.122,.134),(.71,.138,.141),(.853,.134,.137),(.97,.124,.135)],xx,n=18,fold=.067)
        else:
            loft(leg,plate,'1b3241',[(.587,.095,.11),(.713,.124,.135),(.88,.123,.121)],xx,n=12)
            orb(knee,tide,'48868c',(xx,.551,.02),(.065,.07,.063),8)
        loft(knee,leather,dark,[(.078,.079,.096),(.19,.075,.084),(.322,.101,.102),(.45,.1,.102),(.51,.089,.095)],xx,n=16)
        for k in range(3):
            y=.119+.106*k;r=.091+.012*k
            loft(knee,plate,plates[(k+1)%3],[(y,r,r),(y+.13,r+.011,r+.018)],xx,n=14,arc=(1.27,5.03))
            band(knee,metal if k!=1 else leather,brass if k!=1 else hide,y+.014,r+.008,r+.012,.018,xx)
        orb(knee,plate,plates[0],(xx,.507,-.093),(.108,.097,.053),12)
        if not low:orb(knee,metal,brass,(xx,.513,-.142),(.022,.032,.007),8)
        loft(foot,leather,dark,[(0,.094,.168,0,-.058),(.035,.095,.169,0,-.058),(.084,.089,.16,0,-.056),(.129,.084,.118,0,-.019),(.187,.077,.086)],xx,n=16)
        band(foot,leather,'985637' if hero else '386065',.034,.097,.173,.023,xx,-.06)
        cord(foot,metal,brass,[(xx-.079,.075,-.102),(xx,.135,-.082),(xx+.079,.075,-.102)],.01)
def actions():
    a=arm.animation_data_create()
    for name,length in [('idle',144 if hero else 132),('stride',48 if hero else 66),('wind',36),('strike',15),('hit',21),('overhead',36),('fold',30)]:
        action=bpy.data.actions.new(label+'_'+name);action.use_fake_user=True
        action['duration']=length;action['actor']=label;action['clip']=name
        a.action=action
        for k in range(9):
            t=k/8;frame=round(length*t)+1;v=t*2*pi
            walk=name=='stride';swing=name in ('wind','strike','overhead')
            wind=name in ('wind','overhead')
            wide=name=='overhead'
            st=name=='fold';tempo=1 if hero else .64
            lean=0 if hero else .09
            yaw=(.82*t if wind else .82-1.8*t) if swing else (.06 if hero else .13)*sin(v-.5)
            if name=='hit':lean+=.38*(1-t)
            angles={'Hips':(-lean,yaw*.24,.032*sin(v+1)),'Chest':(-lean*.73,yaw,.037*sin(v-.44)),
                'Head':(lean*.88,-yaw*.54,0 if hero else .124*sin(v-1.17)-.072),
                'Scarf1':(-.35+.1*sin(v),.08,.14),'Scarf2':(-.21+.15*sin(v-.62),0,.08),
                'Pony':(-.05+.13*sin(v-1.48),0,0),'Cord':(.05*sin(v-1.22),.135*cos(v-.55),-.094*sin(v-.64))}
            for side,s in [('L',-1),('R',1)]:
                step=s*sin(v+(.0 if hero or s>0 else .49))
                armX=.22-.48*step*tempo if walk else .19+.09*s*sin(v+.71)
                elbowX=.34+(.14*step if walk else .08*sin(v))
                grip=-.75
                if swing:
                    if s>0:
                        armX=1.21+t*(1.24 if wide else .46) if wind else 1.67-.63*t
                        elbowX=.78+.38*t if wind else 1.16-1.04*t
                        grip=-1.1 if wind else -1.12-.58*t
                    else:armX=.87 if not wide else 1.8*t;elbowX=.78
                if st:armX=.51*t;elbowX=2.16*t
                angles['Arm_'+side]=(armX,0,s*(.166 if hero else .224))
                angles['Elbow_'+side]=(elbowX,0,0)
                angles['Hand_'+side]=(grip-armX-elbowX if s>0 else .08,0,(-.46 if not swing else -.09)*s)
                angles['Thigh_'+side]=((.57*step+.08) if walk else 1.14*t if st else .1,0,.055*s)
                angles['Shin_'+side]=(-.13-.62*max(0,-step) if walk else -2.14*t if st else -.145,0,0)
                angles['Foot_'+side]=(.05,0,0)
            for key,rot in angles.items():
                bone=arm.pose.bones[key];bone.rotation_mode='QUATERNION'
                # XYZ in the runtime is intrinsic, equivalent to ZYX in Blender.
                bone.rotation_quaternion=Euler(rot,'ZYX').to_quaternion()
                bone.keyframe_insert('rotation_quaternion',frame=frame,group=key)
        a.action=None
    for b in arm.pose.bones:b.rotation_quaternion=(1,0,0,0)
for hero,low,offset in [(True,False,-2.12),(False,False,-.71),(True,True,.71),(False,True,2.12)]:
    role='Arun' if hero else 'Drowned'
    label=role+'_L'+str(int(low))
    plates=['223563','293e69','263153'] if hero else ['20404a','294b55','142935']
    brass=gold if hero else 'c08348'
    group=col('Proxy • '+label,scene.collection);group['actor']=role;group['lod']=int(low)
    images=[png(label+suffix,n,linear) for suffix,linear in [('_Salt',False),('_Patina',True)]
        for n in [(256 if hero else 128)>>int(low)]]
    mats={};parts={}
    arm=armature()
    torso();limbs();shoulders()
    if hero:arun_head();scarf()
    else:shell_head()
    total=sum(p.finish(k) for k,p in parts.items())
    print(label,total,'triangles',len(mats),'materials',flush=True)
    actions()
scene['notes']='Stage 06 development proxies | front +Y in Blender | +Y up and -Z forward after export. All parts removable in Outliner. Select rig, assign labelled action in Dope Sheet.'
scene.frame_set(1)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False;space.shading.color_type='VERTEX'
            space.region_3d.view_distance=5;space.region_3d.view_location=(0,0,1.12)
            space.region_3d.view_rotation=Euler((1.39,0,pi-.25)).to_quaternion()
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Strait.blend'),compress=True)
