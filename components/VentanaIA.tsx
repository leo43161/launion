"use client";
// "Trabajar con IA", en 3 pasos: da las instrucciones para pegar en ChatGPT, Gemini o la IA que usen, y lee el JSON que devuelve.
// Antes de guardar se ve cómo queda. Si algo está mal, el error se copia para pasárselo a la IA. La usan Plantillas y Contratos.
import { useMemo, useState, type ReactNode } from "react";
import { copiarTexto } from "@/lib/copiar";
import { useAviso } from "./Avisos";
import { Icono } from "./Icono";
import { Modal } from "./Modal";

interface Props<T> {
  instrucciones: string;
  explican: string; // "Le explican cómo son las plantillas y…"
  paso2: { titulo: string; texto: string };
  ejemplo: string; // en el campo vacío, la forma del JSON
  leer: (pegado: string) => T[];
  vista: (x: T) => ReactNode;
  alLado?: (x: T) => ReactNode; // al lado del nombre
  pie: string; // debajo de la vista previa
  guardar: (n: number) => string; // el texto del botón
  alGuardar: (x: T[]) => Promise<boolean>; // devuelve si se pudo
  alCerrar: () => void;
}

export function VentanaIA<T extends { nombre: string; errores: string[] }>({ instrucciones, explican, paso2, ejemplo, leer, vista, alLado, pie, guardar, alGuardar, alCerrar }: Props<T>) {
  const avisar = useAviso();
  const [pegado, setPegado] = useState("");
  const [guardando, setGuardando] = useState(false);
  const leidos = useMemo(() => leer(pegado), [pegado]);
  const conErrores = leidos.filter((p) => p.errores.length);
  const sinJson = !!pegado.trim() && !leidos.length;

  const copiar = async (texto: string, listo: string) => (await copiarTexto(texto)) ? avisar(listo) : avisar("No se pudo copiar: abrí «Ver las instrucciones», seleccioná el texto y copialo a mano.", { tono: "bad", ms: 6000 });
  const error = sinJson
    ? "El sistema no encontró el JSON en tu respuesta. Mandame de nuevo solo el bloque de código, completo, con el formato que te pedí."
    : `El sistema no aceptó esto. Corregilo y devolveme el JSON completo:\n${conErrores.map((p) => `- ${p.nombre || "Sin nombre"}: ${p.errores.join(" ")}`).join("\n")}`;

  async function alTocar() {
    setGuardando(true);
    if (await alGuardar(leidos)) alCerrar();
    else setGuardando(false);
  }

  return (
    <Modal titulo="Trabajar con IA" ancho alCerrar={alCerrar}
      pie={<><button type="button" className="btn" onClick={alCerrar}>Cerrar</button>
        <button type="button" className="btn btn-primary" disabled={guardando || !leidos.length || conErrores.length > 0} onClick={alTocar}><Icono n="check" />{guardando ? "Guardando…" : guardar(leidos.length)}</button></>}>
      <div className="stack">
        <section className="stack-sm">
          <h3>1. Copiá las instrucciones y pegalas en tu IA</h3>
          <p className="small muted">Sirve ChatGPT, Gemini, Claude o la que uses. {explican}</p>
          <div><button type="button" className="btn btn-primary" onClick={() => copiar(instrucciones, "Instrucciones copiadas. Pegalas en tu IA.")}><Icono n="copy" />Copiar instrucciones</button></div>
          <details><summary className="small" style={{ cursor: "pointer" }}>Ver las instrucciones</summary>
            <textarea className="textarea" readOnly rows={10} aria-label="Instrucciones para la IA" value={instrucciones} style={{ marginTop: 8, fontSize: 13 }} /></details>
        </section>
        <section className="stack-sm">
          <h3>2. {paso2.titulo}</h3>
          <p className="small muted">{paso2.texto}</p>
        </section>
        <section className="stack-sm">
          <h3>3. Pegá acá lo que te devolvió</h3>
          <label><span className="sr">Respuesta de la IA</span>
            <textarea className="textarea" rows={5} value={pegado} placeholder={ejemplo} spellCheck={false} onChange={(e) => setPegado(e.target.value)} /></label>
          {(sinJson || conErrores.length > 0) && (
            <div className="alert warn" role="alert"><Icono n="alert" />
              <div className="stack-sm">
                {sinJson ? <span>Ahí no está el JSON. Copiá la respuesta completa de la IA, desde la primera llave hasta la última.</span>
                  : <span>Hay algo para corregir. Copiá el error y pegáselo a la IA: te va a devolver el JSON arreglado.</span>}
                <div><button type="button" className="btn btn-sm" onClick={() => copiar(error, "Error copiado. Pegáselo a la IA.")}><Icono n="copy" />Copiar el error para la IA</button></div>
              </div></div>
          )}
        </section>
        {leidos.map((p, i) => (
          <section key={i} className="stack-sm ia-queda">
            <div className="spread"><b>{p.nombre || "Sin nombre"}</b>{!p.errores.length && alLado?.(p)}</div>
            {p.errores.map((e) => <p key={e} className="small" style={{ color: "var(--bad)" }}>{e}</p>)}
            {vista(p)}
          </section>
        ))}
        {leidos.length > 0 && !conErrores.length && <p className="small muted">{pie}</p>}
      </div>
    </Modal>
  );
}
