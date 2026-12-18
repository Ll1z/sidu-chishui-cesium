"""Convert the supplied OBJ and its diffuse textures into a self-contained glTF."""
import json,zipfile,struct
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]
z=zipfile.ZipFile(root/'stationary_browning_m2.zip')
data=bytearray()
g=dict(asset={'version':'2.0'},scenes=[{'nodes':[0]}],scene=0,nodes=[{'mesh':0}],meshes=[{'primitives':[]}],bufferViews=[],accessors=[],materials=[],textures=[],images=[])
def view(b):
    g['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(b)))
    data.extend(b)
    data.extend(bytes(-len(data)%4))
    return len(g['bufferViews'])-1
def attr(a):
    a=np.asarray(a,'<f4')
    g['accessors'].append(dict(bufferView=view(a.tobytes()),componentType=5126,count=len(a),type='VEC'+str(a.shape[1]),min=a.min(0).tolist(),max=a.max(0).tolist()))
    return len(g['accessors'])-1
faces={}
for line in z.read('stationary_browning_m2.mtl').decode().splitlines():
    if line.startswith('newmtl '): name=line.split()[1]
    if line.startswith('map_Kd '):
        i=len(faces)
        faces[name]=[]
        g['images'].append(dict(bufferView=view(z.read(line.split()[1])),mimeType='image/jpeg'))
        g['textures'].append(dict(source=i))
        g['materials'].append(dict(doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=dict(index=i),metallicFactor=.15,roughnessFactor=.84)))
v=[];uv=[]
for line in z.read('stationary_browning_m2.obj').decode().splitlines():
    t=line.split()
    if not t:continue
    if t[0]=='v':v.append(list(map(float,t[1:4])))
    if t[0]=='vt':uv.append([float(t[1]),1-float(t[2])])
    if t[0]=='usemtl':f=faces[t[1]]
    if t[0]=='f':
        for j in range(2,len(t)-1):f.extend([t[1],t[j],t[j+1]])
v=np.array(v);v[:,1]-=v[:,1].min()
for i,f in enumerate(faces.values()):
    a,b=np.array([list(map(int,x.split('/')[:2])) for x in f]).T-1
    p=v[a]
    n=np.cross(p[1::3]-p[::3],p[2::3]-p[::3])
    n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
    g['meshes'][0]['primitives'].append(dict(material=i,attributes=dict(POSITION=attr(p),NORMAL=attr(n.repeat(3,0)),TEXCOORD_0=attr(np.array(uv)[b]))))
g['buffers']=[dict(byteLength=len(data))]
j=json.dumps(g).encode();j+=b' '*(-len(j)%4)
(root/'public/assets/m2.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(data),len(j),b'JSON')+j+struct.pack('<I4s',len(data),b'BIN\0')+data)
