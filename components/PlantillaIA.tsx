"use client";
// "Trabajar con IA" de las plantillas de WhatsApp (components/VentanaIA.tsx).
import { armarMensaje, leerIA, LUGARES, pedidoIA, sirve, type Donde, type Valores } from "@/lib/plantillas";
import { VentanaIA } from "./VentanaIA";

/** usados: los nombres que ya hay, para no repetirlos. alGuardar devuelve si se pudo guardar. */
export function PlantillaIA({ ejemplo, usados, alGuardar, alCerrar }:
  { ejemplo: Valores; usados: string[]; alGuardar: (nuevas: { nombre: string; texto: string }[]) => Promise<boolean>; alCerrar: () => void }) {
  const leer = (pegado: string) => {
    const ocupados = new Set(usados.map((n) => n.trim().toLowerCase()));
    return leerIA(pegado).map((p) => {
      let nombre = p.nombre;
      for (let n = 2; nombre && ocupados.has(nombre.toLowerCase()); n++) nombre = `${p.nombre} ${n}`;
      ocupados.add(nombre.toLowerCase());
      return { ...p, nombre };
    });
  };
  return (
    <VentanaIA instrucciones={pedidoIA()} explican="Le explican cómo son las plantillas y qué datos se completan solos."
      paso2={{ titulo: "Mandale tu mensaje", texto: "Pasale el mensaje que hoy les escribís a tus clientes. Podés mandar varios. No pongas teléfonos ni datos de un cliente real: no hacen falta." }}
      ejemplo={'{"plantillas":[{"nombre":"…","mensaje":"…"}]}'} leer={leer}
      alLado={(p) => <span className="small muted">Sale en: {(Object.keys(LUGARES) as Donde[]).filter((d) => sirve(p.texto, d)).map((d) => LUGARES[d]).join(", ")}</span>}
      vista={(p) => p.texto && <div className="mensaje">{armarMensaje(p.texto, ejemplo)}</div>}
      pie="Así queda con datos de ejemplo. Después de guardarla la podés cambiar cuando quieras."
      guardar={(n) => (n > 1 ? `Guardar las ${n} plantillas` : "Guardar plantilla")}
      alGuardar={(p) => alGuardar(p.map(({ nombre, texto }) => ({ nombre, texto })))} alCerrar={alCerrar} />
  );
}
