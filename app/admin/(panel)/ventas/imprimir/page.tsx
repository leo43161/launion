"use client";
// PDF de una venta para imprimir: /admin/ventas/imprimir/?id=<id>&tipo=ficha|taller.
// - ficha (default): la ficha en papel para que el cliente firme (los 4 bloques y las firmas).
// - taller: una hoja por mueble con foto, datos, insumos y despiece (del presupuesto) y las notas para el taller (del ítem).
//   El taller se saca de la venta, no del presupuesto: cada venta tiene sus muebles, su cantidad y sus notas propias.
// Reusa los estilos de impresión (.print-page .ficha, @media print en admin.css). Al imprimir se ocultan el menú y los botones.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { api, media } from "@/lib/api";
import { ars, dec, fecha, medidas, norm, numeroVenta, telefonoLindo } from "@/lib/formato";
import { CONCEPTO, ESTADO_CIVIL, FRECUENCIA, direccionTexto, entregaDonde, linkSeguimiento, paginaSeguimiento, saldo } from "@/lib/ventas";
import type { Direccion, Presupuesto, Venta } from "@/lib/tipos";
import { Icono, Logo } from "@/components/Icono";
import { Qr } from "@/components/Qr";

export default function Pagina() {
  return <Suspense><Imprimir /></Suspense>;
}

// ponytail: misma placa única del editor (183 × 260 cm); un tamaño por material si alguna vez hace falta
const PLACA_M2 = (183 * 260) / 10000;
const num = (v: string | number | null) => (v != null && Number.isFinite(Number(v)) ? Number(v) : 0);

const D = ({ t, children, ancho = false }: { t: string; children?: ReactNode; ancho?: boolean }) => <div className={ancho ? "ancho" : undefined}><span>{t}:</span><b>{children}</b></div>;
const calle = (d: Direccion | null) => (d ? [`${d.calle} ${d.numero ?? ""}`.trim(), d.piso && `piso ${d.piso}`, d.departamento && `depto. ${d.departamento}`].filter(Boolean).join(", ") : "");

function Imprimir() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const taller = params.get("tipo") === "taller";
  const [v, setV] = useState<Venta | null>(null);
  const [presus, setPresus] = useState<Record<number, Presupuesto>>({});
  const [error, setError] = useState("");
  useEffect(() => {
    api("venta", { query: { id } }).then(async (r) => {
      setV(r.venta);
      if (!taller) return;
      const ids = [...new Set(r.venta.items.map((x) => x.presupuesto_id).filter((x): x is number => x != null))];
      const ps = await Promise.all(ids.map((pid) => api("presupuesto", { query: { id: String(pid) } }).then((r) => r.presupuesto)));
      setPresus(Object.fromEntries(ps.map((p) => [p.id, p])));
    }, (e: Error) => setError(e.message));
  }, [id, taller]);
  if (error) return <div className="empty card"><h2>{error}</h2></div>;
  if (!v) return <p className="muted">Cargando…</p>;

  return (
    <>
      <title>{`${taller ? "Taller" : "Ficha"} ${numeroVenta(v.numero)} · La Unión`}</title>
      <div className="print-bar">
        <Link className="btn" href={`/admin/ventas/ver/?id=${v.id}`}><Icono n="left" />Volver a la venta</Link>
        <button type="button" className="btn btn-primary" onClick={() => print()}><Icono n="print" />Imprimir</button>
      </div>
      {taller ? <Taller v={v} presus={presus} /> : <Ficha v={v} />}
    </>
  );
}

/** La ficha en papel para que el cliente firme. */
function Ficha({ v }: { v: Venta }) {
  const c = v.cliente;
  const m = c.tipo === "negocio" ? c.comercio : null;
  const cobros = v.cobros.filter((x) => !x.anulado_en);
  const anticipo = cobros.filter((x) => x.concepto === "anticipo" || x.concepto === "pago_total" || x.concepto === "sena");
  const credito = cobros.find((x) => x.medio_tipo === "credito_casa");
  // Lo que se paga en cuotas: el crédito de la casa y las tarjetas con recargo o en más de una cuota. Se detalla en Financiación.
  const financiados = cobros.filter((x) => x.medio_tipo === "credito_casa"
    || ((x.medio_tipo === "tarjeta_credito" || x.medio_tipo === "tarjeta_debito") && (Number(x.recargo_monto) > 0 || (x.cuotas ?? 0) > 1)));
  return (
    <article className="print-page ficha">
      <header className="wo-head">
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}><Logo alto={40} /><div><b style={{ fontFamily: "var(--f-brand)", letterSpacing: ".1em", fontSize: 16 }}>LA UNIÓN</b><div style={{ fontSize: 11 }}>Ficha de venta</div></div></div>
        <div style={{ textAlign: "right" }}><h1>{numeroVenta(v.numero)}</h1><div>Fecha: <b>{fecha(v.vendido_en)}</b></div><div>Vendedor: <b>{v.vendedor}</b></div></div>
      </header>

      <h2>Solicitante</h2>
      <div className="datos">
        <D t="Nombre y apellido" ancho>{c.nombre} {c.apellido}</D>
        <D t="DNI">{c.dni}</D>
        <D t="Estado civil">{c.estado_civil && ESTADO_CIVIL[c.estado_civil]}</D>
        <D t="Fecha de nacimiento">{c.fecha_nacimiento && fecha(c.fecha_nacimiento)}</D>
        <D t="Teléfonos">{c.telefonos.map((t) => telefonoLindo(t.numero_completo)).join(" / ")}</D>
        <D t="Email" ancho>{c.email}</D>
        <D t="Dirección">{calle(c.direccion)}</D>
        <D t="Barrio">{c.direccion?.barrio}</D>
        <D t="Localidad">{c.direccion?.localidad}</D>
        <D t="Provincia">{c.direccion?.provincia}</D>
        <D t="Margen de crédito">{c.margen_credito && ars(c.margen_credito)}</D>
      </div>

      <h2>Datos comerciales</h2>
      <div className="datos">
        <D t="Comercio">{m?.nombre_comercio}</D>
        <D t="Rubro">{m?.rubro}</D>
        <D t="Domicilio comercial">{calle(m?.direccion ?? null)}</D>
        <D t="Barrio">{m?.direccion?.barrio}</D>
        <D t="Localidad">{m?.direccion?.localidad}</D>
        <D t="Provincia">{m?.direccion?.provincia}</D>
      </div>

      <h2>Descripción de la compra</h2>
      <table>
        <thead><tr><th>Código</th><th>Descripción</th><th className="num">Cant.</th><th className="num">Precio</th><th className="num">Subtotal</th></tr></thead>
        <tbody>
          {v.items.map((x) => <tr key={x.id}><td>{x.codigo}</td><td><b>{x.nombre}</b>{x.descripcion && x.descripcion !== x.nombre && <div>{x.descripcion}</div>}</td><td className="num">{x.cantidad}</td><td className="num">{ars(x.precio_unitario)}<div style={{ fontSize: 10, color: "#555" }}>{x.precio_lista ? "precio de lista" : "precio de contado"}</div></td><td className="num">{ars(x.cantidad * Number(x.precio_unitario))}</td></tr>)}
          {(Number(v.descuento_pct) > 0 || Number(v.descuento) > 0) && <tr><td colSpan={4} className="num">Subtotal</td><td className="num">{ars(v.subtotal)}</td></tr>}
          {Number(v.descuento_pct) > 0 && <tr><td colSpan={4} className="num">Descuento {dec(v.descuento_pct)} %</td><td className="num">− {ars(Math.round(Number(v.subtotal) * Number(v.descuento_pct)) / 100)}</td></tr>}
          {Number(v.descuento) > 0 && <tr><td colSpan={4} className="num">Descuento</td><td className="num">− {ars(v.descuento)}</td></tr>}
          <tr><td colSpan={4} className="num"><b>Total</b></td><td className="num"><b>{ars(v.total)}</b></td></tr>
        </tbody>
      </table>

      {financiados.length > 0 && (
        <>
          <h2>Financiación</h2>
          {financiados.map((x) => {
            const tarjeta = x.medio_tipo !== "credito_casa";
            return (
              <div key={x.id} className="datos" style={{ marginBottom: 6 }}>
                <D t="Forma de pago" ancho>{tarjeta ? `Tarjeta — ${x.medio}` : "Crédito de la casa"}</D>
                {Number(x.recargo_monto) > 0 && <>
                  <D t="Precio sin recargo">{ars(x.monto)}</D>
                  <D t={`${tarjeta ? "Recargo por tarjeta" : "Recargo por financiación"} (${dec(x.recargo_pct)} %)`}>+ {ars(x.recargo_monto)}</D>
                </>}
                <D t={tarjeta ? "Total con tarjeta" : "Total financiado"} ancho><b>{ars(x.total_cobrado)}</b></D>
                <D t="Cantidad de cuotas">{x.cuotas}</D>
                <D t="Valor de cada cuota">{x.monto_cuota != null ? ars(x.monto_cuota) : null}</D>
                {tarjeta
                  ? <D t="Cuándo se pagan" ancho>En el resumen mensual de tu tarjeta</D>
                  : <>
                      <D t="Frecuencia">{x.frecuencia_cuotas ? FRECUENCIA[x.frecuencia_cuotas] : null}</D>
                      <D t="Primer vencimiento">{x.fecha_primer_vencimiento ? fecha(x.fecha_primer_vencimiento) : null}</D>
                      <D t="Crédito Nº">{x.referencia}</D>
                    </>}
              </div>
            );
          })}
        </>
      )}

      <h2>Plan de pago</h2>
      <div className="datos">
        <D t="Anticipo" ancho>{anticipo.map((x) => `${ars(x.monto)} (${x.medio}${x.cuotas && x.cuotas > 1 ? `, ${x.cuotas} cuotas` : ""}${Number(x.recargo_monto) > 0 ? `, cobrado ${ars(x.total_cobrado)} con recargo` : ""})`).join(" + ")}</D>
        <D t="Saldo">{v.estado === "cancelada" ? "Venta cancelada" : ars(saldo(v))}</D>
        <D t="Entrega prometida">{fecha(v.fecha_entrega)}</D>
        <D t="Entrega">{v.tipo_entrega === "retiro" ? "Retira en el showroom" : "Envío e instalación"}</D>
        {v.tipo_entrega === "envio" && v.direccion_entrega && <D t="Dirección de entrega" ancho>{entregaDonde(v.direccion_entrega)}: {direccionTexto(v.direccion_entrega)}</D>}
        {cobros.some((x) => !anticipo.includes(x) && x !== credito) && <D t="Otros pagos" ancho>{cobros.filter((x) => !anticipo.includes(x) && x !== credito).map((x) => `${fecha(x.cobrado_en)}: ${ars(x.monto)} (${CONCEPTO[x.concepto].toLowerCase()}, ${x.medio})`).join(" · ")}</D>}
        {v.notas && <D t="Notas" ancho>{v.notas}</D>}
      </div>

      {v.seguimiento && <div className="seguimiento">
        <Qr texto={linkSeguimiento(v.codigo_seguimiento)} titulo={`Código QR del seguimiento ${v.codigo_seguimiento}`} lado={104} />
        <div><b>Mirá cómo va tu mueble</b><br />Escaneá el QR con la cámara del celular, o entrá a {paginaSeguimiento().replace(/^https?:\/\/|\/$/g, "")} con el código <b className="cod">{v.codigo_seguimiento}</b></div>
      </div>}
      <div className="firmas"><div>Firma del cliente</div><div>Aclaración y DNI</div><div>Firma del vendedor</div></div>
    </article>
  );
}

/** Para el taller: una hoja por mueble con foto, datos, insumos, despiece y notas. */
function Taller({ v, presus }: { v: Venta; presus: Record<number, Presupuesto> }) {
  return (
    <>
      {v.items.map((item, i) => {
        const p = item.presupuesto_id ? presus[item.presupuesto_id] : null;
        const foto = item.url_foto ? media(item.url_foto) : null;
        const med = p && medidas({ ...p, diametro_cm: null });
        return (
          <article key={item.id} className="print-page ficha" style={i > 0 ? { breakBefore: "page" } : undefined}>
            <header className="wo-head">
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}>
                  <Logo alto={40} /><div><b style={{ fontFamily: "var(--f-brand)", letterSpacing: ".1em", fontSize: 16 }}>LA UNIÓN</b>
                    <div style={{ fontSize: 11 }}>Orden de taller · {numeroVenta(v.numero)}</div></div>
                </div>
                <h1 style={{ fontSize: 20, margin: "0 0 6px" }}>{item.cantidad > 1 && `${item.cantidad}× `}{item.nombre}</h1>
                {item.codigo && <div style={{ display: "flex", gap: 6 }}><span style={{ color: "#555" }}>Código:</span><b>{item.codigo}</b></div>}
                {med && <div style={{ display: "flex", gap: 6 }}><span style={{ color: "#555" }}>Medidas:</span><b>{med}</b></div>}
                <div style={{ display: "flex", gap: 6 }}><span style={{ color: "#555" }}>Entrega:</span><b>{fecha(v.fecha_entrega)}</b></div>
                <div style={{ display: "flex", gap: 6 }}><span style={{ color: "#555" }}>Envío:</span><b>{v.tipo_entrega === "retiro" ? "Retira en el showroom" : v.direccion_entrega ? `${entregaDonde(v.direccion_entrega)} · ${direccionTexto(v.direccion_entrega)}` : "Envío e instalación"}</b></div>
              </div>
              {foto && <img src={foto} alt="" style={{ width: 150, maxHeight: 150, objectFit: "contain", border: "1px solid #ccc", borderRadius: 6 }} />}
            </header>
            {p ? <InsumosYDespiece p={p} cantidad={item.cantidad} /> : <p className="muted">Sin presupuesto vinculado: no hay insumos ni despiece para este mueble.</p>}
            <h2>Notas para el taller</h2>
            <div style={{ border: "1px solid #bbb", borderRadius: 8, padding: 10, minHeight: 80, whiteSpace: "pre-wrap" }}>{item.notas_taller || "—"}</div>
          </article>
        );
      })}
    </>
  );
}

/** Las dos tablas del presupuesto: insumos (con el total por fila) y despiece (con los m² y placas por material). Son siempre de un
 *  mueble: si se vendieron varios, lo dice, para que no corten material para uno solo. */
function InsumosYDespiece({ p, cantidad }: { p: Presupuesto; cantidad: number }) {
  const porUno = cantidad > 1 && <> · para 1 mueble (hay que hacer {cantidad})</>;
  const conPorc = p.insumos.map((x) => {
    const total = num(x.cantidad) * num(x.costo_unitario);
    return x.porcentaje == null ? total : (total * num(x.porcentaje)) / 100;
  });
  const porMaterial = new Map<string, { nombre: string; m2: number }>();
  p.cortes.forEach((c) => {
    const m2 = (num(c.ancho_cm) * num(c.alto_cm) * c.cantidad) / 10000;
    if (!m2) return;
    const nombre = (c.material ?? "").trim() || "Sin material";
    const x = porMaterial.get(norm(nombre)) ?? { nombre, m2: 0 };
    porMaterial.set(norm(nombre), { ...x, m2: x.m2 + m2 });
  });
  return (
    <>
      <h2>Insumos{porUno}</h2>
      {p.insumos.length ? (
        <table>
          <thead><tr><th className="num">Cant.</th><th>Insumo</th><th className="num">Costo unit.</th><th className="num">Porc.</th><th className="num">Total</th></tr></thead>
          <tbody>
            {p.insumos.map((x, i) => (
              <tr key={i}><td className="num">{dec(x.cantidad)}</td><td>{x.insumo}</td><td className="num">{ars(x.costo_unitario)}</td>
                <td className="num">{x.porcentaje == null ? "100 %" : `${dec(x.porcentaje)} %`}</td><td className="num">{ars(conPorc[i])}</td></tr>
            ))}
            <tr><td colSpan={4} className="num"><b>Costo de materiales</b></td><td className="num"><b>{ars(p.costo)}</b></td></tr>
          </tbody>
        </table>
      ) : <p className="muted">Sin insumos cargados.</p>}

      <h2>Despiece{porUno}</h2>
      {p.cortes.length ? (
        <table>
          <thead><tr><th>Pieza</th><th className="num">Ancho</th><th className="num">Alto</th><th className="num">Cant.</th><th>Material</th><th className="num">m²</th></tr></thead>
          <tbody>
            {p.cortes.map((c, i) => {
              const m2 = (num(c.ancho_cm) * num(c.alto_cm) * c.cantidad) / 10000;
              return <tr key={i}><td>{c.pieza || "—"}</td><td className="num">{c.ancho_cm != null ? dec(c.ancho_cm) : "—"}</td><td className="num">{c.alto_cm != null ? dec(c.alto_cm) : "—"}</td>
                <td className="num">{c.cantidad}</td><td>{c.material || "—"}</td><td className="num">{m2 ? dec(Math.round(m2 * 100) / 100) : "—"}</td></tr>;
            })}
          </tbody>
        </table>
      ) : <p className="muted">Sin despiece cargado.</p>}
      {porMaterial.size > 0 && (
        <div style={{ marginTop: 6 }}>
          {[...porMaterial.values()].map((x) => (
            <div key={x.nombre} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "2px 0" }}>
              <span>{x.nombre}</span><span>{dec(Math.round(x.m2 * 100) / 100)} m² · <b>{dec(Math.round((x.m2 / PLACA_M2) * 100) / 100)} placas</b></span>
            </div>
          ))}
          <small style={{ color: "#555" }}>Placas de 183 × 260 cm, sin contar el desperdicio del corte.</small>
        </div>
      )}
    </>
  );
}
