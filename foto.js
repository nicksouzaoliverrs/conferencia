let original, angle=0, revision=0, photoURL, ocrScript;
const known=new Map(products.map(([ean,name])=>[ean,name]));
function row(ean='',name='',strip){
 const field=document.createElement('fieldset');
 field.innerHTML='<label>EAN<input inputmode="numeric" maxlength="13"></label><label>Produto<input></label><label>Quantidade da foto<input inputmode="numeric" type="number" min="0" step="1"></label><button>Remover linha</button>';
 if(strip){strip.className='row-photo';strip.setAttribute('aria-label','Linha da foto de '+name);field.querySelectorAll('label')[2].prepend(strip)}
 const inputs=field.querySelectorAll('input');inputs[0].value=ean;inputs[1].value=name;
 inputs[0].onchange=()=>{if(!inputs[1].value)inputs[1].value=known.get(inputs[0].value)||''};
 field.querySelector('button').onclick=()=>field.remove();$('draft').append(field);
}
function closeReview(){
 revision++;original=null;$('review').hidden=true;$('draft').replaceChildren();
 $('photo').removeAttribute('src');if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null;
}
function loadOCR(){
 if(!ocrScript)ocrScript=new Promise((resolve,reject)=>{
 const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
 script.onload=resolve;script.onerror=()=>{ocrScript=null;reject(Error())};document.head.append(script);
 });return ocrScript;
}
function extract(text){
 const items=new Map();
 for(const line of text.split(/\r?\n/)){
 const codes=[...line.matchAll(/(?<!\d)\d{13}(?!\d)/g)];
 codes.forEach((match,i)=>{
 const ean=match[0];const end=codes[i+1]?.index??line.length;
 const desc=line.slice(match.index+13,end).replace(/[|]/g,' ').replace(/\s+\d{8}\s*$/,'').trim();
 items.set(ean,known.get(ean)||desc);
 });
 }return items;
}
async function readPhoto(){
 const token=++revision;let worker;
 $('draft').replaceChildren();$('reading').textContent='Lendo a foto…';$('apply').disabled=true;$('more').disabled=true;
 try{
 const canvas=document.createElement('canvas');const scale=Math.min(1,3200/Math.max(original.naturalWidth,original.naturalHeight));
 const w=Math.round(original.naturalWidth*scale),h=Math.round(original.naturalHeight*scale);
 canvas.width=angle%180?h:w;canvas.height=angle%180?w:h;
 const ctx=canvas.getContext('2d');ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(angle*Math.PI/180);ctx.drawImage(original,-w/2,-h/2,w,h);
 $('photo').src=canvas.toDataURL('image/jpeg',0.9);
 await loadOCR();if(token!==revision)return;
 worker=await Tesseract.createWorker('por');if(token!==revision)return;
 await worker.setParameters({tessedit_pageseg_mode:'6'});
 const result=await worker.recognize(canvas);if(token!==revision)return;
 const items=extract(result.data.text);
 const lines=result.data.lines||[];
 for(const [ean,name] of items){
   const line=lines.find(entry=>entry.text.includes(ean));
   let strip;
   if(line?.bbox){
     const {y0,y1}=line.bbox,padding=Math.max(3,Math.round((y1-y0)*0.2));
     const top=Math.max(0,y0-padding),height=Math.min(canvas.height,y1+padding)-top;
     if(height>0){
       strip=document.createElement('canvas');strip.width=canvas.width;strip.height=height;
       strip.getContext('2d').drawImage(canvas,0,top,canvas.width,height,0,0,strip.width,height);
     }
   }
   row(ean,name,strip);
 }
 $('reading').textContent=items.size+' códigos identificados. Compare com a foto.';
 }catch{if(token===revision)$('reading').textContent='Leitura automática indisponível. Você pode preencher os produtos abaixo.'}
 finally{if(token===revision){if(!$('draft').childElementCount)row();$('apply').disabled=false;$('more').disabled=false}if(worker)await worker.terminate()}
}
async function selectPhoto(input){
 const file=input.files[0];input.value='';if(!file)return;
 stop();closeReview();const token=revision;angle=0;
 const img=new Image();photoURL=URL.createObjectURL(file);img.src=photoURL;
 try{await img.decode();if(token!==revision)return;original=img;$('review').hidden=false;await readPhoto()}
 catch{if(token===revision)$('message').textContent='Não foi possível abrir a foto. Tente JPG ou PNG.'}
}
$('upload').onclick=()=>$('file').click();$('take').onclick=()=>$('cameraFile').click();
for(const id of ['file','cameraFile'])$(id).onchange=()=>selectPhoto($(id));
$('more').onclick=()=>row();$('cancel').onclick=closeReview;
$('rotate').onclick=()=>{if($('draft').childElementCount&&!confirm('Girar e refazer a leitura? As edições desta revisão serão descartadas.'))return;angle=(angle+90)%360;readPhoto()};
$('apply').onclick=()=>{
 const next=[],seen=new Set();
 for(const field of $('draft').children){
 const [code,name,qty]=field.querySelectorAll('input');
 const ean=code.value.trim();const quantity=Number(qty.value);
 if(!/^\d{13}$/.test(ean)||seen.has(ean)||!name.value.trim()||qty.value===''||!Number.isSafeInteger(quantity)||quantity<0){
 $('reading').textContent='Revise a linha '+(next.length+1)+': EAN único de 13 dígitos, nome e quantidade inteira.';field.scrollIntoView({block:'center'});return}
 seen.add(ean);next.push([ean,name.value.trim(),quantity]);
 }
 if(!next.length){$('reading').textContent='Inclua pelo menos um produto.';return}
 if(catalog.length&&!confirm('Substituir a lista e as contagens deste aparelho por '+next.length+' produtos?'))return;
 try{replaceList(next);closeReview();$('message').textContent='Lista da foto carregada.'}catch{$('reading').textContent='Não foi possível salvar esta lista.'}
};
