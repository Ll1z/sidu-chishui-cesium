import bpy,os,math
from pathlib import Path
from mathutils import Matrix,Vector
from math import sin,cos,pi,radians
src=Path(bpy.data.filepath).parent
out=Path.cwd()/'models'
out.mkdir(exist_ok=True)
sc=bpy.context.scene
if bpy.context.mode!='OBJECT':bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
meshes=[o for o in sc.objects if o.type=='MESH']
for o in meshes:
 o.hide_set(False);o.hide_viewport=False;o.select_set(True)
 for mat in o.data.materials:
  if mat.get('repaired'):continue
  nodes=mat.node_tree.nodes
  for n in nodes:
   if n.type=='TEX_IMAGE' and n.image:
    file=src/'textures'/(n.image.name.split(".jpg")[0]+".jpg")
    if file.is_file():
     n.image.filepath=str(file);n.image.reload()
     if not n.image.packed_file:n.image.pack()
  # Preserve the painted uniform in shadow without losing directional lighting.
  shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
  base=shader.inputs['Base Color']
  if base.is_linked:
   mat.node_tree.links.new(base.links[0].from_socket,shader.inputs['Emission Color'])
   shader.inputs['Emission Strength'].default_value=.24
  mat['repaired']=True
bpy.context.view_layer.objects.active=meshes[0]
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
rig=bpy.data.armatures.new('MarchSkeleton')
ob=bpy.data.objects.new('RedArmy1935',rig);sc.collection.objects.link(ob)
bpy.context.view_layer.objects.active=ob
ob.select_set(True);ob.show_in_front=True;rig.display_type='STICK'
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,a,b,parent=None):
 e=rig.edit_bones.new(name);e.head=a;e.tail=b
 if parent:e.parent=rig.edit_bones[parent]
bone('Pelvis',(0,0,.91),(0,0,1.08))
bone('Spine',(0,0,1.08),(0,0,1.51),'Pelvis')
bone('Head',(0,0,1.51),(0,0,1.8),'Spine')
for s,k in [(1,'.R'),(-1,'.L')]:
 bone('Thigh'+k,(0,s*.108,.925),(-.024,s*.135,.5),'Pelvis')
 bone('Shin'+k,(-.024,s*.135,.5),(.01,s*.16,.102),'Thigh'+k)
 bone('Foot'+k,(.01,s*.16,.102),(-.165,s*.16,.04),'Shin'+k)
 bone('Arm'+k,(0,s*.188,1.465),(0,s*.421,1.287),'Spine')
 bone('Forearm'+k,(0,s*.421,1.287),(-.1,s*.63,1.082),'Arm'+k)
bpy.ops.object.mode_set(mode='OBJECT')
def ramp(x,a,b):
 t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)
for o in meshes:
 name=o.name.split('#')[-1]
 if 'AKS' in name:
  # Sling the detached prop beside the pack.
  o.data.transform(Matrix.Translation((.275,.17,1.32))@Matrix.Rotation(radians(74),4,'X')@Matrix.Translation((0,-1.166,-1.396)))
 groups={b.name:o.vertex_groups.new(name=b.name) for b in rig.bones}
 for v in o.data.vertices:
  x,y,z=v.co;k='.R' if y>0 else '.L';u=abs(y)
  w={'Spine':1}
  if 'head' in name or 'taristan' in name:w={'Head':1}
  if 'body00' in name:
   if u>.31:
    elbow=ramp(u,.365,.477);w={'Arm'+k:1-elbow,'Forearm'+k:elbow}
   elif z<1.035:
    leg=ramp(z,1.025,.855);shin=ramp(z,.585,.425);foot=ramp(z,.16,.065)
    w={'Pelvis':1-leg,'Thigh'+k:leg-shin,'Shin'+k:shin-foot,'Foot'+k:foot}
   elif u>.154 and z>1.04:
    arm=ramp(u,.154,.253);elbow=ramp(u,.365,.477)
    w={'Spine':1-arm,'Arm'+k:arm-elbow,'Forearm'+k:elbow}
   else:
    h=ramp(z,1.495,1.57);w={'Spine':1-h,'Head':h}
  elif 'eq3' in name:w={'Pelvis':1}
  for g,t in w.items():
   if t>0:groups[g].add([v.index],t,'REPLACE')
 o.parent=ob;o.modifiers.new('March','ARMATURE').object=ob
ob.rotation_euler.z=pi/2
sc.render.fps=30;sc.frame_start=1;sc.frame_end=30
def pose(name,rot,offset=None):
 b=ob.pose.bones[name];basis=b.bone.matrix_local.to_3x3()
 q=(basis.inverted()@rot.to_3x3()@basis).to_quaternion()
 if b.rotation_quaternion.dot(q)<0:q.negate()
 b.rotation_quaternion=q;b.keyframe_insert('rotation_quaternion',frame=f)
 if offset is not None:
  b.location=offset;b.keyframe_insert('location',frame=f)
def R(axis,d):return Matrix.Rotation(radians(d),4,axis)
for f in range(1,32):
 t=(f-1)*2*pi/30
 pose('Pelvis',R('Z',3*cos(t)),(0,-.038-.026*cos(2*t),-.018*sin(t)))
 pose('Spine',R('Z',-7*cos(t))@R('Y',-4))
 pose('Head',R('Z',3*cos(t))@R('Y',3))
 for sign,k in [(1,'.R'),(-1,'.L')]:
  a=t+(pi if sign<0 else 0)
  swing=max(0,-sin(a))
  thigh=24*cos(a)+4+14*swing
  bend=8+39*swing+5*max(0,sin(a))
  pose('Thigh'+k,R('Y',thigh))
  pose('Shin'+k,R('Y',-bend))
  pose('Foot'+k,R('Y',bend-thigh-12*swing))
  pose('Arm'+k,R('Y',-22*cos(a)-6)@R('X',-sign*47))
  pose('Forearm'+k,R('Y',19+5*cos(a)))
ob.animation_data.action.name='March'
sc.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'cn_red_1935_march.blend'),relative_remap=True)
bpy.ops.export_scene.gltf(filepath=str(Path.cwd()/'public/assets/soldier-1935.glb'),use_selection=True,export_format='GLB',export_animations=True,export_frame_range=False,export_force_sampling=True,export_yup=True)
