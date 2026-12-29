// Textos y cuentas del taller que comparten el tablero, la ficha del mueble y la pestaña Fabricación de la venta.
import type { EtapaRecorrido, EstadoVenta, MuebleTaller } from "./tipos";
import { medidas } from "./formato";
import { diasHasta } from "./ventas";

/** "Blanco y Roble Dakar", "Blanco · mate" */
export const colorTexto = (m: MuebleTaller): string =>
  [[m.color, m.color_secundario].filter(Boolean).join(" y "), m.notas_terminacion].filter(Boolean).join(" · ");

/** "160 × 200 × 40 cm · Blanco" */
export const resumen = (m: MuebleTaller): string => [medidas(m), colorTexto(m)].filter(Boolean).join(" · ");

export const nombreMueble = (m: { cantidad: number; nombre: string }): string => `${m.cantidad > 1 ? `${m.cantidad}× ` : ""}${m.nombre}`;

/** Cuánto falta para la entrega: "Faltan 5 días", "Se entrega hoy", "3 días de atraso". De a 3 días ya avisa. */
export function plazo(fecha: string): { texto: string; tono: "" | "warn" | "bad" } {
  const dias = diasHasta(fecha);
  if (dias < 0) return { texto: `${-dias} ${dias === -1 ? "día" : "días"} de atraso`, tono: "bad" };
  return { texto: dias === 0 ? "Se entrega hoy" : dias === 1 ? "Se entrega mañana" : `Faltan ${dias} días`, tono: dias <= 3 ? "warn" : "" };
}

type Avance = Pick<MuebleTaller, "etapas" | "posicion" | "etapa">; // lo que hace falta para saber por dónde va un mueble

/** Una venta tiene seguimiento si sus muebles tienen etapas. No la tienen las de antes del taller ni las que se cargaron sin eso. */
export const conSeguimiento = (muebles: Pick<Avance, "etapas">[]): boolean => muebles.some((m) => m.etapas > 0);
/** Ya pasó por todas sus etapas (la última es la entrega). */
export const terminado = (m: Avance): boolean => m.etapas > 0 && m.posicion === null;
/** Le falta solo la entrega. */
export const enLaUltima = (m: Avance): boolean => m.etapas > 0 && m.posicion === m.etapas;
/** Una venta está lista para entregar cuando todos sus muebles llegaron a la última etapa. */
export const listaParaEntregar = (muebles: Avance[]): boolean => muebles.length > 0 && muebles.every((m) => terminado(m) || enLaUltima(m));

/** La venta entera: en curso, sin entregar y con todos sus muebles en la última etapa. */
export const ventaLista = (v: { estado: EstadoVenta; entregado_en: string | null; items: Avance[] }): boolean =>
  v.estado === "activa" && !v.entregado_en && listaParaEntregar(v.items);

/** Cuánto lleva hecho, de 0 a 1. */
export const hecho = (m: Avance): number => (terminado(m) ? 1 : m.etapas && m.posicion ? (m.posicion - 1) / m.etapas : 0);
/** "Falta terminar 2 de 3 muebles", "Falta terminar el mueble"; con todos en la última etapa, "Listo para entregar". */
export function faltaTerminar(muebles: Avance[]): string {
  const faltan = muebles.filter((m) => !terminado(m) && !enLaUltima(m)).length;
  return !faltan ? LISTO : muebles.length === 1 ? "Falta terminar el mueble" : `Falta terminar ${faltan} de ${muebles.length} muebles`;
}

export const FILTRO_TALLER = "lu-taller-filtro"; // sessionStorage: la etapa elegida en el tablero ("" = todas), para cuando se abre un mueble y se vuelve
/** Una etapa se reconoce por el nombre y no por la posición: si cambiaron la plantilla, lo que está en fabricación sigue con las que tenía. */
export const claveEtapa = (e: { recorrido_id: number | null; nombre: string | null }): string => `${e.recorrido_id}-${e.nombre}`;
export const enEtapa = (m: MuebleTaller, e: EtapaRecorrido): boolean => claveEtapa({ ...m, nombre: m.etapa }) === claveEtapa(e);
/** Los recorridos que tienen muebles ahora, cada uno con sus etapas: las de la plantilla, más las que ya no están en ella pero todavía tienen un mueble. */
export function recorridosConMuebles(etapas: EtapaRecorrido[], muebles: MuebleTaller[]): EtapaRecorrido[][] {
  const todas = new Map(etapas.map((e) => [claveEtapa(e), e]));
  for (const m of muebles) {
    if (!m.recorrido_id || !m.etapa || !m.posicion) continue;
    const e = { recorrido_id: m.recorrido_id, recorrido: m.recorrido ?? "", posicion: m.posicion, nombre: m.etapa, corto: m.etapa };
    if (!todas.has(claveEtapa(e))) todas.set(claveEtapa(e), e);
  }
  const lista = [...todas.values()];
  return [...new Set(lista.map((e) => e.recorrido_id))].filter((id) => muebles.some((m) => m.recorrido_id === id)).map((id) => lista.filter((e) => e.recorrido_id === id));
}

/** La última etapa se llama "Entregado…": mientras el mueble está ahí, todavía no se entregó. */
export const LISTO = "Listo para entregar";
/** "3. Armado de la estructura", "Listo para entregar", "Entregado" */
export const etapaTexto = (m: Avance): string => (terminado(m) ? "Entregado" : enLaUltima(m) ? LISTO : m.posicion ? `${m.posicion}. ${m.etapa}` : "Sin etapas");
