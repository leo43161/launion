import { qr } from "@/lib/qr";

/** Un código QR en SVG, con su margen blanco: se lee igual en pantalla (también en modo oscuro) y en papel. lado: en píxeles. */
export function Qr({ texto, titulo, lado = 120 }: { texto: string; titulo: string; lado?: number }) {
  const filas = qr(texto);
  const total = filas.length + 8; // 4 cuadraditos de margen por lado: sin eso, muchos celulares no lo leen
  const negro = filas.flatMap((fila, f) => fila.map((si, c) => (si ? `M${c + 4} ${f + 4}h1v1h-1z` : ""))).join("");
  return (
    <svg className="qr" role="img" aria-label={titulo} width={lado} height={lado} viewBox={`0 0 ${total} ${total}`} shapeRendering="crispEdges">
      <path fill="#fff" d={`M0 0h${total}v${total}H0z`} /><path fill="#000" d={negro} />
    </svg>
  );
}
