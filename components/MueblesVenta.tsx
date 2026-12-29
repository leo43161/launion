"use client";
// En qué anda cada mueble de una venta en el taller. Tocar uno abre la pestaña Fabricación de la venta en ese mueble.
import Link from "next/link";
import { useState } from "react";
import { etapaTexto, hecho, nombreMueble } from "@/lib/taller";
import { linkFabricacion } from "@/lib/ventas";
import type { MuebleVenta } from "@/lib/tipos";
import { Icono } from "./Icono";
import { TextoCorto } from "./TextoCorto";

/** Lo que alcanza para mostrar un mueble: sirve el de las listas y el de la ficha del taller. */
type Mueble = Pick<MuebleVenta, "id" | "nombre" | "cantidad" | "posicion" | "etapa" | "etapas" | "problema">;

const A_LA_VISTA = 3; // con más, un botón para ver todos

/** La etapa y la barra de avance. href: adónde lleva la etapa. */
export function Avance({ m, entregada, href }: { m: Mueble; entregada?: boolean; href?: string }) {
  const texto = entregada ? "Entregado" : etapaTexto(m);
  return (
    <span className="avance">
      <TextoCorto que={`la etapa de ${m.nombre}`}>{href ? <Link href={href} title="Ver en Fabricación" onClick={(e) => e.stopPropagation()}>{texto}</Link> : texto}</TextoCorto>
      <i aria-hidden="true"><i style={{ width: `${entregada ? 100 : hecho(m) * 100}%` }} /></i>
    </span>
  );
}

/** Los muebles de una venta sin entregar, primero los que menos avanzaron. alTocar: en vez de abrir la venta, avisa cuál se tocó. */
export function MueblesVenta({ venta, muebles, alTocar }: { venta: number; muebles: Mueble[]; alTocar?: (mueble: number) => void }) {
  const [todos, setTodos] = useState(false);
  const orden = [...muebles].sort((a, b) => hecho(a) - hecho(b));
  return (
    <div className="muebles-venta">
      <ul>{(todos ? orden : orden.slice(0, A_LA_VISTA)).map((m) => (
        <li key={m.id}>
          <TextoCorto que="el mueble"><Link href={linkFabricacion(venta, m.id)} title="Ver en Fabricación"
            onClick={(e) => { e.stopPropagation(); if (alTocar) { e.preventDefault(); alTocar(m.id); } }}>{nombreMueble(m)}</Link></TextoCorto>
          <Avance m={m} />
          {m.problema && <span className="problema"><TextoCorto que="el problema">Problema: {m.problema}</TextoCorto></span>}
        </li>
      ))}</ul>
      {orden.length > A_LA_VISTA && <button type="button" className="btn btn-sm desplegar" aria-expanded={todos} onClick={(e) => { e.stopPropagation(); setTodos(!todos); }}>
        <Icono n="right" />{todos ? "Ver menos" : `Ver los ${orden.length} muebles`}</button>}
    </div>
  );
}
