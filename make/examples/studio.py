import math
import bpy
from pathlib import Path
from mathutils import Vector
d=Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=10
s.view_settings.exposure=-1.35
s.cycles.use_denoising=True
s.render.resolution_percentage=100
s.view_settings.look='AgX - Medium High Contrast'
s.world=bpy.data.worlds.new('Ambient')
s.world.color=(.21,.24,.3)
def aim(ob,target):ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,power,color,w,h):
 bpy.ops.object.light_add(type='AREA',location=pos);a=bpy.context.object;a.name=name;aim(a,(0,0,.2));a.data.shape='RECTANGLE';a.data.size=w;a.data.size_y=h;a.data.energy=power;a.data.color=color
light('Amber',(-.66,-.55,.76),26,(1,.78,.56),.36,1.25)
light('Silver',(.46,-.46,.05),16,(.75,.87,1),.16,1.68)
light('Window',(-.18,-1,.23),8,(1,.95,.9),.20,1.4)
light('Rim',(.35,.1,.65),18,(1,.77,.43),.25,.72)
light('Reverse',(-.45,.73,.2),28,(.8,.89,1),.45,1.5)
bpy.ops.mesh.primitive_plane_add(size=8,location=(0,.085,0),rotation=(math.pi/2,0,0))
back=bpy.context.object;back.name='Slate'
m=bpy.data.materials.new('Slate');m.use_nodes=True;m.node_tree.nodes.get('Principled BSDF').inputs[0].default_value=(.012,.021,.039,1);m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.96;back.data.materials.append(m)
def camera(name,x,y,z,width,w,h):
 bpy.ops.object.camera_add(location=(x,y,z));cam=bpy.context.object;cam.name=name;aim(cam,(0,0,z));cam.data.type='ORTHO';cam.data.ortho_scale=width
 s.camera=cam;s.render.resolution_x=w;s.render.resolution_y=h;s.render.filepath=str(d/(name+'.png'))
 if name=='Sol':bpy.ops.wm.save_as_mainfile(filepath=str(d/'Marfim.blend'))
 bpy.ops.render.render(write_still=True)

for name in ['Marfim','Leve']:
 bpy.ops.object.select_all(action='DESELECT')
 bpy.ops.import_scene.gltf(filepath=str(d/(name+'.glb')))
 parts=list(bpy.context.selected_objects)
 camera(name+'-detalhe',.64,-2,.301,.335,840,840)
 if name=='Marfim':
  back.hide_render=True
  camera('Verso',-1.4,2,.301,.345,720,720)
  back.hide_render=False
 for ob in parts:bpy.data.objects.remove(ob,do_unlink=True)
