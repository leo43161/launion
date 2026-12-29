"use client";
// Contratos y condiciones: la lista. Se escriben en /admin/contratos/editar/ y se bajan en PDF.
// Con ?venta=<id> (el botón "Contrato" de una venta), se abren y se bajan con los datos de esa venta.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import { fecha, numeroVenta } from "@/lib/formato";
import type { DocumentoFila } from "@/lib/tipos";
import { DocumentoIA } from "@/components/DocumentoIA";
import { Icono } from "@/components/Icono";
import { SeccionIA } from "@/components/SeccionIA";
import { TextoCorto } from "@/components/TextoCorto";
import { useAviso } from "@/components/Avisos";

export default function Pagina() {
  return <Suspense><Contratos /></Suspense>;
}

function Contratos() {
  const router = useRouter();
  const venta = useSearchParams().get("venta");
  const [de, setDe] = useState(""); // "LU-0023 · Rubén Aráoz"
  const [ia, setIa] = useState(false);
  const avisar = useAviso();
  const { puede } = useSesion();
  const edita = puede("configuracion.editar");
  const permitido = edita || puede("ventas.crear");
  const [lista, setLista] = useState<DocumentoFila[] | null>(null);
  const [error, setError] = useState("");
  const cargar = () => api("documentos").then((r) => { setLista(r.documentos); setError(""); }, (e: Error) => setError(e.message));
  useEffect(() => { if (permitido) cargar(); }, [permitido]);
  useEffect(() => { if (venta && permitido) api("venta", { query: { id: venta } }).then(({ venta: v }) => setDe(`${numeroVenta(v.numero)} · ${v.cliente.nombre} ${v.cliente.apellido}`), () => {}); }, [venta, permitido]);
  const con = venta ? `&venta=${venta}` : "";
  const nuevo = `/admin/contratos/editar/${venta ? `?venta=${venta}` : ""}`;

  if (!permitido) return <div className="empty card"><h2>Tu usuario no puede ver los contratos</h2></div>;

  const estado = async (d: DocumentoFila, eliminado: 0 | 1) => {
    try {
      await api("documento/estado", { body: { id: d.id, eliminado } });
      if (eliminado) avisar(`“${d.nombre}” eliminado`, { ms: 8000, accion: { texto: "Deshacer", hacer: () => estado(d, 0) } });
      cargar();
    } catch (e) {
      avisar((e as Error).message, { tono: "bad", ms: 6000 });
    }
  };

  /** Los que armó la IA. Con uno solo, se abre para revisarlo. */
  const guardarIA = async (nuevos: { nombre: string; contenido: string }[]) => {
    try {
      const ids: number[] = [];
      for (const d of nuevos) ids.push((await api("documento/guardar", { body: d })).id);
      if (ids.length === 1) router.push(`/admin/contratos/editar/?id=${ids[0]}`); else cargar();
      avisar(ids.length === 1 ? "Documento guardado. Revisalo antes de usarlo." : `${ids.length} documentos guardados. Revisalos antes de usarlos.`);
      return true;
    } catch (e) {
      avisar((e as Error).message, { tono: "bad", ms: 6000 });
      return false;
    }
  };

  // Arriba de la lista; si se entra desde una venta es para bajar uno, y va abajo
  const explicaIA = edita && (
    <div style={{ margin: venta ? "16px 0 0" : "0 0 16px" }}>
      <SeccionIA clave="contratos" titulo="Armá tus contratos con IA" alAbrir={() => setIa(true)}
      texto="Si ya tenés el contrato en Word, en PDF o escrito en un mensaje, la IA te lo pasa al sistema: ordena los títulos y las cláusulas, y deja listos los lugares para los datos del cliente, las firmas y el logo."
      antes={<>El señor ____________, DNI ____________, compra a La Unión Muebles ____________ por un total de $ ____________</>}
      despues={<>El señor <mark>Nombre del cliente</mark>, DNI <mark>DNI</mark>, compra a La Unión Muebles <mark>Muebles</mark> por un total de <mark>Total</mark></>}
      completa="Lo marcado se completa solo cuando abrís el contrato desde una venta. Sin venta, queda el renglón para escribirlo a mano."
      mandale="Mandale tu contrato, pegado o como archivo" saber={["No hay que conectar nada: usás la IA que ya tengas, en la compu o en el celular.", "No le mandes datos de un cliente real: no hacen falta.", "Si algo viene mal, la ventana te dice qué es y te da el texto para que la IA lo corrija.", "La IA se puede equivocar: antes de usarlo, revisá que diga lo mismo que el tuyo."]} />
    </div>
  );

  return (
    <>
      <title>Contratos y condiciones · La Unión</title>
      <div className="page-head">
        <div><h1>Contratos y condiciones</h1><p>Los documentos que le pasás al cliente. {edita ? "Escribilos acá, o pegalos desde Word, y bajalos en PDF." : "Abrí uno y bajalo en PDF."}</p></div>
        {edita && <Link className="btn btn-primary" href={nuevo}><Icono n="plus" />Nuevo documento</Link>}
      </div>
      {de && <div className="alert info"><Icono n="info" /><div>Se completan con los datos de <Link href={`/admin/ventas/ver/?id=${venta}`}><b>{de}</b></Link>.</div></div>}
      {!venta && explicaIA}
      <div className="card">
        {error ? <div className="empty"><Icono n="alert" /><p>No se pudieron cargar los documentos: {error}</p><button className="btn" onClick={cargar}>Reintentar</button></div>
        : !lista ? <div className="empty"><p>Cargando…</p></div>
        : !lista.length ? <div className="empty"><Icono n="doc" /><p>Todavía no hay documentos.</p>{edita && <Link className="btn btn-primary" href={nuevo}><Icono n="plus" />Escribir el primero</Link>}</div>
        : (
          <div className="table-wrap"><table className="table cards">
            <thead><tr><th>Documento</th><th>Última modificación</th><th /></tr></thead>
            <tbody>{lista.map((d) => {
              const href = `/admin/contratos/editar/?id=${d.id}${con}`;
              return (
                <tr key={d.id} className="click" onClick={() => router.push(href)}>
                  <td className="full"><Link className="cell-title" href={href} onClick={(e) => e.stopPropagation()} style={{ textDecoration: "none" }}><TextoCorto que="el nombre del documento">{d.nombre}</TextoCorto></Link></td>
                  <td className="full"><span className="small muted">{fecha(d.actualizado_en)}{d.actualizado_por && ` · ${d.actualizado_por}`}</span></td>
                  <td className="full"><span className="row acciones" onClick={(e) => e.stopPropagation()}>
                    <Link className="btn btn-sm" href={`${href}&pdf=1`}><Icono n="print" />Descargar PDF</Link>
                    {edita && <Link className="btn btn-sm" href={`/admin/contratos/editar/?copiar=${d.id}${con}`}><Icono n="copy" />Duplicar</Link>}
                    {edita && <button type="button" className="icon-btn" title="Eliminar" aria-label={`Eliminar ${d.nombre}`} onClick={() => estado(d, 1)}><Icono n="trash" /></button>}
                  </span></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
      {venta && explicaIA}
      {ia && <DocumentoIA alGuardar={guardarIA} alCerrar={() => setIa(false)} />}
    </>
  );
}
