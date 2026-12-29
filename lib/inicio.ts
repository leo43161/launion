// Qué ventas "Requieren atención" en el inicio del Administrador (app/admin/(panel)/page.tsx) y por qué.
// Se prueba con node --no-warnings scripts/prueba-inicio.mjs
import type { MuebleTaller, VentaFila } from "./tipos";
import { ars } from "./formato";
import { conSeguimiento, enLaUltima, faltaTerminar, nombreMueble, ventaLista } from "./taller";
import { cuandoEntrega, diasHasta, linkFabricacion, saldo, situacion } from "./ventas";

export const DIAS_SIN_AVANCES = 7; // con más que esto, un mueble figura parado

export interface Motivo {
  tipo: "atrasada" | "problema" | "parado" | "saldo" | "pausa";
  texto: string;
  href: string; // a lo que pasa, no a la venta en general
}
export interface Atencion { venta: VentaFila; motivos: Motivo[] }

const ORDEN: Motivo["tipo"][] = ["atrasada", "problema", "parado", "saldo", "pausa"];

/** Los motivos de una venta, del más al menos urgente. muebles: los suyos en el tablero, que dicen desde cuándo no avanzan. */
export function motivos(v: VentaFila, muebles: MuebleTaller[]): Motivo[] {
  if (v.estado === "cancelada" || v.entregado_en) return [];
  const m: Motivo[] = [];
  const ficha = `/admin/ventas/ver/?id=${v.id}`;
  const sigue = conSeguimiento(v.items); // las de antes del taller no dicen qué les falta
  if (situacion(v).texto === "Atrasada")
    m.push({ tipo: "atrasada", texto: [cuandoEntrega(v.fecha_entrega), sigue && faltaTerminar(v.items)].filter(Boolean).join(" · "), href: sigue ? linkFabricacion(v.id) : ficha });
  for (const i of v.items) if (i.problema) m.push({ tipo: "problema", texto: `Problema en ${nombreMueble(i)}: ${i.problema}`, href: linkFabricacion(v.id, i.id) });
  const parados = v.estado === "pausa" ? [] : muebles.filter((x) => x.posicion !== null && !enLaUltima(x) && -diasHasta(x.ultimo_avance) > DIAS_SIN_AVANCES);
  if (parados.length === 1) m.push({ tipo: "parado", texto: `${nombreMueble(parados[0])}: sin avances hace ${-diasHasta(parados[0].ultimo_avance)} días`, href: linkFabricacion(v.id, parados[0].id) });
  if (parados.length > 1) m.push({ tipo: "parado", texto: `${parados.length} muebles sin avances hace más de ${DIAS_SIN_AVANCES} días`, href: linkFabricacion(v.id) });
  if (ventaLista(v) && saldo(v) > 0) m.push({ tipo: "saldo", texto: `Lista para entregar, falta cobrar ${ars(saldo(v))}`, href: `${ficha}&ver=pagos` });
  if (v.estado === "pausa") m.push({ tipo: "pausa", texto: v.motivo_estado ? `En pausa: ${v.motivo_estado}` : "En pausa", href: ficha });
  return m;
}

/** Una fila por venta aunque tenga varios motivos, primero lo más urgente y, a igual motivo, la que se entrega antes. */
export function requierenAtencion(ventas: VentaFila[], muebles: MuebleTaller[]): Atencion[] {
  return ventas.map((venta) => ({ venta, motivos: motivos(venta, muebles.filter((x) => x.venta_id === venta.id)) })).filter((a) => a.motivos.length)
    .sort((a, b) => ORDEN.indexOf(a.motivos[0].tipo) - ORDEN.indexOf(b.motivos[0].tipo) || a.venta.fecha_entrega.localeCompare(b.venta.fecha_entrega));
}
