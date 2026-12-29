// Avisa antes de perder lo que no se guardó: al cerrar o recargar la pestaña, y al tocar un enlace del panel (que no recarga, y por eso el navegador no avisa solo).
// ponytail: el botón Atrás del navegador no lo cubre (Next no deja frenarlo); si hace falta, guardar un borrador en localStorage.
import { useEffect } from "react";

export function useAvisoSalida(cambios: boolean) {
  useEffect(() => {
    if (!cambios) return;
    const cerrar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const enlace = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== location.origin || a.pathname === location.pathname || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!confirm("Hay cambios sin guardar. ¿Salir igual?")) { e.preventDefault(); e.stopPropagation(); }
    };
    addEventListener("beforeunload", cerrar);
    document.addEventListener("click", enlace, true);
    return () => { removeEventListener("beforeunload", cerrar); document.removeEventListener("click", enlace, true); };
  }, [cambios]);
}
