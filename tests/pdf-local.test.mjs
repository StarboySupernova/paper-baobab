import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { openPdf, assertUsableText } from '../shared/pdf-local.mjs';
import { structureText } from '../shared/extract.mjs';
import { loadImage, createCanvas } from '@napi-rs/canvas';
function fixture({ pages = 2, scan = false } = {}) {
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
    pageIds.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources ${resources} /Contents ${streamId} 0 R >>`));
  }
  objects[0] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>');
  objects[1] = Buffer.from(`<< /Type /Pages /Count ${pages} /Kids [${pageIds.map(id=>id+' 0 R').join(' ')}] >>`);
  const chunks = [Buffer.from('%PDF-1.4\n')], offsets=[0];let length=chunks[0].length;
  objects.forEach((object,i)=>{offsets.push(length);const chunk=Buffer.concat([Buffer.from(`${i+1} 0 obj\n`),object,Buffer.from('\nendobj\n')]);chunks.push(chunk);length+=chunk.length});
  chunks.push(Buffer.from(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF`));
  return Buffer.concat(chunks);
}
test('extracts actual PDF text and preserves source question page references',async()=>{
 const doc=await openPdf(fixture());try{assert.equal(doc.numPages,2);const pages=[];for(let n=1;n<=doc.numPages;n++)pages.push(await doc.getPageText(n));const text=pages.join('\f\n');assertUsableText(text);assert.match(text,/Solve 3x \+ 7 = 22/);const structured=structureText(text,'fixture.pdf');assert.equal(structured.questions.length,2);assert.equal(structured.questions[1].sourcePage,2);assert.equal(structured.questions[1].marks,2)}finally{await doc.destroy()}
});
test('renders readable original page images without invoking any external executable',async()=>{
 const doc=await openPdf(fixture());try{const png=await doc.renderPage(1,{maxDimension:1300});assert.ok(png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));const image=await loadImage(png);assert.equal(Math.max(image.width,image.height),1300);const surface=createCanvas(image.width,image.height),ctx=surface.getContext('2d');ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,image.width,image.height).data;let colored=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]<220||pixels[i+1]<220||pixels[i+2]<220)colored++;assert.ok(colored>500,'page must contain rendered text/diagram, not be blank')}finally{await doc.destroy()}
});
test('an image-only scan remains textless and cannot be reported as successful OCR',async()=>{
 const doc=await openPdf(fixture({scan:true,pages:1}));try{const text=await doc.getPageText(1);assert.equal(text.trim(),'');assert.throws(()=>assertUsableText(text),/does not perform OCR/);const image=await loadImage(await doc.renderPage(1));assert.ok(image.height>0)}finally{await doc.destroy()}
});
test('retains the document page-count limit',async()=>{await assert.rejects(()=>openPdf(fixture({pages:2}),{maxPages:1}),/1–1 readable PDF pages/)});
test('rejects invalid PDF bytes',async()=>{await assert.rejects(()=>openPdf(Buffer.from('this is not a PDF')))});
test('very short text layers get an honest review message',()=>{assert.throws(()=>assertUsableText('1 x=2'),/very short PDF/)});
