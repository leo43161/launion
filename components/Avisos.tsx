"use client";
// Avisos cortos abajo de la pantalla ("Cambios guardados"). useAviso()(texto, { tono: "bad" }), o con un botón: { accion: { texto: "Deshacer", hacer } }.
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

interface Accion { texto: string; hacer: () => void }
type Avisar = (texto: string, opciones?: { tono?: "bad"; ms?: number; accion?: Accion }) => void;

const Contexto = createContext<Avisar>(() => {});
export const useAviso = () => useContext(Contexto);

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<{ id: number; texto: string; tono: string; accion?: Accion }[]>([]);
  const quitar = (id: number) => setLista((l) => l.filter((a) => a.id !== id));
  const avisar = useCallback<Avisar>((texto, { tono, ms = 3500, accion } = {}) => {
    const id = Math.random();
    // Con un botón ("Deshacer") queda solo el último: el de antes ya no se puede deshacer
    setLista((l) => [...(accion ? l.filter((a) => !a.accion) : l), { id, texto, tono: tono || "", accion }]);
    setTimeout(() => quitar(id), ms);
  }, []);
  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {lista.map((a) => <div key={a.id} className={`toast ${a.tono}`}><span>{a.texto}</span>
          {a.accion && <button type="button" onClick={() => { quitar(a.id); a.accion!.hacer(); }}>{a.accion.texto}</button>}</div>)}
      </div>
    </Contexto.Provider>
  );
}
