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
