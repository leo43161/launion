"use client";
// Un texto que puede ser largo adentro de una fila (el nombre de un cliente, los muebles de una venta, un problema): muestra el principio y,
// si no entra, un botón para verlo completo ahí mismo. Así todas las filas de una tabla quedan parejas.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icono } from "./Icono";

/** renglones: los que se ven sin abrirlo. que: qué es, para el lector de pantalla ("los muebles de LU-0040"). */
export function TextoCorto({ children, que, renglones = 2, className = "" }: { children: ReactNode; que: string; renglones?: number; className?: string }) {
  const texto = useRef<HTMLSpanElement>(null);
  const [sobra, setSobra] = useState(false);
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    if (abierto) return; // abierto entra siempre: el botón se queda para cerrarlo
    const el = texto.current!;
    const medir = () => setSobra(el.scrollHeight > el.clientHeight + 1);
    const o = new ResizeObserver(medir); // la primera medida la hace al empezar; después, cuando cambia el ancho
    o.observe(el);
    return () => o.disconnect();
  }, [abierto, children]);
  return (
    <span className="texto-corto">
      <span ref={texto} className={`${className} ${abierto ? "" : "corto"}`} style={{ WebkitLineClamp: renglones }}>{children}</span>
      {sobra && (
        <button type="button" className="ver-mas" aria-expanded={abierto} aria-label={`${abierto ? "Ver menos de" : "Ver completo:"} ${que}`}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAbierto(!abierto); }}>{abierto ? "Ver menos" : "Ver más"}<Icono n="right" /></button>
      )}
    </span>
  );
}
