"use client";
// Seguimiento: el cliente ve en qué etapa está su mueble, con el código de su compra: por el link (/seguimiento/?c=<código>) o escrito a mano.
// El mismo contenido que el seguimiento de la demo. Los textos de cada etapa son los "para el cliente" del recorrido del taller.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, media } from "@/lib/api";
import { fecha, fechaHora, hoyISO, medidas, numeroVenta } from "@/lib/formato";
import { LISTO, nombreMueble } from "@/lib/taller";
import type { MuebleWeb, PedidoWeb } from "@/lib/tipos";
import { TELEFONO } from "@/lib/web";
import { BTN, BTN_CERRAR, BTN_ORO_CTA, EYEBROW, I, LINK, Marca, Sprite } from "@/components/web/ui";

const TARJETA = "bg-surface border border-line rounded-lg p-4 sm:p-5";
const ULTIMO = "lu-seguimiento"; // el último código abierto en esta pestaña: si vuelve a entrar, no lo escribe de nuevo
const CADA = 60_000; // con la página abierta, se actualiza sola
const wa = (texto: string) => `https://wa.me/${TELEFONO}?text=${encodeURIComponent(texto)}`;
const recordar = (codigo: string | null) => { try { codigo ? sessionStorage.setItem(ULTIMO, codigo) : sessionStorage.removeItem(ULTIMO); } catch {} };
const recordado = () => { try { return sessionStorage.getItem(ULTIMO) ?? ""; } catch { return ""; } };

const actual = (m: MuebleWeb) => m.pasos.findIndex((p) => p.estado === "en_curso"); // -1: ya pasó por todas (o no tiene)
const hechas = (m: MuebleWeb) => (actual(m) === -1 ? m.pasos.length : actual(m));
const enLaEntrega = (m: MuebleWeb) => m.pasos.length > 0 && hechas(m) >= m.pasos.length - 1;
const enMarcha = (p: PedidoWeb) => !p.entregado_en && p.estado !== "cancelada";

/** El estado de toda la compra, en una palabra y en una frase. */
function situacion(p: PedidoWeb): { texto: string; frase: string; tono: string } {
  const ok = "bg-[color-mix(in_srgb,#1F7A4D_18%,var(--surface))]", dorado = "bg-[color-mix(in_srgb,var(--gold)_22%,var(--surface))]", gris = "bg-surface-2";
  if (p.estado === "cancelada") return { texto: "Cancelado", frase: "Esta compra fue cancelada. Si creés que es un error, escribinos.", tono: gris };
  if (p.entregado_en) return { texto: "Entregado", frase: "Tu pedido ya fue entregado. ¡Que lo disfrutes!", tono: ok };
  if (p.estado === "pausa") return { texto: "En pausa", frase: "Tu pedido está en pausa por el momento. Si tenés dudas, escribinos.", tono: gris };
  if (p.muebles.length && p.muebles.every(enLaEntrega))
    return { texto: LISTO, frase: `¡Tu pedido está listo! ${p.tipo_entrega === "retiro" ? "Ya podés pasar a retirarlo." : "Te escribimos para coordinar la entrega."}`, tono: ok };
  const total = p.muebles.reduce((n, m) => n + m.pasos.length, 0), listas = p.muebles.reduce((n, m) => n + hechas(m), 0);
  return { texto: "En fabricación", tono: dorado, frase: !listas ? "Recibimos tu pedido y ya está en la lista del taller."
    : listas / total > 0.6 ? "Tu pedido está en la recta final." : "Tu pedido está en fabricación." };
}

export default function Seguimiento() {
  const [pedido, setPedido] = useState<PedidoWeb | null>(null);
  const [visto, setVisto] = useState(0); // cuándo se trajo
  const [abriendo, setAbriendo] = useState(true); // mirando si vino con el link
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [codigo, setCodigo] = useState("");

  async function abrir(c: string) {
    setCargando(true);
    setError("");
    try {
      const r = (await api("seguimiento", { body: { codigo: c } })).pedido;
      setPedido(r);
      setVisto(Date.now());
      recordar(r.codigo);
      history.replaceState(null, "", `?c=${r.codigo}`); // se puede recargar o guardar en favoritos
    } catch (e) {
      recordar(null);
      setError((e as Error).message);
    }
    setCargando(false);
    setAbriendo(false);
  }
  useEffect(() => {
    const c = new URLSearchParams(location.search).get("c") || recordado();
    setCodigo(c);
    if (c) abrir(c);
    else setAbriendo(false);
  }, []);

  // Cuando el taller avanza una etapa, se ve sin recargar: cada minuto y al volver a la página
  const abierto = pedido?.codigo;
  useEffect(() => {
    if (!abierto) return;
    const traer = () => { if (!document.hidden) api("seguimiento", { body: { codigo: abierto } }).then((r) => { setPedido(r.pedido); setVisto(Date.now()); }, () => {}); };
    const reloj = setInterval(traer, CADA);
    document.addEventListener("visibilitychange", traer);
    return () => { clearInterval(reloj); document.removeEventListener("visibilitychange", traer); };
  }, [abierto]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    const c = (/[?&]c=(\w+)/.exec(codigo)?.[1] ?? codigo).replace(/[^A-Za-z0-9]/g, ""); // también si pega el link entero
    if (/^LU\d+$/i.test(c)) return setError("Ese es el número de venta. El código de seguimiento son 6 letras y números, y está en la misma ficha.");
    if (c.length !== 6) return setError("El código tiene 6 letras y números. Ejemplo: K7M2Q9.");
    abrir(c);
  }
  function otro() {
    recordar(null);
    history.replaceState(null, "", location.pathname);
    setPedido(null); setCodigo(""); setError("");
    scrollTo(0, 0);
  }

  return (
    <>
      <title>{pedido ? `${numeroVenta(pedido.numero)} · La Unión Muebles` : "Seguí tu mueble · La Unión Muebles"}</title>
      <Sprite />
      <header className="border-b border-line">
        <div className="max-w-[760px] mx-auto px-(--gutter) h-[60px] flex items-center justify-between gap-3">
          <a href="../" className="flex items-center gap-2.5 no-underline text-ink" aria-label="La Unión Muebles, ir a la web">
            <Marca className="h-9 w-auto" />
            <span className="font-display text-[19px] tracking-[.14em] uppercase">La Unión</span>
          </a>
          <a href="../" className={LINK}>Ver muebles</a>
        </div>
      </header>
      <main className="max-w-[760px] mx-auto px-(--gutter) pt-7 pb-14 grid gap-5">
        {abriendo ? <p className="text-muted">Cargando…</p> : pedido ? <Pedido p={pedido} visto={visto} otro={otro} /> : (
          <>
            <div className="grid gap-2">
              <h1 className="text-[clamp(30px,8vw,44px)] leading-[1.08]">Seguí tu mueble</h1>
              <p className="text-muted text-[16px] max-w-[46ch]">Mirá en qué etapa está. Lo actualiza el taller a medida que avanza.</p>
            </div>
            <form className={`${TARJETA} grid gap-4`} onSubmit={enviar} noValidate>
              <label className="grid gap-1.5"><span className="font-semibold text-[15px]">Código de seguimiento</span>
                <input className="w-full min-h-14 rounded-md border border-line bg-bg text-ink px-4 text-[22px] font-semibold tracking-[.14em] uppercase placeholder:text-muted placeholder:opacity-40 focus-visible:outline-2 focus-visible:outline-gold"
                  value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="K7M2Q9" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
                <small className="text-muted text-[13.5px]">Son 6 letras y números. Está en la ficha de tu compra y en el mensaje de WhatsApp.</small></label>
              {error && <p role="alert" className="text-[14.5px] font-semibold text-[color-mix(in_srgb,#C0392B_80%,var(--ink))]">{error}</p>}
              <button className={BTN_ORO_CTA} disabled={cargando}>{cargando ? "Buscando…" : "Ver mi mueble"}</button>
            </form>
            <a className={BTN} target="_blank" rel="noopener" href={wa("Hola! Quiero ver cómo va mi mueble y no encuentro mi código de seguimiento.")}><I n="wa" />No encuentro mi código</a>
          </>
        )}
      </main>
    </>
  );
}

function Pedido({ p, visto, otro }: { p: PedidoWeb; visto: number; otro: () => void }) {
  const [foto, setFoto] = useState<{ url: string; texto: string } | null>(null);
  const s = situacion(p);
  const entrega = p.fecha_entrega < hoyISO() ? "Estamos terminando, te confirmamos el día" : fecha(p.fecha_entrega); // si la fecha prometida ya pasó, no se muestra vencida
  const dato = (etiqueta: string, valor: string) => <div><dt className="text-[13px] text-muted">{etiqueta}</dt><dd className="font-semibold text-[15px]">{valor}</dd></div>;
  return (
    <>
      <div className="grid gap-2">
        <span className={EYEBROW}>Compra {numeroVenta(p.numero)}</span>
        <h1 className="text-[clamp(28px,7.5vw,42px)] leading-[1.08]">Hola {p.cliente}</h1>
        <p className="text-[17px]">{s.frase}</p>
      </div>
      <section className={`${TARJETA} grid gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`rounded-full px-3 py-1 text-[14px] font-bold ${s.tono}`}>{s.texto}</span>
          <Actualizado visto={visto} />
        </div>
        <dl className="grid gap-3 grid-cols-2 sm:grid-cols-3">
          {dato("Pedido hecho", fecha(p.vendido_en))}
          {p.entregado_en ? dato("Entregado", fecha(p.entregado_en)) : enMarcha(p) && dato("Entrega estimada", s.texto === LISTO ? LISTO : entrega)}
          {dato("Entrega", p.tipo_entrega === "retiro" ? "Retirás en el showroom" : "Envío e instalación")}
        </dl>
      </section>
      <h2 className="text-[26px] leading-[1.1] mt-2">{p.muebles.length > 1 ? `Tus ${p.muebles.length} muebles` : "Tu mueble"}</h2>
      {p.muebles.map((m) => <Mueble key={m.id} m={m} p={p} verFoto={(url, texto) => setFoto({ url, texto })} />)}
      <section className={`${TARJETA} grid gap-3`}>
        <div><h2 className="text-[22px]">¿Tenés alguna consulta?</h2><p className="text-muted text-[15px]">Escribinos con tu número de compra y te respondemos.</p></div>
        <div className="grid gap-2.5 sm:flex">
          <a className={BTN} target="_blank" rel="noopener" href={wa(`Hola! Consulto por mi compra ${numeroVenta(p.numero)}.`)}><I n="wa" />Consultar por WhatsApp</a>
          <button type="button" className={BTN} onClick={otro}>Ver otra compra</button>
        </div>
      </section>
      {foto && <EnGrande {...foto} cerrar={() => setFoto(null)} />}
    </>
  );
}

/** "Actualizado recién". Si se quedó sin conexión, dice desde cuándo. */
function Actualizado({ visto }: { visto: number }) {
  const [ahora, setAhora] = useState(visto);
  useEffect(() => { const r = setInterval(() => setAhora(Date.now()), 30_000); return () => clearInterval(r); }, []);
  const minutos = Math.floor((ahora - visto) / 60_000);
  return <span className="flex items-center gap-2 text-[13px] text-muted"><i className={`size-2 rounded-full ${minutos < 2 ? "bg-[#1F7A4D]" : "bg-line"}`} />{minutos < 2 ? "Actualizado recién" : `Actualizado hace ${minutos} minutos`}</span>;
}

/** La foto en toda la pantalla. <dialog>: se cierra con Escape, con la cruz o tocando en cualquier lado. */
function EnGrande({ url, texto, cerrar }: { url: string; texto: string; cerrar: () => void }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { d.current?.showModal(); }, []);
  return (
    <dialog ref={d} onClose={cerrar} onClick={() => d.current?.close()} aria-label={texto} className="m-auto bg-transparent p-0 max-w-[96vw] max-h-[94dvh] backdrop:bg-black/85">
      <img src={media(url)} alt={texto} className="max-w-[96vw] max-h-[94dvh] object-contain rounded-md" />
      <button type="button" aria-label="Cerrar" className={`${BTN_CERRAR} absolute top-2 right-2`}><I n="x" /></button>
    </dialog>
  );
}

function Mueble({ m, p, verFoto }: { m: MuebleWeb; p: PedidoWeb; verFoto: (url: string, texto: string) => void }) {
  const n = actual(m), total = m.pasos.length;
  const ver = (url: string, texto: string, clase: string) => (
    <button type="button" key={url} className={`${clase} cursor-zoom-in overflow-hidden rounded-md bg-surface-2 flex-none`} aria-label={`Ver en grande: ${texto}`} onClick={() => verFoto(url, texto)}>
      <img src={media(url)} alt="" loading="lazy" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /></button>);
  const detalle = [medidas(m), [m.color, m.color_secundario].filter(Boolean).join(" y ")].filter(Boolean).join(" · ");
  return (
    <section className={`${TARJETA} grid gap-4`}>
      <div className="flex gap-4 items-start">
        {m.foto && ver(m.foto, m.nombre, "w-24 h-28")}
        <div className="min-w-0 grid gap-1 flex-1">
          <h3 className="text-[21px] leading-[1.15]">{nombreMueble(m)}</h3>
          {detalle && <p className="text-muted text-[14px]">{detalle}</p>}
          {total > 0 && enMarcha(p) && <>
            <div className="h-2 rounded-full bg-surface-2 overflow-hidden mt-1.5" role="progressbar" aria-label="Avance" aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechas(m)}>
              <span className="block h-full rounded-full bg-gold" style={{ width: `${(hechas(m) / total) * 100}%` }} /></div>
            <p className="text-[14px] text-muted">{n === -1 ? "Entregado" : <>Etapa {n + 1} de {total} · <b className="text-ink">{m.pasos[n].texto || m.pasos[n].nombre}</b></>}</p>
          </>}
        </div>
      </div>
      {total > 0 && p.estado !== "cancelada" && (
        <ol className="grid border-t border-line pt-4">
          {m.pasos.map((x, i) => {
            const lista = x.estado === "terminada", ahora = x.estado === "en_curso" && enMarcha(p);
            const texto = x.texto || x.nombre;
            return (
              <li key={x.id} aria-current={ahora ? "step" : undefined}
                className={`relative flex gap-3 pb-4 last:pb-0 not-last:before:absolute not-last:before:left-[13px] not-last:before:top-7 not-last:before:bottom-0 not-last:before:w-0.5 ${lista ? "not-last:before:bg-gold" : "not-last:before:bg-line"}`}>
                <span className={`size-7 flex-none grid place-items-center rounded-full text-[13px] font-bold [&_svg]:size-4 ${lista ? "bg-gold text-on-gold" : ahora ? "border-2 border-gold text-gold-ink" : "bg-surface-2 text-muted"}`}>{lista ? <I n="check" /> : i + 1}</span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className={ahora ? "font-bold text-[16px]" : lista ? "text-[15.5px]" : "text-[15.5px] text-muted"}>{texto}</p>
                  {(ahora || (lista && x.terminado_en)) && <p className="text-[13px] text-muted">{lista ? fechaHora(x.terminado_en) : p.estado === "pausa" ? "En pausa" : "En curso ahora"}</p>}
                  {x.fotos.length > 0 && <div className="flex flex-wrap gap-2 mt-2">{x.fotos.map((f) => ver(f, `Foto del taller: ${texto}`, "w-40 h-28"))}</div>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
