// Prueba qué ventas "Requieren atención" en el inicio del Administrador (lib/inicio.ts), con ventas inventadas: no usa la base ni la API.
//   node --no-warnings scripts/prueba-inicio.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
// Los archivos de lib se importan entre ellos sin la extensión, como los lee Next
registerHooks({ resolve: (x, c, sigue) => sigue(/^\.\.?\//.test(x) && !/\.\w+$/.test(x) ? x + ".ts" : x, c) });
const { requierenAtencion } = await import("../lib/inicio.ts");

const dia = (n) => { const f = new Date(); f.setDate(f.getDate() + n); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`; };
const mueble = (id, posicion, mas = {}) => ({ id, nombre: `Mueble ${id}`, cantidad: 1, posicion, etapa: posicion && `Etapa ${posicion}`, etapas: 7, problema: null, ...mas });
const venta = (id, items, mas = {}) => ({ id, numero: id, estado: "activa", motivo_estado: null, entregado_en: null, fecha_entrega: dia(20), total: "1000", pagado: "1000", items, ...mas });
const taller = (v, dias = 0) => v.items.map((i) => ({ ...i, venta_id: v.id, ultimo_avance: `${dia(-dias)} 10:00:00` }));
/** Los motivos de una sola venta, como texto. dias: hace cuánto no avanzan sus muebles */
const de = (v, dias) => requierenAtencion([v], taller(v, dias)).flatMap((a) => a.motivos).map((m) => m.texto);

assert.deepEqual(de(venta(1, [mueble(1, 3)])), [], "al día");
assert.deepEqual(de(venta(1, [mueble(1, 3), mueble(2, 7)], { fecha_entrega: dia(-3) })), ["Atrasada 3 días · Falta terminar 1 de 2 muebles"]);
assert.deepEqual(de(venta(1, [mueble(1, null, { etapas: 0 })], { fecha_entrega: dia(-1) }), 40), ["Atrasada 1 día"], "sin seguimiento: ni qué falta ni parada");
assert.deepEqual(de(venta(1, [mueble(1, 3)], { fecha_entrega: dia(0) })), [], "la de hoy todavía no está atrasada");
assert.deepEqual(de(venta(1, [mueble(1, 3, { problema: "Faltan bisagras" })])), ["Problema en Mueble 1: Faltan bisagras"]);
assert.deepEqual(de(venta(1, [mueble(1, 3)]), 7), [], "7 días justos no avisa");
assert.deepEqual(de(venta(1, [mueble(1, 3)]), 8), ["Mueble 1: sin avances hace 8 días"]);
assert.deepEqual(de(venta(1, [mueble(1, 3), mueble(2, 2)]), 8), ["2 muebles sin avances hace más de 7 días"]);
assert.deepEqual(de(venta(1, [mueble(1, 7)], { pagado: "400" }), 8), ["Lista para entregar, falta cobrar $ 600"], "la que espera la entrega no está parada");
assert.deepEqual(de(venta(1, [mueble(1, 7)])), [], "lista y pagada");
assert.deepEqual(de(venta(1, [mueble(1, 3)], { estado: "pausa", motivo_estado: "Viaja el cliente", fecha_entrega: dia(-5) }), 30), ["En pausa: Viaja el cliente"], "en pausa no figura atrasada ni parada");
assert.deepEqual(de(venta(1, [mueble(1, 3)], { estado: "cancelada", fecha_entrega: dia(-5) })), []);
assert.deepEqual(de(venta(1, [mueble(1, null)], { entregado_en: dia(-1), fecha_entrega: dia(-5) })), []);

// El orden: por motivo y, a igual motivo, la que se entrega antes. Una fila por venta aunque tenga varios
const varias = [venta(1, [mueble(1, 3)], { estado: "pausa" }), venta(2, [mueble(2, 7)], { pagado: "0" }), venta(3, [mueble(3, 2, { problema: "Roto" })]),
  venta(4, [mueble(4, 2)], { fecha_entrega: dia(-1) }), venta(5, [mueble(5, 2, { problema: "Roto" })], { fecha_entrega: dia(-9) })];
const orden = requierenAtencion(varias, varias.flatMap((v) => taller(v)));
assert.deepEqual(orden.map((a) => a.venta.id), [5, 4, 3, 2, 1]);
assert.equal(orden[0].motivos.length, 2);
assert.equal(orden[0].motivos[1].href, "/admin/ventas/ver/?id=5&ver=fabricacion&mueble=5", "el problema abre ese mueble");
console.log("Bien: lo que requiere atención en el inicio.");
