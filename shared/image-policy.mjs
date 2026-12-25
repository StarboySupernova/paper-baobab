export function imageDimensions(bytes) {
  let width, height;
  if (bytes.length >= 33 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
      bytes.readUInt32BE(8) === 13 && bytes.toString('ascii',12,16) === 'IHDR') {
    width = bytes.readUInt32BE(16); height = bytes.readUInt32BE(20);
  } else if (bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216) {
    let p = 2;
    const frames = new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
    while (p + 4 <= bytes.length) {
      if (bytes[p++] !== 255) break;
      while (bytes[p] === 255) p++;
      const marker = bytes[p++];
      if (marker === 0xda || marker === 0xd9 || p + 2 > bytes.length) break;
      const size = bytes.readUInt16BE(p);
      if (size < 2 || p + size > bytes.length) break;
      if (frames.has(marker) && size >= 8) {
        height = bytes.readUInt16BE(p+3); width = bytes.readUInt16BE(p+5); break;
      }
      p += size;
    }
  }
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
      width > 6000 || height > 6000 || width * height > 25000000)
    throw Error('Diagram must be a supported PNG or JPEG within 6000 pixels per side and 25 megapixels.');
  return {width,height};
}
