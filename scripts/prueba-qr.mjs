// Compara los QR de lib/qr.ts, cuadradito por cuadradito, con los de la librería que trae npm (qrcode-terminal). No usa la base.
// Uso: node scripts/prueba-qr.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { qr } from "../lib/qr.ts";

const require = createRequire(import.meta.url);
const npm = join(dirname(process.execPath), "node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode");
const QRCode = require(join(npm, "index.js"));
const M = require(join(npm, "QRErrorCorrectLevel.js")).M;

const textos = ["a", "http://localhost:5057/seguimiento/?c=1AEEPX", "https://ejemplo.com/dev/seguimiento/?c=VCBKKY"];
for (let largo = 1; largo <= 106; largo++) textos.push("https://la-union.example/seguimiento/?c=".repeat(3).slice(0, largo)); // todas las versiones
for (const texto of textos) for (let mascara = 0; mascara < 8; mascara++) {
  const otra = new QRCode(-1, M);
  otra.addData(texto);
  otra.make();
  otra.makeImpl(false, mascara);
  const nuestro = qr(texto, mascara);
  assert.equal(nuestro.length, otra.getModuleCount(), `tamaño con ${texto.length} letras`);
  nuestro.forEach((fila, f) => fila.forEach((negro, c) => assert.equal(negro, otra.isDark(f, c), `${texto.length} letras, máscara ${mascara}, fila ${f}, columna ${c}`)));
}
for (const texto of textos) { // sin pedir máscara, usa una de las 8
  const elegido = JSON.stringify(qr(texto));
  assert([0, 1, 2, 3, 4, 5, 6, 7].some((m) => JSON.stringify(qr(texto, m)) === elegido));
}
assert.throws(() => qr("x".repeat(107)));
console.log(`QR: todo OK (${textos.length} textos, 8 máscaras)`);
