// Prueba de Contratos y condiciones contra la API de IADEV (con npm run iadev andando): node scripts/prueba-documentos.mjs
// Crea un documento, lo cambia, lo elimina y al final lo borra. Solo corre contra la base iadev de la compu.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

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
const antes = sql("SELECT COUNT(*) FROM documentos;");
let id;
try {
  // Quién puede: el vendedor los ve pero no los escribe; el taller ni los ve
  await taller("documentos", { codigo: 403 });
  await vendedor("documento/guardar", { body: { nombre: "X", contenido: "" }, codigo: 403 });
  await vendedor("documento/estado", { body: { id: 1, eliminado: 1 }, codigo: 403 });

  // Lo que no se puede guardar
  await admin("documento/guardar", { body: { nombre: " ", contenido: "" }, codigo: 400 });
  await admin("documento/guardar", { body: { nombre: "x".repeat(121), contenido: "" }, codigo: 400 });
  await admin("documento/guardar", { body: { id: 999999, nombre: "X", contenido: "" }, codigo: 404 });
  await vendedor("documento", { query: { id: 999999 }, codigo: 404 });

  const contenido = '<h1 style="text-align: center;">Prueba</h1><p>Ñandú, “comillas” y 30 días.</p>';
  ({ id } = await admin("documento/guardar", { body: { nombre: "Documento de prueba", contenido } }));
  const { documento } = await vendedor("documento", { query: { id } });
  assert.equal(documento.contenido, contenido);
  assert.equal(documento.nombre, "Documento de prueba");
  assert(documento.actualizado_por);
  await admin("documento/guardar", { body: { id, nombre: "Documento cambiado", contenido: "" } });
  assert((await vendedor("documentos")).documentos.some((d) => d.id === id && d.nombre === "Documento cambiado"));

  // Eliminar y deshacer
  await admin("documento/estado", { body: { id, eliminado: 1 } });
  await vendedor("documento", { query: { id }, codigo: 404 });
  await admin("documento/guardar", { body: { id, nombre: "X", contenido: "" }, codigo: 404 });
  assert(!(await vendedor("documentos")).documentos.some((d) => d.id === id));
  await admin("documento/estado", { body: { id, eliminado: 0 } });
  await vendedor("documento", { query: { id } });
} finally {
  if (id) sql(`DELETE FROM documentos WHERE id = ${Number(id)};`);
}
assert.equal(sql("SELECT COUNT(*) FROM documentos;"), antes);
console.log("Documentos: todo OK");
