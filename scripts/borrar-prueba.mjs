// El SQL que saca de IADEV la venta de una prueba automática y su cliente (el panel no borra ventas: las marca como eliminadas).
// Solo si el cliente es de prueba ("Prueba …", DNI 98…) y no tiene otra venta: un cliente cargado a mano no se toca.
export const borrarPrueba = (venta) => {
  const v = Number(venta), items = `(SELECT id FROM ventas_items WHERE venta_id = ${v})`;
  return `SET @cliente = (SELECT v.cliente_id FROM ventas v JOIN clientes c ON c.id = v.cliente_id JOIN personas p ON p.id = c.persona_id
      WHERE v.id = ${v} AND v.estado = 'eliminada' AND p.nombre = 'Prueba' AND p.dni LIKE '98______' AND (SELECT COUNT(*) FROM ventas o WHERE o.cliente_id = c.id) = 1);
    SET @persona = (SELECT persona_id FROM clientes WHERE id = @cliente);
    DELETE FROM items_problemas WHERE venta_item_id IN ${items} AND @cliente IS NOT NULL;
    DELETE FROM notificaciones WHERE venta_id = ${v} AND @cliente IS NOT NULL;
    DELETE FROM trabajos WHERE venta_id = ${v} AND @cliente IS NOT NULL;
    DELETE m FROM caja_movimientos m JOIN cobros c ON c.id = m.cobro_id WHERE c.venta_id = ${v} AND @cliente IS NOT NULL;
    DELETE FROM cobros WHERE venta_id = ${v} AND @cliente IS NOT NULL;
    DELETE FROM ventas_historial WHERE venta_id = ${v} AND @cliente IS NOT NULL;
    DELETE FROM ventas_items WHERE venta_id = ${v} AND @cliente IS NOT NULL;
    DELETE FROM ventas WHERE id = ${v} AND cliente_id = @cliente;
    DELETE FROM clientes_comercios WHERE cliente_id = @cliente;
    DELETE FROM clientes WHERE id = @cliente;
    DELETE FROM personas WHERE id = @persona;`;
};
