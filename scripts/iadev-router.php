<?php
/* Solo para IADEV (php -S … scripts/iadev-router.php). Las fotos: /assets/… sale de ../subidos-local si se subió en la compu;
   si no, de la web real. Todo lo demás es la API. */
$ruta = rawurldecode((string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (strpos($ruta, '/assets/') !== 0) return false;

$raiz = realpath(__DIR__ . '/../../subidos-local');
$archivo = $raiz ? realpath($raiz . substr($ruta, strlen('/assets'))) : false;
if ($archivo && strpos($archivo, $raiz . DIRECTORY_SEPARATOR) === 0 && is_file($archivo)) {
  header('Content-Type: ' . mime_content_type($archivo));
  header('Content-Length: ' . filesize($archivo));
  readfile($archivo);
  exit;
}
header('Location: https://launionmuebles.com.ar' . $_SERVER['REQUEST_URI'], true, 302);
