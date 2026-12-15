import {checkPdfEngine} from '../shared/pdf-local.mjs';
try {
 const {pdfjs,canvas}=await checkPdfEngine();
 const surface=canvas.createCanvas(4,4);surface.getContext('2d').fillRect(0,0,4,4);
 const png=await surface.encode('png');if(png.length<20)throw Error('Page image encoding failed.');
 console.log('PDF setup OK: Node '+process.versions.node+', PDF.js '+pdfjs.version+'. Page image encoding works.');
 console.log('No Poppler, Homebrew, sudo, or system package installation is needed.');
}catch(error){console.error('PDF setup failed: '+error.message);process.exitCode=1;}
