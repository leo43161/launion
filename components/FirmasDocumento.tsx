"use client";
// Las firmas de un contrato: quién firma y qué datos se le piden a cada uno.
import { useState } from "react";
import { DATOS_FIRMA, FIRMA_CLIENTE, FIRMA_NUESTRA, MAX_FIRMAS, type Firma } from "@/lib/documentos";
import { Icono } from "./Icono";
import { Modal } from "./Modal";

/** actuales: las del documento, si ya tiene; null = todavía no. */
export function FirmasDocumento({ actuales, alPoner, alCerrar }: { actuales: Firma[] | null; alPoner: (f: Firma[]) => void; alCerrar: () => void }) {
  const [firmas, setFirmas] = useState<Firma[]>(actuales?.length ? actuales : [FIRMA_CLIENTE, FIRMA_NUESTRA]);
  const [otro, setOtro] = useState<Record<number, string>>({});
  const cambiar = (i: number, c: Partial<Firma>) => setFirmas(firmas.map((f, j) => (j === i ? { ...f, ...c } : f)));
  const orden = Object.keys(DATOS_FIRMA);
  /** Los conocidos van siempre en el mismo orden; los que escriben, al final. */
  const alternar = (i: number, d: string) => {
    const x = firmas[i].datos.includes(d) ? firmas[i].datos.filter((y) => y !== d) : [...firmas[i].datos, d];
    cambiar(i, { datos: [...orden.filter((k) => x.includes(k)), ...x.filter((k) => !orden.includes(k))] });
  };
  const sumarOtro = (i: number) => {
    const t = (otro[i] ?? "").trim();
    if (t && !firmas[i].datos.includes(t)) alternar(i, t);
    setOtro({ ...otro, [i]: "" });
  };
  const sumar = (f: Firma) => setFirmas([...firmas, f]);
  const lleno = firmas.length >= MAX_FIRMAS;

  return (
    <Modal titulo="Firmas" ancho alCerrar={alCerrar}
      pie={<><button type="button" className="btn" onClick={alCerrar}>Cancelar</button>
        <button type="button" className="btn btn-primary" disabled={!firmas.length} onClick={() => alPoner(firmas.map((f) => ({ ...f, titulo: f.titulo.trim() || "Firma" })))}><Icono n="check" />{actuales ? "Cambiar las firmas" : "Poner las firmas"}</button></>}>
      <div className="stack">
        {actuales && <p className="small muted">Se arman de nuevo: lo que hayas escrito a mano en las firmas se reemplaza.</p>}
        {firmas.map((f, i) => (
          <section key={i} className="firma-conf stack-sm">
            <div className="row" style={{ alignItems: "end" }}>
              <label className="field grow"><span>Quién firma</span><input className="input" maxLength={80} value={f.titulo} placeholder="Ej: Firma del garante" onChange={(e) => cambiar(i, { titulo: e.target.value })} /></label>
              <button type="button" className="icon-btn" title="Quitar" aria-label={`Quitar ${f.titulo || "esta firma"}`} onClick={() => setFirmas(firmas.filter((_, j) => j !== i))}><Icono n="trash" /></button>
            </div>
            <div className="firma-datos" role="group" aria-label={`Datos que se piden en ${f.titulo}`}>
              {[...orden, ...f.datos.filter((d) => !orden.includes(d))].map((d) => (
                <label key={d}><input type="checkbox" checked={f.datos.includes(d)} onChange={() => alternar(i, d)} />{DATOS_FIRMA[d]?.texto ?? d}</label>
              ))}
            </div>
            <div className="row"><input className="input" style={{ maxWidth: 240 }} maxLength={40} aria-label="Otro dato" placeholder="Otro dato: CUIT, vínculo…" value={otro[i] ?? ""} onChange={(e) => setOtro({ ...otro, [i]: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); sumarOtro(i); } }} />
              <button type="button" className="btn btn-sm" disabled={!(otro[i] ?? "").trim()} onClick={() => sumarOtro(i)}><Icono n="plus" />Sumar</button></div>
            <label className="firma-completar"><input type="checkbox" checked={f.completar} onChange={(e) => cambiar(i, { completar: e.target.checked })} />Es el cliente: completar con sus datos al elegir la venta</label>
          </section>
        ))}
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button type="button" className="btn btn-sm" disabled={lleno} onClick={() => sumar(FIRMA_CLIENTE)}><Icono n="plus" />Firma del cliente</button>
          <button type="button" className="btn btn-sm" disabled={lleno} onClick={() => sumar(FIRMA_NUESTRA)}><Icono n="plus" />Firma de La Unión</button>
          <button type="button" className="btn btn-sm" disabled={lleno} onClick={() => sumar({ titulo: "", datos: ["aclaracion", "dni"], completar: false })}><Icono n="plus" />Otra</button>
          {lleno && <span className="small muted">Hasta {MAX_FIRMAS} firmas.</span>}
        </div>
      </div>
    </Modal>
  );
}
