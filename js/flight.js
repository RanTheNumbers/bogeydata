// Ball-flight paths for the trajectory charts. GSPro exports launch numbers and
// results but no flight path, so we simulate one with drag and spin lift, then
// stretch it to land exactly at the measured carry and peak at the measured height.

const MPH_TO_MS = 0.44704;
const RADIUS = 0.02135; // m
const MASS = 0.04593; // kg
const AREA = Math.PI * RADIUS ** 2;
const AIR = 1.2; // kg/m^3
const DRAG = 0.24;

function simulate(ballSpeed, launchDeg, backSpin) {
  let vx = ballSpeed * MPH_TO_MS * Math.cos((launchDeg * Math.PI) / 180);
  let vy = ballSpeed * MPH_TO_MS * Math.sin((launchDeg * Math.PI) / 180);
  const omega = ((backSpin || 0) * 2 * Math.PI) / 60;
  let x = 0;
  let y = 0;
  const pts = [{ x, y }];
  const dt = 0.01;
  for (let i = 0; i < 2000; i++) {
    const v = Math.hypot(vx, vy);
    const lift = Math.min(0.32, (1.5 * RADIUS * omega) / v);
    const k = (0.5 * AIR * AREA * v) / MASS;
    vx += (-k * DRAG * vx - k * lift * vy) * dt;
    vy += (-k * DRAG * vy + k * lift * vx - 9.81) * dt;
    x += vx * dt;
    y += vy * dt;
    if (y < 0) break;
    pts.push({ x, y });
  }
  pts.push({ x, y: 0 });
  return pts;
}

// Side view: x in yards downrange, y in feet high. Top view: x in yards, z in yards
// right (+) or left (-) of the target line.
export function flightPath(shot, samples = 48) {
  const carry = shot.carry;
  const peakFt = shot.peak != null ? shot.peak * 3 : null;
  const canSim = shot.ballSpeed > 0 && shot.launch > 0;
  // Without launch data, fall back to a plain arc peaking at a quarter of the carry.
  const raw = canSim
    ? simulate(shot.ballSpeed, shot.launch, shot.backSpin)
    : Array.from({ length: 21 }, (_, i) => ({ x: i / 20, y: (i / 20) * (1 - i / 20) * 4 }));
  const rawCarry = raw.at(-1).x;
  const rawPeak = Math.max(...raw.map((p) => p.y));
  const sx = carry / rawCarry;
  const defaultPeak = canSim ? rawPeak * 3.281 : carry * 0.75; // ft
  const sy = (peakFt ?? defaultPeak) / rawPeak;
  const side = [];
  for (let i = 0; i <= samples; i++) {
    const p = raw[Math.round((i / samples) * (raw.length - 1))];
    side.push({ x: p.x * sx, y: Math.max(0, p.y * sy) });
  }
  const tanH = Math.tan(((shot.hla || 0) * Math.PI) / 180);
  const bend = (shot.offline ?? 0) - tanH * carry;
  const top = side.map(({ x }) => ({ x, z: tanH * x + bend * (x / carry) ** 2 }));
  return { side, top };
}
