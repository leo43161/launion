-- 001 · Taller, seguimiento para el cliente, contratos y etapas por producto
--
-- Es UN solo archivo: reúne todo lo que la base necesita para el código nuevo de la rama dev.
-- Cómo se corre: en phpMyAdmin, entrar a la base a0101073_devuni, pestaña SQL, pegar TODO este archivo y Continuar (o pestaña Importar y elegir el archivo).
-- Primero revisa la base. Si algo no es como se espera, frena ANTES de cambiar nada y dice qué es.
-- Se puede correr más de una vez, o volver a correrlo si se cortó: sigue con lo que falte y no repite ni pisa datos.
-- Si termina en verde está todo: al final muestra un control con todo en OK. Si algo quedó sin hacer, sale en rojo y dice qué.
--
-- Estructura: aprobada por Juan el 28/12/2026. Solo agrega; no modifica ni borra nada de lo que ya está.
--   documentos                      tabla nueva: los contratos y condiciones que se escriben en el panel y se bajan en PDF. Arranca vacía.
--   productos.plantilla_etapas_id   columna nueva: las etapas del taller de ese modelo. Vacía = las de su tipo de mueble.
--
-- Datos que agrega o cambia:
--   plantillas_etapas         2 filas: los recorridos "Melamina y MDF" (el que se usa si no hay otro) y "Tapicería". Solo si todavía no hay ninguno.
--   plantillas_etapas_pasos   14 filas: las 7 etapas de cada recorrido, con el texto que va a leer el cliente.
--   categorias                4 tipos de mueble pasan a usar Tapicería: Respaldos de cama, Bauleras, Banquitos, Sillas y sillones.
--   roles                     al rol Taller le suma el permiso "taller.avanzar" (hoy no tiene ninguno) y le cambia la descripción.
--
-- Las ventas que ya están cargadas NO se tocan: quedan sin seguimiento, como hasta ahora. Las nuevas entran al taller al guardarlas y una vieja se
-- suma desde su ficha, con el botón "Activar seguimiento". El código que está publicado hoy sigue andando igual con estos cambios.
--
-- Stored procedures que crea (si ya están, los reemplaza):
--   taller_etapas_crear        copia las etapas del recorrido a los muebles de una venta que no las tienen
--   taller_opciones            las etapas que le tocan a cada mueble de una venta, para elegir en cuál está antes de activar su seguimiento
--   taller_ubicar              al activar una venta vieja: pone un mueble en la etapa en la que está hoy
--   taller_quitar              le saca el seguimiento a una venta: borra las etapas, fotos y problemas de sus muebles
--   taller_recorridos          los recorridos y sus etapas
--   taller_muebles             los muebles en fabricación (el tablero) o los de una venta
--   taller_detalle             etapas, fotos, problemas y croquis de los muebles de una venta
--   taller_avanzar             termina o saltea la etapa actual y pasa a la siguiente; la última marca la entrega
--   taller_deshacer            vuelve atrás el último paso (el mismo usuario, hasta 2 minutos después)
--   taller_reabrir             al quitarle "entregada" a una venta, sus muebles terminados vuelven a la última etapa
--   taller_problema_reportar   reporta un problema
--   taller_problema_resolver   lo da por resuelto
--   seguimiento_ver            lo que ve el cliente de su compra en la web, con el código de seguimiento
--   seguimiento_codigo         al cargar una venta: si a su código ya lo tiene otra, le pone uno nuevo
--
-- Volver atrás: DROP PROCEDURE de los 14; DROP TABLE documentos (se pierden los contratos cargados); ALTER TABLE productos DROP FOREIGN KEY
-- fk_productos_plantilla_etapas_id, DROP COLUMN plantilla_etapas_id; y borrar los datos de arriba. Si el taller ya cargó avances, se pierden.

-- En la base real (a0101073_launion) no corre, salvo que el equipo ya lo haya revisado: ahí se cambia este NO por SI.
SET @en_produccion = 'NO';

-- Ojo si se edita: con 50 sentencias o más, phpMyAdmin deja de mostrar los resultados y no se ve el control del final.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci, SESSION group_concat_max_len = 65535,
  SESSION sql_mode = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

-- ==================== 1. Revisión: hasta acá no se cambia nada ====================

-- Las columnas que usa este archivo y que ya tienen que estar
SET @usa = '[
"ventas.id","ventas.numero","ventas.cliente_id","ventas.estado","ventas.motivo_estado","ventas.vendido_en","ventas.fecha_entrega","ventas.tipo_entrega","ventas.direccion_entrega_id","ventas.entregado_en","ventas.codigo_seguimiento",
"ventas_items.id","ventas_items.venta_id","ventas_items.producto_id","ventas_items.presupuesto_id","ventas_items.plantilla_etapas_id","ventas_items.nombre","ventas_items.codigo","ventas_items.descripcion","ventas_items.cantidad","ventas_items.url_foto","ventas_items.notas_taller","ventas_items.extras","ventas_items.notas_terminacion","ventas_items.material_id","ventas_items.color_id","ventas_items.color_secundario_id","ventas_items.ancho_cm","ventas_items.alto_cm","ventas_items.profundidad_cm","ventas_items.diametro_cm",
"ventas_items_adjuntos.id","ventas_items_adjuntos.venta_item_id","ventas_items_adjuntos.url",
"ventas_historial.venta_id","ventas_historial.usuario_id","ventas_historial.texto",
"items_etapas.id","items_etapas.venta_item_id","items_etapas.posicion","items_etapas.nombre","items_etapas.texto_cliente","items_etapas.avisar_cliente","items_etapas.estado","items_etapas.iniciado_en","items_etapas.terminado_en","items_etapas.terminado_por","items_etapas.nota",
"items_etapas_fotos.id","items_etapas_fotos.item_etapa_id","items_etapas_fotos.url","items_etapas_fotos.visible_cliente","items_etapas_fotos.subido_por",
"items_problemas.id","items_problemas.venta_item_id","items_problemas.item_etapa_id","items_problemas.texto","items_problemas.reportado_por","items_problemas.reportado_en","items_problemas.resuelto_por","items_problemas.resuelto_en",
"plantillas_etapas.id","plantillas_etapas.nombre","plantillas_etapas.descripcion","plantillas_etapas.es_predeterminado","plantillas_etapas.activo",
"plantillas_etapas_pasos.id","plantillas_etapas_pasos.plantilla_etapas_id","plantillas_etapas_pasos.posicion","plantillas_etapas_pasos.nombre","plantillas_etapas_pasos.nombre_corto","plantillas_etapas_pasos.texto_cliente","plantillas_etapas_pasos.avisar_cliente",
"categorias.id","categorias.padre_id","categorias.nombre","categorias.plantilla_etapas_id",
"productos.id","productos.categoria_id","productos.nombre","productos.ancho_cm","productos.alto_cm","productos.profundidad_cm","productos.diametro_cm","productos.texto_medidas","productos.eliminado_en",
"presupuestos.id","presupuestos.producto_id","presupuestos.ancho_cm","presupuestos.alto_cm","presupuestos.profundidad_cm","presupuestos.texto_medidas",
"clientes.id","clientes.persona_id",
"personas.id","personas.nombre","personas.apellido",
"direcciones.id","direcciones.persona_id","direcciones.tipo","direcciones.localidad_id","direcciones.es_principal",
"localidades.id","localidades.nombre",
"materiales.id","materiales.nombre",
"colores.id","colores.nombre",
"usuarios.id","usuarios.nombre_usuario","usuarios.empleado_id",
"empleados.id","empleados.persona_id",
"roles.nombre","roles.descripcion","roles.permisos"
]';
SET @freno = (SELECT CASE
    WHEN DATABASE() IS NULL THEN 'NO SE CAMBIO NADA. No elegiste la base: entra a a0101073_devuni y pegalo ahi.'
    WHEN DATABASE() = 'a0101073_launion' AND @en_produccion <> 'SI' THEN 'NO SE CAMBIO NADA. Esta es la base REAL (a0101073_launion). Entra a a0101073_devuni y pegalo ahi.'
    WHEN r.faltan IS NOT NULL THEN LEFT(CONCAT('NO SE CAMBIO NADA. A esta base le falta: ', r.faltan), 125)
    -- Lo que este archivo crea, por si ya hay algo con el mismo nombre que sea otra cosa
    WHEN r.documentos > 0 AND (r.documentos <> 7 OR r.documentos_bien <> 7) THEN 'NO SE CAMBIO NADA. Ya hay una tabla documentos con otras columnas: hay que verla antes de seguir.'
    WHEN r.columna <> 'int' THEN 'NO SE CAMBIO NADA. productos.plantilla_etapas_id ya existe y es de otro tipo.'
  END FROM (SELECT
    (SELECT GROUP_CONCAT(u.columna ORDER BY u.columna SEPARATOR ', ')
      FROM JSON_TABLE(@usa, '$[*]' COLUMNS (columna VARCHAR(130) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PATH '$')) u
        LEFT JOIN (SELECT CONVERT(CONCAT(TABLE_NAME, '.', COLUMN_NAME) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS columna
          FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()) hay ON hay.columna = u.columna
      WHERE hay.columna IS NULL) AS faltan,
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documentos') AS documentos,
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documentos'
      AND CONCAT(COLUMN_NAME, ' ', DATA_TYPE) IN ('id int', 'nombre varchar', 'contenido mediumtext', 'creado_en datetime', 'actualizado_en datetime', 'actualizado_por int', 'eliminado_en datetime')) AS documentos_bien,
    (SELECT DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'productos' AND COLUMN_NAME = 'plantilla_etapas_id') AS columna
  ) r);
-- Si hay un motivo para frenar, esta línea da error a propósito con ese motivo, y phpMyAdmin no sigue con lo de abajo
DO IF(@freno IS NULL, 0, UUID_TO_BIN(@freno));

-- ==================== 2. Estructura ====================

CREATE TABLE IF NOT EXISTS documentos (
  id int NOT NULL AUTO_INCREMENT,
  nombre varchar(120) NOT NULL COMMENT 'Ej: Condiciones de venta',
  contenido mediumtext NOT NULL COMMENT 'El documento en HTML, como lo guarda el editor del panel',
  creado_en datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  actualizado_por int DEFAULT NULL,
  eliminado_en datetime DEFAULT NULL COMMENT 'Con fecha, no se muestra. Se puede recuperar',
  PRIMARY KEY (id),
  CONSTRAINT fk_documentos_actualizado_por FOREIGN KEY (actualizado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Contratos y condiciones. Se escriben en el panel y se bajan en PDF';

-- ADD COLUMN no tiene "si no existe": se arma con lo que falte, la columna con su relación o la relación sola
SET @cambio = (SELECT CASE
    WHEN r.columna = 0 THEN 'ALTER TABLE productos ADD COLUMN plantilla_etapas_id int DEFAULT NULL COMMENT ''Las etapas del taller de este modelo. NULL = las de su categoría'', ADD CONSTRAINT fk_productos_plantilla_etapas_id FOREIGN KEY (plantilla_etapas_id) REFERENCES plantillas_etapas (id)'
    WHEN r.relacion = 0 THEN 'ALTER TABLE productos ADD CONSTRAINT fk_productos_plantilla_etapas_id FOREIGN KEY (plantilla_etapas_id) REFERENCES plantillas_etapas (id)'
    ELSE 'DO 0'
  END FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'productos' AND COLUMN_NAME = 'plantilla_etapas_id') AS columna,
    (SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'productos'
      AND COLUMN_NAME = 'plantilla_etapas_id' AND REFERENCED_TABLE_NAME = 'plantillas_etapas') AS relacion
  ) r);
PREPARE cambio FROM @cambio;
EXECUTE cambio;

-- ==================== 3. Stored procedures ====================
-- SQL SECURITY INVOKER: corren con los permisos de quien los llama (el usuario de la API), no de quien los creó.
-- Los textos llevan su COLLATE: la base viene con otro orden que las tablas, y sin eso da el error 1267.
-- SIGNAL '45000' es un aviso para la persona: la API lo muestra tal cual.

DELIMITER $$

DROP PROCEDURE IF EXISTS taller_etapas_crear $$
CREATE PROCEDURE taller_etapas_crear(IN p_venta_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Crea las etapas de los muebles de UNA venta que no las tienen. Va dentro de la transacción de quien la llama'
BEGIN
  -- El recorrido de cada mueble: el elegido en la venta; si no, el del modelo, el de su tipo de mueble, el de su ambiente o el predeterminado
  UPDATE ventas_items i
    JOIN ventas v ON v.id = i.venta_id
    LEFT JOIN presupuestos pr ON pr.id = i.presupuesto_id
    LEFT JOIN productos p ON p.id = COALESCE(i.producto_id, pr.producto_id)
    LEFT JOIN categorias c ON c.id = p.categoria_id
    LEFT JOIN categorias cp ON cp.id = c.padre_id
  SET i.plantilla_etapas_id = COALESCE(p.plantilla_etapas_id, c.plantilla_etapas_id, cp.plantilla_etapas_id,
    (SELECT pe.id FROM plantillas_etapas pe WHERE pe.activo = 1 ORDER BY pe.es_predeterminado DESC, pe.id LIMIT 1))
  WHERE i.plantilla_etapas_id IS NULL AND v.id = p_venta_id
    AND v.estado IN ('activa', 'pausa') AND v.entregado_en IS NULL;

  -- Se copian: si después cambia el recorrido, los muebles en fabricación siguen con las etapas que tenían
  INSERT INTO items_etapas (venta_item_id, posicion, nombre, texto_cliente, avisar_cliente, estado, iniciado_en)
  SELECT i.id, pp.posicion, pp.nombre, pp.texto_cliente, pp.avisar_cliente,
    IF(pp.posicion = pri.primera, 'en_curso', 'pendiente'), IF(pp.posicion = pri.primera, NOW(), NULL)
  FROM ventas_items i
    JOIN ventas v ON v.id = i.venta_id
    JOIN plantillas_etapas_pasos pp ON pp.plantilla_etapas_id = i.plantilla_etapas_id
    JOIN (SELECT plantilla_etapas_id, MIN(posicion) AS primera FROM plantillas_etapas_pasos GROUP BY plantilla_etapas_id) pri
      ON pri.plantilla_etapas_id = i.plantilla_etapas_id
  WHERE v.id = p_venta_id AND v.estado IN ('activa', 'pausa') AND v.entregado_en IS NULL
    AND NOT EXISTS (SELECT 1 FROM items_etapas ya WHERE ya.venta_item_id = i.id)
  ORDER BY i.id, pp.posicion;
END $$

DROP PROCEDURE IF EXISTS taller_opciones $$
CREATE PROCEDURE taller_opciones(IN p_venta_id INT)
  READS SQL DATA SQL SECURITY INVOKER
  COMMENT 'Las etapas que le tocan a cada mueble de una venta, con la misma regla que taller_etapas_crear. No crea nada'
BEGIN
  SELECT m.id AS venta_item_id, pp.posicion, pp.nombre
  FROM (
    SELECT i.id, COALESCE(i.plantilla_etapas_id, p.plantilla_etapas_id, c.plantilla_etapas_id, cp.plantilla_etapas_id,
      (SELECT pe.id FROM plantillas_etapas pe WHERE pe.activo = 1 ORDER BY pe.es_predeterminado DESC, pe.id LIMIT 1)) AS plantilla
    FROM ventas_items i
      LEFT JOIN presupuestos pr ON pr.id = i.presupuesto_id
      LEFT JOIN productos p ON p.id = COALESCE(i.producto_id, pr.producto_id)
      LEFT JOIN categorias c ON c.id = p.categoria_id
      LEFT JOIN categorias cp ON cp.id = c.padre_id
    WHERE i.venta_id = p_venta_id
  ) m JOIN plantillas_etapas_pasos pp ON pp.plantilla_etapas_id = m.plantilla
  ORDER BY m.id, pp.posicion;
END $$

DROP PROCEDURE IF EXISTS taller_ubicar $$
CREATE PROCEDURE taller_ubicar(IN p_venta_id INT, IN p_item_id INT, IN p_posicion SMALLINT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Pone un mueble recién sumado al taller en la etapa en la que está. Las anteriores quedan hechas, sin fecha ni autor. Va dentro de la transacción de quien la llama'
BEGIN
  IF NOT EXISTS (SELECT 1 FROM items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id
      WHERE i.venta_id = p_venta_id AND i.id = p_item_id AND e.posicion = p_posicion) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cambiaron los muebles o las etapas de esta venta. Actualizá la página y probá de nuevo.';
  END IF;
  UPDATE items_etapas SET estado = CASE WHEN posicion < p_posicion THEN 'terminada' WHEN posicion = p_posicion THEN 'en_curso' ELSE 'pendiente' END,
    iniciado_en = IF(posicion = p_posicion, NOW(), NULL)
  WHERE venta_item_id = p_item_id;
END $$

DROP PROCEDURE IF EXISTS taller_quitar $$
CREATE PROCEDURE taller_quitar(IN p_venta_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Le saca el seguimiento a una venta: borra las etapas, fotos y problemas de sus muebles. Va dentro de la transacción de quien la llama'
BEGIN
  DELETE ip FROM items_problemas ip JOIN ventas_items i ON i.id = ip.venta_item_id WHERE i.venta_id = p_venta_id;
  DELETE e FROM items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id WHERE i.venta_id = p_venta_id; -- las fotos se van con su etapa
  UPDATE ventas_items SET plantilla_etapas_id = NULL WHERE venta_id = p_venta_id; -- si se vuelve a activar, toma las etapas de ese momento
END $$

DROP PROCEDURE IF EXISTS taller_recorridos $$
CREATE PROCEDURE taller_recorridos()
  READS SQL DATA SQL SECURITY INVOKER
  COMMENT 'Los recorridos activos con sus etapas, primero el predeterminado'
BEGIN
  SELECT pe.id AS recorrido_id, pe.nombre AS recorrido, pp.posicion, pp.nombre, COALESCE(pp.nombre_corto, LEFT(pp.nombre, 14)) AS corto
  FROM plantillas_etapas pe JOIN plantillas_etapas_pasos pp ON pp.plantilla_etapas_id = pe.id
  WHERE pe.activo = 1
  ORDER BY pe.es_predeterminado DESC, pe.id, pp.posicion;
END $$

DROP PROCEDURE IF EXISTS taller_muebles $$
CREATE PROCEDURE taller_muebles(IN p_venta_id INT)
  READS SQL DATA SQL SECURITY INVOKER
  COMMENT 'Un renglón por mueble. NULL = el tablero: lo que está en fabricación, lo más urgente arriba y lo pausado al final. Sin precios ni teléfono: lo ve el taller'
BEGIN
  SELECT m.id, m.venta_id, m.numero, m.estado, m.motivo_estado, m.fecha_entrega, m.tipo_entrega, m.entregado_en, m.cliente, m.localidad,
    m.nombre, m.codigo, m.descripcion, m.cantidad, m.foto, m.notas_taller, m.extras, m.notas_terminacion, m.material, m.color, m.color_secundario,
    -- Las medidas vienen juntas de un solo lado: las del mueble vendido, las del presupuesto o las del modelo
    CASE m.origen WHEN 'mueble' THEN m.i_ancho WHEN 'presupuesto' THEN m.pr_ancho ELSE m.p_ancho END AS ancho_cm,
    CASE m.origen WHEN 'mueble' THEN m.i_alto WHEN 'presupuesto' THEN m.pr_alto ELSE m.p_alto END AS alto_cm,
    CASE m.origen WHEN 'mueble' THEN m.i_prof WHEN 'presupuesto' THEN m.pr_prof ELSE m.p_prof END AS profundidad_cm,
    CASE m.origen WHEN 'mueble' THEN m.i_diam WHEN 'presupuesto' THEN NULL ELSE m.p_diam END AS diametro_cm,
    CASE m.origen WHEN 'mueble' THEN NULL WHEN 'presupuesto' THEN m.pr_texto ELSE m.p_texto END AS texto_medidas,
    m.recorrido_id, m.recorrido, m.posicion, m.etapa, m.corto, m.etapas, m.ultimo_avance, m.problema
  FROM (
    SELECT i.id, i.venta_id, v.numero, v.estado, v.motivo_estado, v.fecha_entrega, v.tipo_entrega, v.entregado_en,
      pe.nombre AS cliente,
      COALESCE(le.nombre, (SELECT l.nombre FROM direcciones d JOIN localidades l ON l.id = d.localidad_id
        WHERE d.persona_id = pe.id AND d.tipo = 'particular' ORDER BY d.es_principal DESC, d.id DESC LIMIT 1)) AS localidad,
      i.nombre, i.codigo, i.descripcion, i.cantidad, i.url_foto AS foto, i.notas_taller, i.extras, i.notas_terminacion,
      ma.nombre AS material, co.nombre AS color, co2.nombre AS color_secundario,
      i.ancho_cm AS i_ancho, i.alto_cm AS i_alto, i.profundidad_cm AS i_prof, i.diametro_cm AS i_diam,
      pr.ancho_cm AS pr_ancho, pr.alto_cm AS pr_alto, pr.profundidad_cm AS pr_prof, pr.texto_medidas AS pr_texto,
      p.ancho_cm AS p_ancho, p.alto_cm AS p_alto, p.profundidad_cm AS p_prof, p.diametro_cm AS p_diam, p.texto_medidas AS p_texto,
      CASE WHEN COALESCE(i.ancho_cm, i.alto_cm, i.profundidad_cm, i.diametro_cm) IS NOT NULL THEN 'mueble'
        WHEN COALESCE(pr.ancho_cm, pr.alto_cm, pr.profundidad_cm) IS NOT NULL OR pr.texto_medidas IS NOT NULL THEN 'presupuesto'
        ELSE 'modelo' END AS origen,
      i.plantilla_etapas_id AS recorrido_id, re.nombre AS recorrido,
      e.posicion, e.nombre AS etapa, COALESCE(pp.nombre_corto, LEFT(e.nombre, 14)) AS corto,
      (SELECT COUNT(*) FROM items_etapas x WHERE x.venta_item_id = i.id) AS etapas,
      -- Sin avances cuenta desde que entró al taller, no desde la venta: una vieja recién activada no figura parada hace meses
      (SELECT COALESCE(MAX(x.terminado_en), MAX(x.iniciado_en), v.vendido_en) FROM items_etapas x WHERE x.venta_item_id = i.id) AS ultimo_avance,
      (SELECT ip.texto FROM items_problemas ip WHERE ip.venta_item_id = i.id AND ip.resuelto_en IS NULL ORDER BY ip.reportado_en DESC, ip.id DESC LIMIT 1) AS problema
    FROM ventas_items i
      JOIN ventas v ON v.id = i.venta_id
      JOIN clientes c ON c.id = v.cliente_id
      JOIN personas pe ON pe.id = c.persona_id
      LEFT JOIN direcciones de ON de.id = v.direccion_entrega_id
      LEFT JOIN localidades le ON le.id = de.localidad_id
      LEFT JOIN presupuestos pr ON pr.id = i.presupuesto_id
      LEFT JOIN productos p ON p.id = COALESCE(i.producto_id, pr.producto_id)
      LEFT JOIN materiales ma ON ma.id = i.material_id
      LEFT JOIN colores co ON co.id = i.color_id
      LEFT JOIN colores co2 ON co2.id = i.color_secundario_id
      LEFT JOIN plantillas_etapas re ON re.id = i.plantilla_etapas_id
      LEFT JOIN items_etapas e ON e.venta_item_id = i.id AND e.estado = 'en_curso'
      LEFT JOIN plantillas_etapas_pasos pp ON pp.plantilla_etapas_id = i.plantilla_etapas_id AND pp.posicion = e.posicion
    WHERE IF(p_venta_id IS NULL, v.estado IN ('activa', 'pausa') AND v.entregado_en IS NULL AND e.id IS NOT NULL, v.id = p_venta_id)
  ) m
  ORDER BY IF(p_venta_id IS NULL, m.estado = 'pausa', 0), IF(p_venta_id IS NULL, m.fecha_entrega, NULL), m.numero, m.id;
END $$

DROP PROCEDURE IF EXISTS taller_detalle $$
CREATE PROCEDURE taller_detalle(IN p_venta_id INT)
  READS SQL DATA SQL SECURITY INVOKER
  COMMENT 'Cuatro listas de los muebles de una venta: etapas, fotos del avance, problemas y croquis del cliente'
BEGIN
  SELECT e.id, e.venta_item_id, e.posicion, e.nombre, e.estado, e.iniciado_en, e.terminado_en, e.nota,
    IF(e.terminado_por IS NULL, NULL, COALESCE(NULLIF(TRIM(CONCAT_WS(' ', p.nombre, p.apellido)), ''), u.nombre_usuario)) AS terminado_por
  FROM items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id
    LEFT JOIN usuarios u ON u.id = e.terminado_por LEFT JOIN empleados em ON em.id = u.empleado_id LEFT JOIN personas p ON p.id = em.persona_id
  WHERE i.venta_id = p_venta_id ORDER BY e.venta_item_id, e.posicion;

  SELECT f.item_etapa_id, f.url
  FROM items_etapas_fotos f JOIN items_etapas e ON e.id = f.item_etapa_id JOIN ventas_items i ON i.id = e.venta_item_id
  WHERE i.venta_id = p_venta_id ORDER BY f.id;

  SELECT ip.id, ip.venta_item_id, ip.texto, ip.reportado_en, ip.resuelto_en,
    COALESCE(NULLIF(TRIM(CONCAT_WS(' ', pr.nombre, pr.apellido)), ''), ur.nombre_usuario) AS reportado_por,
    IF(ip.resuelto_por IS NULL, NULL, COALESCE(NULLIF(TRIM(CONCAT_WS(' ', ps.nombre, ps.apellido)), ''), us.nombre_usuario)) AS resuelto_por
  FROM items_problemas ip JOIN ventas_items i ON i.id = ip.venta_item_id
    JOIN usuarios ur ON ur.id = ip.reportado_por LEFT JOIN empleados er ON er.id = ur.empleado_id LEFT JOIN personas pr ON pr.id = er.persona_id
    LEFT JOIN usuarios us ON us.id = ip.resuelto_por LEFT JOIN empleados es ON es.id = us.empleado_id LEFT JOIN personas ps ON ps.id = es.persona_id
  WHERE i.venta_id = p_venta_id ORDER BY ip.reportado_en DESC, ip.id DESC;

  SELECT a.venta_item_id, a.url
  FROM ventas_items_adjuntos a JOIN ventas_items i ON i.id = a.venta_item_id
  WHERE i.venta_id = p_venta_id ORDER BY a.id;
END $$

DROP PROCEDURE IF EXISTS taller_avanzar $$
CREATE PROCEDURE taller_avanzar(
  IN p_item_id INT,
  IN p_posicion SMALLINT, -- la etapa que la persona ve como actual: si otro ya la pasó, no se avanza dos veces
  IN p_saltear TINYINT,
  IN p_nota TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  IN p_foto TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  IN p_usuario_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Termina (o saltea) la etapa actual y pasa a la siguiente. Al terminar la última de todos los muebles, la venta queda entregada'
BEGIN
  DECLARE v_ahora DATETIME DEFAULT NOW();
  DECLARE v_venta_id, v_etapa_id, v_actual, v_siguiente INT;
  DECLARE v_estado VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE v_mueble, v_etapa VARCHAR(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE v_entregado DATETIME;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  START TRANSACTION;
  SELECT venta_id, nombre INTO v_venta_id, v_mueble FROM ventas_items WHERE id = p_item_id;
  IF v_venta_id IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No existe ese mueble. Puede que hayan editado la venta.'; END IF;
  -- Se traba la venta: dos muebles que terminan a la vez no se pisan al marcarla como entregada
  SELECT estado, entregado_en INTO v_estado, v_entregado FROM ventas WHERE id = v_venta_id FOR UPDATE;
  IF v_estado = 'pausa' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La venta está en pausa: no se avanza hasta que la reanuden.'; END IF;
  IF v_estado <> 'activa' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La venta está cancelada: no hay que fabricarla.'; END IF;
  IF v_entregado IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La venta ya está entregada.'; END IF;

  SELECT id, posicion, nombre INTO v_etapa_id, v_actual, v_etapa FROM items_etapas
    WHERE venta_item_id = p_item_id AND estado = 'en_curso' ORDER BY posicion LIMIT 1 FOR UPDATE;
  IF v_etapa_id IS NULL OR v_actual <> p_posicion THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Otra persona ya cambió la etapa de este mueble. Actualizá la pantalla.';
  END IF;
  SELECT MIN(posicion) INTO v_siguiente FROM items_etapas WHERE venta_item_id = p_item_id AND posicion > v_actual AND estado = 'pendiente';
  IF p_saltear = 1 AND v_siguiente IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La última etapa no se puede saltear.'; END IF;

  UPDATE items_etapas SET estado = IF(p_saltear = 1, 'salteada', 'terminada'), terminado_en = v_ahora, terminado_por = p_usuario_id, nota = NULLIF(TRIM(p_nota), '')
    WHERE id = v_etapa_id;
  IF p_foto IS NOT NULL THEN
    INSERT INTO items_etapas_fotos (item_etapa_id, url, subido_por) VALUES (v_etapa_id, p_foto, p_usuario_id);
  END IF;
  INSERT INTO ventas_historial (venta_id, usuario_id, texto)
    VALUES (v_venta_id, p_usuario_id, CONCAT(v_mueble, ': ', IF(p_saltear = 1, 'salteó', 'terminó'), ' «', v_etapa, '»'));

  IF v_siguiente IS NOT NULL THEN
    UPDATE items_etapas SET estado = 'en_curso', iniciado_en = v_ahora WHERE venta_item_id = p_item_id AND posicion = v_siguiente;
  ELSEIF NOT EXISTS (SELECT 1 FROM items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id
      WHERE i.venta_id = v_venta_id AND e.estado IN ('pendiente', 'en_curso')) THEN
    UPDATE ventas SET entregado_en = v_ahora WHERE id = v_venta_id;
    INSERT INTO ventas_historial (venta_id, usuario_id, texto) VALUES (v_venta_id, p_usuario_id, 'Venta entregada: el taller entregó todos sus muebles');
  END IF;
  COMMIT;
END $$

DROP PROCEDURE IF EXISTS taller_deshacer $$
CREATE PROCEDURE taller_deshacer(IN p_item_id INT, IN p_posicion SMALLINT, IN p_usuario_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Vuelve atrás la última etapa terminada o salteada de un mueble. Solo quien la marcó y hasta 2 minutos después'
BEGIN
  DECLARE v_venta_id, v_etapa_id INT;
  DECLARE v_mueble, v_etapa VARCHAR(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE v_terminado DATETIME;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  START TRANSACTION;
  SELECT venta_id, nombre INTO v_venta_id, v_mueble FROM ventas_items WHERE id = p_item_id;
  SELECT id INTO v_venta_id FROM ventas WHERE id = v_venta_id FOR UPDATE;
  SELECT e.id, e.nombre, e.terminado_en INTO v_etapa_id, v_etapa, v_terminado FROM items_etapas e
    WHERE e.venta_item_id = p_item_id AND e.posicion = p_posicion AND e.estado IN ('terminada', 'salteada')
      AND e.terminado_por = p_usuario_id AND e.terminado_en >= NOW() - INTERVAL 2 MINUTE
      AND NOT EXISTS (SELECT 1 FROM items_etapas x WHERE x.venta_item_id = p_item_id AND x.posicion > p_posicion AND x.estado IN ('terminada', 'salteada'));
  IF v_etapa_id IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ya no se puede deshacer.'; END IF;

  DELETE FROM items_etapas_fotos WHERE item_etapa_id = v_etapa_id;
  UPDATE items_etapas SET estado = 'pendiente', iniciado_en = NULL WHERE venta_item_id = p_item_id AND posicion > p_posicion AND estado = 'en_curso';
  UPDATE items_etapas SET estado = 'en_curso', terminado_en = NULL, terminado_por = NULL, nota = NULL WHERE id = v_etapa_id;
  UPDATE ventas SET entregado_en = NULL WHERE id = v_venta_id AND entregado_en = v_terminado; -- si la había entregado este mismo paso
  INSERT INTO ventas_historial (venta_id, usuario_id, texto) VALUES (v_venta_id, p_usuario_id, CONCAT(v_mueble, ': se deshizo «', v_etapa, '»'));
  COMMIT;
END $$

DROP PROCEDURE IF EXISTS taller_reabrir $$
CREATE PROCEDURE taller_reabrir(IN p_venta_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Los muebles de la venta con todas las etapas hechas vuelven a la última. Va dentro de la transacción de quien la llama'
BEGIN
  UPDATE items_etapas e JOIN (
      SELECT x.venta_item_id, MAX(x.posicion) AS ultima FROM items_etapas x JOIN ventas_items i ON i.id = x.venta_item_id
      WHERE i.venta_id = p_venta_id GROUP BY x.venta_item_id HAVING SUM(x.estado IN ('pendiente', 'en_curso')) = 0
    ) u ON u.venta_item_id = e.venta_item_id AND u.ultima = e.posicion
  SET e.estado = 'en_curso', e.terminado_en = NULL, e.terminado_por = NULL;
END $$

DROP PROCEDURE IF EXISTS taller_problema_reportar $$
CREATE PROCEDURE taller_problema_reportar(
  IN p_item_id INT,
  IN p_texto TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  IN p_usuario_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Reporta un problema en un mueble, con la etapa en la que está'
BEGIN
  DECLARE v_venta_id INT;
  DECLARE v_mueble VARCHAR(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  START TRANSACTION;
  SELECT i.venta_id, i.nombre INTO v_venta_id, v_mueble FROM ventas_items i JOIN ventas v ON v.id = i.venta_id
    WHERE i.id = p_item_id AND v.estado IN ('activa', 'pausa') AND v.entregado_en IS NULL;
  IF v_venta_id IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ese mueble ya no está en fabricación.'; END IF;
  INSERT INTO items_problemas (venta_item_id, item_etapa_id, texto, reportado_por)
    VALUES (p_item_id, (SELECT e.id FROM items_etapas e WHERE e.venta_item_id = p_item_id AND e.estado = 'en_curso' ORDER BY e.posicion LIMIT 1), p_texto, p_usuario_id);
  INSERT INTO ventas_historial (venta_id, usuario_id, texto) VALUES (v_venta_id, p_usuario_id, CONCAT(v_mueble, ': problema reportado, ', p_texto));
  COMMIT;
END $$

DROP PROCEDURE IF EXISTS taller_problema_resolver $$
CREATE PROCEDURE taller_problema_resolver(IN p_problema_id INT, IN p_usuario_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Da por resuelto un problema'
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

  START TRANSACTION;
  UPDATE items_problemas SET resuelto_por = p_usuario_id, resuelto_en = NOW() WHERE id = p_problema_id AND resuelto_en IS NULL;
  IF ROW_COUNT() = 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ese problema ya estaba resuelto.'; END IF;
  INSERT INTO ventas_historial (venta_id, usuario_id, texto)
    SELECT i.venta_id, p_usuario_id, CONCAT(i.nombre, ': problema resuelto, ', ip.texto) FROM items_problemas ip JOIN ventas_items i ON i.id = ip.venta_item_id WHERE ip.id = p_problema_id;
  COMMIT;
END $$

DROP PROCEDURE IF EXISTS seguimiento_ver $$
CREATE PROCEDURE seguimiento_ver(IN p_codigo VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci)
  READS SQL DATA SQL SECURITY INVOKER
  COMMENT 'Cuatro listas para la web: la venta, sus muebles, las etapas y las fotos. Vacías si el código no es de ninguna. Es público: sin precios, apellido, notas, problemas ni motivos'
BEGIN
  -- El código se escribe a mano: la O vale como 0 y la I como 1. Si coincidiera con dos ventas no muestra ninguna, para no mostrar la de otro
  DECLARE v_venta_id INT;
  SET v_venta_id = (
    SELECT IF(COUNT(*) = 1, MIN(v.id), NULL) FROM ventas v
    WHERE v.estado <> 'eliminada'
      AND REPLACE(REPLACE(UPPER(v.codigo_seguimiento), 'O', '0'), 'I', '1') = REPLACE(REPLACE(UPPER(p_codigo), 'O', '0'), 'I', '1'));

  SELECT v.numero, v.codigo_seguimiento AS codigo, p.nombre AS cliente, v.estado, v.vendido_en, v.fecha_entrega, v.tipo_entrega, v.entregado_en
  FROM ventas v JOIN clientes c ON c.id = v.cliente_id JOIN personas p ON p.id = c.persona_id
  WHERE v.id = v_venta_id;

  -- Las medidas vienen juntas de un solo lado, como en taller_muebles: las del mueble vendido, las del presupuesto o las del modelo
  SELECT m.id, m.nombre, m.cantidad, m.foto, m.color, m.color_secundario,
    CASE m.origen WHEN 'mueble' THEN m.i_ancho WHEN 'presupuesto' THEN m.pr_ancho ELSE m.p_ancho END AS ancho_cm,
    CASE m.origen WHEN 'mueble' THEN m.i_alto WHEN 'presupuesto' THEN m.pr_alto ELSE m.p_alto END AS alto_cm,
    CASE m.origen WHEN 'mueble' THEN m.i_prof WHEN 'presupuesto' THEN m.pr_prof ELSE m.p_prof END AS profundidad_cm,
    CASE m.origen WHEN 'mueble' THEN m.i_diam WHEN 'presupuesto' THEN NULL ELSE m.p_diam END AS diametro_cm,
    CASE m.origen WHEN 'mueble' THEN NULL WHEN 'presupuesto' THEN m.pr_texto ELSE m.p_texto END AS texto_medidas
  FROM (
    SELECT i.id, i.nombre, i.cantidad, i.url_foto AS foto, co.nombre AS color, co2.nombre AS color_secundario,
      i.ancho_cm AS i_ancho, i.alto_cm AS i_alto, i.profundidad_cm AS i_prof, i.diametro_cm AS i_diam,
      pr.ancho_cm AS pr_ancho, pr.alto_cm AS pr_alto, pr.profundidad_cm AS pr_prof, pr.texto_medidas AS pr_texto,
      p.ancho_cm AS p_ancho, p.alto_cm AS p_alto, p.profundidad_cm AS p_prof, p.diametro_cm AS p_diam, p.texto_medidas AS p_texto,
      CASE WHEN COALESCE(i.ancho_cm, i.alto_cm, i.profundidad_cm, i.diametro_cm) IS NOT NULL THEN 'mueble'
        WHEN COALESCE(pr.ancho_cm, pr.alto_cm, pr.profundidad_cm) IS NOT NULL OR pr.texto_medidas IS NOT NULL THEN 'presupuesto'
        ELSE 'modelo' END AS origen
    FROM ventas_items i
      LEFT JOIN presupuestos pr ON pr.id = i.presupuesto_id
      LEFT JOIN productos p ON p.id = COALESCE(i.producto_id, pr.producto_id)
      LEFT JOIN colores co ON co.id = i.color_id
      LEFT JOIN colores co2 ON co2.id = i.color_secundario_id
    WHERE i.venta_id = v_venta_id) m
  ORDER BY m.id;

  -- Las salteadas no salen: "salteada" quiere decir que esa etapa no va en ese mueble
  SELECT e.id, e.venta_item_id, e.nombre, e.texto_cliente AS texto, e.estado, e.terminado_en
  FROM items_etapas e JOIN ventas_items i ON i.id = e.venta_item_id
  WHERE i.venta_id = v_venta_id AND e.estado <> 'salteada'
  ORDER BY e.venta_item_id, e.posicion;

  SELECT f.item_etapa_id, f.url
  FROM items_etapas_fotos f JOIN items_etapas e ON e.id = f.item_etapa_id JOIN ventas_items i ON i.id = e.venta_item_id
  WHERE i.venta_id = v_venta_id AND f.visible_cliente = 1 AND e.estado <> 'salteada'
  ORDER BY f.id;
END $$

DROP PROCEDURE IF EXISTS seguimiento_codigo $$
CREATE PROCEDURE seguimiento_codigo(IN p_venta_id INT)
  MODIFIES SQL DATA SQL SECURITY INVOKER
  COMMENT 'Si el código de una venta recién cargada se repite con el de otra, le genera uno nuevo. Va dentro de la transacción de quien la llama'
BEGIN
  DECLARE v_vueltas TINYINT DEFAULT 0;
  WHILE v_vueltas < 10 AND EXISTS (
    SELECT 1 FROM ventas a JOIN ventas b ON b.id <> a.id
      AND REPLACE(REPLACE(UPPER(b.codigo_seguimiento), 'O', '0'), 'I', '1') = REPLACE(REPLACE(UPPER(a.codigo_seguimiento), 'O', '0'), 'I', '1')
    WHERE a.id = p_venta_id) DO
    UPDATE ventas SET codigo_seguimiento = DEFAULT WHERE id = p_venta_id; -- el valor al azar que ya define la tabla
    SET v_vueltas = v_vueltas + 1;
  END WHILE;
END $$

DELIMITER ;

-- ==================== 4. Datos: todo junto o nada ====================

START TRANSACTION;

-- Los dos recorridos con los que arranca el taller. Si ya hay alguno, no se cargan: el administrador los puede haber cambiado desde el panel
SET @cargar = (SELECT COUNT(*) = 0 FROM plantillas_etapas);
INSERT INTO plantillas_etapas (nombre, descripcion, es_predeterminado)
  SELECT t.nombre, t.descripcion, t.predeterminado FROM (
    SELECT 1 AS orden, 'Melamina y MDF' AS nombre, 'Para todos los muebles que no son de tapicería.' AS descripcion, 1 AS predeterminado
    UNION ALL SELECT 2, 'Tapicería', 'Sillas y sillones, banquitos, respaldos de cama y bauleras.', 0) t
  WHERE @cargar = 1 ORDER BY t.orden;

INSERT INTO plantillas_etapas_pasos (plantilla_etapas_id, posicion, nombre, nombre_corto, texto_cliente)
  SELECT pe.id, t.posicion, t.nombre, t.corto, t.texto FROM (
    SELECT 'Melamina y MDF' AS recorrido, 1 AS posicion, 'Diseño confirmado y corte de placas' AS nombre, 'Corte' AS corto, 'Estamos cortando las piezas de tu mueble.' AS texto
    UNION ALL SELECT 'Melamina y MDF', 2, 'Canteado y perforado', 'Canteado', 'Estamos terminando los bordes de cada pieza.'
    UNION ALL SELECT 'Melamina y MDF', 3, 'Armado de la estructura', 'Armado', 'Tu mueble ya tiene forma.'
    UNION ALL SELECT 'Melamina y MDF', 4, 'Puertas, cajones y herrajes', 'Herrajes', 'Le estamos colocando puertas, cajones y correderas.'
    UNION ALL SELECT 'Melamina y MDF', 5, 'Detalles: LED, vidrio, espejo, tiradores', 'Detalles', 'Estamos sumando los detalles finales.'
    UNION ALL SELECT 'Melamina y MDF', 6, 'Control de calidad y embalaje', 'Control', 'Lo estamos revisando y embalando.'
    UNION ALL SELECT 'Melamina y MDF', 7, 'Entregado e instalado', 'Entrega', 'Coordinamos la entrega con vos.'
    UNION ALL SELECT 'Tapicería', 1, 'Corte y preparación de madera', 'Madera', 'Estamos cortando la madera de tu mueble.'
    UNION ALL SELECT 'Tapicería', 2, 'Armado del esqueleto', 'Esqueleto', 'Estamos armando la estructura.'
    UNION ALL SELECT 'Tapicería', 3, 'Encinchado y cubierta protectora', 'Encinchado', 'Estamos colocando cinchas y la cubierta.'
    UNION ALL SELECT 'Tapicería', 4, 'Barnizado o tapizado de estructura', 'Tapizado', 'Estamos tapizando la estructura.'
    UNION ALL SELECT 'Tapicería', 5, 'Confección de almohadones y ensamblado', 'Almohadones', 'Estamos armando almohadones y patas.'
    UNION ALL SELECT 'Tapicería', 6, 'Control de calidad y embalaje', 'Control', 'Lo estamos revisando y embalando.'
    UNION ALL SELECT 'Tapicería', 7, 'Entregado', 'Entrega', 'Coordinamos la entrega con vos.') t
    JOIN plantillas_etapas pe ON pe.nombre = t.recorrido
  WHERE NOT EXISTS (SELECT 1 FROM plantillas_etapas_pasos ya WHERE ya.plantilla_etapas_id = pe.id)
  ORDER BY pe.id, t.posicion;

-- Los tipos de mueble que van por Tapicería. Los demás usan el predeterminado
UPDATE categorias SET plantilla_etapas_id = (SELECT id FROM plantillas_etapas WHERE nombre = 'Tapicería')
  WHERE @cargar = 1 AND plantilla_etapas_id IS NULL AND padre_id IS NOT NULL AND nombre IN ('Respaldos de cama', 'Bauleras', 'Banquitos', 'Sillas y sillones');

-- El permiso del rol Taller. El Administrador ya lo tiene ("*") y el Vendedor ve el avance desde sus ventas
UPDATE roles SET permisos = JSON_ARRAY_APPEND(permisos, '$', 'taller.avanzar'), descripcion = 'Tablero del taller y catálogo, sin precios'
  WHERE nombre = 'Taller' AND NOT JSON_CONTAINS(permisos, '"taller.avanzar"');

COMMIT;

-- ==================== 5. Control: todo tiene que decir OK ====================

SET @control = (SELECT JSON_ARRAYAGG(JSON_OBJECT('orden', c.orden, 'que', c.que, 'hay', c.hay, 'esperado', c.esperado)) FROM (
  SELECT 1 AS orden, CONCAT('Tabla documentos en ', DATABASE()) AS que, COUNT(*) AS hay, 7 AS esperado
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documentos'
  UNION ALL SELECT 2, 'Etapas por producto (columna y relación)', COUNT(*), 1
    FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'productos' AND COLUMN_NAME = 'plantilla_etapas_id' AND REFERENCED_TABLE_NAME = 'plantillas_etapas'
  UNION ALL SELECT 3, 'Stored procedures', COUNT(*), 14
    FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE' AND ROUTINE_NAME IN ('taller_etapas_crear', 'taller_opciones', 'taller_ubicar', 'taller_quitar', 'taller_recorridos', 
      'taller_muebles', 'taller_detalle', 'taller_avanzar', 'taller_deshacer', 'taller_reabrir', 
      'taller_problema_reportar', 'taller_problema_resolver', 'seguimiento_ver', 'seguimiento_codigo')
  UNION ALL SELECT 4, 'Recorrido predeterminado', COUNT(*), 1 FROM plantillas_etapas WHERE activo = 1 AND es_predeterminado = 1
  UNION ALL SELECT 5, 'Recorridos sin sus etapas', COUNT(*), 0 FROM plantillas_etapas pe WHERE pe.activo = 1 AND (SELECT COUNT(*) FROM plantillas_etapas_pasos pp WHERE pp.plantilla_etapas_id = pe.id) < 2
  UNION ALL SELECT 6, 'Rol Taller con su permiso', COUNT(*), 1 FROM roles WHERE nombre = 'Taller' AND JSON_CONTAINS(permisos, '"taller.avanzar"')
  UNION ALL SELECT 7, 'Códigos de seguimiento repetidos', COUNT(*), 0 FROM ventas a WHERE a.codigo_seguimiento = '' OR EXISTS (SELECT 1 FROM ventas b WHERE b.id <> a.id
    AND REPLACE(REPLACE(UPPER(b.codigo_seguimiento), 'O', '0'), 'I', '1') = REPLACE(REPLACE(UPPER(a.codigo_seguimiento), 'O', '0'), 'I', '1'))
) c);
-- Si algo quedó sin hacer, da error y dice qué. Si termina sin error, está todo
DO IF((SELECT SUM(c.hay <> c.esperado) FROM JSON_TABLE(@control, '$[*]' COLUMNS (hay INT PATH '$.hay', esperado INT PATH '$.esperado')) c) = 0, 0,
  UUID_TO_BIN((SELECT LEFT(CONCAT('QUEDO INCOMPLETO. Falta: ', GROUP_CONCAT(c.que ORDER BY c.orden SEPARATOR ', ')), 125)
    FROM JSON_TABLE(@control, '$[*]' COLUMNS (orden INT PATH '$.orden', que VARCHAR(80) PATH '$.que', hay INT PATH '$.hay', esperado INT PATH '$.esperado')) c WHERE c.hay <> c.esperado)));
SELECT c.que AS control, c.hay, c.esperado, IF(c.hay = c.esperado, 'OK', 'FALTA') AS resultado
  FROM JSON_TABLE(@control, '$[*]' COLUMNS (orden INT PATH '$.orden', que VARCHAR(80) PATH '$.que', hay INT PATH '$.hay', esperado INT PATH '$.esperado')) c ORDER BY c.orden;
