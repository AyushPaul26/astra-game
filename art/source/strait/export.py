# Export the saved Strait scene to the bounded Stage 05 glTF profile. No dependency on build.py.
import bpy,json,math,struct,sys
from pathlib import Path
from mathutils import Matrix,Vector
HERE=Path(__file__).resolve().parent
OUT=HERE.parents[2]/'tmp/character-runs/exports'
OUT.mkdir(exist_ok=True,parents=True)
scene=bpy.context.scene
def game(p):return [p[0],p[2],-p[1]]
def quat(q):return [q.x,q.y,q.z,q.w]
def write(group):
    role=group['actor'];level=group['lod'];key=role+'_L'+str(level)
    label=role.lower()+'-'+str(level)
    arm=next(o for o in group.objects if o.type=='ARMATURE')
    bones=list(arm.data.bones);bmap={b.name:i for i,b in enumerate(bones)}
    nodes=[{'name':'RigRoot','children':[]}];roots=[0]
    buf=bytearray();views=[];accessors=[];meshes=[];materials=[];images=[];textures=[];clips=[]
    def view(data,target=0):
        buf.extend(bytes(-len(buf)%4))
        v={'buffer':0,'byteOffset':len(buf),'byteLength':len(data)}
        if target:v['target']=target
        views.append(v);buf.extend(data)
        return len(views)-1
    def accessor(values,kind,dtype=5126,bounds=False,target=0):
        size={'SCALAR':1,'VEC3':3,'VEC4':4,'VEC2':2,'MAT4':16}[kind]
        flat=[v for p in values for v in p]
        data=struct.pack('<'+str(len(flat))+{5126:'f',5121:'B',5123:'H',5125:'I'}[dtype],*flat)
        a={'type':kind,'componentType':dtype,'count':len(values),'bufferView':view(data,target)}
        if bounds:
            a['min']=[min(flat[i::size]) for i in range(size)]
            a['max']=[max(flat[i::size]) for i in range(size)]
        accessors.append(a)
        return len(accessors)-1
    inv=[]
    for b in bones:
        if b.matrix_local.to_3x3().col[1].z<.99999 or abs(b.matrix_local[0][0]-1)>.0001:raise ValueError('Preserve parallel rest axes')
        p=game(b.head_local);par=b.parent
        loc=game(b.head_local-par.head_local) if par else p
        nodes.append({'name':b.name,'translation':loc})
        nodes[bmap[par.name]+1 if par else 0].setdefault('children',[]).append(bmap[b.name]+1)
        inv.append([1,0,0,0,0,1,0,0,0,0,1,0,-p[0],-p[1],-p[2],1])
    skin={'name':key,'skeleton':bmap['Hips']+1,'joints':[i+1 for i in range(len(bones))],'inverseBindMatrices':accessor(inv,'MAT4')}
    for obj in sorted(group.objects,key=lambda o:o.name):
        if 'socket' not in obj:continue
        idx=bmap[obj.parent_bone]
        nodes[idx+1].setdefault('children',[]).append(len(nodes))
        nodes.append({'name':obj['socket'],'translation':list(obj.location+Vector((0,bones[idx].length,0))),
            'rotation':quat(obj.rotation_euler.to_quaternion()),'extras':{'socket':True}})
    # Packed pixels are authored in Blender. Use the identical resources in every compatible slot.
    maps=[];imageIndex={}
    def texture(im,slot):
        if im.name not in imageIndex:
            if not im.packed_file:raise ValueError('Pack all PNGs first')
            imageIndex[im.name]=len(images)
            textures.append({'source':len(images)})
            images.append({'name':im.name,'mimeType':'image/png','bufferView':view(im.packed_file.data)})
            maps.append({'name':im.name,'slot':slot,'space':'sRGB' if slot=='baseColor' else 'linear','size':list(im.size),'source':'embedded'})
        return {'index':imageIndex[im.name]}
    materialIds={}
    def material(mat):
        if mat.name in materialIds:return materialIds[mat.name]
        matNodes=mat.node_tree.nodes
        bs=next(n for n in matNodes if n.type=='BSDF_PRINCIPLED')
        def val(k):
            i=bs.inputs[k]
            return i.links[0].from_node.inputs[1].default_value if i.is_linked else i.default_value
        pbr={'metallicFactor':val('Metallic'),'roughnessFactor':val('Roughness')}
        for n in matNodes:
            if n.type!='TEX_IMAGE':continue
            slot='metallicRoughness' if n.image.colorspace_settings.name=='Non-Color' else 'baseColor'
            pbr[slot+'Texture']=texture(n.image,slot)
        m={'name':mat.name,'pbrMetallicRoughness':pbr,'doubleSided':True}
        if mat['surface']=='Tide':m['emissiveFactor']=list(bs.inputs['Emission Color'].default_value)[:3]
        materialIds[mat.name]=len(materials);materials.append(m)
        return len(materials)-1
    # Preserve removable equipment as independent mesh nodes. Batch other clothing by material.
    batches={};inventory=[];limits=[[100]*3,[-100]*3];degenerate=0
    for obj in sorted(group.objects,key=lambda o:o.name):
        if obj.type!='MESH':continue
        mesh=obj.data;M=obj.matrix_local.copy()
        assert all(m.type=='ARMATURE' for m in obj.modifiers),'Bake non-skin modifiers in an export copy'
        mesh.calc_loop_triangles()
        inventory.append({'part':obj['part'],'triangles':len(mesh.loop_triangles),'removable':bool(obj['removable'])})
        name=obj['part'] if obj['removable'] else 'Body'
        part=batches.setdefault(name,{})
        indices=[bmap[g.name] for g in obj.vertex_groups]
        mats=[material(m) for m in mesh.materials]
        uv=mesh.uv_layers.active.data;colors=mesh.color_attributes['Tint'].data
        nm=M.to_3x3().inverted().transposed()
        cache={}
        for t in mesh.loop_triangles:
            if t.area<1e-12:degenerate+=1;continue
            record=part.setdefault(mats[t.material_index],({},[],[]))
            lookup,verts,tris=record
            for vi,li in zip(t.vertices,t.loops):
                u,v=uv[li].uv
                vk=(obj.name,vi,u,v)
                if vk not in lookup:
                    if vi not in cache:
                        vertex=mesh.vertices[vi];p=game(M@vertex.co)
                        for i in range(3):
                            limits[0][i]=min(limits[0][i],p[i]);limits[1][i]=max(limits[1][i],p[i])
                        normal=game((nm@vertex.normal).normalized())
                        weights=[(indices[g.group],g.weight) for g in vertex.groups if g.weight>0]
                        assert 0<len(weights)<=4
                        wt=weights+[(0,0)]*(4-len(weights))
                        cache[vi]=(p,normal,list(colors[vi].color[:3]),[a for a,b in wt],[b for a,b in wt])
                    lookup[vk]=len(verts);verts.append((*cache[vi],(u,1-v)))
                tris.append([lookup[vk]])
    triangles=0;props={}
    for name in sorted(batches):
        prim=[]
        for mat,(lookup,verts,tris) in sorted(batches[name].items()):
            attrs={}
            for i,(att,kind) in enumerate([('POSITION','VEC3'),('NORMAL','VEC3'),('COLOR_0','VEC3'),('JOINTS_0','VEC4'),('WEIGHTS_0','VEC4'),('TEXCOORD_0','VEC2')]):
                attrs[att]=accessor([v[i] for v in verts],kind,5121 if i==3 else 5126,i==0,34962)
            prim.append({'attributes':attrs,'material':mat,'indices':accessor(tris,'SCALAR',5123 if len(verts)<65536 else 5125,target=34963)})
            triangles+=len(tris)//3
        node='SM_'+key+'_'+name
        if name!='Body':props[name]=node
        roots.append(len(nodes));nodes.append({'name':node,'mesh':len(meshes),'skin':0})
        meshes.append({'name':node,'primitives':prim})
    # Evaluate the saved actions, retaining bind-space rotations. Unsupported translation or scale edits fail explicitly.
    a=arm.animation_data
    for action in sorted(bpy.data.actions,key=lambda ac:ac.name):
        if action.get('actor')!=key:continue
        a.action=action;a.action_slot=action.slots[0]
        length=action['duration'];frames=sorted(set(range(0,length+1,3))|{length})
        poses=[[] for b in bones]
        for tick in frames:
            scene.frame_set(tick+1)
            for k,bone in enumerate(bones):
                pose=arm.pose.bones[bone.name]
                if pose.location.length>.0001 or (pose.scale-Vector((1,1,1))).length>.0001:raise ValueError('Only rotations are animated')
                q=pose.rotation_quaternion.normalized()
                poses[k].append(quat(q))
        time=accessor([[f/60] for f in frames],'SCALAR',bounds=True)
        clip={'name':action['clip'],'channels':[],'samplers':[]}
        for k,values in enumerate(poses):
            clip['channels'].append({'target':{'node':k+1,'path':'rotation'},'sampler':k})
            clip['samplers'].append({'input':time,'output':accessor(values,'VEC4'),'interpolation':'LINEAR'})
        clips.append(clip)
        a.action=None
    scene.frame_set(1)
    doc={'asset':{'version':'2.0','generator':'ASTRA / Strait Studio 1.0'},'scene':0,'scenes':[{'nodes':roots}],
         'nodes':nodes,'meshes':meshes,'skins':[skin],'animations':clips,'materials':materials,'images':images,
         'textures':textures,'bufferViews':views,'accessors':accessors,'buffers':[{'byteLength':len(buf)}]}
    def chunk(data,tag,pad):
        data+=pad*(-len(data)%4)
        return struct.pack('<I',len(data))+tag+data
    block=chunk(json.dumps(doc,separators=(',',':'),allow_nan=False).encode(),b'JSON',b' ')+chunk(buf,b'BIN\0',b'\0')
    data=struct.pack('<4sII',b'glTF',2,12+len(block))+block
    meta={'id':label,'version':'0.6.0','profile':'strait-v1','file':label+'.glb','format':'glTF 2.0','proxy':True,
        'source':'art/source/strait/Strait.blend','creator':'ASTRA project / original proxy geometry and materials by Codex',
        'permission':'Original ASTRA study based on supplied panels. May be used, modified and distributed with this project.',
        'intendedUse':'Chapter I optional development proxy and local review only',
        'targets':['Arun' if role=='Arun' else 'shade'],'units':'metres',
        'axisConversion':{'up':'+Y','forward':'-Z','handedness':'right','toGame':'identity','scale':1,'fromBlender':'x,z,-y'},
        'root':'RigRoot','skeleton':{'root':'Hips','joints':list(bmap)},'sockets':{'weapon':'Weapon_R','offhand':'Offhand_L'},
        'actions':[{'id':c['name'],'clip':c['name'],'loop':c['name'] in ('idle','stride')} for c in clips],
        'bounds':{'min':limits[0],'max':limits[1]},'collision':{'shape':'capsule','radius':.34,'height':1.9,'origin':'feet'},
        'materialSlots':list(materialIds),'textures':maps,'lods':[{'level':level,'mesh':meshes[0]['name'],'triangles':triangles}],
        'budget':{'triangles':13000 if level else 38000,'materials':6,'textureBytes':740000 if not level else 180000},
        'parts':inventory,'props':props}
    if degenerate:raise ValueError(f'{degenerate} tiny faces on {key}')
    (OUT/meta['file']).write_bytes(data)
    (OUT/(label+'.json')).write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8')
    print(label,triangles,len(materials),len(data),flush=True)
for group in scene.collection.children:
    if 'actor' in group:write(group)
