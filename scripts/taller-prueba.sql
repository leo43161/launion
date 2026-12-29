-- Ventas inventadas en distintas etapas del taller, SOLO para IADEV: lo carga scripts/iadev.mjs después de db/cambios/.
-- No se importa en Ferozo. Usa los clientes de scripts/clientes-prueba.sql y los usuarios de prueba; las fechas son relativas a hoy.
--   Combo de cómoda y banquito, atrasada: la cómoda con un problema sin resolver.
--   Baulera tapizada (Tapicería), se entrega mañana. Escritorio y banquito, en tiempo. Una cómoda lista para entregar.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
START TRANSACTION;
SET @u = (SELECT id FROM usuarios WHERE nombre_usuario = 'vendedor1');
SET @v = (SELECT empleado_id FROM usuarios WHERE id = @u);
SET @t = (SELECT id FROM usuarios WHERE nombre_usuario = 'taller1');

CREATE TEMPORARY TABLE prueba (venta INT, dni VARCHAR(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci, dias INT, entrega VARCHAR(6), modelo VARCHAR(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  detalle TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci, notas TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci, cantidad INT, etapa INT);
INSERT INTO prueba VALUES
  (1, '99100001', -4, 'envio', 'Cómoda 8 Cajones Premium', 'Cómoda de 8 cajones con correderas de cierre suave.', 'Tiradores negros. Medir la pared antes de cortar.', 1, 4),
  (1, '99100001', -4, 'envio', 'Banquito Pétalos', 'Banquito al tono de la cómoda.', NULL, 2, 3),
  (2, '99100002', 1, 'envio', 'Baulera Tapizada', 'Baulera tapizada en pana gris.', 'La tela la trae el cliente.', 1, 5),
  (3, '99100003', 9, 'retiro', 'Escritorio Toto', 'Escritorio con dos cajones.', NULL, 1, 1),
  (3, '99100003', 9, 'retiro', 'Banquito Alto Redondo', 'Banquito alto para el escritorio.', NULL, 1, 2),
  (4, '99100004', 3, 'retiro', 'Cómoda 6 Cajones en blanco', 'Cómoda de 6 cajones en melamina blanca.', NULL, 1, 7);

INSERT INTO ventas (numero, cliente_id, vendedor_id, creado_por, vendido_en, fecha_entrega, tipo_entrega, direccion_entrega_id, subtotal, total, notas)
  SELECT (SELECT IFNULL(MAX(numero), 0) FROM ventas n) + x.venta, c.id, @v, @u, CURDATE() - INTERVAL 25 DAY + INTERVAL 11 HOUR, CURDATE() + INTERVAL x.dias DAY, x.entrega,
    IF(x.entrega = 'envio', (SELECT MIN(d.id) FROM direcciones d WHERE d.persona_id = p.id AND d.tipo = 'particular'), NULL), x.total, x.total, 'Prueba del taller'
  FROM (SELECT venta, dni, dias, entrega, SUM(cantidad) * 200000 AS total FROM prueba GROUP BY venta, dni, dias, entrega) x
    JOIN personas p ON p.dni = x.dni JOIN clientes c ON c.persona_id = p.id ORDER BY x.venta;
SET @base = (SELECT MIN(numero) - 1 FROM ventas WHERE notas = 'Prueba del taller');
INSERT INTO ventas_items (venta_id, producto_id, codigo, nombre, descripcion, cantidad, precio_unitario, notas_taller, url_foto)
  SELECT v.id, p.id, p.codigo, x.modelo, x.detalle, x.cantidad, 200000, x.notas, (SELECT f.url FROM productos_fotos f WHERE f.producto_id = p.id ORDER BY f.orden LIMIT 1)
  FROM prueba x JOIN ventas v ON v.numero = @base + x.venta LEFT JOIN productos p ON p.id = (SELECT MIN(q.id) FROM productos q WHERE q.nombre = x.modelo) ORDER BY x.venta, x.etapa DESC;
INSERT INTO ventas_historial (venta_id, usuario_id, texto, creado_en) SELECT id, @u, 'Venta registrada', vendido_en FROM ventas WHERE notas = 'Prueba del taller';

-- De a una: las demás ventas de la copia quedan como las viejas del cliente, sin seguimiento
CALL taller_etapas_crear((SELECT id FROM ventas WHERE numero = @base + 1));
CALL taller_etapas_crear((SELECT id FROM ventas WHERE numero = @base + 2));
CALL taller_etapas_crear((SELECT id FROM ventas WHERE numero = @base + 3));
CALL taller_etapas_crear((SELECT id FROM ventas WHERE numero = @base + 4));
-- Lo ya hecho: una etapa cada 3 días desde la venta
UPDATE items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id JOIN ventas v ON v.id = i.venta_id JOIN prueba x ON v.numero = @base + x.venta AND x.modelo = i.nombre
  SET e.estado = CASE WHEN e.posicion < x.etapa THEN 'terminada' WHEN e.posicion = x.etapa THEN 'en_curso' ELSE 'pendiente' END,
    e.iniciado_en = IF(e.posicion <= x.etapa, v.vendido_en + INTERVAL 3 * (e.posicion - 1) DAY, NULL),
    e.terminado_en = IF(e.posicion < x.etapa, v.vendido_en + INTERVAL 3 * e.posicion DAY, NULL), e.terminado_por = IF(e.posicion < x.etapa, @t, NULL)
  WHERE v.notas = 'Prueba del taller';
INSERT INTO items_problemas (venta_item_id, item_etapa_id, texto, reportado_por, reportado_en)
  SELECT i.id, e.id, 'Falta material: correderas de cierre suave', @t, NOW() - INTERVAL 1 DAY FROM ventas_items i JOIN ventas v ON v.id = i.venta_id JOIN items_etapas e ON e.venta_item_id = i.id AND e.estado = 'en_curso'
  WHERE v.numero = @base + 1 AND i.nombre = 'Cómoda 8 Cajones Premium';
-- Una foto del avance (del catálogo), para ver cómo le llega al cliente en el seguimiento
INSERT INTO items_etapas_fotos (item_etapa_id, url, subido_por)
  SELECT e.id, 'assets/productos/fotos/625e25e5-faf5-4c90-940e-7abc0cd6b4b0/fabrica.jpg', @t FROM items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id JOIN ventas v ON v.id = i.venta_id
  WHERE v.numero = @base + 1 AND i.nombre = 'Cómoda 8 Cajones Premium' AND e.posicion = 3;
DROP TEMPORARY TABLE prueba;
COMMIT;
