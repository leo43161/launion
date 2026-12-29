"use client";
// Inicio del Administrador: cómo viene la fábrica sin ir al taller. Cuántas ventas hay en fabricación, atrasadas y listas, el efectivo de la caja,
// lo que requiere atención y las últimas ventas. Cada cosa abre lo suyo. Los demás roles van a su pantalla (inicioDe).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { inicioDe, useSesion } from "@/lib/sesion";
import { ars, fecha, fechaHora, hoyISO, numeroVenta } from "@/lib/formato";
import { requierenAtencion, type Motivo } from "@/lib/inicio";
import { conSeguimiento, FILTRO_TALLER, ventaLista } from "@/lib/taller";
import { FILTROS_VENTAS, situacion } from "@/lib/ventas";
import type { CajaSesion, MuebleTaller, VentaFila } from "@/lib/tipos";
import { Icono, type NombreIcono } from "@/components/Icono";
import { TextoCorto } from "@/components/TextoCorto";

const CADA = 60000; // se actualiza solo, como el tablero: acá aparecen los problemas que reporta el taller
const A_LA_VISTA = 8; // las que se ven de "Requieren atención"; las demás, con un botón
const ULTIMAS = 7;
const ICONO: Record<Motivo["tipo"], NombreIcono> = { atrasada: "calendar", problema: "alert", parado: "tool", saldo: "cash", pausa: "pause" };

/** Deja puesto el filtro de la pantalla que se abre. */
const dejar = (clave: string, valor: string) => { try { sessionStorage.setItem(clave, valor); } catch {} };
const verVentas = (filtro: string, orden: string) => dejar(FILTROS_VENTAS, JSON.stringify({ q: "", filtro, tipo: "", orden }));

export default function Inicio() {
  const router = useRouter();
  const { usuario, puede } = useSesion();
  const admin = puede("*");
  useEffect(() => { if (usuario && !admin) router.replace(inicioDe(usuario)); }, [router, usuario, admin]);
  return usuario && admin ? <Resumen nombre={usuario.nombre.split(" ")[0]} /> : null;
}

function Resumen({ nombre }: { nombre: string }) {
  const [d, setD] = useState<{ ventas: VentaFila[]; muebles: MuebleTaller[]; caja: CajaSesion | null } | null>(null);
  const [error, setError] = useState("");
  const [todas, setTodas] = useState(false);

  const cargar = () => Promise.all([api("ventas"), api("taller"), api("caja")])
    .then(([v, t, c]) => { setD({ ventas: v.ventas, muebles: t.muebles, caja: c.sesion }); setError(""); }, (e: Error) => setError(e.message));
  useEffect(() => {
    cargar();
    const actualizar = () => { if (!document.hidden) cargar(); };
    const t = setInterval(actualizar, CADA);
    document.addEventListener("visibilitychange", actualizar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", actualizar); };
  }, []);

  if (!d) return error
    ? <div className="empty card"><Icono n="alert" /><p>No se pudo cargar el inicio: {error}</p><button className="btn" onClick={() => { setError(""); cargar(); }}>Reintentar</button></div>
    : <p className="muted">Cargando…</p>;

  const { ventas, muebles, caja } = d;
  const abiertas = ventas.filter((v) => v.estado === "activa" && !v.entregado_en);
  const listas = abiertas.filter(ventaLista).length;
  const sin = abiertas.filter((v) => !conSeguimiento(v.items)).length;
  const atrasadas = abiertas.filter((v) => situacion(v).texto === "Atrasada").length;
  const atencion = requierenAtencion(ventas, muebles);
  const mes = hoyISO().slice(0, 7);
  const delMes = ventas.filter((v) => v.estado !== "cancelada" && v.vendido_en.startsWith(mes));

  return (
    <div className="dash">
      <title>Inicio · La Unión</title>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div><h1>Hola, {nombre}</h1><p>{new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p></div>
        <Link className="btn btn-primary" href="/admin/ventas/nueva/"><Icono n="plus" />Nueva venta</Link>
      </div>
      {error && <p className="alert warn" role="status"><Icono n="alert" /><span>No se pudo actualizar: {error}</span></p>}

      <div className="kpis">
        <Link className="kpi" href="/admin/taller/" onClick={() => dejar(FILTRO_TALLER, "")}><span>En fabricación</span><b>{abiertas.length - listas - sin}</b>
          <small>{[`${muebles.length} ${muebles.length === 1 ? "mueble" : "muebles"} en el taller`, sin > 0 && `${sin} ${sin === 1 ? "venta" : "ventas"} sin seguimiento`].filter(Boolean).join(" · ")}</small></Link>
        <Link className={`kpi ${atrasadas ? "bad" : ""}`} href="/admin/ventas/" onClick={() => verVentas("atrasadas", "entrega")}><span>Atrasadas</span><b>{atrasadas}</b><small>pasaron la fecha de entrega</small></Link>
        <Link className={`kpi ${listas ? "ok" : ""}`} href="/admin/ventas/" onClick={() => verVentas("listas", "entrega")}><span>Listas para entregar</span><b>{listas}</b><small>coordinar la entrega o el retiro</small></Link>
        <Link className="kpi" href="/admin/caja/"><span>Caja · {!caja ? "Sin abrir" : caja.cerrada_en ? "Cerrada" : "Abierta"}</span>
          <b>{caja ? ars(caja.cerrada_en ? caja.monto_contado ?? caja.esperado : caja.esperado) : "—"}</b>
          <small>{!caja ? "todavía no se abrió ninguna" : caja.cerrada_en ? `quedó al cerrar, ${fechaHora(caja.cerrada_en)}` : `en efectivo, abierta ${fechaHora(caja.abierta_en)}`}</small></Link>
      </div>

      <div className="dash-2">
        <section className="card">
          <div className="card-head"><h2>Requieren atención</h2>{atencion.length > 0 && <span className="muted small">{atencion.length} {atencion.length === 1 ? "venta" : "ventas"}</span>}</div>
          {!atencion.length ? <div className="empty"><Icono n="check" /><p>Todo al día. No hay ventas atrasadas ni frenadas.</p></div> : (
            <ul className="list">{(todas ? atencion : atencion.slice(0, A_LA_VISTA)).map(({ venta: v, motivos }) => (
              <li key={v.id} className="atencion">
                <TextoCorto que="el cliente" className="cell-title"><Link href={`/admin/ventas/ver/?id=${v.id}`} title="Ver la venta">{numeroVenta(v.numero)}</Link> · <Link href={`/admin/clientes/ver/?id=${v.cliente_id}`} title="Ver la ficha del cliente">{v.cliente}</Link></TextoCorto>
                <ul>{motivos.map((m) => (
                  <li key={m.href + m.tipo} className={m.tipo === "atrasada" || m.tipo === "problema" ? "tone-bad" : "tone-warn"}><Icono n={ICONO[m.tipo]} /><TextoCorto que="el motivo"><Link href={m.href}>{m.texto}</Link></TextoCorto></li>))}</ul>
              </li>))}</ul>
          )}
          {atencion.length > A_LA_VISTA && <div className="card-body"><button type="button" className="btn btn-sm desplegar" aria-expanded={todas} onClick={() => setTodas(!todas)}><Icono n="right" />{todas ? "Ver menos" : `Ver las ${atencion.length} ventas`}</button></div>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Últimas ventas</h2><Link className="btn btn-ghost btn-sm" href="/admin/ventas/" onClick={() => verVentas("todas", "venta")}>Ver todas<Icono n="right" /></Link></div>
          {!ventas.length ? <div className="empty"><Icono n="orders" /><p>Todavía no hay ventas.</p></div> : <>
            <p className="inicio-mes">Vendido en {new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date(mes + "-01T00:00"))}: <b className="tnum">{ars(delMes.reduce((s, v) => s + Number(v.total), 0))}</b> en {delMes.length} {delMes.length === 1 ? "venta" : "ventas"}</p>
            <ul className="list">{ventas.slice(0, ULTIMAS).map((v) => (
              <li key={v.id}><Link className="li" href={`/admin/ventas/ver/?id=${v.id}`}>
                <span className="grow"><TextoCorto que="el cliente" className="cell-title">{numeroVenta(v.numero)} · {v.cliente}</TextoCorto><span className="cell-sub">{fecha(v.vendido_en)} · {v.vendedor}{v.estado === "cancelada" && " · Cancelada"}</span></span>
                <span className={`tnum nowrap ${v.estado === "cancelada" ? "muted" : ""}`}>{ars(v.total)}</span>
              </Link></li>))}</ul>
          </>}
        </section>
      </div>
    </div>
  );
}
