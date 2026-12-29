"use client";
// La ficha de un mueble en el taller: /admin/taller/ver/?id=<mueble>. Pensada para el celular: los datos para fabricarlo, sus etapas y el botón
// grande para pasar a la siguiente. Sin precios, cobros ni teléfono del cliente. Quien ve las ventas tiene también el código para mandárselo.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, media, subir } from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import { fecha, fechaHora, medidas, numeroVenta } from "@/lib/formato";
import { colorTexto, enLaUltima, etapaTexto, LISTO, nombreMueble, plazo, terminado } from "@/lib/taller";
import type { MuebleDetalle, Respuestas } from "@/lib/tipos";
import { fila } from "@/components/DatosCliente";
import { Etapas } from "@/components/Etapas";
import { Icono } from "@/components/Icono";
import { LinkCliente } from "@/components/LinkCliente";
import { Modal } from "@/components/Modal";
import { useAviso } from "@/components/Avisos";

export default function Pagina() {
  return <Suspense><VerMueble /></Suspense>;
}

const PROBLEMAS = ["Falta material", "Medida que no cierra", "Pieza dañada", "Falta definición del cliente"];

function VerMueble() {
  const id = Number(useSearchParams().get("id"));
  const { puede } = useSesion();
  const avisar = useAviso();
  const permitido = puede("taller.avanzar");
  const [muebles, setMuebles] = useState<MuebleDetalle[] | null>(null);
  const [seguimiento, setSeguimiento] = useState<Respuestas["taller/venta"]["seguimiento"]>(null);
  const [error, setError] = useState("");
  const [ventana, setVentana] = useState<null | "avanzar" | "saltear" | "problema">(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = () => api("taller/venta", { query: { item: String(id) } }).then((r) => { setMuebles(r.muebles); setSeguimiento(r.seguimiento); setError(""); }, (e: Error) => setError(e.message));
  useEffect(() => { setMuebles(null); if (permitido) cargar(); }, [id, permitido]);

  if (!permitido) return <div className="empty card"><h2>Tu usuario no puede ver el taller</h2></div>;
  const m = muebles?.find((x) => x.id === id);
  if (error && !m) return <div className="empty card"><Icono n="search" /><h2>{error}</h2><Link className="btn" href="/admin/taller/">Volver al taller</Link></div>;
  if (!m) return <p className="muted">Cargando…</p>;

  /** Un cambio: lo guarda, avisa y vuelve a leer el mueble. Si otro lo cambió antes, el aviso lo dice y queda lo último. */
  async function hacer(cambio: () => Promise<unknown>, listo: () => void): Promise<boolean> {
    setOcupado(true);
    try {
      await cambio();
      setVentana(null);
      listo();
      return true;
    } catch (e) {
      avisar((e as Error).message, { tono: "bad", ms: 6000 });
      return false;
    } finally {
      await cargar();
      setOcupado(false);
    }
  }
  const p = plazo(m.fecha_entrega);
  const pausa = m.estado === "pausa";
  const cancelada = m.estado === "cancelada" || m.estado === "eliminada";
  const actual = m.pasos.find((x) => x.estado === "en_curso");
  const siguiente = actual && m.pasos.find((x) => x.posicion > actual.posicion && x.estado === "pendiente");
  const nombreSiguiente = siguiente && (siguiente.posicion === m.etapas ? LISTO : siguiente.nombre);
  const cerrado = terminado(m) || cancelada || !!m.entregado_en;
  const abiertos = m.problemas.filter((x) => !x.resuelto_en);
  const otros = muebles!.filter((x) => x.id !== m.id);

  const avanzar = (saltear: boolean, nota = "", subida: string | null = null) => {
    const posicion = actual!.posicion;
    return hacer(() => api("taller/avanzar", { body: { item_id: m.id, posicion, saltear, nota, foto: subida } }), () => avisar(
      saltear ? `Etapa salteada. Ahora: ${nombreSiguiente}` : siguiente ? `Pasó a: ${nombreSiguiente}` : "Marcado como entregado",
      { ms: 10000, accion: { texto: "Deshacer", hacer: () => { hacer(() => api("taller/deshacer", { body: { item_id: m.id, posicion } }), () => avisar("Cambio deshecho")); } } }));
  };

  return (
    <>
      <title>{`${numeroVenta(m.numero)} · ${m.nombre} · La Unión`}</title>
      <div className="crumb"><Link href="/admin/taller/">Taller</Link><Icono n="right" />{seguimiento ? <Link href={`/admin/ventas/ver/?id=${m.venta_id}`}>Ver la venta {numeroVenta(m.numero)}</Link> : <span>{numeroVenta(m.numero)}</span>}</div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div><h1>{nombreMueble(m)}</h1><p>{[numeroVenta(m.numero), m.cliente, m.localidad].filter(Boolean).join(" · ")}</p></div>
        <span className={`badge ${cerrado ? "ok" : p.tono}`} style={{ fontSize: 13, padding: "5px 10px" }}>{cancelada ? "Cancelada" : cerrado ? "Entregado" : `${p.texto} · ${fecha(m.fecha_entrega)}`}</span>
      </div>
      <div className="stack-sm" style={{ marginBottom: 14 }}>
        {pausa && <div className="alert warn"><Icono n="pause" /><span><b>Venta en pausa.</b> No avances hasta que la reanuden.{m.motivo_estado && ` ${m.motivo_estado}`}</span></div>}
        {cancelada && <div className="alert bad"><Icono n="ban" /><span><b>Venta cancelada.</b> No hay que fabricarla.</span></div>}
        {abiertos.map((x) => (
          <div key={x.id} className="alert bad"><Icono n="alert" /><div className="grow"><b>Problema reportado:</b> {x.texto}<div className="small muted">{x.reportado_por}, {fechaHora(x.reportado_en)}</div></div>
            {puede("taller.resolver") && <button type="button" className="btn btn-sm" disabled={ocupado} onClick={() => hacer(() => api("taller/problema/resolver", { body: { id: x.id } }), () => avisar("Problema resuelto"))}>Ya se resolvió</button>}</div>
        ))}
        {seguimiento && !cancelada && m.pasos.length > 0 && <LinkCliente numero={m.numero} {...seguimiento} />}
      </div>

      <div className="ws-item">
        <div className="stack">
          <section className="card card-pad stack">
            <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
              {m.foto && <img src={media(m.foto)} alt="Foto del mueble" onClick={() => setFoto(m.foto)} style={{ width: 110, height: 136, objectFit: "cover", borderRadius: 12, flex: "none", cursor: "zoom-in" }} />}
              <dl className="specs" style={{ fontSize: 15.5 }}>
                {fila("Medidas", <b>{medidas(m) || (m.descripcion && m.descripcion !== m.nombre ? "Ver la descripción" : "Sin cargar: preguntale al vendedor")}</b>)}
                {fila("Material", m.material)}
                {fila("Color", colorTexto(m))}
                {fila("Extras", m.extras.join(", "))}
                {fila("Código", m.codigo)}
                {fila("Entrega", m.tipo_entrega === "retiro" ? "Retira en el showroom" : "Envío e instalación")}
              </dl>
            </div>
            {m.descripcion && m.descripcion !== m.nombre && <div><span className="label">Descripción</span><p style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{m.descripcion}</p></div>}
            {m.notas_taller && <div className="alert info"><Icono n="info" /><span style={{ whiteSpace: "pre-wrap" }}><b>Notas del vendedor:</b> {m.notas_taller}</span></div>}
            {m.adjuntos.length > 0 && <div><span className="label">Fotos y croquis</span>
              <div className="attach" style={{ marginTop: 6 }}>{m.adjuntos.map((a) => <img key={a} src={media(a)} alt="Adjunto" onClick={() => setFoto(a)} style={{ width: 96, height: 96 }} />)}</div></div>}
          </section>
          {otros.length > 0 && (
            <section className="card card-pad"><span className="label">Otros muebles de esta venta</span>
              <div className="pick" style={{ marginTop: 8 }}>{otros.map((x) => (
                <Link key={x.id} className="btn" style={{ justifyContent: "flex-start", height: "auto", padding: "8px 10px" }} href={`/admin/taller/ver/?id=${x.id}`}>
                  {x.foto && <img className="thumb" src={media(x.foto)} alt="" />}
                  <span className="grow" style={{ textAlign: "left", whiteSpace: "normal" }}><b>{nombreMueble(x)}</b><br /><span className="small muted">{etapaTexto(x)}</span></span>
                </Link>))}</div>
            </section>
          )}
        </div>
        <div className="stack">
          {m.pasos.length ? <Etapas pasos={m.pasos} verFoto={setFoto} /> : <div className="empty card"><Icono n="tool" /><p>Esta venta no tiene seguimiento: no está en el taller.</p></div>}
          {!cerrado && actual && (
            <>
              <div className="ws-action">
                <button type="button" className="btn btn-primary btn-xl btn-block" disabled={pausa || ocupado} onClick={() => setVentana("avanzar")}><Icono n="check" />{siguiente ? `Pasar a: ${nombreSiguiente}` : "Marcar como entregado"}</button>
              </div>
              <div className="row">
                <button type="button" className="btn btn-lg" style={{ flex: "1 0 auto" }} disabled={ocupado} onClick={() => setVentana("problema")}><Icono n="alert" />Reportar un problema</button>
                {siguiente && <button type="button" className="btn btn-lg btn-ghost" style={{ flex: "1 0 auto" }} disabled={pausa || ocupado} onClick={() => setVentana("saltear")}><Icono n="skip" />Saltear etapa</button>}
              </div>
            </>
          )}
        </div>
      </div>

      {ventana === "avanzar" && actual && <Avanzar titulo={enLaUltima(m) ? "¿Ya se entregó?" : `¿Terminó «${actual.nombre}»?`} boton={siguiente ? "Sí, pasar de etapa" : "Sí, se entregó"} ocupado={ocupado}
        alCerrar={() => setVentana(null)} alGuardar={(nota, subida) => avanzar(false, nota, subida)} />}
      {ventana === "saltear" && actual && siguiente && (
        <Modal titulo="Saltear etapa" alCerrar={() => setVentana(null)} pie={<><button type="button" className="btn btn-lg" onClick={() => setVentana(null)}>Cancelar</button>
          <button type="button" className="btn btn-primary btn-lg" disabled={ocupado} onClick={() => avanzar(true)}>Saltear</button></>}>
          <p>¿«{actual.nombre}» no va en este mueble? Queda marcada como salteada y pasa a «{nombreSiguiente}».</p>
        </Modal>
      )}
      {ventana === "problema" && <Problema ocupado={ocupado} alCerrar={() => setVentana(null)}
        alGuardar={(texto) => hacer(() => api("taller/problema", { body: { item_id: m.id, texto } }), () => avisar("Problema reportado"))} />}
      {foto && <Modal titulo="Foto" ancho alCerrar={() => setFoto(null)}><img src={media(foto)} alt="" style={{ width: "100%", borderRadius: 10 }} /></Modal>}
    </>
  );
}

/** "¿Terminó «Armado»?": con una foto del avance y una nota interna, las dos opcionales. */
function Avanzar({ titulo, boton, ocupado, alGuardar, alCerrar }: { titulo: string; boton: string; ocupado: boolean; alGuardar: (nota: string, foto: string | null) => void; alCerrar: () => void }) {
  const avisar = useAviso();
  const [nota, setNota] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  async function elegir(archivo?: File) {
    if (!archivo) return;
    setSubiendo(true);
    try { setFoto(await subir(archivo, undefined, "ventas")); }
    catch (e) { avisar((e as Error).message, { tono: "bad", ms: 6000 }); }
    setSubiendo(false);
  }
  return (
    <Modal titulo={titulo} alCerrar={alCerrar} pie={<><button type="button" className="btn btn-lg" onClick={alCerrar}>Todavía no</button>
      <button type="button" className="btn btn-primary btn-lg" disabled={ocupado || subiendo} onClick={() => alGuardar(nota, foto)}><Icono n="check" />{subiendo ? "Subiendo la foto…" : ocupado ? "Guardando…" : boton}</button></>}>
      <div className="stack">
        <label className="photo-pick">
          {foto ? <><img src={media(foto)} alt="Foto del avance" /><span className="small muted">Tocá para cambiarla</span></>
            : <><Icono n="camera" /><span>{subiendo ? "Subiendo la foto…" : "Sacar una foto del avance (opcional)"}</span><small className="muted" style={{ fontWeight: 500 }}>El cliente la va a ver en su seguimiento.</small></>}
          <input type="file" accept="image/*" capture="environment" hidden disabled={subiendo} onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <label className="field"><span>Nota interna (opcional)</span>
          <textarea className="textarea" rows={2} maxLength={500} value={nota} placeholder="Ej: falta una manija, se coloca en la entrega" onChange={(e) => setNota(e.target.value)} /></label>
      </div>
    </Modal>
  );
}

function Problema({ ocupado, alGuardar, alCerrar }: { ocupado: boolean; alGuardar: (texto: string) => void; alCerrar: () => void }) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal titulo="Reportar un problema" alCerrar={alCerrar} pie={<><button type="button" className="btn btn-lg" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="btn btn-primary btn-lg" disabled={ocupado} onClick={() => (texto.trim() ? alGuardar(texto.trim()) : setError("Contá qué pasó."))}>{ocupado ? "Guardando…" : "Reportar"}</button></>}>
      <div className="stack">
        <div className="chips" role="group" aria-label="Opciones rápidas">
          {PROBLEMAS.map((x) => <button key={x} type="button" className="chip" aria-pressed={texto.startsWith(x)} onClick={() => { setTexto(x); setError(""); }}>{x}</button>)}
        </div>
        <label className="field"><span>Qué pasó</span>
          <textarea className="textarea" rows={3} maxLength={500} value={texto} placeholder="Contá en una línea qué falta o qué está mal" onChange={(e) => { setTexto(e.target.value); setError(""); }} />
          <small>El mueble queda marcado en rojo en el tablero y en la venta.</small></label>
        {error && <p className="small" style={{ color: "var(--bad)" }} role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
