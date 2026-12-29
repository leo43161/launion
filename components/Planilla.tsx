"use client";
// Un presupuesto como se ve en el Excel de La Unión: mismas columnas, colores y cuentas, y se edita celda por celda.
// Trabaja sobre los mismos datos que el formulario (app/admin/(panel)/presupuestos/editar), que es el que guarda.
// Teclado como en Excel: Enter y las flechas mueven de celda. Se puede pegar un bloque copiado del Excel, o un presupuesto entero.
import { useRef, useState, type ChangeEvent, type ClipboardEvent, type KeyboardEvent } from "react";
import { media } from "@/lib/api";
import { ars, norm, parseDec, parsePesos, pesos } from "@/lib/formato";
import { corteVacio, esPlaca, insumoVacio, leerCantidad, verCantidad, type FilaCorte, type FilaInsumo, type Formulario } from "@/lib/presupuestos";
import { Icono } from "./Icono";

type Columna =
  | { t: string; w: number; lado: "cortes"; k: Exclude<keyof FilaCorte, "k">; lista?: string }
  | { t: string; w: number; lado: "insumos"; k: Exclude<keyof FilaInsumo, "k">; lista?: string };

const COLUMNAS: Columna[] = [
  { t: "ANCHO", w: 54, lado: "cortes", k: "ancho_cm" },
  { t: "ALTO", w: 48, lado: "cortes", k: "alto_cm" },
  { t: "CANT", w: 44, lado: "cortes", k: "cantidad" },
  { t: "CORTE", w: 154, lado: "cortes", k: "pieza" },
  { t: "MATERIAL", w: 112, lado: "cortes", k: "material", lista: "pl-materiales" },
  { t: "CANT", w: 52, lado: "insumos", k: "cantidad" },
  { t: "INSUMO", w: 200, lado: "insumos", k: "insumo", lista: "pl-insumos" },
  { t: "COSTO UNIT", w: 104, lado: "insumos", k: "costo_unitario" },
];
const PORCENTUAL: Columna = { t: "PORC.", w: 54, lado: "insumos", k: "porcentaje" }; // el Excel no la tiene: sale solo si el presupuesto la usa
const FILAS = 13; // las que se ven como mínimo, como en un bloque del Excel
const PRIMERA = 3; // la 1 es el título y la 2, los encabezados

const letra = (c: number) => String.fromCharCode(65 + c);
const malo = (v: number | null) => v != null && !Number.isFinite(v);
const plata = (texto: string) => { const v = parsePesos(texto); return v != null && Number.isFinite(v) ? pesos(v) : texto; };
/** Un Excel en inglés copia "$ 77,000.00": sin esto se leería como 77 pesos. */
const plataPegada = (s: string) => (/^\$?\s*\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, "").replace(".", ",") : s);
const corteEnBlanco = (c?: FilaCorte) => !c || !(c.pieza || c.ancho_cm || c.alto_cm || c.material);

interface Props {
  p: Formulario;
  cambiar: (cambio: Partial<Formulario>) => void;
  conocidos: { insumo: string; costo_unitario: string | number }[]; // el último costo de cada insumo, para completarlo
  materiales: string[];
  totales: number[]; // de cada insumo, con su porcentual
  costo: number;
  precio: number; // contado
  precioLista: number;
  subiendo: string;
  subirFoto: (archivo: File) => void;
}

export function Planilla({ p, cambiar, conocidos, materiales, totales, costo, precio, precioLista, subiendo, subirFoto }: Props) {
  const hoja = useRef<HTMLTableElement>(null);
  const [foco, setFoco] = useState<{ f: number; c: number } | null>(null); // fila y columna de la celda elegida (la fila 0 es la primera de datos)
  const [borrador, setBorrador] = useState<string | null>(null); // lo que se está escribiendo; al salir de la celda se ve con su formato

  const columnas = p.insumos.some((x) => x.porcentaje.trim()) ? [...COLUMNAS, PORCENTUAL] : COLUMNAS;
  const cTotal = columnas.length;
  const anchoMult = cTotal - COLUMNAS.length + 1; // con la columna PORC., la celda del multiplicador ocupa dos: si no, no entra
  const filas = Math.max(FILAS, Math.max(p.cortes.length, p.insumos.length) + 2);
  const fCosto = filas; // después de las filas: costo, precio y precio final (contado, como en el Excel) y los dos de lista, que el Excel no tiene

  /** Como se ve una celda cuando no se está escribiendo en ella. */
  const ver = (col: Columna, f: number): string => {
    if (col.lado === "cortes") {
      const x = p.cortes[f];
      return !x || (col.k === "cantidad" && corteEnBlanco(x)) ? "" : x[col.k];
    }
    const x = p.insumos[f];
    if (!x) return "";
    if (col.k === "cantidad") return verCantidad(x.cantidad, esPlaca(x.insumo));
    return col.k === "costo_unitario" ? plata(x.costo_unitario) : x[col.k];
  };
  const estaMal = (col: Columna, f: number): boolean => {
    if (col.lado === "cortes") return col.k !== "pieza" && col.k !== "material" && malo(parseDec(p.cortes[f]?.[col.k] ?? ""));
    const x = p.insumos[f];
    if (!x || col.k === "insumo") return false;
    return malo(col.k === "costo_unitario" ? parsePesos(x.costo_unitario) : parseDec(x[col.k].replace("%", "")));
  };

  /** Escribe varias celdas juntas (una, o las que se pegan) y agrega las filas que falten. */
  const escribir = (celdas: { col: Columna; f: number; v: string }[], extra: Partial<Formulario> = {}) => {
    const cortes = [...p.cortes];
    const insumos = [...p.insumos];
    for (const { col, f, v } of celdas) {
      if (col.lado === "cortes") {
        while (cortes.length <= f) cortes.push(corteVacio());
        cortes[f] = { ...cortes[f], [col.k]: col.k === "cantidad" && !v.trim() ? "1" : v }; // sin cantidad es una pieza
      } else {
        while (insumos.length <= f) insumos.push(insumoVacio());
        const x = { ...insumos[f], [col.k]: v };
        if (col.k === "cantidad") x.cantidad = leerCantidad(v, esPlaca(x.insumo));
        // Un insumo ya usado trae su último costo si todavía no tiene uno
        const conocido = col.k === "insumo" && !x.costo_unitario.trim() && conocidos.find((y) => norm(y.insumo) === norm(v.trim()));
        if (conocido) x.costo_unitario = pesos(conocido.costo_unitario);
        insumos[f] = x;
      }
    }
    cambiar({ cortes, insumos, ...extra });
  };

  /** Lo copiado del Excel llega separado por tabulaciones. Un presupuesto entero trae además el título, los encabezados y los totales. */
  const pegar = (e: ClipboardEvent, f0: number, c0: number) => {
    const texto = e.clipboardData.getData("text/plain").replace(/\r/g, "").replace(/\n$/, "");
    if (!/[\t\n]/.test(texto)) return; // una celda sola: se pega como siempre
    e.preventDefault();
    const extra: Partial<Formulario> = {};
    const celdas: { col: Columna; f: number; v: string }[] = [];
    let f = f0;
    texto.split("\n").forEach((renglon, i) => {
      const v = renglon.split("\t").map((s) => s.trim());
      const rotulo = v.findIndex((s) => /^(costo|precio)\b/i.test(s)); // COSTO UNIT (encabezados), COSTO, PRECIO y PRECIO FINAL
      if (rotulo >= 0) {
        const final = parsePesos(plataPegada(v[rotulo + 1] ?? ""));
        if (/^precio\s+f/i.test(v[rotulo]) && final) extra[/lista/i.test(v[rotulo]) ? "precio_final_lista" : "precio_final"] = pesos(final);
        return;
      }
      if (i === 0 && c0 === 0 && v[0] && Number.isNaN(parseDec(v[0])) && v.slice(1).every((s) => !s)) { extra.nombre = v[0].replace(/\s+/g, " "); return; }
      v.forEach((s, j) => {
        const col = columnas[c0 + j];
        if (col) celdas.push({ col, f, v: /^\$?\s*-$/.test(s) ? "" : col.k === "costo_unitario" ? plataPegada(s) : s }); // "$ -" es un cero
      });
      f++;
    });
    // Primero los nombres: con ellos se sabe si la cantidad es de una placa
    celdas.sort((a, b) => Number(b.col.k === "insumo") - Number(a.col.k === "insumo"));
    setBorrador(null);
    escribir(celdas, extra);
  };

  const ir = (f: number, c: number) => {
    const el = hoja.current?.querySelector<HTMLInputElement>(`[data-c="${f},${c}"]`);
    el?.focus();
    return !!el;
  };
  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!foco || e.nativeEvent.isComposing) return;
    const { selectionStart: a, selectionEnd: b, value } = e.currentTarget;
    const todo = a === 0 && b === value.length;
    const pasos: Record<string, [number, number]> = { Enter: [e.shiftKey ? -1 : 1, 0], ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const paso = pasos[e.key];
    if (!paso || (e.key === "ArrowLeft" && !todo && a !== 0) || (e.key === "ArrowRight" && !todo && b !== value.length)) return;
    e.preventDefault();
    for (let i = 1; i <= 3; i++) { // en los totales hay huecos: sigue hasta la próxima celda
      const f = foco.f + paso[0] * i;
      if (ir(f, f < 0 ? 0 : foco.c + paso[1] * i)) return; // el título ocupa toda la fila 1
    }
  };
  /** Lo común de todas las celdas: cuál está elegida, qué se está escribiendo y el teclado. */
  const celda = (f: number, c: number, valor: string, alCambiar?: (v: string) => void) => {
    const elegida = foco?.f === f && foco.c === c;
    return {
      "data-c": `${f},${c}`,
      value: elegida && borrador !== null ? borrador : valor,
      readOnly: !alCambiar,
      onFocus: (e: { currentTarget: HTMLInputElement }) => { setFoco({ f, c }); setBorrador(null); e.currentTarget.select(); },
      onBlur: () => setBorrador(null),
      onChange: (e: ChangeEvent<HTMLInputElement>) => { setBorrador(e.target.value); alCambiar?.(e.target.value); },
      onKeyDown: teclas,
      onPaste: (e: ClipboardEvent) => { if (f >= 0 && f < filas) pegar(e, f, c); },
    };
  };

  // Barra de fórmulas: la celda elegida y lo que tiene, o su cuenta
  const enDatos = foco && foco.f >= 0 && foco.f < filas ? foco : null;
  const col = enDatos && columnas[enDatos.c];
  const n = foco ? foco.f + PRIMERA : 0;
  const total = letra(cTotal);
  const formula = !foco ? "" : foco.f === -1 ? p.nombre
    : foco.f === fCosto ? `=SUMA(${total}${PRIMERA}:${total}${PRIMERA + filas - 1})`
    : foco.f === fCosto + 1 ? (foco.c === cTotal ? `=${total}${PRIMERA + fCosto}*${p.multiplicador}` : p.multiplicador)
    : foco.f === fCosto + 2 ? p.precio_final
    : foco.f === fCosto + 3 ? (foco.c === cTotal ? `=${total}${PRIMERA + fCosto}*${p.multiplicador_lista}` : p.multiplicador_lista)
    : foco.f === fCosto + 4 ? p.precio_final_lista
    : col ? (borrador ?? ver(col, foco.f)) : `=H${n}*F${n}${columnas.length > COLUMNAS.length ? `*I${n}` : ""}`;

  const lado = col?.lado ?? (enDatos ? "insumos" : null);
  const insertar = () => {
    if (!enDatos) return;
    const poner = <T,>(filas: T[], vacia: T) => (enDatos.f < filas.length ? [...filas.slice(0, enDatos.f), vacia, ...filas.slice(enDatos.f)] : filas);
    cambiar(lado === "cortes" ? { cortes: poner(p.cortes, corteVacio()) } : { insumos: poner(p.insumos, insumoVacio()) });
  };
  const borrar = () => {
    if (!enDatos) return;
    const sacar = <T,>(filas: T[], vacia: T) => { const x = filas.filter((_, i) => i !== enDatos.f); return x.length ? x : [vacia]; };
    setBorrador(null);
    cambiar(lado === "cortes" ? { cortes: sacar(p.cortes, corteVacio()) } : { insumos: sacar(p.insumos, insumoVacio()) });
  };
  const sinPerderElFoco = (e: { preventDefault: () => void }) => e.preventDefault();

  return (
    <section className="planilla" aria-label="Planilla del presupuesto">
      <div className="pl-barra">
        <b>{foco ? `${foco.f === -1 ? "A" : letra(foco.c)}${foco.f === -1 ? 1 : n}` : ""}</b>
        <span>{formula}</span>
        <button type="button" disabled={!enDatos} onMouseDown={sinPerderElFoco} onClick={insertar}><Icono n="plus" />Insertar fila</button>
        <button type="button" disabled={!enDatos} onMouseDown={sinPerderElFoco} onClick={borrar}><Icono n="trash" />Borrar fila</button>
      </div>
      <div className="pl-visor">
        <table ref={hoja}>
          <colgroup><col style={{ width: 32 }} />{columnas.map((x, i) => <col key={i} style={{ width: x.w }} />)}<col style={{ width: 100 }} /><col /></colgroup>
          <thead><tr><th></th>{[...columnas, null, null].map((_, i) => <th key={i}>{letra(i)}</th>)}</tr></thead>
          <tbody>
            <tr className="tit">
              <th>1</th>
              <td colSpan={cTotal + 1}><input aria-label="Nombre del mueble" placeholder="NOMBRE DEL MUEBLE" {...celda(-1, 0, p.nombre, (v) => cambiar({ nombre: v }))} onPaste={(e) => pegar(e, 0, 0)} /></td>
              <td className="pl-foto" rowSpan={filas + 7}>
                <label title={p.url_foto ? "Cambiar la foto" : undefined}>
                  {p.url_foto ? <img src={media(p.url_foto)} alt="Foto del mueble" /> : <span><Icono n="upload" />Subir una foto</span>}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr" aria-label="Foto del mueble" onChange={(e) => { if (e.target.files?.[0]) subirFoto(e.target.files[0]); e.target.value = ""; }} />
                </label>
                {subiendo && <small role="status">{subiendo}</small>}
                {p.url_foto && <button type="button" onClick={() => cambiar({ url_foto: "" })}>Quitar foto</button>}
              </td>
            </tr>
            <tr className="enc"><th>2</th>{columnas.map((x, i) => <td key={i}>{x.t}</td>)}<td>TOTAL</td></tr>
            {Array.from({ length: filas }, (_, f) => (
              <tr key={f}>
                <th>{f + PRIMERA}</th>
                {columnas.map((x, c) => (
                  <td key={c} className={x.lado === "cortes" ? "cen" : x.k === "costo_unitario" ? "plata" : x.k === "insumo" ? "" : "num"} data-signo={x.k === "costo_unitario" && ver(x, f) ? "$" : undefined}>
                    <input {...celda(f, c, ver(x, f), (v) => escribir([{ col: x, f, v }]))} list={x.lista} aria-label={`${x.t}, fila ${f + PRIMERA}`}
                      aria-invalid={estaMal(x, f) || undefined} inputMode={x.k === "pieza" || x.k === "material" || x.k === "insumo" ? "text" : "decimal"} autoComplete="off" />
                  </td>
                ))}
                <td className="plata" data-signo={totales[f] ? "$" : undefined}><input {...celda(f, cTotal, totales[f] ? pesos(totales[f]) : "")} aria-label={`TOTAL, fila ${f + PRIMERA}`} /></td>
              </tr>
            ))}
            <tr className="pie costo">
              <th>{fCosto + PRIMERA}</th><td colSpan={cTotal - 1} className="nada" /><td>COSTO</td>
              <td className="plata" data-signo="$"><input {...celda(fCosto, cTotal, pesos(costo))} aria-label="COSTO" /></td>
            </tr>
            <tr className="pie precio">
              <th>{fCosto + 1 + PRIMERA}</th><td colSpan={cTotal - 1 - anchoMult} className="nada" />
              <td colSpan={anchoMult} className="nada mult"><label>Contado: costo × <input {...celda(fCosto + 1, cTotal - 2, p.multiplicador, (v) => cambiar({ multiplicador: v }))} aria-label="Multiplicador de contado" aria-invalid={malo(parseDec(p.multiplicador)) || undefined} inputMode="decimal" /></label></td>
              <td>PRECIO</td><td className="plata" data-signo="$"><input {...celda(fCosto + 1, cTotal, pesos(precio))} aria-label="PRECIO" /></td>
            </tr>
            <tr className="pie final">
              <th>{fCosto + 2 + PRIMERA}</th><td colSpan={cTotal - 1} className="nada" /><td>PRECIO FINAL</td>
              <td className="plata" data-signo="$"><input {...celda(fCosto + 2, cTotal, plata(p.precio_final), (v) => cambiar({ precio_final: v }))} aria-label="PRECIO FINAL" placeholder={pesos(precio)} aria-invalid={malo(parsePesos(p.precio_final)) || undefined} inputMode="decimal" /></td>
            </tr>
            <tr className="pie precio lista">
              <th>{fCosto + 3 + PRIMERA}</th><td colSpan={cTotal - 1 - anchoMult} className="nada" />
              <td colSpan={anchoMult} className="nada mult"><label>Lista: costo × <input {...celda(fCosto + 3, cTotal - 2, p.multiplicador_lista, (v) => cambiar({ multiplicador_lista: v }))} aria-label="Multiplicador de lista" aria-invalid={malo(parseDec(p.multiplicador_lista)) || undefined} inputMode="decimal" /></label></td>
              <td>PRECIO LISTA</td><td className="plata" data-signo="$"><input {...celda(fCosto + 3, cTotal, pesos(precioLista))} aria-label="PRECIO LISTA" /></td>
            </tr>
            <tr className="pie final lista">
              <th>{fCosto + 4 + PRIMERA}</th><td colSpan={cTotal - 1} className="nada" /><td>FINAL LISTA</td>
              <td className="plata" data-signo="$"><input {...celda(fCosto + 4, cTotal, plata(p.precio_final_lista), (v) => cambiar({ precio_final_lista: v }))} aria-label="PRECIO FINAL DE LISTA" placeholder={pesos(precioLista)} aria-invalid={malo(parsePesos(p.precio_final_lista)) || undefined} inputMode="decimal" /></td>
            </tr>
          </tbody>
        </table>
        <datalist id="pl-materiales">{materiales.map((m) => <option key={m} value={m} />)}</datalist>
        <datalist id="pl-insumos">{conocidos.map((x) => <option key={x.insumo} value={x.insumo}>{ars(x.costo_unitario)}</option>)}</datalist>
      </div>
    </section>
  );
}
