// Contratos y condiciones: lo que un documento guarda además del texto (el logo en la hoja, los datos que se completan con una venta y
// las firmas) y lo que devuelve la IA. Todo va adentro del mismo HTML que se guarda:
//   <!--hoja {…}-->                       al principio: el logo y la marca de agua (Hoja).
//   <span data-dato="dni"></span>         un dato: sale el de la venta elegida o, sin venta, un renglón para completar a mano.
//   <table data-firmas="[…]">             las firmas; el atributo recuerda cómo se armaron, para poder cambiarlas.
// Se prueba con node --no-warnings scripts/prueba-documento-ia.mjs
import { leerJson } from "./plantillas.ts"; // con la extensión, para que también lo lea node en la prueba

/** Los datos que se completan solos. ancho: el del renglón para escribir a mano, en mm. */
export const DATOS = [
  { clave: "cliente", texto: "Nombre del cliente", ejemplo: "Laura Gómez", ancho: 60, grupo: "Del cliente" },
  { clave: "dni", texto: "DNI", ejemplo: "30.111.222", ancho: 35, grupo: "Del cliente" },
  { clave: "telefono", texto: "Teléfono", ejemplo: "381 000-0101", ancho: 40, grupo: "Del cliente" },
  { clave: "domicilio", texto: "Domicilio", ejemplo: "San Martín 100 · San Miguel de Tucumán", ancho: 80, grupo: "Del cliente" },
  { clave: "correo", texto: "Correo", ejemplo: "laura@ejemplo.com", ancho: 55, grupo: "Del cliente" },
  { clave: "venta", texto: "Número de venta", ejemplo: "LU-0100", ancho: 25, grupo: "De la venta" },
  { clave: "fecha_venta", texto: "Fecha de la venta", ejemplo: "3 de marzo de 2026", ancho: 45, grupo: "De la venta" },
  { clave: "muebles", texto: "Muebles", ejemplo: "Cómoda 4 cajones, 2× Mesa de luz", ancho: 100, grupo: "De la venta" },
  { clave: "total", texto: "Total", ejemplo: "$ 850.000", ancho: 35, grupo: "De la venta" },
  { clave: "pagado", texto: "Lo que ya pagó", ejemplo: "$ 450.000", ancho: 35, grupo: "De la venta" },
  { clave: "saldo", texto: "Lo que falta pagar", ejemplo: "$ 400.000", ancho: 35, grupo: "De la venta" },
  { clave: "entrega", texto: "Fecha de entrega", ejemplo: "2 de abril de 2026", ancho: 45, grupo: "De la venta" },
  { clave: "direccion_entrega", texto: "Dirección de entrega", ejemplo: "San Martín 100 · San Miguel de Tucumán", ancho: 80, grupo: "De la venta" },
  { clave: "vendedor", texto: "Vendedor", ejemplo: "Pilar Díaz", ancho: 50, grupo: "De la venta" },
  { clave: "hoy", texto: "Fecha de hoy", ejemplo: "3 de marzo de 2026", ancho: 45, grupo: "De la venta" },
] as const;
export type Dato = (typeof DATOS)[number]["clave"];
export type ValoresDocumento = Partial<Record<Dato, string | null>>;
export const dato = (clave: string | null | undefined) => DATOS.find((d) => d.clave === clave);
export const DATOS_EJEMPLO = Object.fromEntries(DATOS.map((d) => [d.clave, d.ejemplo])) as ValoresDocumento;

/* ---------- el logo en la hoja ---------- */

export const LUGARES_LOGO = {
  "arriba-izquierda": "Arriba a la izquierda", "arriba-centro": "Arriba en el centro", "arriba-derecha": "Arriba a la derecha",
  "abajo-izquierda": "Abajo a la izquierda", "abajo-centro": "Abajo en el centro", "abajo-derecha": "Abajo a la derecha",
} as const;
export type LugarLogo = keyof typeof LUGARES_LOGO;
/** alto: en mm. nombre: con "La Unión Muebles" al lado. */
export interface LogoHoja { si: boolean; nombre: boolean; lugar: LugarLogo; alto: number }
/** La marca de agua, en el centro. opacidad: de 2 (casi no se ve) a 100. todas: en todas las hojas o solo en la primera. */
export interface FondoHoja { si: boolean; nombre: boolean; alto: number; opacidad: number; todas: boolean }
export interface Hoja { primera: LogoHoja; todas: LogoHoja; fondo: FondoHoja }

/** Los topes de cada tamaño, en mm. La hoja mide 210 × 297. */
export const TAMANO_LOGO = { primera: [10, 90], todas: [8, 40], fondo: [30, 290] } as const;
export const HOJA_SIN_LOGO: Hoja = {
  primera: { si: false, nombre: true, lugar: "arriba-izquierda", alto: 22 },
  todas: { si: false, nombre: false, lugar: "arriba-derecha", alto: 12 },
  fondo: { si: false, nombre: false, alto: 180, opacidad: 8, todas: true },
};

/** La configuración guardada o la de la IA, con cada valor dentro de lo permitido. Lo que falte sale de HOJA_SIN_LOGO. */
export function leerHoja(x: unknown): Hoja {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, Record<string, unknown> | null | undefined>;
  const entre = (v: unknown, [min, max]: readonly [number, number], si: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.min(max, Math.max(min, Math.round(Number(v)))) : si);
  const logo = (k: "primera" | "todas"): LogoHoja => {
    const l = o[k] ?? {}, base = HOJA_SIN_LOGO[k];
    const lugar = typeof l.lugar === "string" && Object.keys(LUGARES_LOGO).includes(l.lugar) && (k === "todas" || l.lugar.startsWith("arriba")) ? (l.lugar as LugarLogo) : base.lugar;
    return { si: l.si === true, nombre: typeof l.nombre === "boolean" ? l.nombre : base.nombre, lugar, alto: entre(l.alto, TAMANO_LOGO[k], base.alto) };
  };
  const f = o.fondo ?? {}, base = HOJA_SIN_LOGO.fondo;
  return { primera: logo("primera"), todas: logo("todas"), fondo: {
    si: f.si === true, nombre: typeof f.nombre === "boolean" ? f.nombre : base.nombre, alto: entre(f.alto, TAMANO_LOGO.fondo, base.alto),
    opacidad: entre(f.opacidad, [2, 100], base.opacidad), todas: f.todas !== false } };
}

/** Lo que se guarda, separado en la configuración de la hoja y el texto. */
export function separar(contenido: string): { hoja: Hoja; html: string } {
  const m = /^<!--hoja (\{[^<>]*\})-->/.exec(contenido);
  if (!m) return { hoja: HOJA_SIN_LOGO, html: contenido };
  let hoja: unknown = null;
  try { hoja = JSON.parse(m[1]); } catch {}
  return { hoja: leerHoja(hoja), html: contenido.slice(m[0].length) };
}
export const juntar = (hoja: Hoja, html: string): string => `<!--hoja ${JSON.stringify(hoja)}-->${html}`;

const BORDE = 10, MARGEN = 20, AIRE = 6; // mm: del borde de la hoja al logo, el margen del texto y lo que queda entre los dos
/** Los márgenes que hacen falta para que ningún logo pise el texto, en mm. extra: lo que se suma en la primera hoja. y: dónde va el logo de la primera. */
export function espacios({ primera, todas }: Hoja): { arriba: number; abajo: number; extra: number; y: number } {
  const alto = todas.si ? Math.max(MARGEN, BORDE + todas.alto + AIRE) : MARGEN;
  const arriba = todas.lugar.startsWith("arriba") ? alto : MARGEN, abajo = todas.lugar.startsWith("abajo") ? alto : MARGEN;
  const y = todas.si && todas.lugar.startsWith("arriba") ? arriba : BORDE; // con los dos arriba, el de la primera va debajo
  return { arriba, abajo, extra: primera.si ? Math.max(0, y + primera.alto + AIRE - arriba) : 0, y };
}

/* ---------- las firmas ---------- */

/** Quién firma y qué datos se le piden. datos: las claves de DATOS_FIRMA u otro texto. completar: los que se sepan salen con los del cliente de la venta. */
export interface Firma { titulo: string; datos: string[]; completar: boolean }
export const DATOS_FIRMA: Record<string, { texto: string; dato?: Dato }> = {
  aclaracion: { texto: "Aclaración", dato: "cliente" }, dni: { texto: "DNI", dato: "dni" }, telefono: { texto: "Teléfono", dato: "telefono" },
  domicilio: { texto: "Domicilio", dato: "domicilio" }, correo: { texto: "Correo", dato: "correo" }, fecha: { texto: "Fecha" },
};
export const MAX_FIRMAS = 4;
export const FIRMA_CLIENTE: Firma = { titulo: "Firma del cliente", datos: ["aclaracion", "dni", "telefono"], completar: true };
export const FIRMA_NUESTRA: Firma = { titulo: "Firma por La Unión Muebles", datos: ["aclaracion", "dni"], completar: false };

export function leerFirmas(x: unknown): Firma[] {
  return (Array.isArray(x) ? x : []).filter((f) => f && typeof f === "object").slice(0, MAX_FIRMAS).map((f: Record<string, unknown>) => ({
    titulo: String(f.titulo ?? "").trim().slice(0, 80) || "Firma",
    datos: (Array.isArray(f.datos) ? f.datos : []).map((d) => String(d).trim().slice(0, 40)).filter(Boolean).slice(0, 10),
    completar: f.completar === true,
  }));
}

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const chip = (clave: string) => `<span data-dato="${clave}"></span>`;

/** La tabla de las firmas: hasta 3 en una fila; con 4, de a 2. Una sola ocupa la mitad de la hoja. */
export function firmasHtml(firmas: Firma[]): string {
  if (!firmas.length) return "";
  const porFila = firmas.length === 4 ? 2 : firmas.length;
  const celda = (f: Firma) => `<td><p>${escapar(f.titulo)}</p>${f.datos.map((d) => {
    const x = DATOS_FIRMA[d];
    return `<p>${escapar(x?.texto ?? d)}: ${f.completar && x?.dato ? chip(x.dato) : ""}</p>`;
  }).join("")}</td>`;
  const filas = [];
  for (let i = 0; i < firmas.length; i += porFila) filas.push(`<tr>${firmas.slice(i, i + porFila).map(celda).join("")}${firmas.length === 1 ? "<td><p></p></td>" : ""}</tr>`);
  return `<table data-firmas="${escapar(JSON.stringify(firmas))}"><tbody>${filas.join("")}</tbody></table>`;
}

/* ---------- Trabajar con IA ---------- */

const LARGO_NOMBRE = 120, LARGO_CONTENIDO = 200000;

/** Las instrucciones para pegar en cualquier IA. */
export const pedidoDocumentoIA = (): string => `Ayudame a pasar un contrato o unas condiciones al sistema de La Unión Muebles, una mueblería. Yo te paso el texto que ya usan y vos me lo devolvés con el formato del sistema, listo para bajar en PDF y que lo firme el cliente.

# Datos que se completan solos
Van entre llaves. Cuando el vendedor elige una venta, el sistema pone el dato real; sin venta, sale un renglón vacío para escribirlo a mano.
${DATOS.map((d) => `- {${d.clave}}: ${d.texto}. Ejemplo: ${d.ejemplo}`).join("\n")}

# Reglas
1. No inventes condiciones, plazos, montos, garantías ni datos de la mueblería: usá solo lo que está en mi texto. Podés ordenar, numerar y corregir la ortografía, sin cambiar lo que dice. Si algo importante falta o no se entiende, preguntame antes.
2. Donde mi texto deja un espacio para completar (nombre, DNI, total, fecha…), poné el dato entre llaves que corresponda, escrito igual que en la lista. Si no hay uno para eso, dejá una línea de guiones bajos. No inventes otros datos entre llaves.
3. El contenido va en HTML simple, solo con estas etiquetas: h1 (el título del documento), h2 y h3 (los de cada parte), p, strong, em, u, ul, ol, li, table, tr, th, td, hr. Para centrar o justificar: align='center' o align='justify' en h1, h2, h3 y p. Comillas simples en los atributos. Sin estilos, clases, imágenes ni links.
4. Las firmas no se escriben en el HTML: van en "firmas", y en el contenido ponés {firmas} donde tienen que salir (casi siempre al final). Pueden ser hasta ${MAX_FIRMAS}. Cada una lleva "titulo", "datos" (lo que se le pide: ${Object.keys(DATOS_FIRMA).join(", ")}, u otro texto corto) y "completar": true solo en la del cliente, para que sus datos salgan de la venta. Si mi texto no dice quién firma, preguntame.
5. El logo va en "logo", y cada parte es opcional. Si no te digo nada, dejá solo "primera".
   - "primera": en la primera hoja. "lugar": arriba-izquierda, arriba-centro o arriba-derecha. "alto" en milímetros, de ${TAMANO_LOGO.primera.join(" a ")}.
   - "todas": repetido en todas las hojas. "lugar": los mismos, o abajo-izquierda, abajo-centro, abajo-derecha. "alto" de ${TAMANO_LOGO.todas.join(" a ")}.
   - "fondo": grande y transparente detrás del texto. "alto" de ${TAMANO_LOGO.fondo.join(" a ")}, "opacidad" de 2 a 100 (8 apenas se ve), "todas": true en todas las hojas o false solo en la primera.
   - "nombre": true suma «La Unión Muebles» al dibujo del logo. El que no va, no lo pongas.
6. No pongas datos reales de ningún cliente.

# Qué me tenés que devolver
Solo un bloque de código con este JSON, sin nada antes ni después. Las comillas dobles adentro del contenido van como \\".
\`\`\`json
{"documentos":[{"nombre":"Condiciones de venta","contenido":"<h1 align='center'>Condiciones de venta</h1><p>Entre La Unión Muebles y {cliente}, DNI {dni}, por la compra {venta}.</p><h2>1. Precio</h2><p>El total es de {total}.</p>{firmas}","firmas":[{"titulo":"Firma del cliente","datos":["aclaracion","dni","telefono"],"completar":true},{"titulo":"Firma por La Unión Muebles","datos":["aclaracion"],"completar":false}],"logo":{"primera":{"lugar":"arriba-izquierda","alto":22,"nombre":true}}}]}
\`\`\`
Si te paso varios documentos, poné uno por cada uno en la misma lista. Si te pido un cambio o te paso un error del sistema, devolveme el JSON completo corregido.

Si entendiste, contestá solamente: "Listo, pasame tu documento".`;

export interface DocumentoIA { nombre: string; contenido: string; errores: string[] }

/** Los documentos que devolvió la IA, listos para guardar. Los errores están escritos para poder pasárselos a la IA. */
export function leerDocumentosIA(pegado: string): DocumentoIA[] {
  return leerJson(pegado, "documentos", ["contenido"]).map((d) => {
    const nombre = String(d.nombre ?? "").trim();
    let html = (Array.isArray(d.contenido) ? d.contenido.join("") : String(d.contenido ?? "")).replace(/\r\n?/g, "\n").trim();
    const errores: string[] = [];
    if (!nombre) errores.push("Falta el nombre del documento.");
    else if (nombre.length > LARGO_NOMBRE) errores.push(`El nombre es muy largo: hasta ${LARGO_NOMBRE} letras.`);
    if (!html) errores.push("Falta el contenido.");
    else if (html.length > LARGO_CONTENIDO) errores.push("El contenido es demasiado largo.");

    // Sin etiquetas: cada renglón es un párrafo
    if (html && !/<\/?[a-z][^>]*>/i.test(html)) html = html.split(/\n+/).map((r) => `<p>${escapar(r)}</p>`).join("");
    html = html.replace(/\{\{\s*([^{}\n]+?)\s*\}\}/g, "{$1}"); // {{ dni }}: la costumbre de otros sistemas

    const firmas = leerFirmas(d.firmas);
    const lugares = html.match(/\{\s*firmas\s*\}/gi)?.length ?? 0;
    if (lugares && !firmas.length) errores.push("El contenido tiene {firmas}, pero falta la lista \"firmas\".");
    if (lugares > 1) errores.push("{firmas} va una sola vez.");
    if (Array.isArray(d.firmas) && d.firmas.length > MAX_FIRMAS) errores.push(`Son demasiadas firmas: hasta ${MAX_FIRMAS}.`);

    const malas = [...new Set((html.match(/\{[^{}\n]*\}/g) ?? []).filter((x) => { const k = x.slice(1, -1).trim().toLowerCase(); return k !== "firmas" && !dato(k); }))];
    if (malas.length) errores.push(`${malas.join(", ")}: ${malas.length > 1 ? "no son datos" : "no es un dato"} del sistema. Usá los de la lista o dejá una línea de guiones bajos.`);

    html = html
      .replace(/(<(?:h[1-6]|p)\b[^>]*?)\salign=["']?(left|center|right|justify)["']?/gi, (_, antes: string, lado: string) => `${antes} style="text-align: ${lado.toLowerCase()}"`)
      .replace(/<p[^>]*>\s*\{\s*firmas\s*\}\s*<\/p>|\{\s*firmas\s*\}/gi, "{firmas}")
      .replace(/\{\s*([a-z_]+)\s*\}/gi, (todo, k: string) => (dato(k.toLowerCase()) ? chip(k.toLowerCase()) : todo));
    const tabla = firmasHtml(firmas);
    html = lugares ? html.replace("{firmas}", () => tabla) : html + tabla;

    // En lo que manda la IA, el logo que está es el que va
    const logo = (d.logo && typeof d.logo === "object" ? d.logo : {}) as Record<string, unknown>;
    const hoja = leerHoja(Object.fromEntries((["primera", "todas", "fondo"] as const).filter((k) => logo[k] && typeof logo[k] === "object").map((k) => [k, { ...(logo[k] as object), si: (logo[k] as { si?: unknown }).si !== false }])));
    return { nombre, contenido: juntar(hoja, html), errores };
  });
}
