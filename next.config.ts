import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { networkInterfaces } from "node:os";

export default function config(phase: string): NextConfig {
  const servidor = phase === PHASE_DEVELOPMENT_SERVER;
  const local = servidor && process.env.LU_PHP_LOCAL === "1";
  const prueba = process.env.npm_lifecycle_event === "build:dev";
  const entorno = local ? "local" : servidor || prueba ? "dev" : "produccion";

  return {
    trailingSlash: true,
    basePath: prueba ? "/dev" : "",
    turbopack: { root: process.cwd() },
    env: { LU_ENTORNO: entorno },
    // Ferozo sirve archivos estáticos. Solo next dev necesita el proxy de la API.
    ...(servidor ? {
      allowedDevOrigins: local
        ? [...Object.values(networkInterfaces()).flatMap((i) => i?.map((v) => v.address) ?? []), "unionmuebles.leonardo-dev.website"]
        : [],
      rewrites: async () => [local
        ? { source: "/api/index.php", destination: "http://localhost:8000/index.php" }
        : { source: "/api-dev/index.php", destination: "https://launionmuebles.com.ar/api-dev/index.php" }],
    } : { output: "export" }),
  };
}
