import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../public/og-default.png');

// Pure geometric editorial SVG (no text/system fonts required) for deterministic 1200x630 PNG output.
const OG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <defs>
    <linearGradient id="bg-grad" x1="0" y1="0" x2="1200" y2="630" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#141417"/>
      <stop offset="100%" stop-color="#1B1B22"/>
    </linearGradient>
    <radialGradient id="accent-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(960 150) rotate(135) scale(460)">
      <stop offset="0%" stop-color="#4F46E5" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#4F46E5" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" stroke="#27272A" stroke-width="1"/>
    </pattern>
  </defs>

  <rect width="1200" height="630" fill="url(#bg-grad)"/>
  <rect width="1200" height="630" fill="url(#grid)" opacity="0.55"/>
  <rect width="1200" height="630" fill="url(#accent-glow)"/>

  <!-- Editorial outer frame -->
  <rect x="48" y="48" width="1104" height="534" rx="20" stroke="#27272A" stroke-width="1.5"/>

  <!-- Top editorial accent bar & indicator dots -->
  <rect x="96" y="104" width="64" height="6" rx="3" fill="#818CF8"/>
  <rect x="172" y="104" width="18" height="6" rx="3" fill="#3F3F46"/>
  <circle cx="1084" cy="107" r="6" fill="#4F46E5"/>
  <circle cx="1060" cy="107" r="4" fill="#3F3F46"/>

  <!-- Minimalist geometric title/layout skeleton -->
  <rect x="96" y="180" width="520" height="36" rx="8" fill="#E4E4E7"/>
  <rect x="96" y="236" width="380" height="36" rx="8" fill="#E4E4E7" opacity="0.88"/>
  <rect x="96" y="308" width="460" height="14" rx="7" fill="#71717A"/>
  <rect x="96" y="336" width="340" height="14" rx="7" fill="#52525B"/>

  <!-- Tag pills -->
  <rect x="96" y="410" width="96" height="28" rx="14" fill="#4F46E5" fill-opacity="0.18" stroke="#818CF8" stroke-opacity="0.45" stroke-width="1"/>
  <rect x="206" y="410" width="116" height="28" rx="14" fill="#27272A" fill-opacity="0.7" stroke="#3F3F46" stroke-width="1"/>
  <rect x="336" y="410" width="84" height="28" rx="14" fill="#27272A" fill-opacity="0.7" stroke="#3F3F46" stroke-width="1"/>

  <!-- Geometric editorial monogram on the right -->
  <g transform="translate(820 175)">
    <rect x="0" y="0" width="260" height="260" rx="28" fill="#18181D" stroke="#2E2E38" stroke-width="1.5"/>
    <path d="M58 78 L98 78 L98 182 L58 182" stroke="#818CF8" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M202 78 L162 78 L162 182 L202 182" stroke="#E4E4E7" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="130" cy="130" r="18" fill="#4F46E5"/>
    <circle cx="130" cy="130" r="7" fill="#E4E4E7"/>
  </g>

  <!-- Bottom hairline & footer rule -->
  <line x1="96" y1="504" x2="1104" y2="504" stroke="#27272A" stroke-width="1"/>
  <rect x="96" y="528" width="160" height="10" rx="5" fill="#52525B"/>
  <rect x="984" y="528" width="120" height="10" rx="5" fill="#4F46E5" opacity="0.7"/>
</svg>`;

const resvg = new Resvg(OG_SVG, {
  fitTo: { mode: 'width', value: 1200 },
  font: { loadSystemFonts: false },
});
const pngData = resvg.render();
const pngBuffer = pngData.asPng();

mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
writeFileSync(OUTPUT_PATH, pngBuffer);

console.log(`Generated ${OUTPUT_PATH} (${pngData.width}x${pngData.height}, ${pngBuffer.length} bytes)`);
