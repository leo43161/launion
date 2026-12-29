"use client";
// El editor de contratos: una hoja A4 que se escribe como en Word y sale igual en el PDF (Imprimir › Guardar como PDF).
// Es Tiptap: al pegar desde Word conserva títulos, negritas, listas y tablas, y descarta lo que no sea texto con formato.
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { FontSize, TextStyle } from "@tiptap/extension-text-style";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, Node, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { dato, DATOS, espacios, firmasHtml, juntar, leerFirmas, separar, type Firma, type Hoja, type ValoresDocumento } from "@/lib/documentos";
import { FirmasDocumento } from "./FirmasDocumento";
import { Icono } from "./Icono";
import { LogosHoja, PanelLogo } from "./LogoDocumento";

/** Una tabla común, o la de las firmas: sin bordes y con la línea para firmar (.doc-hoja table[data-firmas]). */
const Tabla = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), firmas: { default: null, parseHTML: (el) => el.getAttribute("data-firmas"), renderHTML: (a) => (a.firmas === null ? {} : { "data-firmas": a.firmas }) } };
  },
});

declare module "@tiptap/core" {
  interface Storage { dato: { valores: ValoresDocumento } }
}

/** Un dato en la hoja: con la venta elegida, el suyo; si no, su nombre en la pantalla y un renglón vacío en el PDF (admin.css). */
function pintarDato(el: HTMLElement, clave: string, valores: ValoresDocumento) {
  const d = dato(clave)!, valor = valores[d.clave];
  el.className = "dato";
  el.dataset.dato = clave;
  el.title = `${d.texto}: se completa al elegir la venta`;
  el.style.setProperty("--ancho", `${d.ancho}mm`);
  el.textContent = valor || "";
  if (valor) delete el.dataset.vacio; else el.dataset.vacio = d.texto;
}
const DatoNodo = Node.create({
  name: "dato", group: "inline", inline: true, atom: true,
  addStorage: () => ({ valores: {} as ValoresDocumento }),
  addAttributes: () => ({ clave: { default: "cliente", parseHTML: (el) => el.getAttribute("data-dato"), renderHTML: (a) => ({ "data-dato": a.clave }) } }),
  parseHTML: () => [{ tag: "span[data-dato]", getAttrs: (el) => (dato(el.getAttribute("data-dato")) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) => ["span", HTMLAttributes, dato(node.attrs.clave)?.texto ?? ""],
  renderText: ({ node }) => dato(node.attrs.clave)?.texto ?? "",
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("span");
      pintarDato(dom, node.attrs.clave, this.storage.valores);
      return { dom, ignoreMutation: () => true };
    };
  },
});
const EXTENSIONES = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false }, code: false, codeBlock: false }),
  TextAlign.configure({ types: ["heading", "paragraph"] }), TextStyle, FontSize, DatoNodo,
  Tabla.configure({ resizable: false }), TableRow, TableHeader, TableCell,
  Placeholder.configure({ placeholder: "Escribí acá, o pegá el documento que ya tenés en Word…" }),
];

/** Las firmas donde está el cursor. null: no está en unas firmas. */
function firmasDe(editor: Editor): Firma[] | null {
  const x = editor.isActive("table") ? (editor.getAttributes("table").firmas as string | null) : null;
  if (x === null) return null;
  try { return leerFirmas(JSON.parse(x)); } catch { return []; }
}
const GRUPOS = [...new Set(DATOS.map((d) => d.grupo))];
const TAMANOS = ["9pt", "10pt", "11pt", "12pt", "14pt", "16pt", "18pt", "24pt"];
const RAYAS = { left: "M4 6h16M4 12h10M4 18h13", center: "M4 6h16M7 12h10M5.500 18h13", right: "M4 6h16M10 12h10M7 18h13", justify: "M4 6h16M4 12h16M4 18h16" };
const Raya = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

function Barra({ editor, conLogo, panel, alLogo, alFirmas }: { editor: Editor; conLogo: boolean; panel: boolean; alLogo: () => void; alFirmas: () => void }) {
  // Qué está marcado donde está el cursor. La barra se dibuja de nuevo solo cuando esto cambia
  const s = useEditorState({ editor, selector: ({ editor: e }) => ({
    estilo: ([1, 2, 3] as const).find((level) => e.isActive("heading", { level })) ?? 0,
    tamano: (e.getAttributes("textStyle").fontSize as string | undefined) ?? "",
    negrita: e.isActive("bold"), cursiva: e.isActive("italic"), subrayado: e.isActive("underline"), tachado: e.isActive("strike"),
    puntos: e.isActive("bulletList"), numeros: e.isActive("orderedList"), tabla: e.isActive("table"), firmas: firmasDe(e) !== null,
    lado: (["center", "right", "justify"] as const).find((x) => e.isActive({ textAlign: x })) ?? "left",
    deshacer: e.can().undo(), rehacer: e.can().redo(),
  }) });
  const con = () => editor.chain().focus();
  const boton = (texto: string, contenido: React.ReactNode, hacer: () => void, activo?: boolean, apagado = false) => (
    <button type="button" title={texto} aria-label={texto} aria-pressed={activo} disabled={apagado} onMouseDown={(e) => e.preventDefault()} onClick={hacer}>{contenido}</button>
  );
  return (
    <div className="doc-barra" role="toolbar" aria-label="Formato del texto">
      {boton("Deshacer (Ctrl+Z)", <Icono n="undo" />, () => con().undo().run(), undefined, !s.deshacer)}
      {boton("Rehacer (Ctrl+Y)", <span style={{ display: "block", transform: "scaleX(-1)" }}><Icono n="undo" /></span>, () => con().redo().run(), undefined, !s.rehacer)}
      <hr />
      <select className="select" aria-label="Estilo" value={s.estilo} onChange={(e) => { const level = Number(e.target.value); if (level) con().setHeading({ level: level as 1 | 2 | 3 }).run(); else con().setParagraph().run(); }}>
        <option value={0}>Texto</option><option value={1}>Título</option><option value={2}>Subtítulo</option><option value={3}>Título chico</option>
      </select>
      <select className="select" aria-label="Tamaño de la letra" value={s.tamano} onChange={(e) => { if (e.target.value) con().setFontSize(e.target.value).run(); else con().unsetFontSize().run(); }}>
        <option value="">Tamaño</option>{(s.tamano && !TAMANOS.includes(s.tamano) ? [s.tamano, ...TAMANOS] : TAMANOS).map((t) => <option key={t} value={t}>{t.replace("pt", "")}</option>)}
      </select>
      <hr />
      {boton("Negrita (Ctrl+B)", <b>N</b>, () => con().toggleBold().run(), s.negrita)}
      {boton("Cursiva (Ctrl+I)", <i>K</i>, () => con().toggleItalic().run(), s.cursiva)}
      {boton("Subrayado (Ctrl+U)", <u>S</u>, () => con().toggleUnderline().run(), s.subrayado)}
      {boton("Tachado", <s>T</s>, () => con().toggleStrike().run(), s.tachado)}
      <hr />
      {boton("Alinear a la izquierda", <Raya d={RAYAS.left} />, () => con().setTextAlign("left").run(), s.lado === "left")}
      {boton("Centrar", <Raya d={RAYAS.center} />, () => con().setTextAlign("center").run(), s.lado === "center")}
      {boton("Alinear a la derecha", <Raya d={RAYAS.right} />, () => con().setTextAlign("right").run(), s.lado === "right")}
      {boton("Justificar", <Raya d={RAYAS.justify} />, () => con().setTextAlign("justify").run(), s.lado === "justify")}
      <hr />
      {boton("Lista con puntos", <Raya d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />, () => con().toggleBulletList().run(), s.puntos)}
      {boton("Lista numerada", "1. 2.", () => con().toggleOrderedList().run(), s.numeros)}
      {boton("Línea que separa", "—", () => con().setHorizontalRule().run())}
      <hr />
      {boton("Agregar una tabla", "Tabla", () => con().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), undefined, s.tabla)}
      <select className="select" aria-label="Agregar un dato del cliente o de la venta" title="Un dato que se completa solo al elegir la venta" value="" onChange={(e) => con().insertContent({ type: "dato", attrs: { clave: e.target.value } }).run()}>
        <option value="" disabled>Dato del cliente</option>
        {GRUPOS.map((g) => <optgroup key={g} label={g}>{DATOS.filter((d) => d.grupo === g).map((d) => <option key={d.clave} value={d.clave}>{d.texto}</option>)}</optgroup>)}
      </select>
      {boton(s.firmas ? "Cambiar quién firma y qué datos se piden" : "Agregar las firmas donde está el cursor", s.firmas ? "Cambiar firmas" : "Firmas", alFirmas, undefined, s.tabla && !s.firmas)}
      <button type="button" title="El logo en la hoja y de fondo" aria-expanded={panel} aria-controls="doc-panel-logo" aria-pressed={conLogo} onClick={alLogo}>Logo</button>
      {s.firmas && boton("Quitar las firmas", "Quitar firmas", () => con().deleteTable().run())}
      {s.tabla && !s.firmas && <><hr />
        {boton("Agregar una fila abajo", "+ Fila", () => con().addRowAfter().run())}
        {boton("Agregar una columna a la derecha", "+ Columna", () => con().addColumnAfter().run())}
        {boton("Quitar esta fila", "− Fila", () => con().deleteRow().run())}
        {boton("Quitar esta columna", "− Columna", () => con().deleteColumn().run())}
        {boton("Quitar la tabla entera", "Quitar tabla", () => con().deleteTable().run())}
      </>}
    </div>
  );
}

/** contenido: lo guardado con lo que arranca (para abrir otro documento, cambiar la key). valores: los datos de la venta elegida.
    alCambiar: con lo que hay que guardar. alListo: cuando la hoja ya se puede imprimir. */
export default function EditorDocumento({ contenido, editable, valores, alCambiar, alListo }:
  { contenido: string; editable: boolean; valores: ValoresDocumento; alCambiar: (contenido: string) => void; alListo?: () => void }) {
  const [inicio] = useState(() => separar(contenido));
  const [hoja, setHoja] = useState<Hoja>(inicio.hoja);
  const [panel, setPanel] = useState(false);
  const [firmas, setFirmas] = useState<{ actuales: Firma[] | null } | null>(null); // la ventana de las firmas
  const texto = useRef(inicio.html);
  const editor = useEditor({
    extensions: EXTENSIONES, content: inicio.html, editable, immediatelyRender: false,
    editorProps: { attributes: { "aria-label": "Texto del documento", lang: "es-AR", spellcheck: "true" } },
    onUpdate: ({ editor: e }) => { texto.current = e.isEmpty ? "" : e.getHTML(); alCambiar(juntar(hoja, texto.current)); },
  });
  useEffect(() => {
    if (!editor) return;
    editor.storage.dato.valores = valores;
    editor.view.dom.querySelectorAll<HTMLElement>("[data-dato]").forEach((el) => pintarDato(el, el.dataset.dato!, valores));
  }, [editor, valores]);
  useEffect(() => { if (editor) alListo?.(); }, [editor]);

  const cambiarHoja = (h: Hoja) => { setHoja(h); alCambiar(juntar(h, texto.current)); };
  const ponerFirmas = (f: Firma[]) => {
    const con = editor!.chain().focus();
    if (firmas!.actuales) con.deleteTable();
    con.insertContent(firmasHtml(f) + (firmas!.actuales ? "" : "<p></p>")).run();
    setFirmas(null);
  };
  const { arriba, abajo, extra } = espacios(hoja);
  const margenes = { "--arriba": `${arriba}mm`, "--abajo": `${abajo}mm`, "--extra": `${extra}mm` } as React.CSSProperties;

  return (
    <>
      {editor && editable && (
        <div className="doc-fija">
          <Barra editor={editor} conLogo={hoja.primera.si || hoja.todas.si || hoja.fondo.si} panel={panel} alLogo={() => setPanel(!panel)} alFirmas={() => setFirmas({ actuales: firmasDe(editor) })} />
          {panel && <PanelLogo hoja={hoja} alCambiar={cambiarHoja} />}
        </div>
      )}
      {/* La tabla es para el papel: el navegador repite su cabecera y su pie en cada hoja, y ahí van los márgenes de arriba y abajo (admin.css) */}
      <div className="doc-visor"><div className="doc-lienzo" style={margenes}>
        <LogosHoja hoja={hoja} />
        <table className="doc-papel" role="presentation">
          <thead><tr><td /></tr></thead>
          <tbody><tr><td><div className="doc-hoja"><EditorContent editor={editor} /></div></td></tr></tbody>
          <tfoot><tr><td /></tr></tfoot>
        </table>
      </div></div>
      {firmas && <FirmasDocumento actuales={firmas.actuales} alPoner={ponerFirmas} alCerrar={() => setFirmas(null)} />}
    </>
  );
}
