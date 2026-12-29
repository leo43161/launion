<?php
/* Plantillas de etapas del taller: los pasos por los que pasa un mueble y qué plantilla usa cada tipo. Solo configuracion.editar.
   Al registrar la venta, las etapas se copian al mueble (taller_etapas_crear): agregar, sacar o mover etapas vale para las ventas
   nuevas, y lo que ya está en fabricación termina con las que empezó. */

function etapas_ver() {
  exigir('configuracion.editar');
  $plantillas = consulta("SELECT pe.id, pe.nombre, pe.descripcion, pe.es_predeterminado,
      (SELECT COUNT(DISTINCT i.id) FROM ventas_items i JOIN ventas v ON v.id = i.venta_id JOIN items_etapas e ON e.venta_item_id = i.id AND e.estado = 'en_curso'
        WHERE i.plantilla_etapas_id = pe.id AND v.estado IN ('activa', 'pausa') AND v.entregado_en IS NULL) AS en_fabricacion
    FROM plantillas_etapas pe WHERE pe.activo = 1 ORDER BY pe.es_predeterminado DESC, pe.id")->fetchAll();
  $pasos = consulta('SELECT id, plantilla_etapas_id, nombre, nombre_corto, texto_cliente FROM plantillas_etapas_pasos ORDER BY posicion')->fetchAll();
  foreach ($plantillas as &$pl) $pl['pasos'] = array_values(array_filter($pasos, function ($p) use ($pl) { return $p['plantilla_etapas_id'] === $pl['id']; }));
  unset($pl);
  salir([
    'plantillas' => $plantillas,
    'categorias' => consulta('SELECT c.id, c.padre_id, c.nombre, c.plantilla_etapas_id AS plantilla_id,
        (SELECT COUNT(*) FROM productos p WHERE p.categoria_id = c.id AND p.eliminado_en IS NULL) AS productos
      FROM categorias c LEFT JOIN categorias a ON a.id = c.padre_id ORDER BY COALESCE(a.orden, c.orden), COALESCE(a.id, c.id), c.padre_id, c.orden, c.id')->fetchAll(),
    // Los modelos que no van con las etapas de su tipo
    'productos' => consulta('SELECT id, nombre, plantilla_etapas_id AS plantilla_id FROM productos WHERE plantilla_etapas_id IS NOT NULL AND eliminado_en IS NULL ORDER BY nombre')->fetchAll(),
  ]);
}

/** {id?, nombre, descripcion, pasos: [{id?, nombre, nombre_corto, texto_cliente}]}: una plantilla con todas sus etapas, en orden. */
function etapas_guardar() {
  exigir('configuracion.editar');
  $e = entrada();
  $id = (int)($e['id'] ?? 0);
  $nombre = texto($e, 'nombre', 80, 'El nombre de la plantilla') ?? fallar('Poné el nombre de la plantilla, por ejemplo Placares a medida.');
  $descripcion = texto($e, 'descripcion', 240, 'La descripción');
  $pasos = [];
  $vistos = [];
  foreach (array_values((array)($e['pasos'] ?? [])) as $i => $p) {
    $n = 'Etapa ' . ($i + 1);
    $p = ['id' => (int)($p['id'] ?? 0), 'nombre' => texto($p, 'nombre', 80, $n) ?? fallar("$n: falta el nombre."),
      'nombre_corto' => texto($p, 'nombre_corto', 14, "$n, nombre corto"), 'texto_cliente' => texto($p, 'texto_cliente', 240, "$n, lo que lee el cliente")];
    $clave = mb_strtolower($p['nombre']);
    if (isset($vistos[$clave])) fallar("La etapa “{$p['nombre']}” está dos veces.", 409);
    $vistos[$clave] = true;
    $pasos[] = $p;
  }
  // La última marca la entrega: con una sola, el mueble nacería listo para entregar
  if (count($pasos) < 2) fallar('Hacen falta al menos dos etapas: la última es la entrega.');
  if (count($pasos) > 20) fallar('Son demasiadas etapas: hasta 20.');

  db()->beginTransaction();
  if ($id && !consulta('SELECT id FROM plantillas_etapas WHERE id = ? AND activo = 1 FOR UPDATE', [$id])->fetchColumn()) fallar('Esa plantilla ya no está. Actualizá la pantalla.', 404);
  try {
    if ($id) consulta('UPDATE plantillas_etapas SET nombre = ?, descripcion = ? WHERE id = ?', [$nombre, $descripcion, $id]);
    else {
      consulta('INSERT INTO plantillas_etapas (nombre, descripcion) VALUES (?, ?)', [$nombre, $descripcion]);
      $id = (int)db()->lastInsertId();
    }
  } catch (PDOException $ex) {
    if (!es_duplicado($ex)) throw $ex;
    fallar("Ya hay una plantilla “{$nombre}”, o hubo una y la usan ventas viejas. Poné otro nombre.", 409);
  }
  $antes = [];
  foreach (consulta('SELECT id, nombre, texto_cliente, avisar_cliente FROM plantillas_etapas_pasos WHERE plantilla_etapas_id = ?', [$id])->fetchAll() as $p) $antes[$p['id']] = $p;

  // Un nombre o un texto corregido cambia también en lo que está en fabricación (las etapas sin terminar). Todos juntos, por si dos se cruzan los nombres
  $nombres = $textos = '';
  $de_nombres = $de_textos = $viejos = [];
  foreach ($pasos as $p) {
    $v = $antes[$p['id']] ?? null;
    if (!$v || ($v['nombre'] === $p['nombre'] && $v['texto_cliente'] === $p['texto_cliente'])) continue;
    $nombres .= ' WHEN ? THEN ?';
    $textos .= ' WHEN ? THEN ?';
    array_push($de_nombres, $v['nombre'], $p['nombre']);
    array_push($de_textos, $v['nombre'], $p['texto_cliente']);
    $viejos[] = $v['nombre'];
  }
  // Sin JOIN: con una sola tabla MySQL asigna en el orden escrito, y el texto se busca por el nombre viejo
  if ($viejos) consulta("UPDATE items_etapas SET texto_cliente = CASE nombre$textos END, nombre = CASE nombre$nombres END
      WHERE venta_item_id IN (SELECT id FROM ventas_items WHERE plantilla_etapas_id = ?) AND estado IN ('pendiente', 'en_curso')
        AND nombre IN (" . implode(',', array_fill(0, count($viejos), '?')) . ')',
    array_merge($de_textos, $de_nombres, [$id], $viejos));

  consulta('DELETE FROM plantillas_etapas_pasos WHERE plantilla_etapas_id = ?', [$id]);
  foreach ($pasos as $i => $p) consulta('INSERT INTO plantillas_etapas_pasos (plantilla_etapas_id, posicion, nombre, nombre_corto, texto_cliente, avisar_cliente) VALUES (?, ?, ?, ?, ?, ?)',
    [$id, $i + 1, $p['nombre'], $p['nombre_corto'], $p['texto_cliente'], $antes[$p['id']]['avisar_cliente'] ?? 0]);
  db()->commit();
  etapas_ver();
}

/** {id}: los tipos de mueble y los modelos que la usan pasan a la que les toca sin ella. Si ya la usó una venta, queda guardada pero no se puede elegir más. */
function etapas_quitar() {
  exigir('configuracion.editar');
  $id = (int)(entrada()['id'] ?? 0);
  db()->beginTransaction();
  $es = consulta('SELECT es_predeterminado FROM plantillas_etapas WHERE id = ? AND activo = 1 FOR UPDATE', [$id])->fetchColumn();
  if ($es === false) fallar('Esa plantilla ya no está. Actualizá la pantalla.', 404);
  if ($es) fallar('Es la que usan todos los muebles que no tienen otra. Elegí otra para eso y después quitala.', 409);
  consulta('UPDATE categorias SET plantilla_etapas_id = NULL WHERE plantilla_etapas_id = ?', [$id]);
  consulta('UPDATE productos SET plantilla_etapas_id = NULL WHERE plantilla_etapas_id = ?', [$id]);
  try {
    consulta('DELETE FROM plantillas_etapas WHERE id = ?', [$id]);
  } catch (PDOException $ex) {
    if (($ex->errorInfo[1] ?? 0) !== 1451) throw $ex; // 1451: la usa una venta
    consulta('UPDATE plantillas_etapas SET activo = 0 WHERE id = ?', [$id]);
  }
  db()->commit();
  etapas_ver();
}

/** {predeterminada, categorias: [{id, plantilla_id}], productos: [{id, plantilla_id}]}: qué plantilla usa cada mueble. En una categoría, null = la de su
    ambiente o la predeterminada. productos es la lista completa de los modelos con otra plantilla: el que no viene vuelve a la de su tipo. */
function etapas_uso() {
  exigir('configuracion.editar');
  $e = entrada();
  $hay = consulta('SELECT id FROM plantillas_etapas WHERE activo = 1')->fetchAll(PDO::FETCH_COLUMN);
  $predeterminada = (int)($e['predeterminada'] ?? 0);
  if (!in_array($predeterminada, $hay, true)) fallar('Elegí la plantilla para todos los muebles que no tienen otra.');
  db()->beginTransaction();
  consulta('UPDATE plantillas_etapas SET es_predeterminado = (id = ?)', [$predeterminada]);
  foreach ((array)($e['categorias'] ?? []) as $c) {
    $plantilla = (int)($c['plantilla_id'] ?? 0) ?: null;
    if ($plantilla && !in_array($plantilla, $hay, true)) fallar('Una de las plantillas elegidas ya no está. Actualizá la pantalla.', 409);
    consulta('UPDATE categorias SET plantilla_etapas_id = ? WHERE id = ?', [$plantilla, (int)($c['id'] ?? 0)]);
  }
  $propias = [];
  foreach ((array)($e['productos'] ?? []) as $p) {
    if (!in_array((int)($p['plantilla_id'] ?? 0), $hay, true)) fallar('Una de las plantillas elegidas ya no está. Actualizá la pantalla.', 409);
    $propias[(int)($p['id'] ?? 0)] = (int)$p['plantilla_id'];
  }
  // Solo los que cambian: así no se toca la fecha de modificación de los demás
  consulta('UPDATE productos SET plantilla_etapas_id = NULL WHERE plantilla_etapas_id IS NOT NULL' . ($propias ? ' AND id NOT IN (' . implode(',', array_keys($propias)) . ')' : ''));
  foreach ($propias as $id => $plantilla) consulta('UPDATE productos SET plantilla_etapas_id = ? WHERE id = ? AND NOT (plantilla_etapas_id <=> ?)', [$plantilla, $id, $plantilla]);
  db()->commit();
  etapas_ver();
}
