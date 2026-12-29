"use client";
// "Trabajar con IA" de los contratos (components/VentanaIA.tsx). La vista previa es la hoja de verdad, más chica y con datos de ejemplo.
import dynamic from "next/dynamic";
import { DATOS_EJEMPLO, leerDocumentosIA, pedidoDocumentoIA, type DocumentoIA as Doc } from "@/lib/documentos";
import { VentanaIA } from "./VentanaIA";

const EditorDocumento = dynamic(() => import("./EditorDocumento"), { ssr: false, loading: () => <p className="muted">Armando la vista previa…</p> });

export function DocumentoIA({ alGuardar, alCerrar }: { alGuardar: (nuevos: { nombre: string; contenido: string }[]) => Promise<boolean>; alCerrar: () => void }) {
  return (
    <VentanaIA<Doc> instrucciones={pedidoDocumentoIA()} explican="Le explican cómo son los documentos, los datos que se completan solos, las firmas y el logo."
      paso2={{ titulo: "Mandale tu documento", texto: "Pasale el contrato o las condiciones que ya usan: el texto pegado o el archivo. Decile también quién firma, qué datos se piden y si querés el logo o la marca de agua. No le mandes uno con datos de un cliente real." }}
      ejemplo={'{"documentos":[{"nombre":"…","contenido":"…"}]}'} leer={leerDocumentosIA}
      vista={(d) => !d.errores.length && <div className="doc-mini"><EditorDocumento key={d.contenido} contenido={d.contenido} editable={false} valores={DATOS_EJEMPLO} alCambiar={() => {}} /></div>}
      pie="Así queda con datos de ejemplo. Revisá que diga lo mismo que tu documento: la IA se puede equivocar. Después de guardarlo lo podés cambiar cuando quieras."
      guardar={(n) => (n > 1 ? `Guardar los ${n} documentos` : "Guardar documento")}
      alGuardar={(d) => alGuardar(d.map(({ nombre, contenido }) => ({ nombre, contenido })))} alCerrar={alCerrar} />
  );
}
