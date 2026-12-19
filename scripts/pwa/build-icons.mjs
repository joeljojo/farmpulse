// Builds the PWA icons (FP-6.1) from the header logo: the lucide "leaf" on Harvest Amber (spec 1.8 accent).
// Run once with `npm run pwa:icons`; the PNGs are committed in public/icons. sharp comes with Next.js.
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const AMBER = "#e8a33d";
const INK = "#1b1b1b";
const LEAF = `<path d="M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20"/><path d="M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13"/>`;

/** `scale`: how much of the square the 24-unit leaf fills (maskable icons keep it in the central safe zone). */
function svg(size, { rounded, scale }) {
  const leaf = size * scale;
  const offset = (size - leaf) / 2;
  const r = rounded ? size * 0.22 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="${AMBER}"/>
  <g transform="translate(${offset} ${offset}) scale(${leaf / 24})" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LEAF}</g>
</svg>`;
}

mkdirSync("public/icons", { recursive: true });
const jobs = [
  ["public/icons/icon-192.png", 192, { rounded: true, scale: 0.6 }],
  ["public/icons/icon-512.png", 512, { rounded: true, scale: 0.6 }],
  ["public/icons/maskable-512.png", 512, { rounded: false, scale: 0.46 }],
  ["public/icons/apple-touch-icon.png", 180, { rounded: false, scale: 0.56 }],
];
for (const [file, size, opts] of jobs) {
  await sharp(Buffer.from(svg(size, opts))).png().toFile(file);
  console.log(file);
}
