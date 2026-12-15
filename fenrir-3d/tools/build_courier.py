"""Build the original Rainport courier in metres, +Z forward. Python 3 + Pillow."""
from math import cos,sin,pi,copysign,sqrt
from io import BytesIO
from pathlib import Path
import struct,json
from PIL import Image

# Compact colour / ORM / emission atlas, shared by all rigid skin islands.
palette=[
 ('182536',.65,.08,None), ('334a63',.84,.08,None), ('e4e8df',.42,.25,None),
 ('91a5b7',.43,.52,None), ('101822',.45,.22,None), ('102e43',.16,.73,None),
 ('ffb02f',.68,.06,None), ('e26222',.63,.11,None), ('8effff',.23,.26,'25dffc'),
 ('205575',.26,.58,None), ('fff0cb',.46,.22,None), ('bc3f15',.69,.09,None)]
ink,navy,ivory,steel,black,glass,gold,orange,light,blue,bone,rust=range(len(palette))
points=[];normals=[];indices=[];skins=[];uvs=[];bones=[];rest=[];nodes=[]
def joint(name,parent,x,y,z):
    i=len(nodes);pos=(x,y,z)
    if parent is not None:
        nodes[parent].setdefault('children',[]).append(i)
    nodes.append(dict(name=name,translation=[a-b for a,b in zip(pos,rest[parent] if parent is not None else (0,0,0))]))
    bones.append(i);rest.append(pos)
    return i

hip=joint('Hips',None,0,.935,0)
body=joint('Body',hip,0,1.008,0)
head=joint('Helmet',body,0,1.485,0)
def vertex(j,c,p):
    points.append(p);normals.append([0.,0.,0.]);skins.append((j,0,0,0))
    uvs.append(((c+.5)/len(palette),.5))
    return len(points)-1
def tri(a,b,c):
    indices.extend([a,b,c])
    x,y,z=[v-u for v,u in zip(points[b],points[a])]
    l,m,n=[v-u for v,u in zip(points[c],points[a])]
    for p in (a,b,c):
        v=normals[p];v[0]+=y*n-z*m;v[1]+=z*l-x*n;v[2]+=x*m-y*l
def signed(t,p):return copysign(abs(t)**p,t)
def loft(j,c,x,z,rings,p=.8,n=12,rot=0,cy=0):
    # height, half width, half depth, optional fore/aft and lateral offset
    for k,(y,w,d,*offset) in enumerate(rings):
        start=len(points)
        for a in range(n):
            t=2*pi*a/n
            u=w*signed(cos(t),p)+(offset[1] if len(offset)>1 else 0)
            dz=d*signed(sin(t),p)+(offset[0] if offset else 0)
            vertex(j,c,(x+u*cos(rot)-(y-cy)*sin(rot),cy+u*sin(rot)+(y-cy)*cos(rot),z+dz))
        for a in range(n):
            i=start+a;m=start+(a+1)%n
            if k:tri(i-n,i,m);tri(i-n,m,m-n)
        for a in range(1,n-1):
            if k==0:tri(start,start+a,start+a+1)
            if k==len(rings)-1:tri(start,start+a+1,start+a)
def panel(j,c,x,y,z,w,h,d,rot=0,bevel=.12):
    u=w/2;v=d/2;b=min(u,v,h/2)*bevel
    lo=y-h/2;hi=y+h/2
    loft(j,c,x,z,[(lo,u-b,v-b),(lo+b,u,v),(hi-b,u,v),(hi,u-b,v-b)],.24,8,rot,y)
def band(j,c,x,y,z,w,h,d):
    loft(j,c,x,z,[(y-h/2,.91*w,.91*d),(y-h*.32,w,d),(y+h*.32,w,d),(y+h/2,.93*w,.93*d)])
# Flex suit, jacket and utility belt.
loft(hip,ink,0,0,[(.845,.118,.07),(.9,.164,.105),(.972,.152,.102),(1.062,.131,.081)])
loft(body,navy,0,0,[(.96,.145,.10),(1.04,.14,.095),(1.12,.134,.084),(1.29,.184,.122,.006),(1.376,.197,.097),(1.439,.092,.076)])
loft(body,ivory,0,0,[(1.11,.142,.092),(1.135,.144,.096),(1.28,.19,.13,.006),(1.35,.202,.121),(1.41,.155,.092),(1.438,.08,.062)])
panel(body,ink,0,1.264,.127,.091,.142,.032)
panel(body,blue,0,1.289,.148,.072,.065,.014)
panel(body,light,0,1.293,.157,.043,.011,.006)
band(hip,black,0,.99,0,.165,.061,.118)
panel(hip,steel,0,.986,.121,.075,.049,.018)
panel(hip,gold,0,.987,.132,.042,.023,.011)
for s in (-1,1):
    panel(hip,navy,s*.149,.959,-.017,.063,.109,.125)
    panel(hip,steel,s*.153,.982,-.015,.063,.019,.125)
    panel(body,ink,s*.108,1.273,.112,.037,.212,.046,-s*.18)
    panel(body,gold,s*.107,1.269,.138,.025,.054,.009,-s*.18)
    panel(body,black,s*.11,1.09,.068,.052,.098,.048,s*.22)
# Soft collar and segmented flying scarf, offset clear of the pack.
loft(body,rust,0,0,[(1.348,.126,.108),(1.4,.151,.131),(1.492,.111,.098)])
loft(body,orange,0,0,[(1.365,.102,.139,.006),(1.404,.149,.148),(1.436,.144,.145),(1.474,.127,.133)])
band(body,gold,0,1.452,0,.144,.042,.14)
panel(body,orange,.12,1.433,-.132,.086,.082,.08,.3)
prev=body
for i in range(4):
    x=.134+i*.051;y=1.433-i*.118;z=-.16-i*.061
    j=joint('Ribbon'+str(i),prev,x,y,z);prev=j
    loft(j,[orange,gold,gold,orange][i],x,z,[(y-.123,.052,.011,-.064,.054),(y-.071,.049,.014,-.036,.031),(y+.005,.05,.011)],.35,8)
    if i==3:panel(j,bone,x+.032,y-.077,z-.051,.10,.014,.008,.39)
# Sealed helmet, smoked curved visor, side receivers and crown stripe.
loft(head,black,0,0,[(1.446,.064,.081),(1.498,.103,.111,.016),(1.609,.125,.14,.004),(1.715,.092,.1)],.84,20)
loft(head,ivory,0,0,[(1.47,.072,.086,.038),(1.511,.107,.14,.012),(1.577,.117,.135),(1.637,.107,.125)],.68,16)
loft(head,glass,0,.026,[(1.532,.091,.127),(1.557,.12,.14),(1.63,.126,.149),(1.68,.113,.13)],.66,20)
loft(head,ivory,0,-.013,[(1.633,.133,.154),(1.67,.137,.16),(1.716,.123,.141),(1.752,.082,.103),(1.764,.043,.072)],.82,20)
panel(head,ink,0,1.645,.124,.24,.021,.112)
panel(head,gold,0,1.757,-.006,.046,.018,.179)
panel(head,navy,0,1.544,-.117,.161,.092,.04)
panel(head,light,0,1.556,-.14,.114,.012,.009)
panel(head,black,0,1.501,.152,.088,.041,.018)
for i in range(-2,3):
    panel(head,steel,i*.014,1.502,.163,.006,.026,.004)
for i in (-1,1):
    panel(head,navy,i*.113,1.662,.087,.018,.028,.042,i*.35)
    panel(head,steel,i*.103,1.605,-.104,.026,.077,.041,i*.05)
    panel(body,ink,i*.09,1.071,-.255,.022,.068,.013)
    panel(body,steel,i*.09,1.069,-.264,.031,.015,.007)
for s in (-1,1):
    panel(head,blue,s*.047,1.596,.168,.086,.028,.012,s*.16)
    panel(head,light,s*.045,1.592,.176,.063,.008,.005,s*.16)
    panel(head,ink,s*.126,1.59,-.027,.038,.118,.101)
    panel(head,steel,s*.147,1.59,-.027,.014,.083,.067)
    panel(head,gold,s*.155,1.6,-.027,.007,.041,.04)
# Pack with hard shell, recessed lamp and a raised 07 insignia.
panel(body,black,0,1.206,-.144,.324,.392,.134)
panel(body,ivory,0,1.219,-.195,.293,.345,.105,bevel=.38)
panel(body,ink,0,1.218,-.245,.238,.264,.026)
panel(body,light,0,1.324,-.263,.191,.016,.01)
panel(body,orange,0,1.081,-.246,.226,.044,.027)
for s in (-1,1):
    panel(body,steel,s*.151,1.19,-.176,.042,.224,.112)
    panel(body,gold,s*.152,1.245,-.179,.043,.048,.118)
for x,y,w,h,r in [(.048,1.27,.063,.016,0),(.048,1.166,.063,.016,0),(.079,1.218,.015,.113,0),(.017,1.218,.015,.113,0),(-.048,1.27,.074,.016,0),(-.058,1.216,.016,.12,.37)]:
    panel(body,bone,x,y,-.265,w,h,.008,r)
for s,label in [(-1,'R'),(1,'L')]:
    x=s*.104
    leg=joint('Thigh'+label,hip,x,.935,0)
    shin=joint('Shin'+label,leg,x,.51,0)
    shoe=joint('Boot'+label,shin,x,.097,0)
    loft(leg,navy,x,0,[(.484,.056,.062),(.59,.067,.073),(.693,.078,.081),(.813,.09,.098),(.924,.092,.096),(.96,.066,.065)])
    band(leg,ink,x,.714,0,.084,.048,.094)
    panel(leg,ink,x+s*.07,.763,0,.048,.168,.121)
    panel(leg,steel,x+s*.096,.803,0,.013,.042,.12)
    panel(leg,gold,x+s*.104,.765,0,.008,.055,.026)
    loft(shin,ink,x,0,[(.086,.055,.074),(.165,.05,.055),(.37,.069,.082,-.014),(.481,.058,.066),(.547,.06,.064)])
    panel(shin,steel,x,.507,.059,.11,.119,.044,bevel=.55)
    panel(shin,black,x,.504,.083,.082,.087,.022)
    loft(shin,ivory,x,.02,[(.19,.051,.05),(.232,.059,.053),(.403,.071,.063),(.433,.058,.057)])
    band(shin,gold,x,.212,0,.062,.037,.079)
    panel(shin,navy,x,.33,.082,.019,.127,.014)
    panel(shin,light,x,.362,.09,.008,.044,.004)
    panel(shin,steel,x,.343,-.087,.08,.05,.02)
    for i in range(2):
        band(shin,navy,x,.249+i*.034,0,.064,.013,.077)
    # Boots
    loft(shoe,black,x,0,[(.013,.064,.141,.052),(.04,.069,.148,.052),(.084,.065,.134,.043),(.131,.058,.089,.002),(.168,.054,.062)],.58)
    band(shoe,steel,x,.028,.054,.071,.029,.15)
    band(shoe,black,x,.01,.054,.07,.02,.151)
    panel(shoe,orange,x,.068,-.088,.081,.026,.022)
    # Articulated arms and gloves
    x=s*.228
    arm=joint('Arm'+label,body,x,1.369,0)
    fore=joint('Elbow'+label,arm,x,1.069,0)
    loft(arm,navy,x,0,[(1.024,.04,.042),(1.102,.056,.058),(1.247,.066,.072),(1.347,.072,.081),(1.41,.05,.046)])
    loft(arm,ivory,x,0,[(1.251,.071,.081),(1.279,.08,.093),(1.37,.08,.09),(1.414,.057,.077),(1.431,.032,.049)])
    panel(arm,ink,x+s*.073,1.34,0,.025,.083,.09)
    panel(arm,gold,x+s*.085,1.341,.008,.008,.055,.013)
    panel(arm,light,x+s*.085,1.341,-.014,.008,.055,.009)
    band(arm,orange,x,1.238,0,.071,.037,.078)
    band(arm,black,x,1.081,0,.058,.064,.067)
    loft(fore,ink,x,0,[(.84,.037,.04),(.937,.054,.061),(1.012,.063,.067),(1.09,.048,.047)])
    panel(fore,ivory,x+s*.041,.961,0,.051,.157,.097)
    band(fore,steel,x,.879,0,.054,.041,.053)
    band(fore,light,x,.865,0,.055,.012,.053)
    loft(fore,black,x,0,[(.721,.026,.034,.026),(.747,.042,.048,.014),(.79,.045,.055,.009),(.862,.039,.044)])
    panel(fore,navy,x-s*.023,.799,.045,.044,.072,.033,s*.25)
    for y in [.749,.769,.789]:panel(fore,steel,x+s*.042,y,.025,.012,.012,.048)

# One skinned draw call; no game-specific decoder or shader is required.
def unit(v):
    l=sqrt(sum(i*i for i in v)) or 1
    return tuple(i/l for i in v)
data=bytearray();views=[];accessors=[]
def blob(raw):
    while len(data)%4:data.append(0)
    views.append(dict(buffer=0,byteOffset=len(data),byteLength=len(raw)));data.extend(raw)
    return len(views)-1
def attr(values,fmt,code,kind,**extra):
    view=blob(b''.join(struct.pack('<'+fmt,*v) for v in values))
    accessors.append(dict(bufferView=view,componentType=code,count=len(values),type=kind,**extra))
    return len(accessors)-1
attrs=dict(POSITION=attr(points,'3f',5126,'VEC3',min=list(map(min,zip(*points))),max=list(map(max,zip(*points)))),
           NORMAL=attr([unit(v) for v in normals],'3f',5126,'VEC3'),
           TEXCOORD_0=attr(uvs,'2f',5126,'VEC2'),JOINTS_0=attr(skins,'4B',5121,'VEC4'),
           WEIGHTS_0=attr([(255,0,0,0)]*len(points),'4B',5121,'VEC4',normalized=True))
prim=dict(attributes=attrs,indices=attr([(i,) for i in indices],'H',5123,'SCALAR'),material=0)
ibm=attr([(1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1) for x,y,z in rest],'16f',5126,'MAT4')
textures=[];images=[]
for layer in range(3):
    img=Image.new('RGB',(len(palette),1))
    for i,(hexcode,r,m,emission) in enumerate(palette):
        img.putpixel((i,0),[tuple(bytes.fromhex(hexcode)),(255,round(r*255),round(m*255)),tuple(bytes.fromhex(emission or '000000'))][layer])
    raw=BytesIO();img.save(raw,'PNG')
    images.append(dict(bufferView=blob(raw.getvalue()),mimeType='image/png'))
    textures.append(dict(sampler=0,source=layer))
mat=dict(name='Rainproof ceramic',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=1)),
         emissiveTexture=dict(index=2),emissiveFactor=[1,1,1])
nodes.append(dict(name='Courier07',mesh=0,skin=0))
while len(data)%4:data.append(0)
doc=dict(asset=dict(version='2.0',generator='Fenrir • Rainport'),scene=0,scenes=[dict(nodes=[0,len(nodes)-1])],
    nodes=nodes,buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=accessors,
    meshes=[dict(primitives=[prim])],skins=[dict(inverseBindMatrices=ibm,joints=bones,skeleton=0)],
    images=images,textures=textures,materials=[mat],samplers=[dict(magFilter=9728,minFilter=9728)])
header=json.dumps(doc,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
out=struct.pack('<III',0x46546c67,2,28+len(data)+len(header))+struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(data),b'BIN\0')+data
(Path(__file__).resolve().parents[1]/'dist/assets/courier07.glb').write_bytes(out)
print(len(points),'vertices,',len(indices)//3,'triangles,',len(bones),'joints,',len(out),'bytes')
