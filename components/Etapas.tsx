"use client";
// Las etapas de un mueble en lista: terminadas con tilde y fecha, y la actual marcada "Ahora". Con detalle (la venta): también quién, a qué hora, la nota y la foto.
import { media } from "@/lib/api";
import { fechaHora } from "@/lib/formato";
import { LISTO } from "@/lib/taller";
import type { PasoMueble } from "@/lib/tipos";
import { Icono } from "./Icono";

const CLASE: Record<PasoMueble["estado"], string> = { terminada: "done", salteada: "skip", en_curso: "cur", pendiente: "" };

export function Etapas({ pasos, detalle = false, verFoto }: { pasos: PasoMueble[]; detalle?: boolean; verFoto: (url: string) => void }) {
  return (
    <ol className="ws-stages">
      {pasos.map((p, n) => (
        <li key={p.id} className={CLASE[p.estado]} aria-current={p.estado === "en_curso" ? "step" : undefined}>
          <span className="dot">{p.estado === "terminada" ? <Icono n="check" /> : p.posicion}</span>
          <span style={{ minWidth: 0 }}>{p.nombre}
            {detalle && p.terminado_en && <span className="small muted" style={{ display: "block", fontWeight: 500 }}>{p.estado === "salteada" && "Salteada · "}{fechaHora(p.terminado_en)}{p.terminado_por && ` · ${p.terminado_por}`}</span>}
            {p.nota && <span className="small" style={{ display: "block", fontWeight: 500 }}>Nota: {p.nota}</span>}
          </span>
          {p.fotos.map((f) => <img key={f} src={media(f)} alt={`Foto: ${p.nombre}`} loading="lazy" onClick={() => verFoto(f)} style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8, cursor: "zoom-in", flex: "none" }} />)}
          {p.estado === "en_curso" ? <span className="when" style={{ color: "var(--gold-ink)", fontWeight: 700 }}>{n === pasos.length - 1 ? LISTO : "Ahora"}</span>
            : !detalle && p.terminado_en && <span className="when" style={{ flex: "none" }}>{p.estado === "salteada" ? "Salteada" : fechaHora(p.terminado_en).split(",")[0]}</span>}
        </li>
      ))}
    </ol>
  );
}
