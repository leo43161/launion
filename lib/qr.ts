// Códigos QR sin librerías: modo byte, corrección M (aguanta hasta un 15 % tapado) y versiones 1 a 6, que alcanzan para un link de hasta 106 letras.
// Se compara contra la librería que trae npm con: node scripts/prueba-qr.mjs

/** Por versión: [bloques, datos por bloque, corrección por bloque], en bytes. */
const BLOQUES = [[1, 16, 10], [1, 28, 16], [1, 44, 26], [2, 32, 18], [2, 43, 24], [4, 27, 16]];

// Las tablas para multiplicar en GF(256), con las que se calculan los bytes de corrección
const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}
const por = (a: number, b: number): number => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

/** Los bytes de corrección (Reed-Solomon) de un bloque. */
function correccion(datos: number[], cuantos: number): number[] {
  let generador = [1];
  for (let i = 0; i < cuantos; i++) generador = [...generador, 0].map((g, j) => g ^ (j ? por(generador[j - 1], EXP[i]) : 0));
  const resto = [...datos, ...Array<number>(cuantos).fill(0)];
  for (let i = 0; i < datos.length; i++) {
    const factor = resto[i];
    generador.forEach((g, j) => { resto[i + j] ^= por(g, factor); });
  }
  return resto.slice(datos.length);
}

const MASCARAS: ((f: number, c: number) => boolean)[] = [
  (f, c) => (f + c) % 2 === 0, (f) => f % 2 === 0, (_f, c) => c % 3 === 0, (f, c) => (f + c) % 3 === 0,
  (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0, (f, c) => ((f * c) % 2) + ((f * c) % 3) === 0,
  (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2 === 0, (f, c) => (((f * c) % 3) + ((f + c) % 2)) % 2 === 0,
];

/** Cuánto molesta un dibujo al lector: tiras y cuadrados del mismo color, cosas parecidas a las esquinas y desbalance. */
function molestia(m: boolean[][]): number {
  const n = m.length;
  let puntos = 0;
  for (const lineas of [m, m.map((_, c) => m.map((fila) => fila[c]))]) for (const linea of lineas) {
    const texto = linea.map(Number).join("");
    for (const tira of texto.match(/0{5,}|1{5,}/g) ?? []) puntos += tira.length - 2;
    for (let i = 0; i + 11 <= n; i++) if (["10111010000", "00001011101"].includes(texto.slice(i, i + 11))) puntos += 40;
  }
  for (let f = 1; f < n; f++) for (let c = 1; c < n; c++) if (m[f][c] === m[f - 1][c] && m[f][c] === m[f][c - 1] && m[f][c] === m[f - 1][c - 1]) puntos += 3;
  const negros = m.flat().filter(Boolean).length;
  return puntos + Math.floor(Math.abs((negros * 100) / (n * n) - 50) / 5) * 10;
}

/** El QR de un texto: filas de cuadraditos, true = negro. mascara: solo para la prueba; si no, usa la que mejor se lee. */
export function qr(texto: string, mascara?: number): boolean[][] {
  const bytes = [...new TextEncoder().encode(texto)];
  const version = BLOQUES.findIndex(([bloques, datos]) => bytes.length + 2 <= bloques * datos) + 1;
  if (!version) throw new Error("El texto es muy largo para el QR.");
  const [bloques, porBloque, deCorreccion] = BLOQUES[version - 1];

  // Los datos: modo byte (4), el largo, el texto, el cierre y relleno
  const bits = `0100${bytes.length.toString(2).padStart(8, "0")}${bytes.map((b) => b.toString(2).padStart(8, "0")).join("")}0000`;
  const datos = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2));
  for (let i = 0; datos.length < bloques * porBloque; i++) datos.push(i % 2 ? 0x11 : 0xec);
  const partes = Array.from({ length: bloques }, (_, i) => datos.slice(i * porBloque, (i + 1) * porBloque));
  const correcciones = partes.map((p) => correccion(p, deCorreccion));
  const intercalar = (x: number[][]) => x[0].flatMap((_, i) => x.map((p) => p[i]));
  const flujo = [...intercalar(partes), ...intercalar(correcciones)].map((b) => b.toString(2).padStart(8, "0")).join("");

  // Lo fijo: esquinas, guías y el cuadrado de alineación. null = libre para los datos
  const n = 17 + version * 4;
  const base: (boolean | null)[][] = Array.from({ length: n }, () => Array<boolean | null>(n).fill(null));
  const cuadro = (f0: number, c0: number, radio: number, negro: (d: number) => boolean) => {
    for (let f = -radio; f <= radio; f++) for (let c = -radio; c <= radio; c++)
      if (base[f0 + f]?.[c0 + c] !== undefined) base[f0 + f][c0 + c] = negro(Math.max(Math.abs(f), Math.abs(c)));
  };
  for (const [f, c] of [[3, 3], [3, n - 4], [n - 4, 3]]) cuadro(f, c, 4, (d) => d !== 2 && d !== 4);
  if (version > 1) cuadro(n - 7, n - 7, 2, (d) => d !== 1);
  for (let i = 8; i < n - 8; i++) base[6][i] = base[i][6] = i % 2 === 0;
  const formato = (m: boolean[][] | (boolean | null)[][], mask: number) => { // corrección M = 00, más el número de máscara
    let resto = mask << 10;
    for (let i = 4; i >= 0; i--) if (resto & (1 << (i + 10))) resto ^= 0x537 << i;
    const valor = ((mask << 10) | resto) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const negro = !!((valor >> i) & 1);
      m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = negro;
      m[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = negro;
    }
    m[n - 8][8] = true;
  };
  formato(base, 0); // reserva el lugar

  const dibujar = (mask: number): boolean[][] => {
    const m = base.map((fila) => fila.map(Boolean));
    let i = 0;
    for (let col = n - 1, sube = true; col > 0; col -= 2, sube = !sube) {
      if (col === 6) col--; // la guía vertical no lleva datos
      for (let k = 0; k < n; k++) for (const c of [col, col - 1]) {
        const f = sube ? n - 1 - k : k;
        if (base[f][c] === null) m[f][c] = (flujo[i++] === "1") !== MASCARAS[mask](f, c);
      }
    }
    formato(m, mask);
    return m;
  };
  if (mascara !== undefined) return dibujar(mascara);
  return MASCARAS.map((_, mask) => dibujar(mask)).reduce((mejor, m) => (molestia(m) < molestia(mejor) ? m : mejor));
}
