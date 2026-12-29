<?php
/* Contratos y condiciones: los documentos que se escriben en el panel y se bajan en PDF para pasárselos al cliente.
   Los ve y los baja quien vende (ventas.crear); los escribe solo configuracion.editar (el Administrador).
   El contenido es el HTML del editor. El panel lo muestra siempre a través del editor, que descarta todo lo que no sea texto con formato. */

function puede_documentos() { if (!puede('configuracion.editar')) exigir('ventas.crear'); }

function documentos_filas($donde, $params = [], $columnas = '') {
  return consulta("SELECT d.id, d.nombre, d.creado_en, COALESCE(d.actualizado_en, d.creado_en) AS actualizado_en,
      COALESCE(NULLIF(TRIM(CONCAT_WS(' ', p.nombre, p.apellido)), ''), u.nombre_usuario) AS actualizado_por$columnas
    FROM documentos d LEFT JOIN usuarios u ON u.id = d.actualizado_por LEFT JOIN empleados e ON e.id = u.empleado_id LEFT JOIN personas p ON p.id = e.persona_id
    WHERE d.eliminado_en IS NULL AND $donde ORDER BY d.nombre, d.id", $params)->fetchAll();
}

function documentos_listar() {
  puede_documentos();
  salir(['documentos' => documentos_filas('1')]);
}

function documento_ver() {
  puede_documentos();
  salir(['documento' => documentos_filas('d.id = ?', [(int)($_GET['id'] ?? 0)], ', d.contenido')[0] ?? fallar('No existe ese documento.', 404)]);
}

/** {id?, nombre, contenido} */
function documento_guardar() {
  exigir('configuracion.editar');
  $e = entrada();
  $id = (int)($e['id'] ?? 0);
  $nombre = texto($e, 'nombre', 120, 'El nombre') ?? fallar('Poné el nombre del documento, por ejemplo Condiciones de venta.');
  $contenido = (string)($e['contenido'] ?? '');
  if (strlen($contenido) > 2000000) fallar('El documento es demasiado largo.');
  if ($id) {
    if (!consulta('SELECT id FROM documentos WHERE id = ? AND eliminado_en IS NULL', [$id])->fetchColumn()) fallar('Ese documento ya no está. Puede que lo hayan eliminado.', 404);
    consulta('UPDATE documentos SET nombre = ?, contenido = ?, actualizado_por = ?, actualizado_en = NOW() WHERE id = ?', [$nombre, $contenido, usuario()['id'], $id]);
  } else {
    consulta('INSERT INTO documentos (nombre, contenido, actualizado_por) VALUES (?, ?, ?)', [$nombre, $contenido, usuario()['id']]);
    $id = (int)db()->lastInsertId();
  }
  salir(['id' => $id]);
}

/** {id, eliminado: 1 | 0}: no se borra, deja de mostrarse. Con 0 vuelve ("Deshacer"). */
function documento_estado() {
  exigir('configuracion.editar');
  $e = entrada();
  consulta('UPDATE documentos SET eliminado_en = ' . (empty($e['eliminado']) ? 'NULL' : 'NOW()') . ', actualizado_en = actualizado_en WHERE id = ?', [(int)($e['id'] ?? 0)]);
  salir(['ok' => true]);
}
