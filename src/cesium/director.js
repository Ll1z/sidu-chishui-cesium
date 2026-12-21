const C = window.Cesium;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function glide(a, b, t) {
  const k = t * t * (3 - 2 * t);
  const turn = ((b.heading - a.heading + 540) % 360) - 180;
  return {
    height: C.Math.lerp(a.height ?? 0, b.height ?? 0, k),
    lon: C.Math.lerp(a.lon, b.lon, k),
    lat: C.Math.lerp(a.lat, b.lat, k),
    heading: a.heading + turn * k,
    pitch: C.Math.lerp(a.pitch, b.pitch, k),
    range: a.range * Math.pow(b.range / a.range, k),
  };
}

// All poses are evaluated against the narration clock, including pauses and speed changes.
export function shotAt(scene, ms) {
  let pose = scene.camera, previousAt = 0;
  for (const cue of scene.shots || scene.cues || []) {
    if (!cue.camera) continue;
    const duration = Math.min(3600, cue.at * 0.7, scene.shots ? cue.at - previousAt : Infinity);
    if (ms < cue.at - duration) break;
    if (ms < cue.at)
      return reduced.matches ? pose : glide(pose, cue.camera, 1 - (cue.at - ms) / duration);
    previousAt = cue.at;
    pose = cue.camera;
  }
  return pose;
}

export function directShot(viewer, battle, scene, elapsed) {
  const { lon, lat, heading, pitch, range, height: shotHeight } = shotAt(scene, elapsed);
  const height = scene.camera.height != null ? shotHeight : battle.elevation(lon, lat) * (scene.exaggeration ?? 1);
  const target = C.Cartesian3.fromDegrees(lon, lat, height);
  const canvas = viewer.canvas;
  const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  const fit = Math.max(1, aspect / 2.1, Math.min(1.65, 0.86 / aspect));
  viewer.camera.lookAt(target, new C.HeadingPitchRange(
    C.Math.toRadians(heading), C.Math.toRadians(pitch), range * fit,
  ));
  // Return to world coordinates to keep free orbit and globe picking available.
  viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
  viewer.scene.requestRender();
}
