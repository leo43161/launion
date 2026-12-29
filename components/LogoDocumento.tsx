"use client";
// El logo en un contrato: en la primera hoja, repetido en todas y de fondo, transparente. Cada uno se prende por separado.
import type { ReactNode } from "react";
import { espacios, LUGARES_LOGO, TAMANO_LOGO, type Hoja, type LogoHoja, type LugarLogo } from "@/lib/documentos";

function Marca({ alto, nombre, clase, style }: { alto: number; nombre: boolean; clase: string; style?: React.CSSProperties }) {
  return (
    <div className={`doc-marca ${clase}`} style={{ ["--alto" as string]: `${alto}mm`, ...style }} aria-hidden="true">
      <svg viewBox="0 0 320 460"><use href="#lu-mark" /></svg>{nombre && <b>La Unión<small>Muebles</small></b>}
    </div>
  );
}

/** Los logos puestos en la hoja. Los "fija" se repiten en cada hoja al imprimir (admin.css). */
export function LogosHoja({ hoja }: { hoja: Hoja }) {
  const { primera, todas, fondo } = hoja;
  return (
    <>
      {fondo.si && <Marca alto={fondo.alto} nombre={fondo.nombre} clase={`doc-fondo${fondo.todas ? " fija" : ""}`} style={{ ["--opacidad" as string]: fondo.opacidad / 100 }} />}
      {todas.si && <Marca alto={todas.alto} nombre={todas.nombre} clase={`doc-logo fija ${todas.lugar}`} />}
      {primera.si && <Marca alto={primera.alto} nombre={primera.nombre} clase={`doc-logo ${primera.lugar}`} style={{ top: `${espacios(hoja).y}mm` }} />}
    </>
  );
}

export function PanelLogo({ hoja, alCambiar }: { hoja: Hoja; alCambiar: (h: Hoja) => void }) {
  const poner = <K extends keyof Hoja>(k: K, c: Partial<Hoja[K]>) => alCambiar({ ...hoja, [k]: { ...hoja[k], ...c } });
  const tamano = (k: keyof Hoja) => {
    const [min, max] = TAMANO_LOGO[k];
    return <label><span>Tamaño <b>{(hoja[k].alto / 10).toLocaleString("es-AR")} cm</b></span><input type="range" min={min} max={max} value={hoja[k].alto} onChange={(e) => poner(k, { alto: Number(e.target.value) })} /></label>;
  };
  const nombre = (k: keyof Hoja) => <label className="tilde"><input type="checkbox" checked={hoja[k].nombre} onChange={(e) => poner(k, { nombre: e.target.checked })} />Con el nombre</label>;
  const lugar = (k: "primera" | "todas") => (
    <label><span>Lugar</span><select className="select" value={hoja[k].lugar} onChange={(e) => poner(k, { lugar: e.target.value as LugarLogo } as Partial<LogoHoja>)}>
      {(Object.keys(LUGARES_LOGO) as LugarLogo[]).filter((l) => k === "todas" || l.startsWith("arriba")).map((l) => <option key={l} value={l}>{LUGARES_LOGO[l]}</option>)}</select></label>
  );
  const parte = (k: keyof Hoja, titulo: string, opciones: ReactNode) => (
    <fieldset>
      <legend className="sr">{titulo}</legend>
      <label className="tilde"><input type="checkbox" checked={hoja[k].si} onChange={(e) => poner(k, { si: e.target.checked })} /><b>{titulo}</b></label>
      {hoja[k].si && opciones}
    </fieldset>
  );
  return (
    <div className="doc-panel" id="doc-panel-logo">
      {parte("primera", "En la primera hoja", <>{lugar("primera")}{tamano("primera")}{nombre("primera")}</>)}
      {parte("todas", "En todas las hojas", <>{lugar("todas")}{tamano("todas")}{nombre("todas")}</>)}
      {parte("fondo", "De fondo, transparente", <>
        <label><span>Dónde</span><select className="select" value={hoja.fondo.todas ? "1" : "0"} onChange={(e) => poner("fondo", { todas: e.target.value === "1" })}><option value="1">En todas las hojas</option><option value="0">Solo en la primera</option></select></label>
        {tamano("fondo")}
        <label><span>Transparencia <b>{100 - hoja.fondo.opacidad} %</b></span><input type="range" min={0} max={98} value={100 - hoja.fondo.opacidad} onChange={(e) => poner("fondo", { opacidad: 100 - Number(e.target.value) })} /></label>
        {nombre("fondo")}</>)}
    </div>
  );
}
