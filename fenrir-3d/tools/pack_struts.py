"""After build_struts.py run with Python, numpy and DracoPy 2.2.
Compress only the rigid joint mesh, keeping the skin's bind matrices lossless.
"""
from pathlib import Path
import json
import struct
import numpy as np
import DracoPy

path = Path(__file__).resolve().parents[1]/'dist/assets/linkage.glb'
raw = path.read_bytes()
n = struct.unpack_from('<I', raw, 12)[0]
g = json.loads(raw[20:20+n])
buf = raw[28+n:]
mesh = g['meshes'][0]['primitives'][0]
attrs = mesh['attributes']
acc = g['accessors']

def read(i):
    a = acc[i]
    v = g['bufferViews'][a['bufferView']]
    return np.frombuffer(buf, dtype={5121:'B',5123:'H',5126:'f'}[a['componentType']],
        offset=v.get('byteOffset',0), count=a['count']*{'VEC3':3,'VEC4':4,'MAT4':16,'SCALAR':1}[a['type']]).reshape(a['count'],-1)

pos = read(attrs['POSITION'])
faces = read(mesh['indices']).reshape(-1,3)
colors = read(attrs['COLOR_0'])
assert colors.dtype == np.uint16
compressed = DracoPy.encode(pos.astype(float),faces,quantization_bits=14,
    normal_quantization_bits=9,compression_level=9,normals=read(attrs['NORMAL']).astype(float),
    generic_attributes={2:np.rint(colors/257.).astype('B'),3:read(attrs['JOINTS_0']),4:read(attrs['WEIGHTS_0'])})
decoded = DracoPy.decode(compressed)
assert len(decoded.points)==len(pos) and len(decoded.faces)==len(faces)
ids = {a['attribute_type']:a['unique_id'] for a in decoded.attributes}
ext = 'KHR_draco_mesh_compression'
g['extensionsUsed'] = g['extensionsRequired'] = [ext]
mesh['extensions'] = {ext:dict(bufferView=0,attributes=dict(POSITION=ids[0],NORMAL=ids[1],COLOR_0=2,JOINTS_0=3,WEIGHTS_0=4))}
acc[attrs['COLOR_0']]['componentType']=5121
acc[attrs['POSITION']].update(min=decoded.points.min(0).tolist(),max=decoded.points.max(0).tolist())
for i in [*attrs.values(),mesh['indices']]:
    del acc[i]['bufferView']
bind = g['skins'][0]['inverseBindMatrices']
matrices = read(bind).tobytes()
acc[bind]['bufferView']=1
data = compressed + bytes(-len(compressed)%4)
g['bufferViews'] = [dict(buffer=0,byteOffset=0,byteLength=len(compressed)),
                    dict(buffer=0,byteOffset=len(data),byteLength=len(matrices))]
data += matrices
g['buffers'][0]['byteLength']=len(data)
meta=json.dumps(g,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')+meta+struct.pack('<I4s',len(data),b'BIN\0')+data)
print(path.stat().st_size)
