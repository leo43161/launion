"use client";
// Nueva venta en 5 pasos, como la ficha en papel: vendedor y cliente, datos comerciales (solo si compra para un negocio),
// muebles, entrega y plan de pago, y revisar. El borrador queda en la pestaña (sessionStorage) hasta guardar.
// Solo los campos de la ficha que están en la base: sin lugar de venta, cónyuge, mapa ni "entregó".
// Cada mueble sale de un presupuesto: uno ya hecho ("Agregar de Presupuestos") o uno nuevo, que se arma en el editor de presupuestos
// (?venta=1) y vuelve acá con ?presupuesto=<id>.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { api, media, subir } from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import { ars, dec, fecha, hoyISO, montoDescuento, norm, numeroVenta, parseDec, parsePesos, pesos, precioPresupuesto, telefonoLindo } from "@/lib/formato";
import { ESTADO_CIVIL, FRECUENCIA, direccionTexto, textoCuotas } from "@/lib/ventas";
import type { Bit, Cliente, ClienteFila, Frecuencia, Monto, OpcionesVenta, PagoGuardar, PresupuestoFila, Respuestas, TipoEntrega, Venta, VentaEditar, VentaGuardar } from "@/lib/tipos";
import { CamposCliente, CamposComercio, aClienteForm, clave, clientePedido, clienteVacio, faltanCliente, faltanComercio, type ClienteForm, type Dir } from "@/components/FormCliente";
import { Icono } from "@/components/Icono";
import { LinkCliente } from "@/components/LinkCliente";
import { Modal } from "@/components/Modal";
import { useAviso } from "@/components/Avisos";

const BORRADOR = "lu-venta-borrador";

/** El formulario guarda todo como texto, como lo escribe la persona. Se convierte al calcular y al guardar. Los datos del cliente, en ClienteForm. */
interface Item { k: string; id?: number; presupuesto_id: number | null; producto_id: number | null; codigo: string; nombre: string; descripcion: string; cantidad: string; precio: string; notas_taller: string; adjuntos: string[]; foto: string | null; precio_contado?: number; precio_lista?: number; es_lista: boolean }
interface Pago { k: string; medio_pago_id: string; monto: string; cuenta_bancaria_id: string; posnet_plan_id: string }
interface Form extends ClienteForm {
  paso: Paso;
  vendedor_id: string;
  cliente_id: number | null;
  anteriores: { id: number; numero: number }[]; // ventas anteriores del cliente elegido
  items: Item[];
  fecha_entrega: string; tipo_entrega: TipoEntrega; entrega_a: "particular" | "comercial"; descuento_pct: string; descuento: string; notas: string;
  seguimiento: boolean; // si entra al taller. Solo al cargarla: después se cambia desde la venta
  pagos: Pago[];
  financia: boolean;
  credito: { cuotas: string; monto_cuota: string; recargo_pct: string; frecuencia_cuotas: Frecuencia | ""; fecha_primer_vencimiento: string; referencia: string };
  cobradoPrevio: number; // al editar: lo ya cobrado sin la financiación (anticipos). En alta, 0.
}

type Paso = "cliente" | "comercio" | "muebles" | "pago" | "revisar";
const PASOS: Record<Paso, string> = { cliente: "Vendedor y cliente", comercio: "Datos comerciales", muebles: "Muebles", pago: "Entrega y pago", revisar: "Revisar y guardar" };
const pasosDe = (f: Form): Paso[] => (["cliente", "comercio", "muebles", "pago", "revisar"] as Paso[]).filter((p) => p !== "comercio" || f.tipo === "negocio");

const masDias = (dias: number) => new Date(new Date(hoyISO() + "T00:00").getTime() + dias * 864e5).toISOString().slice(0, 10);
function nuevo(op: OpcionesVenta, empleado: number | null): Form {
  return {
    paso: "cliente", vendedor_id: empleado ? String(empleado) : "", cliente_id: null, anteriores: [],
    ...clienteVacio(op),
    items: [], fecha_entrega: masDias(21), tipo_entrega: "envio", entrega_a: "particular", descuento_pct: "", descuento: "", notas: "", seguimiento: true,
    pagos: [pagoVacio(op)], financia: false,
    credito: { cuotas: "", monto_cuota: "", recargo_pct: "", frecuencia_cuotas: "", fecha_primer_vencimiento: "", referencia: "" },
    cobradoPrevio: 0,
  };
}
const pagoVacio = (op: OpcionesVenta): Pago => ({ k: clave(), medio_pago_id: String(op.medios.find((m) => m.tipo === "efectivo")?.id ?? op.medios[0]?.id ?? ""), monto: "", cuenta_bancaria_id: String(op.cuentas[0]?.id ?? ""), posnet_plan_id: "" });

/** El precio de contado de un presupuesto: el final o, si no tiene, costo × multiplicador. */
const precioDe = (p: { precio_final: Monto | null; costo: Monto; multiplicador: Monto }) => Number(p.precio_final) || precioPresupuesto(p.costo, p.multiplicador);
/** El precio de lista: el final de lista o, si no tiene, costo × multiplicador de lista. */
const precioListaDe = (p: { precio_final_lista: Monto | null; costo: Monto; multiplicador_lista: Monto }) => Number(p.precio_final_lista) || precioPresupuesto(p.costo, p.multiplicador_lista);
/** El mueble que sale de un presupuesto: su nombre, su foto (o la del modelo), el código del modelo y su precio.
 *  Arranca con el precio de contado; el vendedor puede pasar a lista en la ventana del mueble. Guarda los dos para esos botones.
 *  La descripción arranca con el nombre (las notas del presupuesto son internas: en los del Excel dicen de qué hoja vinieron). */
async function desdePresupuesto(id: number): Promise<Item> {
  const { presupuesto: p } = await api("presupuesto", { query: { id: String(id) } });
  return { k: clave(), presupuesto_id: p.id, producto_id: p.producto_id, codigo: p.codigo || `P-${p.id}`, nombre: p.nombre, descripcion: p.nombre, // sin modelo vinculado no hay código (los del Excel): va el número del presupuesto
    cantidad: "1", precio: pesos(precioDe(p)), notas_taller: "", adjuntos: [], foto: p.foto, precio_contado: precioDe(p), precio_lista: precioListaDe(p), es_lista: false };
}

/** Un cliente de la agenda en el paso 1. comercio: el que ya estaba cargado, si el cliente no tiene uno. */
const delCliente = (x: Cliente, anteriores: Form["anteriores"], comercio: Form["comercio"]): Partial<Form> => ({ cliente_id: x.id, anteriores, ...aClienteForm(x, comercio) });

/** Una venta ya creada, para editarla: carga el cliente, los muebles, la entrega y la financiación. Los anticipos (efectivo/tarjeta) se corrigen en Pagos. */
function deVenta(v: Venta, op: OpcionesVenta): Form {
  const base = nuevo(op, null);
  const credito = v.cobros.find((c) => c.medio_tipo === "credito_casa" && !c.anulado_en); // la financiación en cuotas (editable acá)
  const anticipos = v.cobros.filter((c) => !c.anulado_en && (c.concepto === "sena" || c.concepto === "anticipo" || c.concepto === "pago_total")); // lo editable como anticipo
  return {
    ...base,
    paso: "cliente",
    vendedor_id: String(v.vendedor_id),
    cliente_id: v.cliente_id,
    ...aClienteForm(v.cliente, base.comercio),
    items: v.items.map((it) => ({ k: clave(), id: it.id, presupuesto_id: it.presupuesto_id, producto_id: it.producto_id, codigo: it.codigo ?? "", nombre: it.nombre,
      descripcion: it.descripcion ?? "", cantidad: String(it.cantidad), precio: pesos(Number(it.precio_unitario)), es_lista: it.precio_lista === 1, notas_taller: it.notas_taller ?? "", adjuntos: it.adjuntos, foto: it.url_foto })),
    fecha_entrega: v.fecha_entrega.slice(0, 10),
    tipo_entrega: v.tipo_entrega,
    entrega_a: v.direccion_entrega?.tipo === "comercial" ? "comercial" : "particular",
    descuento_pct: Number(v.descuento_pct) ? dec(Number(v.descuento_pct)) : "",
    descuento: Number(v.descuento) ? pesos(Number(v.descuento)) : "",
    notas: v.notas ?? "",
    pagos: anticipos.map((c) => ({ k: clave(), medio_pago_id: String(c.medio_pago_id), monto: pesos(Number(c.monto)), cuenta_bancaria_id: c.cuenta_bancaria_id ? String(c.cuenta_bancaria_id) : "", posnet_plan_id: c.posnet_plan_id ? String(c.posnet_plan_id) : "" })),
    financia: !!credito,
    credito: credito ? {
      cuotas: String(credito.cuotas ?? ""),
      monto_cuota: credito.monto_cuota != null ? pesos(Number(credito.monto_cuota)) : "",
      recargo_pct: Number(credito.recargo_pct) ? dec(Number(credito.recargo_pct)) : "",
      frecuencia_cuotas: credito.frecuencia_cuotas ?? "",
      fecha_primer_vencimiento: credito.fecha_primer_vencimiento?.slice(0, 10) ?? "",
      referencia: credito.referencia ?? "",
    } : base.credito,
    // Lo ya cobrado que NO se edita acá: pagado − financiación − anticipos (los anticipos ahora están en pagos). Son los pagos del saldo hechos en Pagos.
    cobradoPrevio: Math.round((Number(v.pagado) - Number(v.financiado) - anticipos.reduce((s, c) => s + Number(c.monto), 0)) * 100) / 100,
  };
}

/** Plata escrita ("150.000") → número; vacío o mal escrito = 0. */
const plata = (s: string) => { const v = parsePesos(s); return v != null && Number.isFinite(v) ? v : 0; };
const entero = (s: string) => Math.max(0, Math.floor(Number(s.replace(/\D/g, "")) || 0));
/** Porcentaje escrito ("10", "10,5") → número 0–100; vacío o mal escrito = 0. */
const porc = (s: string) => { const v = parseDec(String(s ?? "").replace("%", "")); return v != null && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0; };

/** Las cuentas del resumen, las mismas que hace la API. */
function cuentas(f: Form, op: OpcionesVenta) {
  const subtotal = f.items.reduce((s, x) => s + entero(x.cantidad) * plata(x.precio), 0);
  const descPorc = Math.round((subtotal * porc(f.descuento_pct)) / 100 * 100) / 100; // la parte del descuento porcentual
  const descFijo = plata(f.descuento);
  const descuento = montoDescuento(subtotal, porc(f.descuento_pct), descFijo); // porcentual + fijo
  const total = subtotal - descuento;
  const anticipo = f.cobradoPrevio + f.pagos.reduce((s, p) => s + plata(p.monto), 0);
  const recargo = f.pagos.reduce((s, p) => {
    const plan = op.planes.find((x) => String(x.id) === p.posnet_plan_id);
    return s + (plan && esTarjeta(op, p) ? Math.round(plata(p.monto) * Number(plan.recargo_pct)) / 100 : 0);
  }, 0);
  const financiado = f.financia ? Math.max(0, total - anticipo) : 0; // lo que cubre el saldo (sin el recargo), base del recargo
  const cuotas = entero(f.credito.cuotas);
  // Valor de cuota: el que se escribió o, si no, el saldo con recargo dividido por las cuotas. El total y el recargo se derivan de él (coherentes).
  const cuota = f.credito.monto_cuota.trim() ? plata(f.credito.monto_cuota) : financiado && cuotas ? Math.ceil(financiado * (1 + porc(f.credito.recargo_pct) / 100) / cuotas) : 0;
  const totalFin = f.financia ? cuota * cuotas : 0; // lo que el cliente paga en cuotas
  const recargoFin = Math.max(0, totalFin - financiado); // el recargo en pesos
  return { subtotal, descPorc, descFijo, descuento, total, anticipo, recargo, financiado, recargoFin, totalFin, cuotas, cuota, saldo: total - anticipo - financiado };
}
const tipoMedio = (op: OpcionesVenta, p: Pago) => op.medios.find((m) => String(m.id) === p.medio_pago_id)?.tipo;
const esTarjeta = (op: OpcionesVenta, p: Pago) => tipoMedio(op, p) === "tarjeta_debito" || tipoMedio(op, p) === "tarjeta_credito";
const planesDe = (op: OpcionesVenta, p: Pago) => op.planes.filter((x) => `tarjeta_${x.tipo_tarjeta}` === tipoMedio(op, p));
const planTexto = (x: OpcionesVenta["planes"][number]) => `${x.posnet}${x.marca_tarjeta ? ` · ${x.marca_tarjeta}` : ""} · ${x.cuotas} ${x.cuotas === 1 ? "pago" : "cuotas"}${Number(x.recargo_pct) ? ` · +${String(Number(x.recargo_pct)).replace(".", ",")} %` : ""}`;

/** Lo que falta en cada paso, para avisar antes de seguir. La API vuelve a revisar todo al guardar. */
function faltan(paso: Paso, f: Form, op: OpcionesVenta, edicion = false): string[] {
  const e: string[] = [];
  if (paso === "cliente") {
    if (!f.vendedor_id) e.push("el vendedor");
    e.push(...faltanCliente(f, true));
  }
  if (paso === "comercio") e.push(...faltanComercio(f, true));
  if (paso === "muebles" && !f.items.length) e.push("al menos un mueble");
  if (paso === "pago") {
    const c = cuentas(f, op);
    if (!f.fecha_entrega) e.push("la fecha de entrega");
    if (c.descuento > c.subtotal) e.push("los descuentos: superan el subtotal");
    const malPago = f.pagos.some((p) => !p.medio_pago_id || plata(p.monto) <= 0);
    if (!edicion && (!f.pagos.length || malPago)) e.push("el anticipo: cuánto paga hoy y cómo"); // al crear, el anticipo es obligatorio
    if (edicion && malPago) e.push("el anticipo: revisá cada pago (el monto y cómo paga)"); // al editar puede no haber (todo financiado), pero los que haya van completos
    if (c.anticipo > c.total) e.push("el anticipo: supera el total");
    if (f.financia) { // la financiación en cuotas se valida al crear y al editar
      if (c.financiado <= 0) e.push("las cuotas: no queda saldo para financiar");
      if (!c.cuotas) e.push("la cantidad de cuotas");
      if (!f.credito.fecha_primer_vencimiento) e.push("la fecha de la primera cuota");
    }
  }
  if (paso === "revisar") return pasosDe(f).filter((p) => p !== "revisar").flatMap((p) => faltan(p, f, op, edicion));
  return e;
}

const itemsPedido = (f: Form) => f.items.map((x) => ({ id: x.id ?? 0, producto_id: x.producto_id, presupuesto_id: x.presupuesto_id ?? null, codigo: x.codigo, nombre: x.nombre, descripcion: x.descripcion, cantidad: entero(x.cantidad) || null, precio_unitario: parsePesos(x.precio), precio_lista: (x.es_lista ? 1 : 0) as Bit, notas_taller: x.notas_taller, adjuntos: x.adjuntos }));

function aPedido(f: Form): VentaGuardar {
  const pago = (p: Pago): PagoGuardar => ({ medio_pago_id: Number(p.medio_pago_id), monto: parsePesos(p.monto), cuenta_bancaria_id: Number(p.cuenta_bancaria_id) || null, posnet_plan_id: Number(p.posnet_plan_id) || null, referencia: "" });
  return {
    vendedor_id: Number(f.vendedor_id) || null,
    cliente: clientePedido(f, f.cliente_id),
    items: itemsPedido(f),
    fecha_entrega: f.fecha_entrega, tipo_entrega: f.tipo_entrega, entrega_a: f.entrega_a, descuento_pct: parseDec(f.descuento_pct.replace("%", "")), descuento: parsePesos(f.descuento), notas: f.notas, seguimiento: f.seguimiento,
    pagos: f.pagos.map(pago),
    credito: f.financia ? { cuotas: entero(f.credito.cuotas) || null, monto_cuota: parsePesos(f.credito.monto_cuota), recargo_pct: porc(f.credito.recargo_pct), frecuencia_cuotas: f.credito.frecuencia_cuotas, fecha_primer_vencimiento: f.credito.fecha_primer_vencimiento, referencia: f.credito.referencia } : null,
  };
}

/** Lo que se manda a editar: como el alta (anticipos y financiación incluidos) más el id. */
const aPedidoEditar = (f: Form, id: number): VentaEditar => ({ ...aPedido(f), id });

export default function NuevaVenta() {
  const { usuario, puede } = useSesion();
  const avisar = useAviso();
  const router = useRouter();
  // El id se lee en el efecto (location.search), no en el render: al llegar por un Link (Editar la venta), en el primer render
  // el query todavía no está en window.location y daría 0 ("como una venta nueva"). Igual que los parámetros cliente/presupuesto.
  const [editarId, setEditarId] = useState(0);
  const edicion = editarId > 0;
  const [op, setOp] = useState<OpcionesVenta | null>(null);
  const [f, setF] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState(""); // lo que falta para seguir
  const [guardando, setGuardando] = useState(false);
  const [hecha, setHecha] = useState<Respuestas["venta/guardar"] | null>(null);
  const [mueble, setMueble] = useState<{ i: number | null; item: Item } | null>(null); // el que se edita en la ventana
  const [presupuestos, setPresupuestos] = useState(false); // la ventana para elegir uno

  // Un presupuesto elegido (o recién creado) se abre en la ventana del mueble para poner la cantidad, el precio y las notas
  const agregar = (id: number) => desdePresupuesto(id).then((item) => setMueble({ i: null, item }), (e: Error) => avisar(e.message, { tono: "bad", ms: 6000 }));

  useEffect(() => {
    const id = Number(new URLSearchParams(location.search).get("editar")) || 0;
    setEditarId(id);
    api("venta/nueva").then((r) => {
      setOp(r);
      if (id) { // editar una venta ya creada: se carga tal cual, sin borrador
        api("venta", { query: { id: String(id) } }).then(({ venta }) => setF(deVenta(venta, r)), (e: Error) => setError(e.message));
        return;
      }
      let borrador: Form | null = null;
      try { borrador = JSON.parse(sessionStorage.getItem(BORRADOR) || "null"); } catch {}
      const base = nuevo(r, usuario?.empleado_id ?? null);
      // Un borrador viejo (de antes de agregar campos como credito.recargo_pct) se completa con los defaults para no romper.
      setF(borrador?.paso ? { ...base, ...borrador, credito: { ...base.credito, ...borrador.credito } } : base);
      const parametros = new URLSearchParams(location.search);
      const creado = Number(parametros.get("presupuesto")); // vuelve de "Presupuesto nuevo": se agrega a la venta
      const cliente = Number(parametros.get("cliente")); // viene de la ficha del cliente: se carga en el paso 1 (los muebles y pagos ya cargados quedan)
      if (creado || cliente) history.replaceState(null, "", location.pathname);
      if (creado) agregar(creado);
      if (cliente) api("cliente", { query: { id: String(cliente) } }).then(({ cliente: x, ventas }) => setF((g) => g && { ...g, ...delCliente(x, ventas, g.comercio), paso: "cliente" }),
        (e: Error) => avisar(e.message, { tono: "bad", ms: 6000 }));
    }, (e: Error) => setError(e.message));
  }, [usuario?.empleado_id]);
  useEffect(() => { if (f && !edicion) try { sessionStorage.setItem(BORRADOR, JSON.stringify(f)); } catch {} }, [f, edicion]);

  if (!puede("ventas.crear")) return <div className="empty card"><h2>Tu usuario no puede cargar ventas</h2></div>;
  if (error) return <div className="empty card"><h2>{error}</h2><Link className="btn" href="/admin/ventas/">Volver a ventas</Link></div>;
  if (hecha) return <Guardada v={hecha} nombre={f?.nombre ?? ""} otra={() => { setHecha(null); setF(nuevo(op!, usuario?.empleado_id ?? null)); }} />;
  if (!f || !op) return <p className="muted">Cargando…</p>;

  const form = f;
  const cambiar = (c: Partial<Form>) => { setF({ ...form, ...c }); setAviso(""); };
  const pasos = pasosDe(form);
  const i = pasos.indexOf(form.paso);
  const ir = (paso: Paso) => { setF({ ...form, paso }); setAviso(""); scrollTo(0, 0); };
  const siguiente = () => {
    const e = faltan(form.paso, form, op, edicion);
    if (e.length) return setAviso(`Revisá ${e.join(", ")}.`);
    ir(pasos[i + 1]);
  };
  const c = cuentas(form, op);

  async function guardar() {
    const e = faltan("revisar", form, op!, edicion);
    if (e.length) return setAviso(`Revisá ${e.join(", ")}.`);
    setGuardando(true);
    try {
      if (edicion) {
        await api("venta/editar", { body: aPedidoEditar(form, editarId) });
        avisar("Venta actualizada");
        router.push(`/admin/ventas/ver/?id=${editarId}`);
        return;
      }
      const r = await api("venta/guardar", { body: aPedido(form) });
      try { sessionStorage.removeItem(BORRADOR); } catch {}
      setHecha(r);
      scrollTo(0, 0);
    } catch (err) {
      setAviso((err as Error).message);
      setGuardando(false);
    }
  }

  const pantalla: Record<Paso, ReactNode> = {
    cliente: <PasoCliente f={form} op={op} cambiar={cambiar} />,
    comercio: <PasoComercio f={form} op={op} cambiar={cambiar} />,
    muebles: (
      <div className="stack">
        <div><h2>Muebles</h2><p className="muted small">Cada mueble sale de un presupuesto, con su nombre, su foto y su precio final. Si el trabajo todavía no tiene presupuesto, armalo desde acá: al guardarlo, vuelve a la venta.</p></div>
        {form.items.length ? form.items.map((x, n) => (
          <div key={x.k} className="card" style={{ display: "grid", gridTemplateColumns: "64px minmax(0,1fr) auto", gap: 12, padding: 12, alignItems: "center" }}>
            {x.foto ? <img className="thumb-lg" src={media(x.foto)} alt="" /> : <span className="thumb-lg" style={{ display: "grid", placeItems: "center", color: "var(--faint)" }}><Icono n="edit" /></span>}
            <div style={{ minWidth: 0 }}>
              <b>{entero(x.cantidad) > 1 && `${entero(x.cantidad)}× `}{x.nombre}</b>{x.codigo && <span className="small muted"> · {x.codigo}</span>}
              {x.descripcion !== x.nombre && <div className="small muted" style={{ overflowWrap: "anywhere" }}>{x.descripcion}</div>}
              <div className="small"><b className="tnum">{ars(entero(x.cantidad) * plata(x.precio))}</b>{entero(x.cantidad) > 1 && <span className="muted"> ({ars(plata(x.precio))} c/u)</span>}{x.adjuntos.length > 0 && <span className="muted"> · {x.adjuntos.length} {x.adjuntos.length === 1 ? "foto" : "fotos"}</span>}</div>
            </div>
            <div className="row">
              <button type="button" className="btn btn-sm" onClick={() => setMueble({ i: n, item: x })}><Icono n="edit" /><span className="sr">Editar</span></button>
              <button type="button" className="btn btn-sm btn-ghost" aria-label="Quitar" onClick={() => cambiar({ items: form.items.filter((_, j) => j !== n) })}><Icono n="trash" /></button>
            </div>
          </div>
        )) : <div className="empty" style={{ border: "1.5px dashed var(--line-2)", borderRadius: 14 }}><Icono n="calc" /><p>Todavía no agregaste muebles.</p></div>}
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={() => setPresupuestos(true)}><Icono n="calc" />Agregar de Presupuestos</button>
          <Link className="btn" href="/admin/presupuestos/editar/?venta=1"><Icono n="plus" />Presupuesto nuevo</Link>
        </div>
      </div>
    ),
    pago: <PasoPago f={form} op={op} cambiar={cambiar} edicion={edicion} />,
    revisar: <PasoRevisar f={form} op={op} edicion={edicion} />,
  };

  return (
    <>
      <title>{edicion ? "Editar venta · La Unión" : "Nueva venta · La Unión"}</title>
      <div className="page-head">
        <div><h1>{edicion ? "Editar venta" : "Nueva venta"}</h1><p>{edicion
          ? "Cambiá el cliente, los muebles, la entrega, el anticipo o las notas. Los cobros de después se corrigen desde Pagos. Los campos con * son obligatorios."
          : "Se carga como la ficha en papel. Al guardar, recibe su número y se puede imprimir para que el cliente la firme. Los campos con * son obligatorios."}</p></div>
        {!edicion && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (confirm("¿Borrar todo lo cargado y empezar de nuevo?")) { setF(nuevo(op, usuario?.empleado_id ?? null)); setAviso(""); } }}>Empezar de nuevo</button>}
      </div>
      <div className="steps"><ol>{pasos.map((p, n) => (
        <li key={p} className={n === i ? "on" : n < i ? "done" : ""}>
          <b>{n < i ? <Icono n="check" /> : n + 1}</b>
          {n < i ? <a href="#" onClick={(e) => { e.preventDefault(); ir(p); }} style={{ color: "inherit" }}>{PASOS[p]}</a> : PASOS[p]}
        </li>
      ))}</ol></div>
      <div className="wiz">
        <div className="card card-pad stack">
          {pantalla[form.paso]}
          {aviso && <p className="alert bad" role="alert"><Icono n="alert" /><span>{aviso}</span></p>}
          <div className="spread" style={{ marginTop: 6 }}>
            {i > 0 ? <button type="button" className="btn" onClick={() => ir(pasos[i - 1])}><Icono n="left" />Volver</button> : <span />}
            {form.paso === "revisar"
              ? <button type="button" className="btn btn-primary btn-lg" disabled={guardando} onClick={guardar}><Icono n="check" />{guardando ? "Guardando…" : edicion ? "Guardar cambios" : "Guardar venta"}</button>
              : <button type="button" className="btn btn-primary btn-lg" onClick={siguiente}>Siguiente: {PASOS[pasos[i + 1]].toLowerCase()}<Icono n="right" /></button>}
          </div>
        </div>
        <aside className="card card-pad summary" aria-label="Resumen de la venta">
          <h2 style={{ marginBottom: 12 }}>Resumen</h2>
          <dl>
            <dt>Cliente</dt><dd>{`${form.nombre} ${form.apellido}`.trim() || "—"}</dd>
            <dt>Muebles</dt><dd>{form.items.reduce((s, x) => s + entero(x.cantidad), 0) || "—"}</dd>
            <dt>Entrega</dt><dd>{fecha(form.fecha_entrega)}</dd>
            <dt>Subtotal</dt><dd>{ars(c.subtotal)}</dd>
            {c.descPorc > 0 && <><dt>Descuento {dec(porc(form.descuento_pct))} %</dt><dd>− {ars(c.descPorc)}</dd></>}
            {c.descFijo > 0 && <><dt>Descuento</dt><dd>− {ars(c.descFijo)}</dd></>}
            <dt><b>Total</b></dt><dd><b>{ars(c.total)}</b></dd>
            <dt>Anticipo hoy</dt><dd>{c.anticipo ? ars(c.anticipo) : "—"}</dd>
            {c.recargo > 0 && <><dt>Recargo de tarjeta</dt><dd>{ars(c.recargo)}</dd></>}
            {form.financia && <><dt>En {c.cuotas || "?"} cuotas</dt><dd>{ars(c.totalFin)}{c.recargoFin > 0 && <span className="muted"> (+{dec(porc(form.credito.recargo_pct))} %)</span>}</dd></>}
            <dt><b>Saldo</b></dt><dd><b>{ars(c.saldo)}</b></dd>
          </dl>
        </aside>
      </div>

      {presupuestos && <ElegirPresupuesto alCerrar={() => setPresupuestos(false)} alElegir={(id) => { setPresupuestos(false); agregar(id); }} />}
      {mueble && <EditarMueble inicial={mueble.item} alCerrar={() => setMueble(null)} alGuardar={(x) => {
        cambiar({ items: mueble.i === null ? [...form.items, x] : form.items.map((y, j) => (j === mueble.i ? x : y)) });
        setMueble(null);
        avisar(mueble.i === null ? "Mueble agregado" : "Mueble actualizado");
      }} />}
    </>
  );
}

/* ---------- paso 1 · vendedor y cliente ---------- */

function PasoCliente({ f, op, cambiar }: { f: Form; op: OpcionesVenta; cambiar: (c: Partial<Form>) => void }) {
  const [q, setQ] = useState("");
  const [encontrados, setEncontrados] = useState<ClienteFila[] | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) return setEncontrados(null);
    const t = setTimeout(() => api("clientes", { query: { q } }).then((r) => setEncontrados(r.clientes), () => setEncontrados([])), 250);
    return () => clearTimeout(t);
  }, [q]);

  async function elegir(id: number) {
    const { cliente: x, ventas } = await api("cliente", { query: { id: String(id) } });
    cambiar(delCliente(x, ventas, f.comercio));
    setQ("");
  }

  return (
    <div className="stack">
      <h2>Vendedor y cliente</h2>
      <label className="field" style={{ maxWidth: 360 }}><span>Vendedor *</span>
        <select className="select" value={f.vendedor_id} onChange={(e) => cambiar({ vendedor_id: e.target.value })}>
          <option value="">Elegí quién vendió</option>
          {op.vendedores.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
        </select></label>

      {f.cliente_id ? (
        <div className="alert info"><Icono n="info" /><div className="grow">
          <b>Cliente de la agenda.</b> Si cambiás algún dato, se actualiza al guardar la venta.
          {f.anteriores.length > 0 && <div className="small">Compró antes: {f.anteriores.map((v, n) => <span key={v.id}>{n > 0 && ", "}<Link href={`/admin/ventas/ver/?id=${v.id}`} target="_blank">{numeroVenta(v.numero)}</Link></span>)}</div>}
        </div><button type="button" className="btn btn-sm" onClick={() => { const n = nuevo(op, null); cambiar({ ...n, paso: f.paso, vendedor_id: f.vendedor_id, items: f.items, pagos: f.pagos, fecha_entrega: f.fecha_entrega }); }}>Es otro cliente</button></div>
      ) : (
        <div className="stack-sm">
          <label className="gsearch" style={{ width: "100%" }}><Icono n="search" /><span className="sr">Buscar cliente</span>
            <input type="search" placeholder="¿Ya compró? Buscalo por nombre, DNI o teléfono" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></label>
          {encontrados && (encontrados.length ? (
            <div className="pick">{encontrados.map((x) => (
              <button key={x.id} type="button" onClick={() => elegir(x.id)}>
                <span className="grow" style={{ textAlign: "left" }}><b>{x.nombre}</b><br /><span className="small muted">{[x.dni && `DNI ${x.dni}`, telefonoLindo(x.telefono), x.localidad].filter(Boolean).join(" · ")}</span></span><Icono n="right" />
              </button>))}</div>
          ) : <p className="small muted">No hay clientes con “{q}”. Cargalo abajo como cliente nuevo.</p>)}
        </div>
      )}

      <CamposCliente d={f} op={op} cambiar={cambiar} estricto />
    </div>
  );
}

/* ---------- paso 2 · datos comerciales ---------- */

function PasoComercio({ f, op, cambiar }: { f: Form; op: OpcionesVenta; cambiar: (c: Partial<Form>) => void }) {
  return (
    <div className="stack">
      <div><h2>Datos comerciales</h2><p className="muted small">El cliente compra para su negocio.</p></div>
      <CamposComercio d={f} op={op} cambiar={cambiar} estricto />
    </div>
  );
}

/* ---------- paso 3 · muebles ---------- */

function ElegirPresupuesto({ alElegir, alCerrar }: { alElegir: (id: number) => void; alCerrar: () => void }) {
  const [lista, setLista] = useState<PresupuestoFila[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { api("presupuestos").then((r) => setLista(r.presupuestos), (e: Error) => setError(e.message)); }, []);
  const t = norm(q.trim()).split(/\s+/).filter(Boolean);
  const filas = (lista ?? []).filter((p) => t.every((x) => norm(`${p.nombre} ${p.grupo ?? ""} ${p.producto ?? ""}`).includes(x))).slice(0, 60);
  const nuevo = <Link href="/admin/presupuestos/editar/?venta=1">armá uno nuevo</Link>;
  return (
    <Modal titulo="Agregar de Presupuestos" ancho alCerrar={alCerrar}>
      <div className="stack-sm">
        <input className="input" type="search" placeholder="Buscar: cómoda, placard, grupo o modelo…" aria-label="Buscar presupuestos" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        {error ? <p className="alert bad"><Icono n="alert" /><span>No se pudieron cargar los presupuestos: {error}</span></p>
        : !lista ? <p className="muted">Cargando…</p>
        : filas.length ? (
          <div className="pick">{filas.map((p) => (
            <button key={p.id} type="button" onClick={() => alElegir(p.id)}>
              {p.foto ? <img className="thumb" src={media(p.foto)} alt="" loading="lazy" /> : <span className="thumb" style={{ display: "grid", placeItems: "center", color: "var(--faint)" }}><Icono n="image" /></span>}
              <span className="grow" style={{ textAlign: "left" }}><b>{p.nombre}</b><br /><span className="small muted">{[p.grupo || "Sin grupo", p.producto && `Modelo: ${p.producto}`].filter(Boolean).join(" · ")}</span></span>
              <span className="tnum small" style={{ textAlign: "right" }}>{ars(precioDe(p))}<br /><span className="muted">lista {ars(precioListaDe(p))}</span></span>
            </button>))}</div>
        ) : <p className="muted">{lista.length ? "No hay presupuestos con esa búsqueda" : "Todavía no hay presupuestos"}: {nuevo}.</p>}
      </div>
    </Modal>
  );
}

function EditarMueble({ inicial, alGuardar, alCerrar }: { inicial: Item; alGuardar: (x: Item) => void; alCerrar: () => void }) {
  const avisar = useAviso();
  const [x, setX] = useState(inicial);
  const [subiendo, setSubiendo] = useState(0);
  const [error, setError] = useState("");
  const poner = (c: Partial<Item>) => { setX((y) => ({ ...y, ...c })); setError(""); };
  async function fotos(archivos: FileList) {
    for (const a of Array.from(archivos)) {
      setSubiendo((n) => n + 1);
      try { const url = await subir(a, undefined, "ventas"); setX((y) => ({ ...y, adjuntos: [...y.adjuntos, url] })); }
      catch (e) { avisar((e as Error).message, { tono: "bad", ms: 6000 }); }
      setSubiendo((n) => n - 1);
    }
  }
  function listo() {
    if (!x.nombre.trim()) return setError("Escribí qué se fabrica.");
    if (!x.codigo.trim()) return setError("Poné el código del mueble.");
    if (!x.descripcion.trim()) return setError("Escribí la descripción: medidas, materiales y colores.");
    if (entero(x.cantidad) < 1) return setError("La cantidad tiene que ser 1 o más.");
    const p = parsePesos(x.precio);
    if (p == null || !Number.isFinite(p)) return setError("Escribí el precio de una unidad.");
    alGuardar(x);
  }
  return (
    <Modal titulo={inicial.nombre || "Mueble"} ancho alCerrar={alCerrar}
      pie={<><button type="button" className="btn" onClick={alCerrar}>Cancelar</button><button type="button" className="btn btn-primary" disabled={subiendo > 0} onClick={listo}>{subiendo ? "Subiendo fotos…" : "Listo"}</button></>}>
      <div className="stack">
        {(x.foto || x.presupuesto_id) && <div className="row" style={{ flexWrap: "nowrap" }}>
          {x.foto && <img className="thumb-lg" src={media(x.foto)} alt="" />}
          <span className="small muted">{x.presupuesto_id ? "Del presupuesto" : "Del catálogo"}. Cambiá lo que el cliente pida distinto.
            {x.presupuesto_id && <> <Link href={`/admin/presupuestos/editar/?id=${x.presupuesto_id}`} target="_blank">Ver el presupuesto</Link></>}</span>
        </div>}
        <div className="grid-4">
          <label className="field" style={{ gridColumn: "span 3" }}><span>Qué se fabrica *</span><input className="input" value={x.nombre} placeholder="Placard a medida" onChange={(e) => poner({ nombre: e.target.value })} /></label>
          <label className="field"><span>Código *</span><input className="input" value={x.codigo} placeholder="CO-8C" onChange={(e) => poner({ codigo: e.target.value })} /></label>
        </div>
        <label className="field"><span>Descripción *</span><textarea className="textarea" rows={3} value={x.descripcion} placeholder="Cómoda 8 cajones, 140 × 90 × 40 cm, melamina blanca y roble Dakar" onChange={(e) => poner({ descripcion: e.target.value })} /></label>
        <div className="grid-3">
          <label className="field"><span>Cantidad *</span><input className="input" inputMode="numeric" value={x.cantidad} onChange={(e) => poner({ cantidad: e.target.value.replace(/\D/g, "") })} /></label>
          <label className="field"><span>Precio de una unidad *</span><span className="input-money"><span>$</span><input inputMode="numeric" value={x.precio} placeholder="0"
            onChange={(e) => poner({ precio: e.target.value })} onBlur={(e) => { const v = parsePesos(e.target.value); if (v != null && Number.isFinite(v)) poner({ precio: pesos(v) }); }} /></span></label>
          <div className="field"><span>Subtotal</span><div className="input" style={{ display: "flex", alignItems: "center", background: "var(--surface-2)" }}><b className="tnum">{ars(entero(x.cantidad) * plata(x.precio))}</b></div></div>
        </div>
        {x.precio_contado != null && x.precio_lista != null && (
          <div className="row" style={{ alignItems: "center", gap: 8 }}><span className="small muted">Precio del presupuesto:</span>
            <button type="button" className="btn btn-sm btn-ghost" aria-pressed={!x.es_lista} onClick={() => poner({ precio: pesos(x.precio_contado!), es_lista: false })}>Contado {ars(x.precio_contado)}</button>
            <button type="button" className="btn btn-sm btn-ghost" aria-pressed={x.es_lista} onClick={() => poner({ precio: pesos(x.precio_lista!), es_lista: true })}>Lista {ars(x.precio_lista)}</button>
          </div>
        )}
        <label className="field"><span>Notas para el taller (opcional)</span><textarea className="textarea" rows={2} value={x.notas_taller} placeholder="Tiradores negros, espejo del lado derecho…" onChange={(e) => poner({ notas_taller: e.target.value })} /></label>
        <div className="field"><span>Fotos del lugar o croquis (opcional)</span>
          <div className="attach">
            {x.adjuntos.map((a, n) => (
              <span key={a} style={{ position: "relative" }}><img src={media(a)} alt={`Foto ${n + 1}`} />
                <button type="button" className="icon-btn" aria-label={`Quitar foto ${n + 1}`} onClick={() => poner({ adjuntos: x.adjuntos.filter((y) => y !== a) })}
                  style={{ position: "absolute", top: -8, right: -8, width: 24, height: 24, background: "var(--ink)", color: "var(--bg)", borderRadius: "50%" }}><Icono n="x" /></button></span>))}
            <label className="btn" style={{ height: 72 }}><Icono n="upload" />{subiendo ? "Subiendo…" : "Subir fotos"}
              <input type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) fotos(e.target.files); e.target.value = ""; }} /></label>
          </div></div>
        {error && <p className="alert bad" role="alert"><Icono n="alert" /><span>{error}</span></p>}
      </div>
    </Modal>
  );
}

/* ---------- paso 4 · entrega y plan de pago ---------- */

function PasoPago({ f, op, cambiar, edicion }: { f: Form; op: OpcionesVenta; cambiar: (c: Partial<Form>) => void; edicion: boolean }) {
  const c = cuentas(f, op);
  const dirDe = (d: ClienteForm["direccion"]) => direccionTexto({ calle: d.calle, numero: d.numero || null, piso: d.piso || null, departamento: d.departamento || null, barrio: d.barrio || null, localidad: d.localidad_id === "otros" ? d.localidad_nueva : op.localidades.find((l) => String(l.id) === d.localidad_id)?.nombre ?? "" });
  const hayComercio = f.tipo === "negocio" && !!f.comercio.direccion.calle.trim(); // solo entonces hay dos direcciones para elegir
  const entregaA = hayComercio ? f.entrega_a : "particular";
  const pago = (n: number, cambio: Partial<Pago>) => cambiar({ pagos: f.pagos.map((p, j) => (j === n ? { ...p, ...cambio } : p)) });
  const credito = (cambio: Partial<Form["credito"]>) => cambiar({ credito: { ...f.credito, ...cambio } });
  const hayCredito = op.medios.some((m) => m.tipo === "credito_casa");
  // Financiación coherente: los tres campos (cuotas, recargo %, valor de cuota) se mantienen consistentes entre sí.
  const fin = c.financiado; // el saldo a financiar, base del recargo
  const cuotaDe = (n: number, pct: number) => (fin > 0 && n > 0 ? pesos(Math.ceil((fin * (1 + pct / 100)) / n)) : ""); // valor de cuota = saldo con recargo / cuotas
  const setCuotas = (v: string) => { const d = v.replace(/\D/g, ""); credito({ cuotas: d, monto_cuota: cuotaDe(Number(d) || 0, porc(f.credito.recargo_pct)) }); };
  const setRecargo = (v: string) => credito({ recargo_pct: v, monto_cuota: cuotaDe(entero(f.credito.cuotas), porc(v)) });
  const setCuota = (v: string) => { const n = entero(f.credito.cuotas), valor = plata(v); const pct = fin > 0 && n > 0 ? Math.max(0, Math.round(((valor * n) / fin - 1) * 10000) / 100) : 0; credito({ monto_cuota: valor ? pesos(valor) : "", recargo_pct: pct ? dec(pct) : "0" }); };
  const dinero = (valor: string, poner: (v: string) => void, etiqueta: string) => (
    <span className="input-money"><span>$</span><input inputMode="numeric" aria-label={etiqueta} value={valor} placeholder="0"
      onChange={(e) => poner(e.target.value)} onBlur={(e) => { const v = parsePesos(e.target.value); if (v != null && Number.isFinite(v)) poner(pesos(v)); }} /></span>
  );
  return (
    <div className="stack paso-pago">
      <h2>Entrega y plan de pago</h2>
      <div className="grid-2">
        <label className="field"><span>Entrega prometida *</span><input className="input" type="date" value={f.fecha_entrega} onChange={(e) => cambiar({ fecha_entrega: e.target.value })} /></label>
        <div className="field"><span>Entrega</span>
          <div className="seg" role="group">
            <button type="button" aria-pressed={f.tipo_entrega === "envio"} onClick={() => cambiar({ tipo_entrega: "envio" })}><Icono n="truck" /> Envío e instalación</button>
            <button type="button" aria-pressed={f.tipo_entrega === "retiro"} onClick={() => cambiar({ tipo_entrega: "retiro" })}><Icono n="store" /> Retira en el showroom</button>
          </div>
          {f.tipo_entrega === "envio" && (hayComercio ? <>
            <div className="seg" role="group" style={{ marginTop: 6 }}>
              <button type="button" aria-pressed={entregaA === "particular"} onClick={() => cambiar({ entrega_a: "particular" })}>Al hogar</button>
              <button type="button" aria-pressed={entregaA === "comercial"} onClick={() => cambiar({ entrega_a: "comercial" })}>Al comercio</button>
            </div>
            <small>{entregaA === "comercial" ? dirDe(f.comercio.direccion) : dirDe(f.direccion)}</small>
          </> : <small>En {dirDe(f.direccion)}</small>)}
        </div>
      </div>
      {!edicion && (
        <div className="seg-opcion">
          <label className="switch"><input type="checkbox" checked={f.seguimiento} onChange={(e) => cambiar({ seguimiento: e.target.checked })} /><b>Con seguimiento</b></label>
          <p className="small muted">{f.seguimiento ? "Entra al tablero del taller y el cliente puede ver en la web cómo va su mueble, con su código."
            : "Queda solo como venta: no aparece en el taller y el cliente no recibe código. Lo podés activar después desde la venta."}</p>
        </div>
      )}
      <section className="plan-pago">
        <div className="cab">
          <span className="ico"><Icono n="cash" /></span>
          <div><h3>Plan de pago</h3><p className="small muted">El descuento, lo que entrega hoy y el saldo en cuotas.</p></div>
        </div>

        <div className="grid-2" style={{ maxWidth: 440, alignItems: "end" }}>
          <label className="field"><span>Descuento % (opcional)</span>
            <input className="input" inputMode="decimal" value={f.descuento_pct} placeholder="0" onChange={(e) => cambiar({ descuento_pct: e.target.value })} /></label>
          <label className="field"><span>Descuento fijo (opcional)</span>{dinero(f.descuento, (v) => cambiar({ descuento: v }), "Descuento fijo")}</label>
        </div>
        <div className="total-ln">
          <span className="small muted">{c.descuento > 0 ? <>Subtotal {ars(c.subtotal)} · descuento {ars(c.descuento)}</> : "Total de la venta"}</span>
          <b className="tnum">{ars(c.total)}</b>
        </div>

        <hr />
        <div><h3 className="sub-tit">Anticipo</h3><p className="small muted">{edicion ? "Lo que ya pagó. Si cambiás un cobro en efectivo que ya entró a una caja cerrada, corregilo desde la pestaña Pagos (para que esa caja cuadre)." : "Lo que paga hoy. Se puede repartir: una parte en efectivo y otra con tarjeta, por ejemplo."}</p></div>
        {f.pagos.map((p, n) => {
          const tipo = tipoMedio(op, p);
          const planes = planesDe(op, p);
          const plan = op.planes.find((x) => String(x.id) === p.posnet_plan_id);
          const recargo = plan && esTarjeta(op, p) ? Math.round(plata(p.monto) * Number(plan.recargo_pct)) / 100 : 0;
          return (
            <div key={p.k} className="pago">
              <div className="grid-3" style={{ alignItems: "end" }}>
                <label className="field"><span>Cómo paga *</span>
                  <select className="select" value={p.medio_pago_id} onChange={(e) => pago(n, { medio_pago_id: e.target.value, posnet_plan_id: "" })}>
                    {op.medios.filter((m) => m.tipo !== "credito_casa").map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                  </select></label>
                <label className="field"><span>Monto *</span>{dinero(p.monto, (v) => pago(n, { monto: v }), `Monto del anticipo ${n + 1}`)}</label>
                {tipo === "transferencia" && op.cuentas.length > 0 && <label className="field"><span>A qué cuenta entró</span>
                  <select className="select" value={p.cuenta_bancaria_id} onChange={(e) => pago(n, { cuenta_bancaria_id: e.target.value })}>
                    {op.cuentas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                  </select></label>}
                {esTarjeta(op, p) && planes.length > 0 && <label className="field"><span>Posnet y cuotas</span>
                  <select className="select" value={p.posnet_plan_id} onChange={(e) => pago(n, { posnet_plan_id: e.target.value })}>
                    <option value="">Sin recargo</option>
                    {planes.map((x) => <option key={x.id} value={x.id}>{planTexto(x)}</option>)}
                  </select></label>}
              </div>
              <div className="spread">
                <span className="small muted">{recargo > 0 && plan ? `Con recargo se cobran ${ars(plata(p.monto) + recargo)}${plan.cuotas > 1 ? `: ${plan.cuotas} cuotas de ${ars((plata(p.monto) + recargo) / plan.cuotas)}` : ""}`
                  : tipo === "efectivo" ? (op.caja_abierta ? "Entra a la caja abierta." : "La caja está cerrada: entra a la próxima que se abra.") : ""}</span>
                {f.pagos.length > 1 && <button type="button" className="btn btn-sm btn-ghost" onClick={() => cambiar({ pagos: f.pagos.filter((_, j) => j !== n) })}><Icono n="trash" />Quitar</button>}
              </div>
            </div>
          );
        })}
        <div><button type="button" className="btn btn-sm" onClick={() => cambiar({ pagos: [...f.pagos, pagoVacio(op)] })}><Icono n="plus" />Otra forma de pago</button></div>

        {hayCredito && <>
          <hr />
          <label className="check"><input type="checkbox" checked={f.financia} onChange={(e) => cambiar({ financia: e.target.checked })} />
            <span>Paga el resto en cuotas (crédito de la casa){c.total - c.anticipo > 0 && <>: <b className="tnum">{ars(c.total - c.anticipo)}</b></>}</span></label>
          {f.financia && (
            <div className="pago">
              <div className="grid-3">
                <label className="field"><span>Cantidad de cuotas *</span><input className="input" inputMode="numeric" value={f.credito.cuotas} onChange={(e) => setCuotas(e.target.value)} /><small>Cambia el valor de cada cuota.</small></label>
                <label className="field"><span>% de interés</span><input className="input" inputMode="decimal" value={f.credito.recargo_pct} placeholder="0" onChange={(e) => setRecargo(e.target.value)} /><small>Cambia el valor de cada cuota.</small></label>
                <label className="field"><span>Valor de cada cuota</span>
                  <span className="input-money"><span>$</span><input inputMode="numeric" value={f.credito.monto_cuota} placeholder={c.cuota ? pesos(c.cuota) : "0"}
                    onChange={(e) => credito({ monto_cuota: e.target.value })} onBlur={(e) => setCuota(e.target.value)} /></span>
                  <small>Si lo cambiás, se ajusta el interés.</small></label>
                <label className="field"><span>Tipo (opcional)</span>
                  <select className="select" value={f.credito.frecuencia_cuotas} onChange={(e) => credito({ frecuencia_cuotas: e.target.value as Frecuencia | "" })}>
                    <option value="">—</option>{Object.entries(FRECUENCIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select></label>
                <label className="field"><span>Fecha de inicio *</span><input className="input" type="date" value={f.credito.fecha_primer_vencimiento} onChange={(e) => credito({ fecha_primer_vencimiento: e.target.value })} /><small>Cuándo vence la primera cuota.</small></label>
                <label className="field"><span>Crédito Nº (opcional)</span><input className="input" value={f.credito.referencia} onChange={(e) => credito({ referencia: e.target.value })} /></label>
              </div>
              {c.cuotas > 0 && c.financiado > 0 && <p className="alert info" style={{ margin: 0 }}><Icono n="info" /><span>
                {ars(c.financiado)}{c.recargoFin > 0 && <> + {ars(c.recargoFin)} de interés ({dec(porc(f.credito.recargo_pct))} %)</>} = <b>{ars(c.totalFin)}</b> en {textoCuotas(c.cuotas, f.credito.frecuencia_cuotas)} de <b>{ars(c.cuota)}</b>{f.credito.fecha_primer_vencimiento && <>, desde el {fecha(f.credito.fecha_primer_vencimiento)}</>}.
              </span></p>}
            </div>
          )}
        </>}
      </section>

      <label className="field"><span>Notas de la venta (opcional)</span><textarea className="textarea" rows={2} value={f.notas} placeholder="Ej: llamar antes de ir" onChange={(e) => cambiar({ notas: e.target.value })} /></label>
    </div>
  );
}

/* ---------- paso 5 · revisar ---------- */

function PasoRevisar({ f, op, edicion }: { f: Form; op: OpcionesVenta; edicion: boolean }) {
  const c = cuentas(f, op);
  const loc = (d: Dir) => op.localidades.find((l) => String(l.id) === d.localidad_id);
  const dir = (d: Dir) => direccionTexto({ calle: d.calle, numero: d.numero || null, piso: d.piso || null, departamento: d.departamento || null, barrio: d.barrio || null, localidad: d.localidad_id === "otros" ? d.localidad_nueva : loc(d)?.nombre ?? "" });
  const medio = (p: Pago) => {
    const plan = op.planes.find((x) => String(x.id) === p.posnet_plan_id);
    const cuenta = op.cuentas.find((x) => String(x.id) === p.cuenta_bancaria_id);
    return [op.medios.find((m) => String(m.id) === p.medio_pago_id)?.nombre, tipoMedio(op, p) === "transferencia" && cuenta?.nombre, esTarjeta(op, p) && plan && planTexto(plan)].filter(Boolean).join(" · ");
  };
  return (
    <div className="stack">
      <div><h2>Revisá con el cliente</h2><p className="muted small">Si algo no está bien, tocá el paso arriba para corregirlo.</p></div>
      <dl className="specs">
        <dt>Vendedor</dt><dd>{op.vendedores.find((v) => String(v.id) === f.vendedor_id)?.nombre}</dd>
        <dt>Cliente</dt><dd>{f.nombre} {f.apellido} · DNI {f.dni}{f.estado_civil && ` · ${ESTADO_CIVIL[f.estado_civil]}`}{f.fecha_nacimiento && ` · nació el ${fecha(f.fecha_nacimiento)}`}</dd>
        <dt>Teléfonos</dt><dd>{f.telefonos.filter((t) => t.numero.trim()).map((t) => `${t.numero}${t.es_whatsapp ? " (WhatsApp)" : ""}`).join(", ")}</dd>
        {f.email && <><dt>Email</dt><dd>{f.email}</dd></>}
        <dt>Dirección</dt><dd>{dir(f.direccion)}{f.direccion.localidad_id === "otros" ? (f.direccion.provincia_nueva && `, ${f.direccion.provincia_nueva}`) : loc(f.direccion) && `, ${loc(f.direccion)!.provincia}`}</dd>
        {f.margen_credito && <><dt>Margen de crédito</dt><dd>{ars(plata(f.margen_credito))}</dd></>}
        {f.tipo === "negocio" && <><dt>Comercio</dt><dd>{f.comercio.nombre_comercio} · {f.comercio.rubro}{f.comercio.direccion.calle && ` · ${dir(f.comercio.direccion)}`}</dd></>}
      </dl>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Mueble</th><th className="num">Cant.</th><th className="num">Precio</th><th className="num">Subtotal</th></tr></thead>
        <tbody>{f.items.map((x) => (
          <tr key={x.k}><td><b>{x.nombre}</b>{x.codigo && <span className="muted"> · {x.codigo}</span>}{x.descripcion !== x.nombre && <div className="small muted">{x.descripcion}</div>}{x.notas_taller && <div className="small">Taller: {x.notas_taller}</div>}</td>
            <td className="num">{entero(x.cantidad)}</td><td className="num">{ars(plata(x.precio))}</td><td className="num">{ars(entero(x.cantidad) * plata(x.precio))}</td></tr>))}
        </tbody>
      </table></div>
      <dl className="specs">
        <dt>Subtotal</dt><dd>{ars(c.subtotal)}</dd>
        {c.descPorc > 0 && <><dt>Descuento {dec(porc(f.descuento_pct))} %</dt><dd>− {ars(c.descPorc)}</dd></>}
        {c.descFijo > 0 && <><dt>Descuento</dt><dd>− {ars(c.descFijo)}</dd></>}
        <dt>Total</dt><dd><b>{ars(c.total)}</b></dd>
        {f.pagos.length > 0 && <>
          <dt>Anticipo</dt><dd>{f.pagos.map((p) => `${ars(plata(p.monto))} (${medio(p)})`).join(" + ")}</dd>
          {f.pagos.map((p) => {
            const plan = op.planes.find((x) => String(x.id) === p.posnet_plan_id);
            if (!plan || !esTarjeta(op, p) || !Number(plan.recargo_pct)) return null;
            const base = plata(p.monto), rec = Math.round(base * Number(plan.recargo_pct)) / 100, tot = base + rec;
            return <Fragment key={p.k}><dt>Con tarjeta</dt><dd>{plan.cuotas} {plan.cuotas === 1 ? "pago" : "cuotas"} de {ars(tot / plan.cuotas)} · total {ars(tot)} ({ars(base)} + {String(Number(plan.recargo_pct)).replace(".", ",")} %)</dd></Fragment>;
          })}
        </>}
        {edicion && f.cobradoPrevio > 0 && <><dt>Ya cobrado antes</dt><dd>{ars(f.cobradoPrevio)}</dd></>}
        {f.financia && <><dt>Cuotas</dt><dd>{textoCuotas(c.cuotas, f.credito.frecuencia_cuotas)} de {ars(c.cuota)}{c.recargoFin > 0 && ` · total ${ars(c.totalFin)} (${ars(c.financiado)} + ${dec(porc(f.credito.recargo_pct))} %)`}{f.credito.fecha_primer_vencimiento && `, desde el ${fecha(f.credito.fecha_primer_vencimiento)}`}{f.credito.referencia && ` · Crédito Nº ${f.credito.referencia}`}</dd></>}
        {c.saldo > 0 && <><dt>Saldo</dt><dd>{ars(c.saldo)}, a cobrar después</dd></>}
        <dt>Entrega</dt><dd>{fecha(f.fecha_entrega)} · {f.tipo_entrega === "retiro" ? "Retira en el showroom" : `Envío e instalación${f.tipo === "negocio" && f.comercio.direccion.calle.trim() ? ` · ${f.entrega_a === "comercial" ? "al comercio" : "al hogar"}` : ""}`}</dd>
        {!edicion && <><dt>Seguimiento</dt><dd>{f.seguimiento ? "Sí: entra al taller y el cliente puede ver cómo va" : "No: queda solo como venta"}</dd></>}
        {f.notas && <><dt>Notas</dt><dd>{f.notas}</dd></>}
      </dl>
      <div className="alert info"><Icono n="info" /><span>{edicion
        ? "Al guardar, se actualizan los datos de la venta. Los cobros que ya hiciste quedan como están, salvo el anticipo si lo cambiaste acá."
        : "Al guardar, la venta recibe su número, el cliente queda en la agenda con sus datos y se registran los cobros del anticipo. Después se puede imprimir la ficha para que el cliente la firme."}</span></div>
    </div>
  );
}

/* ---------- guardada ---------- */

function Guardada({ v, nombre, otra }: { v: Respuestas["venta/guardar"]; nombre: string; otra: () => void }) {
  return (
    <div className="card success">
      <title>Venta registrada · La Unión</title>
      <span className="big-check"><Icono n="check" /></span>
      <h1>Venta registrada</h1>
      <p className="muted">Número de venta</p>
      <div className="num">{numeroVenta(v.numero)}</div>
      {v.seguimiento ? <LinkCliente numero={v.numero} codigo={v.codigo_seguimiento} nombre={nombre} conQr />
        : <p className="muted">Sin seguimiento: no entró al taller. Lo podés activar después desde la venta.</p>}
      <div className="row" style={{ justifyContent: "center" }}>
        <Link className="btn btn-primary btn-lg" href={`/admin/ventas/imprimir/?id=${v.id}`}><Icono n="print" />Imprimir la ficha</Link>
        <Link className="btn btn-lg" href={`/admin/ventas/ver/?id=${v.id}`}>Ver la venta</Link>
      </div>
      <button type="button" className="btn btn-ghost" onClick={otra}><Icono n="plus" />Otra venta</button>
    </div>
  );
}
