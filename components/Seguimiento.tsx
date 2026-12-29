"use client";
// El seguimiento de una venta es opcional: con él, sus muebles están en el tablero del taller y el cliente ve en la web cómo van. Las ventas
// nuevas lo traen (se puede destildar al cargarlas); las de antes de que existiera el taller, no, y se activa desde la ficha de cada una.
import { useEffect, useState } from "react";
import { api, media } from "@/lib/api";
import { numeroVenta } from "@/lib/formato";
import { LISTO, nombreMueble } from "@/lib/taller";
import type { MuebleDetalle, MuebleOpciones, Venta } from "@/lib/tipos";
import { useAviso } from "./Avisos";
import { Icono } from "./Icono";
import { Modal } from "./Modal";
import { TextoCorto } from "./TextoCorto";

/** Lo que cargó el taller en una venta, que se perdería al quitarle el seguimiento. Lo que se dio por hecho al activarlo no cuenta. */
export function avanceCargado(muebles: MuebleDetalle[]): string[] {
  const pasos = muebles.flatMap((m) => m.pasos);
  const cuenta = (n: number, uno: string, varios: string) => (n ? [`${n} ${n === 1 ? uno : varios}`] : []);
  return [
    ...cuenta(pasos.filter((p) => p.terminado_por).length, "etapa marcada por el taller", "etapas marcadas por el taller"),
    ...cuenta(pasos.reduce((n, p) => n + p.fotos.length, 0), "foto del avance", "fotos del avance"),
    ...cuenta(muebles.reduce((n, m) => n + m.problemas.length, 0), "problema reportado", "problemas reportados"),
  ];
}

/** Arriba de la venta, en el lugar del código del cliente. */
export function SinSeguimiento({ alActivar }: { alActivar: () => void }) {
  return (
    <section className="seg-cliente sin" aria-label="Venta sin seguimiento">
      <div className="cod"><div><span>Sin seguimiento</span><small>Esta venta no está en el tablero del taller y el cliente no puede ver cómo va su mueble.</small></div></div>
      <div className="botones"><button type="button" className="btn btn-primary" onClick={alActivar}><Icono n="tool" />Activar seguimiento</button></div>
    </section>
  );
}

/** Suma una venta al taller. Como puede ser vieja, pregunta en qué etapa está hoy cada mueble. */
export function ActivarSeguimiento({ v, alGuardar, alCerrar }: { v: Venta; alGuardar: () => void; alCerrar: () => void }) {
  const [muebles, setMuebles] = useState<MuebleOpciones[] | null>(null);
  const [en, setEn] = useState<Record<number, number>>({}); // mueble → etapa elegida; sin elegir, la primera
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { api("venta/etapas", { query: { id: String(v.id) } }).then((r) => setMuebles(r.muebles), (e: Error) => setError(e.message)); }, [v.id]);
  async function guardar() {
    setGuardando(true);
    setError("");
    try {
      await api("venta/seguimiento", { body: { id: v.id, activar: true, etapas: Object.entries(en).map(([item, posicion]) => ({ item_id: Number(item), posicion })) } });
      alGuardar();
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }
  return (
    <Modal titulo={`Activar seguimiento · ${numeroVenta(v.numero)}`} alCerrar={alCerrar}
      pie={<><button type="button" className="btn" onClick={alCerrar}>Cancelar</button>
        <button type="button" className="btn btn-primary" disabled={!muebles || guardando} onClick={guardar}>{guardando ? "Activando…" : "Activar seguimiento"}</button></>}>
      <div className="stack">
        <p>{v.items.length === 1 ? "El mueble entra" : "Los muebles entran"} al tablero del taller y el cliente va a poder ver cómo {v.items.length === 1 ? "va" : "van"} con su código. No se le manda nada: el mensaje lo copiás vos.</p>
        {muebles && <>
          <h3>¿En qué etapa está {muebles.length === 1 ? "hoy" : "hoy cada uno"}?</h3>
          <ul className="activar">{muebles.map((m) => (
            <li key={m.id}>
              {m.foto ? <img className="thumb" src={media(m.foto)} alt="" /> : <span className="thumb"><Icono n="image" /></span>}
              <label className="field"><TextoCorto que="el mueble">{nombreMueble(m)}</TextoCorto>
                <select className="select" value={en[m.id] ?? m.etapas[0]?.posicion} onChange={(e) => setEn({ ...en, [m.id]: Number(e.target.value) })}>
                  {m.etapas.map((x, n) => <option key={x.posicion} value={x.posicion}>{n === m.etapas.length - 1 ? `${x.posicion}. ${LISTO}` : `${x.posicion}. ${x.nombre}${n ? "" : " (recién empieza)"}`}</option>)}
                </select></label>
            </li>))}</ul>
          <p className="small muted">Las etapas anteriores quedan como hechas, sin fecha.</p>
        </>}
        {!muebles && !error && <p className="muted">Cargando…</p>}
        {error && <p className="alert bad" role="alert"><Icono n="alert" /><span>{error}</span></p>}
      </div>
    </Modal>
  );
}

/** Saca una venta del taller. Si el taller ya cargó algo, dice qué se borra. */
export function QuitarSeguimiento({ v, muebles, alGuardar, alCerrar }: { v: Venta; muebles: MuebleDetalle[]; alGuardar: () => void; alCerrar: () => void }) {
  const avisar = useAviso();
  const [guardando, setGuardando] = useState(false);
  const pierde = avanceCargado(muebles);
  async function guardar() {
    setGuardando(true);
    try {
      await api("venta/seguimiento", { body: { id: v.id, activar: false, borrar_avance: pierde.length > 0 } });
      alGuardar();
    } catch (e) {
      avisar((e as Error).message, { tono: "bad", ms: 6000 });
      setGuardando(false);
    }
  }
  return (
    <Modal titulo={`Quitar el seguimiento · ${numeroVenta(v.numero)}`} alCerrar={alCerrar}
      pie={<><button type="button" className="btn" onClick={alCerrar}>Volver</button>
        <button type="button" className="btn btn-danger" disabled={guardando} onClick={guardar}>{guardando ? "Quitando…" : pierde.length ? "Quitar y borrar lo cargado" : "Quitar seguimiento"}</button></>}>
      <div className="stack">
        <p>La venta sale del tablero del taller y el link del cliente deja de mostrar su mueble. La venta, los pagos y el historial quedan igual.</p>
        {pierde.length > 0 ? <div className="alert bad"><Icono n="alert" /><div><b>Se borra lo que cargó el taller y no se puede recuperar:</b> {pierde.join(", ")}.</div></div>
          : <p className="small muted">Se puede volver a activar cuando quieras.</p>}
      </div>
    </Modal>
  );
}
