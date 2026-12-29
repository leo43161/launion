// IADEV: el ambiente para desarrollar en la compu, con su propia base. No toca ninguna base de Ferozo.
//   npm run iadev          levanta todo: la base "iadev" (Docker, puerto 3308), la API en localhost:8000 y la web y el panel en localhost:5057
//   npm run iadev:base     borra la base iadev y la rearma: export de devuni (../db/a0101073_devuni.sql) + datos de prueba + db/cambios/*.sql
//   npm run iadev:probar   prueba los db/cambios/*.sql sobre una copia limpia de devuni, dos veces seguidas, y dice qué filas agregan.
//                          Si alguno cambia la estructura (tablas, columnas, índices, vistas, triggers) sin estar aprobado, falla.
// Los cambios de db/cambios/ se pueden correr más de una vez (ver db/CAMBIOS.md): por eso iadev los aplica todos en cada arranque.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = "iadev";
const LIMPIA = "iadev_limpia"; // la copia de devuni para probar los cambios: se crea y se borra en iadev:probar
const EXPORT = "../db/a0101073_devuni.sql";
const CAMBIOS = "db/cambios/";
const CONTENEDOR = "lu_mysql_iadev";
const PUERTO = 3308; // 3307 es el de npm run local

const con = (opcion) => process.argv.includes(opcion);
const docker = (args, input) => spawnSync("docker", args, { input, encoding: "utf8", maxBuffer: 1 << 28 });
const mysql = (sql, base = BASE, formato = "-N") => docker(["exec", "-i", CONTENEDOR, "sh", "-c",
  `MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot ${formato} --default-character-set=utf8mb4 ${base}`], sql);
function cortar(mensaje) {
  console.error(`\n✗ ${mensaje}\n`);
  process.exit(1);
}
function pedir(sql, base) {
  const r = mysql(sql, base);
  if (r.status !== 0) cortar(`Falló una consulta a la base local:\n${r.stderr}`);
  return r.stdout.trim();
}
const cambios = () => (existsSync(CAMBIOS) ? readdirSync(CAMBIOS).filter((n) => /^\d{3}-.*\.sql$/.test(n)).sort() : []);

/** Crea la base (o la pisa) con el export de devuni tal cual, sin datos de prueba ni cambios. */
function desdeExport(base) {
  if (!existsSync(EXPORT)) cortar(`Falta ${EXPORT}: exportá a0101073_devuni desde phpMyAdmin y guardalo ahí.`);
  const sql = readFileSync(EXPORT, "utf8");
  if (!sql.includes("-- Base de datos: `a0101073_devuni`")) cortar(`${EXPORT} no es un export de a0101073_devuni.`);
  // Sin esperar al disco en cada renglón: es una base de prueba y así carga en segundos
  pedir(`SET GLOBAL innodb_flush_log_at_trx_commit = 2; SET GLOBAL sync_binlog = 0; DROP DATABASE IF EXISTS ${base}; CREATE DATABASE ${base};`, "");
  const r = mysql(sql, base);
  if (r.status === 0) return sql.match(/Tiempo de generación: (.*)/)?.[1].trim() ?? "?";
  pedir(`DROP DATABASE ${base};`, ""); // a medio cargar no sirve
  cortar(`No se pudo cargar el export:\n${r.stderr}`);
}

if (docker(["version", "--format", "{{.Server.Version}}"]).status !== 0) cortar("Docker no está prendido: abrí Docker Desktop y probá de nuevo.");

// ---------- Configuración (no se sube al repo) ----------

if (!existsSync("api/config.php")) {
  const env = docker(["exec", CONTENEDOR, "printenv", "MYSQL_ROOT_PASSWORD"]);
  const nueva = env.status === 0 ? env.stdout.trim() : randomBytes(15).toString("base64url");
  writeFileSync("api/config.php", `<?php
/* Solo para la compu (está en .gitignore). Lo armó scripts/iadev.mjs: la API usa la base ${BASE} de Docker. */
return [
  'db_host' => '127.0.0.1;port=${PUERTO}',
  'db_nombre' => '${BASE}',
  'db_usuario' => 'root',
  'db_clave' => '${nueva}',
  'jwt_secreto' => '${randomBytes(32).toString("hex")}',
  'token_horas' => 12,
  'cors_origen' => 'http://localhost:5057',
  // Fuera del repo: lo que se sube en la compu no se mezcla con el código. Se ve en pantalla por scripts/iadev-router.php
  'carpeta_subidos' => __DIR__ . '/../../subidos-local/productos/subidos',
];
`);
}
if (!existsSync(".env.local")) copyFileSync(".env.example", ".env.local");
const config = readFileSync("api/config.php", "utf8");
if (!config.includes(`'db_nombre' => '${BASE}'`) || !config.includes(`127.0.0.1;port=${PUERTO}`))
  cortar(`api/config.php apunta a otra base. IADEV solo trabaja con la suya: renombrá ese archivo y volvé a correrlo.`);
const clave = config.match(/'db_clave' => '([^']*)'/)?.[1];
if (!clave) cortar("No encuentro db_clave en api/config.php.");

// ---------- El MySQL de Docker ----------

const estado = docker(["ps", "-a", "--filter", `name=^${CONTENEDOR}$`, "--format", "{{.State}}"]).stdout.trim();
if (!estado) {
  console.log("Creando el MySQL de IADEV (la primera vez tarda un minuto)…");
  const r = docker(["run", "-d", "--name", CONTENEDOR, "--restart", "unless-stopped", "-e", `MYSQL_ROOT_PASSWORD=${clave}`,
    "-p", `127.0.0.1:${PUERTO}:3306`, "-v", `${CONTENEDOR}:/var/lib/mysql`,
    "mysql:8.4", "--auto-increment-increment=3", "--auto-increment-offset=2"]); // 8.4 y de a 3, como en Ferozo
  if (r.status !== 0) cortar(r.stderr);
} else if (estado !== "running") docker(["start", CONTENEDOR]);
// Listo cuando atiende por red: la primera vez MySQL arranca uno provisorio sin red
for (let i = 0; docker(["exec", CONTENEDOR, "sh", "-c", 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -h127.0.0.1 -uroot -e "SELECT 1"']).status !== 0; i++) {
  if (i === 150) cortar(`El MySQL de IADEV no arrancó. Mirá qué dice: docker logs ${CONTENEDOR}`);
  await new Promise((listo) => setTimeout(listo, 1000));
}

// ---------- npm run iadev:probar ----------

if (con("--probar")) {
  // Todo lo que es estructura, en renglones que se puedan comparar
  const estructura = () => new Set(pedir(`
    SELECT CONCAT_WS(' ', 'tabla', TABLE_NAME, TABLE_TYPE, ENGINE, TABLE_COLLATION) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();
    SELECT CONCAT_WS(' ', 'columna', TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA, COLLATION_NAME) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE();
    SELECT CONCAT_WS(' ', 'índice', TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX, COLUMN_NAME, NON_UNIQUE) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE();
    SELECT CONCAT_WS(' ', 'relación', TABLE_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME, DELETE_RULE, UPDATE_RULE) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE();
    SELECT CONCAT_WS(' ', 'trigger', TRIGGER_NAME) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE();`, LIMPIA).split("\n"));
  const tablas = () => pedir("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY 1;", LIMPIA).split("\n");
  const filas = () => new Map(pedir(tablas().map((t) => `SELECT '${t}', COUNT(*) FROM \`${t}\``).join(" UNION ALL ") + ";", LIMPIA).split("\n").map((l) => l.split("\t")));

  console.log(`Copia limpia de devuni: export del ${desdeExport(LIMPIA)}`);
  let bien = true;
  for (const f of cambios()) {
    const sql = readFileSync(CAMBIOS + f, "utf8");
    const antes = estructura(), filasAntes = filas();
    console.log(`\n── ${f}`);
    let medio;
    for (const vez of [1, 2]) {
      const r = mysql(sql, LIMPIA, "-t");
      if (r.status !== 0) { console.log(`✗ Falló en la corrida ${vez}:\n${r.stderr}`); bien = false; break; }
      if (vez === 1) { console.log(r.stdout.trim()); medio = filas(); }
      if (/FALTA/.test(r.stdout)) { console.log(`✗ El control del final dice FALTA en la corrida ${vez}.`); bien = false; }
    }
    if (!medio) continue;
    const despues = estructura(), filasDespues = filas();
    const nuevas = [...medio].filter(([t, n]) => n !== filasAntes.get(t)).map(([t, n]) => `${t} ${filasAntes.get(t) ?? 0} → ${n}`);
    console.log(`Filas: ${nuevas.join(", ") || "ninguna tabla suma ni pierde filas"}`);
    if ([...filasDespues].some(([t, n]) => medio.get(t) !== n)) { console.log("✗ La segunda corrida volvió a agregar filas: no se puede repetir."); bien = false; }
    const distinto = [...despues].filter((x) => !antes.has(x)).map((x) => `+ ${x}`).concat([...antes].filter((x) => !despues.has(x)).map((x) => `- ${x}`));
    if (!distinto.length) console.log("Estructura: sin cambios");
    else if (/^-- Estructura: aprobada/m.test(sql)) console.log(`Estructura (aprobada):\n${distinto.join("\n")}`);
    else { console.log(`✗ Cambia la estructura y no está aprobado:\n${distinto.join("\n")}`); bien = false; }
  }
  pedir(`DROP DATABASE ${LIMPIA};`, "");
  if (!bien) cortar("Hay cambios que no están listos para entregar.");
  console.log("\n✓ Listos para correr en devuni.\n");
  process.exit(0);
}

// ---------- La base iadev ----------

const existe = pedir(`SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = '${BASE}';`, "") !== "0";
if (!existe || con("--base-nueva")) console.log(`Base ${BASE}: copia de devuni, export del ${desdeExport(BASE)}`);

// Datos de prueba, solo en la compu: admin_local (Administrador), vendedor1 y vendedor2 (Vendedor) y taller1 (Taller), con la contraseña de prueba del README
if (pedir("SELECT COUNT(*) FROM usuarios WHERE nombre_usuario = 'taller1';") === "0") {
  const hash = "$2y$10$vA6k5o6FEPx9F08nD1oi/uo8QRKr1KdHHQwU4PUr4gylECTnSOHVu"; // el de local.mjs
  const crear = ([usuario, nombre, puesto, lugar, rol]) => `
INSERT INTO personas (nombre, apellido) VALUES ('${nombre}', '');
INSERT INTO empleados (persona_id, puesto, lugar_trabajo) VALUES (LAST_INSERT_ID(), '${puesto}', '${lugar}');
INSERT INTO usuarios (empleado_id, rol_id, nombre_usuario, clave_hash, debe_cambiar_clave)
  SELECT LAST_INSERT_ID(), id, '${usuario}', '${hash}', 0 FROM roles WHERE nombre = '${rol}';`;
  pedir(`START TRANSACTION;${[
    ["admin_local", "Admin Local", "Administración", "showroom", "Administrador"],
    ["vendedor1", "Vendedor Prueba 1", "Vendedor", "showroom", "Vendedor"],
    ["vendedor2", "Vendedor Prueba 2", "Vendedor", "showroom", "Vendedor"],
    ["taller1", "Taller Prueba", "Carpintero", "fabrica", "Taller"],
  ].map(crear).join("")}\nCOMMIT;`);
  pedir(readFileSync("scripts/clientes-prueba.sql", "utf8"));
  console.log("Datos de prueba: admin_local, vendedor1, vendedor2, taller1 y 5 clientes con 8 ventas.");
}

for (const f of cambios()) {
  const r = mysql(readFileSync(CAMBIOS + f, "utf8"));
  if (r.status !== 0) cortar(`Falló ${CAMBIOS}${f}:\n${r.stderr}`);
  console.log(`Aplicado: ${f}`);
}
if (pedir("SELECT COUNT(*) FROM ventas WHERE notas = 'Prueba del taller';") === "0") {
  pedir(readFileSync("scripts/taller-prueba.sql", "utf8"));
  console.log("Ventas de prueba en el taller: 4, con 6 muebles.");
}
if (con("--solo-base")) process.exit(0);

// ---------- API, web y panel ----------

const php = existsSync("C:/xampp/php/php.exe") ? "C:/xampp/php/php.exe" : "php";
// Sin los avisos de "obsoleto" de PHP 8.5: salen antes del JSON y lo rompen. Ferozo es 7.4 y no los da
const api = spawn(php, ["-d", "error_reporting=E_ALL & ~E_DEPRECATED", "-S", "localhost:8000", "-t", "api", "scripts/iadev-router.php"]);
api.on("error", () => cortar("No encuentro PHP: instalá XAMPP en C:\\xampp o poné php en el PATH."));
for (const salida of [api.stdout, api.stderr]) salida.on("data", (d) => String(d).split("\n").map((l) => l.trim())
  .filter((l) => l && !/ (Accepted|Closing)$| \[[234]\d\d\]: /.test(l)).forEach((l) => console.log(`[api] ${l}`)));
// Con npm: next.config.ts mira npm_lifecycle_event. NEXT_PUBLIC_WEB_URL=/ → las fotos y "Ver web" salen de acá y no de la web real
const web = spawn("npm run dev -- -p 5057", { stdio: "inherit", shell: true, env: { ...process.env, NEXT_PUBLIC_AMBIENTE: "IADEV", NEXT_PUBLIC_WEB_URL: "/" } });
for (const p of [api, web]) p.on("exit", (codigo) => {
  api.kill();
  web.kill();
  process.exit(codigo ?? 0);
});
console.log(`\n  IADEV · Web: http://localhost:5057/   Panel: http://localhost:5057/admin/   Ctrl+C para cortar\n`);
