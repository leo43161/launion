"use client";
// Decoración de Navidad de la web pública: adornos con vectores, sin personajes. NADA bloquea toques ni clics.
// La misma de la web de Sensual Tucumán, pasada a React y acomodada a esta página.
//   COMPU: lucecitas debajo de la franja negra de arriba, ramas de pino con luces y esferas en las dos esquinas,
//          y esferas colgando en los huecos libres del encabezado (entre el buscador y los botones).
//   CELULAR: debajo del encabezado, lucecitas, ramas en las puntas, esferas colgando y nevada. Se va con el encabezado al bajar.
//   EN LOS DOS: esferas, copos y destellos a los costados; nieve sobre la portada y los banners; pinos, regalos y nieve
//          en el borde del pie; gorro de Papá Noel en el logo y en la lupa flotante del celular; buscador con texto navideño.
// Las animaciones se pausan solas cuando no están en pantalla (cuida la batería). Los estilos están en app/(web)/navidad.css.
// Se prende sola en DESDE y se apaga sola en HASTA, aunque la página quede abierta (hay un timer). Se decide en el navegador:
// la página se arma antes, en el build. Para verla fuera de fecha: ?navidad=1 al final de la dirección.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";

/* ====== DATOS FÁCILES DE CAMBIAR ====== */
export const NAVIDAD = {
  DESDE: "2026-12-01", // desde este día aparece (AAAA-MM-DD, o con hora: AAAA-MM-DDTHH:MM)
  HASTA: "2026-12-26", // desde este día ya no aparece: se apaga sola a la medianoche, sin tocar nada
  NEVADA: true, // false = sin copos cayendo
  NIEVE_EN_BANNERS: true, // false = sin nieve sobre la portada y los banners
  GORROS: true, // false = sin gorros de Papá Noel
  COSTADOS_EN_CELULAR: true, // false = sin esferas en los costados del celular
  ESCALA_CELULAR: 1, // tamaño de los adornos en el celular
  ESCALA_PC: 1, // tamaño de los adornos en la compu
  BUSCADOR: "Buscá el regalo de Navidad: cómoda, mesa de luz…",
  BUSCADOR_CELULAR: "Buscá tu regalo de Navidad…",
  PISTA: "¿Qué regalás esta Navidad?", // el cartelito al lado de la lupa flotante
};
/* ====================================== */

const ROJO = "#E3192B", ROJO_OSC = "#7A0A12", VERDE = "#1F6B3A", VERDE_CLARO = "#2E8B57",
  DORADO = "#E2B44B", NIEVE = "#F4F6FF", COPO = "#A9BCE0", CABLE = "#0E3A1F";
const COLORES_ESFERA = [ROJO, DORADO, VERDE_CLARO, ROJO_OSC, DORADO, ROJO];

const azar = (a: number, b: number) => a + Math.random() * (b - a);
const r1 = (n: number) => Math.round(n * 10) / 10;

/* ================== CUÁNDO Y CÓMO SE VE ================== */

/** "AAAA-MM-DD" es a la medianoche de ese día, con la hora de la compu o el celular de quien mira. También acepta "AAAA-MM-DDTHH:MM". */
const fecha = (s: string): number => +new Date(s.length > 10 ? s : s + "T00:00:00");
function activa(): boolean {
  if (/[?&]navidad=1/.test(location.search)) return true;
  const ahora = Date.now();
  return ahora >= fecha(NAVIDAD.DESDE) && ahora < fecha(NAVIDAD.HASTA);
}
/** El timer: con la página abierta, a la hora de DESDE se prende todo y a la de HASTA se apaga todo solo, sin recargar.
    También se vuelve a mirar al volver a la pestaña (el celular frena los timers con la pantalla apagada). */
function alCambiarFecha(avisar: () => void): () => void {
  let t = 0;
  const programar = () => {
    const ahora = Date.now(), proximo = [fecha(NAVIDAD.DESDE), fecha(NAVIDAD.HASTA)].filter((f) => f > ahora).sort((a, b) => a - b)[0];
    if (proximo === undefined) return;
    // setTimeout no aguanta más de 24 días: si falta más, vuelve a mirar a los 20
    t = window.setTimeout(() => { avisar(); programar(); }, Math.min(proximo - ahora + 500, 20 * 864e5));
  };
  programar();
  document.addEventListener("visibilitychange", avisar);
  return () => { clearTimeout(t); document.removeEventListener("visibilitychange", avisar); };
}
const nada = () => () => {};
/** true en las fechas de Navidad (o con ?navidad=1). En el build y en la primera pintada da false: así no hay diferencias al hidratar. */
export const useNavidad = (): boolean => useSyncExternalStore(alCambiarFecha, activa, () => false);
const useQuieto = (): boolean => useSyncExternalStore(nada, () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);

/** Ancho de la página y si es compu. Se vuelve a medir al cambiar el ancho (girar el celular, achicar la ventana)
    y cuando terminan de cargar las letras y las imágenes, que mueven el encabezado. W = 0 hasta que se monta. */
function useMedidas() {
  const [m, setM] = useState({ W: 0, esPC: false, k: 1, vez: 0 });
  useEffect(() => {
    let espera = 0, ultimo = 0;
    const medir = () => {
      const W = document.documentElement.clientWidth, esPC = matchMedia("(min-width: 960px)").matches;
      ultimo = W;
      setM((x) => ({ W, esPC, k: esPC ? NAVIDAD.ESCALA_PC : NAVIDAD.ESCALA_CELULAR, vez: x.vez + 1 }));
    };
    const alCambiar = () => {
      clearTimeout(espera);
      espera = window.setTimeout(() => { if (document.documentElement.clientWidth !== ultimo) medir(); }, 250);
    };
    medir();
    addEventListener("resize", alCambiar);
    addEventListener("load", medir);
    document.fonts?.ready.then(medir);
    return () => { clearTimeout(espera); removeEventListener("resize", alCambiar); removeEventListener("load", medir); };
  }, []);
  return m;
}

/** Pausa las animaciones de lo que no está en pantalla. */
function usePausa(ref: RefObject<HTMLElement | null>, activo: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!activo || !el || !window.IntersectionObserver) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("nv-pausa", !e.isIntersecting)), { rootMargin: "100px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, activo]);
}

/* ================== DIBUJOS (SVG) ================== */

/** Tira de lucecitas de ancho W */
function svgLuces(W: number, caida: number, paso: number): string {
  const n = Math.max(2, Math.round(W / paso)), seg = W / n, colores = [ROJO, DORADO, VERDE, NIEVE];
  let d = "M0 2", ganchos = "", focos = "", c = 0;
  for (let i = 0; i < n; i++) {
    const x0 = i * seg, xm = x0 + seg / 2, x1 = x0 + seg;
    d += `Q${r1(xm)} ${r1(2 + 2 * caida)} ${r1(x1)} 2`;
    ganchos += `<circle cx="${r1(x1)}" cy="2" r="1.6" fill="${CABLE}"/>`;
    for (const t of [0.25, 0.5, 0.75]) {
      const x = x0 + t * seg, y = 2 + 4 * caida * t * (1 - t), col = colores[c % 4];
      focos += `<g class="nv-foco nv-f${(c % 3) + 1}">`
        + `<circle cx="${r1(x)}" cy="${r1(y + 6.5)}" r="6.5" fill="${col}" opacity=".22"/>`
        + `<rect x="${r1(x - 1.6)}" y="${r1(y)}" width="3.2" height="2.6" rx=".6" fill="${CABLE}"/>`
        + `<ellipse cx="${r1(x)}" cy="${r1(y + 6.4)}" rx="2.7" ry="4.1" fill="${col}"${col === NIEVE ? ' stroke="#B8C2DA" stroke-width=".6"' : ""}/>`
        + `<ellipse cx="${r1(x - 0.9)}" cy="${r1(y + 5)}" rx=".8" ry="1.4" fill="#fff" opacity=".7"/>`
        + "</g>";
      c++;
    }
  }
  const alto = Math.ceil(2 + caida + 14);
  return `<svg class="nv-svg" width="${Math.round(W)}" height="${alto}" viewBox="0 0 ${r1(W)} ${alto}" aria-hidden="true">`
    + `<path d="${d}" fill="none" stroke="${CABLE}" stroke-width="1.3"/>${ganchos}${focos}</svg>`;
}

type P = [number, number];
/** Agujas de pino a lo largo de una curva Q (p0, control p1, p2) */
function agujas(p0: P, p1: P, p2: P, cada: number, largo: number): string {
  let dOsc = "", dCla = "";
  const n = Math.max(4, Math.round(Math.hypot(p2[0] - p0[0], p2[1] - p0[1]) * 1.1 / cada));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = (1 - t) * (1 - t) * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0];
    const y = (1 - t) * (1 - t) * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1];
    const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
    const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
    const a = Math.atan2(dy, dx), l = largo * (0.75 + 0.35 * Math.sin(i * 1.7)) * (1 - 0.35 * t);
    [-0.75, 0.75, -1.2, 1.2].forEach((off, j) => {
      const ang = a + off + (j > 1 ? 0.25 : 0), f = j > 1 ? 0.75 : 1;
      const seg = `M${r1(x)} ${r1(y)}L${r1(x + Math.cos(ang) * l * f)} ${r1(y + Math.sin(ang) * l * f)}`;
      if (j % 2) dCla += seg; else dOsc += seg;
    });
  }
  return `<path d="${dOsc}" stroke="${VERDE}" stroke-width="3.2" stroke-linecap="round"/>`
    + `<path d="${dCla}" stroke="${VERDE_CLARO}" stroke-width="2.6" stroke-linecap="round"/>`;
}

/** Esfera colgante (gancho en x,y; largo del hilo; radio; color) */
function esfera(x: number, y: number, hilo: number, r: number, col: string, clase = ""): string {
  const cy = y + hilo + r;
  return `<g class="nv-hamaca ${clase}" style="transform-origin:${r1(x)}px ${r1(y)}px">`
    + `<line x1="${r1(x)}" y1="${r1(y)}" x2="${r1(x)}" y2="${r1(y + hilo)}" stroke="${DORADO}" stroke-width="1.2"/>`
    + `<rect x="${r1(x - r * 0.35)}" y="${r1(y + hilo - 2)}" width="${r1(r * 0.7)}" height="${r1(r * 0.4 + 2)}" rx="1" fill="${DORADO}"/>`
    + `<circle cx="${r1(x)}" cy="${r1(cy)}" r="${r1(r)}" fill="${col}"/>`
    + `<path d="M${r1(x - r * 0.95)} ${r1(cy)}Q${r1(x)} ${r1(cy + r * 0.45)} ${r1(x + r * 0.95)} ${r1(cy)}" fill="none" stroke="${col === DORADO ? ROJO : DORADO}" stroke-width="1.4" opacity=".8"/>`
    + `<ellipse cx="${r1(x - r * 0.38)}" cy="${r1(cy - r * 0.4)}" rx="${r1(r * 0.22)}" ry="${r1(r * 0.36)}" fill="#fff" opacity=".55" transform="rotate(-30 ${r1(x - r * 0.38)} ${r1(cy - r * 0.4)})"/>`
    + "</g>";
}

function destello(x: number, y: number, s: number, col: string, clase = ""): string {
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="nv-brillo ${clase}">`
    + `<path d="M0 -10C1 -3 3 -1 10 0C3 1 1 3 0 10C-1 3 -3 1 -10 0C-3 -1 -1 -3 0 -10Z" fill="${col}"/></g></g>`;
}

/** Estrella de 5 puntas centrada en x,y, que late */
function estrella(x: number, y: number, R: number, col: string): string {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.42 : R;
    d += `${i ? "L" : "M"}${r1(Math.cos(a) * r)} ${r1(Math.sin(a) * r)}`;
  }
  return `<g transform="translate(${x} ${y})"><g class="nv-estrella"><path d="${d}Z" fill="${col}"/></g></g>`;
}

function copo(x: number, y: number, r: number, col: string): string {
  let d = "";
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3, c = Math.cos(a) * r, s = Math.sin(a) * r;
    d += `M${r1(-c)} ${r1(-s)}L${r1(c)} ${r1(s)}`;
    for (const lado of [-1, 1]) {
      const bx = c * 0.55 * lado, by = s * 0.55 * lado, ang = a + (lado > 0 ? 0 : Math.PI);
      for (const o of [0.6, -0.6]) d += `M${r1(bx)} ${r1(by)}L${r1(bx + Math.cos(ang + o) * r * 0.35)} ${r1(by + Math.sin(ang + o) * r * 0.35)}`;
    }
  }
  return `<g transform="translate(${x} ${y})"><g class="nv-girar"><path d="${d}" stroke="${col}" stroke-width="1.4" stroke-linecap="round" fill="none"/></g></g>`;
}

/** Rama de esquina (320x220 en su propio sistema) */
function svgEsquina(ancho: number): string {
  const alto = Math.round(ancho * 220 / 320);
  const principal: [P, P, P] = [[-10, 6], [150, 10], [304, 46]], caida: [P, P, P] = [[-4, 0], [20, 96], [30, 206]];
  const cols = [ROJO, DORADO, NIEVE, VERDE_CLARO];
  let luces = "";
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const x = (1 - t) * (1 - t) * principal[0][0] + 2 * t * (1 - t) * principal[1][0] + t * t * principal[2][0];
    const y = (1 - t) * (1 - t) * principal[0][1] + 2 * t * (1 - t) * principal[1][1] + t * t * principal[2][1] + 9;
    const col = cols[i % 4];
    luces += `<g class="nv-foco nv-f${(i % 3) + 1}"><circle cx="${r1(x)}" cy="${r1(y)}" r="9" fill="${col}" opacity=".25"/>`
      + `<circle cx="${r1(x)}" cy="${r1(y)}" r="4.6" fill="${col}"${col === NIEVE ? ' stroke="#B8C2DA" stroke-width=".8"' : ""}/></g>`;
  }
  return `<svg class="nv-svg" width="${ancho}" height="${alto}" viewBox="0 0 320 220" aria-hidden="true">`
    + esfera(118, 22, 46, 15, ROJO) + esfera(206, 30, 26, 12, DORADO, "nv-h2") + esfera(22, 122, 22, 11, ROJO_OSC, "nv-h3")
    + esfera(270, 40, 14, 10, VERDE_CLARO, "nv-h3")
    + `<g fill="none">${agujas(...principal, 6, 22)}${agujas(...caida, 6, 18)}</g>`
    + `<path d="M-10 6Q150 10 304 46" fill="none" stroke="#5A3A1E" stroke-width="2.4" opacity=".5"/>`
    + luces
    + destello(262, 84, 1.1, DORADO, "nv-b2") + destello(70, 70, 0.8, DORADO, "nv-b3")
    + "</svg>";
}

/** Tira de un costado (90x420) con 5 esferas, copos, destellos y una estrella */
function svgCostado(ancho: number, variante: boolean): string {
  const alto = Math.round(ancho * 420 / 90);
  const e: [number, number, number, string][] = variante
    ? [[66, 120, 13, ROJO], [24, 210, 11, DORADO], [48, 52, 9, VERDE_CLARO], [12, 92, 8, ROJO_OSC], [80, 250, 8, DORADO]]
    : [[24, 120, 13, ROJO], [64, 210, 11, DORADO], [42, 52, 9, VERDE_CLARO], [78, 92, 8, ROJO_OSC], [10, 250, 8, DORADO]];
  const h = ["", "nv-h2", "nv-h3", "nv-h2", "nv-h3"];
  let s = `<svg class="nv-svg" width="${ancho}" height="${alto}" viewBox="0 0 90 420" aria-hidden="true">`;
  e.forEach((b, i) => { s += esfera(b[0], 0, b[1], b[2], b[3], h[i]); });
  return s + copo(60, 312, 9, COPO) + copo(22, 356, 6, COPO) + copo(72, 400, 7, COPO)
    + destello(40, 170, 1.1, DORADO) + destello(74, 290, 0.8, DORADO, "nv-b2") + destello(16, 300, 0.7, DORADO, "nv-b3")
    + estrella(40, 336, 10, DORADO)
    + "</svg>";
}

/** Tira angosta (30x170) para pantallas sin margen libre */
function svgCostadoAngosto(ancho: number): string {
  const alto = Math.round(ancho * 170 / 30);
  return `<svg class="nv-svg" width="${ancho}" height="${alto}" viewBox="0 0 30 170" aria-hidden="true">`
    + esfera(8, 0, 34, 6.5, ROJO) + esfera(22, 0, 70, 6, DORADO, "nv-h2") + esfera(11, 0, 110, 6, VERDE_CLARO, "nv-h3") + esfera(22, 0, 140, 5, ROJO_OSC, "nv-h2")
    + destello(16, 160, 0.55, DORADO, "nv-b2")
    + "</svg>";
}

/** Varias esferas colgando de una línea (ancho W, alto H). lista = [[x, hilo, radio], ...] */
function svgColgantes(W: number, H: number, lista: number[][]): string {
  let s = `<svg class="nv-svg" width="${Math.round(W)}" height="${Math.round(H)}" viewBox="0 0 ${r1(W)} ${r1(H)}" aria-hidden="true">`;
  lista.forEach((b, i) => { s += esfera(b[0], 3, b[1], b[2], COLORES_ESFERA[i % COLORES_ESFERA.length], ["", "nv-h2", "nv-h3"][i % 3]); });
  return s + "</svg>";
}

/** Pino del pie (60x90) */
function svgPino(alto: number, conEstrella: boolean, luces: boolean): string {
  const ancho = Math.round(alto * 60 / 90);
  let s = `<svg class="nv-svg" width="${ancho}" height="${alto}" viewBox="0 0 60 90" aria-hidden="true">`
    + `<rect x="26" y="76" width="8" height="12" fill="#4A2C17"/>`
    + `<path d="M30 30L6 80H54Z" fill="${VERDE}"/><path d="M30 18L10 56H50Z" fill="${VERDE_CLARO}"/><path d="M30 6L14 36H46Z" fill="${VERDE}"/>`
    + `<path d="M6 80Q18 74 30 79Q42 74 54 80Z" fill="${NIEVE}"/><path d="M10 56Q20 51 30 55Q40 51 50 56Z" fill="${NIEVE}"/><path d="M14 36Q22 32 30 35Q38 32 46 36Z" fill="${NIEVE}"/>`;
  if (luces) {
    s += `<g class="nv-pino-luz"><circle cx="20" cy="66" r="2.2" fill="${ROJO}"/><circle cx="38" cy="70" r="2.2" fill="${DORADO}"/><circle cx="26" cy="46" r="2" fill="${DORADO}"/></g>`
      + `<g class="nv-pino-luz" style="animation-delay:-.7s"><circle cx="30" cy="62" r="2.2" fill="${DORADO}"/><circle cx="36" cy="44" r="2" fill="${ROJO}"/><circle cx="44" cy="68" r="2.2" fill="${ROJO}"/></g>`;
  }
  if (conEstrella) {
    s += `<g class="nv-estrella"><path d="M30 -4L32.4 2.2L39 2.4L33.8 6.4L35.7 12.8L30 9L24.3 12.8L26.2 6.4L21 2.4L27.6 2.2Z" fill="${DORADO}"/></g>`;
  }
  return s + "</svg>";
}

/** Regalo del pie (40x36) */
function svgRegalo(alto: number, caja: string, cinta: string): string {
  const ancho = Math.round(alto * 40 / 36);
  return `<svg class="nv-svg" width="${ancho}" height="${alto}" viewBox="0 0 40 36" aria-hidden="true">`
    + `<rect x="3" y="12" width="34" height="24" rx="2" fill="${caja}"/>`
    + `<rect x="1" y="9" width="38" height="7" rx="1.5" fill="${caja}"/>`
    + `<rect x="17" y="9" width="6" height="27" fill="${cinta}"/>`
    + `<rect x="1" y="11" width="38" height="3" fill="${cinta}" opacity=".9"/>`
    + `<g class="nv-mono"><path d="M20 9C14 1 6 3 10 8C12 10 17 10 20 9ZM20 9C26 1 34 3 30 8C28 10 23 10 20 9Z" fill="${cinta}"/><circle cx="20" cy="9" r="2.4" fill="${cinta}"/></g>`
    + "</svg>";
}

/** Gorro de Papá Noel (60x50). El tamaño va también en style: algunos botones le ponen tamaño fijo a todos sus svg. */
function svgGorro(ancho: number): string {
  const alto = Math.round(ancho * 50 / 60);
  return `<svg class="nv-svg" width="${ancho}" height="${alto}" style="width:${ancho}px;height:${alto}px" viewBox="0 0 60 50" aria-hidden="true">`
    + `<path d="M8 40C13 22 25 8 41 6C51 5 56 13 54 22C50 16 44 16 40 20C34 26 32 33 31 40Z" fill="${ROJO}"/>`
    + `<path d="M31 40C32 33 34 26 40 20C44 16 50 16 54 22C52 15 46 12 40 14C30 18 26 30 24 40Z" fill="${ROJO_OSC}" opacity=".45"/>`
    + `<rect x="3" y="36" width="36" height="11" rx="5.5" fill="${NIEVE}" stroke="#C9D2E6" stroke-width="1"/>`
    + `<circle cx="54" cy="24" r="6" fill="${NIEVE}" stroke="#C9D2E6" stroke-width="1"/>`
    + "</svg>";
}

/** Gorro ancho para la lupa flotante del celular (104x66): copa redonda, la punta cae a la derecha con el pompón
    y el borde de piel curvo, del ancho del botón, como si lo tuviera puesto. */
function svgGorroLupa(ancho: number): string {
  const alto = Math.round(ancho * 66 / 104);
  let piel = ""; // los puntitos de la piel, a lo largo del borde
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, x = (1 - t) * (1 - t) * 8 + 2 * t * (1 - t) * 43 + t * t * 78, y = (1 - t) * (1 - t) * 52 + 2 * t * (1 - t) * 32 + t * t * 52;
    piel += `<circle cx="${r1(x)}" cy="${r1(y + (i % 2 ? -1.5 : 1.5))}" r="1.7" fill="#E2E7F2"/>`;
  }
  return `<svg class="nv-svg" width="${ancho}" height="${alto}" style="width:${ancho}px;height:${alto}px" viewBox="0 0 104 66" aria-hidden="true">`
    + `<path d="M10 50C12 30 26 13 47 9C64 6 80 10 90 21C97 29 100 41 98 55C95 49 90 44 84 43C79 43 78 47 78 50Q43 30 10 50Z" fill="${ROJO}"/>`
    + `<path d="M74 11C83 15 91 22 94 32C97 40 98 47 98 55C95 49 90 44 84 43C86 32 82 20 74 11Z" fill="${ROJO_OSC}" opacity=".4"/>`
    + `<path d="M21 40C22 29 30 19 42 14" stroke="#fff" stroke-opacity=".3" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
    + `<path d="M8 52Q43 32 78 52" stroke="#C9D2E6" stroke-width="14.5" stroke-linecap="round" fill="none"/>`
    + `<path d="M8 52Q43 32 78 52" stroke="${NIEVE}" stroke-width="12.5" stroke-linecap="round" fill="none"/>`
    + piel
    + `<circle cx="97" cy="58" r="7.5" fill="${NIEVE}" stroke="#C9D2E6" stroke-width="1.2"/><circle cx="95" cy="56" r="2.5" fill="#fff"/>`
    + "</svg>";
}

/** Copos cayendo: cada uno es una columna del alto del contenedor (+40 px) que baja entera, con el copo en su pie.
    Así caen de arriba a abajo sin medir el contenedor. Blanco para las fotos, celeste para los fondos claros. */
function htmlNevada(cantidad: number, tam: number, color: string): string {
  let s = "";
  for (let i = 0; i < cantidad; i++) {
    const grande = i % 5 === 0;
    const t = Math.round(grande ? azar(tam * 1.2, tam * 1.6) : azar(tam * 0.55, tam));
    s += `<div class="nv-copo" style="left:calc((100% - ${t}px) * ${azar(0, 1).toFixed(3)});`
      + `--d:${(grande ? azar(9, 13) : azar(5, 9)).toFixed(1)}s;--r:${(-azar(0, 12)).toFixed(1)}s;--v:${azar(1.8, 3.2).toFixed(1)}s${grande ? ";opacity:.75" : ""}">`
      + `<svg class="nv-svg" width="${t}" height="${t}" viewBox="-10 -10 20 20" aria-hidden="true"><circle r="2.2" fill="${color}"/>`
      + `<path d="M0 -8V8M-7 -4L7 4M-7 4L7 -4" stroke="${color}" stroke-width="1.6" stroke-linecap="round"${color === "#ffffff" ? ' style="filter:drop-shadow(0 0 1px rgba(40,50,80,.45))"' : ""}/></svg></div>`;
  }
  return s;
}

function Nevada({ cantidad, tam, color }: { cantidad: number; tam: number; color: string }) {
  const quieto = useQuieto();
  const html = useMemo(() => htmlNevada(cantidad, tam, color), [cantidad, tam, color]);
  if (!NAVIDAD.NEVADA || quieto) return null;
  return <div className="nv-capa" dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ================== PIEZAS DE LA PÁGINA ================== */

/** Compu: va adentro de la franja negra de arriba. Lucecitas en su borde de abajo, ramas en las esquinas
    y esferas colgando en los huecos libres del encabezado (#top), sin tapar el logo, el buscador ni los botones. */
export function NvFranja() {
  const on = useNavidad(), { W, esPC, k, vez } = useMedidas();
  const [anchoEsq, setAnchoEsq] = useState(0);
  const [colgantes, setColgantes] = useState("");
  useEffect(() => {
    const cab = document.getElementById("top");
    if (!on || !esPC || !W || !cab) return;
    const altoCab = cab.getBoundingClientRect().height;
    const cajas = [...cab.querySelectorAll("a, button, form")].map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0).sort((a, b) => a.left - b.left);
    // la rama de la izquierda no tiene que tapar el logo ni su gorro: con poco margen (pantallas de 960 a 1300 px) va más chica
    const anchoEsq = Math.round(Math.min(135, Math.max(95, cajas.length ? cajas[0].left : 135)) * k);
    setAnchoEsq(anchoEsq);
    const lista: number[][] = [];
    const hueco = (desde: number, hasta: number) => {
      const libre = hasta - desde;
      if (libre <= 60) return;
      const n = Math.max(1, Math.min(7, Math.round(libre / (95 * k))));
      for (let i = 0; i < n; i++) {
        const r = Math.round(azar(8, 12) * k);
        const hilo = Math.round(Math.min(altoCab - 2 * r - 22, azar(14, 64) * k));
        lista.push([desde + libre * (i + 0.5) / n + azar(-10, 10) * (n > 1 ? 1 : 0.3), Math.max(8, hilo), r]);
      }
    };
    let desde = anchoEsq + 10;
    for (const r of cajas) { hueco(desde, r.left - 28); desde = Math.max(desde, r.right + 28); }
    hueco(desde, W - anchoEsq - 10);
    setColgantes(lista.length ? svgColgantes(W, altoCab, lista) : "");
  }, [on, esPC, W, k, vez]);
  const luces = useMemo(() => (W ? svgLuces(W, 4 * k, 90 * k) : ""), [W, k]);
  const esquina = useMemo(() => (anchoEsq ? svgEsquina(anchoEsq) : ""), [anchoEsq]);
  if (!on || !esPC || !W || !anchoEsq) return null;
  return (
    <>
      <div className="nv nv-luces" aria-hidden="true" dangerouslySetInnerHTML={{ __html: luces }} />
      <div className="nv nv-esquina nv-esquina-i" aria-hidden="true" dangerouslySetInnerHTML={{ __html: esquina }} />
      <div className="nv nv-esquina nv-esquina-d" aria-hidden="true" dangerouslySetInnerHTML={{ __html: esquina }} />
      {colgantes && <div className="nv nv-colgantes" aria-hidden="true" dangerouslySetInnerHTML={{ __html: colgantes }} />}
    </>
  );
}

/** Celular: va adentro del encabezado y cuelga debajo. Lucecitas, ramas en las puntas, esferas y nevada.
    oculta: el encabezado se fue al bajar (la banda se desvanece, si no quedaría colgando sola). */
export function NvBanda({ oculta }: { oculta: boolean }) {
  const on = useNavidad(), { W, esPC, k } = useMedidas();
  const html = useMemo(() => {
    if (!W) return "";
    const alto = 84, rama = Math.round(84 * k);
    const lista = [[W * 0.24, 10 * k, 8 * k], [W * 0.4, 30 * k, 9 * k], [W * 0.58, 16 * k, 8 * k], [W * 0.88, 22 * k, 9 * k]];
    return `<div style="position:absolute;top:0;left:0">${svgColgantes(W, alto, lista)}</div>`
      + `<div style="position:absolute;top:0;left:0">${svgLuces(W, 7 * k, 64 * k)}</div>`
      + `<div style="position:absolute;top:0;left:0">${svgEsquina(rama)}</div>`
      + `<div style="position:absolute;top:0;right:0;transform:scaleX(-1)">${svgEsquina(rama)}</div>`;
  }, [W, k]);
  if (!on || esPC || !W) return null;
  return (
    <div className={`nv nv-banda ${oculta ? "nv-oculto" : ""}`} aria-hidden="true">
      <div className="nv-capa" dangerouslySetInnerHTML={{ __html: html }} />
      <Nevada cantidad={14} tam={12 * k} color={COPO} />
    </div>
  );
}

/** Esferas colgando a los dos lados de la pantalla, desde el borde de abajo del encabezado. En la compu usan el margen libre
    al costado del contenido ([data-nv-caja]); si no hay, y en el celular, la versión angosta pegada al borde.
    Se esconden cuando pasa por detrás algo a lo ancho ([data-nv-ancho]: la portada, los banners y el pie). */
export function NvCostados() {
  const on = useNavidad(), { W, esPC, k, vez } = useMedidas();
  const ci = useRef<HTMLDivElement>(null), cd = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (!on || !W) return;
    if (!esPC && !NAVIDAD.COSTADOS_EN_CELULAR) { setAncho(0); return; }
    const caja = document.querySelector("[data-nv-caja]");
    const libre = caja ? caja.getBoundingClientRect().left + (parseFloat(getComputedStyle(caja).paddingLeft) || 0) : 0;
    setAncho(esPC ? Math.floor(Math.max(30, Math.min(90 * k, libre - 10))) : Math.round(24 * k));
  }, [on, W, esPC, k, vez]);
  const angosto = ancho < 50;
  const [izq, der] = useMemo(() => (ancho ? (angosto ? [svgCostadoAngosto(ancho), svgCostadoAngosto(ancho)] : [svgCostado(ancho, false), svgCostado(ancho, true)]) : ["", ""]), [ancho, angosto]);
  useEffect(() => {
    if (!izq || !ci.current || !cd.current) return;
    const i = ci.current, d = cd.current, cab = document.getElementById("top");
    const altoC = angosto ? Math.round(ancho * 170 / 30) : Math.round(ancho * 420 / 90);
    let pendiente = false;
    const ubicar = () => {
      pendiente = false;
      const tope = (cab ? Math.max(0, cab.getBoundingClientRect().bottom) : 0) + (esPC ? 0 : 3);
      i.style.top = d.style.top = tope + "px";
      const ri = i.getBoundingClientRect(), rd = d.getBoundingClientRect();
      const choca = [...document.querySelectorAll("[data-nv-ancho]")].some((el) => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.bottom > tope && r.top < tope + altoC && (r.left < ri.right || r.right > rd.left);
      });
      i.classList.toggle("nv-oculto", choca);
      d.classList.toggle("nv-oculto", choca);
    };
    const alMover = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(ubicar); } };
    ubicar();
    addEventListener("scroll", alMover, { passive: true });
    cab?.addEventListener("transitionend", alMover); // en el celular el encabezado se va con una transición, sin scroll
    return () => { removeEventListener("scroll", alMover); cab?.removeEventListener("transitionend", alMover); };
  }, [izq, ancho, angosto, esPC]);
  if (!on || !izq) return null;
  return (
    <>
      {/* arrancan escondidos: ubicar() los muestra (con un fundido) si no pasa nada a lo ancho por detrás */}
      <div ref={ci} className="nv nv-costado nv-costado-i nv-oculto" style={angosto ? { left: 2 } : undefined} aria-hidden="true" dangerouslySetInnerHTML={{ __html: izq }} />
      <div ref={cd} className="nv nv-costado nv-costado-d nv-oculto" style={angosto ? { right: 2 } : undefined} aria-hidden="true" dangerouslySetInnerHTML={{ __html: der }} />
    </>
  );
}

/** Nieve cayendo sobre una foto grande (la portada o un banner). Va adentro, con el contenedor en position relative. */
export function NvNieve() {
  const on = useNavidad(), { W, esPC, k } = useMedidas(), ref = useRef<HTMLDivElement>(null);
  const activo = on && !!W && NAVIDAD.NIEVE_EN_BANNERS;
  usePausa(ref, activo);
  if (!activo) return null;
  return (
    <div ref={ref} className="nv nv-nieve" aria-hidden="true">
      <Nevada cantidad={esPC ? 22 : 12} tam={(esPC ? 15 : 12) * k} color="#ffffff" />
    </div>
  );
}

/** Borde de arriba del pie: suelo nevado, pinos, regalos y nevada. Va al principio del <footer> (en position relative)
    y deja un espacio del mismo alto para que no tape lo de abajo. */
export function NvPie() {
  const on = useNavidad(), { W, esPC, k } = useMedidas(), ref = useRef<HTMLDivElement>(null);
  const alto = Math.round((esPC ? 110 : 70) * k);
  usePausa(ref, on && !!W);
  const html = useMemo(() => {
    if (!W) return "";
    const paso = 70;
    let ola = `M0 ${alto - 6 * k}`;
    for (let x = 0; x <= W + paso; x += paso) ola += `Q${x + paso / 2} ${r1(alto - ((x / paso) % 2 ? 16 : 11) * k)} ${x + paso} ${r1(alto - 6 * k)}`;
    // el borde del suelo lleva una línea gris azulada: con los colores claros de la página, la nieve sola no se vería
    let s = `<svg class="nv-svg" width="${W}" height="${alto}" viewBox="0 0 ${W} ${alto}" style="position:absolute;left:0;top:0" aria-hidden="true">`
      + `<path d="${ola}L${W + paso} ${alto}L0 ${alto}Z" fill="${NIEVE}"/><path d="${ola}" fill="none" stroke="#C9D2E6" stroke-width="1.5"/></svg>`;
    const cosas: [number, "p" | "r", number, number?][] = esPC
      ? [[3, "p", 0.78], [7.5, "p", 1, 1], [12, "r", 0.3], [16, "p", 0.6], [21, "r", 0.24, 1], [79, "r", 0.26], [84, "p", 0.62], [88.5, "r", 0.3, 1], [92.5, "p", 0.95, 1], [97, "p", 0.7]]
      : [[4, "p", 0.8], [13, "p", 1, 1], [24, "r", 0.36], [76, "r", 0.32, 1], [87, "p", 0.95, 1], [96, "p", 0.72]];
    for (const [x, que, tamano, extra] of cosas) {
      const cx = W * x / 100, t = tamano * (alto - 6);
      let dib: string, w: number;
      if (que === "p") { dib = svgPino(Math.round(t), extra === 1, extra === 1); w = Math.round(t) * 60 / 90; }
      else { const a = Math.round(t * 2.2); dib = svgRegalo(a, extra ? VERDE : ROJO, extra ? ROJO : DORADO); w = a * 40 / 36; }
      s += `<div style="position:absolute;bottom:${Math.round(4 * k)}px;left:${Math.round(cx - w / 2)}px">${dib}</div>`;
    }
    return s;
  }, [W, esPC, k, alto]);
  if (!on || !W) return null;
  return (
    <>
      <div ref={ref} className="nv nv-pie" style={{ height: alto }} aria-hidden="true">
        <div className="nv-capa" dangerouslySetInnerHTML={{ __html: html }} />
        <Nevada cantidad={esPC ? 16 : 8} tam={(esPC ? 13 : 11) * k} color={COPO} />
      </div>
      <div style={{ height: alto }} aria-hidden="true" />
    </>
  );
}

/** Gorro de Papá Noel: en el logo del encabezado o en la lupa flotante del celular. El padre va en position relative.
    En la lupa va otro dibujo, más ancho (svgGorroLupa): arriba del botón redondo, con el borde de piel apoyado en el aro dorado. */
export function NvGorro({ en }: { en: "logo" | "lupa" }) {
  const on = useNavidad();
  if (!on || !NAVIDAD.GORROS) return null;
  const [dibujo, left, top, giro] = en === "logo" ? [svgGorro(24), -6, -13, -16] : [svgGorroLupa(70), -2, -27, -4];
  return <span className="nv nv-gorro" style={{ left, top, transform: `rotate(${giro}deg)` }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: dibujo }} />;
}
