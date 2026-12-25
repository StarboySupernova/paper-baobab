import {deflateSync} from 'node:zlib';
export function fixture({ pages = 2, scan = false, width = 595, height = 842 } = {}) {
  const objects = [];
  const add = value => { objects.push(Buffer.isBuffer(value) ? value : Buffer.from(value)); return objects.length; };
  add(''); add('');
  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let imageId;
  if (scan) {
    const image = deflateSync(Buffer.from([115, 62, 185]));
    imageId = add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${image.length} >>\nstream\n`),image,Buffer.from('\nendstream')]));
  }
  const pageIds = [];
  for (let i = 0; i < pages; i++) {
    const content = scan ? 'q 200 0 0 200 50 400 cm /Im1 Do Q' : `BT /F1 12 Tf 50 760 Td (Paper Baobab original mathematics fixture - page ${i+1}) Tj 0 -28 Td (This text layer is original, readable, and retained for human review.) Tj 0 -28 Td (${i+1} Solve 3x + 7 = 22. Show all working carefully. [2]) Tj ET\n0.4 0.2 0.7 RG 2 w 70 500 m 70 600 l 230 500 l h S`;
    const streamId = add(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
    const resources = scan ? `<< /XObject << /Im1 ${imageId} 0 R >> >>` : `<< /Font << /F1 ${fontId} 0 R >> >>`;
    pageIds.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources ${resources} /Contents ${streamId} 0 R >>`));
  }
  objects[0] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>');
  objects[1] = Buffer.from(`<< /Type /Pages /Count ${pages} /Kids [${pageIds.map(id=>id+' 0 R').join(' ')}] >>`);
  const chunks = [Buffer.from('%PDF-1.4\n')], offsets=[0];let length=chunks[0].length;
  objects.forEach((object,i)=>{offsets.push(length);const chunk=Buffer.concat([Buffer.from(`${i+1} 0 obj\n`),object,Buffer.from('\nendobj\n')]);chunks.push(chunk);length+=chunk.length});
  chunks.push(Buffer.from(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF`));
  return Buffer.concat(chunks);
}
