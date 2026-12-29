// Prueba del taller contra la API de IADEV (con npm run iadev andando): node scripts/prueba-taller.mjs
// Crea una venta de prueba, la hace pasar por todo el taller y la elimina al final. Solo corre contra la base iadev de la compu.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { borrarPrueba } from "./borrar-prueba.mjs";

const config = readFileSync("api/config.php", "utf8");
assert(config.includes("'db_nombre' => 'iadev'") && config.includes("127.0.0.1;port=3308"), "api/config.php no apunta a la base iadev");
const secreto = config.match(/'jwt_secreto' => '([^']+)'/)[1];
const sql = (texto) => {
  const r = spawnSync("docker", ["exec", "-i", "lu_mysql_iadev", "sh", "-c", 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N --default-character-set=utf8mb4 iadev'], { input: texto, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

// Un token por usuario, firmado como en api/lib.php: así no hace falta ninguna contraseña
const b64 = (x) => Buffer.from(x).toString("base64url");
const token = (id) => {
  const cuerpo = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ sub: id, iat: 0, exp: Math.floor(Date.now() / 1000) + 600 }))}`;
  return `${cuerpo}.${createHmac("sha256", secreto).update(cuerpo).digest("base64url")}`;
};
const usuarios = Object.fromEntries(sql("SELECT nombre_usuario, id FROM usuarios WHERE nombre_usuario IN ('admin_local', 'vendedor1', 'taller1');").split("\n").map((l) => l.split("\t")));
const como = (usuario) => async (ruta, { body, query, codigo = 200 } = {}) => {
  const r = await fetch(`http://localhost:8000/index.php?${new URLSearchParams({ r: ruta, ...query })}`, {
    method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token(Number(usuarios[usuario]))}` }, body: body && JSON.stringify(body) });
  const texto = await r.text();
  assert.equal(r.status, codigo, `${usuario} ${ruta}: ${r.status} ${texto.slice(0, 300)}`);
  return JSON.parse(texto);
};
const admin = como("admin_local"), vendedor = como("vendedor1"), taller = como("taller1");

// ---------- Permisos ----------
for (const ruta of ["ventas", "presupuestos", "caja", "usuarios"]) await taller(ruta, { codigo: 403 });
await taller("venta", { query: { id: 2 }, codigo: 403 });
await vendedor("taller", { codigo: 403 });
await vendedor("presupuestos");
await vendedor("taller/avanzar", { body: { item_id: 1, posicion: 1 }, codigo: 403 });
const conPresupuesto = sql("SELECT producto_id FROM presupuestos WHERE producto_id IS NOT NULL LIMIT 1;");
if (conPresupuesto) {
  assert.deepEqual((await taller("producto", { query: { id: conPresupuesto } })).producto.presupuestos, []);
  assert.notEqual((await vendedor("producto", { query: { id: conPresupuesto } })).producto.presupuestos.length, 0);
}
const inicial = await taller("taller");
assert.equal(inicial.etapas.length, Number(sql("SELECT COUNT(*) FROM plantillas_etapas_pasos pp JOIN plantillas_etapas pe ON pe.id = pp.plantilla_etapas_id WHERE pe.activo = 1;")));
const claves = Object.keys(inicial.muebles[0]).join(" ");
assert.doesNotMatch(claves, /precio|total|saldo|telefono|dni|apellido/); // el taller no recibe nada de esto

// ---------- Una venta con dos muebles: uno de tapicería y uno a medida ----------
const op = await vendedor("venta/nueva");
const silla = sql("SELECT p.id FROM productos p JOIN categorias c ON c.id = p.categoria_id WHERE c.nombre = 'Sillas y sillones' LIMIT 1;");
const efectivo = op.medios.find((m) => m.tipo === "efectivo").id;
const venta = {
  vendedor_id: op.vendedores[0].id,
  cliente: { id: null, nombre: "Prueba", apellido: "Taller", dni: `98${String(Date.now()).slice(-6)}`, estado_civil: "", fecha_nacimiento: "", telefonos: [{ numero_completo: "5493810000099", es_whatsapp: true }],
    email: "", direccion: { calle: "Falsa", numero: "123", piso: "", departamento: "", barrio: "", localidad_id: op.localidades[0].id }, margen_credito: null, tipo: "casa", comercio: null },
  items: [
    { id: 0, producto_id: Number(silla), presupuesto_id: null, codigo: "S-1", nombre: "Silla de prueba", descripcion: "Silla", cantidad: 2, precio_unitario: 1000, precio_lista: 0, notas_taller: "Patas negras", adjuntos: [] },
    { id: 0, producto_id: null, presupuesto_id: null, codigo: "M-1", nombre: "Mueble a medida", descripcion: "Placard 200 × 240", cantidad: 1, precio_unitario: 5000, precio_lista: 0, notas_taller: "", adjuntos: [] },
  ],
  fecha_entrega: "2027-01-15", tipo_entrega: "envio", entrega_a: "particular", descuento_pct: null, descuento: null, notas: "",
  pagos: [{ medio_pago_id: efectivo, monto: 1000, cuenta_bancaria_id: null, posnet_plan_id: null, referencia: "" }], credito: null,
};
const { id } = await vendedor("venta/guardar", { body: venta });
const ver = async () => (await vendedor("taller/venta", { query: { id } })).muebles;
let [a, b] = await ver();
assert.deepEqual([a.recorrido, a.posicion, a.pasos.length, a.pasos[0].estado], ["Tapicería", 1, 7, "en_curso"]);
assert.deepEqual([b.recorrido, b.posicion, b.cliente], ["Melamina y MDF", 1, "Prueba"]);
const en = async (item) => (await ver()).find((m) => m.id === item);

// ---------- Avanzar, deshacer y saltear ----------
await taller("taller/avanzar", { body: { item_id: a.id, posicion: 1, nota: "Lista", foto: "assets/ventas/" + "ab".repeat(16) + ".jpg" } });
let m = await en(a.id);
assert.deepEqual([m.posicion, m.pasos[0].estado, m.pasos[0].nota, m.pasos[0].fotos.length, m.pasos[0].terminado_por], [2, "terminada", "Lista", 1, "Taller Prueba"]);
await taller("taller/avanzar", { body: { item_id: a.id, posicion: 1 }, codigo: 409 }); // dos toques o dos personas: avanza una sola vez
await admin("taller/deshacer", { body: { item_id: a.id, posicion: 1 }, codigo: 409 }); // solo lo deshace quien lo hizo
await taller("taller/deshacer", { body: { item_id: a.id, posicion: 1 } });
m = await en(a.id);
assert.deepEqual([m.posicion, m.pasos[0].estado, m.pasos[0].nota, m.pasos[0].fotos.length, m.pasos[1].estado], [1, "en_curso", null, 0, "pendiente"]);
await taller("taller/avanzar", { body: { item_id: a.id, posicion: 1, saltear: true } });
assert.equal((await en(a.id)).pasos[0].estado, "salteada");
await taller("taller/avanzar", { body: { item_id: a.id, posicion: 2, foto: "assets/ventas/../../api/config.php" }, codigo: 400 });
// Dos personas a la vez sobre la misma etapa: una sola la pasa
const pedidos = await Promise.all([taller, admin].map((quien) => quien("taller/avanzar", { body: { item_id: a.id, posicion: 2 } }).then(() => 200, () => 409)));
assert.deepEqual(pedidos.sort(), [200, 409]);
assert.equal((await en(a.id)).posicion, 3);

// ---------- Problemas ----------
await taller("taller/problema", { body: { item_id: a.id, texto: "" }, codigo: 400 });
await taller("taller/problema", { body: { item_id: a.id, texto: "Falta material: tela gris ñandú" } });
m = await en(a.id);
assert.equal(m.problema, "Falta material: tela gris ñandú");
await taller("taller/problema/resolver", { body: { id: m.problemas[0].id }, codigo: 403 }); // solo el administrador
await admin("taller/problema/resolver", { body: { id: m.problemas[0].id } });
await admin("taller/problema/resolver", { body: { id: m.problemas[0].id }, codigo: 409 });
assert.deepEqual([(await en(a.id)).problema, (await en(a.id)).problemas[0].resuelto_por], [null, "Admin Local"]);

// ---------- Pausa ----------
await vendedor("venta/estado", { body: { id, estado: "pausa", motivo: "" } });
await taller("taller/avanzar", { body: { item_id: a.id, posicion: 3 }, codigo: 409 });
assert.equal((await taller("taller")).muebles.at(-1).estado, "pausa"); // al final del tablero
await vendedor("venta/estado", { body: { id, estado: "activa", motivo: "" } });

// ---------- Editar la venta no pierde el avance ----------
const editar = { ...venta, id, cliente: { ...venta.cliente, id: (await admin("venta", { query: { id } })).venta.cliente_id } };
await admin("venta/editar", { body: { ...editar, items: venta.items.map(({ id: _, ...x }) => x) }, codigo: 409 }); // un panel viejo no manda los ids
await admin("venta/editar", { body: { ...editar, items: [{ ...venta.items[0], id: 999999 }] }, codigo: 409 });
await admin("venta/editar", { body: { ...editar, items: [{ ...venta.items[0], id: a.id, nombre: "Silla editada" }, { ...venta.items[1], nombre: "Mueble nuevo" }] } }); // saca b y suma otro
let muebles = await ver();
assert.deepEqual(muebles.map((x) => [x.nombre, x.posicion, x.problemas.length]), [["Silla editada", 3, 1], ["Mueble nuevo", 1, 0]]);
assert.equal(muebles[0].id, a.id);
assert(!muebles.some((x) => x.id === b.id));
await taller("taller/venta", { query: { item: b.id }, codigo: 404 });
// El código del cliente, para mandarle el link: lo recibe el vendedor, el taller no
assert.match((await vendedor("taller/venta", { query: { id } })).seguimiento.codigo, /^[A-Z0-9]{6}$/i);
assert.equal((await taller("taller/venta", { query: { id } })).seguimiento, null);
b = muebles[1];

// ---------- Hasta la entrega ----------
for (let p = 3; p <= 7; p++) await taller("taller/avanzar", { body: { item_id: a.id, posicion: p } });
const entregada = async () => (await vendedor("venta", { query: { id } })).venta.entregado_en;
assert.equal(await entregada(), null); // falta el otro mueble
for (let p = 1; p <= 6; p++) await taller("taller/avanzar", { body: { item_id: b.id, posicion: p } });
await taller("taller/avanzar", { body: { item_id: b.id, posicion: 7, saltear: true }, codigo: 409 }); // la entrega no se saltea
await taller("taller/avanzar", { body: { item_id: b.id, posicion: 7 } });
assert.notEqual(await entregada(), null);
assert(!(await taller("taller")).muebles.some((x) => x.venta_id === id));
await taller("taller/deshacer", { body: { item_id: b.id, posicion: 7 } }); // deshacer la última también quita la entrega
assert.equal(await entregada(), null);
await taller("taller/avanzar", { body: { item_id: b.id, posicion: 7 } });
await vendedor("venta/estado", { body: { id, entregada: false } }); // "No está entregada": vuelven al tablero, en la última
assert.deepEqual((await ver()).map((x) => x.posicion), [7, 7]);
assert.equal((await taller("taller")).muebles.filter((x) => x.venta_id === id).length, 2);
const historial = (await vendedor("venta", { query: { id } })).venta.historial.map((h) => h.texto).join("\n");
assert.match(historial, /Silla de prueba: terminó «Corte y preparación de madera»/);
assert.match(historial, /Venta entregada: el taller entregó todos sus muebles/);

await admin("venta/eliminar", { body: { id, motivo: "Prueba del taller" } });
sql(borrarPrueba(id));

// Una venta de muchos muebles con nombres largos: la lista trae el resumen entero (MySQL lo cortaba a 1024 letras) y todos los teléfonos, para buscar
const larga = (await vendedor("venta/guardar", { body: { ...venta,
  cliente: { ...venta.cliente, dni: `98${String(Date.now()).slice(-6)}`, telefonos: [...venta.cliente.telefonos, { numero_completo: "5493810000097", es_whatsapp: false }] },
  items: Array.from({ length: 12 }, (_, i) => ({ ...venta.items[1], nombre: `${"Mueble de nombre largo ".repeat(5)}número ${i + 1}` })) } })).id;
try {
  const fila = (await vendedor("ventas")).ventas.find((v) => v.id === larga);
  assert.match(fila.muebles, /número 12$/);
  assert.equal(fila.telefonos, "5493810000099 5493810000097");
} finally {
  await admin("venta/eliminar", { body: { id: larga, motivo: "Prueba del taller" } });
  sql(borrarPrueba(larga));
}
assert.deepEqual((await taller("taller")).muebles.map((x) => x.id), inicial.muebles.map((x) => x.id)); // el tablero queda como estaba
console.log("Taller: todo OK");
