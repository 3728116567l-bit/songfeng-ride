// All distances, including the sign positions, are in metres along the road.
const center = 160;
export const crossing = Object.freeze({
  center,
  warning: center - 66,
  limitSign: center - 40,
  firstSight: center - 90,
  secondSight: center - 64,
  startWalk: center - 26,
  checkFrom: center - 20,
  stop: center - 5.5,
  stripeStart: center - 2.2,
  stripeEnd: center + 2.2,
  exit: center + 3.2, // includes the back wheel
  duration: 7.4,
  limit: 15,
});

export const signs = [
  { type: 'warning', s: crossing.warning, reveal: crossing.firstSight, side: 4.95, width: 1.76, height: 2.57, base: 1.02 },
  { type: 'limit', s: crossing.limitSign, reveal: crossing.secondSight, side: 4.87, width: 1.54, height: 1.98, base: 1.08 },
  { type: 'crossing', s: center + 1.65, reveal: center - 55, side: 4.91, width: 1.55, height: 1.55, base: 1.28 },
];

// Limit the approach by the available stopping distance while a pedestrian is
// in the road. Evaluate the rider's speed separately, before applying the brake.
export function yieldToWalker(ride, nextSpeed, dt) {
  const c = crossing;
  if (ride.s < c.startWalk || ride.s >= c.exit) return nextSpeed;
  ride.walk = Math.min(1, ride.walk + dt / c.duration);
  if (ride.s >= c.checkFrom && nextSpeed >= c.limit + 0.05) ride.overLimit = true;
  if (ride.walk === 1) return nextSpeed;

  const metres = Math.max(0, c.stop - ride.s);
  const deceleration = 3.25;
  const safe = Math.max(0, Math.sqrt(2 * deceleration * metres) - deceleration * dt * 0.5) * 3.6;
  if (metres <= 0.02 || nextSpeed > safe) {
    ride.assisted = true;
    ride.braking = true;
    return metres <= 0.02 ? 0 : safe;
  }
  return nextSpeed;
}

// Keep the walk and footfalls synchronized in both renderers.
export function pedestrianPose(progress) {
  const side = -4.64 + 9.28 * progress;
  const phase = progress * Math.PI * 14;
  const motion = Math.min(1, progress * 16, (1 - progress) * 16);
  const stride = Math.sin(phase) * motion;
  const bob = 0.022 * (1 - 2 * stride * stride) * motion;
  const hip = 0.895 + bob;
  const legs = [-1, 1].map((dir) => {
    // Triangular stance keeps the supporting foot on the same painted stripe.
    const lift = Math.max(0, dir * Math.cos(phase)) * motion;
    const forward = 0.331 * dir * (2 / Math.PI) * Math.asin(Math.sin(phase)) * motion;
    const foot = 0.089 + 0.147 * lift * lift;
    const reach = Math.hypot(forward, hip - foot);
    const bend = Math.sqrt(Math.max(0, 0.43 ** 2 - reach ** 2 / 4));
    const kneeX = forward / 2 + bend * (hip - foot) / reach;
    const kneeY = (hip + foot) / 2 + bend * forward / reach;
    return { forward, foot, kneeX, kneeY, lift };
  });
  return { side, stride, hip, legs };
}
