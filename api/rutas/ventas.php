<?php
/* Ventas: el formulario de 5 pasos, la ficha de cada venta y sus cobros. Pide ventas.crear (Vendedor y Administrador).
   Cancelar una venta o anular un cobro pide ventas.anular (solo el Administrador, por "*").
   Total = suma de los renglones − descuento, sin recargos de tarjeta. Saldo = total − cobros no anulados.
   El crédito de la casa es un cobro más con los datos de la ficha (cuotas, valor, frecuencia, fecha de inicio, Crédito Nº):
   la deuda la siguen ellos en su sistema, así que para la app lo financiado queda cubierto (FINANCIADO_SQL lo muestra aparte). */

const PAGADO_SQL = '(SELECT COALESCE(SUM(co.monto), 0) FROM cobros co WHERE co.venta_id = v.id AND co.anulado_en IS NULL)';
const FINANCIADO_SQL = "(SELECT COALESCE(SUM(co.monto), 0) FROM cobros co JOIN medios_pago m ON m.id = co.medio_pago_id
  WHERE co.venta_id = v.id AND co.anulado_en IS NULL AND m.tipo = 'credito_casa')";
const ESTADOS_CIVILES = ['soltero', 'casado', 'union_convivencial', 'divorciado', 'viudo'];

function ventas_listar() {
  exigir('ventas.crear');
  // ponytail: trae todas y la pantalla filtra; paginar cuando pasen de unos miles
  salir(['ventas' => ventas_con_muebles()]);
}

/** ventas_filas, cada una con sus muebles (MuebleVenta en lib/tipos.ts): la lista de ventas, la ficha del cliente y las entregas de la semana. */
function ventas_con_muebles($donde = '1', $params = []) {
  $ventas = ventas_filas($donde, $params);
  // Cada mueble con su tipo y la etapa en la que está. El tipo sale del modelo o, si es un presupuesto sin modelo, de su grupo ("Cómodas")
  $items = consulta("SELECT i.venta_id, i.id, i.nombre, i.cantidad, i.url_foto AS foto, COALESCE(c.nombre, NULLIF(TRIM(pr.grupo), '')) AS tipo,
      e.posicion, e.nombre AS etapa, (SELECT COUNT(*) FROM items_etapas x WHERE x.venta_item_id = i.id) AS etapas,
      (SELECT MAX(x.terminado_en) FROM items_etapas x WHERE x.venta_item_id = i.id) AS ultimo_avance,
      (SELECT ip.texto FROM items_problemas ip WHERE ip.venta_item_id = i.id AND ip.resuelto_en IS NULL ORDER BY ip.reportado_en DESC, ip.id DESC LIMIT 1) AS problema
    FROM ventas_items i JOIN ventas v ON v.id = i.venta_id
      LEFT JOIN presupuestos pr ON pr.id = i.presupuesto_id
      LEFT JOIN productos p ON p.id = COALESCE(i.producto_id, pr.producto_id)
      LEFT JOIN categorias c ON c.id = p.categoria_id
      LEFT JOIN items_etapas e ON e.venta_item_id = i.id AND e.estado = 'en_curso'
    WHERE v.estado <> 'eliminada' AND ($donde) ORDER BY i.id", $params)->fetchAll();
  $de = [];
  foreach ($items as $i) { $venta = $i['venta_id']; unset($i['venta_id']); $de[$venta][] = $i; }
  foreach ($ventas as &$v) $v['items'] = $de[$v['id']] ?? [];
  unset($v);
  return $ventas;
}

/** Las filas de la lista de ventas (VentaFila en lib/tipos.ts). $donde filtra, sobre la venta v. */
function ventas_filas($donde = '1', $params = []) {
  return consulta("SELECT v.id, v.numero, v.codigo_seguimiento, v.vendido_en, v.fecha_entrega, v.tipo_entrega, v.estado, v.motivo_estado, v.total, v.entregado_en, v.vendedor_id, v.cliente_id,
      TRIM(CONCAT_WS(' ', pe.nombre, pe.apellido)) AS cliente, pe.nombre AS cliente_nombre, pe.dni,
      (SELECT t.numero_completo FROM telefonos t WHERE t.persona_id = pe.id ORDER BY t.es_principal DESC, t.id LIMIT 1) AS telefono,
      (SELECT GROUP_CONCAT(t.numero_completo SEPARATOR ' ') FROM telefonos t WHERE t.persona_id = pe.id) AS telefonos,
      (SELECT l.nombre FROM direcciones d JOIN localidades l ON l.id = d.localidad_id
        WHERE d.persona_id = pe.id AND d.tipo = 'particular' ORDER BY d.es_principal DESC, d.id DESC LIMIT 1) AS localidad,
      TRIM(CONCAT_WS(' ', pv.nombre, pv.apellido)) AS vendedor,
      (SELECT GROUP_CONCAT(IF(i.cantidad > 1, CONCAT(i.cantidad, '× ', i.nombre), i.nombre) ORDER BY i.id SEPARATOR ' · ')
        FROM ventas_items i WHERE i.venta_id = v.id) AS muebles,
      " . PAGADO_SQL . ' AS pagado, ' . FINANCIADO_SQL . " AS financiado
    FROM ventas v JOIN clientes c ON c.id = v.cliente_id JOIN personas pe ON pe.id = c.persona_id
    JOIN empleados ev ON ev.id = v.vendedor_id JOIN personas pv ON pv.id = ev.persona_id
    WHERE v.estado <> 'eliminada' AND ($donde) ORDER BY v.numero DESC", $params)->fetchAll();
}

function direccion_ver($id) {
  if (!$id) return null;
  return consulta('SELECT d.id, d.tipo, d.calle, d.numero, d.piso, d.departamento, d.barrio, d.localidad_id, l.nombre AS localidad, pr.nombre AS provincia
    FROM direcciones d JOIN localidades l ON l.id = d.localidad_id JOIN provincias pr ON pr.id = l.provincia_id WHERE d.id = ?', [$id])->fetch() ?: null;
}

/** Todo lo de un cliente para el formulario y la ficha: datos de la persona, teléfonos, email, dirección y comercio. */
function cliente_datos($id) {
  $c = consulta('SELECT c.id, c.persona_id, c.tipo, c.margen_credito, p.nombre, p.apellido, p.dni, p.estado_civil, p.fecha_nacimiento
    FROM clientes c JOIN personas p ON p.id = c.persona_id WHERE c.id = ?', [$id])->fetch();
  if (!$c) fallar('No existe ese cliente.', 404);
  $c['telefonos'] = consulta('SELECT numero_completo, es_whatsapp FROM telefonos WHERE persona_id = ? ORDER BY es_principal DESC, id', [$c['persona_id']])->fetchAll();
  $c['email'] = consulta('SELECT email FROM emails WHERE persona_id = ? ORDER BY es_principal DESC, id LIMIT 1', [$c['persona_id']])->fetchColumn() ?: null;
  $c['direccion'] = direccion_ver(consulta("SELECT id FROM direcciones WHERE persona_id = ? AND tipo = 'particular' ORDER BY es_principal DESC, id DESC LIMIT 1", [$c['persona_id']])->fetchColumn());
  $m = consulta('SELECT nombre_comercio, rubro, direccion_id FROM clientes_comercios WHERE cliente_id = ? ORDER BY id LIMIT 1', [$id])->fetch();
  $c['comercio'] = $m ? ['nombre_comercio' => $m['nombre_comercio'], 'rubro' => $m['rubro'], 'direccion' => direccion_ver($m['direccion_id'])] : null;
  return $c;
}

function venta_ver() {
  exigir('ventas.crear');
  $id = (int)($_GET['id'] ?? 0);
  $v = consulta("SELECT v.id, v.numero, v.codigo_seguimiento, v.cliente_id, v.vendedor_id, v.vendido_en, v.fecha_entrega, v.tipo_entrega, v.direccion_entrega_id,
      v.estado, v.motivo_estado, v.subtotal, v.descuento_pct, v.descuento, v.total, v.notas, v.entregado_en, v.cancelado_en,
      TRIM(CONCAT_WS(' ', pv.nombre, pv.apellido)) AS vendedor, " . PAGADO_SQL . ' AS pagado, ' . FINANCIADO_SQL . " AS financiado
    FROM ventas v JOIN empleados ev ON ev.id = v.vendedor_id JOIN personas pv ON pv.id = ev.persona_id WHERE v.id = ?", [$id])->fetch();
  if (!$v) fallar('No existe esa venta.', 404);
  $v['seguimiento'] = tiene_seguimiento($id);
  $v['cliente'] = cliente_datos($v['cliente_id']);
  $v['direccion_entrega'] = direccion_ver($v['direccion_entrega_id']);
  $v['items'] = consulta('SELECT id, producto_id, presupuesto_id, codigo, nombre, descripcion, cantidad, precio_unitario, precio_lista, notas_taller, url_foto FROM ventas_items WHERE venta_id = ? ORDER BY id', [$id])->fetchAll();
  $adjuntos = consulta('SELECT a.venta_item_id, a.url FROM ventas_items_adjuntos a JOIN ventas_items i ON i.id = a.venta_item_id WHERE i.venta_id = ? ORDER BY a.id', [$id])->fetchAll();
  foreach ($v['items'] as &$i) $i['adjuntos'] = array_values(array_map(function ($a) { return $a['url']; }, array_filter($adjuntos, function ($a) use ($i) { return $a['venta_item_id'] === $i['id']; })));
  unset($i);
  $v['cobros'] = consulta("SELECT co.id, co.concepto, co.monto, co.recargo_pct, co.recargo_monto, co.total_cobrado, co.cuotas, co.monto_cuota, co.frecuencia_cuotas,
      co.fecha_primer_vencimiento, co.referencia, co.cobrado_en, co.anulado_en, co.motivo_anulacion,
      m.nombre AS medio, m.tipo AS medio_tipo, co.medio_pago_id, cb.nombre AS cuenta, co.cuenta_bancaria_id, pn.nombre AS posnet, co.posnet_plan_id, TRIM(CONCAT_WS(' ', pc.nombre, pc.apellido)) AS cobrado_por
    FROM cobros co JOIN medios_pago m ON m.id = co.medio_pago_id
    LEFT JOIN cuentas_bancarias cb ON cb.id = co.cuenta_bancaria_id
    LEFT JOIN posnets_planes pp ON pp.id = co.posnet_plan_id LEFT JOIN posnets pn ON pn.id = pp.posnet_id
    JOIN empleados ec ON ec.id = co.cobrado_por JOIN personas pc ON pc.id = ec.persona_id
    WHERE co.venta_id = ? ORDER BY co.cobrado_en, co.id", [$id])->fetchAll();
  $v['historial'] = consulta("SELECT h.texto, h.creado_en, COALESCE(NULLIF(TRIM(CONCAT_WS(' ', p.nombre, p.apellido)), ''), u.nombre_usuario, 'Sistema') AS usuario
    FROM ventas_historial h LEFT JOIN usuarios u ON u.id = h.usuario_id LEFT JOIN empleados e ON e.id = u.empleado_id LEFT JOIN personas p ON p.id = e.persona_id
    WHERE h.venta_id = ? ORDER BY h.creado_en, h.id", [$id])->fetchAll();
  salir(['venta' => $v]);
}

/** Las listas del formulario. Los modelos del catálogo salen de la ruta catalogo. */
function venta_opciones() {
  exigir('ventas.crear');
  salir([
    'localidades' => consulta('SELECT l.id, l.nombre, pr.nombre AS provincia, c.codigo AS codigo_area
      FROM localidades l JOIN provincias pr ON pr.id = l.provincia_id LEFT JOIN codigos_area c ON c.id = l.codigo_area_id ORDER BY pr.nombre, l.nombre')->fetchAll(),
    'medios' => consulta('SELECT id, nombre, tipo FROM medios_pago WHERE activo = 1 ORDER BY orden, nombre')->fetchAll(),
    'cuentas' => consulta('SELECT id, nombre FROM cuentas_bancarias WHERE activo = 1 ORDER BY nombre')->fetchAll(),
    'planes' => consulta('SELECT pp.id, pn.nombre AS posnet, pp.tipo_tarjeta, pp.marca_tarjeta, pp.cuotas, pp.recargo_pct
      FROM posnets_planes pp JOIN posnets pn ON pn.id = pp.posnet_id WHERE pp.activo = 1 AND pn.activo = 1 ORDER BY pn.nombre, pp.tipo_tarjeta, pp.cuotas, pp.marca_tarjeta')->fetchAll(),
    // Los que venden: todos los empleados que no son solo de la fábrica
    'vendedores' => consulta("SELECT e.id, TRIM(CONCAT_WS(' ', p.nombre, p.apellido)) AS nombre FROM empleados e JOIN personas p ON p.id = e.persona_id
      WHERE e.fecha_egreso IS NULL AND e.lugar_trabajo <> 'fabrica' ORDER BY nombre")->fetchAll(),
    'rubros' => consulta('SELECT DISTINCT rubro FROM clientes_comercios WHERE rubro IS NOT NULL ORDER BY rubro')->fetchAll(PDO::FETCH_COLUMN),
    'caja_abierta' => (bool)consulta('SELECT 1 FROM caja_sesiones WHERE cerrada_en IS NULL LIMIT 1')->fetchColumn(), // para avisar adónde va el efectivo
  ]);
}

/** ?q= nombre, DNI o teléfono (desde 3 números). */
function clientes_buscar() {
  exigir('ventas.crear');
  $q = trim((string)($_GET['q'] ?? ''));
  if (mb_strlen($q) < 2) salir(['clientes' => []]);
  $digitos = preg_replace('/\D/', '', $q);
  $donde = "CONCAT_WS(' ', pe.nombre, pe.apellido) LIKE ?";
  $params = ['%' . addcslashes($q, '%_\\') . '%'];
  if (strlen($digitos) >= 3) {
    $donde .= ' OR pe.dni LIKE ? OR EXISTS (SELECT 1 FROM telefonos t WHERE t.persona_id = pe.id AND t.numero_completo LIKE ?)';
    array_push($params, "$digitos%", "%$digitos%");
  }
  salir(['clientes' => consulta("SELECT c.id, TRIM(CONCAT_WS(' ', pe.nombre, pe.apellido)) AS nombre, pe.dni,
      (SELECT t.numero_completo FROM telefonos t WHERE t.persona_id = pe.id ORDER BY t.es_principal DESC, t.id LIMIT 1) AS telefono,
      (SELECT l.nombre FROM direcciones d JOIN localidades l ON l.id = d.localidad_id
        WHERE d.persona_id = pe.id AND d.tipo = 'particular' ORDER BY d.es_principal DESC, d.id DESC LIMIT 1) AS localidad
    FROM clientes c JOIN personas pe ON pe.id = c.persona_id WHERE $donde ORDER BY pe.apellido, pe.nombre LIMIT 20", $params)->fetchAll()]);
}

/** ?id=: el cliente completo para cargarlo en el formulario, con los números de sus ventas anteriores. */
function cliente_ver() {
  exigir('ventas.crear');
  $id = (int)($_GET['id'] ?? 0);
  salir(['cliente' => cliente_datos($id), 'ventas' => consulta("SELECT id, numero FROM ventas WHERE cliente_id = ? AND estado <> 'eliminada' ORDER BY numero", [$id])->fetchAll()]);
}

/* ---------- validaciones ---------- */

/** Fecha "2026-11-11" del cuerpo: null si viene vacía, error si no existe. */
function fecha($datos, $clave, $nombre) {
  $v = trim((string)($datos[$clave] ?? ''));
  if ($v === '') return null;
  $d = DateTime::createFromFormat('!Y-m-d', $v);
  if (!$d || $d->format('Y-m-d') !== $v) fallar("$nombre: la fecha no es válida.");
  return $v;
}

/** Busca una localidad por provincia + nombre; si no está, la agrega (y la provincia si hace falta). Devuelve el id.
    ponytail: corre fuera de la transacción de la venta (venta_comun valida antes de abrirla); si la venta después falla
    queda una localidad sin usar en el catálogo (inocua y reutilizable). Es idempotente por el UNIQUE (provincia, nombre). */
function localidad_crear($nombre, $provincia) {
  $prov = consulta('SELECT id FROM provincias WHERE nombre = ?', [$provincia])->fetchColumn();
  if (!$prov) { consulta('INSERT INTO provincias (nombre) VALUES (?)', [$provincia]); $prov = (int)db()->lastInsertId(); }
  $id = consulta('SELECT id FROM localidades WHERE provincia_id = ? AND nombre = ?', [$prov, $nombre])->fetchColumn();
  if ($id) return (int)$id;
  consulta('INSERT INTO localidades (provincia_id, nombre) VALUES (?, ?)', [$prov, $nombre]);
  return (int)db()->lastInsertId();
}

/** Calle, número, piso, depto., barrio y localidad. null si viene vacía y no es obligatoria.
    Si la localidad es "Otros" (localidad_id vacío + localidad_nueva), se agrega al catálogo y se usa su id. */
function direccion_datos($d, $nombre, $obligatoria) {
  $r = [
    'calle' => texto($d, 'calle', 120, "$nombre, calle"),
    'numero' => texto($d, 'numero', 10, "$nombre, número"),
    'piso' => texto($d, 'piso', 10, "$nombre, piso"),
    'departamento' => texto($d, 'departamento', 10, "$nombre, departamento"),
    'barrio' => texto($d, 'barrio', 80, "$nombre, barrio"),
    'localidad_id' => (int)($d['localidad_id'] ?? 0) ?: null,
  ];
  $nueva = texto($d, 'localidad_nueva', 80, "$nombre, localidad");
  if (!$obligatoria && !array_filter($r) && !$nueva) return null;
  if (!$r['calle']) fallar("$nombre: falta la calle.");
  if (!$r['localidad_id'] && $nueva)
    $r['localidad_id'] = localidad_crear($nueva, texto($d, 'provincia_nueva', 60, "$nombre, provincia") ?? fallar("$nombre: elegí la provincia de la localidad nueva."));
  if (!$r['localidad_id'] || !consulta('SELECT 1 FROM localidades WHERE id = ?', [$r['localidad_id']])->fetchColumn()) fallar("$nombre: elegí la localidad.");
  return $r;
}

/** Un pago (anticipo o cobro posterior) listo para insertar. Con tarjeta, el recargo sale del plan del posnet. */
function cobro_datos($p, $nombre) {
  $medios = consulta('SELECT id, tipo FROM medios_pago WHERE activo = 1')->fetchAll(PDO::FETCH_KEY_PAIR);
  $medio = (int)($p['medio_pago_id'] ?? 0);
  $tipo = $medios[$medio] ?? fallar("$nombre: elegí cómo paga.");
  if ($tipo === 'credito_casa') fallar("$nombre: el crédito de la casa se carga en las cuotas.");
  $monto = round(numero($p, 'monto', 0.01, 999999999999, "$nombre, monto") ?? fallar("$nombre: falta el monto."), 2);
  $cuenta = null;
  if ($tipo === 'transferencia' && ($cuenta = (int)($p['cuenta_bancaria_id'] ?? 0) ?: null)
    && !consulta('SELECT 1 FROM cuentas_bancarias WHERE id = ? AND activo = 1', [$cuenta])->fetchColumn()) fallar("$nombre: esa cuenta ya no está activa.");
  $plan = null;
  if (in_array($tipo, ['tarjeta_debito', 'tarjeta_credito'], true) && ($id = (int)($p['posnet_plan_id'] ?? 0))) {
    $plan = consulta('SELECT id, tipo_tarjeta, cuotas, recargo_pct FROM posnets_planes WHERE id = ? AND activo = 1', [$id])->fetch() ?: fallar("$nombre: ese plan del posnet ya no está activo.");
    if ("tarjeta_{$plan['tipo_tarjeta']}" !== $tipo) fallar("$nombre: el plan del posnet es de otro tipo de tarjeta.");
  }
  $pct = $plan ? (float)$plan['recargo_pct'] : 0;
  $recargo = round($monto * $pct / 100, 2);
  return [
    'medio_pago_id' => $medio, 'monto' => $monto, 'recargo_pct' => $pct, 'recargo_monto' => $recargo, 'total_cobrado' => round($monto + $recargo, 2),
    'posnet_plan_id' => $plan['id'] ?? null, 'cuotas' => $plan['cuotas'] ?? null, 'monto_cuota' => $plan ? round(($monto + $recargo) / $plan['cuotas'], 2) : null,
    'frecuencia_cuotas' => null, 'fecha_primer_vencimiento' => null, 'cuenta_bancaria_id' => $cuenta, 'referencia' => texto($p, 'referencia', 60, "$nombre, referencia"),
  ];
}

function cobro_insertar($venta, $concepto, $c, $cobrado_por) {
  consulta('INSERT INTO cobros (venta_id, concepto, cobrado_por, creado_por, ' . implode(', ', array_keys($c)) . ') VALUES (?, ?, ?, ?' . str_repeat(', ?', count($c)) . ')',
    array_merge([$venta, $concepto, $cobrado_por, usuario()['id']], array_values($c)));
  caja_cobro((int)db()->lastInsertId()); // en efectivo, entra a la caja abierta (caja.php)
}

function historial($venta, $texto) {
  consulta('INSERT INTO ventas_historial (venta_id, usuario_id, texto) VALUES (?, ?, ?)', [$venta, usuario()['id'], $texto]);
}
function plata($n) { return '$ ' . number_format($n, fmod($n, 1) ? 2 : 0, ',', '.'); }

/* ---------- guardar ---------- */

/** Los datos del cliente de la ficha (pasos 1 y 2, VentaGuardar["cliente"] en lib/tipos.ts), revisados y listos para cliente_guardar().
    Los usan la venta y "Editar datos" en la ficha del cliente. */
function cliente_validar($c) {
  $dni = preg_replace('/[\s.\-]/', '', (string)($c['dni'] ?? ''));
  if (!preg_match('/^[0-9A-Za-z]{6,12}$/', $dni)) fallar('Revisá el DNI: de 6 a 12 números, sin puntos.');
  $estado_civil = (string)($c['estado_civil'] ?? '');
  if ($estado_civil !== '' && !in_array($estado_civil, ESTADOS_CIVILES, true)) fallar('Elegí el estado civil de la lista.');
  $persona = [
    'nombre' => texto($c, 'nombre', 80, 'Nombre') ?? fallar('Falta el nombre del cliente.'),
    'apellido' => texto($c, 'apellido', 80, 'Apellido') ?? fallar('Falta el apellido del cliente.'),
    'dni' => $dni,
    'fecha_nacimiento' => fecha($c, 'fecha_nacimiento', 'Fecha de nacimiento'),
    'estado_civil' => $estado_civil ?: null,
  ];
  $telefonos = [];
  foreach ((array)($c['telefonos'] ?? []) as $t) {
    $n = preg_replace('/\D/', '', (string)($t['numero_completo'] ?? ''));
    if ($n === '' || in_array($n, array_column($telefonos, 'numero'), true)) continue;
    if (!preg_match('/^549\d{10}$/', $n)) fallar('Revisá los teléfonos: van con código de área, sin 0 ni 15. Ej: 381 555-1203');
    $telefonos[] = ['numero' => $n, 'es_whatsapp' => empty($t['es_whatsapp']) ? 0 : 1];
  }
  if (!$telefonos) fallar('Cargá al menos un teléfono del cliente.');
  $email = texto($c, 'email', 160, 'Email');
  if ($email && !filter_var($email, FILTER_VALIDATE_EMAIL)) fallar('Revisá el email.');
  $direccion = direccion_datos((array)($c['direccion'] ?? []), 'Dirección', true);
  $tipo = ($c['tipo'] ?? '') === 'negocio' ? 'negocio' : 'casa';
  $margen = numero($c, 'margen_credito', 0, 999999999999, 'Margen de crédito');

  // Datos comerciales, solo si compra para un negocio
  $comercio = null;
  if ($tipo === 'negocio') {
    $m = (array)($c['comercio'] ?? []);
    $comercio = [
      'nombre_comercio' => texto($m, 'nombre_comercio', 120, 'Comercio') ?? fallar('Falta el nombre del comercio.'),
      'rubro' => texto($m, 'rubro', 80, 'Rubro') ?? fallar('Falta el rubro del comercio.'),
      'direccion' => direccion_datos((array)($m['direccion'] ?? []), 'Domicilio comercial', false),
    ];
  }
  return ['persona' => $persona, 'telefonos' => $telefonos, 'email' => $email, 'direccion' => $direccion, 'tipo' => $tipo, 'margen' => $margen, 'comercio' => $comercio];
}

/** Lo común del formulario al guardar y al editar: vendedor, cliente validado, muebles, entrega, subtotal, descuento, total y notas.
    Los pagos y el crédito solo los usa el alta: al editar no se tocan los cobros (se corrigen desde la pestaña Pagos). */
function venta_comun($e) {
  $c = (array)($e['cliente'] ?? []);

  // Pasos 1 y 2 · vendedor, cliente y datos comerciales
  $vendedor = (int)($e['vendedor_id'] ?? 0);
  if (!consulta('SELECT 1 FROM empleados WHERE id = ? AND fecha_egreso IS NULL', [$vendedor])->fetchColumn()) fallar('Elegí el vendedor.');
  $cliente_datos = cliente_validar($c);

  // Paso 3 · muebles
  $items = [];
  $subtotal = 0;
  foreach ((array)($e['items'] ?? []) as $i => $x) {
    $n = 'Mueble ' . ($i + 1);
    $producto = (int)($x['producto_id'] ?? 0) ?: null;
    if ($producto && !consulta('SELECT 1 FROM productos WHERE id = ?', [$producto])->fetchColumn()) fallar("$n: ese modelo ya no está en el catálogo.");
    $presupuesto = (int)($x['presupuesto_id'] ?? 0) ?: null;
    if ($presupuesto && !consulta('SELECT 1 FROM presupuestos WHERE id = ?', [$presupuesto])->fetchColumn()) fallar("$n: ese presupuesto ya no existe. Quitalo y agregalo de nuevo.");
    $cantidad = numero($x, 'cantidad', 1, 999, "$n, cantidad") ?? fallar("$n: falta la cantidad.");
    if ($cantidad != (int)$cantidad) fallar("$n: la cantidad va sin decimales.");
    $fila = [
      'producto_id' => $producto,
      'presupuesto_id' => $presupuesto,
      'codigo' => texto($x, 'codigo', 30, "$n, código"),
      'nombre' => texto($x, 'nombre', 160, "$n, nombre") ?? fallar("$n: falta qué se fabrica."),
      'descripcion' => texto($x, 'descripcion', 5000, "$n, descripción") ?? fallar("$n: falta la descripción."),
      'cantidad' => (int)$cantidad,
      'precio_unitario' => round(numero($x, 'precio_unitario', 0, 999999999999, "$n, precio") ?? fallar("$n: falta el precio."), 2),
      'precio_lista' => empty($x['precio_lista']) ? 0 : 1,
      'notas_taller' => texto($x, 'notas_taller', 5000, "$n, notas para el taller"),
    ];
    // Solo lo que subió el formulario (subir con carpeta=ventas)
    $adjuntos = array_values(array_filter((array)($x['adjuntos'] ?? []), function ($u) { return is_string($u) && preg_match('#^assets/ventas/[a-f0-9]{32}\.[a-z0-9]{2,4}$#', $u); }));
    $subtotal += $fila['cantidad'] * $fila['precio_unitario'];
    $items[] = ['id' => (int)($x['id'] ?? 0), 'fila' => $fila, 'adjuntos' => $adjuntos]; // id: el del mueble ya guardado, al editar
  }
  if (!$items) fallar('Agregá al menos un mueble.');

  // Paso 4 · entrega
  $fecha_entrega = fecha($e, 'fecha_entrega', 'Fecha de entrega') ?? fallar('Poné la fecha de entrega prometida.');
  $tipo_entrega = in_array($e['tipo_entrega'] ?? '', ['envio', 'retiro'], true) ? $e['tipo_entrega'] : fallar('Elegí si es con envío o si retira en el showroom.');
  $entrega_a = ($e['entrega_a'] ?? '') === 'comercial' ? 'comercial' : 'particular'; // a qué dirección va el envío
  $subtotal = round($subtotal, 2);
  // Descuento combinado: primero el porcentual sobre el subtotal y después el monto fijo
  $descuento_pct = round(numero($e, 'descuento_pct', 0, 100, 'Descuento porcentual') ?? 0, 2);
  $descuento = round(numero($e, 'descuento', 0, 999999999999, 'Descuento') ?? 0, 2);
  $rebaja = round(round($subtotal * $descuento_pct / 100, 2) + $descuento, 2);
  if ($rebaja > $subtotal) fallar('Los descuentos (' . plata($rebaja) . ') superan el subtotal (' . plata($subtotal) . ').');
  $total = round($subtotal - $rebaja, 2);
  $notas = texto($e, 'notas', 5000, 'Notas de la venta');
  return compact('c', 'vendedor', 'cliente_datos', 'items', 'fecha_entrega', 'tipo_entrega', 'entrega_a', 'subtotal', 'descuento_pct', 'descuento', 'total', 'notas');
}

/** La dirección a la que va el envío: la del hogar (particular) o la del comercio, según entrega_a. null si retira o si no hay dirección comercial. */
function direccion_entrega($d, $cliente) {
  if ($d['tipo_entrega'] !== 'envio') return null;
  return $d['entrega_a'] === 'comercial' && !empty($cliente['comercio_direccion_id']) ? $cliente['comercio_direccion_id'] : $cliente['direccion_id'];
}

/** Guarda los muebles de la venta y sus adjuntos. La foto es la del presupuesto o, si no tiene, la del modelo del catálogo.
    Los que ya estaban se actualizan por id, así conservan lo que cargó el taller; los que no vienen se borran, con sus etapas y problemas.
    $seguimiento: si la venta va con seguimiento, los muebles nuevos entran al taller en su primera etapa. */
function venta_items_guardar($venta, $items, $seguimiento) {
  $foto = "COALESCE((SELECT NULLIF(p.url_foto, '') FROM presupuestos p WHERE p.id = ?), (SELECT pf.url FROM productos_fotos pf WHERE pf.producto_id = ? ORDER BY pf.orden LIMIT 1))";
  $antes = consulta('SELECT id FROM ventas_items WHERE venta_id = ?', [$venta])->fetchAll(PDO::FETCH_COLUMN);
  foreach (array_diff($antes, array_column($items, 'id')) as $id) {
    consulta('DELETE FROM items_problemas WHERE venta_item_id = ?', [$id]); // las etapas, las fotos y los adjuntos se van solos con el mueble
    consulta('DELETE FROM ventas_items WHERE id = ?', [$id]);
  }
  foreach ($items as $x) {
    $f = $x['fila'];
    $item = $x['id'];
    if ($item) {
      if (!in_array($item, $antes, true)) fallar('Otra persona cambió los muebles de esta venta. Actualizá la página y volvé a editarla.', 409);
      consulta('UPDATE ventas_items SET ' . implode(' = ?, ', array_keys($f)) . " = ?, url_foto = $foto WHERE id = ?", array_merge(array_values($f), [$f['presupuesto_id'], $f['producto_id'], $item]));
      consulta('DELETE FROM ventas_items_adjuntos WHERE venta_item_id = ?', [$item]);
    } else {
      consulta('INSERT INTO ventas_items (venta_id, ' . implode(', ', array_keys($f)) . ', url_foto) VALUES (?' . str_repeat(', ?', count($f)) . ", $foto)",
        array_merge([$venta], array_values($f), [$f['presupuesto_id'], $f['producto_id']]));
      $item = (int)db()->lastInsertId();
    }
    foreach ($x['adjuntos'] as $url) consulta('INSERT INTO ventas_items_adjuntos (venta_item_id, url, subido_por) VALUES (?, ?, ?)', [$item, $url, usuario()['id']]);
  }
  if ($seguimiento) procedimiento('taller_etapas_crear', [$venta]);
}

/** El cobro del crédito de la casa (la financiación en cuotas) a partir del saldo a financiar ($resto) y los datos del formulario.
    El recargo es un % sobre el saldo: el cliente paga el saldo + el recargo en cuotas (el saldo cuenta como pagado, la deuda la siguen ellos). */
function credito_datos($k, $resto) {
  $cuotas = numero($k, 'cuotas', 1, 999, 'Cantidad de cuotas') ?? fallar('Poné la cantidad de cuotas.');
  if ($cuotas != (int)$cuotas) fallar('La cantidad de cuotas va sin decimales.');
  $frecuencia = (string)($k['frecuencia_cuotas'] ?? '');
  if ($frecuencia !== '' && !in_array($frecuencia, ['semanal', 'quincenal', 'mensual'], true)) fallar('Elegí si las cuotas son semanales, quincenales o mensuales.');
  $recargo_pct = round(numero($k, 'recargo_pct', 0, 100, 'Recargo de la financiación') ?? 0, 2);
  $recargo_monto = round($resto * $recargo_pct / 100, 2);
  $total_credito = round($resto + $recargo_monto, 2);
  return [
    'medio_pago_id' => consulta("SELECT id FROM medios_pago WHERE tipo = 'credito_casa' AND activo = 1 ORDER BY orden LIMIT 1")->fetchColumn() ?: fallar('El crédito de la casa no está activo en los medios de pago.'),
    'monto' => $resto, 'recargo_pct' => $recargo_pct, 'recargo_monto' => $recargo_monto, 'total_cobrado' => $total_credito, 'posnet_plan_id' => null,
    'cuotas' => (int)$cuotas,
    'monto_cuota' => round(numero($k, 'monto_cuota', 0.01, 999999999999, 'Valor de cada cuota') ?? ceil($total_credito / $cuotas), 2),
    'frecuencia_cuotas' => $frecuencia ?: null,
    'fecha_primer_vencimiento' => fecha($k, 'fecha_primer_vencimiento', 'Fecha de inicio') ?? fallar('Poné cuándo vence la primera cuota.'),
    'cuenta_bancaria_id' => null,
    'referencia' => texto($k, 'referencia', 60, 'Crédito Nº'),
  ];
}

/** La venta completa del formulario (ver VentaGuardar en lib/tipos.ts). Todo en una transacción: cliente, venta, muebles, cobros e historial. */
function venta_guardar() {
  exigir('ventas.crear');
  $e = entrada();
  $d = venta_comun($e);
  $seguimiento = (bool)($e['seguimiento'] ?? true); // las ventas nuevas van al taller, salvo que lo destilden

  // Paso 4 · plan de pago (solo al crear la venta)
  $pagos = [];
  foreach ((array)($e['pagos'] ?? []) as $i => $p) $pagos[] = cobro_datos($p, 'Anticipo ' . ($i + 1));
  if (!$pagos) fallar('Cargá el anticipo: cuánto paga hoy y cómo.');
  $pagado = round(array_sum(array_column($pagos, 'monto')), 2);
  if ($pagado > $d['total']) fallar('El anticipo (' . plata($pagado) . ') supera el total de la venta (' . plata($d['total']) . ').');
  $credito = null;
  if (!empty($e['credito'])) {
    $resto = round($d['total'] - $pagado, 2);
    if ($resto <= 0) fallar('No queda saldo para financiar: el anticipo cubre el total.');
    $credito = credito_datos((array)$e['credito'], $resto);
  }

  // El número es el último + 1 en el mismo INSERT: si otra venta se guarda a la vez (1062 o 1213), se vuelve a intentar todo
  for ($intento = 1; ; $intento++) {
    try {
      db()->beginTransaction();
      $cliente = cliente_guardar((int)($d['c']['id'] ?? 0), $d['cliente_datos']);
      $dir_entrega = direccion_entrega($d, $cliente);
      consulta('INSERT INTO ventas (numero, cliente_id, vendedor_id, creado_por, fecha_entrega, tipo_entrega, direccion_entrega_id, subtotal, descuento_pct, descuento, total, notas)
        SELECT IFNULL(MAX(numero), 0) + 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM ventas',
        [$cliente['id'], $d['vendedor'], usuario()['id'], $d['fecha_entrega'], $d['tipo_entrega'], $dir_entrega, $d['subtotal'], $d['descuento_pct'], $d['descuento'], $d['total'], $d['notas']]);
      $venta = (int)db()->lastInsertId();
      procedimiento('seguimiento_codigo', [$venta]); // el código con el que entra el cliente no se puede repetir
      venta_items_guardar($venta, array_map(function ($x) { return ['id' => 0] + $x; }, $d['items']), $seguimiento);
      foreach ($pagos as $p) cobro_insertar($venta, $pagado == $d['total'] && count($pagos) === 1 ? 'pago_total' : 'anticipo', $p, $d['vendedor']);
      if ($credito) cobro_insertar($venta, 'saldo', $credito, $d['vendedor']);
      historial($venta, 'Venta registrada');
      $guardada = consulta('SELECT id, numero, codigo_seguimiento FROM ventas WHERE id = ?', [$venta])->fetch();
      db()->commit();
      salir($guardada + ['seguimiento' => $seguimiento]);
    } catch (PDOException $ex) {
      db()->rollBack();
      if (!in_array($ex->errorInfo[1] ?? 0, [1062, 1213], true) || $intento === 3) throw $ex;
    }
  }
}

/** {id, ...} (VentaEditar en lib/tipos.ts): edita una venta ya creada (Plan B). Permite reasignar la venta a otro cliente y edita los
    anticipos y la financiación (crédito de la casa). Mantiene número y fecha. Los pagos del saldo hechos después (pestaña Pagos) no se tocan.
    Caja: los anticipos se reemplazan (anular + reinsertar) solo si cambiaron; si un anticipo en efectivo ya entró a una caja CERRADA, no se
    puede mover acá (descuadraría esa caja): se corrige desde Pagos. El crédito de la casa no usa la caja, así que es seguro reemplazarlo siempre. */
function venta_editar() {
  exigir('ventas.anular');
  $e = entrada();
  $id = (int)($e['id'] ?? 0);
  $v = consulta('SELECT v.id, v.numero, v.estado, v.vendedor_id, ' . PAGADO_SQL . ' AS pagado FROM ventas v WHERE v.id = ?', [$id])->fetch() ?: fallar('No existe esa venta.', 404);
  if (in_array($v['estado'], ['cancelada', 'eliminada'], true)) fallar('No se puede editar una venta ' . $v['estado'] . '.');
  // Un panel abierto desde antes del taller no manda los ids: se borrarían los muebles con todo su avance
  foreach ((array)($e['items'] ?? []) as $x) if (!isset($x['id'])) fallar('El panel se actualizó: recargá la página y volvé a editar la venta.', 409);
  $d = venta_comun($e);

  // Cobros actuales: los anticipos (editables acá), la financiación (editable) y lo demás (pagos del saldo hechos en Pagos, intactos).
  $anticipos_viejos = consulta("SELECT co.id, co.medio_pago_id, co.monto, co.posnet_plan_id, co.cuenta_bancaria_id FROM cobros co
    WHERE co.venta_id = ? AND co.anulado_en IS NULL AND co.concepto IN ('sena', 'anticipo', 'pago_total')", [$id])->fetchAll();
  $credito_viejo = consulta("SELECT co.id, co.monto FROM cobros co JOIN medios_pago m ON m.id = co.medio_pago_id WHERE co.venta_id = ? AND m.tipo = 'credito_casa' AND co.anulado_en IS NULL ORDER BY co.id DESC LIMIT 1", [$id])->fetch();
  $otros = round((float)$v['pagado'] - array_sum(array_column($anticipos_viejos, 'monto')) - ($credito_viejo ? (float)$credito_viejo['monto'] : 0), 2); // pagos del saldo, no se tocan

  // Anticipos nuevos del formulario y si cambiaron respecto de los actuales (lo que controla el vendedor: medio, monto, plan, cuenta)
  $pagos = [];
  foreach ((array)($e['pagos'] ?? []) as $i => $p) $pagos[] = cobro_datos($p, 'Anticipo ' . ($i + 1));
  $pagado_nuevo = round(array_sum(array_column($pagos, 'monto')), 2);
  $firma = function ($c) { return $c['medio_pago_id'] . '|' . number_format((float)$c['monto'], 2, '.', '') . '|' . ((int)$c['posnet_plan_id']) . '|' . ((int)$c['cuenta_bancaria_id']); };
  $antes = array_map($firma, $anticipos_viejos); sort($antes);
  $ahora = array_map($firma, $pagos); sort($ahora);
  $cambian = $antes != $ahora;
  if ($cambian && consulta("SELECT 1 FROM caja_movimientos cm JOIN caja_sesiones s ON s.id = cm.caja_sesion_id JOIN cobros co ON co.id = cm.cobro_id
    WHERE co.venta_id = ? AND co.anulado_en IS NULL AND co.concepto IN ('sena', 'anticipo', 'pago_total') AND s.cerrada_en IS NOT NULL LIMIT 1", [$id])->fetchColumn())
    fallar('Un anticipo en efectivo ya entró a una caja cerrada: para cambiarlo, anulá y volvé a cobrar desde la pestaña Pagos de la venta (así la caja cuadra).', 409);

  $pagado_fijo = round(($cambian ? $pagado_nuevo : array_sum(array_column($anticipos_viejos, 'monto'))) + $otros, 2); // lo que quedará cobrado sin la financiación
  if ($d['total'] < $pagado_fijo) fallar('El total (' . plata($d['total']) . ') quedaría por debajo de lo ya cobrado (' . plata($pagado_fijo) . '). Ajustá los pagos.');
  $credito = null;
  if (!empty($e['credito'])) {
    $resto = round($d['total'] - $pagado_fijo, 2);
    if ($resto <= 0) fallar('No queda saldo para financiar: los pagos cubren el total.');
    $credito = credito_datos((array)$e['credito'], $resto);
  }
  db()->beginTransaction();
  $cliente = cliente_guardar((int)($d['c']['id'] ?? 0), $d['cliente_datos']);
  consulta('UPDATE ventas SET cliente_id = ?, vendedor_id = ?, fecha_entrega = ?, tipo_entrega = ?, direccion_entrega_id = ?, subtotal = ?, descuento_pct = ?, descuento = ?, total = ?, notas = ? WHERE id = ?',
    [$cliente['id'], $d['vendedor'], $d['fecha_entrega'], $d['tipo_entrega'], direccion_entrega($d, $cliente), $d['subtotal'], $d['descuento_pct'], $d['descuento'], $d['total'], $d['notas'], $id]);
  venta_items_guardar($id, $d['items'], tiene_seguimiento($id)); // una venta sin seguimiento no entra al taller por editarla
  // Anticipos: solo si cambiaron (si no, no se tocan, para no mover plata de caja). Anular los viejos e insertar los nuevos (la caja los acomoda sola).
  if ($cambian) {
    foreach ($anticipos_viejos as $a) consulta('UPDATE cobros SET anulado_en = NOW(), anulado_por = ?, motivo_anulacion = ? WHERE id = ?', [usuario()['id'], 'Anticipo editado', (int)$a['id']]);
    foreach ($pagos as $p) cobro_insertar($id, $pagado_nuevo == $d['total'] && count($pagos) === 1 ? 'pago_total' : 'anticipo', $p, $d['vendedor']);
  }
  // Financiación: se anula la vieja (si había) y se inserta la nueva. El crédito de la casa no usa la caja, así que es seguro acá.
  if ($credito_viejo) consulta('UPDATE cobros SET anulado_en = NOW(), anulado_por = ?, motivo_anulacion = ? WHERE id = ?', [usuario()['id'], 'Financiación editada', (int)$credito_viejo['id']]);
  if ($credito) cobro_insertar($id, 'saldo', $credito, $d['vendedor']);
  historial($id, 'Venta editada');
  db()->commit();
  salir(['id' => $id, 'numero' => (int)$v['numero']]);
}

/** {id, motivo}: elimina una venta. No se borra la fila: queda estado='eliminada' y se oculta de las listas y los reportes, pero la
    venta, los muebles, los cobros y el historial quedan para tener registro. Anula sus cobros con el motivo (no usan la caja). */
function venta_eliminar() {
  exigir('ventas.anular');
  $e = entrada();
  $id = (int)($e['id'] ?? 0);
  $motivo = texto($e, 'motivo', 2000, 'Motivo') ?? fallar('Escribí por qué se elimina la venta.');
  $v = consulta('SELECT id, estado FROM ventas WHERE id = ?', [$id])->fetch() ?: fallar('No existe esa venta.', 404);
  if ($v['estado'] === 'eliminada') fallar('La venta ya está eliminada.');
  db()->beginTransaction();
  consulta('UPDATE cobros SET anulado_en = NOW(), anulado_por = ?, motivo_anulacion = ? WHERE venta_id = ? AND anulado_en IS NULL',
    [usuario()['id'], 'Venta eliminada: ' . $motivo, $id]);
  consulta("UPDATE ventas SET estado = 'eliminada', motivo_estado = ?, cancelado_en = NOW() WHERE id = ?", [$motivo, $id]);
  historial($id, 'Venta eliminada: ' . $motivo);
  db()->commit();
  salir(['ok' => true]);
}

/** Crea o actualiza al cliente con los datos de cliente_validar(). Devuelve [id, direccion_id]. Va dentro de una transacción. */
function cliente_guardar($cliente_id, $d) {
  ['persona' => $persona, 'telefonos' => $telefonos, 'email' => $email, 'direccion' => $direccion, 'tipo' => $tipo, 'margen' => $margen, 'comercio' => $comercio] = $d;
  // La persona: la del cliente elegido; si no, la que ya tenga ese DNI (puede ser un empleado); si no, una nueva
  $con_dni = consulta('SELECT id FROM personas WHERE dni = ?', [$persona['dni']])->fetchColumn();
  $persona_id = $cliente_id ? consulta('SELECT persona_id FROM clientes WHERE id = ?', [$cliente_id])->fetchColumn() : $con_dni;
  if ($cliente_id && !$persona_id) fallar('No existe ese cliente. Puede que lo hayan borrado: buscalo de nuevo.', 404);
  if ($con_dni && $con_dni != $persona_id) fallar('Ese DNI ya es de otro cliente. Buscalo por el DNI.', 409);
  // Alta o "Es otro cliente" (sin cliente elegido) con un DNI que ya es de un cliente de la agenda: NO se adopta en silencio.
  // Si no, al editar una venta y poner "otro cliente" con un DNI que ya existe, acá se le pisarían el nombre, los teléfonos y la
  // dirección a esa persona en TODAS sus ventas (era un cliente, queda otro). Hay que buscarlo y elegirlo: así viene con su
  // cliente_id y el cambio es a propósito; o usar otro DNI si de verdad es otra persona. Una persona sin cliente (p. ej. un
  // empleado que compra) sí se reutiliza: recién ahí se le crea el cliente.
  if (!$cliente_id && $con_dni) {
    // nombre y apellido como columnas (no CONCAT): así el driver los devuelve bien y los acentos no se rompen en el aviso
    $otro = consulta('SELECT p.nombre, p.apellido FROM clientes c JOIN personas p ON p.id = c.persona_id WHERE c.persona_id = ? LIMIT 1', [$con_dni])->fetch();
    if ($otro) fallar('El DNI ' . $persona['dni'] . ' ya es de ' . trim($otro['nombre'] . ' ' . $otro['apellido']) . '. Buscalo por nombre o DNI y elegilo de la lista (no lo cargues de nuevo), o usá otro DNI si es otra persona.', 409);
  }
  if ($persona_id) {
    consulta('UPDATE personas SET nombre = ?, apellido = ?, dni = ?, fecha_nacimiento = ?, estado_civil = ? WHERE id = ?', array_merge(array_values($persona), [$persona_id]));
  } else {
    consulta('INSERT INTO personas (nombre, apellido, dni, fecha_nacimiento, estado_civil) VALUES (?, ?, ?, ?, ?)', array_values($persona));
    $persona_id = (int)db()->lastInsertId();
  }

  consulta('DELETE FROM telefonos WHERE persona_id = ?', [$persona_id]);
  foreach ($telefonos as $i => $t)
    consulta("INSERT INTO telefonos (persona_id, codigo_area_id, numero_local, numero_completo, es_whatsapp, es_principal)
      VALUES (?, (SELECT a.id FROM codigos_area a WHERE ? LIKE CONCAT(a.codigo, '%') ORDER BY LENGTH(a.codigo) DESC LIMIT 1), ?, ?, ?, ?)",
      [$persona_id, substr($t['numero'], 3), substr($t['numero'], 3), $t['numero'], $t['es_whatsapp'], $i === 0 ? 1 : 0]);
  consulta('DELETE FROM emails WHERE persona_id = ?', [$persona_id]);
  if ($email) consulta('INSERT INTO emails (persona_id, email, es_principal) VALUES (?, ?, 1)', [$persona_id, $email]);

  // Si cambió la dirección se agrega una nueva: las ventas anteriores conservan la suya
  $actual = consulta("SELECT id, calle, numero, piso, departamento, barrio, localidad_id FROM direcciones
    WHERE persona_id = ? AND tipo = 'particular' ORDER BY es_principal DESC, id DESC LIMIT 1", [$persona_id])->fetch();
  if ($actual && array_slice($actual, 1) == $direccion) {
    $direccion_id = $actual['id'];
  } else {
    consulta("UPDATE direcciones SET es_principal = 0 WHERE persona_id = ? AND tipo = 'particular'", [$persona_id]);
    consulta("INSERT INTO direcciones (persona_id, tipo, calle, numero, piso, departamento, barrio, localidad_id, es_principal) VALUES (?, 'particular', ?, ?, ?, ?, ?, ?, 1)",
      array_merge([$persona_id], array_values($direccion)));
    $direccion_id = (int)db()->lastInsertId();
  }

  $id = consulta('SELECT id FROM clientes WHERE persona_id = ?', [$persona_id])->fetchColumn();
  if ($id) consulta('UPDATE clientes SET tipo = ?, margen_credito = ? WHERE id = ?', [$tipo, $margen, $id]);
  else {
    consulta('INSERT INTO clientes (persona_id, tipo, margen_credito, creado_por) VALUES (?, ?, ?, ?)', [$persona_id, $tipo, $margen, usuario()['id']]);
    $id = (int)db()->lastInsertId();
  }

  $comercio_direccion_id = null;
  if ($comercio) {
    $m = consulta('SELECT id, direccion_id FROM clientes_comercios WHERE cliente_id = ? ORDER BY id LIMIT 1', [$id])->fetch();
    $dir = null;
    if ($comercio['direccion']) {
      $d = $comercio['direccion'];
      if ($m && $m['direccion_id']) {
        consulta('UPDATE direcciones SET calle = ?, numero = ?, piso = ?, departamento = ?, barrio = ?, localidad_id = ? WHERE id = ?', array_merge(array_values($d), [$m['direccion_id']]));
        $dir = $m['direccion_id'];
      } else {
        consulta("INSERT INTO direcciones (persona_id, tipo, calle, numero, piso, departamento, barrio, localidad_id) VALUES (?, 'comercial', ?, ?, ?, ?, ?, ?)", array_merge([$persona_id], array_values($d)));
        $dir = (int)db()->lastInsertId();
      }
    }
    $comercio_direccion_id = $dir;
    if ($m) consulta('UPDATE clientes_comercios SET nombre_comercio = ?, rubro = ?, direccion_id = ? WHERE id = ?', [$comercio['nombre_comercio'], $comercio['rubro'], $dir, $m['id']]);
    else consulta('INSERT INTO clientes_comercios (cliente_id, nombre_comercio, rubro, direccion_id) VALUES (?, ?, ?, ?)', [$id, $comercio['nombre_comercio'], $comercio['rubro'], $dir]);
  }
  return ['id' => (int)$id, 'direccion_id' => $direccion_id, 'comercio_direccion_id' => $comercio_direccion_id];
}

/* ---------- después de la venta ---------- */

/** {venta_id, medio_pago_id, monto, cuenta_bancaria_id?, posnet_plan_id?, referencia?}: un cobro del saldo. */
function venta_cobrar() {
  exigir('ventas.crear');
  $e = entrada();
  $c = cobro_datos($e, 'Cobro');
  db()->beginTransaction();
  $v = consulta('SELECT v.id, v.estado, v.vendedor_id, v.total, ' . PAGADO_SQL . ' AS pagado FROM ventas v WHERE v.id = ? FOR UPDATE', [(int)($e['venta_id'] ?? 0)])->fetch();
  if (!$v) fallar('No existe esa venta.', 404);
  if (in_array($v['estado'], ['cancelada', 'eliminada'], true)) fallar('La venta está ' . $v['estado'] . '.');
  $saldo = round($v['total'] - $v['pagado'], 2);
  if ($c['monto'] > $saldo) fallar('El monto supera el saldo (' . plata($saldo) . ').');
  cobro_insertar($v['id'], $c['monto'] == $saldo ? 'saldo' : 'pago_a_cuenta', $c, usuario()['empleado_id'] ?: $v['vendedor_id']);
  $medio = consulta('SELECT nombre FROM medios_pago WHERE id = ?', [$c['medio_pago_id']])->fetchColumn();
  historial($v['id'], 'Cobro de ' . plata($c['monto']) . " ($medio)" . ($c['recargo_monto'] > 0 ? ', más ' . plata($c['recargo_monto']) . ' de recargo' : ''));
  db()->commit();
  salir(['ok' => true]);
}

/** {cobro_id, motivo}. Los cobros no se borran: quedan anulados con el motivo. */
function venta_anular_cobro() {
  exigir('ventas.anular');
  $e = entrada();
  $motivo = texto($e, 'motivo', 2000, 'Motivo') ?? fallar('Escribí por qué se anula el cobro.');
  $c = consulta('SELECT id, venta_id, monto FROM cobros WHERE id = ? AND anulado_en IS NULL', [(int)($e['cobro_id'] ?? 0)])->fetch() ?: fallar('Ese cobro no existe o ya está anulado.', 404);
  db()->beginTransaction();
  consulta('UPDATE cobros SET anulado_en = NOW(), anulado_por = ?, motivo_anulacion = ? WHERE id = ?', [usuario()['id'], $motivo, $c['id']]);
  historial($c['venta_id'], 'Cobro de ' . plata($c['monto']) . " anulado: $motivo");
  db()->commit();
  salir(['ok' => true]);
}

/** Una venta tiene seguimiento si sus muebles tienen etapas: está en el taller y el cliente la puede seguir en la web. No la tienen las de antes
    de que existiera el taller ni las que se cargaron sin eso. */
function tiene_seguimiento($venta) {
  return (bool)consulta('SELECT 1 FROM items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id WHERE i.venta_id = ? LIMIT 1', [$venta])->fetchColumn();
}

/** ?id=: los muebles de una venta y las etapas que le tocan a cada uno, para elegir en cuál está antes de activar el seguimiento. */
function venta_etapas() {
  exigir('ventas.crear');
  $id = (int)($_GET['id'] ?? 0);
  $muebles = consulta('SELECT id, nombre, cantidad, url_foto AS foto FROM ventas_items WHERE venta_id = ? ORDER BY id', [$id])->fetchAll() ?: fallar('No existe esa venta.', 404);
  $etapas = procedimiento('taller_opciones', [$id])[0];
  foreach ($muebles as &$m) {
    $m['etapas'] = [];
    foreach ($etapas as $x) if ($x['venta_item_id'] === $m['id']) $m['etapas'][] = ['posicion' => $x['posicion'], 'nombre' => $x['nombre']];
  }
  unset($m);
  salir(['muebles' => $muebles]);
}

/** {id, activar, etapas?: [{item_id, posicion}], borrar_avance?}: le pone o le saca el seguimiento a una venta sin entregar.
    Al activarlo, cada mueble arranca en la etapa elegida (sin elegir, en la primera). Al sacarlo se borra lo que cargó el taller: si ya hay
    algo cargado, solo lo hace el Administrador y tiene que venir borrar_avance. */
function venta_seguimiento() {
  exigir('ventas.crear');
  $e = entrada();
  db()->beginTransaction();
  // Se traba la venta: que nadie avance una etapa en el medio
  $v = consulta('SELECT id, estado, entregado_en FROM ventas WHERE id = ? FOR UPDATE', [(int)($e['id'] ?? 0)])->fetch() ?: fallar('No existe esa venta.', 404);
  if (!in_array($v['estado'], ['activa', 'pausa'], true) || $v['entregado_en']) fallar('El seguimiento se cambia solo en las ventas sin entregar.', 409);
  $tiene = tiene_seguimiento($v['id']);
  if (!empty($e['activar'])) {
    if ($tiene) fallar('Esta venta ya tiene seguimiento. Actualizá la página.', 409);
    procedimiento('taller_etapas_crear', [$v['id']]);
    if (!tiene_seguimiento($v['id'])) fallar('No hay etapas del taller cargadas: se cargan en Configuración, Editar Etapas.', 409);
    foreach ((array)($e['etapas'] ?? []) as $x) procedimiento('taller_ubicar', [$v['id'], (int)($x['item_id'] ?? 0), (int)($x['posicion'] ?? 0)]);
    historial($v['id'], 'Seguimiento activado: los muebles entraron al taller');
  } else {
    if (!$tiene) fallar('Esta venta ya no tiene seguimiento. Actualizá la página.', 409);
    // Lo que cargó una persona: no cuentan las etapas que se dieron por hechas al activarlo
    $avance = consulta('SELECT 1 FROM ventas_items i WHERE i.venta_id = ? AND (EXISTS (SELECT 1 FROM items_etapas e WHERE e.venta_item_id = i.id AND e.terminado_por IS NOT NULL)
      OR EXISTS (SELECT 1 FROM items_problemas p WHERE p.venta_item_id = i.id)) LIMIT 1', [$v['id']])->fetchColumn();
    if ($avance && !puede('ventas.anular')) fallar('El taller ya cargó avances en esta venta: el seguimiento lo quita un administrador.', 403);
    if ($avance && empty($e['borrar_avance'])) fallar('El taller cargó avances en esta venta y se van a borrar. Actualizá la página y volvé a probar.', 409);
    procedimiento('taller_quitar', [$v['id']]);
    historial($v['id'], 'Seguimiento quitado: los muebles salieron del taller' . ($avance ? ' y se borró lo que había cargado' : ''));
  }
  db()->commit();
  salir(['ok' => true]);
}

/** {id, estado?, motivo?, fecha_entrega?, entregada?}: pausa, cancelación, nueva fecha de entrega o marca de entregada. */
function venta_estado() {
  exigir('ventas.crear');
  $e = entrada();
  $v = consulta('SELECT id, estado, fecha_entrega FROM ventas WHERE id = ?', [(int)($e['id'] ?? 0)])->fetch() ?: fallar('No existe esa venta.', 404);
  if (in_array($v['estado'], ['cancelada', 'eliminada'], true)) fallar('La venta está ' . $v['estado'] . '.');
  db()->beginTransaction();
  if (isset($e['estado'])) {
    $estado = $e['estado'];
    $textos = ['activa' => 'Venta reanudada', 'pausa' => 'Venta en pausa', 'cancelada' => 'Venta cancelada'];
    if (!isset($textos[$estado])) fallar('Estado inválido.');
    if ($estado === 'cancelada') exigir('ventas.anular');
    $motivo = texto($e, 'motivo', 2000, 'Motivo');
    if ($estado === 'cancelada' && !$motivo) fallar('Escribí el motivo de la cancelación.');
    consulta("UPDATE ventas SET estado = ?, motivo_estado = ?, cancelado_en = IF(? = 'cancelada', NOW(), NULL) WHERE id = ?", [$estado, $motivo, $estado, $v['id']]);
    historial($v['id'], $textos[$estado] . ($motivo ? ": $motivo" : ''));
  }
  if (isset($e['fecha_entrega'])) {
    $f = fecha($e, 'fecha_entrega', 'Fecha de entrega') ?? fallar('Poné la nueva fecha de entrega.');
    consulta('UPDATE ventas SET fecha_entrega = ? WHERE id = ?', [$f, $v['id']]);
    historial($v['id'], 'Fecha de entrega: ' . date('d/m/Y', strtotime($v['fecha_entrega'])) . ' → ' . date('d/m/Y', strtotime($f)));
  }
  if (isset($e['entregada'])) {
    consulta('UPDATE ventas SET entregado_en = IF(?, NOW(), NULL) WHERE id = ?', [$e['entregada'] ? 1 : 0, $v['id']]);
    historial($v['id'], $e['entregada'] ? 'Marcada como entregada' : 'Se quitó la marca de entregada');
    if (!$e['entregada'] && tiene_seguimiento($v['id'])) { // vuelve al tablero del taller
      procedimiento('taller_reabrir', [$v['id']]);
      procedimiento('taller_etapas_crear', [$v['id']]);
    }
  }
  db()->commit();
  salir(['ok' => true]);
}
