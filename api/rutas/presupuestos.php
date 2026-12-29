<?php
/* Presupuestos de fabricación: despiece e insumos de un mueble, con su costo y precio. Reemplazan la planilla de Excel.
   Total de un insumo = cantidad × costo unitario × porcentual (vacío = 100 %: melamina $100.000 al 50 % = $50.000).
   Costo = suma de los totales. Precio = costo × multiplicador (2,2 en el Excel).
   El precio final se redondea a mano. Los ve y los edita quien tiene precios.ver (todos menos el taller).
   Se pueden vincular a un modelo del catálogo (producto_id): el modelo muestra sus presupuestos (producto_ver).
   Cada mueble que se vende sale de un presupuesto (ventas_items.presupuesto_id): de ahí toma el nombre, la foto y el precio. */

const COSTO_SQL = '(SELECT ROUND(COALESCE(SUM(i.cantidad * i.costo_unitario * COALESCE(i.porcentaje, 100) / 100), 0), 2) FROM presupuestos_insumos i WHERE i.presupuesto_id = p.id)';
// La foto del presupuesto o, si no tiene, la primera del modelo vinculado: la que lleva el mueble al venderlo
const FOTO_SQL = "COALESCE(NULLIF(p.url_foto, ''), (SELECT pf.url FROM productos_fotos pf WHERE pf.producto_id = p.producto_id ORDER BY pf.orden LIMIT 1))";

function presupuestos_listar() {
  exigir('precios.ver');
  $presupuestos = consulta('SELECT p.id, p.nombre, p.grupo, p.producto_id, pr.nombre AS producto, p.url_foto, ' . FOTO_SQL . ' AS foto,
      p.multiplicador, p.multiplicador_lista, p.precio_final, p.precio_final_lista, ' . COSTO_SQL . ' AS costo,
      p.ancho_cm, p.alto_cm, p.profundidad_cm, p.texto_medidas, p.caracteristicas,
      COALESCE(p.actualizado_en, p.creado_en) AS actualizado_en
    FROM presupuestos p LEFT JOIN productos pr ON pr.id = p.producto_id ORDER BY p.grupo IS NULL, p.grupo, p.id')->fetchAll(); // en cada grupo, en el orden en que se cargaron (el del Excel)
  foreach ($presupuestos as &$x) $x['caracteristicas'] = json_decode($x['caracteristicas'] ?? '[]', true) ?: [];
  unset($x);
  salir([
    'presupuestos' => $presupuestos,
    // El último costo de cada insumo: el editor lo completa al elegir el nombre
    'insumos' => consulta('SELECT insumo, costo_unitario FROM (
        SELECT i.insumo, i.costo_unitario, ROW_NUMBER() OVER (PARTITION BY i.insumo ORDER BY COALESCE(p.actualizado_en, p.creado_en) DESC, i.id DESC) AS n
        FROM presupuestos_insumos i JOIN presupuestos p ON p.id = i.presupuesto_id) x
      WHERE n = 1 ORDER BY insumo')->fetchAll(),
  ]);
}

function presupuesto_ver() {
  exigir('precios.ver');
  $id = (int)($_GET['id'] ?? 0);
  $p = consulta('SELECT p.*, ' . COSTO_SQL . ' AS costo, ' . FOTO_SQL . ' AS foto, (SELECT pr.codigo FROM productos pr WHERE pr.id = p.producto_id) AS codigo
    FROM presupuestos p WHERE p.id = ?', [$id])->fetch();
  if (!$p) fallar('No existe ese presupuesto.', 404);
  $p['caracteristicas'] = json_decode($p['caracteristicas'] ?? '[]', true) ?: [];
  $p['cortes'] = consulta('SELECT pieza, ancho_cm, alto_cm, cantidad, material FROM presupuestos_cortes WHERE presupuesto_id = ? ORDER BY orden, id', [$id])->fetchAll();
  $p['insumos'] = consulta('SELECT insumo, cantidad, costo_unitario, porcentaje FROM presupuestos_insumos WHERE presupuesto_id = ? ORDER BY orden, id', [$id])->fetchAll();
  salir(['presupuesto' => $p]);
}

/** Número del cuerpo: null si viene vacío, error si no es número o se pasa de los límites. */
function numero($datos, $clave, $min, $max, $nombre) {
  $v = $datos[$clave] ?? null;
  if ($v === null || $v === '') return null;
  if (!is_numeric($v) || $v < $min || $v > $max) fallar("$nombre: tiene que ser un número entre " . str_replace(".", ",", $min) . " y $max.");
  return (float)$v;
}

/** Alta o modificación (con "id"). Cortes e insumos llegan completos y se reemplazan en la misma transacción. */
function presupuesto_guardar() {
  exigir('precios.ver');
  $e = entrada();
  $nombre = texto($e, 'nombre', 160, 'Nombre');
  if (!$nombre) fallar('Poné el nombre del mueble.');
  $producto = (int)($e['producto_id'] ?? 0) ?: null;
  if ($producto && !consulta('SELECT 1 FROM productos WHERE id = ?', [$producto])->fetchColumn()) fallar('No existe ese modelo del catálogo.');
  $datos = [
    'nombre' => $nombre,
    'grupo' => texto($e, 'grupo', 60, 'Grupo'),
    'producto_id' => $producto,
    'url_foto' => texto($e, 'url_foto', 500, 'Foto'),
    'notas' => texto($e, 'notas', 2000, 'Notas'),
    'ancho_cm' => numero($e, 'ancho_cm', 0, 9999, 'Ancho'),
    'alto_cm' => numero($e, 'alto_cm', 0, 9999, 'Alto'),
    'profundidad_cm' => numero($e, 'profundidad_cm', 0, 9999, 'Profundidad'),
    'texto_medidas' => texto($e, 'texto_medidas', 120, 'Medidas'),
    'caracteristicas' => json_encode(array_values(array_filter(array_map(function ($s) { return trim((string)$s); }, (array)($e['caracteristicas'] ?? [])), 'strlen')), JSON_UNESCAPED_UNICODE),
    'multiplicador' => numero($e, 'multiplicador', 0.01, 999, 'Multiplicador de contado') ?? fallar('Poné el multiplicador de contado (en el Excel, 2,2).'),
    'multiplicador_lista' => numero($e, 'multiplicador_lista', 0.01, 999, 'Multiplicador de lista') ?? fallar('Poné el multiplicador de lista (2,3).'),
    'precio_final' => numero($e, 'precio_final', 0, 999999999999, 'Precio final de contado'),
    'precio_final_lista' => numero($e, 'precio_final_lista', 0, 999999999999, 'Precio final de lista'),
    'actualizado_por' => usuario()['id'],
  ];

  $cortes = [];
  foreach ((array)($e['cortes'] ?? []) as $i => $c) {
    $n = $i + 1;
    $fila = [
      'pieza' => texto($c, 'pieza', 80, "Pieza $n"),
      'ancho_cm' => numero($c, 'ancho_cm', 0, 99999, "Pieza $n, ancho"),
      'alto_cm' => numero($c, 'alto_cm', 0, 99999, "Pieza $n, alto"),
      'cantidad' => (int)(numero($c, 'cantidad', 0, 9999, "Pieza $n, cantidad") ?? 1),
      'material' => texto($c, 'material', 80, "Pieza $n, material"),
    ];
    if ($fila['pieza'] !== null || $fila['ancho_cm'] !== null || $fila['alto_cm'] !== null || $fila['material'] !== null) $cortes[] = $fila; // las filas vacías no se guardan
  }
  $insumos = [];
  foreach ((array)($e['insumos'] ?? []) as $i => $x) {
    $n = $i + 1;
    $fila = [
      'insumo' => texto($x, 'insumo', 80, "Insumo $n"),
      'cantidad' => numero($x, 'cantidad', 0, 9999999, "Insumo $n, cantidad") ?? 0,
      'costo_unitario' => numero($x, 'costo_unitario', 0, 999999999999, "Insumo $n, costo unitario") ?? 0,
      'porcentaje' => numero($x, 'porcentaje', 0, 1000, "Insumo $n, porcentual"), // vacío = 100 %
    ];
    if ($fila['insumo'] === null) {
      if ($fila['cantidad'] || $fila['costo_unitario']) fallar("Insumo $n: falta el nombre.");
      continue;
    }
    $insumos[] = $fila;
  }

  $id = (int)($e['id'] ?? 0); // 0 = alta
  db()->beginTransaction();
  if ($id) {
    if (!consulta('SELECT 1 FROM presupuestos WHERE id = ? FOR UPDATE', [$id])->fetchColumn()) fallar('No existe ese presupuesto. Puede que otro usuario lo haya eliminado.', 404);
    // actualizado_en a mano: si solo cambiaron los insumos, la fila no cambia y MySQL no la actualiza sola
    consulta('UPDATE presupuestos SET ' . implode(', ', array_map(function ($k) { return "$k = ?"; }, array_keys($datos))) . ', actualizado_en = NOW() WHERE id = ?',
      array_merge(array_values($datos), [$id]));
  } else {
    consulta('INSERT INTO presupuestos (' . implode(', ', array_keys($datos)) . ') VALUES (' . implode(', ', array_fill(0, count($datos), '?')) . ')', array_values($datos));
    $id = (int)db()->lastInsertId();
  }
  consulta('DELETE FROM presupuestos_cortes WHERE presupuesto_id = ?', [$id]);
  consulta('DELETE FROM presupuestos_insumos WHERE presupuesto_id = ?', [$id]);
  foreach ($cortes as $i => $c)
    consulta('INSERT INTO presupuestos_cortes (presupuesto_id, orden, pieza, ancho_cm, alto_cm, cantidad, material) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [$id, $i, $c['pieza'], $c['ancho_cm'], $c['alto_cm'], $c['cantidad'], $c['material']]);
  foreach ($insumos as $i => $x)
    consulta('INSERT INTO presupuestos_insumos (presupuesto_id, orden, insumo, cantidad, costo_unitario, porcentaje) VALUES (?, ?, ?, ?, ?, ?)',
      [$id, $i, $x['insumo'], $x['cantidad'], $x['costo_unitario'], $x['porcentaje']]);
  db()->commit();
  salir(['id' => $id]);
}

/** {id}: se borra con su despiece e insumos. La foto queda en el servidor (puede usarla otro presupuesto, como al duplicar). */
function presupuesto_eliminar() {
  exigir('precios.ver');
  $id = (int)(entrada()['id'] ?? 0);
  // El taller y el seguimiento sacan de acá las medidas y el despiece del mueble vendido
  $venta = consulta("SELECT v.numero FROM ventas_items i JOIN ventas v ON v.id = i.venta_id WHERE i.presupuesto_id = ? AND v.estado <> 'eliminada' ORDER BY v.numero DESC LIMIT 1", [$id])->fetchColumn();
  if ($venta) fallar(sprintf('No se puede eliminar: se vendió en la LU-%04d y el taller usa sus medidas.', $venta), 409);
  consulta('DELETE FROM presupuestos WHERE id = ?', [$id]);
  salir(['ok' => true]);
}
