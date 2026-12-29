// Lo que manda y devuelve la API PHP (api/rutas/*.php). Si cambia una consulta o un campo, se cambia acá
// y TypeScript marca cada pantalla que hay que ajustar.
// De MySQL, TINYINT llega como 0/1 y DECIMAL como texto ("850000.00"): por eso Bit y Monto. Los ids son números (AUTO_INCREMENT).

export type Bit = 0 | 1;
export type Monto = string;
export type Permiso = "*" | "catalogo.editar" | "precios.ver" | "usuarios.editar" | "ventas.crear" | "ventas.anular" | "ventas.reportes" | "caja.usar" | "caja.anular" | "configuracion.editar" | "taller.avanzar" | "taller.resolver";

export interface Usuario {
  id: number;
  empleado_id: number | null; // null = cuenta sin empleado (el admin inicial): al vender elige el vendedor
  nombre_usuario: string;
  nombre: string;
  rol: string;
  permisos: Permiso[];
  debe_cambiar_clave: boolean;
}

export interface Categoria {
  id: number;
  padre_id: number | null; // null = ambiente; con valor = tipo de mueble dentro de ese ambiente
  nombre: string;
  slug: string;
  publico: "casa" | "negocio" | null;
  orden: number;
  visible: Bit;
}

export interface Medidas {
  ancho_cm: number | null;
  alto_cm: number | null;
  profundidad_cm: number | null;
  diametro_cm: number | null;
  texto_medidas: string | null;
}

/** Fila de la lista del catálogo (catalogo_listar). */
export interface ProductoFila extends Medidas {
  id: number;
  categoria_id: number;
  nombre: string;
  codigo: string | null;
  visible: Bit;
  destacado: Bit;
  tiene_video: Bit;
  eliminado: Bit;
  foto: string | null;
  fotos: number;
  precio_web: Monto | null; // el monto: el fijo, o el mínimo si es "desde" o rango
  precio_local: Monto | null; // null sin el permiso precios.ver
}

export type TipoPrecio = "fijo" | "desde" | "rango";

export interface Precio {
  tipo_precio: TipoPrecio;
  monto: Monto;
  monto_hasta: Monto | null; // solo en rangos
}

/** Ficha completa (producto_ver). */
export interface Producto extends Medidas {
  id: number;
  categoria_id: number;
  ambiente_id: number;
  tipo: string;
  codigo: string | null;
  nombre: string;
  descripcion_corta: string | null;
  descripcion: string | null;
  variante: string | null;
  detalle_medidas: string | null;
  caracteristicas: string[];
  nota: string | null;
  mensaje_whatsapp: string | null;
  visible: Bit;
  destacado: Bit;
  url_modelo_3d: string | null;
  url_video: string | null;
  creado_en: string;
  actualizado_en: string | null;
  actualizado_por: number | null; // id del usuario
  eliminado_en: string | null;
  fotos: string[];
  precio_web: Precio | null;
  precio_local: Monto | null;
  presupuestos: { id: number; nombre: string; multiplicador: Monto; precio_final: Monto | null; costo: Monto }[]; // los vinculados a este modelo
}

/** Lo que recibe producto/guardar. Sin id = alta. Los textos vacíos se guardan como NULL. */
export interface ProductoGuardar {
  id: number | null;
  nombre: string;
  ambiente_id: number;
  tipo: string; // si no existe en el ambiente, la API lo crea
  codigo: string;
  descripcion_corta: string;
  variante: string;
  ancho_cm: number | null;
  alto_cm: number | null;
  profundidad_cm: number | null;
  diametro_cm: number | null;
  detalle_medidas: string;
  texto_medidas: string;
  caracteristicas: string[];
  nota: string;
  mensaje_whatsapp: string;
  visible: boolean;
  destacado: boolean;
  url_video: string;
  fotos: string[];
  precio_web: { tipo_precio: TipoPrecio; monto: number; monto_hasta: number | null } | null;
  precio_local: number | null; // se ignora sin el permiso precios.ver
}

export interface Vendedor {
  id: number;
  link_web: string;
  nombre: string;
  telefono: string | null; // 549 + área + número
}

export interface VendedorGuardar {
  id?: number;
  nombre: string;
  link_web: string;
  telefono: string;
}

/* ---------- colores de la web (catalogo.editar) ---------- */

/** Un color en el panel. visible = en stock: el que no está, no se ve en la web. codigo: el del proveedor, para pedirlo (la web no lo muestra). */
export interface Color {
  id: number;
  nombre: string;
  material_id: number | null;
  textura: string | null;
  codigo: string | null;
  descripcion: string | null;
  muestra: string | null; // foto de la textura
  fotos: string[]; // muebles o ambientes con el color
  visible: Bit;
}

/** Lo que recibe color/guardar. Sin id = color nuevo: queda primero. */
export type ColorGuardar = Omit<Color, "id" | "visible"> & { id?: number; visible: boolean };

/* ---------- plantillas de mensajes de WhatsApp (las usa cualquiera; editarlas: catalogo.editar) ---------- */

/** texto: con variables entre llaves ({nombre}, {precio}…), que completa lib/plantillas.ts. */
export interface Plantilla {
  id: number;
  nombre: string;
  texto: string;
}

/* ---------- presupuestos de fabricación ---------- */
// Total de un insumo = cantidad × costo unitario. Costo = suma (lo calcula la API). Precio = costo × multiplicador.

/** Fila de la lista (presupuestos_listar). multiplicador/precio_final son los de contado; *_lista, los de lista. */
export interface PresupuestoFila {
  id: number;
  nombre: string;
  grupo: string | null;
  producto_id: number | null; // modelo del catálogo vinculado
  producto: string | null; // su nombre
  url_foto: string | null;
  foto: string | null; // url_foto o, si no tiene, la primera del modelo vinculado
  multiplicador: Monto;
  multiplicador_lista: Monto;
  precio_final: Monto | null; // null = el calculado
  precio_final_lista: Monto | null;
  costo: Monto;
  ancho_cm: number | null; // medidas y características propias del mueble (para el mensaje de WhatsApp)
  alto_cm: number | null;
  profundidad_cm: number | null;
  texto_medidas: string | null;
  caracteristicas: string[];
  actualizado_en: string;
}

/** Pieza del despiece. */
export interface Corte {
  pieza: string | null;
  ancho_cm: Monto | null;
  alto_cm: Monto | null;
  cantidad: number;
  material: string | null;
}

export interface Insumo {
  insumo: string;
  cantidad: Monto;
  costo_unitario: Monto;
  porcentaje: Monto | null; // porcentual: la parte del total que entra en el costo. null = 100 %
}

/** Presupuesto completo (presupuesto_ver). */
export interface Presupuesto {
  id: number;
  nombre: string;
  grupo: string | null;
  producto_id: number | null;
  url_foto: string | null;
  notas: string | null;
  multiplicador: Monto; // contado
  multiplicador_lista: Monto;
  precio_final: Monto | null; // contado
  precio_final_lista: Monto | null;
  costo: Monto;
  ancho_cm: number | null; // medidas y características propias del mueble (para el mensaje de WhatsApp)
  alto_cm: number | null;
  profundidad_cm: number | null;
  texto_medidas: string | null;
  caracteristicas: string[];
  foto: string | null; // url_foto o, si no tiene, la primera del modelo vinculado
  codigo: string | null; // el código del modelo vinculado
  creado_en: string;
  actualizado_en: string | null;
  actualizado_por: number | null;
  cortes: Corte[];
  insumos: Insumo[];
}

/** Lo que recibe presupuesto/guardar. Sin id = alta. Las filas vacías no se guardan. */
export interface PresupuestoGuardar {
  id: number | null;
  nombre: string;
  grupo: string;
  producto_id: number | null;
  url_foto: string;
  notas: string;
  multiplicador: number; // contado
  multiplicador_lista: number;
  precio_final: number | null; // contado
  precio_final_lista: number | null;
  ancho_cm: number | null;
  alto_cm: number | null;
  profundidad_cm: number | null;
  texto_medidas: string;
  caracteristicas: string[];
  cortes: { pieza: string; ancho_cm: number | null; alto_cm: number | null; cantidad: number | null; material: string }[];
  insumos: { insumo: string; cantidad: number | null; costo_unitario: number | null; porcentaje: number | null }[];
}

/* ---------- usuarios (solo con usuarios.editar) ---------- */

export interface UsuarioFila {
  id: number;
  nombre_usuario: string;
  nombre: string; // "" si la cuenta no tiene empleado (el admin inicial)
  rol_id: number;
  rol: string;
  activo: Bit;
  debe_cambiar_clave: Bit;
  ultimo_ingreso_en: string | null;
}

export interface Rol {
  id: number;
  nombre: string;
  descripcion: string | null;
}

/** Empleado sin cuenta: al crear un usuario se puede elegir para no cargar dos veces a la misma persona. */
export interface EmpleadoLibre {
  id: number;
  nombre: string;
  puesto: string;
}

/** Lo que recibe usuario/guardar. Sin id = alta. La clave es obligatoria en el alta; al editar, vacía = no se cambia. */
export interface UsuarioGuardar {
  id: number | null;
  nombre: string;
  nombre_usuario: string;
  rol_id: number;
  clave: string;
  activo: boolean;
  empleado_id: number | null; // solo en el alta
}

/* ---------- ventas (ventas.crear; cancelar y anular cobros: ventas.anular) ---------- */
// Total = renglones − descuento, sin recargos de tarjeta. Saldo = total − pagado. El crédito de la casa cuenta como pagado
// (la deuda la siguen ellos con el Crédito Nº): "financiado" es esa parte.

export type EstadoVenta = "activa" | "pausa" | "cancelada" | "eliminada";
export type TipoEntrega = "envio" | "retiro";
export type EstadoCivil = "soltero" | "casado" | "union_convivencial" | "divorciado" | "viudo";
export type Frecuencia = "semanal" | "quincenal" | "mensual";
export type TipoMedio = "efectivo" | "transferencia" | "tarjeta_debito" | "tarjeta_credito" | "credito_casa" | "otro";

/** Fila de la lista (ventas_listar). */
export interface VentaFila {
  id: number;
  numero: number; // se muestra LU-0001: numeroVenta()
  codigo_seguimiento: string;
  vendido_en: string;
  fecha_entrega: string;
  tipo_entrega: TipoEntrega;
  estado: EstadoVenta;
  motivo_estado: string | null; // por qué está en pausa o cancelada
  total: Monto;
  pagado: Monto;
  financiado: Monto; // la parte en cuotas del crédito de la casa (ya cuenta en pagado)
  entregado_en: string | null;
  vendedor_id: number;
  vendedor: string;
  cliente_id: number;
  cliente: string;
  cliente_nombre: string; // solo el de pila, para los mensajes
  dni: string | null;
  telefono: string | null; // el principal
  telefonos: string | null; // todos, separados por un espacio: para buscar
  localidad: string | null;
  muebles: string | null; // "Cómoda · 2× Mesa de luz"
  items: MuebleVenta[];
}

/** Un mueble en las listas de ventas: qué es y en qué etapa del taller está. */
export interface MuebleVenta {
  id: number;
  nombre: string;
  cantidad: number;
  foto: string | null;
  tipo: string | null; // "Cómodas"; null = a medida
  posicion: number | null; // la etapa en curso; null = terminó todas
  etapa: string | null;
  etapas: number;
  ultimo_avance: string | null;
  problema: string | null;
}

export interface Direccion {
  id: number;
  tipo: "particular" | "comercial" | "entrega" | "otro"; // la del hogar es 'particular'; la del negocio, 'comercial'
  calle: string;
  numero: string | null;
  piso: string | null;
  departamento: string | null;
  barrio: string | null;
  localidad_id: number;
  localidad: string;
  provincia: string;
}

export interface Cliente {
  id: number;
  persona_id: number;
  tipo: "casa" | "negocio";
  margen_credito: Monto | null;
  nombre: string;
  apellido: string;
  dni: string | null;
  estado_civil: EstadoCivil | null;
  fecha_nacimiento: string | null;
  telefonos: { numero_completo: string; es_whatsapp: Bit }[]; // el primero es el principal
  email: string | null;
  direccion: Direccion | null;
  comercio: { nombre_comercio: string | null; rubro: string | null; direccion: Direccion | null } | null;
}

/* ---------- caja (el efectivo del showroom) ---------- */

/** Una caja: de que se abre hasta que se cierra. esperado = inicial + cobros + otros ingresos − egresos (cerrada: el que se guardó al cerrar). */
export interface CajaSesion {
  id: number;
  abierta_en: string;
  abierta_por: string;
  cerrada_en: string | null; // null = abierta
  cerrada_por: string | null;
  monto_inicial: Monto;
  cobros: Monto; // cobros en efectivo de las ventas, sin los anulados
  otros_ingresos: Monto;
  egresos: Monto;
  esperado: Monto;
  monto_contado: Monto | null;
  motivo_diferencia: string | null;
}

export interface CajaMovimiento {
  id: number;
  tipo: "ingreso" | "egreso";
  rubro: string;
  monto: Monto;
  descripcion: string | null;
  hora: string; // la del cobro, si es el de una venta
  creado_por: string;
  creado_por_id: number; // usuario: puede borrarlo él (o el Administrador), si la caja sigue abierta
  cobro_id: number | null; // el cobro en efectivo de una venta: entra solo
  anulado_en: string | null; // el cobro se anuló: no suma
  venta_id: number | null;
  venta_numero: number | null;
  cliente: string | null;
}

export interface CajaRubro { id: number; nombre: string; tipo: "ingreso" | "egreso" }

/** Un cliente en la agenda (clientes/agenda). Las cuentas no incluyen las ventas canceladas; pagado incluye lo financiado. */
export interface ClienteAgenda {
  id: number;
  nombre: string;
  dni: string | null;
  tipo: "casa" | "negocio";
  comercio: string | null;
  telefono: string | null; // el principal
  telefonos: string | null; // todos, separados por un espacio: para buscar
  localidad: string | null;
  compras: number;
  comprado: Monto;
  pagado: Monto;
  financiado: Monto; // la parte en cuotas del crédito de la casa (ya cuenta en pagado)
  ultima_compra: string | null;
  recordatorios: number; // pendientes
}

/** Nota de la ficha del cliente. Con recordar_el es un recordatorio; hecho_en, cuándo se cumplió. */
export interface NotaCliente {
  id: number;
  texto: string;
  recordar_el: string | null;
  hecho_en: string | null;
  hecho_por: string | null;
  creado_en: string;
  creado_por: string;
  creado_por_id: number; // usuario: puede borrarla él (o el Administrador)
}

/** Recordatorio pendiente, para "Para esta semana". */
export interface Recordatorio {
  id: number;
  cliente_id: number;
  cliente: string;
  telefono: string | null;
  texto: string;
  recordar_el: string;
  creado_por: string;
}

/** Resultado de la búsqueda por nombre, DNI o teléfono. */
export interface ClienteFila {
  id: number;
  nombre: string;
  dni: string | null;
  telefono: string | null;
  localidad: string | null;
}

export interface VentaItem {
  id: number;
  producto_id: number | null; // null = a medida
  presupuesto_id: number | null; // el presupuesto del que salió
  codigo: string | null;
  nombre: string;
  descripcion: string | null;
  cantidad: number;
  precio_unitario: Monto;
  precio_lista: Bit; // 1 = se vendió al precio de lista; 0 = al de contado
  notas_taller: string | null;
  url_foto: string | null; // la del presupuesto o la del catálogo
  adjuntos: string[]; // fotos o croquis del cliente
}

export interface Cobro {
  id: number;
  concepto: "sena" | "anticipo" | "saldo" | "pago_total" | "pago_a_cuenta";
  monto: Monto; // lo que cancela de la venta
  recargo_pct: Monto;
  recargo_monto: Monto;
  total_cobrado: Monto; // monto + recargo
  cuotas: number | null;
  monto_cuota: Monto | null;
  frecuencia_cuotas: Frecuencia | null;
  fecha_primer_vencimiento: string | null;
  referencia: string | null; // Nº de operación, cupón o Crédito Nº
  cobrado_en: string;
  anulado_en: string | null;
  motivo_anulacion: string | null;
  medio: string;
  medio_tipo: TipoMedio;
  medio_pago_id: number;
  cuenta: string | null;
  cuenta_bancaria_id: number | null;
  posnet: string | null;
  posnet_plan_id: number | null;
  cobrado_por: string;
}

/** La venta completa (venta_ver). */
/** Un mueble de una venta sin seguimiento, con las etapas que le tocan: para elegir en cuál está al activarlo. */
export interface MuebleOpciones {
  id: number;
  nombre: string;
  cantidad: number;
  foto: string | null;
  etapas: { posicion: number; nombre: string }[];
}

export interface Venta {
  id: number;
  numero: number;
  codigo_seguimiento: string;
  seguimiento: boolean; // sus muebles están en el taller y el cliente la puede seguir. Las de antes del taller, no
  cliente_id: number;
  vendedor_id: number;
  vendedor: string;
  vendido_en: string;
  fecha_entrega: string;
  tipo_entrega: TipoEntrega;
  direccion_entrega: Direccion | null; // null si retira
  estado: EstadoVenta;
  motivo_estado: string | null;
  subtotal: Monto;
  descuento_pct: Monto; // descuento porcentual sobre el subtotal
  descuento: Monto; // descuento de monto fijo
  total: Monto;
  pagado: Monto;
  financiado: Monto;
  notas: string | null;
  entregado_en: string | null;
  cancelado_en: string | null;
  cliente: Cliente;
  items: VentaItem[];
  cobros: Cobro[];
  historial: { texto: string; creado_en: string; usuario: string }[];
}

export interface PlanVenta { id: number; posnet: string; tipo_tarjeta: TipoTarjeta; marca_tarjeta: string | null; cuotas: number; recargo_pct: Monto }

/** Las listas del formulario (venta/nueva). */
export interface OpcionesVenta {
  localidades: Omit<Localidad, "codigo_postal">[];
  medios: { id: number; nombre: string; tipo: TipoMedio }[];
  cuentas: { id: number; nombre: string }[];
  planes: PlanVenta[];
  vendedores: { id: number; nombre: string }[];
  rubros: string[];
  caja_abierta: boolean; // el efectivo entra a la caja abierta; si no hay, a la próxima que se abra
}

export interface DireccionGuardar { calle: string; numero: string; piso: string; departamento: string; barrio: string; localidad_id: number | null; localidad_nueva?: string; provincia_nueva?: string }
/** Un pago: anticipo al vender o cobro después. Con transferencia, la cuenta; con tarjeta, el plan del posnet (da el recargo). */
export interface PagoGuardar { medio_pago_id: number; monto: number | null; cuenta_bancaria_id: number | null; posnet_plan_id: number | null; referencia: string }

/** Lo que recibe venta/guardar. cliente.id null = cliente nuevo (si el DNI ya existe, es esa persona). */
export interface VentaGuardar {
  vendedor_id: number | null;
  cliente: {
    id: number | null;
    nombre: string;
    apellido: string;
    dni: string;
    estado_civil: EstadoCivil | "";
    fecha_nacimiento: string;
    telefonos: { numero_completo: string; es_whatsapp: boolean }[];
    email: string;
    direccion: DireccionGuardar;
    margen_credito: number | null;
    tipo: "casa" | "negocio";
    comercio: { nombre_comercio: string; rubro: string; direccion: DireccionGuardar } | null;
  };
  items: { id: number; producto_id: number | null; presupuesto_id: number | null; codigo: string; nombre: string; descripcion: string; cantidad: number | null; precio_unitario: number | null; precio_lista: Bit; notas_taller: string; adjuntos: string[] }[];
  fecha_entrega: string;
  tipo_entrega: TipoEntrega;
  entrega_a: "particular" | "comercial"; // con envío, a qué dirección va: la del hogar o la del comercio
  seguimiento: boolean; // si entra al taller. Al editar no cambia nada: se activa o se quita desde la venta
  descuento_pct: number | null; // descuento porcentual sobre el subtotal
  descuento: number | null; // descuento de monto fijo
  notas: string;
  pagos: PagoGuardar[];
  credito: { cuotas: number | null; monto_cuota: number | null; recargo_pct: number; frecuencia_cuotas: Frecuencia | ""; fecha_primer_vencimiento: string; referencia: string } | null;
}

/** Lo que recibe venta/editar: como el alta pero sin el plan de pago (los cobros no se tocan, se corrigen en Pagos). */
// Al editar también se corrigen los anticipos (pagos) y la financiación (credito): como el alta, más el id.
export type VentaEditar = VentaGuardar & { id: number }; // items[].id: el del mueble ya guardado (conserva lo que cargó el taller); 0 = nuevo

/* ---------- taller (con taller.avanzar; ver la fabricación de una venta, también con ventas.crear) ---------- */

/** Una etapa de un recorrido (taller_recorridos). */
export interface EtapaRecorrido {
  recorrido_id: number;
  recorrido: string; // "Melamina y MDF", "Tapicería"
  posicion: number;
  nombre: string;
  corto: string; // para los filtros: "Corte"
}

/** Un mueble vendido, como lo ve el taller: sin precios, y del cliente solo el nombre de pila y la localidad. */
export interface MuebleTaller extends Medidas {
  id: number; // el de ventas_items
  venta_id: number;
  numero: number;
  estado: EstadoVenta;
  motivo_estado: string | null;
  fecha_entrega: string;
  tipo_entrega: TipoEntrega;
  entregado_en: string | null; // el de la venta
  cliente: string;
  localidad: string | null;
  nombre: string;
  codigo: string | null;
  descripcion: string | null;
  cantidad: number;
  foto: string | null;
  notas_taller: string | null;
  extras: string[];
  notas_terminacion: string | null;
  material: string | null;
  color: string | null;
  color_secundario: string | null;
  recorrido_id: number | null;
  recorrido: string | null;
  posicion: number | null; // la etapa actual; null = ya pasó por todas (o no tiene)
  etapa: string | null;
  corto: string | null;
  etapas: number; // cuántas tiene su recorrido
  ultimo_avance: string; // cuándo terminó la última etapa (o la fecha de la venta)
  problema: string | null; // el último sin resolver
}

export interface PasoMueble {
  id: number;
  posicion: number;
  nombre: string;
  estado: "pendiente" | "en_curso" | "terminada" | "salteada";
  iniciado_en: string | null;
  terminado_en: string | null;
  terminado_por: string | null;
  nota: string | null;
  fotos: string[];
}

export interface ProblemaMueble {
  id: number;
  texto: string;
  reportado_en: string;
  reportado_por: string;
  resuelto_en: string | null; // null = sigue abierto
  resuelto_por: string | null;
}

export type MuebleDetalle = MuebleTaller & { pasos: PasoMueble[]; problemas: ProblemaMueble[]; adjuntos: string[] };

/* ---------- configuración del negocio (solo con configuracion.editar) ---------- */

export interface CuentaBancaria {
  id: number;
  nombre: string; // nombre corto: Macro, Mercado Pago
  banco: string | null;
  titular: string | null;
  cbu_cvu: string | null;
  alias: string | null;
  activo: Bit;
}

export type TipoTarjeta = "debito" | "credito";

/** Recargo de un posnet según la tarjeta y las cuotas. */
export interface PlanPosnet {
  id: number;
  posnet_id: number;
  tipo_tarjeta: TipoTarjeta;
  marca_tarjeta: string | null; // null = todas
  cuotas: number;
  recargo_pct: Monto;
  activo: Bit;
}

export interface Posnet {
  id: number;
  nombre: string;
  proveedor: string | null;
  cuenta_liquidacion_id: number | null;
  activo: Bit;
  planes: PlanPosnet[];
}

export interface Localidad {
  id: number;
  nombre: string;
  provincia: string;
  codigo_area: string | null; // sin el 0: "381"
  codigo_postal: string | null;
}

export interface Configuracion {
  cuentas: CuentaBancaria[];
  posnets: Posnet[];
  localidades: Localidad[];
}

/** Un contrato o condiciones (api/rutas/documentos.php). contenido: el HTML del editor. */
export interface DocumentoFila { id: number; nombre: string; creado_en: string; actualizado_en: string; actualizado_por: string | null }
export interface Documento extends DocumentoFila { contenido: string }

/** Las plantillas de etapas del taller y cuál usa cada categoría (null = la de su ambiente o la predeterminada). */
export interface PlantillaEtapas {
  id: number;
  nombre: string;
  descripcion: string | null;
  es_predeterminado: Bit;
  en_fabricacion: number; // cuántos muebles la están usando ahora
  pasos: { id: number; nombre: string; nombre_corto: string | null; texto_cliente: string | null }[];
}
export interface EtapasConfig {
  plantillas: PlantillaEtapas[];
  categorias: { id: number; padre_id: number | null; nombre: string; plantilla_id: number | null; productos: number }[];
  productos: { id: number; nombre: string; plantilla_id: number }[]; // los modelos que no van con la de su tipo
}

/** Cada lista se manda completa: sin id = nueva; la que no viene se borra (o se desactiva si ya la usa una venta). */
export interface CuentaGuardar { id?: number; nombre: string; banco: string; titular: string; cbu_cvu: string; alias: string; activo: boolean }
export interface PosnetGuardar {
  id?: number;
  nombre: string;
  proveedor: string;
  cuenta_liquidacion_id: number | null;
  activo: boolean;
  planes: { id?: number; tipo_tarjeta: TipoTarjeta; marca_tarjeta: string; cuotas: number | null; recargo_pct: number | null; activo: boolean }[];
}
export interface LocalidadGuardar { id?: number; nombre: string; provincia: string; codigo_area: string; codigo_postal: string }

/* ---------- web pública (ruta "web", sin token) ---------- */

/** Ambiente con los tipos de mueble que tienen modelos visibles, en orden. */
export interface AmbienteWeb {
  slug: string;
  nombre: string;
  publico: "casa" | "negocio";
  frase: string | null;
  portada: string | null;
  tipos: string[];
}

/** Modelo visible, con sus fotos y el precio de la lista Web (null = "Consultar"). */
export interface ModeloWeb extends Medidas {
  id: number;
  ambiente: string; // slug del ambiente
  tipo: string;
  nombre: string;
  codigo: string | null;
  descripcion_corta: string | null;
  variante: string | null;
  detalle_medidas: string | null;
  caracteristicas: string[];
  nota: string | null;
  mensaje_whatsapp: string | null;
  url_video: string | null;
  destacado: Bit;
  fotos: string[];
  precio: Precio | null;
}

/** Trabajo realizado. El título es "<tipo> <número>": "Placard a medida 03". */
export interface TrabajoWeb {
  id: number;
  titulo: string;
  fotos: string[];
}

/** Lo que ve el cliente de su compra (/seguimiento/). Sin precios, apellido ni nada interno del taller. */
export interface PedidoWeb {
  numero: number;
  codigo: string; // el del link
  cliente: string; // solo el nombre
  estado: EstadoVenta;
  vendido_en: string;
  fecha_entrega: string;
  tipo_entrega: "envio" | "retiro";
  entregado_en: string | null;
  muebles: MuebleWeb[];
}
export interface MuebleWeb extends Medidas {
  id: number;
  nombre: string;
  cantidad: number;
  foto: string | null;
  color: string | null;
  color_secundario: string | null;
  pasos: { id: number; nombre: string; texto: string | null; estado: "pendiente" | "en_curso" | "terminada"; terminado_en: string | null; fotos: string[] }[];
}

/** Color en stock, para la página Colores (sin proveedor: la web no los nombra). muestra: la foto de la textura; fotos: muebles o ambientes con el color. */
export interface ColorWeb {
  id: number;
  nombre: string;
  material: string | null; // Melamina, Polímero…
  textura: string | null;
  descripcion: string | null;
  muestra: string | null;
  fotos: string[];
}

/** Respuesta de cada ruta. */
export interface Respuestas {
  "auth/ingresar": { token: string };
  "auth/yo": { usuario: Usuario };
  "auth/clave": { ok: true };
  catalogo: { categorias: Categoria[]; productos: ProductoFila[] };
  producto: { producto: Producto };
  "producto/guardar": { id: number };
  "producto/estado": { ok: true };
  colores: { colores: Color[]; materiales: { id: number; nombre: string }[] }; // colores en el orden de la web
  "color/guardar": Respuestas["colores"];
  "color/estado": { ok: true };
  "colores/orden": { ok: true };
  "precios/modelos": { cambiados: number }; // precios cambiados (un modelo con web y local cuenta 2)
  "precios/presupuestos": { cambiados: number };
  plantillas: { plantillas: Plantilla[] }; // en orden
  "plantillas/guardar": { plantillas: Plantilla[] };
  vendedores: { vendedores: Vendedor[] };
  "vendedores/guardar": { vendedores: Vendedor[] };
  presupuestos: { presupuestos: PresupuestoFila[]; insumos: { insumo: string; costo_unitario: Monto }[] }; // insumos: el último costo de cada uno
  presupuesto: { presupuesto: Presupuesto };
  "presupuesto/guardar": { id: number };
  "presupuesto/eliminar": { ok: true };
  usuarios: { usuarios: UsuarioFila[]; roles: Rol[]; empleados: EmpleadoLibre[] };
  "usuario/guardar": { id: number };
  "usuario/eliminar": { eliminado: boolean }; // false = tenía cambios a su nombre: quedó desactivado
  ventas: { ventas: VentaFila[] };
  venta: { venta: Venta };
  "venta/nueva": OpcionesVenta;
  "venta/guardar": { id: number; numero: number; codigo_seguimiento: string; seguimiento: boolean };
  "venta/editar": { id: number; numero: number };
  "venta/eliminar": { ok: true };
  "venta/cobro": { ok: true };
  "venta/anular-cobro": { ok: true };
  "venta/estado": { ok: true };
  "venta/etapas": { muebles: MuebleOpciones[] };
  "venta/seguimiento": { ok: true };
  clientes: { clientes: ClienteFila[] };
  cliente: { cliente: Cliente; ventas: { id: number; numero: number }[] }; // sus ventas anteriores
  "clientes/agenda": { clientes: ClienteAgenda[]; recordatorios: Recordatorio[]; entregas: VentaFila[] }; // entregas: las que falta entregar
  "cliente/ficha": { cliente: Cliente; ventas: VentaFila[]; notas: NotaCliente[] };
  "cliente/guardar": { ok: true };
  // sesion: la abierta, la de ?id= o, si no hay abierta, la última. pendientes: cobros en efectivo que entran al abrir la próxima
  caja: { sesion: CajaSesion | null; movimientos: CajaMovimiento[]; otros_medios: { medio: string; cobros: number; total: Monto }[]; pendientes: { cobros: number; total: Monto }; rubros: CajaRubro[] };
  "caja/historial": { cajas: CajaSesion[] };
  "caja/abrir": { id: number };
  "caja/movimiento": { ok: true };
  "caja/movimiento/eliminar": { ok: true };
  "caja/cerrar": { id: number };
  "cliente/nota": { id: number };
  "cliente/nota/estado": { ok: true };
  "cliente/nota/eliminar": { ok: true };
  taller: { etapas: EtapaRecorrido[]; muebles: MuebleTaller[] };
  // ?id=<venta> o ?item=<mueble>: todos los de esa venta. seguimiento: para mandarle el link al cliente; null para quien no ve las ventas (el taller)
  "taller/venta": { muebles: MuebleDetalle[]; seguimiento: { codigo: string; nombre: string } | null };
  "taller/avanzar": { ok: true };
  "taller/deshacer": { ok: true };
  "taller/problema": { ok: true };
  "taller/problema/resolver": { ok: true };
  configuracion: Configuracion;
  "configuracion/cuentas": Configuracion;
  "configuracion/posnets": Configuracion;
  "configuracion/localidades": Configuracion;
  documentos: { documentos: DocumentoFila[] };
  documento: { documento: Documento };
  "documento/guardar": { id: number };
  "documento/estado": { ok: true };
  "configuracion/etapas": EtapasConfig;
  "configuracion/etapas/guardar": EtapasConfig;
  "configuracion/etapas/quitar": EtapasConfig;
  "configuracion/etapas/uso": EtapasConfig;
  web: { ambientes: AmbienteWeb[]; modelos: ModeloWeb[]; trabajos: TrabajoWeb[]; colores: ColorWeb[]; vendedores: Record<string, string> }; // vendedores: link → WhatsApp
  seguimiento: { pedido: PedidoWeb };
}

/** Cuerpo de las rutas POST; las que no están acá son GET. La subida de archivos va aparte: subir(). */
export interface Pedidos {
  "auth/ingresar": { usuario: string; clave: string };
  "auth/clave": { actual: string; nueva: string };
  "producto/guardar": ProductoGuardar;
  "producto/estado": { id: number; visible?: Bit; eliminado?: Bit };
  "color/guardar": ColorGuardar;
  "color/estado": { id: number; visible: Bit };
  "colores/orden": { ids: number[] };
  "plantillas/guardar": { plantillas: (Omit<Plantilla, "id"> & { id?: number })[] }; // la lista entera: la que no viene se borra
  // Subir precios en bloque: porcentaje 10 = × 1,10; redondear: para arriba a $ 1.000 (si no, a pesos enteros)
  "precios/modelos": { ids: number[]; porcentaje: number; redondear: boolean; listas: ("web" | "local")[] };
  "precios/presupuestos": { ids: number[]; porcentaje: number; redondear: boolean };
  "vendedores/guardar": { vendedores: VendedorGuardar[] };
  "presupuesto/guardar": PresupuestoGuardar;
  "presupuesto/eliminar": { id: number };
  "usuario/guardar": UsuarioGuardar;
  "usuario/eliminar": { id: number };
  "venta/guardar": VentaGuardar;
  "venta/editar": VentaEditar;
  "venta/eliminar": { id: number; motivo: string };
  "venta/cobro": PagoGuardar & { venta_id: number };
  "venta/anular-cobro": { cobro_id: number; motivo: string };
  "venta/seguimiento": { id: number; activar: boolean; etapas?: { item_id: number; posicion: number }[]; borrar_avance?: boolean };
  "venta/estado": { id: number; estado?: EstadoVenta; motivo?: string; fecha_entrega?: string; entregada?: boolean };
  "cliente/guardar": VentaGuardar["cliente"]; // con id: los datos del cliente desde su ficha
  "caja/abrir": { monto_inicial: number | null };
  "caja/movimiento": { tipo: "ingreso" | "egreso"; caja_rubro_id: number; monto: number | null; descripcion: string };
  "caja/movimiento/eliminar": { id: number };
  "caja/cerrar": { monto_contado: number | null; motivo: string };
  "cliente/nota": { cliente_id: number; texto: string; recordar_el: string }; // recordar_el "" = nota sin recordatorio
  "cliente/nota/estado": { id: number; hecha: boolean };
  "cliente/nota/eliminar": { id: number };
  "taller/avanzar": { item_id: number; posicion: number; saltear?: boolean; nota?: string; foto?: string | null }; // posicion: la etapa que termina
  "taller/deshacer": { item_id: number; posicion: number };
  "taller/problema": { item_id: number; texto: string };
  "taller/problema/resolver": { id: number };
  "configuracion/cuentas": { cuentas: CuentaGuardar[] };
  "configuracion/posnets": { posnets: PosnetGuardar[] };
  "configuracion/localidades": { localidades: LocalidadGuardar[] };
  "documento/guardar": { id?: number; nombre: string; contenido: string };
  "documento/estado": { id: number; eliminado: Bit };
  "configuracion/etapas/guardar": { id?: number; nombre: string; descripcion: string; pasos: { id?: number; nombre: string; nombre_corto: string; texto_cliente: string }[] };
  "configuracion/etapas/quitar": { id: number };
  "configuracion/etapas/uso": { predeterminada: number; categorias: { id: number; plantilla_id: number | null }[]; productos: { id: number; plantilla_id: number }[] }; // productos: la lista completa
  seguimiento: { codigo: string };
}
