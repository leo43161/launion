// Prueba del descuento combinado de la venta (montoDescuento de lib/ventas.ts, la misma cuenta que en api/rutas/ventas.php:
// primero el porcentual sobre el subtotal y después el monto fijo): node --no-warnings scripts/prueba-ventas.mjs
import assert from "node:assert/strict";
import { montoDescuento } from "../lib/formato.ts";

assert.equal(montoDescuento(1000000, 10, 0), 100000);       // solo porcentual
assert.equal(montoDescuento(1000000, 0, 50000), 50000);     // solo fijo
assert.equal(montoDescuento(1000000, 10, 50000), 150000);   // los dos: 100.000 + 50.000
assert.equal(montoDescuento(1250000, 0, 50000), 50000);     // como la venta de prueba-completa.sql (total 1.200.000)
assert.equal(montoDescuento(1000000, 0, 0), 0);             // sin descuento
assert.equal(montoDescuento(333333, 10, 0), 33333.3);       // porcentual con centavos, al centavo
assert.equal(montoDescuento(100000, 7.5, 1234), 8734);      // 7.500 + 1.234
console.log("Ventas (descuento): todo OK");
