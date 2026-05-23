/**
 * Suite de tests — exécuter avec : npm test  (ou : node --test)
 *
 * Couvre l'encodeur PNG de `generate-icons.js` et la logique de
 * synchronisation de thème de `content.js` (y compris le MutationObserver).
 */
"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const { crc32, encodePNG, renderIcon } = require("./generate-icons.js");

/* --- Encodeur PNG ---------------------------------------------------- */

test("crc32 — vecteur de référence \"123456789\"", () => {
  // Valeur CRC-32 normalisée bien connue pour cette chaîne.
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
});

test("crc32 — chaîne vide", () => {
  assert.equal(crc32(Buffer.alloc(0)), 0);
});

test("encodePNG — commence par la signature PNG", () => {
  const png = encodePNG(1, 1, Buffer.from([255, 0, 0, 255]));
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(png.subarray(0, 8).equals(signature));
});

test("encodePNG — IHDR encode les bonnes dimensions", () => {
  const png = encodePNG(48, 24, Buffer.alloc(48 * 24 * 4));
  const i = png.indexOf(Buffer.from("IHDR"));
  assert.equal(png.readUInt32BE(i + 4), 48); // largeur
  assert.equal(png.readUInt32BE(i + 8), 24); // hauteur
});

test("encodePNG — chunks IHDR/IDAT/IEND avec CRC valides", () => {
  const png = encodePNG(4, 4, Buffer.alloc(4 * 4 * 4, 200));
  const types = [];
  let offset = 8; // après la signature

  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString("latin1");
    const crcStored = png.readUInt32BE(offset + 8 + length);
    const crcComputed = crc32(png.subarray(offset + 4, offset + 8 + length));

    assert.equal(crcComputed, crcStored, `CRC incorrect pour le chunk ${type}`);
    types.push(type);
    offset += 12 + length; // longueur(4) + type(4) + data + crc(4)
  }

  assert.deepEqual(types, ["IHDR", "IDAT", "IEND"]);
  assert.equal(offset, png.length, "longueur totale du PNG cohérente");
});

test("renderIcon — produit exactement size*size*4 octets RGBA", () => {
  for (const size of [16, 32, 48, 128]) {
    assert.equal(renderIcon(size).length, size * size * 4);
  }
});

test("renderIcon — coin transparent, centre opaque", () => {
  const size = 48;
  const rgba = renderIcon(size);
  assert.equal(rgba[3], 0, "le coin (0,0) doit être transparent");
  const center = ((size / 2) * size + size / 2) * 4;
  assert.equal(rgba[center + 3], 255, "le centre doit être opaque");
});

/* --- Logique de content.js ------------------------------------------ */

const contentSource = fs.readFileSync(
  path.join(__dirname, "content.js"),
  "utf8"
);

/**
 * Construit un environnement DOM minimal puis exécute `content.js` dedans.
 *
 * Le MutationObserver simulé est fidèle au vrai : ses callbacks sont
 * déclenchés de façon asynchrone (microtask) lorsque l'attribut `dark`
 * de <html> change, ce qui permet de tester le re-forçage du thème.
 */
function runContentScript(initialDark) {
  let systemDark = initialDark;
  const changeListeners = [];

  // File de notification des observers, drainée en microtask.
  const pending = new Set();
  let flushScheduled = false;
  const scheduleFlush = () => {
    if (flushScheduled) return;
    flushScheduled = true;
    queueMicrotask(() => {
      flushScheduled = false;
      const observers = [...pending];
      pending.clear();
      observers.forEach((observer) => observer.callback());
    });
  };

  const html = {
    attrs: {},
    observers: [],
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name);
    },
    notifyObservers() {
      if (this.observers.length === 0) return;
      this.observers.forEach((observer) => pending.add(observer));
      scheduleFlush();
    },
    setAttribute(name, value) {
      this.attrs[name] = value;
      if (name === "dark") this.notifyObservers();
    },
    removeAttribute(name) {
      // Comme le vrai DOM : pas de mutation si l'attribut était absent.
      if (!this.hasAttribute(name)) return;
      delete this.attrs[name];
      if (name === "dark") this.notifyObservers();
    },
  };

  const mediaQuery = {
    get matches() {
      return systemDark;
    },
    addEventListener(event, callback) {
      if (event === "change") changeListeners.push(callback);
    },
  };

  const sandbox = {
    console: { log() {} },
    document: { documentElement: html },
    window: { matchMedia: () => mediaQuery },
    MutationObserver: class {
      constructor(callback) {
        this.callback = callback;
      }
      observe(target) {
        target.observers.push(this);
      }
      disconnect() {}
    },
  };

  vm.runInNewContext(contentSource, sandbox);

  return {
    isDark: () => html.hasAttribute("dark"),
    setSystemTheme(dark) {
      systemDark = dark;
      changeListeners.forEach((cb) => cb());
    },
    simulateYoutubeOverride(dark) {
      if (dark) html.setAttribute("dark", "true");
      else html.removeAttribute("dark");
    },
    // Draine microtasks (observers) puis macrotask : tout est stabilisé.
    flush: () => new Promise((resolve) => setTimeout(resolve)),
  };
}

test("content.js — applique le thème sombre si le système est sombre", () => {
  assert.equal(runContentScript(true).isDark(), true);
});

test("content.js — n'applique pas le thème sombre si le système est clair", () => {
  assert.equal(runContentScript(false).isDark(), false);
});

test("content.js — bascule clair -> sombre en temps réel", () => {
  const ctx = runContentScript(false);
  assert.equal(ctx.isDark(), false);
  ctx.setSystemTheme(true);
  assert.equal(ctx.isDark(), true);
});

test("content.js — bascule sombre -> clair en temps réel", () => {
  const ctx = runContentScript(true);
  assert.equal(ctx.isDark(), true);
  ctx.setSystemTheme(false);
  assert.equal(ctx.isDark(), false);
});

test("content.js — le MutationObserver rétablit le thème écrasé par YouTube", async () => {
  const ctx = runContentScript(true);
  assert.equal(ctx.isDark(), true);
  ctx.simulateYoutubeOverride(false); // YouTube force le thème clair
  await ctx.flush();
  assert.equal(ctx.isDark(), true, "le thème sombre doit être rétabli");
});

test("content.js — le MutationObserver retire un thème sombre indésirable", async () => {
  const ctx = runContentScript(false);
  assert.equal(ctx.isDark(), false);
  ctx.simulateYoutubeOverride(true); // YouTube force le thème sombre
  await ctx.flush();
  assert.equal(ctx.isDark(), false, "le thème clair doit être rétabli");
});
