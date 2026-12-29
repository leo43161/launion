"use client";
// El código de seguimiento, grande, y los botones para que el cliente siga su mueble en la web (/seguimiento/).
// Va arriba de la venta, en la ficha del taller y al terminar de cargar la venta.
import { linkSeguimiento, mensajeSeguimiento } from "@/lib/ventas";
import { copiarTexto } from "@/lib/copiar";
import { useAviso } from "./Avisos";
import { Icono } from "./Icono";
import { Qr } from "./Qr";

/** conQr: para que lo escanee ahí mismo con su celular. */
export function LinkCliente({ numero, codigo, nombre, conQr }: { numero: number; codigo: string; nombre: string; conQr?: boolean }) {
  const avisar = useAviso();
  const link = linkSeguimiento(codigo);
  const copiar = async (texto: string, que: string) => (await copiarTexto(texto))
    ? avisar(`${que} copiado. Pegalo donde quieras mandárselo.`)
    : avisar("No se pudo copiar. Abrilo con «Ver como cliente» y copialo de ahí.", { tono: "bad", ms: 6000 });
  return (
    <section className="seg-cliente" aria-label="Seguimiento del cliente">
      <div className="cod">
        {conQr && <Qr texto={link} titulo={`Código QR del seguimiento ${codigo}`} />}
        <div><span>Código de seguimiento</span><b>{codigo}</b>{conQr && <small>El cliente escanea el QR con su celular y ve su mueble.</small>}</div>
      </div>
      <div className="botones">
        <button type="button" className="btn btn-primary" onClick={() => copiar(mensajeSeguimiento({ numero, codigo, nombre }), "Mensaje")}><Icono n="copy" />Copiar</button>
        <button type="button" className="btn" onClick={() => copiar(link, "Link")}><Icono n="link" />Copiar link</button>
        <a className="btn" href={link} target="_blank" rel="noopener"><Icono n="eye" />Ver como cliente</a>
      </div>
      <p>«Copiar» lleva el mensaje con su nombre, el link y el código. El link le abre su compra directo, sin escribir el código. Ve las etapas y las fotos; no ve precios, notas ni problemas.</p>
    </section>
  );
}
