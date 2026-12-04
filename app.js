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
let lastScan=null;
function filterRows(){
 let visible=0;
 for(const [ean,,expected] of catalog){
   const difference=(counts[ean]??0)-expected;
   const hide=($('filter').value==='missing'&&difference>=0)||($('filter').value==='extra'&&difference<=0);
   inputs.get(ean).closest('article').hidden=hide;
   if(!hide)visible++;
 }
 $('empty').hidden=visible>0;
}
$('filter').onchange=filterRows;
function summary(){
 filterRows();
 $('report').hidden=true;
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
 input.onchange=()=>{if(input.validity.valid && (input.value==='' || Number.isSafeInteger(Number(input.value)))) {if(lastScan?.ean===ean){lastScan=null;$('undo').hidden=true}save(ean,input.value)}else input.value=counts[ean]??''};
 inputs.set(ean,input);$('list').append(row);
}
summary();
}
render();
function feedback(ok,detail,heading,extra=false){
 const title=document.createElement('strong'), info=document.createElement('span');
 const icon=document.createElement('b');icon.setAttribute('aria-hidden','true');icon.textContent=ok?'✓':'✕';
 title.textContent=heading||(ok?'ACHOU O PRODUTO!':'NÃO FAZ PARTE');$('result').classList.toggle('extra',extra);info.textContent=detail;
 $('result').classList.toggle('bad',!ok);$('result').replaceChildren(icon,title,info);
}
function add(raw){
 const ean=String(raw).trim();
 const item=catalog.find(p=>p[0]===ean);
 if(!item){feedback(false,ean);return}
 const quantity=(counts[ean]??0)+1;
 inputs.get(ean).value=quantity;
 lastScan={ean,previous:counts[ean]??''};$('undo').hidden=false;
 save(ean,quantity);
 const remaining=item[2]-quantity;
 const heading=remaining===0?'QUANTIDADE COMPLETA':remaining<0?(-remaining)+(remaining===-1?' UNIDADE A MAIS':' UNIDADES A MAIS'):'ACHOU O PRODUTO!';
 feedback(true,item[1]+' · '+quantity+' de '+item[2]+(remaining>0?' · '+(remaining===1?'Falta ':'Faltam ')+remaining:''),heading,remaining<0);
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
async function cameraFocus(track,manual=false){
 const modes=track?.getCapabilities?.().focusMode||[];
 const mode=manual&&modes.includes('single-shot')?'single-shot':modes.includes('continuous')?'continuous':null;
 if(!mode)return;
 try{
   await track.applyConstraints({advanced:[{focusMode:mode}]});
   if(manual && mode==='single-shot' && modes.includes('continuous')){
     setTimeout(()=>{if(track.readyState==='live')track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{})},1000);
   }
 }catch{}
}
$('video').onclick=()=>cameraFocus(stream?.getVideoTracks()[0],true);
$('scan').onclick=async()=>{
 const token=++session;
 $('scan').disabled=true;$('stop').hidden=false;
 try{
 if(!window.BarcodeDetector || !(await BarcodeDetector.getSupportedFormats()).includes('ean_13'))throw Error('Leitura pela câmera indisponível neste navegador. Use o Chrome no Android, digite o EAN ou conecte um leitor.');
 detector??=new BarcodeDetector({formats:['ean_13']});
 if(!stream){
 const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
 if(token!==session){opened.getTracks().forEach(t=>t.stop());return}
 stream=opened;$('video').srcObject=stream;$('video').hidden=false;await $('video').play();
 await cameraFocus(opened.getVideoTracks()[0]);if(token!==session)return;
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

function replaceList(next){
 localStorage.setItem(listKey,JSON.stringify({catalog:next,counts:{}}));
 stop();lastScan=null;$('undo').hidden=true;$('filter').value='all';catalog=next;counts={};render();
 $('result').replaceChildren();$('notice').textContent='';
}
$('erase').onclick=()=>{
 if(!confirm('Apagar a lista e todas as contagens deste aparelho?'))return;
 try{replaceList([]);$('message').textContent='Lista apagada. Você pode carregar uma nova.'}
 catch{$('message').textContent='Não foi possível salvar a alteração.'}
};

$('undo').onclick=()=>{
 if(!lastScan)return;
 const {ean,previous}=lastScan;lastScan=null;
 inputs.get(ean).value=previous;const saved=save(ean,previous);$('undo').hidden=true;$('result').replaceChildren();
 if(saved)$('notice').textContent='Último bip desfeito · '+catalog.find(p=>p[0]===ean)[1];
};
$('copy').onclick=async()=>{
 const lines=['Conferência · Farmácias São João — Filial 1123'];
 for(const [ean,name,expected] of catalog){
   const found=counts[ean]??0,diff=found-expected;
   if(diff)lines.push(name+' ('+ean+') · '+(diff<0?'Faltam ':'Sobraram ')+Math.abs(diff)+' · '+found+' de '+expected+(counts[ean]===undefined?' · sem contagem':''));
 }
 if(lines.length===1)lines.push(catalog.length?'Sem divergências.':'Lista vazia.');
 const report=lines.join('\n');
 try{await navigator.clipboard.writeText(report);$('message').textContent='Resumo copiado para enviar no WhatsApp.'}
 catch{$('report').value=report;$('report').hidden=false;$('report').select();$('message').textContent='Selecione e copie o resumo.'}
};
