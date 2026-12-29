<?php
/* Taller: en qué etapa está cada mueble vendido. La lógica está en los stored procedures taller_* (db/cambios/001-taller-seguimiento-contratos.sql).
   Tablero, avanzar y reportar problemas: taller.avanzar (el rol Taller y el Administrador, por "*").
   Ver la fabricación de una venta: también ventas.crear (Vendedor). Dar por resuelto un problema: taller.resolver (solo el Administrador, por "*").
   Nada de esto devuelve precios, cobros ni el teléfono del cliente. */

function taller_tablero() {
  exigir('taller.avanzar');
  salir(['etapas' => procedimiento('taller_recorridos')[0], 'muebles' => muebles_taller(null)]);
}

/** ?id=<venta> o ?item=<mueble>: los muebles de esa venta con sus etapas, fotos, problemas y croquis. */
function taller_venta() {
  if (!puede('taller.avanzar')) exigir('ventas.crear');
  $venta = (int)($_GET['id'] ?? 0);
  if (!$venta) $venta = (int)consulta('SELECT venta_id FROM ventas_items WHERE id = ?', [(int)($_GET['item'] ?? 0)])->fetchColumn();
  $muebles = $venta ? muebles_taller($venta) : [];
  if (!$muebles) fallar('No encontramos ese mueble. Puede que lo hayan sacado de la venta.', 404);
  [$etapas, $fotos, $problemas, $adjuntos] = procedimiento('taller_detalle', [$venta]);
  $de = function ($filas, $clave, $id) { // las filas de ese mueble (o etapa), sin la columna que las une
    return array_values(array_map(function ($f) use ($clave) { unset($f[$clave]); return $f; }, array_filter($filas, function ($f) use ($clave, $id) { return $f[$clave] === $id; })));
  };
  foreach ($etapas as &$e) $e['fotos'] = array_column($de($fotos, 'item_etapa_id', $e['id']), 'url');
  unset($e);
  foreach ($muebles as &$m) {
    $m['pasos'] = $de($etapas, 'venta_item_id', $m['id']);
    $m['problemas'] = $de($problemas, 'venta_item_id', $m['id']);
    $m['adjuntos'] = array_column($de($adjuntos, 'venta_item_id', $m['id']), 'url');
  }
  unset($m);
  // Para mandarle el link al cliente: solo a quien ve las ventas
  $seguimiento = puede('ventas.crear') ? consulta('SELECT v.codigo_seguimiento AS codigo, pe.nombre
    FROM ventas v JOIN clientes c ON c.id = v.cliente_id JOIN personas pe ON pe.id = c.persona_id WHERE v.id = ?', [$venta])->fetch() : null;
  salir(['muebles' => $muebles, 'seguimiento' => $seguimiento]);
}

function muebles_taller($venta) {
  $muebles = procedimiento('taller_muebles', [$venta])[0];
  foreach ($muebles as &$m) $m['extras'] = json_decode((string)$m['extras'], true) ?: [];
  return $muebles;
}

/** {item_id, posicion, saltear?, nota?, foto?}: termina o saltea la etapa actual (posicion) y pasa a la siguiente. */
function taller_avanzar() {
  exigir('taller.avanzar');
  $e = entrada();
  $foto = $e['foto'] ?? null;
  // Solo lo que subió la pantalla (subir con carpeta=ventas)
  if ($foto !== null && (!is_string($foto) || !preg_match('#^assets/ventas/[a-f0-9]{32}\.(jpe?g|png|webp)$#', $foto))) fallar('Esa foto no es válida. Sacala de nuevo.');
  procedimiento('taller_avanzar', [(int)($e['item_id'] ?? 0), (int)($e['posicion'] ?? 0), empty($e['saltear']) ? 0 : 1, texto($e, 'nota', 500, 'Nota'), $foto, usuario()['id']]);
  salir(['ok' => true]);
}

/** {item_id, posicion}: vuelve a la etapa que se acaba de terminar. */
function taller_deshacer() {
  exigir('taller.avanzar');
  $e = entrada();
  procedimiento('taller_deshacer', [(int)($e['item_id'] ?? 0), (int)($e['posicion'] ?? 0), usuario()['id']]);
  salir(['ok' => true]);
}

/** {item_id, texto} */
function taller_problema() {
  exigir('taller.avanzar');
  $e = entrada();
  procedimiento('taller_problema_reportar', [(int)($e['item_id'] ?? 0), texto($e, 'texto', 500, 'Qué pasó') ?? fallar('Contá qué pasó.'), usuario()['id']]);
  salir(['ok' => true]);
}

/** {id} */
function taller_problema_resolver() {
  exigir('taller.resolver');
  procedimiento('taller_problema_resolver', [(int)(entrada()['id'] ?? 0), usuario()['id']]);
  salir(['ok' => true]);
}
