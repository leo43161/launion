// Prueba de las plantillas de etapas contra la API de IADEV (con npm run iadev andando): node scripts/prueba-etapas.mjs
// Crea una plantilla y una venta de prueba, las cambia y al final deja todo como estaba. Solo corre contra la base iadev de la compu.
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


const R = "configuracion/etapas";
for (const quien of [vendedor, taller]) await quien(R, { codigo: 403 });
await taller(R + "/quitar", { body: { id: 1 }, codigo: 403 });

const inicial = await admin(R);
const general = inicial.plantillas.find((p) => p.es_predeterminado);
const foto = () => sql("SELECT id, nombre, es_predeterminado, activo FROM plantillas_etapas ORDER BY id; SELECT plantilla_etapas_id, posicion, nombre, nombre_corto, texto_cliente, avisar_cliente FROM plantillas_etapas_pasos ORDER BY 1, 2; SELECT id, plantilla_etapas_id FROM categorias ORDER BY id; SELECT id, plantilla_etapas_id FROM productos WHERE plantilla_etapas_id IS NOT NULL;");
const antes = foto();
const fechas = () => sql("SELECT MAX(actualizado_en), COUNT(actualizado_en) FROM productos;");
const usoInicial = { predeterminada: general.id, categorias: inicial.categorias.map((c) => ({ id: c.id, plantilla_id: c.plantilla_id })), productos: inicial.productos.map((p) => ({ id: p.id, plantilla_id: p.plantilla_id })) };

const nombre = "Prueba " + String(Date.now()).slice(-6);
let id = 0, venta = 0;
try {
  // ---------- Lo que no deja guardar ----------
  const paso = (nombre, texto_cliente = "", x = {}) => ({ nombre, nombre_corto: "", texto_cliente, ...x });
  const mal = (body, codigo = 400) => admin(R + "/guardar", { body: { descripcion: "", ...body }, codigo });
  await mal({ nombre: "", pasos: [paso("A"), paso("B")] });
  await mal({ nombre, pasos: [paso("Entrega")] }); // hacen falta dos: la última es la entrega
  await mal({ nombre, pasos: [paso("Corte"), paso(" ")] });
  await mal({ nombre, pasos: [paso("Corte"), paso("CORTE")] }, 409);
  await mal({ nombre: general.nombre, pasos: [paso("A"), paso("B")] }, 409);
  await mal({ nombre, pasos: [{ ...paso("Corte"), nombre_corto: "x".repeat(15) }, paso("B")] });
  await mal({ id: 999999, nombre, pasos: [paso("A"), paso("B")] }, 404);
  assert.equal(foto(), antes); // nada quedó a medias

  // ---------- Una plantilla nueva, elegida para un modelo ----------
  let r = await admin(R + "/guardar", { body: { nombre, descripcion: "De prueba", pasos: [paso("Lijado", "Lo lijamos"), paso("Pintura", "Lo pintamos"), paso("Entrega", "Va para allá")] } });
  let mia = r.plantillas.find((p) => p.nombre === nombre);
  id = mia.id;
  assert.deepEqual(mia.pasos.map((p) => p.nombre), ["Lijado", "Pintura", "Entrega"]);
  const modelo = Number(sql("SELECT p.id FROM productos p JOIN categorias c ON c.id = p.categoria_id WHERE c.nombre = 'Sillas y sillones' AND p.plantilla_etapas_id IS NULL LIMIT 1;"));
  const tocados = fechas();
  await admin(R + "/uso", { body: { ...usoInicial, productos: [{ id: modelo, plantilla_id: 999999 }] }, codigo: 409 });
  r = await admin(R + "/uso", { body: { ...usoInicial, productos: [...usoInicial.productos, { id: modelo, plantilla_id: id }] } });
  assert(r.productos.some((p) => p.id === modelo && p.plantilla_id === id));
  assert.equal(Number(fechas().split("\t")[1]) - Number(tocados.split("\t")[1]) <= 1, true); // solo cambia la fecha del modelo elegido

  // ---------- Una venta: el modelo va con la suya; el mueble a medida, con la general ----------
  const op = await vendedor("venta/nueva");
  const item = (x) => ({ id: 0, producto_id: null, presupuesto_id: null, codigo: "E-1", nombre: "Mueble a medida", descripcion: "De prueba", cantidad: 1, precio_unitario: 1000, precio_lista: 0, notas_taller: "", adjuntos: [], ...x });
  venta = (await vendedor("venta/guardar", { body: {
    vendedor_id: op.vendedores[0].id,
    cliente: { id: null, nombre: "Prueba", apellido: "Etapas", dni: `98${String(Date.now()).slice(-6)}`, estado_civil: "", fecha_nacimiento: "", telefonos: [{ numero_completo: "5493810000098", es_whatsapp: true }],
      email: "", direccion: { calle: "Falsa", numero: "123", piso: "", departamento: "", barrio: "", localidad_id: op.localidades[0].id }, margen_credito: null, tipo: "casa", comercio: null },
    items: [item({ producto_id: modelo, nombre: "Silla con su plantilla" }), item()],
    fecha_entrega: "2027-01-15", tipo_entrega: "envio", entrega_a: "particular", descuento_pct: null, descuento: null, notas: "",
    pagos: [{ medio_pago_id: op.medios.find((m) => m.tipo === "efectivo").id, monto: 100, cuenta_bancaria_id: null, posnet_plan_id: null, referencia: "" }], credito: null } })).id;
  const ver = async () => (await vendedor("taller/venta", { query: { id: venta } })).muebles;
  const [silla, medida] = await ver();
  assert.deepEqual([silla.recorrido, silla.etapas, silla.etapa], [nombre, 3, "Lijado"]);
  assert.equal(medida.recorrido, general.nombre);
  assert.equal((await admin(R)).plantillas.find((p) => p.id === id).en_fabricacion, 1);

  // ---------- Cambiarla con un mueble en fabricación ----------
  await taller("taller/avanzar", { body: { item_id: silla.id, posicion: 1 } });
  const [lijado, pintura, entrega] = mia.pasos;
  // Se cruzan los nombres de dos etapas, cambia un texto y se suma una en el medio
  r = await admin(R + "/guardar", { body: { id, nombre, descripcion: "", pasos: [{ ...lijado, nombre: "Pintura", texto_cliente: "Texto A" }, { ...pintura, nombre: "Lijado", texto_cliente: "Texto B" }, paso("Secado"), { ...entrega, texto_cliente: "Hoy llega" }] } });
  mia = r.plantillas.find((p) => p.id === id);
  assert.deepEqual(mia.pasos.map((p) => p.nombre), ["Pintura", "Lijado", "Secado", "Entrega"]);
  // La hecha queda como se hizo; las que faltan toman el nombre y el texto nuevos, y no se suma ninguna
  assert.equal(sql(`SELECT GROUP_CONCAT(nombre, ':', COALESCE(texto_cliente, ''), ':', estado ORDER BY posicion SEPARATOR ' | ') FROM items_etapas WHERE venta_item_id = ${silla.id};`),
    "Lijado:Lo lijamos:terminada | Lijado:Texto B:en_curso | Entrega:Hoy llega:pendiente");
  assert.equal((await ver())[1].etapa, medida.etapa); // el otro mueble no se entera

  // ---------- Quitarla ----------
  await admin(R + "/quitar", { body: { id: general.id }, codigo: 409 }); // la general no se puede
  r = await admin(R + "/quitar", { body: { id } });
  assert(!r.plantillas.some((p) => p.id === id) && !r.productos.some((p) => p.id === modelo)); // el modelo vuelve a la de su tipo
  assert.equal(sql(`SELECT activo FROM plantillas_etapas WHERE id = ${id};`), "0"); // la usa una venta: queda guardada
  await mal({ nombre, pasos: [paso("A"), paso("B")] }, 409); // y su nombre, ocupado
  assert.equal((await taller("taller")).muebles.find((m) => m.id === silla.id).etapa, "Lijado"); // el mueble sigue en el tablero y se termina
  await taller("taller/avanzar", { body: { item_id: silla.id, posicion: 2 } });
  await taller("taller/avanzar", { body: { item_id: silla.id, posicion: 3 } });
  assert.equal((await ver())[0].posicion, null);
} finally {
  if (venta) { await admin("venta/eliminar", { body: { id: venta, motivo: "Prueba de las etapas" } }); sql(borrarPrueba(venta)); }
  await admin(R + "/uso", { body: usoInicial });
  if (id) sql(`UPDATE ventas_items SET plantilla_etapas_id = NULL WHERE plantilla_etapas_id = ${id}; DELETE FROM plantillas_etapas WHERE id = ${id};`);
}
assert.equal(foto(), antes); // las plantillas y lo que usa cada mueble quedan como estaban
console.log("Etapas: todo OK");
