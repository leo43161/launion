# La Unión · web y panel nuevos (Next.js + API PHP)

- `app/`, `components/`, `lib/`: la web y el panel, en Next.js con TypeScript, exportados en estático (`npm run build` revisa los tipos y deja todo en `out/`).
  - `app/(web)/` y `components/web/`: la **web pública**, con el mismo diseño de `../prototipo/muebleria/index.html` pasado a Tailwind (colores y temas en `app/(web)/web.css`). Lee el catálogo de la API (ruta `web`, sin token).
    - Link de vendedor: `/valentina` pone su WhatsApp en todos los botones.
    - Link de catálogo: `/?catalogo=dormitorio&tipo=placares` (o `/martin?catalogo=kiosco`, con vendedor) muestra solo esos modelos, sin banners ni otros ambientes. Lo arma el botón "Compartir por WhatsApp" del listado.
  - `app/admin/`: el **panel**, con su propio CSS (`app/admin.css`, sin Tailwind).
- `lib/tipos.ts`: lo que manda y devuelve cada ruta de la API. Si cambia algo en PHP, se cambia acá y TypeScript marca cada pantalla que hay que ajustar.
- `api/`: la API en PHP 7.4, con login por JWT. Cada instalación lee su propio `config.php`.
- Por ahora: la web pública, y en el panel:
  - ingreso;
  - **Inicio** (`app/admin/(panel)/page.tsx`): el resumen del Administrador, que entra directo ahí. Cuántas ventas hay en fabricación, atrasadas y listas para entregar, el efectivo de la caja, lo que requiere atención (atrasadas, problemas del taller, muebles sin avances hace más de 7 días, listas con saldo y en pausa; `lib/inicio.ts`, se prueba con `node --no-warnings scripts/prueba-inicio.mjs`) y las últimas ventas. Cada cosa abre lo suyo, con el filtro puesto. El Vendedor sigue entrando al Catálogo y el Taller, al tablero;
  - **Ventas**: el formulario de 5 pasos de la ficha en papel (vendedor y cliente, datos comerciales, muebles, entrega y plan de pago, revisar), la lista (con la etapa de cada mueble, que se despliega si son varios, filtro por tipo de mueble y orden por fecha de venta o de entrega), la ficha de cada venta con su fabricación (qué falta para entregar y el recorrido de cada mueble; se abre directo con `&ver=fabricacion&mueble=<id>`), sus cobros e historial, y la hoja A4 para que el cliente firme. Cada mueble sale de un presupuesto: uno ya hecho o uno nuevo, armado desde la venta. Arriba, el administrador ve lo vendido en el mes por cada vendedor. Pide `db/arreglo-ventas.sql` y `db/arreglo-presupuestos-ventas.sql`;
  - **Clientes** (CRM): la agenda con lo que compró cada cliente y lo que debe, "Para esta semana" (recordatorios y entregas, con lo que falta cobrar y la etapa de cada mueble; el número o el mueble abren la venta en Fabricación y el nombre, la ficha del cliente) y la ficha de cada uno con sus compras, sus notas y recordatorios, para editar sus datos y para cargarle otra venta. Pide `db/arreglo-crm.sql`;
  - **Caja**: el efectivo del showroom. Se abre con el efectivo inicial, los cobros en efectivo de las ventas entran solos, los egresos y otros ingresos se cargan a mano, y se cierra contando (si no cuadra, se anota por qué). Historial por mes. La usan el vendedor y el administrador. Pide `db/arreglo-caja.sql`;
  - **Taller**: en qué etapa está cada mueble vendido, para usar desde el celular. El tablero, la ficha de cada mueble (pasar de etapa con foto y nota, saltear, reportar un problema) y la pestaña Fabricación de cada venta. El rol Taller entra directo acá y no ve precios, cobros ni teléfonos. Pide `db/cambios/001-taller-seguimiento-contratos.sql`; se prueba con `node scripts/prueba-taller.mjs` (con IADEV andando). Las etapas se cambian con "Editar Etapas", arriba de los filtros del tablero o al final de Configuración, que además muestra las actuales (solo el administrador): cada plantilla se elige por tipo de mueble y, si hace falta, por modelo. Corregir un nombre o un texto cambia también lo que está en fabricación; agregar, sacar o mover etapas vale para las ventas nuevas. Pide `db/cambios/001-taller-seguimiento-contratos.sql`; se prueba con `node scripts/prueba-etapas.mjs`;
  - **Con o sin seguimiento** (`components/Seguimiento.tsx`): el taller y el seguimiento del cliente son opcionales en cada venta. Las ventas de antes de que existiera el taller **quedan como estaban**: no entran al tablero, no muestran código ni QR y en las listas dicen "Sin seguimiento". Se suman de a una desde la ficha con "Activar seguimiento", que pregunta en qué etapa está hoy cada mueble (las anteriores quedan hechas, sin fecha ni autor). Las ventas nuevas entran solas, salvo que se destilde "Con seguimiento" en Entrega y pago. "Quitar seguimiento" la saca del taller; si el taller ya cargó algo lo hace solo el administrador, porque se borra. No hay ninguna columna para esto: una venta tiene seguimiento si sus muebles tienen filas en `items_etapas`. Se prueba con `node scripts/prueba-sin-seguimiento.mjs` (con IADEV andando);
  - **Seguimiento** (`app/seguimiento/`, en la web): el cliente ve en qué etapa está su mueble con su código de 6 letras y números, desde el botón "Seguí tu mueble" o con el link `/seguimiento/?c=<código>`. El código sale en la lista de ventas, arriba de cada venta y en la ficha del taller (con "Copiar", que copia el mensaje con el link y el código para pegarlo donde hablen con el cliente), en la ficha impresa y en la variable `{seguimiento}` de las plantillas. La venta y la ficha impresa tienen además un QR (`lib/qr.ts`, sin librerías; se prueba con `node scripts/prueba-qr.mjs`). No muestra precios ni nada interno, y no carga Google Analytics. Pide `db/cambios/001-taller-seguimiento-contratos.sql`; se prueba con `node scripts/prueba-seguimiento.mjs` (con IADEV andando);
  - **Configuración**: solo el administrador. Cuentas bancarias, posnets con sus recargos y localidades, que usa el formulario de venta;
  - **Catálogo**: alta, edición, fotos, video, precios, ocultar, eliminar y restaurar;
  - **Vendedores**;
  - **Contratos y condiciones** (`app/admin/(panel)/contratos/`): los documentos para que firme el cliente. Se escriben en una hoja A4 con un editor (Tiptap, `components/EditorDocumento.tsx`; al pegar desde Word conserva el formato) y se bajan en PDF con la impresión del navegador, eligiendo "Guardar como PDF". Llevan el logo en la primera hoja, en todas o de fondo con la transparencia que se elija; las firmas que hagan falta, cada una con los datos que se piden; y datos del cliente y de la venta que se completan al elegir una (sin venta, sale el renglón para escribirlos a mano). También se arman con "Trabajar con IA". Todo eso va adentro del mismo contenido (`lib/documentos.ts`), sin columnas aparte. Desde una venta, "Contrato" los abre con sus datos. Los escribe el administrador; el vendedor los completa y los baja. Pide `db/cambios/001-taller-seguimiento-contratos.sql`; se prueba con `node --no-warnings scripts/prueba-documento-ia.mjs` y, con IADEV andando, `node scripts/prueba-documentos.mjs`;
  - **Plantillas**: los mensajes de WhatsApp, con variables que se completan solas. Todas las de plata aceptan cuentas (`{precio_lista +19% /3}`): son las que tienen `cuenta` en `VARIABLES`. El botón de WhatsApp muestra las que se completan en ese lugar y dice dónde salen las otras; en el Catálogo no hay precio de contado ni de lista, así que esos renglones quedan en blanco, con un aviso para escribirlos. "Trabajar con IA" (con su explicación a la vista, `components/SeccionIA.tsx`, igual que en Contratos) da las instrucciones para copiar en cualquier IA, y con el JSON que devuelve crea las plantillas (`pedidoIA` y `leerIA` en `lib/plantillas.ts`). Se prueba con `node scripts/prueba-plantillas.mjs`;
  - **Presupuestos**: reemplazan la planilla de Excel. Despiece, insumos (con porcentual: la parte del total que entra en el costo), costo, precio, precio final y foto; los ven y editan todos menos el taller. Cada uno se puede vincular a un modelo del catálogo, que muestra sus presupuestos. Se arma de dos formas, con los mismos datos: **Formulario** o **Planilla (como el Excel)**, que se escribe celda por celda, con el multiplicador de contado y el de lista, y acepta un bloque copiado del Excel (`components/Planilla.tsx`). Uno que ya se vendió no se puede eliminar: el taller usa sus medidas;
  - **Usuarios**: solo el administrador. Alta, edición, contraseña temporal y eliminación. Cada uno cambia la suya desde "Cambiar mi contraseña".
  - En las tablas, un texto que puede ser largo va con `components/TextoCorto.tsx`: muestra dos renglones y "Ver más". Las pantallas con edición avisan antes de irse sin guardar con `useAvisoSalida` (`lib/salida.ts`; el botón Atrás del navegador no lo dispara). Las pruebas que crean ventas las borran al terminar con `scripts/borrar-prueba.mjs`.

## Desarrollo compartido en Ferozo

Con Node 24, cloná la rama de desarrollo. El administrador debe haber completado la instalación inicial más abajo.

```sh
git clone --branch dev https://github.com/leo43161/launion.git
cd launion
npm ci
npm run dev
```

Abrí http://localhost:3000/admin/ con tu cuenta de prueba. Buscá el indicador **DEV · Datos de prueba**. No hace falta copiar archivos de configuración, instalar PHP ni conocer la clave MySQL. Si ya tenés el repo, usá `git switch dev` y `git pull --ff-only` antes de instalar.

- Next reenvía las llamadas de desarrollo a `https://launionmuebles.com.ar/api-dev/index.php`. Si esa API falla, detené la prueba. Los usuarios, sesiones y archivos nuevos se separan de producción. Las fotos originales del catálogo se leen desde la web pública.
- Los cambios de React se ven al guardar. Para probar PHP en Ferozo, hacé push o integrá tu rama en `dev`. Todos usan la misma base de pruebas. No uses datos reales ni envíes mensajes a clientes desde DEV.
- GitHub Actions publica `api/` en `api-dev/`, verifica el catálogo y publica `npm run build:dev` en [la web de prueba](https://launionmuebles.com.ar/dev/) y [su panel](https://launionmuebles.com.ar/dev/admin/).
- Para publicar en producción, revisá el cambio y fusioná un pull request de `dev` a `main`. Los scripts SQL se aplican por separado a cada base antes del despliegue correspondiente.

### Instalación inicial del administrador

1. En Ferozo verificá que el usuario `a0101073_devuni` tenga permisos exclusivamente sobre la base del mismo nombre. Si está vacía, importá allí `inicio-dev.sql` del paquete privado. Conservá la cuenta temporal fuera de Git y cambiale la clave al entrar.
2. En `public_html/launion/api-dev/` instalá el `config.php` del paquete privado y el `.htaccess` de la API. La configuración requiere `entorno` igual a `dev`, host `localhost`, usuario y base de desarrollo, un JWT propio y `carpeta_subidos` igual a `__DIR__ . '/../dev/assets/productos/subidos'`. Retirá cualquier instalación anterior de `dev/api/` que todavía apunte a producción.
3. El primer push a `dev` usa los secretos FTP existentes. Verificá el resultado en Actions antes de abrir el panel. Para repetir el despliegue, ejecutá **Subir a desarrollo** sobre `dev`. El workflow nunca importa SQL ni reemplaza el archivo de credenciales.
4. Antes de dar permisos de escritura en GitHub, protegé `main` y revisá el acceso a los secretos FTP y a los workflows. Las dos ramas usan la misma cuenta FTP. El aislamiento de rutas no restringe los permisos de esa cuenta ni los del proceso PHP del hosting.

## Alternativa local con Docker y PHP

Hace falta Docker Desktop prendido, PHP (el de XAMPP en `C:\xampp`, o `php` en el PATH), `npm install` hecho, y en `../db/` `base-de-datos.sql`, `prueba-completa.sql` y un export de phpMyAdmin (`a0101073_launion.sql`).

- `npm run local` levanta todo (`scripts/local.mjs`):
  1. La base: una copia de la real en Docker (contenedor `lu_mysql_local`, puerto 3307). La primera vez la arma con el export y corre la prueba.
  2. La API en localhost:8000. El panel la llama en `/api/index.php` y `next dev` se la pasa (`next.config.ts`).
  3. La web y el panel en http://localhost:5057/ y http://localhost:5057/admin/. Se entra con los mismos usuarios y contraseñas que en la web real.
  4. Desde otra compu de la misma red: `http://<IP de esta compu>:5057/admin/` (el script la muestra al arrancar). La primera vez, Windows pregunta si deja pasar a Node por el firewall: aceptá para redes privadas.
- `npm run local:base` borra la copia y la vuelve a armar: primero bajá un export nuevo de phpMyAdmin a `db/a0101073_launion.sql`.
- Lo que se carga en la compu no toca la base real. Las fotos se leen de la web real.
- En la copia hay dos vendedores de prueba para asignarles ventas: usuarios `vendedor1` y `vendedor2`, contraseña `prueba1234` (entran con el rol Vendedor). Y 5 clientes que ya compraron, con 8 ventas anteriores (`scripts/clientes-prueba.sql`: se buscan por DNI 991000…). Solo existen en la compu: si los borrás, vuelven en el próximo `npm run local`.
- Para mirar la base: cualquier programa de MySQL (HeidiSQL, Workbench, DBeaver) en `127.0.0.1`, puerto `3307`, usuario `root` y la clave `db_clave` de `api/config.php`. O desde la consola: `& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -h127.0.0.1 -P3307 -uroot -p a0101073_launion` (pide esa clave).
- Si faltan `api/config.php` o `.env.local`, el script los arma.
- Ctrl+C corta la API y el panel. La base queda prendida: es liviana y arranca sola con Docker.

### IADEV: desarrollar con una copia de la base de pruebas

- `npm run iadev` (`scripts/iadev.mjs`): como `npm run local`, pero con su propia base, `iadev` (contenedor `lu_mysql_iadev`, puerto 3308): una copia de `a0101073_devuni` más los cambios de `db/cambios/`. Solo pide `../db/a0101073_devuni.sql`, el export de phpMyAdmin. En pantalla dice "IADEV".
- `npm run iadev:base` la borra y la vuelve a armar.
- `npm run iadev:probar` prueba los `db/cambios/*.sql` sobre una copia limpia de devuni antes de entregarlos, y falla si alguno cambia la estructura sin estar aprobado.
- Usuarios de prueba: `admin_local` (Administrador), `vendedor1`, `vendedor2` y `taller1` (Taller), con la misma contraseña de prueba de arriba. Solo existen en la compu.
- Las fotos que se suben quedan en `../subidos-local/` y se ven en pantalla; las demás salen de la web real.
- Cómo se hace un cambio a la base: [db/CAMBIOS.md](db/CAMBIOS.md).

## Subir a Ferozo

La web está en `public_html/launion/`. El `.htaccess` de `public_html` manda `launionmuebles.com.ar` ahí, y en la dirección no se ve `/launion`.

| Qué | Carpeta en Ferozo | Dirección |
|---|---|---|
| API DEV | `public_html/launion/api-dev/` | launionmuebles.com.ar/api-dev/index.php |
| API producción | `public_html/launion/api/` | launionmuebles.com.ar/api/index.php |
| Prueba (`npm run build:dev`) | `public_html/launion/dev/` | launionmuebles.com.ar/dev/ (web) y /dev/admin/ (panel) |
| Final (`npm run build`) | `public_html/launion/` | launionmuebles.com.ar/ y /admin/ |

### Automático: cada push a main

`.github/workflows/produccion.yml` sube la API a `public_html/launion/api/`, corre `npm run build` y sube `out/` por FTP a `public_html/launion/`: es la web de la raíz.
- Sube con `lftp`, primero `api/` (menos `herramientas/`) y después todo `out/` (1,5 MB). Borra de `_next/` los JS de versiones anteriores y nada más: `config.php`, `assets/` y el resto quedan como están.
- Necesita tres secretos en GitHub (Settings → Secrets and variables → Actions): `FTP_SERVIDOR`, `FTP_USUARIO` y `FTP_CLAVE`.
- La base no se toca sola: si hay un `db/arreglo-*.sql` nuevo, importalo en phpMyAdmin **antes** del push. Si no, la API nueva busca columnas que todavía no existen.
- `config.php` no está en el repo: se crea a mano una sola vez en el servidor (paso 2 de abajo).
- Para volver a correrlo sin hacer push: Actions → Subir a producción → Run workflow.

### Instalación de producción desde cero

1. **Base**: en phpMyAdmin, base `a0101073_launion`, Importar, en este orden:
   1. `db/vaciar-base.sql`, solo mientras no haya datos reales.
   2. `db/base-de-datos.sql`.
   3. `db/datos-iniciales.sql`.
   4. `db/prueba-completa.sql`. Tiene que dar "41 de 41 · TODO OK".
   5. Opcional: `db/presupuestos-excel.sql`, con los 38 presupuestos de la planilla de Excel. Sus fotos están en `fotos-presupuestos.zip`, que se sube a `public_html/launion/assets/` y se descomprime ahí (crea `assets/presupuestos/`).
2. **API**:
   1. Subí el contenido de `api/` a `public_html/launion/api/`. Incluye los ocultos `.htaccess` y `.user.ini`.
   2. Ahí mismo, copiá `config.example.php` como `config.php`.
   3. En `config.php` completá `db_usuario` y `db_clave`: son los de la base en el panel de Ferozo.
   4. En `jwt_secreto` pegá lo que da `C:\xampp\php\php.exe -r "echo bin2hex(random_bytes(32));"`.
   5. Comprobá que https://launionmuebles.com.ar/api/index.php?r=auth/yo muestra `{"error":"La sesión venció. Volvé a ingresar."}`.
3. **Fotos del catálogo**: subí `MUEBLERIA/productos/fotos/` a `public_html/launion/assets/productos/fotos/`. Hoy la web las toma de Lovable, pero el panel las busca acá. Conviene subirlas en un .zip, descomprimirlo en el servidor y borrar el .zip.
4. **Web y panel**. Usá el workflow de producción de `main`.

### La raíz: ya está

Desde el 27/10/2026 el Actions sube la web nueva a la raíz: muestra lo que está en la base, y `/administracion` ya no se usa (guarda en `data/productos.json`, que nadie lee). Queda borrar a mano en Ferozo lo de la web anterior, porque el Actions no borra nada fuera de `_next/`:
- `public_html/launion/administracion/`, para que nadie cargue cambios ahí por error;
- `public_html/launion/data/` (antes bajate una copia de `productos.json`, por las dudas) y `public_html/launion/assets/js/admin/` (el panel de demostración).

Para achicar las fotos del catálogo que pesan más de 500 KB (como hace la subida): `C:\xampp\php\php.exe api\herramientas\achicar-fotos.php ..\productos\fotos <salida>`. En la salida quedan solo las que cambiaron, con sus carpetas y nombres: se suben encima de `public_html/launion/assets/productos/fotos/`.

Para volver a pasar la planilla de Excel de presupuestos (genera el .sql y deja las fotos en la carpeta, para zipear la carpeta `presupuestos`):
```
C:\xampp\php\php.exe api\herramientas\migrar-excel.php "..\doc-presupuesto\LISTA COMODAS (1) (1).xlsx" ..\db\presupuestos-excel.sql <carpeta>\presupuestos
```

### Colores

La vista Colores de la web (launionmuebles.com.ar/colores, o con vendedor `/pilar?catalogo=colores`) muestra la tabla `colores`, separados por proveedor y línea. Para ponerla en marcha, **antes** del push:
1. En phpMyAdmin, base `a0101073_launion`: `db/arreglo-colores.sql` (una sola vez) y después `db/colores-faplac.sql` (67 colores de Faplac).
2. Subí `fotos-colores.zip` (en `MUEBLERIA/`) a `public_html/launion/assets/` y descomprimilo ahí: crea `assets/colores/faplac/` (7 MB). Después borrá el .zip.

Para ocultar un color, hasta que haya pantalla en el panel: `UPDATE colores SET visible = 0 WHERE nombre = 'Cajú';`.

Para traer los diseños nuevos de Faplac (vuelve a bajar todo de faplaconline.com.ar: agrega los nuevos y actualiza los demás, sin cambiarles `visible` ni `activo`):
```
C:\xampp\php\php.exe api\herramientas\colores-faplac.php ..\db\colores-faplac.sql <carpeta>\colores\faplac
```
Después se importa `db/colores-faplac.sql` y se zipea la carpeta `colores` (con `tar -a -cf fotos-colores.zip colores`: el zip de Windows guarda las rutas con `\` y en el servidor quedan mal).