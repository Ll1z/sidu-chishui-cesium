"""Build 3 arcsecond overview tiles. Highest priority core stays at 1 arcsecond."""
import gzip,json,re
from fabdem_style import public,relief,np,tifffile,cv2

def build_extent():
    root=public/'terrain'
    catalog=root/'catalog.json'
    old=[d for d in json.loads(catalog.read_text()) if not d['name'].startswith('extent-')]
    tiles={tuple(map(int,re.match(r'N(\d+)E(\d+)',p.name).groups())):p for p in root.glob('N*E*_FABDEM_V1-2.tif')}
    assert tiles
    n=1200
    region=np.fromfile(root/'region.bin','<i2').reshape(1540,2000).astype('f')
    grids={}
    for (lat,lon),p in tiles.items():
        with tifffile.TiffFile(p) as src:
            m=src.geotiff_metadata
            assert m['GeographicTypeGeoKey']==4326 and m['ModelTiepoint'][3:5]==[lon,lat+1]
            raw=src.asarray()
            assert raw.shape==(3600,3600) and 0<raw.min()<raw.max()<6000
            grids[lat,lon]=cv2.GaussianBlur(raw.astype('f'),(7,7),1.25)[::3,::3].copy()
    items=[]
    y,x=np.mgrid[0:n+1,0:n+1].astype('f')/n
    for (lat,lon),grid in sorted(grids.items()):
        name=f'extent-N{lat}E{lon}'
        z=np.pad(grid,((0,1),(0,1)),mode='edge')
        if (lat,lon+1) in grids:z[:-1,-1]=grids[lat,lon+1][:,0]
        if (lat-1,lon) in grids:z[-1,:-1]=grids[lat-1,lon][0]
        if (lat-1,lon+1) in grids:z[-1,-1]=grids[lat-1,lon+1][0,0]
        a=np.ones_like(z)
        for dy in [-1,0,1]:
            for dx in [-1,0,1]:
                if (lat+dy,lon+dx) in grids:continue
                d=np.maximum({-1:x,0:0,1:1-x}[dx],{-1:1-y,0:0,1:y}[dy])
                a=np.minimum(a,d*10)
        a=a*a*(3-2*a)
        bg=cv2.remap(region,((lon-103.65)+x)*1999/4.7,((28.7-lat)+y)*1539/3.4,cv2.INTER_LINEAR)
        z=bg+a*(z-bg)
        delta=np.rint(z).astype('<i2')
        delta[:,1:]-=delta[:,:-1]
        (root/(name+'.bin')).write_bytes(gzip.compress(delta.tobytes(),6,mtime=0))
        relief(z,a,lon,lat+1,1/n,1/n,name+'.webp')
        items.append(dict(name=name,w=n+1,h=n+1,box=[lon,lat,lon+1,lat+1],encoding='gzip-delta16',relief=name+'.webp'))
        print(name,flush=True)
    catalog.write_text(json.dumps(old[:1]+items+old[1:])+'\n')

if __name__=='__main__':build_extent()
