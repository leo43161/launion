// Textos y cuentas de las ventas que comparten la lista, el formulario, la ficha y la hoja impresa.
import type { ValoresDocumento } from "./documentos";
import type { Cobro, Direccion, EstadoCivil, EstadoVenta, Frecuencia, Monto, Venta } from "./tipos";
import { ars, fecha, hoyISO, num, numeroVenta, telefonoLindo } from "./formato";

export const ESTADO_CIVIL: Record<EstadoCivil, string> = {
  soltero: "Soltero/a", casado: "Casado/a", union_convivencial: "Unión convivencial", divorciado: "Divorciado/a", viudo: "Viudo/a",
};
export const FRECUENCIA: Record<Frecuencia, string> = { semanal: "Semanal", quincenal: "Quincenal", mensual: "Mensual" };
export const CONCEPTO: Record<Cobro["concepto"], string> = { sena: "Seña", anticipo: "Anticipo", saldo: "Saldo", pago_total: "Pago total", pago_a_cuenta: "Pago a cuenta" };

/** "6 cuotas mensuales", "1 cuota", "3 cuotas" */
export const textoCuotas = (n: number | null, frecuencia: Frecuencia | "" | null): string =>
  `${n ?? "?"} ${n === 1 ? "cuota" : "cuotas"}${frecuencia ? ` ${FRECUENCIA[frecuencia].toLowerCase()}${n === 1 ? "" : "es"}` : ""}`;

/** "Macro", "Payway · 6 cuotas de $ 10.383 · +24,6 %", "6 cuotas mensuales de $ 166.667 · desde el 3 dic 2026 · Crédito Nº 4512" */
export function detalleCobro(c: Cobro): string {
  if (c.medio_tipo === "credito_casa")
    return [`${textoCuotas(c.cuotas, c.frecuencia_cuotas)} de ${ars(c.monto_cuota ?? 0)}`, c.fecha_primer_vencimiento && `desde el ${fecha(c.fecha_primer_vencimiento)}`, c.referencia && `Crédito Nº ${c.referencia}`].filter(Boolean).join(" · ");
  return [c.cuenta, c.posnet, c.cuotas && c.cuotas > 1 && `${c.cuotas} cuotas de ${ars(c.monto_cuota ?? 0)}`, Number(c.recargo_pct) > 0 && `+${String(Number(c.recargo_pct)).replace(".", ",")} %`, c.referencia].filter(Boolean).join(" · ");
}

/** "Laprida 980, piso 4 B · Barrio Norte · San Miguel de Tucumán" */
export function direccionTexto(d: Omit<Direccion, "id" | "tipo" | "localidad_id" | "provincia"> | null): string {
  if (!d) return "";
  const piso = [d.piso && `piso ${d.piso}`, d.departamento].filter(Boolean).join(" ");
  return [[`${d.calle} ${d.numero ?? ""}`.trim(), piso].filter(Boolean).join(", "), d.barrio, d.localidad].filter(Boolean).join(" · ");
}

/** "Hogar" o "Comercio" según el tipo de la dirección de entrega (la del hogar es 'particular'). */
export const entregaDonde = (d: Direccion | null): string => (d?.tipo === "comercial" ? "Comercio" : "Hogar");

/** Los planes de financiación que propone la casa, con el recargo % según la cantidad de cuotas. Son el valor que se sugiere:
 *  el vendedor puede cambiar el % en cada venta. Semanal = crédito de la casa en semanas; Tarjeta = en cuotas con recargo. */
export const PLANES_FINANCIACION: { tipo: "semanal" | "tarjeta"; cuotas: number; recargo_pct: number; frecuencia: Frecuencia }[] = [
  { tipo: "semanal", cuotas: 6, recargo_pct: 25, frecuencia: "semanal" },
  { tipo: "semanal", cuotas: 10, recargo_pct: 40, frecuencia: "semanal" },
  { tipo: "semanal", cuotas: 14, recargo_pct: 65, frecuencia: "semanal" },
  { tipo: "tarjeta", cuotas: 3, recargo_pct: 19, frecuencia: "mensual" },
  { tipo: "tarjeta", cuotas: 6, recargo_pct: 30, frecuencia: "mensual" },
  { tipo: "tarjeta", cuotas: 9, recargo_pct: 41, frecuencia: "mensual" },
  { tipo: "tarjeta", cuotas: 12, recargo_pct: 55, frecuencia: "mensual" },
];

export const saldo = (v: { total: Monto | number; pagado: Monto | number }): number => Math.round((Number(v.total) - Number(v.pagado)) * 100) / 100;

/** Cómo está la venta: cancelada y en pausa salen del estado; entregada, de la marca; atrasada, de la fecha prometida. */
export function situacion(v: { estado: EstadoVenta; entregado_en: string | null; fecha_entrega: string }): { texto: string; tono: "ok" | "bad" | "warn" | "info" } {
  if (v.estado === "eliminada") return { texto: "Eliminada", tono: "bad" };
  if (v.estado === "cancelada") return { texto: "Cancelada", tono: "bad" };
  if (v.entregado_en) return { texto: "Entregada", tono: "ok" };
  if (v.estado === "pausa") return { texto: "En pausa", tono: "warn" };
  if (v.fecha_entrega < hoyISO()) return { texto: "Atrasada", tono: "bad" };
  return { texto: "En curso", tono: "info" };
}

export const FILTROS_VENTAS = "lu-ventas-filtros"; // sessionStorage: los filtros de la lista, para cuando se abre una venta y se vuelve. El inicio los deja puestos

/** Días desde hoy hasta la fecha ("2026-11-16"): 0 hoy, 1 mañana, negativo si ya pasó. */
export const diasHasta = (fecha: string): number => Math.round((new Date(fecha.slice(0, 10) + "T00:00").getTime() - new Date(hoyISO() + "T00:00").getTime()) / 864e5);

/** La venta abierta en la pestaña Fabricación; con el mueble, baja hasta él. */
export const linkFabricacion = (venta: number, mueble?: number): string => `/admin/ventas/ver/?id=${venta}&ver=fabricacion${mueble ? `&mueble=${mueble}` : ""}`;

/** La página donde el cliente sigue su mueble, en la misma web que el panel (la real, /dev/ o la compu), y el link que entra directo a su compra. */
export const paginaSeguimiento = (): string => `${location.origin}${location.pathname.split("/admin/")[0]}/seguimiento/`;
export const linkSeguimiento = (codigo: string): string => `${paginaSeguimiento()}?c=${codigo}`;
/** El mensaje para mandarle al cliente su seguimiento: se copia y se pega donde hablen con él. nombre: solo el de pila. */
export const mensajeSeguimiento = (v: { numero: number; codigo: string; nombre: string }): string =>
  `¡Hola ${v.nombre}! Gracias por tu compra en La Unión (${numeroVenta(v.numero)}). Podés ver cómo avanza la fabricación acá: ${linkSeguimiento(v.codigo)}\nTu código de seguimiento es ${v.codigo}.`;

/** "Faltan 5 días", "Hoy", "Atrasada 3 días" */
export function cuandoEntrega(fecha: string): string {
  const dias = diasHasta(fecha);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Mañana";
  return dias > 0 ? `Faltan ${dias} días` : `Atrasada ${-dias} ${dias === -1 ? "día" : "días"}`;
}

const LARGA = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric" });
/** "3 de marzo de 2026", como se escribe en un contrato */
export const fechaLarga = (v: string): string => LARGA.format(new Date(v.slice(0, 10) + "T00:00"));

/** Lo que una venta completa en un contrato (los datos de lib/documentos.ts). null: queda el renglón para escribirlo a mano. */
export const datosContrato = (v: Venta): ValoresDocumento => ({
  cliente: `${v.cliente.nombre} ${v.cliente.apellido}`.trim(),
  dni: v.cliente.dni && (/^\d{7,8}$/.test(v.cliente.dni) ? num(v.cliente.dni) : v.cliente.dni),
  telefono: telefonoLindo(v.cliente.telefonos[0]?.numero_completo ?? null),
  domicilio: direccionTexto(v.cliente.direccion ?? v.cliente.comercio?.direccion ?? null),
  correo: v.cliente.email,
  venta: numeroVenta(v.numero),
  fecha_venta: fechaLarga(v.vendido_en),
  muebles: v.items.map((x) => `${x.cantidad > 1 ? `${x.cantidad}× ` : ""}${x.nombre}`).join(", "),
  total: ars(v.total), pagado: ars(v.pagado), saldo: ars(saldo(v)),
  entrega: fechaLarga(v.fecha_entrega),
  direccion_entrega: v.tipo_entrega === "retiro" ? "Retira en el showroom" : direccionTexto(v.direccion_entrega),
  vendedor: v.vendedor,
});
