// Íconos y logo: un solo <svg> con todos los símbolos (<Sprite/>, una vez por página) y <use> en cada uso.
// Los mismos trazos del panel anterior (muebleria/assets/js/ui.js).

const P = (d: string) => `<path d="${d}"/>`;
const ICONOS = {
  home: P("M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9"),
  plus: P("M12 5v14M5 12h14"),
  catalog: P("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"),
  users: P("M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M20 19v-1a4 4 0 0 0-3-3.9M15 3.2a4 4 0 0 1 0 7.6") + `<circle cx="9" cy="7" r="4"/>`,
  search: `<circle cx="11" cy="11" r="7"/>` + P("m20 20-3.5-3.5"),
  logout: P("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"),
  right: P("m9 6 6 6-6 6"),
  x: P("M6 6l12 12M18 6 6 18"),
  check: P("m5 12.5 4.2 4.2L19 7"),
  alert: P("M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"),
  image: P("M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4") + `<circle cx="15.5" cy="9" r="1.5"/>`,
  upload: P("M12 16V4M7 9l5-5 5 5M4 20h16"),
  eye: P("M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z") + `<circle cx="12" cy="12" r="3"/>`,
  eyeoff: P("M3 3l18 18M10.6 10.6a3 3 0 0 0 4.2 4.2M9.9 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"),
  up: P("m6 15 6-6 6 6"),
  trash: P("M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"),
  undo: P("M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3"),
  sun: `<circle cx="12" cy="12" r="4"/>` + P("M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"),
  moon: P("M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"),
  menu: P("M4 7h16M4 12h16M4 17h16"),
  link: P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"),
  ext: P("M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"),
  calc: `<rect x="5" y="3" width="14" height="18" rx="2"/>` + P("M8.5 7h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"),
  key: `<circle cx="8" cy="15" r="4"/>` + P("M10.8 12.2 20 3M17 6l3 3M14.5 8.5l2 2"),
  ia: P("M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"),
  doc: P("M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7"),
  copy: `<rect x="9" y="9" width="11" height="11" rx="2"/>` + P("M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"),
  edit: P("M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"),
  orders: P("M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"),
  cash: P("M3 7h18v10H3zM7 12h.01M17 12h.01") + `<circle cx="12" cy="12" r="2.5"/>`,
  settings: `<circle cx="12" cy="12" r="3"/>` + P("M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"),
  left: P("m15 6-6 6 6 6"),
  chat: P("M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5Z"),
  print: P("M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z"),
  pause: P("M9 5v14M15 5v14"),
  play: P("m7 4 13 8-13 8z"),
  ban: `<circle cx="12" cy="12" r="9"/>` + P("m5.6 5.6 12.8 12.8"),
  info: `<circle cx="12" cy="12" r="9"/>` + P("M12 11v6M12 7.5v.5"),
  truck: P("M2 6h12v10H2zM14 9h4l3 3v4h-7z") + `<circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>`,
  store: P("M4 9l1-5h14l1 5M4 9v11h16V9M4 9h16M9 20v-6h6v6"),
  more: `<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>`,
  calendar: P("M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"),
  tool: P("M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"),
  camera: P("M4 7h3l2-3h6l2 3h3v13H4z") + `<circle cx="12" cy="13" r="4"/>`,
  skip: P("M5 5l9 7-9 7zM18 5v14"),
  // El logo de WhatsApp (simple-icons), relleno: los demás son de trazo
  whatsapp: `<path fill="currentColor" stroke="none" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>`,
};
export type NombreIcono = keyof typeof ICONOS;

const LOGO = `<linearGradient id="lu-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2D58A"/><stop offset=".45" stop-color="#D6A548"/><stop offset="1" stop-color="#A9782C"/></linearGradient>
<linearGradient id="lu-bronze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C6B5D"/><stop offset="1" stop-color="#4A3E35"/></linearGradient>
<symbol id="lu-mark" viewBox="0 0 320 460"><g><path d="M91.7 34.7 L144.2 76.7 L144.2 316.9 L202.6 346.7 L255.5 315.2 L255.5 69.5 L310.5 33.8 L310.5 331.2 L196.3 393.8 L91.7 335 Z" fill="url(#lu-bronze)" stroke="#231E1A" stroke-width="7"/><path d="M27.8 7 L69.4 32.2 L69.4 337.9 L183.2 401.6 L183.2 451.7 L27.8 364.2 Z" fill="url(#lu-gold)" stroke="#231E1A" stroke-width="7"/><g stroke="#231E1A" stroke-width="1.6" fill="none"><path d="M37.1 15.4 L37.1 386.6 M45.1 20 L45.1 395.9"/><path d="M6.4 335.4 L179.9 433.7 M14.4 347 L179.9 440"/></g></g></symbol>`;

const SIMBOLOS = Object.entries(ICONOS)
  .map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`)
  .join("") + LOGO;

export const Sprite = () => (
  <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
    <defs dangerouslySetInnerHTML={{ __html: SIMBOLOS }} />
  </svg>
);

export const Icono = ({ n, className = "" }: { n: NombreIcono; className?: string }) => (
  <svg className={`i ${className}`} aria-hidden="true"><use href={`#i-${n}`} /></svg>
);

export const Logo = ({ alto = 34, className = "" }: { alto?: number; className?: string }) => (
  <svg className={className} viewBox="0 0 320 460" style={{ height: alto, width: "auto" }} aria-hidden="true"><use href="#lu-mark" /></svg>
);
