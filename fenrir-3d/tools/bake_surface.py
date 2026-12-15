"""Bake Fenrir material channels. Pass the original v3 GLB and destination path.
Requires numpy, scipy and Pillow. No mesh, UV, base color or animation edits.
"""
import sys,io,struct,json
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter as blur
source,out=map(Path,sys.argv[1:])
raw=source.read_bytes()
size=struct.unpack_from('<I',raw,12)[0]
j=json.loads(raw[20:20+size])
buf=raw[28+size:]
views=j['bufferViews']
def block(v):
    start=v.get('byteOffset',0)
    return buf[start:start+v['byteLength']]
blocks=list(map(block,views))
def read(i):
    return np.asarray(Image.open(io.BytesIO(blocks[j['images'][i]['bufferView']])).convert('RGB'),dtype=np.float32)/255
def encode(a):
    stream=io.BytesIO()
    Image.fromarray(np.uint8(np.clip(a*255+.5,0,255))).save(stream,'WEBP',quality=80,method=5)
    return stream.getvalue()
def attach(name,data,sampler):
    index=len(j['images'])
    j['images'].append(dict(bufferView=len(views),mimeType='image/webp',name=name))
    j['textures'].append(dict(extensions={'EXT_texture_webp':dict(source=index)},sampler=sampler))
    views.append(dict(buffer=0))
    blocks.append(encode(data))
    return len(j['textures'])-1
def ramp(a,lo,hi):
    return np.clip((a-lo)/(hi-lo),0,1)
rng=np.random.default_rng(48)
def bake(mat,base,orm):
    rgb=read(base)
    r,g,b=rgb.transpose(2,0,1)
    old=read(orm)
    l=.25*r+.62*g+.13*b
    gold=ramp(r-g,.053,.19)*ramp(g-b,.045,.2)*ramp(r,.28,.55)
    neutral=1-ramp(rgb.max(2)-rgb.min(2),.08,.24)
    ceramic=neutral*ramp(l,.42,.72)
    steel=neutral*ramp(l,.065,.2)*(1-ramp(l,.32,.58))
    # Preserve authored material information while separating dielectric and conductive panels.
    metal=np.maximum(old[:,:,2]*.84,steel*.48)
    metal=metal*(1-.85*ceramic)
    metal+=gold*(.84-metal)
    rough=.53+.28*(old[:,:,1]-.55)-.14*ceramic-.065*steel
    rough+=gold*(.285-rough)
    noise=rng.standard_normal(l.shape,dtype=np.float32)
    rough+=.045*blur(noise,1.1)+.13*blur(noise,(.25,4))*gold
    if mat==0:
        cyan=ramp(g-r,.15,.42)*ramp(b-r,.17,.42)*ramp(g,.4,.83)
        # Downsample only the lighting mask, keep the 2K color atlas.
        glow=(rgb*cyan[:,:,None]).reshape(1024,2,1024,2,3).mean((1,3))
        j['materials'][0].update(emissiveTexture=dict(index=attach('Core',glow,0)),emissiveFactor=[.26,.68,.84])
    if mat==1:
        y,x=np.indices(l.shape)
        # UV-space grip cuts restricted to load pads. The central pistons remain smooth.
        heel=(x>552)&(x<736)&(abs(y-161)<65)&(l<.159)
        pad=(x>250)&(x<345)&(abs(y-160)<37)&(l>.21)
        toe=(x<111)&(x>28)&(l<.19)&(abs(y-160)<12)
        tread=blur((heel|pad|toe).astype(float),1)
        ribs=ramp(np.cos((x+.54*abs(y-161))*.53),.14,.82)*tread
        height=blur(.62*ramp(l,.1,.25)+.31*gold-.45*ribs,.78)
        dy,dx=np.gradient(height)
        normal=np.stack([-dx*2.85,dy*2.85,np.ones_like(dx)],2)
        normal/=np.linalg.norm(normal,axis=2,keepdims=True)
        j['materials'][1]['normalTexture']=dict(index=attach('Compression ribs',.5+.5*normal,1),scale=.92)
        rough+=tread*(.77-rough)-.13*ribs
        metal*=1-.94*tread
    blocks[j['images'][orm]['bufferView']]=encode(np.stack([old[:,:,0],rough,metal],2))
for params in [(0,1,2),(1,3,4),(2,6,7)]:
    bake(*params)
data=bytearray()
for v,payload in zip(views,blocks):
    v.update(byteOffset=len(data),byteLength=len(payload))
    data.extend(payload)
    data.extend(bytes(-len(data)%4))
j['buffers'][0]['byteLength']=len(data)
meta=json.dumps(j,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
out.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')+meta+struct.pack('<I4s',len(data),b'BIN\0')+data)
print(len(raw),out.stat().st_size)
