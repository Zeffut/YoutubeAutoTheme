/**
 * Génère les icônes PNG de l'extension (16/32/48/128 px) sans dépendance
 * externe : encodeur PNG maison s'appuyant sur le module `zlib` de Node.
 *
 * Lancer avec :  node generate-icons.js
 */
"use strict";

const zlib = require("zlib");
const fs = require("fs");
const path = require("path");

/* --- Encodeur PNG ---------------------------------------------------- */

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // profondeur de bits
  ihdr[9] = 6; // type couleur : RGBA

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // octet de filtre : None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* --- Rendu de l'icône ------------------------------------------------ */

// Disque mi-jour mi-nuit : moitié gauche soleil, moitié droite ciel étoilé.
function renderIcon(size) {
  const SS = 4; // suréchantillonnage pour un anti-aliasing propre
  const W = size * SS;
  const cx = W / 2;
  const cy = W / 2;
  const radius = W * 0.46;

  const sun = [0xff, 0xc9, 0x3c];
  const night = [0x23, 0x26, 0x46];
  const starColor = [0xff, 0xff, 0xff];

  // Étoiles du côté nuit, positions relatives au rayon.
  const stars = [
    { x: 0.42, y: -0.46, r: 0.075 },
    { x: 0.62, y: 0.08, r: 0.05 },
    { x: 0.3, y: 0.52, r: 0.06 },
  ];

  const hi = Buffer.alloc(W * W * 4);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const dist = Math.hypot(dx, dy);
      const idx = (y * W + x) * 4;

      if (dist <= radius) {
        let color;
        if (dx < 0) {
          color = sun;
        } else {
          color = night;
          for (const s of stars) {
            if (Math.hypot(dx - s.x * radius, dy - s.y * radius) <= s.r * radius) {
              color = starColor;
              break;
            }
          }
        }
        hi[idx] = color[0];
        hi[idx + 1] = color[1];
        hi[idx + 2] = color[2];
        hi[idx + 3] = 255;
      }
    }
  }

  // Réduction par moyenne de blocs SS x SS (alpha prémultiplié).
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * W + (x * SS + sx)) * 4;
          const alpha = hi[i + 3];
          r += hi[i] * alpha;
          g += hi[i + 1] * alpha;
          b += hi[i + 2] * alpha;
          a += alpha;
        }
      }
      const o = (y * size + x) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round(a / (SS * SS));
    }
  }
  return out;
}

/* --- Écriture des fichiers ------------------------------------------- */

const ICON_SIZES = [16, 32, 48, 128];

/** Génère et écrit toutes les icônes de l'extension dans le dossier `icons/`. */
function generateAll() {
  const outDir = path.join(__dirname, "icons");
  fs.mkdirSync(outDir, { recursive: true });

  for (const size of ICON_SIZES) {
    const png = encodePNG(size, size, renderIcon(size));
    const file = path.join(outDir, `icon${size}.png`);
    fs.writeFileSync(file, png);
    console.log(`Créé : ${path.relative(__dirname, file)} (${png.length} octets)`);
  }
}

module.exports = { crc32, chunk, encodePNG, renderIcon, generateAll, ICON_SIZES };

// Exécution directe (`node generate-icons.js`) : on génère les fichiers.
// En `require(...)` (depuis les tests), on n'exporte que les fonctions.
if (require.main === module) {
  generateAll();
}
