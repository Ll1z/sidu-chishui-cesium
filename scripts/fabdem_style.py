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
