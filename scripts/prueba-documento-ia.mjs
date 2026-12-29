// Prueba de lo que llevan los contratos (lib/documentos.ts: logo, firmas, datos e IA): node --no-warnings scripts/prueba-documento-ia.mjs
import assert from "node:assert/strict";
import { DATOS, DATOS_FIRMA, espacios, FIRMA_CLIENTE, FIRMA_NUESTRA, firmasHtml, HOJA_SIN_LOGO, juntar, leerDocumentosIA, leerFirmas, leerHoja, pedidoDocumentoIA, separar } from "../lib/documentos.ts";

// Lo que se guarda vuelve igual, y uno viejo o sin configuración arranca sin logo
const hoja = { primera: { si: true, nombre: true, lugar: "arriba-centro", alto: 40 }, todas: { si: true, nombre: false, lugar: "abajo-derecha", alto: 12 }, fondo: { si: true, nombre: true, alto: 250, opacidad: 15, todas: false } };
assert.deepEqual(separar(juntar(hoja, "<p>Hola</p>")), { hoja, html: "<p>Hola</p>" });
assert.deepEqual(separar("<p>Hola</p>"), { hoja: HOJA_SIN_LOGO, html: "<p>Hola</p>" });
assert.deepEqual(separar("<!--hoja {roto}--><p>Hola</p>"), { hoja: HOJA_SIN_LOGO, html: "<p>Hola</p>" });
assert.deepEqual(separar(""), { hoja: HOJA_SIN_LOGO, html: "" });

// Cada valor queda dentro de lo permitido
const rara = leerHoja({ primera: { si: true, lugar: "abajo-centro", alto: 9999 }, todas: { si: "sí", lugar: "toString", alto: null }, fondo: { si: true, opacidad: -5, alto: "x" } });
assert.deepEqual([rara.primera.lugar, rara.primera.alto, rara.todas.si, rara.todas.lugar, rara.todas.alto, rara.fondo.opacidad, rara.fondo.alto], ["arriba-izquierda", 90, false, "arriba-derecha", 12, 2, 180]);
for (const x of [null, 3, "a", [], { primera: null }]) assert.deepEqual(leerHoja(x), HOJA_SIN_LOGO);

// Los márgenes: ningún logo pisa el texto
assert.deepEqual(espacios(HOJA_SIN_LOGO), { arriba: 20, abajo: 20, extra: 0, y: 10 });
assert.deepEqual(espacios(hoja), { arriba: 20, abajo: 28, extra: 36, y: 10 });
assert.deepEqual(espacios({ ...hoja, todas: { ...hoja.todas, lugar: "arriba-izquierda", alto: 20 } }), { arriba: 36, abajo: 20, extra: 46, y: 36 }); // los dos arriba: uno debajo del otro
assert.deepEqual(espacios({ ...hoja, primera: { ...hoja.primera, si: false } }).extra, 0);

// Las firmas
assert.equal(firmasHtml([]), "");
const dos = firmasHtml([FIRMA_CLIENTE, FIRMA_NUESTRA]);
assert(dos.includes('<p>DNI: <span data-dato="dni"></span></p>') && dos.includes("<p>Firma por La Unión Muebles</p><p>Aclaración: </p><p>DNI: </p>"));
assert.equal(dos.match(/<tr>/g).length, 1);
const una = { titulo: 'Garante <b>"x"</b>', datos: ["CUIT", "fecha"], completar: true };
assert(firmasHtml([una]).includes("<p>Garante &lt;b&gt;&quot;x&quot;&lt;/b&gt;</p><p>CUIT: </p><p>Fecha: </p></td><td><p></p></td>"));
assert.equal(firmasHtml([una, una, una]).match(/<tr>/g).length, 1);
assert.equal(firmasHtml([una, una, una, una]).match(/<tr>/g).length, 2);
const atributo = firmasHtml([una]).match(/data-firmas="([^"]*)"/)[1].replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
assert.deepEqual(leerFirmas(JSON.parse(atributo)), [una]);
assert.deepEqual(leerFirmas([{}, null, 3]), [{ titulo: "Firma", datos: [], completar: false }]);
for (const { dato } of Object.values(DATOS_FIRMA)) assert(!dato || DATOS.some((d) => d.clave === dato));

// Las instrucciones: su propio ejemplo se tiene que poder pegar
const pedido = pedidoDocumentoIA();
for (const d of DATOS) assert(pedido.includes(`{${d.clave}}`), d.clave);
const [ejemplo] = leerDocumentosIA(pedido.slice(pedido.indexOf("```json")));
assert.deepEqual(ejemplo.errores, []);
assert.equal(ejemplo.nombre, "Condiciones de venta");
const e = separar(ejemplo.contenido);
assert.deepEqual([e.hoja.primera.si, e.hoja.primera.alto, e.hoja.todas.si, e.hoja.fondo.si], [true, 22, false, false]);
assert(e.html.startsWith('<h1 style="text-align: center">Condiciones de venta</h1>') && e.html.includes('DNI <span data-dato="dni"></span>') && e.html.endsWith("</table>") && !/\{\w+\}/.test(e.html));

// Lo que mandan las IA
const leer = (d) => leerDocumentosIA("Acá va:\n```json\n" + JSON.stringify({ documentos: [d] }) + "\n```\n¡Listo!")[0];
assert.deepEqual(leerDocumentosIA("no pude"), []);
assert(leer({ nombre: "", contenido: "<p>x</p>" }).errores[0].includes("nombre"));
assert(leer({ nombre: "A", contenido: "" }).errores[0].includes("contenido"));
assert(leer({ nombre: "A", contenido: "<p>{cuit} y {Sello}</p>" }).errores[0].startsWith("{cuit}, {Sello}: no son datos"));
assert(leer({ nombre: "A", contenido: "<p>x</p>{firmas}" }).errores[0].includes("firmas"));
assert(leer({ nombre: "A", contenido: "<p>x</p>", firmas: [una, una, una, una, una] }).errores[0].includes("demasiadas"));
assert.equal(separar(leer({ nombre: "A", contenido: "Uno\n\nDos & tres" }).contenido).html, "<p>Uno</p><p>Dos &amp; tres</p>");
assert.equal(separar(leer({ nombre: "A", contenido: "<p align=justify>{{ DNI }}</p><p> { firmas } </p><p>fin</p>", firmas: [FIRMA_NUESTRA] }).contenido).html, `<p style="text-align: justify"><span data-dato="dni"></span></p>${firmasHtml([FIRMA_NUESTRA])}<p>fin</p>`);
assert(separar(leer({ nombre: "A", contenido: "<p>x</p>", firmas: [FIRMA_CLIENTE] }).contenido).html.endsWith("</table>")); // sin {firmas}, van al final
assert.equal(leerDocumentosIA(JSON.stringify([{ nombre: "A", contenido: "a" }, { nombre: "B", contenido: "b" }])).length, 2);

console.log("Documentos (logo, firmas, datos e IA): todo OK");
