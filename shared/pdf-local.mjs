/** Project-local PDF text extraction and rendering. No Poppler subprocesses. */
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
let enginePromise;
export async function checkPdfEngine() {
  if (!enginePromise) enginePromise = (async () => {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 13)) {
      throw new Error('This PDF worker needs Node.js 22.13+ or Node.js 24. Check node --version.');
    }
    let canvas;
    try { canvas = await import('@napi-rs/canvas'); }
    catch (error) {
      throw new Error('Project PDF packages are missing or their prebuilt binary could not load. Run npm install pdfjs-dist@6.5.438 @napi-rs/canvas@1.2.1 --save-exact --include=optional in the project folder. ' + error.message);
    }
    for (const name of ['DOMMatrix', 'ImageData', 'Path2D']) {
      if (!globalThis[name] && canvas[name]) globalThis[name] = canvas[name];
    }
    let pdfjs;
    try { pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs'); }
    catch (error) { throw new Error('Project PDF packages could not load: ' + error.message); }
    const packageDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
    return { pdfjs, canvas, packageDir };
  })();
  return enginePromise;
}
export function assertUsableText(text) {
  if (String(text).replace(/\s/g, '').length < 80) {
    throw new Error('No usable text layer found. This may be a scan or a very short PDF. Free extraction does not perform OCR. Use the optional Mathpix path after cost approval, or import manually corrected structured JSON.');
  }
}
/** Geometric line grouping is a suggestion, especially for columns and equations. */
export function textItemsToLines(items, pdfjs, viewport) {
  if (items.length > 10000 || items.reduce((sum, item) => sum + (item.str?.length || 0), 0) > 500000)
    throw Error('PDF page text is too complex for automatic extraction.');
  const lines = [];
  for (const item of items) {
    if (!('str' in item) || !item.str) continue;
    const matrix = pdfjs.Util.transform(viewport.transform, item.transform);
    const x = matrix[4], y = matrix[5];
    const height = Math.max(1, Math.abs(item.height || Math.hypot(matrix[2], matrix[3]) || 10));
    const tolerance = Math.max(1.5, Math.min(4, height * 0.3));
    let line = lines.find(line => Math.abs(line.y - y) <= tolerance);
    if (!line) { line = { y, parts: [] }; lines.push(line); }
    line.parts.push({ x, width: item.width || 0, height, text: item.str });
  }
  return lines.sort((a,b) => a.y - b.y).map(line => {
    line.parts.sort((a,b) => a.x - b.x);
    let out = '', last;
    for (const part of line.parts) {
      const gap = last ? part.x - (last.x + last.width) : 0;
      if (last && gap > Math.max(0.5, last.height * 0.12) && !/\s$/.test(out) && !/^\s/.test(part.text)) out += ' ';
      out += part.text;
      last = part;
    }
    return out.trimEnd();
  }).join('\n');
}
export async function openPdf(bytes, { maxPages = 80 } = {}) {
  const { pdfjs, canvas, packageDir } = await checkPdfEngine();
  const loadingTask = pdfjs.getDocument({
    data: Uint8Array.from(bytes),
    standardFontDataUrl: path.join(packageDir, 'standard_fonts') + path.sep,
    cMapUrl: path.join(packageDir, 'cmaps') + path.sep,
    cMapPacked: true,
    wasmUrl: path.join(packageDir, 'wasm') + path.sep,
    useWorkerFetch: false,
    isEvalSupported: false,
    stopAtErrors: true,
    verbosity: 0,
  });
  let document;
  try {
    document = await loadingTask.promise;
    if (document.numPages < 1 || document.numPages > maxPages) {
      throw new Error(`Expected 1–${maxPages} readable PDF pages. Split larger documents before importing.`);
    }
  } catch (error) {
    await loadingTask.destroy().catch(() => {});
    if (error.name === 'PasswordException') throw new Error('This PDF requires a password. Import an authorised unencrypted copy.');
    throw error;
  }
  let destroyed = false;
  return {
    numPages: document.numPages,
    async getPageText(pageNumber) {
      const page = await document.getPage(pageNumber);
      try {
        const text = await page.getTextContent();
        return textItemsToLines(text.items, pdfjs, page.getViewport({ scale: 1 }));
      } finally { page.cleanup(); }
    },
    async renderPage(pageNumber, { maxDimension = 1300 } = {}) {
      if (!Number.isInteger(maxDimension) || maxDimension < 256 || maxDimension > 2000)
        throw Error('Render dimension must be 256–2000 pixels.');
      const page = await document.getPage(pageNumber);
      const unscaled = page.getViewport({ scale: 1 });
      if (![unscaled.width, unscaled.height].every(v => Number.isFinite(v) && v > 0 && v <= 20000)) {
        page.cleanup();
        throw Error('PDF page dimensions are invalid or exceed the automatic processing limit.');
      }
      const scale = maxDimension / Math.max(unscaled.width, unscaled.height);
      const viewport = page.getViewport({ scale });
      const surface = canvas.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      try {
        await page.render({ canvas: surface, canvasContext: surface.getContext('2d'), viewport }).promise;
        return await surface.encode('png');
      } finally {
        surface.width = 1; surface.height = 1;
        page.cleanup();
      }
    },
    async destroy() {
      if (!destroyed) { destroyed = true; await loadingTask.destroy(); }
    },
  };
}
