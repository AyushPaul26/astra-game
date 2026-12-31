"""Create a separate, editable Dope Sheet handoff from the game keys. Run via dev/action/make-scene.cjs."""
import json, math, sys
from pathlib import Path
import bpy
from mathutils import Euler

args=sys.argv[sys.argv.index('--')+1:]
source,out,report=map(Path,args)
clips=json.loads(source.read_text(encoding='utf8'))['clips']
assert Path(bpy.data.filepath).resolve().name=='Strait.blend' and out.name=='Arun-keys.blend'
assert not out.exists(), 'Save a fresh copy to avoid replacing animator work'
scene=bpy.context.scene
scene.render.fps=60
scene.render.fps_base=1
scene.frame_start=1
arm=bpy.data.objects['Rig_Arun_L0']
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
bpy.context.view_layer.objects.active=arm
for group in scene.collection.children:
    if group.get('actor'):
        group.hide_viewport=group.get('actor')!='Arun' or group.get('lod')!=0
animation=arm.animation_data_create()
scene['notes']='Stage 07 / Arun blocking studies. Select AN_Arun_ actions. Solver, weapon and secondary springs live in the game. Frame 1 is 0 s. Original Stage 06 scene is separate.'
scene['source']='assets/animations/arun-study.js'
def frame(t):return 1+t*60
def mark(action,time,name):
    marker=action.pose_markers.new(name)
    marker.frame=round(frame(time))
for name,c in clips.items():
    action=bpy.data.actions.new('AN_Arun_'+name)
    action.use_fake_user=True
    action['study']=True
    action['clip']=name
    action['seconds']=c['duration']
    action['stride_metres']=c.get('length',0.)
    action['timing_seconds']=json.dumps(c.get('events',{}))
    action['lunge_metres']=json.dumps(c.get('lunge',[]))
    action['grip_and_bow_keys']=json.dumps([[row[0]]+row[27:] for row in c['frames']])
    action['loop']=bool(c.get('loop'))
    animation.action=action
    for event,time in c.get('events',{}).items():mark(action,time,event)
    for side,window in zip(('L','R'),c.get('plants',[])):
        mark(action,window[0]*c['duration'],side+' plant')
        mark(action,window[1]*c['duration'],side+' lift')
    last={}
    for t,*row in c['frames']:
        def rotate(bone,xyz,order='ZYX'):
            b=arm.pose.bones[bone]
            b.rotation_mode='QUATERNION'
            q=Euler(tuple(map(math.radians,xyz)),order).to_quaternion()
            if bone in last and q.dot(last[bone])<0:q.negate()
            last[bone]=q.copy()
            b.rotation_quaternion=q
            b.keyframe_insert('rotation_quaternion',frame=frame(t),group=bone)
        for part,offset in [('Hips',0),('Chest',4),('Head',7)]:rotate(part,row[offset:offset+3])
        pelvis=arm.pose.bones['Hips']
        pelvis.location=(0,row[3],0)
        pelvis.keyframe_insert('location',frame=frame(t),group='Hips')
        for s,i in [('L',0),('R',4)]:
            rotate('Thigh_'+s,(row[10+i],0,row[13+i]))
            rotate('Shin_'+s,(row[11+i],0,0))
            rotate('Foot_'+s,(row[12+i],0,0))
            rotate('Arm_'+s,row[18+i:21+i],'ZXY')
            rotate('Elbow_'+s,(row[21+i],0,0))
            rotate('Hand_'+s,(0,0,0))
    animation.action=None
animation.action=bpy.data.actions['AN_Arun_walk']
scene.frame_end=round(frame(clips['walk']['duration']))
scene.frame_set(1)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.region_3d.view_location=(arm.location.x,0,1.06)
            space.region_3d.view_distance=3.65
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(out),load_ui=False)
arm=bpy.data.objects['Rig_Arun_L0']
results={}
for name,c in clips.items():
    action=bpy.data.actions['AN_Arun_'+name]
    assert action.use_fake_user and action['clip']==name
    assert len(action.pose_markers)==len(c.get('events',{}))+2*len(c.get('plants',[]))
    arm.animation_data.action=action
    assert abs(action.frame_range[1]-frame(c['duration']))<.002
    error=0.
    for t,*row in c['frames']:
        f=frame(t)
        bpy.context.scene.frame_set(math.floor(f),subframe=f-math.floor(f))
        bone=arm.pose.bones['Hips']
        error=max(error,abs(bone.location.y-row[3]))
    assert error<.0001,(name,error)
    results[name]=dict(end=action.frame_range[1],markers=len(action.pose_markers),maxHipError=error)
report.write_text(json.dumps(dict(blender=bpy.app.version_string,actions=results),indent=2)+'\n')
print('Reopened',len(results),'Arun actions',flush=True)
