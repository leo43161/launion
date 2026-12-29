import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { TEMA } from "@/lib/web";
import "../(web)/web.css";

// Aparte de app/(web)/layout.tsx a propósito: el link lleva el código de la compra, así que esta página no carga Google Analytics,
// no le pasa su dirección a otras webs y no aparece en los buscadores. Por eso se entra y se sale con <a> y no con <Link>:
// al navegar sin recargar, el Analytics de la web seguiría andando acá.
export const metadata: Metadata = {
  description: "Mirá en qué etapa de fabricación está tu mueble.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const viewport: Viewport = { themeColor: "#1F1B17" };

export default function LayoutSeguimiento({ children }: { children: ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: TEMA }} />
      {children}
    </>
  );
}
