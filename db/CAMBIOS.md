# Cambios a la base de datos

Registro de todo lo que se le cambia a la base mientras se trabaja en la rama `dev`. Es lo que el equipo revisa antes de pasar `dev` a `main`.

| Base | Para qué | Quién la cambia |
|---|---|---|
| `iadev` (en la compu) | desarrollar: copia de devuni | `npm run iadev`, sola |
| `a0101073_devuni` (Ferozo) | pruebas, **compartida con el equipo** | Juan, pegando el `.sql` en phpMyAdmin |
| `a0101073_launion` (Ferozo) | **producción** | después de la revisión del equipo |

**Punto de partida:** export de `a0101073_devuni` del 28/12/2026 a las 08:33 (MySQL 8.4.8, 47 tablas, ningún stored procedure).

## Reglas

- **Stored procedures:** se crean y cambian libremente.
- **Estructura** (crear o editar tablas, columnas, índices, vistas o triggers): **primero se pide permiso**, explicando qué cambia, por qué y qué pasa si no se hace. La base ya se diseñó con estas funciones en mente, así que no debería hacer falta.
- **Datos** (filas que agrega o cambia un archivo): se explican arriba de todo en el `.sql`.

## Registro

Estados: `pendiente` · `aplicado (fecha)` · `no va`

| N.º | Archivo | Qué cambia y por qué | Estructura | Código que lo necesita | iadev | devuni | launion | Revisó |
|---|---|---|---|---|---|---|---|---|
| 001 | [001-taller-seguimiento-contratos.sql](cambios/001-taller-seguimiento-contratos.sql) | Todo lo que pide el código nuevo, en un solo archivo: **taller** (los 2 recorridos de 7 etapas y el permiso del rol Taller), **seguimiento** para el cliente en la web, **contratos y condiciones**, y etapas del taller por producto. Son 14 stored procedures. **Las ventas que ya están cargadas no se tocan**: quedan sin seguimiento y se activan de a una desde el panel | **Agrega** la tabla `documentos` y la columna `productos.plantilla_etapas_id` (aprobado por Juan el 28/12/2026) | `api/rutas/taller.php`, `seguimiento.php`, `documentos.php`, `etapas.php` y `ventas.php`; en `app/`, `admin/(panel)/taller/`, `contratos/`, `configuracion/etapas/` y `seguimiento/` | aplicado (28/12/2026) | aplicado (29/12/2026) | pendiente | — |

## Cómo se hace un cambio

1. Se desarrolla y se prueba en `iadev`. Cada entrega es **un solo archivo**, `db/cambios/NNN-que-hace.sql`, que se pega entero.
2. `npm run iadev:probar` lo corre dos veces sobre una copia limpia de devuni: tiene que dar todo OK, no repetir filas y no tocar la estructura.
3. Se anota en el registro y se le avisa al equipo, porque devuni es de todos.
4. Juan baja un export de devuni, por si hay que volver atrás, y pega el archivo en phpMyAdmin (base `a0101073_devuni`, pestaña SQL). Tiene que terminar en verde, con el control del final todo en OK. Se anota la fecha.
5. Recién ahí se sube el código a `dev`: el despliegue sube código, no la base.
6. Se prueba en launionmuebles.com.ar/dev/.

Un archivo que ya se corrió en devuni no se edita: si hay que corregirlo, va otro con el número siguiente. Cuando conviene partir de datos nuevos, se baja otro export de devuni a `../db/a0101073_devuni.sql` y se corre `npm run iadev:base`.

## Cómo se escribe el archivo

- Se puede correr más de una vez sin repetir nada: `DROP PROCEDURE IF EXISTS` antes de cada `CREATE PROCEDURE`, e `INSERT … WHERE NOT EXISTS`.
- Arriba dice qué datos y qué procedures cambia, si toca la estructura y cómo se vuelve atrás.
- Antes de cambiar nada revisa que la base sea la que espera. Si no, frena con un error que dice qué falta (`DO IF(…, 0, UUID_TO_BIN('motivo'))`: da error sin dejar nada creado). En `a0101073_launion` también frena, salvo que se ponga `@en_produccion = 'SI'`.
- Los datos van en una transacción: entran todos o ninguno. MySQL no puede deshacer la estructura ni los procedures; por eso cada paso se puede repetir.
- Abajo termina con un control que da `OK` o `FALTA`, y con un error si algo quedó sin hacer.
- **Menos de 50 sentencias.** Con 50 o más, phpMyAdmin corre todo pero no muestra ninguna tabla, y el control no se ve.
- Sin `USE` y sin `DEFINER`: el mismo archivo tiene que servir para devuni y para launion.
- Los textos que recibe o declara un procedure llevan `CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`: la base de Ferozo viene con otro orden que las tablas y sin eso da el error 1267.
- Si cambia la estructura y ya está aprobado, lleva la línea `-- Estructura: aprobada por … el …`. Sin ella, `iadev:probar` falla.
- El repo es público: acá no van exports, datos de clientes, contraseñas ni hashes. Los exports quedan en `../db/`, fuera del repo.

## Antes de pasar dev a main

Cada push a `main` sube la web y la API solas, pero no la base. Por eso la base va **primero**.

- [ ] La migración está coordinada con quien administra la base.
- [ ] Todos los cambios del registro están revisados y aplicados en devuni.
- [ ] Se compararon las estructuras de devuni y launion (en phpMyAdmin, exportar las dos con "solo estructura"): la diferencia es exactamente lo que dice el registro.
- [ ] Hay un export completo y reciente de `a0101073_launion`, por si hay que volver atrás.
- [ ] Se corrieron los archivos de `db/cambios/` en `a0101073_launion` (nunca `inicio-dev.sql` ni un export de devuni), en orden, cambiando `@en_produccion` a `'SI'`, y el control de cada uno dio todo OK.
- [ ] Recién ahí, merge a `main`. Después se prueba la web y el panel.
