// Turns content/*.txt into web/data.js and checks it. Usage: node tools/build.js
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..'),rd=f=>fs.readFileSync(path.join(R,'content',f),'utf8');
const err=[],MIN_WORDS=2000;
// Counts lecture words only: introduction, prose, lists, tables and questions. Quizzes, practicals and figures are left out.
const strs=x=>typeof x==='string'?[x]:Array.isArray(x)?x.flatMap(strs):[];
const count=w=>[w.intro,...w.sec.flatMap(s=>[s.h,...s.b.filter(b=>b[0]!=='fig'&&b[0]!=='tool').flatMap(b=>strs(b.slice(1)))])].join(' ').replace(/[*`=]/g,' ').split(/\s+/).filter(x=>/[\p{L}\p{N}]/u.test(x)).length;
function parse(txt,src){
  const out=[];let w=null,mode='',q=null,sec=null;
  for(const raw of txt.split('\n')){const l=raw.trimEnd();if(!l)continue;let m;
    if(m=l.match(/^=== (\S+) \| (.+)$/)){w={id:m[1],t:m[2],obj:[],sec:[],prac:[],mis:[],quiz:[]};out.push(w);mode='';sec=null;continue}
    if(m=l.match(/^obj: (.+)/)){w.obj=m[1].split(/;\s*/);continue}
    if(m=l.match(/^intro: (.+)/)){w.intro=m[1];continue}
    if(m=l.match(/^## (.+)/)){const h=m[1];mode=h==='Practical'?'p':h==='Quiz'?'q':h==='Common mistakes'?'m':'';if(!mode){sec={h,b:[]};w.sec.push(sec)}continue}
    if(m=l.match(/^Q: (.+)/)){q={q:m[1],o:[],a:-1,e:''};w.quiz.push(q);mode='q';continue}
    if(mode==='q'){if(m=l.match(/^([*-]) (.+)/)){if(m[1]==='*'){if(q.a>=0)err.push(src+w.id+' two answers: '+q.q);q.a=q.o.length}q.o.push(m[2])}else if(l.startsWith('= '))q.e=l.slice(2);else err.push(src+w.id+' stray quiz line: '+l);continue}
    if(mode==='p'){if(!l.startsWith('[] '))err.push(src+w.id+' practical: '+l);w.prac.push(l.slice(3));continue}
    if(mode==='m'){w.mis.push(l.slice(2));continue}
    if(!sec){sec={h:'',b:[]};w.sec.push(sec)}
    const b=sec.b,last=b[b.length-1],add=(k,v)=>last&&last[0]===k?last[1].push(v):b.push([k,[v]]);
    if(l.startsWith('### '))b.push(['h',l.slice(4)]);
    else if(l.startsWith('@eq '))b.push(['eq',l.slice(4)]);
    else if(l.startsWith('SQ: '))b.push(['sq',l.slice(4),'']);
    else if(l.startsWith('SA: ')){if(!last||last[0]!=='sq'||last[2])err.push(src+w.id+' answer without question');else last[2]=l.slice(4)}
    else if(l.startsWith('- '))add('ul',l.slice(2));
    else if(m=l.match(/^\d+\. (.+)/))add('ol',m[1]);
    else if(l.startsWith('|'))add('tb',l.replace(/^\||\|$/g,'').split('|'));
    else if(l.startsWith('> '))b.push(['tip',l.slice(2)]);
    else if(l.startsWith('! '))b.push(['warn',l.slice(2)]);
    else if(m=l.match(/^@fig (\w+)/))b.push(['fig',m[1]]);
    else if(m=l.match(/^@tool (\w+) \| (.+)/))b.push(['tool',m[1],m[2]]);
    else b.push(['p',l]);
  }
  for(const x of out){for(const q of x.quiz)if(q.a<0||q.o.length!==4&&q.o.length!==3||!q.e||new Set(q.o).size!==q.o.length)err.push(src+x.id+' bad question: '+q.q);
    for(const s of x.sec)for(const b of s.b)if(b[0]==='tb'){const n=b[1][0].length;b[1].forEach(r=>{if(r.length!==n)err.push(src+x.id+' table: '+r.join('|'))})}}
  return out}
const D=JSON.parse(rd('course.json'));
D.weeks=[1,2,3,4,5,6,7,8].flatMap(p=>parse(rd('p'+p+'.txt'),'w').map(w=>({...w,id:+w.id,phase:p})));
D.handbook=parse(rd('handbook.txt'),'hb ');D.faults=parse(rd('faults.txt'),'fault ');
D.glossary=rd('glossary.txt').trim().split('\n').map(l=>{const a=l.split('|');if(a.length!==3)err.push('glossary '+l);return[a[0],a[1],+a[2]]});
if(D.weeks.length!==32||D.weeks.some((w,i)=>w.id!==i+1||w.phase!==Math.floor(i/4)+1))err.push('weeks out of order');
D.weeks.forEach(w=>{w.words=count(w);if(!(w.words>MIN_WORDS))err.push('week '+w.id+' lecture has only '+w.words+' words');if(!w.intro)err.push('week '+w.id+' has no introduction');
  if(new Set(w.sec.map(s=>s.h)).size!==w.sec.length)err.push('week '+w.id+' repeats a heading');
  for(const h of['Key points','Short-answer questions','Further reading'])if(!w.sec.some(s=>s.h===h))err.push('week '+w.id+' lacks '+h);
  if(!w.sec.some(s=>s.h.startsWith('Case study'))||!w.sec.some(s=>s.h.startsWith('Guided laboratory')))err.push('week '+w.id+' lacks a case study or laboratory');
  w.sec.forEach(s=>s.b.forEach(b=>{if(b[0]==='sq'&&!b[2])err.push('week '+w.id+' unanswered: '+b[1])}));
  if(w.quiz.length!==5||w.prac.length<4||!w.obj.length)err.push('week '+w.id+' incomplete')});
const js=fs.readFileSync(path.join(R,'web/figures.js'),'utf8');
const figs=new Set(),tools=new Set();[...D.weeks,...D.handbook].forEach(w=>w.sec.forEach(s=>s.b.forEach(b=>{if(b[0]==='fig')figs.add(b[1]);if(b[0]==='tool')tools.add(b[1])})));
figs.forEach(f=>{if(!new RegExp('^FIG\\.'+f+'=','m').test(js))err.push('missing figure '+f)});
fs.writeFileSync(path.join(R,'web/data.js'),'const D='+JSON.stringify(D)+';\n');
console.log('Lecture words: '+D.weeks.reduce((n,w)=>n+w.words,0)+' in total, '+Math.min(...D.weeks.map(w=>w.words))+' in the shortest week');
console.log(D.weeks.length+' weeks,',D.weeks.reduce((n,w)=>n+w.quiz.length,0)+' quiz questions,',D.faults.length+' fault scenarios,',D.glossary.length+' terms,',figs.size+' figures; tools:',[...tools].join(' '));
if(err.length){console.error(err.join('\n'));process.exit(1)}
