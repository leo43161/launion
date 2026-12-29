"use client";
// Estructura del panel: menú lateral (computadora), barra de abajo (celular), tema claro/oscuro y salir.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { inicioDe, useSesion } from "@/lib/sesion";
import { api, webPublica } from "@/lib/api";
import { iniciales } from "@/lib/formato";
import type { Permiso } from "@/lib/tipos";
import { Icono, Logo, type NombreIcono } from "./Icono";
import { Modal } from "./Modal";
import { useAviso } from "./Avisos";

interface ItemMenu {
  href: string;
  texto: string;
  icono: NombreIcono;
  permiso?: Permiso; // solo la ve quien lo tiene
}

// Cada sección nueva se suma acá.
const MENU: ItemMenu[] = [
  { href: "/admin/", texto: "Inicio", icono: "home", permiso: "*" }, // el resumen: solo el Administrador
  { href: "/admin/ventas/", texto: "Ventas", icono: "orders", permiso: "ventas.crear" },
  { href: "/admin/clientes/", texto: "Clientes", icono: "users", permiso: "ventas.crear" },
  { href: "/admin/caja/", texto: "Caja", icono: "cash", permiso: "caja.usar" },
  { href: "/admin/taller/", texto: "Taller", icono: "tool", permiso: "taller.avanzar" },
  { href: "/admin/catalogo/", texto: "Catálogo", icono: "catalog" },
  { href: "/admin/colores/", texto: "Colores", icono: "image", permiso: "catalogo.editar" },
  { href: "/admin/presupuestos/", texto: "Presupuestos", icono: "calc", permiso: "precios.ver" },
  { href: "/admin/contratos/", texto: "Contratos", icono: "doc", permiso: "ventas.crear" },
  { href: "/admin/plantillas/", texto: "Plantillas", icono: "chat", permiso: "catalogo.editar" },
  { href: "/admin/vendedores/", texto: "Vendedores", icono: "link", permiso: "catalogo.editar" },
  { href: "/admin/usuarios/", texto: "Usuarios", icono: "key", permiso: "usuarios.editar" },
  { href: "/admin/configuracion/", texto: "Configuración", icono: "settings", permiso: "configuracion.editar" },
];

function useTema(): [boolean, () => void] {
  const [oscuro, setOscuro] = useState(false);
  useEffect(() => setOscuro(document.documentElement.getAttribute("data-theme") === "dark"), []);
  const cambiar = () => {
    const nuevo = !oscuro;
    if (nuevo) document.documentElement.setAttribute("data-theme", "dark");
    else document.documentElement.removeAttribute("data-theme");
    try { localStorage.setItem("lu-admin-theme", nuevo ? "dark" : ""); } catch {}
    setOscuro(nuevo);
  };
  return [oscuro, cambiar];
}

export function Panel({ children }: { children: ReactNode }) {
  const { usuario, puede, salir } = useSesion();
  const ruta = usePathname();
  const [oscuro, cambiarTema] = useTema();
  const [mas, setMas] = useState(false);
  const [clave, setClave] = useState(false);
  if (!usuario) return null;
  const items = MENU.filter((m) => !m.permiso || puede(m.permiso));
  const abajo = items.slice(0, 4); // en el celular: las primeras 4 abajo y el resto en "Más"
  const actual = (m: ItemMenu) => ((m.href === "/admin/" ? /^\/admin\/?$/.test(ruta) : ruta.startsWith(m.href)) ? "page" : undefined);
  const tema = <><Icono n={oscuro ? "sun" : "moon"} />{oscuro ? "Modo claro" : "Modo oscuro"}</>;

  return (
    <div className="app">
      <aside className="side" aria-label="Menú principal">
        <Link className="brand" href={inicioDe(usuario)}><Logo alto={34} /><span><b>La Unión</b><small>Panel interno</small></span></Link>
        <nav className="nav">
          {items.map((m) => <Link key={m.href} href={m.href} aria-current={actual(m)}><Icono n={m.icono} /><span>{m.texto}</span></Link>)}
        </nav>
        <div className="foot">
          <div className="me"><span className="avatar">{iniciales(usuario.nombre)}</span><span className="grow"><b>{usuario.nombre}</b><span>{usuario.rol}</span></span></div>
          <div className="row" style={{ padding: "0 4px" }}>
            <button className="btn btn-ghost btn-sm" type="button" onClick={cambiarTema}>{tema}</button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={salir}><Icono n="logout" />Salir</button>
          </div>
          <button className="btn btn-ghost btn-sm" type="button" style={{ justifySelf: "start" }} onClick={() => setClave(true)}><Icono n="key" />Cambiar mi contraseña</button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <Link className="m-brand" href={inicioDe(usuario)} aria-label="Inicio"><Logo alto={30} /></Link>
          <div className="grow" />
          <div className="actions">
            <a className="btn btn-ghost btn-sm" href={webPublica()} target="_blank" rel="noopener" title="Abrir la web pública"><Icono n="ext" /><span className="hide-s">Ver web</span></a>
          </div>
        </header>
        <main className="content" id="view" tabIndex={-1}>{children}</main>
      </div>
      <nav className="bottom-nav" style={{ "--n": abajo.length + 1 } as CSSProperties} aria-label="Menú">
        {abajo.map((m) => <Link key={m.href} href={m.href} aria-current={actual(m)}><Icono n={m.icono} /><span>{m.texto}</span></Link>)}
        <button type="button" onClick={() => setMas(true)}><Icono n="menu" /><span>Más</span></button>
      </nav>

      {mas && (
        <Modal titulo={usuario.nombre} alCerrar={() => setMas(false)}>
          <p className="muted" style={{ marginBottom: 12 }}>{usuario.rol}</p>
          <nav className="nav" style={{ display: "grid", gap: 2 }}>
            {items.slice(abajo.length).map((m) => <Link key={m.href} href={m.href} onClick={() => setMas(false)}><Icono n={m.icono} /><span>{m.texto}</span></Link>)}
            <a href={webPublica()} target="_blank" rel="noopener"><Icono n="ext" /><span>Ver la web pública</span></a>
            <a href="#" onClick={(e) => { e.preventDefault(); setMas(false); setClave(true); }}><Icono n="key" /><span>Cambiar mi contraseña</span></a>
          </nav>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn" type="button" onClick={() => { setMas(false); cambiarTema(); }}>{tema}</button>
            <button className="btn" type="button" onClick={salir}><Icono n="logout" />Cerrar sesión</button>
          </div>
        </Modal>
      )}
      {usuario.debe_cambiar_clave ? <NuevaClave /> : clave && <NuevaClave alCerrar={() => setClave(false)} />}
    </div>
  );
}

/** Primer ingreso con contraseña temporal: hay que elegir una propia. Con alCerrar, es el "Cambiar mi contraseña" del menú. */
function NuevaClave({ alCerrar }: { alCerrar?: () => void }) {
  const { claveCambiada } = useSesion();
  const avisar = useAviso();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const actual = String(datos.get("actual")), nueva = String(datos.get("nueva"));
    if (nueva.length < 8) return setError("Usá al menos 8 caracteres.");
    if (nueva !== datos.get("repetida")) return setError("Las dos contraseñas no coinciden.");
    setEnviando(true);
    try {
      await api("auth/clave", { body: { actual, nueva } });
      claveCambiada();
      avisar("Contraseña guardada");
      alCerrar?.();
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }
  return (
    <Modal titulo={alCerrar ? "Cambiar mi contraseña" : "Elegí tu contraseña"} alCerrar={alCerrar ?? (() => {})}>
      <form className="stack" onSubmit={guardar} noValidate>
        {!alCerrar && <p className="muted">Es tu primer ingreso. Cambiá la contraseña temporal por una propia.</p>}
        <label className="field"><span>{alCerrar ? "Contraseña actual" : "Contraseña temporal"}</span><input className="input" type="password" name="actual" autoComplete="current-password" required /></label>
        <label className="field"><span>Nueva contraseña</span><input className="input" type="password" name="nueva" minLength={8} autoComplete="new-password" required /></label>
        <label className="field"><span>Repetila</span><input className="input" type="password" name="repetida" autoComplete="new-password" required /></label>
        {error && <p className="small" style={{ color: "var(--bad)" }} role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={enviando}>Guardar contraseña</button>
      </form>
    </Modal>
  );
}
