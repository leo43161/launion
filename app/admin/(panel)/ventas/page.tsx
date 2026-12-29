"use client";
// Ventas: la lista con filtros (abiertas, mías, atrasadas, con saldo…; por tipo de mueble), orden por fecha y búsqueda por número, código, cliente,
// DNI, teléfono o mueble. Muestra en qué etapa del taller está cada mueble; las ventas de varios se despliegan.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useState } from "react";
import { api, media } from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import { ars, fecha, hoyISO, norm, numeroVenta } from "@/lib/formato";
import { copiarTexto } from "@/lib/copiar";
import { conSeguimiento, hecho, nombreMueble, ventaLista } from "@/lib/taller";
import { cuandoEntrega, FILTROS_VENTAS, linkFabricacion, mensajeSeguimiento, saldo, situacion } from "@/lib/ventas";
import type { MuebleVenta, VentaFila } from "@/lib/tipos";
import { Icono } from "@/components/Icono";
import { Avance } from "@/components/MueblesVenta";
import { TextoCorto } from "@/components/TextoCorto";
import { useAviso } from "@/components/Avisos";

const FILTROS: [string, string, (v: VentaFila, empleado: number | null) => boolean][] = [
  ["abiertas", "Abiertas", (v) => v.estado !== "cancelada" && !v.entregado_en],
  ["mias", "Mías", (v, e) => v.vendedor_id === e && v.estado !== "cancelada"],
  ["atrasadas", "Atrasadas", (v) => situacion(v).texto === "Atrasada"],
  ["listas", "Listas para entregar", ventaLista],
  ["saldo", "Con saldo", (v) => v.estado !== "cancelada" && saldo(v) > 0],
  ["pausa", "En pausa", (v) => v.estado === "pausa"],
  ["sin", "Sin seguimiento", (v) => v.estado !== "cancelada" && !v.entregado_en && !conSeguimiento(v.items)],
  ["entregadas", "Entregadas", (v) => v.estado !== "cancelada" && !!v.entregado_en],
  ["canceladas", "Canceladas", (v) => v.estado === "cancelada"],
  ["todas", "Todas", () => true],
];

const SI_HAY = ["sin", "listas"]; // estos se muestran solo si hay alguna

const ORDEN: Record<string, [string, (a: VentaFila, b: VentaFila) => number]> = {
  venta: ["Fecha de venta: últimas primero", (a, b) => b.vendido_en.localeCompare(a.vendido_en) || b.numero - a.numero],
  "venta-vieja": ["Fecha de venta: primeras primero", (a, b) => a.vendido_en.localeCompare(b.vendido_en) || a.numero - b.numero],
  entrega: ["Fecha de entrega: la más próxima primero", (a, b) => a.fecha_entrega.localeCompare(b.fecha_entrega) || a.numero - b.numero],
  "entrega-lejana": ["Fecha de entrega: la más lejana primero", (a, b) => b.fecha_entrega.localeCompare(a.fecha_entrega) || b.numero - a.numero],
};

/** El tipo de un mueble para filtrar. Sin acentos ni mayúsculas: hay tipos con el mismo nombre en dos ambientes, y grupos de presupuestos. */
const tipoDe = (i: MuebleVenta) => norm(i.tipo ?? "") || "otros";

export default function Ventas() {
  const router = useRouter();
  const avisar = useAviso();
  const { usuario, puede } = useSesion();
  const empleado = usuario?.empleado_id ?? null;
  const [lista, setLista] = useState<VentaFila[] | null>(null);
  const [error, setError] = useState("");
  const [f, setF] = useState({ q: "", filtro: "abiertas", tipo: "", orden: "venta" });
  const [abiertas, setAbiertas] = useState<Set<number>>(new Set()); // las ventas desplegadas

  const cargar = () => api("ventas").then((r) => setLista(r.ventas), (e: Error) => setError(e.message));
  useEffect(() => {
    try { setF((x) => ({ ...x, ...JSON.parse(sessionStorage.getItem(FILTROS_VENTAS) || "{}") })); } catch {}
    cargar();
  }, []);
  const filtrar = (cambio: Partial<typeof f>) => {
    const nuevo = { ...f, ...cambio };
    setF(nuevo);
    try { sessionStorage.setItem(FILTROS_VENTAS, JSON.stringify(nuevo)); } catch {}
  };

  // Los tipos de mueble que hay en las ventas, y las ventas que tienen alguno del elegido
  const tipos = useMemo(() => {
    const x = new Map<string, string>();
    for (const v of lista ?? []) for (const i of v.items) if (!x.has(tipoDe(i))) x.set(tipoDe(i), i.tipo ?? "A medida y otros");
    return [...x].sort((a, b) => Number(a[0] === "otros") - Number(b[0] === "otros") || a[1].localeCompare(b[1]));
  }, [lista]);
  const delTipo = useMemo(() => {
    const orden = (ORDEN[f.orden] ?? ORDEN.venta)[1];
    return (lista ?? []).filter((v) => !f.tipo || v.items.some((i) => tipoDe(i) === f.tipo)).sort(orden);
  }, [lista, f.tipo, f.orden]);

  const filas = useMemo(() => {
    const todas = delTipo;
    const q = norm(f.q.trim());
    if (!q) return todas.filter((v) => FILTROS.find(([k]) => k === f.filtro)![2](v, empleado));
    const esCodigo = /^[a-z0-9]{6}$/.test(q) && !/^(lu)?\d+$/.test(q); // "1aeepx": sus números no son un DNI ni un número de venta
    const digitos = esCodigo ? "" : q.replace(/\D/g, "");
    return todas.filter((v) => // la búsqueda mira todas, sin el filtro
      q.split(/\s+/).every((t) => norm(`${numeroVenta(v.numero)} ${v.codigo_seguimiento} ${v.cliente} ${v.muebles ?? ""} ${v.localidad ?? ""}`).includes(t))
      || (digitos.length >= 3 && (`${v.dni ?? ""}`.includes(digitos) || `${v.telefonos ?? ""}`.includes(digitos)))
      || (digitos && Number(digitos) === v.numero));
  }, [delTipo, f, empleado]);

  if (!puede("ventas.crear")) return <div className="empty card"><h2>Tu usuario no puede ver las ventas</h2></div>;

  // Lo vendido este mes por cada vendedor, sin las canceladas: solo con ventas.reportes (el Administrador)
  const mes = hoyISO().slice(0, 7);
  const delMes = new Map<string, { ventas: number; total: number }>();
  if (puede("ventas.reportes")) for (const v of lista ?? []) {
    if (v.estado === "cancelada" || !v.vendido_en.startsWith(mes)) continue;
    const x = delMes.get(v.vendedor) ?? { ventas: 0, total: 0 };
    delMes.set(v.vendedor, { ventas: x.ventas + 1, total: x.total + Number(v.total) });
  }

  const desplegar = (id: number) => setAbiertas((x) => { const n = new Set(x); if (!n.delete(id)) n.add(id); return n; });
  const copiar = async (v: VentaFila) => (await copiarTexto(mensajeSeguimiento({ numero: v.numero, codigo: v.codigo_seguimiento, nombre: v.cliente_nombre })))
    ? avisar(`Mensaje para ${v.cliente_nombre} copiado. Pegalo donde quieras mandárselo.`)
    : avisar("No se pudo copiar. Abrí la venta y copialo de ahí.", { tono: "bad", ms: 6000 });

  return (
    <>
      <title>Ventas · La Unión</title>
      <div className="page-head">
        <div><h1>Ventas</h1><p>Cada venta con su cliente, sus muebles, la entrega prometida y el total.</p></div>
        <Link className="btn btn-primary" href="/admin/ventas/nueva/"><Icono n="plus" />Nueva venta</Link>
      </div>

      {delMes.size > 0 && (
        <section className="card" style={{ marginBottom: 14 }}>
          <div className="card-head"><h2>Ventas de {new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date(mes + "-01T00:00"))} por vendedor</h2>
            <span className="small muted">Sin las canceladas · <b className="tnum">{ars([...delMes.values()].reduce((s, x) => s + x.total, 0))}</b></span></div>
          <div className="table-wrap"><table className="table">
            <tbody>{[...delMes].sort((a, b) => b[1].total - a[1].total).map(([vendedor, x]) => (
              <tr key={vendedor}><td>{vendedor}</td><td className="muted">{x.ventas} {x.ventas === 1 ? "venta" : "ventas"}</td><td className="num"><b>{ars(x.total)}</b></td></tr>
            ))}</tbody>
          </table></div>
        </section>
      )}

      <div className="stack-sm" style={{ marginBottom: 14 }}>
        <label className="gsearch" style={{ width: "100%", maxWidth: 520 }}><Icono n="search" /><span className="sr">Buscar ventas</span>
          <input type="search" placeholder="Buscar por número, código, cliente, DNI, teléfono o mueble" value={f.q} onChange={(e) => filtrar({ q: e.target.value })} />
        </label>
        {!f.q && (
          <div className="chips" role="group" aria-label="Filtrar ventas">
            {FILTROS.filter(([k,, cumple]) => (k !== "mias" || empleado) && (!SI_HAY.includes(k) || f.filtro === k || delTipo.some((v) => cumple(v, empleado)))).map(([k, texto, cumple]) => (
              <button key={k} type="button" className="chip" aria-pressed={f.filtro === k} onClick={() => filtrar({ filtro: k })}>
                {texto}<span className="n">{delTipo.filter((v) => cumple(v, empleado)).length}</span>
              </button>
            ))}
          </div>
        )}
        <div className="row ventas-orden">
          <label><span>Tipo de mueble</span><select className="select" value={f.tipo} onChange={(e) => filtrar({ tipo: e.target.value })}>
            <option value="">Todos</option>{tipos.map(([k, texto]) => <option key={k} value={k}>{texto}</option>)}</select></label>
          <label><span>Ordenar por</span><select className="select" value={f.orden} onChange={(e) => filtrar({ orden: e.target.value })}>
            {Object.entries(ORDEN).map(([k, [texto]]) => <option key={k} value={k}>{texto}</option>)}</select></label>
        </div>
      </div>

      <div className="card">
        {error ? <div className="empty"><Icono n="alert" /><p>No se pudieron cargar las ventas: {error}</p><button className="btn" onClick={() => { setError(""); cargar(); }}>Reintentar</button></div>
        : !lista ? <div className="empty"><p>Cargando…</p></div>
        : !lista.length ? <div className="empty"><Icono n="orders" /><p>Todavía no hay ventas.</p><Link className="btn btn-primary" href="/admin/ventas/nueva/"><Icono n="plus" />Cargar la primera</Link></div>
        : !filas.length ? <div className="empty"><Icono n="search" /><p>{f.q ? `No hay ventas para “${f.q}”.` : "No hay ventas con este filtro."}</p>{f.tipo && <button type="button" className="btn" onClick={() => filtrar({ tipo: "" })}>Ver todos los tipos de mueble</button>}</div>
        : (
          <div className="table-wrap"><table className="table cards tabla-ventas">
            <thead><tr><th>Venta</th><th>Cliente</th><th>Muebles</th><th>Estado en el taller</th><th>Entrega</th><th className="num">Total</th><th>Código del cliente</th></tr></thead>
            <tbody>
              {filas.map((v) => {
                const s = situacion(v);
                const href = `/admin/ventas/ver/?id=${v.id}`;
                const items = v.items;
                const sigue = conSeguimiento(items);
                const abierta = abiertas.has(v.id) && items.length > 1 && sigue;
                const atras = items.length ? items.reduce((a, b) => (hecho(b) < hecho(a) ? b : a)) : null; // el que menos avanzó
                const problemas = items.filter((i) => i.problema).length;
                const viva = v.estado !== "cancelada" && !v.entregado_en;
                return (
                  <Fragment key={v.id}>
                  <tr className={`click ${s.texto === "Atrasada" ? "late" : ""}`} onClick={() => router.push(href)}>
                    <td><Link className="cell-title" href={href} onClick={(e) => e.stopPropagation()} style={{ textDecoration: "none" }}>{numeroVenta(v.numero)}</Link><span className="cell-sub">{fecha(v.vendido_en)}</span><span className="cell-sub hide-m una-linea" title={v.vendedor}>{v.vendedor}</span></td>
                    <td className="right"><TextoCorto que={`el cliente de ${numeroVenta(v.numero)}`} className="cell-title">{v.cliente}</TextoCorto><span className="cell-sub una-linea" title={v.localidad ?? undefined}>{v.localidad}</span></td>
                    <td className="full"><TextoCorto que={`los muebles de ${numeroVenta(v.numero)}`} className="small">{v.muebles}</TextoCorto></td>
                    <td className="full">
                      {v.estado === "cancelada" || !atras ? <span className="muted">—</span>
                        : !sigue ? (v.entregado_en ? <span className="small">{items.length === 1 ? "Entregado" : "Todos entregados"}</span>
                          : <Link className="small sin-seg" href={linkFabricacion(v.id)} title="Se puede activar desde la venta" onClick={(e) => e.stopPropagation()}>Sin seguimiento</Link>)
                        : items.length === 1 ? <Avance m={atras} entregada={!!v.entregado_en} href={linkFabricacion(v.id, atras.id)} /> : (
                        <span className="stack-sm" style={{ gap: 4 }}>
                          {v.entregado_en || hecho(atras) === 1 ? <span className="small">Todos entregados</span> : <span><span className="cell-sub">El menos avanzado</span><Avance m={atras} href={linkFabricacion(v.id, atras.id)} /></span>}
                          <button type="button" className="btn btn-sm desplegar" aria-expanded={abierta} onClick={(e) => { e.stopPropagation(); desplegar(v.id); }}><Icono n="right" />{abierta ? "Ocultar" : `Ver los ${items.length} muebles`}</button>
                        </span>)}
                      {v.estado === "pausa" && <span className="cell-sub">En pausa</span>}
                      {viva && problemas > 0 && <span className="cell-sub" style={{ color: "var(--bad)", fontWeight: 700 }}>{items.length === 1 ? <TextoCorto que="el problema">Problema: {items[0].problema}</TextoCorto> : `${problemas} con un problema`}</span>}
                    </td>
                    <td data-label="Entrega">
                      <span className="nowrap">{fecha(v.fecha_entrega)}</span>
                      <span className="cell-sub">{s.texto === "En curso" || s.texto === "Atrasada" ? <span style={s.texto === "Atrasada" ? { color: "var(--bad)", fontWeight: 700 } : undefined}>{cuandoEntrega(v.fecha_entrega)}</span>
                        : <span className={`badge ${s.tono}`}>{s.texto}</span>}{v.tipo_entrega === "retiro" && " · Retira"}</span>
                    </td>
                    <td className="num right" data-label="Total">{v.estado === "cancelada" ? <span className="muted tnum">{ars(Number(v.total))}</span> : <b className="tnum">{ars(Number(v.total))}</b>}</td>
                    <td className={sigue ? "full" : "hide-m"}>{!sigue ? <span className="muted">—</span> : <span className="seg-fila"><b title="Código de seguimiento">{v.codigo_seguimiento}</b>
                      {v.estado !== "cancelada" && <button type="button" className="btn btn-sm" title="Copiar el mensaje con el link y el código" aria-label={`Copiar el mensaje de seguimiento para ${v.cliente}`}
                        onClick={(e) => { e.stopPropagation(); copiar(v); }}><Icono n="copy" />Copiar</button>}</span>}</td>
                  </tr>
                  {abierta && (
                    <tr className="detalle"><td colSpan={7} className="full"><ul>
                      {items.map((i) => (
                        <li key={i.id}>
                          {i.foto ? <img className="thumb" src={media(i.foto)} alt="" loading="lazy" /> : <span className="thumb"><Icono n="image" /></span>}
                          <span><TextoCorto que="el mueble" className="cell-title">{nombreMueble(i)}</TextoCorto><span className="cell-sub">{i.tipo ?? "A medida"}</span></span>
                          <span>{v.estado === "cancelada" ? <span className="muted">Venta cancelada</span> : <Avance m={i} entregada={!!v.entregado_en} href={linkFabricacion(v.id, i.id)} />}
                            {viva && i.problema && <span className="cell-sub" style={{ color: "var(--bad)", fontWeight: 700 }}><TextoCorto que="el problema">Problema: {i.problema}</TextoCorto></span>}</span>
                          <span className="small muted">{i.ultimo_avance ? `Último avance: ${fecha(i.ultimo_avance)}` : v.entregado_en || v.estado === "cancelada" ? "" : "Todavía sin avances"}</span>
                        </li>
                      ))}
                    </ul></td></tr>
                  )}
                  </Fragment>
                );
              })}
            </tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
