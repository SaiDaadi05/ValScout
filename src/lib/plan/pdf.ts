/** A PDF with one JPEG a page, enough to print a plan or send it to someone. */
export interface Sheet {
  jpeg: Uint8Array;
  /** pixels */
  w: number;
  h: number;
}
const enc = (s: string) => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255;
  return out;
};
/** Pages in points, A4 across unless the pictures have another shape. */
export function pdfOf(sheets: readonly Sheet[], title: string, width = 842): Uint8Array {
  const parts: Uint8Array[] = [];
  const at: number[] = [];
  let size = 0;
  const put = (x: string | Uint8Array) => {
    const b = typeof x === "string" ? enc(x) : x;
    parts.push(b);
    size += b.length;
  };
  const obj = (n: number, ...body: (string | Uint8Array)[]) => {
    at[n] = size;
    put(`${n} 0 obj\n`);
    body.forEach(put);
    put("\nendobj\n");
  };
  put("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  const kids = sheets.map((_, i) => `${4 + i * 3} 0 R`).join(" ");
  // names outside plain letters go in as UTF-16
  const utf16 = `<FEFF${[...title].flatMap((c) => c.split("")).map((c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("")}>`;
  obj(1, "<</Type/Catalog/Pages 2 0 R>>");
  obj(2, `<</Type/Pages/Count ${sheets.length}/Kids[${kids}]>>`);
  obj(3, `<</Title${utf16}>>`);
  sheets.forEach((s, i) => {
    const h = Math.round((width * s.h) / s.w);
    const n = 4 + i * 3;
    const draw = `q ${width} 0 0 ${h} 0 0 cm /I Do Q`;
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${h}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`);
    obj(n + 1, `<</Type/XObject/Subtype/Image/Width ${s.w}/Height ${s.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${s.jpeg.length}>>\nstream\n`, s.jpeg, "\nendstream");
    obj(n + 2, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
  });
  const start = size;
  const count = 4 + sheets.length * 3;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) put(`${String(at[n]).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<</Size ${count}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  return join(parts);
}
export function join(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
