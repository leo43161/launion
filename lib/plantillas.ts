// Plantillas de mensajes de WhatsApp: el texto lleva variables entre llaves ({nombre}, {precio}, {cliente}…) que se completan
// con los datos de un modelo del catálogo, un presupuesto, una venta o un cliente (el botón de WhatsApp, components/Mensaje.tsx).
//   {NOMBRE}             en mayúsculas.
//   {precio +25% /6}     cuentas con la plata (las que tienen cuenta en VARIABLES: los precios, {total} y {saldo}), de izquierda a derecha: +N% recargo,
//                        -N% descuento, N% esa parte (50% = la mitad), /N en N cuotas. Redondea para arriba a pesos enteros.
//                        Solo con un monto: con un precio "desde" o "de… a…" de la web no calcula cuotas (el renglón no sale).
//   ✔️ {caracteristicas}  el renglón se repite una vez por cada característica.
// Sin imports: se prueba con node --no-warnings scripts/prueba-plantillas.mjs

/** Dónde está el botón, y cómo se llama esa sección en el panel. */
export const LUGARES = { modelo: "Catálogo", presupuesto: "Presupuestos", venta: "Ventas", cliente: "Clientes" } as const;
export type Donde = keyof typeof LUGARES;

const MUEBLE = ["modelo", "presupuesto"] as const; // en un presupuesto, lo del modelo vinculado (menos el nombre, el precio y la foto)

/** Las variables que se pueden usar, dónde se completan y un ejemplo para la vista previa. cuenta: las de plata, que aceptan
 *  cuentas, con una de ejemplo para la ayuda y los botones. */
export const VARIABLES = [
  { clave: "nombre", texto: "El nombre del modelo o del presupuesto", ejemplo: "Maquillador 110 cm LED – Modelo Golden", en: MUEBLE },
  { clave: "medidas", texto: "Las medidas", ejemplo: "110 × 80 × 40 cm", en: MUEBLE },
  { clave: "ancho", texto: "El ancho (el frente)", ejemplo: "110 cm", en: MUEBLE },
  { clave: "alto", texto: "El alto", ejemplo: "80 cm", en: MUEBLE },
  { clave: "profundidad", texto: "La profundidad", ejemplo: "40 cm", en: MUEBLE },
  { clave: "precio", texto: "El precio: en el Catálogo el del local o, si no, el de la web; el de lista en Presupuestos (con él se financia)", ejemplo: "$ 549.999", en: MUEBLE, cuenta: "+25% /6", cuenta_texto: "con 25 % de recargo, cada una de 6 cuotas" },
  { clave: "precio_contado", texto: "El precio de contado del presupuesto. En el Catálogo no hay: queda en blanco para escribirlo", ejemplo: "$ 529.999", en: MUEBLE, cuenta: "-10%", cuenta_texto: "con 10 % de descuento" },
  { clave: "precio_lista", texto: "El precio de lista del presupuesto. En el Catálogo no hay: queda en blanco para escribirlo", ejemplo: "$ 549.999", en: MUEBLE, cuenta: "+19% /3", cuenta_texto: "con 19 % de recargo, cada una de 3 cuotas" },
  { clave: "precio_local", texto: "El precio del local", ejemplo: "$ 499.999", en: ["modelo"], cuenta: "/3", cuenta_texto: "cada una de 3 cuotas sin recargo" },
  { clave: "codigo", texto: "El código del modelo", ejemplo: "05-147-0115", en: MUEBLE },
  { clave: "tipo", texto: "El tipo de mueble", ejemplo: "Maquilladores", en: MUEBLE },
  { clave: "descripcion", texto: "La frase corta de la web", ejemplo: "Tu rincón de maquillaje con luz LED", en: MUEBLE },
  { clave: "caracteristicas", texto: "Las características: el renglón se repite por cada una (✔️ {caracteristicas})", ejemplo: ["5 cajones con correderas telescópicas", "Espejo LED de 110 × 74 cm"], en: MUEBLE },
  { clave: "foto", texto: "El link a la foto: WhatsApp la muestra en el mensaje", ejemplo: "https://launionmuebles.com.ar/assets/productos/fotos/maquillador.jpg", en: MUEBLE },
  { clave: "link", texto: "El link a la web con los modelos de ese tipo", ejemplo: "https://launionmuebles.com.ar/?catalogo=dormitorio&tipo=maquilladores", en: ["modelo"] },
  { clave: "cliente", texto: "El nombre del cliente", ejemplo: "Laura", en: ["venta", "cliente"] },
  { clave: "venta", texto: "El número de la venta", ejemplo: "LU-0012", en: ["venta"] },
  { clave: "muebles", texto: "Los muebles de la venta", ejemplo: "Placard 3 puertas, 2× Mesa de luz", en: ["venta"] },
  { clave: "total", texto: "El total de la venta", ejemplo: "$ 1.250.000", en: ["venta"], cuenta: "50%", cuenta_texto: "la mitad" },
  { clave: "saldo", texto: "Lo que falta pagar: de la venta, o en Clientes lo que debe en total. Si no debe, el renglón no sale", ejemplo: "$ 400.000", en: ["venta", "cliente"], cuenta: "/2", cuenta_texto: "en 2 pagos iguales" },
  { clave: "entrega", texto: "La fecha de entrega prometida", ejemplo: "15 dic 2026", en: ["venta"] },
  { clave: "seguimiento", texto: "El link para que el cliente vea en qué etapa está su mueble", ejemplo: "https://launionmuebles.com.ar/seguimiento/?c=A1B2C3", en: ["venta"] },
  { clave: "vendedor", texto: "El nombre del vendedor que lo manda", ejemplo: "Pilar", en: ["modelo", "presupuesto", "venta", "cliente"] },
] as const;

export type Clave = (typeof VARIABLES)[number]["clave"];
export type Valores = Partial<Record<Clave, string | readonly string[] | null>>; // lista: las características

const CLAVES = new Set<string>(VARIABLES.map((v) => v.clave));
/** Las que aceptan cuentas. */
export const CON_CUENTAS = VARIABLES.flatMap((v) => ("cuenta" in v ? [{ clave: v.clave as string, cuenta: v.cuenta as string, texto: v.cuenta_texto as string }] : []));
const PLATA = new Set<string>(CON_CUENTAS.map((v) => v.clave));
// El precio del mueble: si el modelo/presupuesto no lo tiene, el renglón se deja en blanco para escribirlo a mano en vez de
// sacarlo (así los planes de pago no desaparecen). total y saldo no: vacío = nada que cobrar, y ese renglón sí se saca.
const PRECIO = new Set(["precio", "precio_contado", "precio_lista", "precio_local"]);
export const EJEMPLO: Valores = Object.fromEntries(VARIABLES.map((v) => [v.clave, v.ejemplo]));

// {clave} o {clave +25% /6}: la clave (en minúsculas o en mayúsculas) y las cuentas
const VARIABLE = /\{(\w+)((?:\s*(?:[+-]?\d+(?:[.,]\d+)?\s*%|\/\s*\d+))*)\s*\}/g;
const CUENTA = /([+-]?)(\d+(?:[.,]\d+)?)\s*%|\/\s*(\d+)/g;
const NF = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** "$ 529.999" → 529999. Un precio "Desde $ 529.999" o "$ 500.000 a $ 600.000" (de la web) no es un monto: las cuotas
 *  sobre el mínimo le prometerían al cliente menos de lo que va a pagar. */
const aNumero = (s: string): number | null => {
  const m = s.match(/^\$\s*(\d[\d.]*(?:,\d+)?)$/);
  return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) : null;
};
function cuenta(monto: number, cuentas: string): number {
  for (const [, signo, pct, cuotas] of cuentas.matchAll(CUENTA)) {
    if (cuotas) monto /= Number(cuotas) || 1;
    else {
      const p = Number(pct.replace(",", ".")) / 100;
      monto *= signo === "+" ? 1 + p : signo === "-" ? 1 - p : p;
    }
  }
  return Math.ceil(Math.round(monto * 100) / 100); // primero al centavo (el error de coma flotante), después para arriba a pesos
}

/** Si la plantilla sale en ese lugar: todas sus variables se completan ahí. La que no tiene variables sale en todos. */
export function sirve(texto: string, donde: Donde): boolean {
  return [...texto.matchAll(VARIABLE)].every((m) => {
    const v = VARIABLES.find((x) => x.clave === m[1].toLowerCase());
    return !v || (v.en as readonly string[]).includes(donde);
  });
}

/** Si con esos datos el mensaje saldría cortado: habla del {saldo} en el mismo renglón que otra cosa que sí está ("Hola {cliente}, te
 *  queda un saldo de {saldo}") y no debe nada, o del {seguimiento} y la venta no lo tiene. Esa plantilla no se ofrece. Si va en su propio
 *  renglón, solo se saca el renglón. */
export function quedaCortado(texto: string, valores: Valores): boolean {
  const vacio = (k: string) => !String(valores[k as Clave] ?? "").trim();
  return texto.split("\n").some((r) => {
    const usadas = [...r.matchAll(VARIABLE)].map((m) => m[1].toLowerCase()).filter((k) => CLAVES.has(k));
    return usadas.some((k) => (k === "saldo" || k === "seguimiento") && vacio(k)) && usadas.some((k) => !vacio(k));
  });
}

/** Los renglones que salen con un precio en blanco, para avisar que hay que escribirlo antes de mandar el mensaje. */
export const sinPrecio = (texto: string, valores: Valores): string[] => texto.split("\n")
  .filter((r) => [...r.matchAll(VARIABLE)].some((m) => PRECIO.has(m[1].toLowerCase()) && !String(valores[m[1].toLowerCase() as Clave] ?? "").trim()))
  .map((r) => armarMensaje(r, valores));

/** Completa las variables. Si todas las de un renglón quedan vacías (o sus cuentas no se pueden hacer), se saca el renglón
 *  ("Medidas: {medidas}" sin medidas). Y si en un bloque (los renglones entre líneas en blanco) se sacaron todos los que tenían
 *  variables, se saca el bloque entero: así no queda el título solo ("⚙️ CARACTERÍSTICAS" sin características).
 *  Excepción: un renglón con {precio}/{precio_local} del mueble sin cargar se deja en blanco (no se saca), para escribir el
 *  precio a mano; así los planes de pago no desaparecen en un modelo sin precio. Un precio "desde"/"rango" sí saca las cuotas
 *  (no se calculan sobre el mínimo), y {total}/{saldo} vacíos también (vacío = nada que cobrar).
 *  Lo que está entre llaves y no es una variable queda como está. */
export function armarMensaje(texto: string, valores: Valores): string {
  const v = valores as Record<string, string | readonly string[] | null | undefined>;
  /** Lo que va en lugar de una variable: el valor, con las cuentas hechas y en mayúsculas si va {ASÍ}. */
  const valor = (clave: string, cuentas: string, x: string | readonly string[] | null | undefined): string => {
    const k = clave.toLowerCase();
    let s = (Array.isArray(x) ? x.join(" · ") : String(x ?? "")).trim();
    if (cuentas.trim() && PLATA.has(k)) {
      const n = aNumero(s);
      s = n === null ? "" : `$ ${NF.format(cuenta(n, cuentas))}`;
    }
    return clave !== k && clave === clave.toUpperCase() ? s.toLocaleUpperCase("es-AR") : s;
  };
  /** Los renglones que salen de uno de la plantilla (ninguno, uno, o uno por característica) y si tenía variables. */
  const armar = (renglon: string): { sale: string[]; variables: boolean } => {
    const usadas = [...renglon.matchAll(VARIABLE)].map((m) => m[1].toLowerCase()).filter((k) => CLAVES.has(k));
    if (!usadas.length) return { sale: [renglon], variables: false };
    const lista = usadas.find((k) => Array.isArray(v[k])); // el renglón se repite por cada elemento
    const items = lista ? (v[lista] as readonly string[]).filter((s) => s.trim()) : [];
    const sale = (items.length ? items : [""]).flatMap((item) => {
      let alguna = false; // si alguna variable del renglón quedó con algo
      let precioVacio = false; // un {precio}/{precio_local} del mueble sin cargar: el renglón se deja en blanco
      const r = renglon.replace(VARIABLE, (todo, clave: string, cuentas: string) => {
        const k = clave.toLowerCase();
        if (!CLAVES.has(k)) return todo;
        const crudo = k === lista ? item : v[k];
        const s = valor(clave, cuentas, crudo);
        if (s) alguna = true;
        if (PRECIO.has(k) && !String(crudo ?? "").trim()) precioVacio = true; // vacío del todo (no un "desde"/"rango", que sí se saca)
        return s;
      });
      return alguna || precioVacio ? [r] : [];
    });
    return { sale, variables: true };
  };
  const renglones = texto.split("\n");
  const salida: string[] = [];
  let blancos: string[] = []; // las líneas en blanco antes del bloque que sigue: si el bloque se saca, se van con él
  for (let i = 0; i < renglones.length;) {
    if (!renglones[i].trim()) { blancos.push(renglones[i++]); continue; }
    const desde = i;
    while (i < renglones.length && renglones[i].trim()) i++;
    const armados = renglones.slice(desde, i).map(armar);
    const conVariables = armados.filter((a) => a.variables);
    if (conVariables.length && conVariables.every((a) => !a.sale.length)) { blancos = []; continue; }
    // Las del principio solo si eran las del principio de la plantilla (y no las de después de un bloque que se sacó)
    salida.push(...(salida.length || blancos.length === desde ? blancos : []), ...armados.flatMap((a) => a.sale));
    blancos = [];
  }
  const resultado = [...salida, ...blancos].join("\n");
  // Si no quedó nada (p. ej. una plantilla toda de {precio} y el mueble no tiene ningún precio), se dejan los textos con las
  // variables en blanco: queda listo para escribir los precios a mano y mandarlo, en vez de un mensaje vacío.
  if (resultado.trim()) return resultado;
  return texto.replace(VARIABLE, (todo, clave: string) => (CLAVES.has(clave.toLowerCase()) ? "" : todo));
}

/* ---------- Armar plantillas con una IA (ChatGPT, Gemini, Claude…) ----------
   El panel da las instrucciones para copiar (pedidoIA), la persona las pega en la IA con su mensaje, y lo que la IA devuelve se
   pega en el panel (leerIA). Las variables de las instrucciones salen de VARIABLES: una nueva aparece sola. */

const LARGO_NOMBRE = 80, LARGO_TEXTO = 4000; // los de la API

/** Las instrucciones para la IA. Tienen que alcanzar solas: la IA no conoce el panel. */
export function pedidoIA(): string {
  const lugares = (Object.keys(LUGARES) as Donde[]).map((d) => {
    const suyas = VARIABLES.filter((v) => (v.en as readonly string[]).includes(d));
    return `## ${LUGARES[d]}\n${suyas.map((v) => `- {${v.clave}}: ${v.texto}. Ejemplo: ${Array.isArray(v.ejemplo) ? v.ejemplo.join(" / ") : v.ejemplo}${PLATA.has(v.clave) ? ". Acepta cuentas" : ""}`).join("\n")}`;
  });
  return `Ayudame a armar plantillas de WhatsApp para La Unión Muebles, una mueblería. Yo te paso un mensaje que ya uso con mis clientes y vos lo convertís en una plantilla para el sistema de la mueblería.

# Cómo funciona una plantilla
Es el mensaje con variables entre llaves. Cuando el vendedor la usa, el sistema cambia cada variable por el dato real: "Hola {cliente}!" sale como "Hola Laura!".

# Qué variables hay
Cada plantilla se usa en UNA sección del sistema y solo puede llevar variables de esa sección. Si mezclás variables de secciones distintas, no sale en ningún lado. Elegí la sección según para qué es el mensaje:
- Catálogo: mandar un modelo de la web.
- Presupuestos: pasarle el precio de un mueble presupuestado. Es la que va para mensajes con precio de contado, de lista y cuotas.
- Ventas: hablarle a alguien que ya compró, sobre esa compra.
- Clientes: hablarle a un cliente en general, por ejemplo por lo que debe.

${lugares.join("\n\n")}

# Reglas
1. Usá solamente esas variables, escritas igual. No inventes otras. Si el mensaje tiene un dato que no está en la lista (una dirección, un horario, un alias), dejalo escrito como está.
2. En MAYÚSCULAS entre las llaves, el dato sale en mayúsculas: {NOMBRE}.
3. Con ${[...PLATA].map((k) => `{${k}}`).join(", ")} se pueden hacer cuentas, de izquierda a derecha y separadas por un espacio: {precio +25% /6} suma 25 % de recargo y divide en 6 cuotas; {precio -10%} descuenta 10 %; {precio 50%} es la mitad. El signo va pegado al número. Los números van adentro de las llaves, nunca otra variable.
4. Si mi mensaje trae cuotas o recargos ya calculados en pesos, cambialos por la cuenta. Si no podés saber el porcentaje, preguntame antes de hacer la plantilla.
5. Si un dato no está cargado, el sistema saca todo ese renglón. Por eso cada dato que puede faltar (medidas, foto, código, saldo) va en su propio renglón, con su texto al lado.
6. {saldo} va siempre en un renglón sin otras variables, porque si el cliente no debe nada ese renglón se saca.
7. {caracteristicas} va en un solo renglón, por ejemplo "✔️ {caracteristicas}": el sistema lo repite por cada característica.
8. {foto}, {link} y {seguimiento} son links: dejalos en un renglón propio.
9. Respetá mi forma de escribir, los emojis y el orden. No agregues promesas, descuentos, plazos ni datos que yo no haya puesto. En WhatsApp la negrita es *así* y la cursiva _así_.
10. El nombre de la plantilla es corto y dice para qué es (hasta ${LARGO_NOMBRE} letras). El mensaje, hasta ${LARGO_TEXTO}.

# Qué me tenés que devolver
Solo un bloque de código con este JSON, sin nada antes ni después. Los saltos de línea van como \\n y las comillas del mensaje como \\".
\`\`\`json
{"plantillas":[{"nombre":"Precio y medidas","mensaje":"Hola! Te paso el *{nombre}*\\n\\n📐 Medidas: {medidas}\\n💵 Contado: {precio_contado}\\n💳 6 cuotas de {precio +25% /6}\\n\\n{vendedor} · La Unión Muebles"}]}
\`\`\`
Si te paso varios mensajes, poné una plantilla por cada uno en la misma lista. Si te pido un cambio o te paso un error del sistema, devolveme el JSON completo corregido.

Si entendiste, contestá solamente: "Listo, pasame tu mensaje".`;
}

/** Lo que está entre llaves y el sistema no va a completar: {precio_total}, {precio + 25%}, {medidas /3}. */
export function malEscritas(texto: string): string[] {
  const resto = texto.replace(VARIABLE, (todo, clave: string, cuentas: string) => {
    const k = clave.toLowerCase();
    return CLAVES.has(k) && (!cuentas.trim() || PLATA.has(k)) ? "" : todo;
  });
  return [...new Set(resto.match(/\{[^{}\n]*\}/g) ?? [])];
}

export interface PlantillaIA { nombre: string; texto: string; errores: string[] }

/** Los saltos de línea y tabulaciones sueltos adentro de un texto del JSON, que algunas IA dejan sin escapar. */
function escaparSaltos(s: string): string {
  let adentro = false, r = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") { r += c + (s[++i] ?? ""); continue; }
    if (c === '"') adentro = !adentro;
    r += adentro && c === "\n" ? "\\n" : adentro && c === "\t" ? "\\t" : c;
  }
  return r;
}

/** Lo que devolvió la IA: el JSON solo, en un bloque de código o con texto alrededor. clave: donde viene la lista; campos: tiene que traer alguno. */
export function leerJson(pegado: string, clave: string, campos: string[]): Record<string, unknown>[] {
  const s = pegado.replace(/\r\n?/g, "\n");
  const filas = (x: unknown): Record<string, unknown>[] => {
    const suya = (x as Record<string, unknown> | null)?.[clave];
    const lista = Array.isArray(x) ? x : Array.isArray(suya) ? suya : [x];
    return lista.filter((p) => p && typeof p === "object" && campos.some((c) => c in p));
  };
  const buscar = (t: string): Record<string, unknown>[] => {
    const fin = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]")) + 1;
    for (const m of t.matchAll(/[{[]/g)) { // el JSON puede venir después de un texto que ya tenía llaves
      if (m.index >= fin) break;
      const trozo = t.slice(m.index, fin);
      for (const x of [trozo, escaparSaltos(trozo), escaparSaltos(trozo.replace(/[“”]/g, '"'))]) {
        try { const r = filas(JSON.parse(x)); if (r.length) return r; } catch {}
      }
    }
    return [];
  };
  const bloques = [...s.matchAll(/```\w*\n?([\s\S]*?)```/g)].map((m) => m[1]);
  let encontradas: Record<string, unknown>[] = [];
  for (const b of [...bloques, s]) { encontradas = buscar(b); if (encontradas.length) break; }
  return encontradas;
}

/** Las plantillas que devolvió la IA. Los errores están escritos para poder pasárselos a la IA. */
export function leerIA(pegado: string): PlantillaIA[] {
  return leerJson(pegado, "plantillas", ["mensaje", "texto"]).map((p) => {
    const nombre = String(p.nombre ?? "").trim();
    const texto = String(p.mensaje ?? p.texto ?? "").replace(/\r\n?/g, "\n").replace(/\{?\{\s*([^{}\n]+?)\s*\}\}?/g, "{$1}").trim(); // {{ nombre }}: la costumbre de otros sistemas
    const errores: string[] = [];
    if (!nombre) errores.push("Falta el nombre de la plantilla.");
    else if (nombre.length > LARGO_NOMBRE) errores.push(`El nombre es muy largo: hasta ${LARGO_NOMBRE} letras.`);
    if (!texto) errores.push("Falta el mensaje.");
    else if (texto.length > LARGO_TEXTO) errores.push(`El mensaje es muy largo: hasta ${LARGO_TEXTO} letras.`);
    const malas = malEscritas(texto);
    if (malas.length) errores.push(`${malas.join(", ")}: ${malas.length > 1 ? "no son variables del sistema o tienen" : "no es una variable del sistema o tiene"} mal escrita la cuenta.`);
    else if (texto && !(Object.keys(LUGARES) as Donde[]).some((d) => sirve(texto, d))) errores.push("Mezcla variables de secciones distintas, así que no saldría en ningún lado. Tienen que ser todas de la misma sección.");
    return { nombre, texto, errores };
  });
}
