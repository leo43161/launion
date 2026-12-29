"use client";
// Un contrato: /admin/contratos/editar/?id=<id>, ?copiar=<id> (uno nuevo a partir de otro) o sin nada (en blanco). &venta=<id> completa los datos
// del cliente con esa venta (no se guardan en el documento) y &pdf=1 abre la impresión al entrar.
// El PDF sale de la impresión del navegador ("Guardar como PDF"): la misma hoja que se ve, con texto que se puede buscar y copiar.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useAvisoSalida } from "@/lib/salida";
import { api } from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import { HOJA_SIN_LOGO, juntar, type ValoresDocumento } from "@/lib/documentos";
import { fecha, hoyISO, numeroVenta } from "@/lib/formato";
import { datosContrato, fechaLarga } from "@/lib/ventas";
import type { VentaFila } from "@/lib/tipos";
import { Icono } from "@/components/Icono";
import { SelectConFoto } from "@/components/SelectConFoto";
import { useAviso } from "@/components/Avisos";

const EditorDocumento = dynamic(() => import("@/components/EditorDocumento"), { ssr: false, loading: () => <p className="muted">Abriendo el editor…</p> }); // pesa: se baja solo acá

const EN_BLANCO = juntar({ ...HOJA_SIN_LOGO, primera: { ...HOJA_SIN_LOGO.primera, si: true } }, ""); // uno nuevo arranca con el logo arriba

export default function Pagina() {
  return <Suspense><Contrato /></Suspense>;
}

function Contrato() {
  const params = useSearchParams();
  const router = useRouter();
  const avisar = useAviso();
  const { puede } = useSesion();
  const edita = puede("configuracion.editar");
  const id = Number(params.get("id")) || null, copiar = Number(params.get("copiar")) || null;
  const [doc, setDoc] = useState<{ clave: string; nombre: string; contenido: string; actualizado: string | null } | null>(null);
  const [error, setError] = useState("");
  const [cambios, setCambios] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const contenido = useRef(""); // lo escrito hasta ahora: no hace falta dibujar la página de nuevo con cada letra
  const recien = useRef<number | null>(null); // el que se acaba de crear acá: ya está en pantalla, no se vuelve a pedir
  const impreso = useRef(false);
  const [listo, setListo] = useState(false);
  const pedida = params.get("venta") ?? "";
  const [venta, setVenta] = useState(pedida);
  const [ventas, setVentas] = useState<VentaFila[]>([]);
  const [datos, setDatos] = useState<{ de: string; valores: ValoresDocumento } | null>(null);
  const valores = useMemo<ValoresDocumento>(() => ({ hoy: fechaLarga(hoyISO()), ...datos?.valores }), [datos]);

  useEffect(() => { api("ventas").then((r) => setVentas(r.ventas.filter((v) => v.estado !== "cancelada")), () => {}); }, []);
  useEffect(() => {
    setDatos(null);
    if (!venta) return;
    let vigente = true; // si elige otra antes de que llegue, esta no cuenta
    api("venta", { query: { id: venta } }).then(({ venta: v }) => { if (vigente) setDatos({ de: `${numeroVenta(v.numero)} ${v.cliente.nombre} ${v.cliente.apellido}`.trim(), valores: datosContrato(v) }); },
      (e: Error) => { if (vigente) { setVenta(""); avisar(`No se pudieron traer los datos de la venta: ${e.message}`, { tono: "bad", ms: 6000 }); } });
    return () => { vigente = false; };
  }, [venta]);
  // Descargar desde la lista: cuando la hoja está armada y, si se pidió con una venta, con sus datos puestos
  useEffect(() => {
    if (!listo || impreso.current || params.get("pdf") !== "1" || (pedida && !datos)) return;
    impreso.current = true;
    document.fonts.ready.then(() => setTimeout(() => print(), 400));
  }, [listo, datos]);

  useEffect(() => {
    if (id && recien.current === id) return;
    setDoc(null);
    setCambios(false);
    setError("");
    const de = id ?? copiar;
    const abrir = (nombre: string, html: string, actualizado: string | null) => { contenido.current = html; setDoc({ clave: `${id}-${copiar}`, nombre, contenido: html, actualizado }); };
    if (!de) return abrir("", EN_BLANCO, null);
    api("documento", { query: { id: String(de) } }).then(({ documento: d }) => {
      abrir(id ? d.nombre : `${d.nombre} (copia)`, d.contenido, id ? d.actualizado_en : null);
      setCambios(!id);
    }, (e: Error) => setError(e.message));
  }, [id, copiar]);

  useAvisoSalida(cambios);

  if (error) return <div className="empty card"><h2>{error}</h2><Link className="btn" href="/admin/contratos/">Volver a contratos</Link></div>;
  if (!edita && !id) return <div className="empty card"><h2>Solo el administrador puede escribir documentos</h2></div>;
  if (!doc) return <p className="muted">Cargando…</p>;

  const titulo = doc.nombre.trim() || "Nuevo documento";

  async function guardar() {
    if (!doc!.nombre.trim()) { document.getElementById("doc-nombre")?.focus(); return avisar("Ponele un nombre al documento.", { tono: "bad" }); }
    setGuardando(true);
    const enviado = contenido.current;
    try {
      const r = await api("documento/guardar", { body: { id: id ?? undefined, nombre: doc!.nombre, contenido: enviado } });
      if (contenido.current === enviado) setCambios(false); // si siguió escribiendo mientras se guardaba, eso falta
      setDoc((d) => d && { ...d, actualizado: hoyISO() });
      if (!id) { recien.current = r.id; router.replace(`/admin/contratos/editar/?id=${r.id}${venta && `&venta=${venta}`}`); }
      avisar("Documento guardado");
    } catch (e) {
      avisar((e as Error).message, { tono: "bad", ms: 6000 });
    }
    setGuardando(false);
  }

  return (
    <>
      <title>{datos ? `${titulo} - ${datos.de}` : titulo}</title>{/* es el nombre que el navegador le propone al archivo */}
      <div className="crumb"><Link href="/admin/contratos/">Contratos y condiciones</Link><Icono n="right" /><span>{titulo}</span></div>
      <div className="page-head">
        <div><h1>{titulo}</h1><p>{doc.actualizado ? `Última modificación: ${fecha(doc.actualizado)}. ` : ""}Para bajarlo, en «Destino» elegí «Guardar como PDF».</p></div>
        <div className="row">
          <button type="button" className="btn" onClick={() => print()}><Icono n="print" />Descargar PDF</button>
          {edita && <button type="button" className="btn btn-primary" disabled={guardando || !cambios} onClick={guardar}><Icono n="check" />{guardando ? "Guardando…" : "Guardar"}</button>}
        </div>
      </div>
      <div className="doc-datos">
        {edita && <label className="field"><span>Nombre del documento</span>
        <input id="doc-nombre" className="input" maxLength={120} value={doc.nombre} placeholder="Ej: Condiciones de venta" onChange={(e) => { setDoc({ ...doc, nombre: e.target.value }); setCambios(true); }} /></label>}
        <div className="field"><span>Completar con los datos de una venta</span>
          <SelectConFoto fotos={false} etiqueta="Venta" vacio="Ninguna: queda el espacio para escribirlos a mano" buscar="Número, cliente o DNI" valor={venta} alCambiar={setVenta}
            opciones={ventas.map((v) => ({ valor: String(v.id), texto: `${numeroVenta(v.numero)} · ${v.cliente}`, detalle: [v.dni && `DNI ${v.dni}`, v.muebles].filter(Boolean).join(" · ") }))} /></div>
      </div>
      <EditorDocumento key={doc.clave} contenido={doc.contenido} editable={edita} valores={valores} alListo={() => setListo(true)} alCambiar={(html) => { contenido.current = html; setCambios(true); }} />
    </>
  );
}
