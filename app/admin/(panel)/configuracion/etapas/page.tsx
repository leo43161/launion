"use client";
// Etapas del taller: las plantillas con los pasos por los que pasa un mueble, y cuál usa cada tipo de mueble o cada modelo. Se llega desde Configuración y desde Taller.
// Cada plantilla se guarda por su lado. Agregar, sacar o mover etapas vale para las ventas nuevas (api/rutas/etapas.php).
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useAvisoSalida } from "@/lib/salida";
import { api } from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import type { EtapasConfig, PlantillaEtapas } from "@/lib/tipos";
import { Icono } from "@/components/Icono";
import { SelectConFoto, type OpcionFoto } from "@/components/SelectConFoto";
import { useAviso } from "@/components/Avisos";

const nueva = () => String(Math.random()); // clave para React de una fila sin guardar

interface PasoFila { k: string; id?: number; nombre: string; nombre_corto: string; texto_cliente: string }
interface PlantillaFila { k: string; id?: number; nombre: string; descripcion: string; en_fabricacion: number; pasos: PasoFila[]; cambios: boolean }
interface Uso { predeterminada: number; categorias: Record<number, number | null>; productos: EtapasConfig["productos"] }

const aFila = (p: PlantillaEtapas): PlantillaFila => ({
  k: String(p.id), id: p.id, nombre: p.nombre, descripcion: p.descripcion ?? "", en_fabricacion: p.en_fabricacion, cambios: false,
  pasos: p.pasos.map((x) => ({ k: String(x.id), id: x.id, nombre: x.nombre, nombre_corto: x.nombre_corto ?? "", texto_cliente: x.texto_cliente ?? "" })),
});
const aUso = (r: EtapasConfig): Uso => ({
  predeterminada: r.plantillas.find((p) => p.es_predeterminado)?.id ?? r.plantillas[0]?.id ?? 0,
  categorias: Object.fromEntries(r.categorias.map((c) => [c.id, c.plantilla_id])),
  productos: r.productos,
});

export default function EtapasPagina() {
  const { puede } = useSesion();
  const avisar = useAviso();
  const [filas, setFilas] = useState<PlantillaFila[] | null>(null);
  const [categorias, setCategorias] = useState<EtapasConfig["categorias"]>([]);
  const [uso, setUso] = useState<Uso>({ predeterminada: 0, categorias: {}, productos: [] });
  const [modelos, setModelos] = useState<OpcionFoto[]>([]);
  const [usoCambio, setUsoCambio] = useState(false);
  const [guardando, setGuardando] = useState("");
  const [error, setError] = useState("");

  const edita = puede("configuracion.editar");
  useAvisoSalida(usoCambio || !!filas?.some((p) => p.cambios));
  useEffect(() => {
    if (!edita) return;
    api("configuracion/etapas").then((r) => { setFilas(r.plantillas.map(aFila)); setCategorias(r.categorias); setUso(aUso(r)); }, (e: Error) => setError(e.message));
    api("catalogo").then((r) => {
      const tipo = new Map(r.categorias.map((c) => [c.id, c.nombre]));
      setModelos(r.productos.filter((p) => !p.eliminado).map((p) => ({ valor: String(p.id), texto: p.nombre, detalle: p.codigo ?? undefined, foto: p.foto, grupo: tipo.get(p.categoria_id) ?? "" }))
        .sort((a, b) => a.grupo.localeCompare(b.grupo) || a.texto.localeCompare(b.texto)));
    }, () => {}); // sin el catálogo se puede usar todo lo demás
  }, [edita]);

  // Desde Configuración se llega a una plantilla puntual (#plantilla-<id>): baja hasta ella cuando ya cargó
  const cargada = !!filas;
  useEffect(() => { if (cargada && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [cargada]);

  if (!edita) return <div className="empty card"><h2>Solo el administrador puede cambiar las etapas del taller</h2></div>;
  if (error) return <div className="empty card"><h2>{error}</h2></div>;
  if (!filas) return <p className="muted">Cargando…</p>;

  const lista = filas;
  const guardadas = lista.filter((p) => p.id);
  const nombreDe = (id: number | null | undefined) => guardadas.find((p) => p.id === id)?.nombre ?? "";
  const cambiar = (k: string, c: Partial<PlantillaFila>) => setFilas(lista.map((p) => (p.k === k ? { ...p, ...c, cambios: true } : p)));
  const paso = (p: PlantillaFila, i: number, c: Partial<PasoFila>) => cambiar(p.k, { pasos: p.pasos.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const mover = (p: PlantillaFila, i: number, a: number) => {
    const pasos = [...p.pasos];
    pasos.splice(a, 0, ...pasos.splice(i, 1));
    cambiar(p.k, { pasos });
  };

  /** k: la plantilla que se guardó o se quitó. Las otras pueden tener cambios sin guardar, y la elección de cada tipo también. */
  async function enviar(k: string, pedido: () => Promise<EtapasConfig>, listo: string) {
    setGuardando(k);
    try {
      const r = await pedido();
      setFilas([...r.plantillas.map((p) => lista.find((x) => x.id === p.id && x.k !== k && x.cambios) ?? aFila(p)), ...lista.filter((x) => !x.id && x.k !== k)]);
      if (k === "uso" || !usoCambio) { setUso(aUso(r)); setUsoCambio(false); }
      avisar(listo);
    } catch (e) {
      avisar((e as Error).message, { tono: "bad", ms: 6000 });
    }
    setGuardando("");
  }
  const guardar = (p: PlantillaFila) => enviar(p.k, () => api("configuracion/etapas/guardar", { body: { id: p.id, nombre: p.nombre, descripcion: p.descripcion, pasos: p.pasos } }), "Etapas guardadas");
  const quitar = (p: PlantillaFila) => {
    const id = p.id;
    if (!id) return setFilas(lista.filter((x) => x.k !== p.k));
    if (confirm(`¿Quitar la plantilla “${p.nombre}”? Los muebles que la usan pasan a la de su ambiente o a “${nombreDe(uso.predeterminada)}”. Lo que ya está en fabricación termina con sus etapas.`))
      enviar(p.k, () => api("configuracion/etapas/quitar", { body: { id } }), "Plantilla quitada");
  };
  const agregar = () => { // arranca con las etapas de la predeterminada: es más fácil sacar y cambiar que empezar de cero
    const base = lista.find((p) => p.id === uso.predeterminada);
    const k = nueva();
    setFilas([...lista, { k, nombre: "", descripcion: "", en_fabricacion: 0, cambios: true, pasos: (base?.pasos ?? []).map((x) => ({ ...x, k: nueva(), id: undefined })) }]);
    setTimeout(() => document.getElementById(`nombre-${k}`)?.focus(), 50);
  };

  const elegir = (id: number, valor: string) => { setUso({ ...uso, categorias: { ...uso.categorias, [id]: Number(valor) || null } }); setUsoCambio(true); };
  const ponerModelos = (productos: Uso["productos"]) => { setUso({ ...uso, productos }); setUsoCambio(true); };
  const opciones = guardadas.map((p) => <option key={p.k} value={p.id}>{p.nombre}</option>);

  return (
    <>
      <title>Etapas del taller · La Unión</title>
      <div className="crumb"><Link href="/admin/configuracion/">Configuración</Link><Icono n="right" /><span>Etapas del taller</span></div>
      <div className="page-head">
        <div><h1>Etapas del taller</h1><p>Los pasos por los que pasa un mueble hasta la entrega. El taller los va marcando, y el cliente los ve en su seguimiento.</p></div>
        <Link className="btn" href="/admin/taller/"><Icono n="tool" />Ir al taller</Link>
      </div>
      <div className="stack" style={{ maxWidth: 980 }}>
        <p className="alert info"><Icono n="info" /><span>Si corregís un nombre o un texto, cambia también en los muebles que están en fabricación. Si agregás, sacás o movés etapas, vale para las ventas nuevas: lo que ya se está fabricando termina con las etapas que tenía.</span></p>

        {lista.map((p) => (
          <form key={p.k} id={`plantilla-${p.k}`} className="card card-pad stack" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); guardar(p); }}>
            <div className="spread">
              <h2>{p.nombre || "Plantilla nueva"}</h2>
              <span className="row">
                {p.id === uso.predeterminada && <span className="badge info">La general</span>}
                {p.en_fabricacion > 0 && <span className="small muted">{p.en_fabricacion} {p.en_fabricacion === 1 ? "mueble" : "muebles"} en fabricación</span>}
              </span>
            </div>
            <div className="grid-2">
              <label className="field"><span>Nombre de la plantilla</span><input id={`nombre-${p.k}`} className="input" maxLength={80} value={p.nombre} placeholder="Ej: Placares a medida" onChange={(e) => cambiar(p.k, { nombre: e.target.value })} /></label>
              <label className="field"><span>Para qué muebles es (opcional)</span><input className="input" maxLength={240} value={p.descripcion} onChange={(e) => cambiar(p.k, { descripcion: e.target.value })} /></label>
            </div>
            <div className="lineas etapas">
              <div className="ln cab" aria-hidden="true"><span style={{ gridArea: "o" }} /><span style={{ gridArea: "n" }}>Etapa</span><span style={{ gridArea: "c" }}>Nombre corto</span><span style={{ gridArea: "t" }}>Lo que lee el cliente</span></div>
              {p.pasos.map((x, i) => (
                <div className="ln" key={x.k}>
                  <span className="muted tnum" style={{ gridArea: "o", textAlign: "center" }}>{i + 1}</span>
                  <input className="input" style={{ gridArea: "n" }} maxLength={80} aria-label={`Etapa ${i + 1}`} placeholder="Ej: Lustre" value={x.nombre} onChange={(e) => paso(p, i, { nombre: e.target.value })} />
                  <input className="input" style={{ gridArea: "c" }} maxLength={14} aria-label={`Nombre corto de la etapa ${i + 1}`} placeholder="Nombre corto" value={x.nombre_corto} onChange={(e) => paso(p, i, { nombre_corto: e.target.value })} />
                  <input className="input" style={{ gridArea: "t" }} maxLength={240} aria-label={`Lo que lee el cliente en la etapa ${i + 1}`} placeholder="Lo que lee el cliente" value={x.texto_cliente} onChange={(e) => paso(p, i, { texto_cliente: e.target.value })} />
                  <button className="icon-btn" style={{ gridArea: "s" }} type="button" title="Subir" aria-label={`Subir la etapa ${i + 1}`} disabled={i === 0} onClick={() => mover(p, i, i - 1)}><Icono n="up" /></button>
                  <button className="icon-btn baja" style={{ gridArea: "b" }} type="button" title="Bajar" aria-label={`Bajar la etapa ${i + 1}`} disabled={i === p.pasos.length - 1} onClick={() => mover(p, i, i + 1)}><Icono n="up" /></button>
                  <button className="icon-btn" style={{ gridArea: "x" }} type="button" title="Quitar" aria-label={`Quitar la etapa ${i + 1}`} disabled={p.pasos.length <= 2} onClick={() => cambiar(p.k, { pasos: p.pasos.filter((_, j) => j !== i) })}><Icono n="trash" /></button>
                </div>
              ))}
            </div>
            <small className="muted">La última es siempre la entrega: cuando el taller la termina, el mueble queda entregado. El nombre corto es el de los filtros del tablero.</small>
            <div className="spread">
              <span className="row">
                <button type="button" className="btn btn-sm" onClick={() => cambiar(p.k, { pasos: [...p.pasos.slice(0, -1), { k: nueva(), nombre: "", nombre_corto: "", texto_cliente: "" }, ...p.pasos.slice(-1)] })}><Icono n="plus" />Agregar etapa</button>
                {p.id !== uso.predeterminada && <button type="button" className="btn btn-sm btn-danger" disabled={!!guardando} onClick={() => quitar(p)}>Quitar plantilla</button>}
              </span>
              <button className="btn btn-primary" disabled={!!guardando || !p.cambios}><Icono n="check" />{guardando === p.k ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ))}
        <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={agregar}><Icono n="plus" />Nueva plantilla</button>

        <form className="card card-pad stack" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); enviar("uso", () => api("configuracion/etapas/uso", { body: { predeterminada: uso.predeterminada, categorias: Object.entries(uso.categorias).map(([id, plantilla_id]) => ({ id: Number(id), plantilla_id })), productos: uso.productos } }), "Guardado: vale para las ventas nuevas"); }}>
          <div><h2>Qué plantilla usa cada mueble</h2><p className="small muted">Según el tipo de mueble del catálogo, y si hace falta, modelo por modelo. Vale para las ventas nuevas.</p></div>
          <label className="field" style={{ maxWidth: 420 }}><span>La general: para todo lo que no tenga otra, y los muebles a medida</span>
            <select className="select" value={uso.predeterminada} onChange={(e) => { setUso({ ...uso, predeterminada: Number(e.target.value) }); setUsoCambio(true); }}>{opciones}</select></label>
          <div className="etapas-uso">
            {categorias.filter((c) => !c.padre_id).map((a) => {
              const delAmbiente = nombreDe(uso.categorias[a.id] ?? uso.predeterminada);
              const tipos = categorias.filter((c) => c.padre_id === a.id);
              const distintos = tipos.filter((t) => uso.categorias[t.id]);
              return (
                <details key={a.id}>
                  <summary><b>{a.nombre}</b><span className="small muted">{[delAmbiente, ...distintos.map((t) => `${t.nombre}: ${nombreDe(uso.categorias[t.id])}`)].join(" · ")}</span></summary>
                  <div className="stack-sm">
                    <label><span>Todo {a.nombre}</span><select className="select" value={uso.categorias[a.id] ?? ""} onChange={(e) => elegir(a.id, e.target.value)}><option value="">La general ({nombreDe(uso.predeterminada)})</option>{opciones}</select></label>
                    {tipos.map((t) => (
                      <label key={t.id}><span>{t.nombre} <small className="muted">{t.productos} {t.productos === 1 ? "modelo" : "modelos"}</small></span>
                        <select className="select" value={uso.categorias[t.id] ?? ""} onChange={(e) => elegir(t.id, e.target.value)}><option value="">Como {a.nombre} ({delAmbiente})</option>{opciones}</select></label>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
          <div className="etapas-uso stack-sm">
            <div><b>Modelos con otra plantilla</b><p className="small muted">Para un producto puntual que no se fabrica como los demás de su tipo.</p></div>
            {uso.productos.map((x) => (
              <div className="modelo" key={x.id}><span>{x.nombre}</span>
                <select className="select" aria-label={`Plantilla de ${x.nombre}`} value={x.plantilla_id} onChange={(e) => ponerModelos(uso.productos.map((y) => (y.id === x.id ? { ...y, plantilla_id: Number(e.target.value) } : y)))}>{opciones}</select>
                <button className="icon-btn" type="button" title="Quitar" aria-label={`${x.nombre}: volver a la de su tipo`} onClick={() => ponerModelos(uso.productos.filter((y) => y.id !== x.id))}><Icono n="trash" /></button></div>
            ))}
            {modelos.length > 0 && <div style={{ maxWidth: 420 }}><SelectConFoto etiqueta="Agregar un modelo" vacio="Elegir un modelo…" buscar="Buscar: cómoda, placard, código…" valor=""
              opciones={modelos.filter((o) => !uso.productos.some((x) => String(x.id) === o.valor))}
              alCambiar={(v) => { const o = modelos.find((x) => x.valor === v); if (o) ponerModelos([...uso.productos, { id: Number(v), nombre: o.texto, plantilla_id: guardadas.find((p) => p.id !== uso.predeterminada)?.id ?? uso.predeterminada }]); }} /></div>}
          </div>
          <div className="spread"><span /><button className="btn btn-primary" disabled={!!guardando || !usoCambio}><Icono n="check" />{guardando === "uso" ? "Guardando…" : "Guardar"}</button></div>
        </form>
      </div>
    </>
  );
}
