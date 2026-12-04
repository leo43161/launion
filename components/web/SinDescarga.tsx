"use client";
// Dificulta bajar las fotos y los videos de la web: corta el menú contextual (clic derecho "Guardar imagen") y el arrastre
// sobre cualquier <img> o <video>. Es solo un freno para el usuario común: el navegador ya bajó el archivo para mostrarlo,
// así que la pestaña Red o las herramientas de desarrollo siguen pudiendo. Lo complementan el CSS de web.css y controlsList del video.
import { useEffect } from "react";

export function SinDescarga() {
  useEffect(() => {
    const esMedia = (t: EventTarget | null) => t instanceof HTMLImageElement || t instanceof HTMLVideoElement;
    const frenar = (e: Event) => { if (esMedia(e.target)) e.preventDefault(); };
    document.addEventListener("contextmenu", frenar);
    document.addEventListener("dragstart", frenar);
    return () => { document.removeEventListener("contextmenu", frenar); document.removeEventListener("dragstart", frenar); };
  }, []);
  return null;
}
