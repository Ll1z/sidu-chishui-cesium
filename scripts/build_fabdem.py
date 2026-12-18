"""Build core relief from four FABDEM V1-2 point grids. Python + numpy, scipy, tifffile, opencv-python."""
import gzip
import json
from pathlib import Path

import cv2
import numpy as np
import tifffile
from scipy.ndimage import gaussian_filter, distance_transform_edt
from scipy.interpolate import PchipInterpolator

public = Path(__file__).resolve().parents[1] / "public"
root = public / "terrain"
from build_extent import build_extent
build_extent()
# Pixel centres, WGS84. Include all six original local grids.
west, north, w, h = 105.85, 28.5, 4032, 3600
z = np.full((h, w), np.nan, dtype="f")
for lat in (27, 28):
    for lon in (105, 106):
        with tifffile.TiffFile(root / f"N{lat}E{lon}_FABDEM_V1-2.tif") as src:
            m = src.geotiff_metadata
            assert m["GeographicTypeGeoKey"] == 4326 and m["GTRasterTypeGeoKey"] == 2
            assert m["ModelTiepoint"][3:5] == [lon, lat + 1]
            assert np.allclose(m["ModelPixelScale"][:2], 1/3600)
            raw = src.asarray()
            assert raw.shape == (3600, 3600)
            x, y = round((lon-west)*3600), round((north-lat-1)*3600)
            sub = z[max(y,0):y+3600, max(x,0):x+3600]
            i, j = max(-y,0), max(-x,0)
            sub[:] = raw[i:i+sub.shape[0], j:j+sub.shape[1]]
assert np.isfinite(z).all() and 0 < z.min() < z.max() < 4000
# Smoothly match the regional DEM along the outer 120 samples.
region = np.fromfile(root / "region.bin", "<i2").reshape(1540, 2000).astype("f")
# Match the actual overview along the core boundary, including shared edge samples.
base = np.zeros((2401,2401),dtype='f')
for lat in (27,28):
    for lon in (105,106):
        tile = gzip.decompress((root/f"extent-N{lat}E{lon}.bin").read_bytes())
        i,j = (28-lat)*1200,(lon-105)*1200
        base[i:i+1201,j:j+1201] = np.frombuffer(tile,"<i2").reshape(1201,1201).cumsum(1)
x = ((west-105)*1200+np.arange(w)/3).astype("f")
y = ((29-north)*1200+np.arange(h)/3).astype("f")
background = cv2.remap(base, *np.meshgrid(x,y), cv2.INTER_LINEAR)
def fade(n):
    t = np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1])/120)
    return np.float32(t*t*(3-2*t))

alpha = np.outer(fade(h), fade(w))
z = background + alpha*(z-background)
samples = np.rint(z).astype("<i2")
delta = samples.copy()
delta[:, 1:] -= samples[:, :-1]
out = root / "fabdem-core.bin"
out.write_bytes(gzip.compress(delta.tobytes(), compresslevel=6, mtime=0))
assert np.array_equal(np.frombuffer(gzip.decompress(out.read_bytes()), "<i2").reshape(h,w).cumsum(1), samples)

from fabdem_style import relief

relief(z, alpha, west, north, 1/3600, 1/3600, "fabdem-core.webp")

# Rebuild the surrounding layer on its existing georeferenced pixel grid.
region = region[tuple(distance_transform_edt(region < 0, return_distances=False, return_indices=True))]
rx = 420 + np.arange(2304, dtype="f")/2
ry = 390 + np.arange(1800, dtype="f")/2
outer = cv2.remap(region, *np.meshgrid(rx,ry), cv2.INTER_CUBIC)
yy, xx = np.ogrid[-1:1:1800j,-1:1:2304j]
t = np.clip((1-(xx**4+yy**4)**0.25)/0.43,0,1)
dx, dy = 4.7/1999, 3.4/1539
relief(outer, t*t*(3-2*t), 103.65+420*dx, 29.7-390*dy, dx/2, dy/2, "chishui-relief.webp")

catalog = root / "catalog.json"
items = [d for d in json.loads(catalog.read_text()) if d["name"] != "fabdem-core"]
items.append(dict(name="fabdem-core",box=[west,north-(h-1)/3600,west+(w-1)/3600,north],
                  w=w,h=h,encoding="gzip-delta16",relief="fabdem-core.webp"))
catalog.write_text(json.dumps(items)+"\n")
print(out.stat().st_size, samples.min(), samples.max())
