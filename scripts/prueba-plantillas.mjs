// Prueba de las plantillas de mensajes (lib/plantillas.ts): node --no-warnings scripts/prueba-plantillas.mjs
import assert from "node:assert/strict";
import { armarMensaje, CON_CUENTAS, EJEMPLO, leerIA, malEscritas, pedidoIA, quedaCortado, sinPrecio, sirve, VARIABLES } from "../lib/plantillas.ts";

const texto = "Hola! Te paso el {nombre}.\nMedidas: {medidas}\nPrecio: {precio}\n{foto}\n{vendedor} · La Unión";

// Todo completo
assert.equal(armarMensaje(texto, { nombre: "Placard", medidas: "180 × 220 cm", precio: "$ 850.000", foto: "https://x/f.jpg", vendedor: "Pilar" }),
  "Hola! Te paso el Placard.\nMedidas: 180 × 220 cm\nPrecio: $ 850.000\nhttps://x/f.jpg\nPilar · La Unión");

// Sin medidas ni foto: esos renglones se sacan; con null o espacios, también
assert.equal(armarMensaje(texto, { nombre: "Placard", medidas: null, precio: "$ 850.000", foto: "  ", vendedor: "Pilar" }),
  "Hola! Te paso el Placard.\nPrecio: $ 850.000\nPilar · La Unión");

// Un renglón con una variable llena y otra vacía se queda, con la vacía en blanco
assert.equal(armarMensaje("{nombre} {codigo}", { nombre: "Cómoda" }), "Cómoda ");

// Lo que no es una variable queda como está, y los renglones sin variables (aunque estén vacíos) también
assert.equal(armarMensaje("Precio {precio} {hola}\n\nChau", { precio: "$ 1" }), "Precio $ 1 {hola}\n\nChau");
assert.equal(armarMensaje("{hola}", {}), "{hola}");

// En mayúsculas
assert.equal(armarMensaje("✨ {NOMBRE} · {Nombre}", { nombre: "Maquillador 110 cm LED – Modelo Golden" }),
  "✨ MAQUILLADOR 110 CM LED – MODELO GOLDEN · Maquillador 110 cm LED – Modelo Golden");

// Las características: el renglón se repite por cada una; sin ninguna, se saca; sola en un renglón con otra variable llena, queda vacía
const car = ["5 cajones con correderas telescópicas", " ", "Patas regulables"];
assert.equal(armarMensaje("⚙️ CARACTERÍSTICAS\n✔️ {caracteristicas}\nFin", { caracteristicas: car }),
  "⚙️ CARACTERÍSTICAS\n✔️ 5 cajones con correderas telescópicas\n✔️ Patas regulables\nFin");
assert.equal(armarMensaje("{nombre}: {caracteristicas}", { nombre: "Cómoda", caracteristicas: [] }), "Cómoda: ");

// Un bloque (entre líneas en blanco) al que se le sacaron todos los renglones con variables se saca entero, con su título y su
// línea en blanco; el que tiene alguno lleno queda, y el que no tiene variables también
// CARACTERÍSTICAS sin nada se saca; la tarjeta sin precio NO: queda en blanco para escribir el precio a mano
assert.equal(armarMensaje("✨ {NOMBRE}\n\n⚙️ CARACTERÍSTICAS\n✔️ {caracteristicas}\n\n💳 TARJETA\n💳 3 cuotas: {precio +19% /3}\n\nGracias",
  { nombre: "Cómoda", caracteristicas: [], precio: null }), "✨ CÓMODA\n\n💳 TARJETA\n💳 3 cuotas: \n\nGracias");
assert.equal(armarMensaje("📏 MEDIDAS\n▪️ Frente: {ancho}\n▪️ Alto: {alto}", { alto: "80 cm" }), "📏 MEDIDAS\n▪️ Alto: 80 cm");
assert.equal(armarMensaje("Código: {codigo}\n\nHola\n\n\nChau {nombre}", { nombre: "Ana" }), "Hola\n\n\nChau Ana"); // sin el blanco del bloque sacado
assert.equal(armarMensaje("\nHola {nombre}\n", { nombre: "Ana" }), "\nHola Ana\n"); // los blancos del principio y del final quedan
assert.equal(armarMensaje("Hola\n\n{nombre}\n", {}), "Hola\n");

// Las cuentas, con los números del mensaje de ejemplo del Maquillador Golden ($ 529.999)
const precio = { precio: "$ 529.999" };
const plan = (t) => armarMensaje(t, precio);
assert.equal(plan("{precio 50%}"), "$ 265.000"); // entrega inicial
assert.equal(plan("{precio 50% +8% /3}"), "$ 95.400"); // el saldo en 3 semanas
assert.equal(plan("{precio +15% /4}"), "$ 152.375");
assert.equal(plan("{precio +50% /6}"), "$ 132.500");
assert.equal(plan("{precio +40% /10}"), "$ 74.200");
assert.equal(plan("{precio+25%/6} {precio +19,5% /3} {precio -10%} {precio /0}"), "$ 110.417 $ 211.117 $ 477.000 $ 529.999");
// Con el precio "desde" o "de… a…" de la web no hay cuotas: sale el contado, y los renglones y bloques de cuotas no
const planes = "🔥 {precio}\n\n💰 50% + 3 SEMANAS\n✔️ Entrega: {precio 50%} y 3 semanas de {precio 50% +8% /3}\n\n💳 TARJETA\n💳 3 cuotas: {precio +19% /3}";
assert.equal(armarMensaje(planes, { precio: "Desde $ 529.999" }), "🔥 Desde $ 529.999");
assert.equal(armarMensaje(planes, { precio: "$ 500.000 a $ 600.000" }), "🔥 $ 500.000 a $ 600.000");
assert.equal(armarMensaje(planes, { precio: "$529.999" }),
  "🔥 $529.999\n\n💰 50% + 3 SEMANAS\n✔️ Entrega: $ 265.000 y 3 semanas de $ 95.400\n\n💳 TARJETA\n💳 3 cuotas: $ 210.233");
assert.equal(armarMensaje("{saldo /3}", { saldo: "$ 400.000" }), "$ 133.334");
// Si TODO el mensaje quedaría vacío (una plantilla toda de {precio} y el mueble sin ningún precio), se dejan los textos con las
// variables en blanco, listo para escribir los precios a mano y mandarlo
assert.equal(armarMensaje("Cuotas: {precio +25% /6}", { precio: null }), "Cuotas: ");
assert.equal(armarMensaje("💰 PRECIO {precio}\n\n➡️ 6 semanas de {precio +25% /6}\n➡️ 10 semanas de {precio +40% /10}", { precio: null }),
  "💰 PRECIO \n\n➡️ 6 semanas de \n➡️ 10 semanas de ");
// Aunque quede otro bloque con datos, el renglón/bloque con {precio} del mueble sin precio queda en blanco (para escribirlo a mano)
assert.equal(armarMensaje("✨ {NOMBRE}\n\n💳 3 cuotas: {precio +19% /3}", { nombre: "Cómoda", precio: null }), "✨ CÓMODA\n\n💳 3 cuotas: ");
// Pero {saldo}/{total} vacíos sí sacan el renglón (vacío = nada que cobrar), y un precio "desde"/"rango" también saca las cuotas
assert.equal(armarMensaje("✨ {NOMBRE}\n\nTe queda por pagar {saldo}", { nombre: "Cómoda", saldo: null }), "✨ CÓMODA");
assert.equal(armarMensaje("✨ {NOMBRE}\n\n💳 3 cuotas: {precio +19% /3}", { nombre: "Cómoda", precio: "Desde $ 500.000" }), "✨ CÓMODA");
assert.equal(armarMensaje("{codigo 50%} {precio +x}", { codigo: "05-147", precio: "$ 1" }), "05-147 {precio +x}"); // sin cuentas o mal escritas
// El precio de contado y el de lista del presupuesto hacen cuentas igual que {precio}, y sin precio quedan en blanco (no se sacan)
assert.equal(armarMensaje("Contado {precio_contado} · Lista {precio_lista}", { precio_contado: "$ 529.999", precio_lista: "$ 549.999" }), "Contado $ 529.999 · Lista $ 549.999");
assert.equal(armarMensaje("{precio_lista +19% /3}", { precio_lista: "$ 529.999" }), "$ 210.233");
assert.equal(armarMensaje("6 cuotas: {precio_contado +25% /6}", { precio_contado: null }), "6 cuotas: ");
// Todos los precios, el total y el saldo aceptan las mismas cuentas, y la de ejemplo de la ayuda sale con un monto
assert.deepEqual(CON_CUENTAS.map((x) => x.clave), ["precio", "precio_contado", "precio_lista", "precio_local", "total", "saldo"]);
for (const { clave, cuenta } of CON_CUENTAS) {
  assert.equal(armarMensaje(`{${clave} 50% +8% /3}`, { [clave]: "$ 529.999" }), "$ 95.400", clave);
  assert.match(armarMensaje(`{${clave} ${cuenta}}`, EJEMPLO), /^\$ [\d.]+$/, clave);
  assert.deepEqual(malEscritas(`{${clave} ${cuenta}}`), [], clave);
}
assert.deepEqual(malEscritas("{precio_lista + 25%} {medidas /3} {precio_local -5%}"), ["{precio_lista + 25%}", "{medidas /3}"]);

// Sin deuda, la plantilla que habla del {saldo} en el mismo renglón que el nombre no se ofrece (saldría "un saldo de ."); con el
// {saldo} en su propio renglón, sí: ese renglón se saca
assert.equal(quedaCortado("Hola {cliente}, te queda un saldo de {saldo}.", { cliente: "Ana", saldo: null }), true);
assert.equal(quedaCortado("Hola {cliente}, te queda un saldo de {saldo}.", { cliente: "Ana", saldo: "$ 1.000" }), false);
assert.equal(quedaCortado("Hola {cliente}.\nTe queda por pagar {saldo 50%}.", { cliente: "Ana" }), false);
assert.equal(quedaCortado("Hola {cliente}, total {total}", { cliente: "Ana", total: "$ 1" }), false);
// Una venta sin seguimiento: no se ofrece la plantilla que lo nombra en un renglón con otra cosa; en su propio renglón, se saca solo
assert.equal(quedaCortado("Hola {cliente}, seguilo acá: {seguimiento}", { cliente: "Ana", seguimiento: null }), true);
assert.equal(quedaCortado("Hola {cliente}.\nSeguilo acá: {seguimiento}", { cliente: "Ana", seguimiento: null }), false);
assert.equal(armarMensaje("Hola {cliente}.\nSeguilo acá: {seguimiento}", { cliente: "Ana", seguimiento: null }), "Hola Ana.");

// Dónde sale cada plantilla: donde se completan todas sus variables
assert.equal(sirve(texto, "modelo"), true);
assert.equal(sirve(texto, "presupuesto"), true);
assert.equal(sirve(texto, "venta"), false);
assert.equal(sirve("{NOMBRE} {precio +25% /6} ✔️ {caracteristicas}", "presupuesto"), true);
assert.equal(sirve("{precio_local}", "presupuesto"), false);
assert.equal(sirve("Contado {precio_contado} · Lista {precio_lista}", "presupuesto"), true);
// En el Catálogo no hay contado ni lista: la plantilla sale igual, con esos renglones en blanco y un aviso para escribirlos
assert.equal(sirve("{precio_contado} {precio_lista}", "modelo"), true);
{
  const t = "Te paso el {nombre}\nContado: {precio_contado}\nLista: {precio}\n3 cuotas de {precio +15% /3}\nMedidas: {medidas}";
  assert.equal(armarMensaje(t, { nombre: "Placard", precio: "$ 100.000" }), "Te paso el Placard\nContado: \nLista: $ 100.000\n3 cuotas de $ 38.334");
  assert.deepEqual(sinPrecio(t, { nombre: "Placard", precio: "$ 100.000" }), ["Contado: "]);
  assert.deepEqual(sinPrecio(t, { nombre: "Placard" }), ["Contado: ", "Lista: ", "3 cuotas de "]);
  assert.deepEqual(sinPrecio(t, { precio: "Desde $ 100.000", precio_contado: "$ 90.000" }), []); // con un "desde", las cuotas se sacan: no hay nada para escribir
}
const saldo = "Hola {cliente}, tu compra {venta} se entrega el {entrega}.\nTe queda por pagar {saldo}.\n{vendedor}";
assert.equal(sirve(saldo, "venta"), true);
assert.equal(sirve(saldo, "cliente"), false); // {venta} y {entrega} no están en Clientes
assert.equal(sirve("Hola {cliente}, debés {saldo /3}. {vendedor}", "cliente"), true);
assert.equal(sirve("Hola {cliente}, te paso el {nombre}", "venta"), false); // mezcla: no sale en ningún lado
assert.equal(sirve("Hola {cliente}, te paso el {nombre}", "modelo"), false);
for (const d of ["modelo", "presupuesto", "venta", "cliente"]) assert.equal(sirve("Gracias por elegirnos {hola}", d), true); // sin variables: en todos

// ---------- Con IA: las instrucciones y lo que devuelve ----------
const pedido = pedidoIA();
for (const v of VARIABLES) assert(pedido.includes(`- {${v.clave}}: `), v.clave); // están todas
const deEjemplo = leerIA(pedido); // el JSON de ejemplo de las instrucciones tiene que estar bien
assert.deepEqual(deEjemplo.map((p) => [p.nombre, p.errores]), [["Precio y medidas", []]]);
assert.match(deEjemplo[0].texto, /^Hola! Te paso el \*\{nombre\}\*\n\n📐/);
const J = '{"plantillas":[{"nombre":"Aviso","mensaje":"Hola {cliente}!\\n\\nTe queda: {saldo}"}]}';
const bien = [{ nombre: "Aviso", texto: "Hola {cliente}!\n\nTe queda: {saldo}", errores: [] }];
assert.deepEqual(leerIA(J), bien);
assert.deepEqual(leerIA("Listo! Usé {cliente} y {saldo}:\r\n```json\r\n" + J + "\r\n```\nSi querés, la cambio {avisame}."), bien);
assert.deepEqual(leerIA("Acá va, con {cliente}: " + J + " ¡Suerte!"), bien); // sin bloque de código
assert.deepEqual(leerIA(J.replaceAll("\\n", "\n")), bien); // con los saltos de línea sin escapar
assert.deepEqual(leerIA(J.replaceAll('"', "”")), bien); // con las comillas cambiadas al copiar
assert.deepEqual(leerIA('[{"nombre":"Aviso","texto":"Hola {{cliente}}!\\n\\nTe queda: {{ saldo }}"}]'), bien); // con las llaves de otros sistemas
assert.deepEqual(leerIA('{"nombre":"Aviso","mensaje":"Hola {{cliente}}"}'), [{ nombre: "Aviso", texto: "Hola {cliente}", errores: [] }]); // una sola, sin la lista
for (const x of ["", "hola", "{cliente}", "[]", '{"plantillas":[]}', '{"plantillas":[{"nombre":"A"', "null", "[1,2]"]) assert.deepEqual(leerIA(x), [], x);
const errores = (mensaje, nombre = "X") => leerIA(JSON.stringify({ plantillas: [{ nombre, mensaje }] }))[0].errores.join(" ");
assert.match(errores("Total {precio_total} y {precio + 25%}"), /^\{precio_total\}, \{precio \+ 25%\}: no son variables/);
assert.match(errores("{medidas /3}"), /cuenta/); // cuentas solo con la plata
assert.match(errores("Hola {cliente}, te paso el {nombre}"), /secciones distintas/);
assert.match(errores("Hola", ""), /Falta el nombre/);
assert.match(errores(""), /Falta el mensaje/);
assert.match(errores("x".repeat(4001)), /muy largo/);
assert.equal(errores("*{NOMBRE}* {precio +28,5% /6}"), "");

console.log("Plantillas: todo OK");
