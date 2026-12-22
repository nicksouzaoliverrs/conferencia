import {execFileSync} from 'node:child_process';
import {mkdirSync,cpSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
const baseline='2aa4a9a13c51e78482f57049cb98f8c61c63c3cf';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const head=process.env.VERCEL_GIT_COMMIT_SHA || git('rev-parse','HEAD');
let changes=[];
if(head!==baseline){
 try{
   git('merge-base','--is-ancestor',baseline,head);
   changes=git('log','--reverse','--format=%s',baseline+'..'+head).split('\n');
 }catch{
   // A deployment can have a shallow checkout. Read the same history from GitHub.
   for(let page=1;;page++){
     const response=await fetch('https://api.github.com/repos/nicksouzaoliverrs/conferencia/compare/'+baseline+'...'+head+'?per_page=100&page='+page);
     if(!response.ok)throw Error('Histórico indisponível: '+response.status);
     const data=await response.json();
     changes.push(...data.commits.map(item=>item.commit.message.split('\n')[0]));
     if(changes.length>=data.total_commits)break;
     if(!data.commits.length)throw Error('Histórico incompleto');
   }
 }
}
const notes=changes.slice(1);
const version='1.0.'+notes.length;
mkdirSync('public',{recursive:true});
for(const file of readdirSync('.').filter(name=>/\.(html|js|css|png|svg|webmanifest|csv)$/.test(name)))cpSync(file,'public/'+file);
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const entries=notes.map((note,i)=>'<h3>Versão 1.0.'+(i+1)+'</h3><p>'+escape(note)+'</p>').reverse().join('');
const html=readFileSync('index.html','utf8').replace('Versão: 1.0.0','Versão: '+version).replace('<!-- release-notes -->',()=>entries);
writeFileSync('public/index.html',html);
writeFileSync('public/sw.js',readFileSync('sw.js','utf8').replace('conferencia-v7','conferencia-release-'+version));

// Ícones do PWA gerados no build: azul São João + código de barras branco/lima.
import {deflateSync} from 'node:zlib';
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc32=buf=>{let c=0xffffffff;for(const b of buf)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0};
const chunk=(type,data)=>{const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const body=Buffer.concat([Buffer.from(type),data]);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(body));return Buffer.concat([len,body,crc])};
const BLUE=[41,44,150],WHITE=[255,255,255],LIMA=[148,207,26];
const bars=[[156,18,WHITE],[186,10,WHITE],[208,26,WHITE],[246,12,LIMA],[270,18,WHITE],[300,10,WHITE],[322,24,WHITE]];
const brackets=[[104,104,72,18],[104,104,18,72],[336,104,72,18],[390,104,18,72],[104,390,72,18],[104,336,18,72],[336,390,72,18],[390,336,18,72]];
const inRect=(u,v,[x,y,w,h])=>u>=x&&u<x+w&&v>=y&&v<y+h;
function iconPng(size){
  const raw=Buffer.alloc(size*(1+size*3));
  for(let y=0;y<size;y++){
    const v=y*512/size;let o=y*(1+size*3);
    raw[o++]=0;
    for(let x=0;x<size;x++){
      const u=x*512/size;
      let rgb=BLUE;
      if(brackets.some(r=>inRect(u,v,r)))rgb=LIMA;
      for(const [bx,bw,color] of bars)if(u>=bx&&u<bx+bw&&v>=196&&v<316)rgb=color;
      if(u>=206&&u<306&&v>=340&&v<354)rgb=LIMA;
      raw[o++]=rgb[0];raw[o++]=rgb[1];raw[o++]=rgb[2];
    }
  }
  const ihdr=Buffer.alloc(13);
  ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);
  ihdr[8]=8;ihdr[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
writeFileSync('public/icon192.png',iconPng(192));
writeFileSync('public/icon512.png',iconPng(512));
