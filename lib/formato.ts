// Montos, medidas, teléfonos y textos (es-AR). Sin dependencias.
import type { Medidas, Monto } from "./tipos";

const NF = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
export const num = (n: number | Monto): string => NF.format(Math.round(Number(n) || 0));
export const ars = (n: number | Monto): string => (Number(n) < 0 ? "− $ " : "$ ") + num(Math.abs(Number(n)));
export const parseArs = (s: string): number => +s.replace(/\D/g, "") || 0;

const FH = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
/** "2026-10-26 10:46:00" (como lo manda MySQL) → "26 oct, 10:46" */
export const fechaHora = (v: string | null): string => (v ? FH.format(new Date(v.replace(" ", "T"))).replace(".", "") : "—");

const FD = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", year: "numeric" });
/** "2026-12-03" (o con hora) → "3 dic 2026". Sin la "T", new Date() leería el día en UTC y mostraría el anterior. */
export const fecha = (v: string | null): string => (v ? FD.format(new Date(v.slice(0, 10) + "T00:00")).replace(".", "") : "—");
/** Hoy como "2026-11-11", en la hora de la compu (no en UTC). */
export const hoyISO = (): string => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** 143 → "LU-0143" */
export const numeroVenta = (n: number): string => `LU-${String(n).padStart(4, "0")}`;

/** "80 × 160 × 40 cm", "Alto 75 · Ø 60 cm" o el texto si no tiene medidas fijas. */
export function medidas(p: Medidas): string {
  if (p.diametro_cm) return [p.alto_cm && `Alto ${p.alto_cm}`, `Ø ${p.diametro_cm}`].filter(Boolean).join(" · ") + " cm";
  const partes = [p.ancho_cm, p.alto_cm, p.profundidad_cm].filter(Boolean);
  return partes.length ? partes.join(" × ") + " cm" : p.texto_medidas || "";
}

/** Las medidas que vienen en el nombre, como en la planilla: "COMODA 80-90-40 BLANCA" o "VAJILLERO 190X80X36" → "80 × 90 × 40 cm".
 *  En el orden en que están escritas (en los verticales va primero el alto), por eso van como texto y no como ancho, alto y profundidad. */
export function medidasDelNombre(nombre: string): string {
  const m = nombre.match(/(?<!\d)(\d{2,3})\s*[-xX×]\s*(\d{2,3})\s*[-xX×]\s*(\d{2,3})(?!\d)/);
  return m ? `${m[1]} × ${m[2]} × ${m[3]} cm` : "";
}

/** Mensaje de WhatsApp que arma la web cuando el producto no tiene uno propio. */
export function mensajeWhatsapp(p: Medidas & { nombre: string; detalle_medidas: string | null }): string {
  const med = [p.ancho_cm && `Frente ${p.ancho_cm} cm`, p.alto_cm && `Alto ${p.alto_cm} cm`, p.profundidad_cm && `Profundidad ${p.profundidad_cm} cm`, p.diametro_cm && `Diámetro ${p.diametro_cm} cm`]
    .filter(Boolean).join(" · ") || p.texto_medidas;
  const extra = [med, p.detalle_medidas].filter(Boolean).join(" — ");
  return `Hola! Vi el ${p.nombre}${extra ? ` (${extra})` : ""} en la web y quiero consultar precio y financiación.`;
}

// Teléfonos de Argentina: código de área + número = 10 cifras. El 11 tiene 2; los de AREA_3, 3, y el resto, 4
// (AREA_4: los de 4 que empiezan como uno de 3, como Termas 3858 o Orán 3878).
// ponytail: alcanza para partir el número al mostrarlo; si uno de otra provincia se parte mal, solo cambia cómo se ve: las cifras (y WhatsApp) quedan iguales
const AREA_3 = "220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 299 336 341 342 343 345 348 351 353 358 362 364 370 376 379 380 381 383 385 387 388".split(" ");
const AREA_4 = "2202 2302 2646 2647 2648 2940 2942 2945 2946 2948 2972 3435 3436 3437 3438 3454 3455 3456 3458 3487 3489 3532 3533 3537 3582 3583 3584 3585 3832 3835 3837 3838 3854 3855 3856 3857 3858 3876 3877 3878 3885 3886 3887 3888".split(" ");
/** Cuántas de las 10 cifras son del código de área: "3813196842" → 3, "3865123456" → 4, "1155551234" → 2. */
export const largoArea = (d: string): number => (d.startsWith("11") ? 2 : AREA_3.includes(d.slice(0, 3)) && !AREA_4.includes(d.slice(0, 4)) ? 3 : 4);
/** El número sin el código de área, con guión antes de las últimas 4 cifras: "3196842" → "319-6842".
 *  `largo`: las cifras que va a tener, para poner el guión en su lugar mientras se escribe ("3196" → "319-6"). */
export const numeroLocal = (d: string, largo = d.length): string => (largo > 4 && d.length > largo - 4 ? `${d.slice(0, largo - 4)}-${d.slice(largo - 4)}` : d);

/** "5493813196842" → "381 319-6842", "5493865123456" → "3865 12-3456" */
export const telefonoLindo = (p: string | null): string => {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length !== 13 || !d.startsWith("549")) return d;
  const area = largoArea(d.slice(3));
  return `${d.slice(3, 3 + area)} ${numeroLocal(d.slice(3 + area))}`;
};
/** A formato WhatsApp: 549 + código de área + número, sin 0 ni 15: "0381 15 319-6842" → "5493813196842". */
export const normTelefono = (p: string): string => {
  let d = p.replace(/\D/g, "");
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12 && /^[123]/.test(d)) { // 12 cifras que no empiezan con 54: el 15 de los celulares, después del código de área
    const area = largoArea(d);
    if (d.slice(area, area + 2) === "15") d = d.slice(0, area) + d.slice(area + 2);
  }
  if (d.length === 10) d = "549" + d;
  if (d.length === 12 && d.startsWith("54") && !d.startsWith("549")) d = "549" + d.slice(2);
  return d;
};

export const norm = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const iniciales = (n: string): string => n.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase() || "?";

const ND = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3, useGrouping: false });
/** Cantidades y medidas con decimales, sin puntos de miles (así parseDec las vuelve a leer igual): 0.65 → "0,65", 1250 → "1250". */
export const dec = (n: number | Monto): string => ND.format(Number(n) || 0);
/** "0,65" o "0.65" → 0.65 (con coma, los puntos son de miles: "1.250,5" → 1250.5). Vacío → null; si no es un número, NaN. */
export const parseDec = (s: string): number | null => {
  const t = s.trim();
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : NaN;
};
/** Presupuestos: precio = costo × multiplicador, al centavo. */
export const precioPresupuesto = (costo: number | Monto, multiplicador: number | Monto): number => Math.round(Number(costo) * Number(multiplicador) * 100) / 100;
/** El descuento total de una venta: primero el porcentual sobre el subtotal y después el monto fijo. Igual que en api/rutas/ventas.php. */
export function montoDescuento(subtotal: number, pct: number, fijo: number): number {
  const porcentual = Math.round((subtotal * pct) / 100 * 100) / 100;
  return Math.round((porcentual + fijo) * 100) / 100;
}
/** Subir precios en bloque: el precio × (1 + porcentaje / 100), redondeado para arriba a $ 1.000 (como "Usar" del presupuesto)
 *  o a pesos enteros. Primero al centavo: 850.000 × 1,1 da 935.000,0000001 y sin eso subiría a 936.000. Igual que precio_subido() en la API. */
export function subirPrecio(monto: number | Monto, porcentaje: number, redondear: boolean): number {
  const v = Math.round(Number(monto) * (1 + porcentaje / 100) * 100) / 100;
  return redondear ? Math.ceil(v / 1000) * 1000 : Math.round(v);
}

const NP = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
/** Pesos con centavos si los tiene, sin "$": 77000 → "77.000", 12.5 → "12,5". */
export const pesos = (n: number | Monto): string => NP.format(Number(n) || 0);
/** "77.000", "$ 77000" o "12,50" → número: los puntos son de miles y la coma, de los centavos. Vacío → null; si no es un número, NaN. */
export const parsePesos = (s: string): number | null => {
  const t = s.replace(/[$\s]/g, "");
  if (!t) return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
