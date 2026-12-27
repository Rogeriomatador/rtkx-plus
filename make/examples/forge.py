import bpy,bmesh,json,sys,math
from pathlib import Path
from mathutils import Vector
d=Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=26
s.view_settings.exposure=-1.45
s.cycles.use_denoising=True
s.cycles.max_bounces=5
s.render.resolution_percentage=100
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.world=bpy.data.worlds.new('Ambient')
s.world.use_nodes=True
s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.21,.24,.30,1)
data=json.loads((d/'data.json').read_text())
mats={}
for name,col,metal,rough in [
 ('ouro',(.83,.59,.295),1,.29),('luz',(1,.75,.37),1,.17),('aco',(.68,.73,.81),1,.21),('fio',(.94,.95,.99),.96,.15),('osso',(.86,.77,.63),.04,.36),('safira',(.003,.018,.072),.34,.12)]:
 m=bpy.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes;bs=n.get('Principled BSDF')
 for key,value in [('Base Color',(*col,1)),('Metallic',metal),('Roughness',rough)]:bs.inputs[key].default_value=value
 if name=='safira':
  bs.inputs['IOR'].default_value=1.77
  bs.inputs['Coat Weight'].default_value=.8
 mats[name]=m
for i,p in enumerate(data['parts']):
 mesh=bpy.data.meshes.new(p['name'])
 verts=[((a+.049285)/49.285,(b-110)/49.285,(c-28.56)/49.285) for a,b,c in p['vertices']]
 mesh.from_pydata(verts,[],p['faces']);mesh.validate()
 bm=bmesh.new();bm.from_mesh(mesh)
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
 for f in bm.faces:f.smooth=p['material']!='safira'
 for e in bm.edges:e.smooth=e.calc_face_angle(0)<.66
 bm.to_mesh(mesh);bm.free()
 ob=bpy.data.objects.new(p['name']+' '+p['material'],mesh)
 s.collection.objects.link(ob)
 ob.data.materials.append(mats[p['material']])
 if len(verts)<350 and p['name'] in ('Lamina','Guarda'):
  mod=ob.modifiers.new('Edge polish','BEVEL');mod.width=.00031;mod.segments=2;mod.limit_method='ANGLE';mod.angle_limit=.70;mod.harden_normals=True
 ob.select_set(True)
# Apply edge finish before batching by material and component.
batches={}
for ob in list(s.objects):
 bpy.context.view_layer.objects.active=ob
 for mod in list(ob.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
 batches.setdefault(ob.name.split('.')[0],[]).append(ob)
for name,items in batches.items():
 if len(items)<2:continue
 bpy.ops.object.select_all(action='DESELECT')
 for ob in items:ob.select_set(True)
 bpy.context.view_layer.objects.active=items[0]
 bpy.ops.object.join()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(d/'Marfim.glb'),export_apply=True,use_selection=True,export_cameras=False,export_lights=False)
sword=list(s.objects)
for ob in sword:
 if 'safira' in ob.name:continue
 mod=ob.modifiers.new('Compact','DECIMATE')
 mod.ratio=.54 if ob.name.startswith('Lamina') else .31
 mod.use_collapse_triangulate=True
bpy.ops.export_scene.gltf(filepath=str(d/'Leve.glb'),export_apply=True,use_selection=True,export_cameras=False,export_lights=False)
for ob in sword:
 for mod in list(ob.modifiers):ob.modifiers.remove(mod)
for name,m in mats.items():
 if name=='safira':continue
 n=m.node_tree.nodes;link=m.node_tree.links.new
 bs=n.get('Principled BSDF')
 tex=n.new('ShaderNodeTexCoord');tex.location=(-1100,-180)
 v=n.new('ShaderNodeVectorMath');v.operation='MULTIPLY';v.location=(-860,-210)
 v.inputs[1].default_value=(1,1,.04 if name in ('aco','fio') else .8)
 noise=n.new('ShaderNodeTexNoise');noise.location=(-650,-200);noise.inputs['Scale'].default_value=4200 if name!='osso' else 1500
 bump=n.new('ShaderNodeBump');bump.location=(-370,-160);bump.inputs['Strength'].default_value=.17;bump.inputs['Distance'].default_value=.000023
 link(tex.outputs['Object'],v.inputs[0]);link(v.outputs[0],noise.inputs[0]);link(noise.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
def aim(ob,target):ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,power,color,w,h):
 bpy.ops.object.light_add(type='AREA',location=pos);a=bpy.context.object;a.name=name;aim(a,(0,0,.2));a.data.shape='RECTANGLE';a.data.size=w;a.data.size_y=h;a.data.energy=power;a.data.color=color
light('Amber',(-.66,-.55,.76),26,(1,.78,.56),.36,1.25)
light('Silver',(.46,-.46,.05),16,(.75,.87,1),.16,1.68)
light('Window',(-.18,-1,.23),8,(1,.95,.9),.20,1.4)
light('Rim',(.35,.1,.65),18,(1,.77,.43),.25,.72)
light('Reverse',(-.45,.73,.2),28,(.8,.89,1),.45,1.5)
# Gallery
for a in list(s.objects):
 if a.type=='LIGHT':a.data.energy*=.10
s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.23,.23,.24,1)
s.view_settings.exposure=-.7
light('Glint',(.37,-.78,-.15),4,(1,.94,.84),.125,.82)
def stone(name,rough):
 m=bpy.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes;L=m.node_tree.links.new;bs=n.get('Principled BSDF')
 tc=n.new('ShaderNodeTexCoord');tc.location=(-960,100)
 noise=n.new('ShaderNodeTexNoise');noise.location=(-720,100)
 noise.inputs['Scale'].default_value=36;noise.inputs['Detail'].default_value=8;noise.inputs['Roughness'].default_value=.68
 L(tc.outputs['Object'],noise.inputs[0])
 r=n.new('ShaderNodeValToRGB');r.location=(-460,190)
 a,b=r.color_ramp.elements;a.position=.26;b.position=.72;a.color=(.455,.414,.375,1);b.color=(.79,.735,.68,1)
 L(noise.outputs[0],r.inputs[0]);L(r.outputs[0],bs.inputs[0])
 bump=n.new('ShaderNodeBump');bump.location=(-400,-110);bump.inputs['Strength'].default_value=.24;bump.inputs['Distance'].default_value=.0009
 L(noise.outputs[0],bump.inputs['Height']);L(bump.outputs[0],bs.inputs['Normal'])
 bs.inputs['Roughness'].default_value=rough
 return m
wall=stone('Travertino',.73);floor=stone('Marmore',.105)
def block(name,p,size,m,bevel=.001):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p)
 ob=bpy.context.object;ob.name=name;ob.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 ob.data.materials.append(m)
 if bevel:
  mod=ob.modifiers.new('Chamfer','BEVEL');mod.width=bevel;mod.segments=3
 return ob
block('Parede',(0,.112,0),(2,.04,2),wall)
block('Piso',(0,0,-.601),(3,3,.04),floor)
for side in [-1,1]:
 for x,w,y in [(.365,.125,.057),(.289,.02,.037),(.316,.015,.029),(.348,.013,.02)]:
  block('Friso',(side*x,y+.078,.1),(w,.09,1.6),wall,.0018)
 for x in [.278,.302]:
  block('Filete',(side*x,.069,.1),(.003,.006,1.6),mats['ouro'])
 height=.164 if side<0 else .201
 block('Base',(side*.353,.042,-.581+height/2),(.156,.144,height),wall,.003)
 block('Cimalha',(side*.353,.042,-.581+height-.006),(.158,.146,.009),floor)
bpy.ops.object.light_add(type='SUN',location=(1.32,-1,.83))
sun=bpy.context.object;aim(sun,(0,0,0));sun.data.energy=16;sun.data.angle=.041;sun.data.color=(1,.915,.82)
for z,w in [(.80,.30),(.465,.042),(-.034,.082),(-.255,.028),(-.58,.152)]:
 ob=block('Brise',(.66,-.5,.391+z),(2,.009,w),wall,0)
 ob.rotation_euler.y=-.76;ob.visible_camera=False;ob.visible_glossy=False
bpy.ops.object.camera_add(location=(0,-2.232,-.011))
cam=bpy.context.object;cam.name='Galeria';aim(cam,(0,0,-.011));cam.data.sensor_fit='VERTICAL';cam.data.angle=math.radians(32)
s.camera=cam;s.render.resolution_x=720;s.render.resolution_y=1280;s.render.filepath=str(d/'Galeria.png')
bpy.ops.wm.save_as_mainfile(filepath=str(d/'Galeria.blend'))
bpy.ops.render.render(write_still=True)
