import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { networkInterfaces } from "node:os";

// Exportación estática: Ferozo no tiene Node.js. La web queda en out/.
//   npm run build:dev → para probar en launionmuebles.com.ar/dev/ (out/ va a public_html/launion/dev/)
//   npm run build     → la versión final, en la raíz (out/ va a public_html/launion/)
// npm avisa qué script corre en npm_lifecycle_event: así no hace falta ninguna dependencia para elegir.
// trailingSlash: cada página queda como carpeta/index.html y Apache la sirve sin reglas.
export default function config(phase: string): NextConfig {
  const servidor = phase === PHASE_DEVELOPMENT_SERVER;
  const iadev = process.env.NEXT_PUBLIC_AMBIENTE === "IADEV"; // npm run iadev
  const local = servidor && (iadev || process.env.LU_PHP_LOCAL === "1"); // la API es el PHP de localhost:8000
  const prueba = process.env.npm_lifecycle_event === "build:dev";

  return {
    trailingSlash: true,
    basePath: prueba ? "/dev" : "",
    turbopack: { root: process.cwd() }, // hay otro package-lock.json más arriba (en la carpeta del usuario): sin esto Next lo toma como raíz
    env: { LU_ENTORNO: local ? "local" : servidor || prueba ? "dev" : "produccion" }, // lib/api.ts elige la API con esto
    // Solo next dev necesita pasarle la API a otro lado. Así queda en la misma dirección que el panel, y en local
    // se puede entrar también por la IP de la compu (http://<ip>:5057), desde ella o desde otra de la red
    ...(servidor ? {
      allowedDevOrigins: local
        ? [...Object.values(networkInterfaces()).flatMap((i) => i?.map((v) => v.address) ?? []), "unionmuebles.leonardo-dev.website"] // + túnel de Cloudflare
        : [],
      rewrites: async () => local
        ? [
          { source: "/api/index.php", destination: "http://localhost:8000/index.php" },
          // Las fotos que se suben en la compu (scripts/iadev-router.php)
          ...(iadev ? [{ source: "/assets/:path*", destination: "http://localhost:8000/assets/:path*" }] : []),
        ]
        : [{ source: "/api-dev/index.php", destination: "https://launionmuebles.com.ar/api-dev/index.php" }],
    } : { output: "export" }),
  };
}
