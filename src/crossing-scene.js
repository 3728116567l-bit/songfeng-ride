import * as T from 'three';
import { crossing, signs, pedestrianPose } from './crossing.js';
import { signFace } from './street-signs.js';
import { place } from './props.js';
import { group, line, ball, box, mesh, loft, paint, bake } from './shapes.js';

function createPost(parent, sign) {
  const { s, side, base, height, width, type } = sign;
  const post = place(group(parent), s, side, 0, false);
  post.rotation.y -= 0.18;
  const steel = paint(0xb0bcc0, 50);
  line(post, [0, -0.28, -0.08], [0, base + height - 0.15, -0.08], 0.059, steel, 0.054);
  line(post, [0, 0, -0.08], [0, 0.29, -0.08], 0.105, 0x596672, 0.083);
  for (const y of [base + 0.24, base + height - 0.27]) {
    box(post, [0, y, -0.052], [0.28, 0.095, 0.095], steel);
  }
  bake(post, false);
  const map = new T.CanvasTexture(signFace(type));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const face = new T.MeshBasicMaterial({ map, alphaTest: 0.45 });
  const panel = mesh(post, new T.PlaneGeometry(width, height), face, [0, base + height / 2, 0.012]);
  panel.castShadow = true;
  return post;
}

function walker(parent) {
  const root = group(parent), torso = group(root);
  const denim = paint(0x263c58, 6), boots = paint(0x23334c, 7);
  const jacket = paint(0xe8471e, 7), trim = paint(0xffbb2b, 6);
  const skin = paint(0xd79062, 8), hair = paint(0x39261e, 7), ivory = paint(0xfff4dc, 8);

  // The walker faces local -Z. The pack, cap, sleeves and cuffs give a
  // readable side silhouette even when the figure is only a few pixels tall.
  loft(torso, [
    [0, -0.04, 0, 0.159, 0.124], [0, 0.04, 0, 0.173, 0.128],
    [0, 0.23, -0.02, 0.157, 0.13], [0, 0.40, -0.036, 0.201, 0.138],
    [0, 0.50, -0.038, 0.186, 0.107], [0, 0.55, -0.04, 0.08, 0.082],
  ], jacket);
  ball(torso, [0, 0.49, 0.04], [0.169, 0.086, 0.125], jacket);
  ball(torso, [0, 0.264, 0.151], [0.155, 0.224, 0.103], denim);
  ball(torso, [0, 0.19, 0.213], [0.13, 0.1, 0.062], boots);
  line(torso, [-0.115, 0.238, 0.252], [0.115, 0.238, 0.252], 0.011, trim);
  for (const d of [-1, 1]) {
    line(torso, [d * 0.13, 0.516, 0.025], [d * 0.131, 0.263, -0.136], 0.024, denim);
    line(torso, [d * 0.131, 0.263, -0.136], [d * 0.162, 0.149, 0.09], 0.018, denim);
  }
  line(torso, [0, 0.51, -0.038], [0, 0.66, -0.055], 0.065, skin);
  ball(torso, [0, 0.702, -0.068], [0.105, 0.143, 0.115], skin);
  ball(torso, [0, 0.74, -0.019], [0.11, 0.125, 0.095], hair);
  ball(torso, [0, 0.702, -0.182], [0.022, 0.025, 0.025], skin);
  for (const d of [-1, 1]) {
    ball(torso, [d * 0.104, 0.703, -0.045], [0.019, 0.032, 0.019], skin);
    ball(torso, [d * 0.07, 0.729, -0.151], [0.008, 0.009, 0.008], hair);
  }
  ball(torso, [0, 0.807, -0.059], [0.123, 0.091, 0.131], trim);
  ball(torso, [0, 0.778, -0.171], [0.105, 0.015, 0.108], trim);
  bake(torso);

  const limbs = [-1, 1].map((d) => {
    const arm = group(torso, [d * 0.194, 0.42, -0.044]);
    ball(arm, [0, 0, 0], [0.079, 0.083, 0.083], jacket);
    line(arm, [0, 0, 0], [d * 0.016, -0.282, 0.042], 0.077, jacket, 0.058);
    line(arm, [d * 0.016, -0.282, 0.042], [d * 0.01, -0.513, -0.065], 0.061, jacket, 0.042);
    line(arm, [d * 0.011, -0.463, -0.043], [d * 0.01, -0.491, -0.057], 0.048, ivory);
    ball(arm, [d * 0.01, -0.563, -0.086], [0.04, 0.075, 0.044], skin);
    const thigh = group(root);
    line(thigh, [0, 0, 0], [0, -0.43, 0], 0.102, denim, 0.072);
    ball(thigh, [0, -0.43, 0], [0.072, 0.072, 0.072], denim);
    const shin = group(root);
    line(shin, [0, 0, 0], [0, -0.417, 0], 0.069, denim, 0.054);
    line(shin, [0, -0.356, 0], [0, -0.403, 0], 0.057, 0x4b6981);
    const shoe = group(root);
    ball(shoe, [0, -0.016, -0.057], [0.064, 0.061, 0.139], ivory);
    ball(shoe, [0, -0.066, -0.062], [0.065, 0.021, 0.141], boots);
    line(shoe, [d * 0.055, -0.028, 0], [d * 0.055, -0.004, -0.065], 0.009, jacket);
    for (const part of [arm, thigh, shin, shoe]) bake(part);
    return { d, arm, thigh, shin, shoe };
  });

  return (progress) => {
    const { side, stride, hip, legs } = pedestrianPose(progress);
    place(root, crossing.center, side, 0.008, false);
    root.rotation.y -= Math.PI / 2;
    torso.position.y = hip;
    torso.rotation.y = -0.088 * stride;
    for (const [i, { d, arm, thigh, shin, shoe }] of limbs.entries()) {
      const { forward, kneeX, kneeY, foot, lift } = legs[i];
      const x = d * 0.089;
      arm.rotation.x = -d * stride * 0.46;
      thigh.position.set(x, hip, 0);
      thigh.rotation.x = Math.atan2(kneeX, hip - kneeY);
      shin.position.set(x, kneeY, -kneeX);
      shin.rotation.x = Math.atan2(forward - kneeX, kneeY - foot);
      shoe.position.set(x, foot, -forward);
      shoe.rotation.x = -0.19 * lift * lift;
    }
    return side;
  };
}

export function createCrossing(world, uniforms) {
  const root = group(world);
  const boards = signs.map((sign) => createPost(root, sign));
  const pedestrian = group(root);
  const pose = walker(pedestrian);
  return (ride) => {
    root.visible = ride.s >= crossing.firstSight && ride.s <= crossing.exit + 8;
    if (!root.visible) return;
    for (let i = 0; i < signs.length; i++) {
      const sign = signs[i];
      boards[i].visible = ride.s >= sign.reveal && ride.s < sign.s + 6;
    }
    pedestrian.visible = ride.s >= crossing.center - 82;
    if (pedestrian.visible) uniforms.uWalker.value = pose(ride.walk);
  };
}
