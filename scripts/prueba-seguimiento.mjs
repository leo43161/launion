// Prueba del seguimiento para el cliente contra la API de IADEV (con npm run iadev andando): node scripts/prueba-seguimiento.mjs
// Usa las ventas inventadas de scripts/taller-prueba.sql. Lo que cambia en la base iadev, lo deja como estaba.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const config = readFileSync("api/config.php", "utf8");
assert(config.includes("'db_nombre' => 'iadev'") && config.includes("127.0.0.1;port=3308"), "api/config.php no apunta a la base iadev");
const sql = (texto) => {
  const r = spawnSync("docker", ["exec", "-i", "lu_mysql_iadev", "sh", "-c", 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N --default-character-set=utf8mb4 iadev'], { input: texto, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const ver = async (body, codigo = 200) => { // sin token: lo usa cualquiera
  const r = await fetch("http://localhost:8000/index.php?r=seguimiento", { method: "POST", body: JSON.stringify(body) });
  const texto = await r.text();
  assert.equal(r.status, codigo, `${JSON.stringify(body)}: ${r.status} ${texto.slice(0, 300)}`);
  return codigo === 200 ? JSON.parse(texto).pedido : JSON.parse(texto).error;
};

const [id, numero, codigo, item] = sql(`SELECT v.id, v.numero, v.codigo_seguimiento, i.id FROM ventas v JOIN ventas_items i ON i.venta_id = v.id
  WHERE v.notas = 'Prueba del taller' AND i.nombre = 'Cómoda 8 Cajones Premium' LIMIT 1;`).split("\t");

// ---------- Se entra solo con el código, en mayúsculas o minúsculas, y con la O por el 0 y la I por el 1 ----------
const p = await ver({ codigo });
assert.equal(p.numero, Number(numero));
assert.deepEqual(await ver({ codigo: codigo.toLowerCase() }), p);
assert.equal(p.muebles.length, 2);
assert.equal(p.codigo, codigo);
const conCero = "A0B1C2";
sql(`UPDATE ventas SET codigo_seguimiento = '${conCero}' WHERE id = ${id};`);
try { assert.equal((await ver({ codigo: "AOBIC2" })).codigo, conCero); }
finally { sql(`UPDATE ventas SET codigo_seguimiento = '${codigo}' WHERE id = ${id};`); }

// ---------- Con otra cosa no se ve nada ----------
for (const datos of [{}, { codigo: "ZZZZZZ" }, { codigo: "%" }, { codigo: "______" }, { codigo: `LU-${numero.padStart(4, "0")}` }, { numero, codigo: "" }]) await ver(datos, 404);

// ---------- Dos ventas con el mismo código: no muestra ninguna, y seguimiento_codigo le pone otro a la nueva ----------
const [otra, suyo] = sql(`SELECT id, codigo_seguimiento FROM ventas WHERE estado <> 'eliminada' AND id <> ${id} LIMIT 1;`).split("\t");
try {
  sql(`UPDATE ventas SET codigo_seguimiento = '${codigo}' WHERE id = ${otra};`);
  await ver({ codigo }, 404);
  assert.notEqual(sql(`CALL seguimiento_codigo(${otra}); SELECT codigo_seguimiento FROM ventas WHERE id = ${otra};`), codigo);
  assert.equal((await ver({ codigo })).numero, Number(numero));
  assert.equal(sql(`CALL seguimiento_codigo(${id}); SELECT codigo_seguimiento FROM ventas WHERE id = ${id};`), codigo); // si no se repite, no lo toca
} finally { sql(`UPDATE ventas SET codigo_seguimiento = '${suyo}' WHERE id = ${otra};`); }

// ---------- Solo lo público ----------
assert.deepEqual(Object.keys(p).sort(), ["cliente", "codigo", "entregado_en", "estado", "fecha_entrega", "muebles", "numero", "tipo_entrega", "vendido_en"]);
assert.deepEqual(Object.keys(p.muebles[0]).sort(), ["alto_cm", "ancho_cm", "cantidad", "color", "color_secundario", "diametro_cm", "foto", "id", "nombre", "pasos", "profundidad_cm", "texto_medidas"]);
assert.deepEqual(Object.keys(p.muebles[0].pasos[0]).sort(), ["estado", "fotos", "id", "nombre", "terminado_en", "texto"]);
assert.doesNotMatch(JSON.stringify(p), /Gómez|Tiradores negros|correderas de cierre|Taller Prueba/); // apellido, notas, problema y quién lo hizo
assert(p.muebles[0].pasos.every((x) => x.texto));

// ---------- Etapas salteadas, fotos ocultas y ventas en pausa o eliminadas ----------
const etapas = sql(`SELECT id, posicion FROM items_etapas WHERE venta_item_id = ${item} ORDER BY posicion;`).split("\n").map((l) => l.split("\t")[0]);
const antes = sql(`SELECT estado FROM items_etapas WHERE id = ${etapas[1]};`);
try {
  sql(`UPDATE items_etapas SET estado = 'salteada' WHERE id = ${etapas[1]};
    INSERT INTO items_etapas_fotos (item_etapa_id, url, visible_cliente) VALUES (${etapas[0]}, 'assets/ventas/prueba-si.jpg', 1), (${etapas[0]}, 'assets/ventas/prueba-no.jpg', 0);
    UPDATE ventas SET estado = 'pausa', motivo_estado = 'Motivo interno' WHERE id = ${id};`);
  const q = await ver({ codigo });
  const m = q.muebles.find((x) => x.id === Number(item));
  assert.equal(m.pasos.length, 6);
  assert(m.pasos[0].fotos.includes("assets/ventas/prueba-si.jpg"));
  assert.equal(q.estado, "pausa");
  assert.doesNotMatch(JSON.stringify(q), /prueba-no|Motivo interno/);
  sql(`UPDATE ventas SET estado = 'eliminada' WHERE id = ${id};`);
  await ver({ codigo }, 404);
} finally {
  sql(`UPDATE ventas SET estado = 'activa', motivo_estado = NULL WHERE id = ${id};
    UPDATE items_etapas SET estado = '${antes}' WHERE id = ${etapas[1]};
    DELETE FROM items_etapas_fotos WHERE url IN ('assets/ventas/prueba-si.jpg', 'assets/ventas/prueba-no.jpg');`);
}
assert.deepEqual(await ver({ codigo }), p);

console.log("Seguimiento: todo OK");
