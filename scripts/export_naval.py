"""Run Blender in background with SF40_Unarmed.blend open and this script via -P."""
import bpy
from pathlib import Path
src=Path(bpy.data.filepath)
assert src.name=='SF40_Unarmed.blend'
out=Path.cwd()/'public/assets/naval'
out.mkdir(exist_ok=True)
def export(objects,name):
    bpy.ops.object.select_all(action='DESELECT')
    used=set()
    for o in objects:
        o.select_set(True)
        for m in o.data.materials:
            if not m or m in used or not m.node_tree:continue
            used.add(m)
            shader=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if not shader:continue
            for slot in ('Specular IOR Level','Metallic','Roughness','Normal'):
                for link in list(shader.inputs[slot].links):m.node_tree.links.remove(link)
            shader.inputs['Roughness'].default_value=.84
            shader.inputs['Metallic'].default_value=0
            base=shader.inputs['Base Color']
            if base.is_linked:
                m.node_tree.links.new(base.links[0].from_socket,shader.inputs['Emission Color'])
                shader.inputs['Emission Strength'].default_value=.13
            for n in m.node_tree.nodes:
                if n.type=='TEX_IMAGE' and n.image and n.outputs[0].is_linked:
                    image=n.image
                    w,h=image.size
                    if max(w,h)>1536:
                        k=1536/max(w,h)
                        image.scale(round(w*k),round(h*k))
                        image.pack()
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),use_selection=True,
        export_format='GLB',export_animations=False,export_yup=True,export_cameras=False,
        export_lights=False,export_image_format='AUTO',export_apply=True)
export([o for o in bpy.context.scene.objects if o.type=='MESH' and not o.hide_render and not o.hide_get()],'sf40-pontoon')
for i in range(1,5):
    obj=src.parent/f'fishboat{i}_shop'/f'fishboat{i}_shop.obj'
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.obj_import(filepath=str(obj))
    export(list(bpy.context.selected_objects),f'fishboat-{i}')
