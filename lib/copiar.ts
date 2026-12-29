/** Copia un texto. Si el navegador no deja usar el portapapeles (sin https, o bloqueado), prueba con la forma vieja. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(texto); return true; } catch {}
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.style.cssText = "position:fixed;top:0;opacity:0";
  (document.querySelector("dialog[open], .modal") ?? document.body).append(campo); // adentro de la ventana abierta: afuera no toma el foco
  campo.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { campo.remove(); }
}
