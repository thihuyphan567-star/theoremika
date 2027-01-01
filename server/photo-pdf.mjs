import sharp from 'sharp';

// Embed the server-normalised JPEGs without recompression. Page order comes
// exclusively from the database, and no user content becomes PDF syntax.
export async function makePhotoPDF(images){
 const items=await Promise.all(images.map(async bytes=>({bytes,...await sharp(bytes).metadata()})));
 const objects=[null,Buffer.from('<< /Type /Catalog /Pages 2 0 R >>')];
 objects[2]=Buffer.from('<< /Type /Pages /Count '+items.length+' /Kids ['+items.map((_,i)=>(i*3+3)+' 0 R').join(' ')+'] >>');
 for(const [i,p] of items.entries()){
  const page=3+i*3,art=page+1,drawing=page+2,[width,height]=p.width>p.height?[842,595]:[595,842];
  const scale=Math.min((width-52)/p.width,(height-52)/p.height),w=(p.width*scale).toFixed(3),h=(p.height*scale).toFixed(3);
  const x=((width-w)/2).toFixed(3),y=((height-h)/2).toFixed(3);
  objects[page]=Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /F ${art} 0 R >> >> /Contents ${drawing} 0 R >>`);
  objects[art]=Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`),p.bytes,Buffer.from('\nendstream')]);
  const paint=`q ${w} 0 0 ${h} ${x} ${y} cm /F Do Q\n`;
  objects[drawing]=Buffer.from(`<< /Length ${Buffer.byteLength(paint)} >>\nstream\n${paint}endstream`);
 }
 const h=Buffer.from('%PDF-1.4\n%âãÏÓ\n','latin1'),offsets=[0],chunks=[h];let offset=h.length;
 for(let i=1;i<objects.length;i++){
  const chunk=Buffer.concat([Buffer.from(i+' 0 obj\n'),objects[i],Buffer.from('\nendobj\n')]);
  chunks.push(chunk);offsets.push(offset);offset+=chunk.length;
 }
 chunks.push(Buffer.from('xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
  'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'));
 return Buffer.concat(chunks);
}
