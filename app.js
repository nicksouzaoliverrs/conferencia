const $ = id => document.getElementById(id);
const key = 'conferencia-acessorios-v1';
let counts = {};
try { counts = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
const listKey='conferencia-lista-v1';
let catalog=products;
try {
 const saved=JSON.parse(localStorage.getItem(listKey));
 if(saved){catalog=saved.catalog;counts=saved.counts}
} catch {}
const inputs = new Map();
function summary(){
 const values = catalog.filter(([ean]) => counts[ean] !== undefined);
 $('progress').value = values.length;
 $('total').textContent = values.length+' de '+catalog.length+' produtos conferidos · '+values.reduce((sum,[ean])=>sum+counts[ean],0)+' unidades encontradas';
}
function save(ean,value){
 if(value==='') delete counts[ean]; else counts[ean]=Number(value);
 summary();
 try {localStorage.setItem(listKey,JSON.stringify({catalog,counts}));return true}
 catch { $('notice').textContent='Armazenamento indisponível. A contagem está apenas nesta tela.';return false }
}
function render(){
 inputs.clear();
 $('list').replaceChildren();
 $('progress').max=Math.max(catalog.length,1);
 for(const [ean,name,expected] of catalog){
 const row=document.createElement('article');
 row.innerHTML='<div><strong></strong><small></small></div><label>Achei <input type="number" min="0" step="1" inputmode="numeric" placeholder="—"></label>';
 row.querySelector('strong').textContent=name;
 row.querySelector('small').textContent='Tem '+expected+' · '+ean;
 const input=row.querySelector('input');input.value=counts[ean]??'';
 input.setAttribute('aria-label','Quantidade encontrada de '+name);
 input.onchange=()=>{if(input.validity.valid && (input.value==='' || Number.isSafeInteger(Number(input.value)))) save(ean,input.value);else input.value=counts[ean]??''};
 inputs.set(ean,input);$('list').append(row);
}
summary();
}
render();
function feedback(ok,detail){
 const title=document.createElement('strong'), info=document.createElement('span');
 title.textContent=ok?'✓ Faz parte':'✕ Não faz parte';info.textContent=detail;
 $('result').classList.toggle('bad',!ok);$('result').replaceChildren(title,info);
}
function add(raw){
 const ean=String(raw).trim();
 const item=catalog.find(p=>p[0]===ean);
 if(!item){feedback(false,ean);return}
 const quantity=(counts[ean]??0)+1;
 inputs.get(ean).value=quantity;
 save(ean,quantity);feedback(true,item[1]+' · Achei '+quantity+' de '+item[2]+'.');
}
$('form').onsubmit=e=>{e.preventDefault();if($('code').value.trim())add($('code').value);$('code').value='';$('code').focus()};
let stream,detector,session=0;
function stop(){
 session++;
 stream?.getTracks().forEach(t=>t.stop());stream=null;
 $('video').srcObject=null;$('video').hidden=true;$('stop').hidden=true;
 $('scan').disabled=false;$('scan').textContent='Ler código pela câmera';
}
$('stop').onclick=stop;
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
$('scan').onclick=async()=>{
 const token=++session;
 $('scan').disabled=true;$('stop').hidden=false;
 try{
 if(!window.BarcodeDetector || !(await BarcodeDetector.getSupportedFormats()).includes('ean_13'))throw Error('Leitura pela câmera indisponível neste navegador. Use o Chrome no Android, digite o EAN ou conecte um leitor.');
 detector??=new BarcodeDetector({formats:['ean_13']});
 if(!stream){
 const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
 if(token!==session){opened.getTracks().forEach(t=>t.stop());return}
 stream=opened;$('video').srcObject=stream;$('video').hidden=false;await $('video').play();
 }
 $('notice').textContent='Aponte a câmera para um código de barras.';
 let lastCode=null;
 let absentSince=null;
 while(token===session){
 const results=await detector.detect($('video'));
 if(token!==session)return;
 const code=results[0]?.rawValue;
 if(code){
   absentSince=null;
   if(code!==lastCode){add(code);lastCode=code}
 }else{
   absentSince??=performance.now();
   if(performance.now()-absentSince>=450)lastCode=null;
 }
 await new Promise(r=>setTimeout(r,150));
 }
 }catch(error){if(token===session){stop();$('notice').textContent=error.name==='Error'?error.message:'Não foi possível abrir a câmera. Confira a permissão ou digite o código.'}}
};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});

function parseList(text){
 const lines=text.trim().split(/\r?\n/).filter(line=>line.trim());
 const delimiter=lines[0]?.includes(';')?';':',';
 function fields(line){
   const cells=[];let field='',quoted=false;
   for(let i=0;i<line.length;i++){
     const ch=line[i];
     if(ch==='"'){
       if(quoted && line[i+1]==='"'){field+='"';i++}else quoted=!quoted;
     }else if(ch===delimiter && !quoted){cells.push(field.trim());field=''}
     else field+=ch;
   }
   if(quoted)throw Error('Confira as aspas no arquivo.');
   return [...cells,field.trim()];
 }
 const header=fields(lines.shift()||'').map(x=>x.toLowerCase());
 const positions=['ean','produto','quantidade'].map(x=>header.indexOf(x));
 if(positions.includes(-1)||!lines.length)throw Error('Use o modelo CSV e inclua pelo menos um produto.');
 const seen=new Set();
 return lines.map((line,i)=>{
   const cells=fields(line);
   const [ean,name,qty]=positions.map(j=>cells[j]);
   if(!/^\d{13}$/.test(ean)||!name||!/^\d+$/.test(qty)||!Number.isSafeInteger(Number(qty))||seen.has(ean))throw Error('Confira a linha '+(i+2)+': informe EAN de 13 dígitos único, produto e quantidade inteira.');
   seen.add(ean);return [ean,name,Number(qty)];
 });
}
function replaceList(next){
 localStorage.setItem(listKey,JSON.stringify({catalog:next,counts:{}}));
 stop();catalog=next;counts={};render();
 $('result').replaceChildren();$('notice').textContent='';
}
$('upload').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const file=$('file').files[0];if(!file)return;
 try{
   const next=parseList(await file.text());
   if(catalog.length && !confirm('Substituir a lista e as contagens deste aparelho por '+next.length+' produtos?'))return;
   replaceList(next);$('message').textContent='Lista carregada com '+next.length+' produtos.';
 }catch(error){$('message').textContent=error.message}
 finally{$('file').value=''}
};
$('erase').onclick=()=>{
 if(!confirm('Apagar a lista e todas as contagens deste aparelho?'))return;
 try{replaceList([]);$('message').textContent='Lista apagada. Você pode carregar uma nova.'}
 catch{$('message').textContent='Não foi possível salvar a alteração.'}
};
