// Utilidades de números y texto. Sin dependencias de servidor ni de DOM.

export function num(v: unknown): number {
  const x = parseFloat(String(v));
  return Number.isFinite(x) ? x : 0;
}

/** Redondeo a centavos. */
export function r2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const plain = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** $1,234.56 */
export function money(x: number | null | undefined): string {
  return currency.format(x || 0);
}

/** 1,234.56 (sin símbolo, para PDFs) */
export function amount(x: number | null | undefined): string {
  return plain.format(x || 0);
}

/** "14:50" o "14.83" → horas decimales. */
export function parseHours(v: unknown): number {
  const s = String(v ?? "").trim();
  if (!s) return 0;
  if (s.includes(":")) {
    const [a, b] = s.split(":");
    return num(a) + num(b) / 60;
  }
  return num(s);
}

/** Horas decimales → "14:50". */
export function fmtHM(hrs: number): string {
  let H = Math.floor(hrs + 1e-9);
  let M = Math.round((hrs - H) * 60);
  if (M === 60) {
    H++;
    M = 0;
  }
  return H + ":" + String(M).padStart(2, "0");
}

/** Monto del cheque en palabras: "One thousand two hundred thirty-four and 56/100". */
export function amountWords(value: number): string {
  const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
    "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const under1000 = (n: number) => {
    let s = "";
    if (n >= 100) {
      s += ones[Math.floor(n / 100)] + " hundred";
      n %= 100;
      if (n) s += " ";
    }
    if (n >= 20) {
      s += tens[Math.floor(n / 10)];
      if (n % 10) s += "-" + ones[n % 10];
    } else if (n) s += ones[n];
    return s;
  };
  const cents = Math.round(value * 100);
  let dollars = Math.floor(cents / 100);
  const c = cents % 100;
  let words = "";
  if (dollars === 0) words = "zero";
  const scales: [number, string][] = [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
  for (const [v, name] of scales) {
    if (dollars >= v) {
      words += (words ? " " : "") + under1000(Math.floor(dollars / v)) + " " + name;
      dollars %= v;
    }
  }
  if (dollars) words += (words ? " " : "") + under1000(dollars);
  words = words.charAt(0).toUpperCase() + words.slice(1);
  return `${words} and ${String(c).padStart(2, "0")}/100`;
}

/** Nombre seguro para archivos descargados. */
export function slug(s: string): string {
  return s.replace(/[^\w-]+/g, "-");
}
