// Real holes to show a club's shots on. Image points are pixels in the image file:
// tee is where the shots start (it may sit below the picture), pin is the flag.
import { esc, leftRight } from "./charts.js?v=01e4ada106";
import { ellipsePoints } from "./stats.js?v=01e4ada106";

export const HOLES = [
  {
    player: "Joe",
    club: "I6",
    name: "Meadowcreek Golf Club, hole 17",
    src: "img/hole17.jpg",
    width: 975,
    height: 1500,
    tee: [481, 1686],
    pin: [508, 187],
    yards: 143,
  },
];

export const holeFor = (player, club) =>
  HOLES.find((h) => h.player === player && h.club === club) ?? null;

// The same chart as the fairway, drawn over a photo of the hole at true scale.
// clubs: as for dispersionSvg; key: "carry" or "total".
export function holeSvg({ W, H, hole, clubs, key = "carry" }) {
  const [tx, ty] = hole.tee;
  const [px, py] = hole.pin;
  const len = Math.hypot(px - tx, py - ty);
  const perYard = len / hole.yards;
  const up = [(px - tx) / len, (py - ty) / len]; // toward the pin
  const right = [-up[1], up[0]];
  const at = (offline, dist) => [
    tx + (up[0] * dist + right[0] * offline) * perYard,
    ty + (up[1] * dist + right[1] * offline) * perYard,
  ];
  const s = Math.min(W / hole.width, H / hole.height);
  const font = 17 / s;
  const parts = [`<image href="${esc(hole.src)}" width="${hole.width}" height="${hole.height}"/>`];
  for (const c of clubs) {
    if (!c.ellipse) continue;
    const d =
      ellipsePoints(c.ellipse)
        .map((p, i) => {
          const [x, y] = at(p.x, p.y);
          return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join("") + "Z";
    parts.push(
      `<path d="${d}" fill="${c.color}" fill-opacity=".18" stroke="${c.color}" stroke-width="${2 / s}"/>`,
    );
  }
  for (const c of clubs)
    for (const shot of c.shots) {
      const [x, y] = at(shot.offline, shot[key]);
      const tip = `${c.name}: ${shot[key].toFixed(0)} yds ${key}, ${leftRight(shot.offline)}${shot.date ? `, ${shot.date}` : ""}`;
      parts.push(
        `<text x="${x.toFixed(1)}" y="${(y + font * 0.35).toFixed(1)}" text-anchor="middle" class="dot shotmark" style="font-size:${font}px;stroke-width:${4 / s}px;stroke:#000" fill="${c.color}" data-tip="${esc(tip)}">${esc(c.short)}</text>`,
      );
    }
  parts.push(
    `<text x="${hole.width - 12 / s}" y="${hole.height - 10 / s}" text-anchor="end" style="font-size:${12 / s}px" fill="#fff" fill-opacity=".8">Imagery © Google</text>`,
  );
  return `<svg viewBox="0 0 ${hole.width} ${hole.height}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(`${hole.name}, ${hole.yards} yards, with each shot at its ${key} distance`)}">${parts.join("")}</svg>`;
}
