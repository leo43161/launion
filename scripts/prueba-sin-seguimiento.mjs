// Prueba de las ventas con y sin seguimiento contra la API de IADEV (con npm run iadev andando): node scripts/prueba-sin-seguimiento.mjs
// Una venta sin seguimiento es igual a una de antes de que existiera el taller: no entra sola, se activa a mano y se le puede sacar.
// Crea dos ventas de prueba y las borra al final. Solo corre contra la base iadev de la compu.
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

const seguir = async (codigo) => { // lo que ve el cliente, sin usuario
  const r = await fetch("http://localhost:8000/index.php?r=seguimiento", { method: "POST", body: JSON.stringify({ codigo }) });
  return [r.status, await r.json()];
};

const op = await vendedor("venta/nueva");
const silla = sql("SELECT p.id FROM productos p JOIN categorias c ON c.id = p.categoria_id WHERE c.nombre = 'Sillas y sillones' LIMIT 1;");
const efectivo = op.medios.find((m) => m.tipo === "efectivo").id;
const venta = {
  vendedor_id: op.vendedores[0].id,
  cliente: { id: null, nombre: "Prueba", apellido: "Seguimiento", dni: `98${String(Date.now()).slice(-6)}`, estado_civil: "", fecha_nacimiento: "", telefonos: [{ numero_completo: "5493810000099", es_whatsapp: true }],
    email: "", direccion: { calle: "Falsa", numero: "123", piso: "", departamento: "", barrio: "", localidad_id: op.localidades[0].id }, margen_credito: null, tipo: "casa", comercio: null },
  items: [
    { id: 0, producto_id: Number(silla), presupuesto_id: null, codigo: "S-1", nombre: "Silla sin taller", descripcion: "Silla", cantidad: 2, precio_unitario: 1000, precio_lista: 0, notas_taller: "Patas negras", adjuntos: [] },
    { id: 0, producto_id: null, presupuesto_id: null, codigo: "M-1", nombre: "Mueble a medida", descripcion: "Placard 200 × 240", cantidad: 1, precio_unitario: 5000, precio_lista: 0, notas_taller: "", adjuntos: [] },
  ],
  fecha_entrega: "2027-01-15", tipo_entrega: "envio", entrega_a: "particular", descuento_pct: null, descuento: null, notas: "",
  pagos: [{ medio_pago_id: efectivo, monto: 1000, cuenta_bancaria_id: null, posnet_plan_id: null, referencia: "" }], credito: null,
};
const antes = (await taller("taller")).muebles.map((x) => x.id);
const creadas = [];
const guardar = async (cambio) => {
  const r = await vendedor("venta/guardar", { body: { ...venta, cliente: { ...venta.cliente, dni: `98${String(Date.now()).slice(-6)}` }, ...cambio } });
  creadas.push(r.id);
  return r;
};

try {
  // ---------- Sin seguimiento: no entra al taller, ni al guardarla ni al tocarla después ----------
  const vieja = await guardar({ seguimiento: false }), id = vieja.id;
  assert.equal(vieja.seguimiento, false);
  const ficha = async () => (await vendedor("venta", { query: { id } })).venta;
  const muebles = async () => (await vendedor("taller/venta", { query: { id } })).muebles;
  const etapas = async () => (await muebles()).map((m) => m.pasos.length);
  const enTablero = async () => (await taller("taller")).muebles.filter((m) => m.venta_id === id).length;
  assert.equal((await ficha()).seguimiento, false);
  assert.deepEqual([await etapas(), await enTablero()], [[0, 0], 0]);
  assert.deepEqual((await vendedor("ventas")).ventas.find((v) => v.id === id).items.map((i) => [i.etapas, i.etapa]), [[0, null], [0, null]]);
  let [estado, r] = await seguir(vieja.codigo_seguimiento);
  assert.equal(estado, 404);
  assert.match(r.error, /no tiene seguimiento/);
  const items = (await ficha()).items;
  const editar = async (lista) => admin("venta/editar", { body: { ...venta, id, seguimiento: true, cliente: { ...venta.cliente, id: (await ficha()).cliente_id, dni: (await ficha()).cliente.dni }, items: lista } });
  await editar([{ ...venta.items[0], id: items[0].id }, { ...venta.items[1], id: items[1].id }, { ...venta.items[1], nombre: "Sumado al editar" }]);
  assert.deepEqual(await etapas(), [0, 0, 0]); // editarla no la mete en el taller, aunque el formulario mande seguimiento
  await vendedor("venta/estado", { body: { id, fecha_entrega: "2027-02-01" } });
  await vendedor("venta/estado", { body: { id, entregada: true } });
  await vendedor("venta/seguimiento", { body: { id, activar: true }, codigo: 409 }); // ya entregada: no tiene sentido
  await vendedor("venta/estado", { body: { id, entregada: false } });
  assert.deepEqual([await etapas(), await enTablero()], [[0, 0, 0], 0]);

  // ---------- Activarla: cada mueble en la etapa en la que está hoy ----------
  await taller("venta/seguimiento", { body: { id, activar: true }, codigo: 403 });
  await taller("venta/etapas", { query: { id }, codigo: 403 });
  await vendedor("venta/seguimiento", { body: { id, activar: false }, codigo: 409 }); // no hay nada para quitar
  const opciones = (await vendedor("venta/etapas", { query: { id } })).muebles;
  assert.deepEqual(opciones.map((m) => [m.etapas.length, m.etapas[0].posicion]), [[7, 1], [7, 1], [7, 1]]);
  assert.deepEqual(await etapas(), [0, 0, 0]); // mirar las opciones no crea nada
  const [a, b, c] = opciones;
  assert.notEqual(a.etapas[0].nombre, b.etapas[0].nombre); // la silla va por Tapicería y el mueble a medida por la general
  await vendedor("venta/seguimiento", { body: { id, activar: true, etapas: [{ item_id: a.id, posicion: 99 }] }, codigo: 409 });
  await vendedor("venta/seguimiento", { body: { id, activar: true, etapas: [{ item_id: antes[0], posicion: 1 }] }, codigo: 409 }); // un mueble de otra venta
  assert.deepEqual(await etapas(), [0, 0, 0]); // si algo falla no queda a medias
  await vendedor("venta/seguimiento", { body: { id, activar: true, etapas: [{ item_id: a.id, posicion: 4 }, { item_id: b.id, posicion: 7 }] } });
  let [ma, mb, mc] = await muebles();
  assert.deepEqual([ma.posicion, mb.posicion, mc.posicion, await enTablero()], [4, 7, 1, 3]);
  assert.deepEqual(ma.pasos.map((p) => p.estado), ["terminada", "terminada", "terminada", "en_curso", "pendiente", "pendiente", "pendiente"]);
  assert(ma.pasos.slice(0, 3).every((p) => p.terminado_en === null && p.terminado_por === null)); // no se inventa cuándo ni quién
  assert.deepEqual(ma.pasos.map((p) => p.nombre), a.etapas.map((e) => e.nombre)); // las mismas que se ofrecieron
  assert(Date.now() - new Date(ma.ultimo_avance.replace(" ", "T")) < 36e5); // cuenta desde hoy, no desde la venta
  await vendedor("venta/seguimiento", { body: { id, activar: true }, codigo: 409 }); // dos veces, no
  assert.equal((await ficha()).seguimiento, true);
  [estado, r] = await seguir(vieja.codigo_seguimiento);
  assert.deepEqual([estado, r.pedido.muebles.length, r.pedido.muebles[0].pasos.filter((p) => p.estado === "terminada").length], [200, 3, 3]);

  // ---------- Quitarlo: sin avances, el vendedor; con avances, solo el administrador y avisado ----------
  await vendedor("venta/seguimiento", { body: { id, activar: false } });
  assert.deepEqual([await etapas(), await enTablero(), (await ficha()).seguimiento], [[0, 0, 0], 0, false]);
  assert.equal(sql(`SELECT COUNT(*) FROM ventas_items WHERE venta_id = ${id} AND plantilla_etapas_id IS NOT NULL;`), "0");
  await vendedor("venta/seguimiento", { body: { id, activar: true, etapas: [{ item_id: c.id, posicion: 2 }] } });
  await taller("taller/avanzar", { body: { item_id: c.id, posicion: 2, foto: "assets/ventas/" + "cd".repeat(16) + ".jpg" } });
  await taller("taller/problema", { body: { item_id: a.id, texto: "Prueba: falta tela" } });
  await vendedor("venta/seguimiento", { body: { id, activar: false, borrar_avance: true }, codigo: 403 });
  await admin("venta/seguimiento", { body: { id, activar: false }, codigo: 409 });
  assert.equal(await enTablero(), 3);
  await admin("venta/seguimiento", { body: { id, activar: false, borrar_avance: true } });
  assert.deepEqual([await etapas(), await enTablero()], [[0, 0, 0], 0]);
  assert.equal(sql(`SELECT COUNT(*) FROM items_problemas WHERE venta_item_id IN (${a.id}, ${b.id}, ${c.id});`), "0");
  assert.equal((await seguir(vieja.codigo_seguimiento))[0], 404);
  const historial = (await ficha()).historial.map((h) => h.texto).join("\n");
  assert.equal(historial.match(/Seguimiento activado/g).length, 2);
  assert.match(historial, /Seguimiento quitado: los muebles salieron del taller y se borró/);

  // ---------- Una venta nueva entra sola, también desde un panel que todavía no manda el dato ----------
  const nueva = await guardar({});
  assert.equal(nueva.seguimiento, true);
  assert.deepEqual((await vendedor("taller/venta", { query: { id: nueva.id } })).muebles.map((m) => m.posicion), [1, 1]);
  await admin("venta/estado", { body: { id: nueva.id, estado: "cancelada", motivo: "Prueba" } });
  await admin("venta/seguimiento", { body: { id: nueva.id, activar: false }, codigo: 409 });

  // ---------- Ningún stored procedure llena todo de una ----------
  const cuantas = () => sql("SELECT COUNT(*) FROM items_etapas;");
  const habia = cuantas();
  sql("CALL taller_etapas_crear(NULL);");
  assert.equal(cuantas(), habia);
} finally {
  for (const id of creadas) {
    await admin("venta/eliminar", { body: { id, motivo: "Prueba del seguimiento" } });
    sql(borrarPrueba(id));
  }
}
assert.deepEqual((await taller("taller")).muebles.map((x) => x.id), antes); // el tablero queda como estaba
console.log("Con y sin seguimiento: todo OK");
