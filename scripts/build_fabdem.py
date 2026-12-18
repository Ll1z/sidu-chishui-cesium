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
x = ((west-103.65 + np.arange(w)/3600)*1999/4.7).astype("f")
y = ((29.7-north + np.arange(h)/3600)*1539/3.4).astype("f")
background = cv2.remap(region, *np.meshgrid(x, y), cv2.INTER_LINEAR)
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

def relief(z, alpha, west, north, dx, dy, name):
    # Rendering only. Keep the original grid for Cesium and route heights.
    surface = gaussian_filter(z, 1.6)
    def light(grid):
        a, b = np.gradient(grid, dy*111000, dx*98200)
        return (a+b)*0.65/np.sqrt(1+a*a+b*b)

    shade = 72*light(surface) + 55*light(gaussian_filter(z, 7))
    # Approximate perpendicular distance to each contour in texels.
    # Gaussian coverage avoids threshold stair-steps. Fade tightly packed lines.
    contour = gaussian_filter(z, 2.2)
    slope = np.hypot(*np.gradient(contour))
    lines = np.zeros_like(z)
    for interval, strength, width in [(200, 12, 0.85), (1000, 10, 1.15)]:
        distance = (contour + interval/2) % interval - interval/2
        distance /= np.maximum(0.5, slope)
        coverage = np.exp(-0.5*(distance/width)**2)
        lines += strength*coverage*np.minimum(1, slope/1.5)/(1+(5*slope/interval)**2)
    shade -= gaussian_filter(lines, 0.65)

    colors = [[151,181,141],[189,201,155],[223,217,181],[204,182,147],[168,151,130],[238,229,206]]
    palette = PchipInterpolator([200,650,1000,1450,2000,2800], colors)
    h, w = z.shape
    im = np.empty((h,w,4), np.uint8)
    for start in range(0,h,128):
        rows = slice(start,start+128)
        rgb = palette(np.clip(surface[rows],200,2800)) + shade[rows,:,None]
        im[rows,:,:3] = np.rint(np.clip(rgb[:,:,::-1],0,255))
    im[:,:,3] = np.rint(255*alpha)
    # Rasterise only existing river geometry, preserving polygon holes.
    def ring(coords):
        return np.rint([[(x-west)/dx,(north-y)/dy] for x,y,*_ in coords]).astype(np.int32)

    water = np.zeros((h,w), np.uint8)
    for feature in json.loads((public/"data/river.geojson").read_text(encoding="utf8"))["features"]:
        g = feature["geometry"]
        if not g:
            continue
        c = g["coordinates"]
        if g["type"] == "LineString":
            cv2.polylines(water,[ring(c)],False,255,2,cv2.LINE_AA)
        else:
            for poly in ([c] if g["type"] == "Polygon" else c):
                cv2.fillPoly(water,[ring(r) for r in poly],255,cv2.LINE_AA)
    mask = water > 0
    weight = water[mask,None]/255
    im[mask,:3] = im[mask,:3]*(1-weight) + weight*[158,123,39]
    ok, encoded = cv2.imencode(".webp",im,[cv2.IMWRITE_WEBP_QUALITY,96])
    assert ok
    (public/"assets"/name).write_bytes(encoded.tobytes())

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
