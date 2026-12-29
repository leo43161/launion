"use client";
// La sección que explica "Trabajar con IA" en la misma pantalla, con el botón que abre la ventana (components/VentanaIA.tsx).
// Se abre con cualquiera de los dos botones o tocando la explicación; al pasar el mouse por ahí, brillan los botones. La explicación se puede ocultar: queda el botón.
// La usan Plantillas y Contratos.
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Icono } from "./Icono";

interface Props {
  clave: string; // para recordar en esta compu si se ocultó la explicación
  titulo: string;
  texto: string; // para qué sirve
  antes: ReactNode; // lo que se le manda a la IA
  despues: ReactNode; // lo que arma, con lo que se completa solo entre <mark>
  completa: string; // cuándo se completa lo marcado
  mandale: string; // el paso 2
  saber: string[];
  alAbrir: () => void;
}

export function SeccionIA({ clave, titulo, texto, antes, despues, completa, mandale, saber, alAbrir }: Props) {
  const guardada = `lu-ia-${clave}-oculta`;
  const [oculta, setOculta] = useState(false);
  useEffect(() => { try { setOculta(!!localStorage.getItem(guardada)); } catch {} }, [guardada]);
  const ocultar = (si: boolean) => {
    setOculta(si);
    try { if (si) localStorage.setItem(guardada, "1"); else localStorage.removeItem(guardada); } catch {}
  };
  // Los botones hacen lo suyo, y seleccionar texto para copiarlo no abre la ventana
  const tocar = (e: MouseEvent) => { if (!(e.target as Element).closest("button") && !getSelection()?.toString()) alAbrir(); };
  const boton = <button type="button" className="btn btn-primary btn-lg" onClick={alAbrir}><Icono n="ia" />Trabajar con IA</button>;
  return (
    <section className="card card-pad stack seccion-ia" aria-label="Trabajar con IA" onClick={tocar}>
      <div className="spread">
        <div className="grow"><h2>{titulo}</h2><p className="muted">{texto}</p></div>
        {boton}
      </div>
      {!oculta && (
        <>
          <div className="ia-ejemplo">
            <div><b className="small muted">Lo que le mandás</b><p>{antes}</p></div>
            <Icono n="right" />
            <div><b className="small muted">Lo que te arma</b><p>{despues}</p></div>
          </div>
          <p className="small muted">{completa}</p>
          <ol className="ia-pasos">
            <li><b>Copiá las instrucciones</b><span>Tocá «Trabajar con IA» y después «Copiar instrucciones». Pegalas en ChatGPT, Gemini, Claude o la IA que uses.</span></li>
            <li><b>{mandale}</b><span>Escribíselo a la IA en la misma conversación. Te contesta con un texto en código: es normal, el sistema lo entiende.</span></li>
            <li><b>Pegá la respuesta y guardá</b><span>Copiá la respuesta entera y pegala en la ventana. Antes de guardar ves cómo queda.</span></li>
          </ol>
          <ul className="ia-saber small">{saber.map((x) => <li key={x}><Icono n="check" />{x}</li>)}</ul>
        </>
      )}
      <div className="spread ia-final">
        {!oculta && boton}
        <button type="button" className="btn btn-sm btn-ghost" aria-expanded={!oculta} onClick={() => ocultar(!oculta)}>{oculta ? "Ver cómo se usa" : "Ocultar la explicación"}</button>
      </div>
    </section>
  );
}
