"""Blender 4.3: blender -b --python tools/build_struts.py (from project root).
All dimensions use the main GLB's metre-scale bind pose, +Z forward.
"""
from pathlib import Path
from math import sin, cos, pi
import bpy
from mathutils import Vector as V
bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, paint, groups = [], [], [], {}
graphite, gun, steel, ivory, ruby, copper, cyan = (
    0x212431,0x454c59,0xa9b7c6,0xe9e6e0,0xaf1f2e,0xd29343,0x35d6ed)
def linear(col):
    return tuple(((((col>>s)&255)/255+.055)/1.055)**2.4 for s in (16,8,0))+(1.,)
def xyz(p):
    return (p[0]*side,-p[2],p[1])
def drum(center,axis,r,depth,color,n=12,edge=.015):
    # Turn a chamfered pin or sleeve around its own axis.
    unit=V(axis).normalized()
    x=unit.orthogonal().normalized()
    y=unit.cross(x)
    start=len(verts)
    rings=[(r,-depth/2),(r,depth/2)]
    if edge:
        e=min(edge,depth*.32,r*.23)
        rings=[(r-e,-depth/2),(r,-depth/2+e),(r,depth/2-e),(r-e,depth/2)]
    for rad,z in rings:
        for i in range(n):
            a=2*pi*i/n
            p=V(center)+z*unit+rad*(x*cos(a)+y*sin(a))
            groups.setdefault(bone+suffix,[]).append(len(verts))
            verts.append(xyz(p))
            paint.append(linear(color))
    def face(ids):
        faces.append(ids if side>0 else ids[::-1])
    face(list(range(start,start+n))[::-1])
    for ring in range(len(rings)-1):
        k=start+n*ring
        for i in range(n):
            a,b=k+i,k+(i+1)%n
            face([a,b,b+n,a+n])
    face(list(range(len(verts)-n,len(verts))))
def pin(p,rad,depth):
    p=V(p)
    for off,r,d,c,n in [(0,1,depth,graphite,12),(.035,.85,.09,steel,12),
                       (.085,.66,.06,gun,10),(.124,.39,.05,copper,6)]:
        drum(p+V((off,0,0)),(1,0,0),rad*r,d,c,n)
for side,suffix in [(1,'L'),(-1,'R')]:
    bone='Cuff'
    # Turned lock rings on the red damper. Keep the factory red band visible.
    for y,r,d,c in [(5.53,.351,.19,gun),(5.65,.344,.076,steel),
                    (5.96,.322,.066,graphite),(6.36,.326,.065,graphite),
                    (7.14,.362,.115,gun),(7.06,.337,.043,copper)]:
        drum((4.52-.066*(y-6.1),y,-1.035),(0,1,0),r,d,c,14)
    axis=V((1,0,-.14)).normalized()
    ctr=V((5.78,4.45,-1.105))
    for at,r,d,c,n in [(-.075,.43,.22,graphite,16),(.033,.391,.09,ivory,16),
                       (.088,.33,.066,gun,16),(.125,.249,.057,graphite,12),
                       (.16,.183,.04,cyan,12),(.187,.128,.051,steel,6),
                       (.216,.064,.014,graphite,6)]:
        drum(ctr+axis*at,axis,r,d,c,n)
    for i in range(6):
        a=pi*i/3
        drum(ctr+axis*.126+V((0,.293*cos(a),.293*sin(a))),axis,.028,.035,steel,6,0)
    # The anchor eyes are fixed to different bones. The cylinder floats between them.
    a,b=V((5.84,3.04,-1.31)),V((6.55,1.42,1.11))
    drum(a-V((.31,0,0)),(1,0,0),.217,.76,gun,10)
    pin(a,.245,.16)
    bone='Socket'
    drum(b-V((.24,0,0)),(1,0,0),.196,.56,graphite,10)
    pin(b,.205,.14)
    bone='Claw'
    # Recessed finger rollers at the three distinct root heights.
    for x,y,z in [(4.32,1.655,2.34),(5.32,1.57,2.175),(6.34,1.49,1.94)]:
        tangent=V((1,0,-.21)).normalized()
        center=V((x,y,z))
        drum(center,tangent,.139,.593,gun,12)
        for s in [-1,1]:
            drum(center+tangent*(s*.205),tangent,.165,.116,graphite,10)
            drum(center+tangent*(s*.138),tangent,.155,.036,copper,10,0)
        drum(center,tangent,.146,.18,steel,12)
    bone='Barrel'
    line=b-a
    for t,r,d,c in [(.272,.148,.427,gun),(.13,.17,.101,ivory),
                    (.205,.157,.027,ruby),(.416,.166,.085,graphite),
                    (.467,.166,.022,copper),(.492,.144,.032,steel)]:
        drum(a+line*t,line,r,d*line.length,c,12)
    bone='Ram'
    drum(a+line*.68,line,.091,line.length*.575,steel,12)
    drum(a+line*.917,line,.126,line.length*.072,gun,10)
    drum(a+line*.856,line,.113,line.length*.045,ruby,10)
mesh=bpy.data.meshes.new('Actuator')
mesh.from_pydata(verts,[],faces)
mesh.update()
colors=mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
for elem,c in zip(colors.data,paint):elem.color=c
obj=bpy.data.objects.new('LowerLinkage',mesh)
bpy.context.collection.objects.link(obj)
rig=bpy.data.objects.new('Hardware',bpy.data.armatures.new('HardwareRig'))
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for name in groups:
    joint=rig.data.edit_bones.new(name)
    joint.head=(0,0,0)
    joint.tail=(0,0,1)
bpy.ops.object.mode_set(mode='OBJECT')
obj.parent=rig
obj.modifiers.new('Articulation','ARMATURE').object=rig
for name,ids in groups.items():obj.vertex_groups.new(name=name).add(ids,1,'REPLACE')
out=Path(__file__).resolve().parents[1]/'dist/assets/linkage.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=False,
    export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,
    export_def_bones=True,export_yup=True)
