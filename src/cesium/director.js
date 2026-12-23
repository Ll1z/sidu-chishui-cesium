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
    const span = Math.max(800, cue.at - previousAt);
    const duration = Math.min(3200, span * 0.65);
    if (ms < cue.at - duration) break;
    if (ms < cue.at) {
      pose = reduced.matches ? pose : glide(pose, cue.camera, 1 - (cue.at - ms) / duration);
      break;
    }
    previousAt = cue.at;
    pose = cue.camera;
  }
  if (scene.orbit && !reduced.matches) {
    const total = Math.max(1000, scene.duration || 10000);
    const t = Math.max(0, Math.min(1, ms / total));
    // Smooth sinusoidal-eased continuous orbit sweep around the valley center
    const k = t * t * (3 - 2 * t);
    const deg = scene.orbit.degrees ?? 0;
    const pitchDelta = scene.orbit.pitchDelta ?? 0;
    const rangeFactor = scene.orbit.rangeScale
      ? Math.pow(scene.orbit.rangeScale, k)
      : 1;
    pose = {
      ...pose,
      heading: pose.heading + deg * k,
      pitch: pose.pitch + pitchDelta * k,
      range: pose.range * rangeFactor,
    };
  }
  return pose;
}

export function directShot(viewer, battle, scene, elapsed, bridge = null) {
  const raw = shotAt(scene, elapsed);
  const rawHeight =
    scene.camera.height != null
      ? raw.height
      : battle.elevation(raw.lon, raw.lat) * (scene.exaggeration ?? 1);
  let pose = { ...raw, height: rawHeight };
  if (
    bridge?.fromPose &&
    bridge.duration > 0 &&
    elapsed < bridge.duration &&
    !reduced.matches
  ) {
    const t = Math.max(0, Math.min(1, elapsed / bridge.duration));
    pose = glide(bridge.fromPose, pose, t);
  }
  const { lon, lat, heading, pitch, range, height } = pose;
  const target = C.Cartesian3.fromDegrees(lon, lat, height);
  const canvas = viewer.canvas;
  const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  const fit = Math.max(1, aspect / 2.1, Math.min(1.65, 0.86 / aspect));
  viewer.camera.lookAt(target, new C.HeadingPitchRange(
    C.Math.toRadians(heading), C.Math.toRadians(pitch), range * fit,
  ));
  // Return to world coordinates to keep free orbit and globe picking available.
  viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
  battle.labelsDirty = true;
  viewer.scene.requestRender();
}
