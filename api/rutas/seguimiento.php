<?php
/* Seguimiento: el cliente ve en qué etapa está su mueble, desde la web y sin usuario. La consulta está en el stored procedure
   seguimiento_ver (db/cambios/001-taller-seguimiento-contratos.sql), que devuelve solo lo público: ni precios, ni apellido, ni notas o problemas del taller. */

/** {codigo}: el código de seguimiento de la venta, el del link o escrito a mano. Va por POST para que no quede en los registros del servidor. */
function seguimiento() {
  $codigo = (string)(entrada()['codigo'] ?? '');
  $listas = preg_match('/^[A-Za-z0-9]{6}$/', $codigo) ? procedimiento('seguimiento_ver', [$codigo]) : [[]];
  if (!$listas[0]) {
    sleep(1); // como en el ingreso: freno simple para el que prueba códigos
    fallar('No encontramos ninguna compra con ese código. Revisá que esté completo: son 6 letras y números.', 404);
  }
  [$venta, $muebles, $etapas, $fotos] = $listas;
  // Las ventas de antes del taller y las que se cargaron sin seguimiento también tienen código, pero no hay nada para mostrar
  if (!$etapas) fallar('Tu compra no tiene seguimiento por la web. Escribinos por WhatsApp y te contamos cómo va.', 404);
  $pedido = $venta[0];
  foreach ($etapas as &$p) $p['fotos'] = array_column(array_filter($fotos, function ($f) use ($p) { return $f['item_etapa_id'] === $p['id']; }), 'url');
  unset($p);
  foreach ($muebles as &$m) {
    $m['pasos'] = array_values(array_map(function ($p) { unset($p['venta_item_id']); return $p; },
      array_filter($etapas, function ($p) use ($m) { return $p['venta_item_id'] === $m['id']; })));
  }
  unset($m);
  $pedido['muebles'] = $muebles;
  salir(['pedido' => $pedido]);
}
