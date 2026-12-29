// Lo que se edita de un presupuesto. Lo comparten las dos vistas del editor (formulario y planilla): cambiar de una a otra no pierde nada.
// Todo se guarda como texto, como lo escribe la persona. Se convierte al calcular y al guardar.
import { dec, parseDec } from "./formato";

export interface FilaCorte { pieza: string; ancho_cm: string; alto_cm: string; cantidad: string; material: string; k: string }
export interface FilaInsumo { insumo: string; cantidad: string; costo_unitario: string; porcentaje: string; k: string }
export interface Formulario {
  nombre: string;
  grupo: string;
  producto_id: string;
  url_foto: string;
  notas: string;
  ancho_cm: string;
  alto_cm: string;
  profundidad_cm: string;
  texto_medidas: string;
  caracteristicas: string; // una por línea
  multiplicador: string; // contado
  multiplicador_lista: string;
  precio_final: string; // contado
  precio_final_lista: string;
  cortes: FilaCorte[];
  insumos: FilaInsumo[];
}

const clave = () => String(Math.random());
export const corteVacio = (): FilaCorte => ({ pieza: "", ancho_cm: "", alto_cm: "", cantidad: "1", material: "", k: clave() });
export const insumoVacio = (): FilaInsumo => ({ insumo: "", cantidad: "", costo_unitario: "", porcentaje: "", k: clave() });

/** Los materiales que van por placa: en el Excel su cantidad se escribe en porcentaje (65 % = 0,65 de placa). */
export const esPlaca = (insumo: string) => /^\s*(melamina|mdf|aglo|fibro|placa)/i.test(insumo);

/** Lo que se escribe en CANT. → lo que se guarda: "65%" → "0,65". En una placa, "65" también es 65 % (nadie usa 65 placas); "1" es una placa entera. */
export function leerCantidad(texto: string, placa: boolean): string {
  const v = parseDec(texto.replace("%", ""));
  if (v == null || !Number.isFinite(v)) return texto;
  return texto.includes("%") || (placa && v >= 10) ? dec(v / 100) : texto;
}
/** Y al revés, para mostrarla: "0,65" de melamina → "65%". */
export function verCantidad(texto: string, placa: boolean): string {
  const v = parseDec(texto);
  return placa && v != null && Number.isFinite(v) ? `${dec(v * 100)}%` : texto;
}
