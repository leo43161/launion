"use client";
// El tablero del taller: una tarjeta por mueble en fabricación, lo más urgente arriba y lo pausado al final. Filtros por etapa y por número de venta.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, media } from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import { numeroVenta } from "@/lib/formato";
import { claveEtapa, enEtapa, etapaTexto, FILTRO_TALLER, nombreMueble, plazo, recorridosConMuebles, resumen } from "@/lib/taller";
import type { EtapaRecorrido, MuebleTaller } from "@/lib/tipos";
import { Icono } from "@/components/Icono";
import { useAviso } from "@/components/Avisos";

const MINIMIZADAS = "lu-taller-etapas-min"; // si las etapas quedaron minimizadas, en esta compu o celular
const CADA = 60000; // el tablero se actualiza solo: lo usan varios a la vez

export default function Tablero() {
  const router = useRouter();
  const avisar = useAviso();
  const { puede } = useSesion();
  const permitido = puede("taller.avanzar");
  const [datos, setDatos] = useState<{ etapas: EtapaRecorrido[]; muebles: MuebleTaller[] } | null>(null);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState(""); // "" = todos; "<recorrido>-<etapa>"
  const [numero, setNumero] = useState("");
  const [mini, setMini] = useState(false);

  const cargar = () => api("taller").then((r) => { setDatos(r); setError(""); }, (e: Error) => setError(e.message));
  useEffect(() => {
    if (!permitido) return;
    try { setFiltro(sessionStorage.getItem(FILTRO_TALLER) || ""); setMini(!!localStorage.getItem(MINIMIZADAS)); } catch {}
    cargar();
    const t = setInterval(() => { if (!document.hidden) cargar(); }, CADA);
    const volver = () => { if (!document.hidden) cargar(); };
    document.addEventListener("visibilitychange", volver);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", volver); };
  }, [permitido]);

  if (!permitido) return <div className="empty card"><h2>Tu usuario no puede ver el taller</h2></div>;
  if (!datos) return error
    ? <div className="empty card"><Icono n="alert" /><p>No se pudo cargar el tablero: {error}</p><button className="btn" onClick={() => { setError(""); cargar(); }}>Reintentar</button></div>
    : <p className="muted">Cargando…</p>;

  const { muebles } = datos;
  const recorridos = recorridosConMuebles(datos.etapas, muebles); // un renglón de filtros por cada uno
  const elegir = (f: string) => {
    setFiltro(f);
    try { sessionStorage.setItem(FILTRO_TALLER, f); } catch {}
  };
  const minimizar = (si: boolean) => {
    setMini(si);
    try { if (si) localStorage.setItem(MINIMIZADAS, "1"); else localStorage.removeItem(MINIMIZADAS); } catch {}
  };
  const etapa = recorridos.flat().find((e) => claveEtapa(e) === filtro);
  const buscado = Number(numero.replace(/\D/g, "")) || 0;
  const lista = buscado ? muebles.filter((m) => m.numero === buscado) : etapa ? muebles.filter((m) => enEtapa(m, etapa)) : muebles;

  function abrir(e: FormEvent) {
    e.preventDefault();
    if (lista.length === 1 && buscado) router.push(`/admin/taller/ver/?id=${lista[0].id}`);
    else if (buscado && !lista.length) avisar(`La venta ${numeroVenta(buscado)} no está en fabricación.`, { tono: "bad" });
  }

  return (
    <>
      <title>Taller · La Unión</title>
      <div className="ws-head">
        <div className="spread">
          <div><h1>Taller</h1><p className="muted">{muebles.length} {muebles.length === 1 ? "mueble" : "muebles"} en fabricación · lo más urgente arriba</p></div>
          <div className="ws-filters" style={{ flex: "1 1 280px", maxWidth: 520, alignItems: "center" }}>
            <form className="gsearch" role="search" onSubmit={abrir}><Icono n="search" /><label className="sr" htmlFor="nv">Número de venta</label>
              <input id="nv" type="search" inputMode="numeric" autoComplete="off" placeholder="Número de venta" value={numero} onChange={(e) => setNumero(e.target.value)} /></form>
            <button type="button" className="chip" aria-pressed={!etapa && !buscado} onClick={() => { setNumero(""); elegir(""); }}>Todos<span className="n">{muebles.length}</span></button>
          </div>
        </div>
        {error && <p className="alert warn" role="status"><Icono n="alert" /><span>No se pudo actualizar: {error}</span></p>}
        <div className="ws-etapas">
          {puede("configuracion.editar") && <Link className="btn btn-primary btn-lg" href="/admin/configuracion/etapas/"><Icono n="edit" />Editar Etapas</Link>}
          {!buscado && recorridos.length > 0 && <button type="button" className="btn btn-lg" aria-expanded={!mini} aria-controls="ws-etapas" onClick={() => minimizar(!mini)}><Icono n="up" />{mini ? "Mostrar etapas" : "Minimizar etapas"}</button>}
          {!buscado && mini && etapa && <button type="button" className="chip" aria-pressed="true" title="Ver todas las etapas" onClick={() => elegir("")}>Solo {etapa.corto}<Icono n="x" /></button>}
        </div>
        {!buscado && !mini && (
          <div className="stack-sm" id="ws-etapas">
            {recorridos.map((pasos) => (
              <div key={pasos[0].recorrido_id} className="stack-sm" style={{ gap: 4 }}>
                {recorridos.length > 1 && <span className="label">{pasos[0].recorrido}</span>}
                <div className="ws-filters" role="group" aria-label={`Filtrar por etapa: ${pasos[0].recorrido}`}>
                  {pasos.map((e) => {
                    const k = claveEtapa(e);
                    return <button key={k} type="button" className="chip" title={e.nombre} aria-pressed={filtro === k} onClick={() => elegir(filtro === k ? "" : k)}>{e.corto}<span className="n">{muebles.filter((m) => enEtapa(m, e)).length}</span></button>;
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {lista.length ? <div className="ws-list">{lista.map((m) => <Tarjeta key={m.id} m={m} />)}</div>
        : <div className="empty card"><Icono n={buscado ? "search" : "check"} /><p>{buscado ? `La venta ${numeroVenta(buscado)} no está en fabricación.` : etapa ? "No hay muebles en esta etapa." : "No hay muebles en fabricación."}</p>
          {!muebles.length && <p className="small">Los muebles de las ventas nuevas entran solos. Una venta que ya estaba se suma desde su ficha, con «Activar seguimiento».</p>}</div>}
    </>
  );
}

function Tarjeta({ m }: { m: MuebleTaller }) {
  const p = plazo(m.fecha_entrega);
  const pausa = m.estado === "pausa";
  return (
    <Link className={`ws-card ${m.problema || (p.tono === "bad" && !pausa) ? "late" : ""}`} href={`/admin/taller/ver/?id=${m.id}`} style={pausa ? { opacity: .65 } : undefined}>
      {m.foto ? <img src={media(m.foto)} alt="" loading="lazy" /> : <span style={{ width: 84, borderRadius: 10, background: "var(--surface-2)" }} />}
      <span style={{ display: "grid", gap: 4, alignContent: "start", minWidth: 0 }}>
        <span className="small muted tnum">{numeroVenta(m.numero)} · {m.cliente}</span>
        <span className="t corto" title={m.nombre}>{nombreMueble(m)}</span>
        {resumen(m) && <span className="small muted">{resumen(m)}</span>}
        <span className="stage">{pausa ? "En pausa" : etapaTexto(m)}</span>
        <span className="small" style={{ color: pausa || !p.tono ? "var(--muted)" : `var(--${p.tono})`, fontWeight: p.tono && !pausa ? 700 : undefined }}>{p.texto}</span>
        {m.problema && <span className="small corto" title={m.problema} style={{ color: "var(--bad)", fontWeight: 700 }}>Problema: {m.problema}</span>}
      </span>
    </Link>
  );
}
