// Voice reader: turns the open lecture into short passages and speaks them.
// In the app the phone's own speech engine is used through the Android bridge, because WebView has no speechSynthesis.
// In a desktop browser the built-in speechSynthesis is used instead.
const SPOKEN=[[/\blog₁₀\s*/g,'log base 10 of '],[/\blog₂\s*/g,'log base 2 of '],[/([A-Za-z])([₀-₉])/g,(m,a,b)=>a+' '+'₀₁₂₃₄₅₆₇₈₉'.indexOf(b)],[/√/g,'the square root of '],
 [/\bm²/g,'square metres'],[/\bm³/g,'cubic metres'],[/mm²/g,'square millimetres'],[/ft²/g,'square feet'],[/²/g,' squared'],[/\^/g,' to the power of '],
 [/\bdBFS\b/g,'decibels full scale'],[/\bdBTP\b/g,'decibels true peak'],[/\bdBu\b/g,'d B u'],[/\bdBV\b/g,'d B V'],[/\bdBA\b/g,'decibels A'],[/\bdBC\b/g,'decibels C'],[/\bdB\b/g,'decibels'],
 [/\bkHz\b/g,'kilohertz'],[/\bMHz\b/g,'megahertz'],[/\bGHz\b/g,'gigahertz'],[/\bHz\b/g,'hertz'],[/\bkbps\b/g,'kilobits per second'],[/\bMbps\b/g,'megabits per second'],[/\bGbps\b/g,'gigabits per second'],[/\bGB\b/g,'gigabytes'],[/\bMB\b/g,'megabytes'],
 [/\bm\/s\b/g,'metres per second'],[/\bmV\/Pa\b/g,'millivolts per pascal'],[/(\d) ?ms\b/g,'$1 milliseconds'],[/(\d) ?mm\b/g,'$1 millimetres'],[/(\d) ?cm\b/g,'$1 centimetres'],[/(\d) m\b/g,'$1 metres'],[/(\d) s\b/g,'$1 seconds'],[/(\d) W\b/g,'$1 watts'],[/(\d) V\b/g,'$1 volts'],[/(\d) A\b/g,'$1 amps'],[/(\d) ?K\b/g,'$1 kelvin'],
 [/ ?°C\b/g,' degrees Celsius'],[/°/g,' degrees'],[/ ?Ω/g,' ohms'],[/∞/g,'infinity'],[/\bFOH\b/g,'front of house'],[/\bIEMs\b/g,'in-ear monitors'],[/\bIEM\b/g,'in-ear monitor'],[/\bf\/(?=\d)/g,'f '],
 [/(\d|infinity):(\d)(?![\d])/g,'$1 to $2'],[/(\d)\s*–\s*(?=[\d−])/g,'$1 to '],[/(^|[^\w)\s]|\s(?=−\d)|\()−(?=\d)/g,'$1minus '],[/\s*−\s*/g,' minus '],[/(^|\s)\+(?=\d)/g,'$1plus '],[/\s\+\s/g,' plus '],
 [/\s*×\s*/g,' times '],[/\s*÷\s*/g,' divided by '],[/\s*·\s*/g,', '],[/Ø/g,'polarity'],[/±/g,'plus or minus '],[/≈/g,'is about'],[/≥/g,'is at least'],[/≤/g,'is at most'],[/\s=\s/g,' equals '],[/\s*→\s*/g,' to '],[/\s–\s/g,', '],[/\s{2,}/g,' ']];
const speakable=t=>SPOKEN.reduce((s,[a,b])=>s.replace(a,b),t.replace(/\s+/g,' ').trim()).trim();
// Splits at sentence ends, then joins short sentences so that the voice sounds natural.
const passages=t=>{const out=[];let cur='';for(const s of t.match(/[^.!?]+(?:[.!?]+(?!\s|$)[^.!?]*)*[.!?]*["”’)]*\s*/g)||[t]){if(cur&&(cur+s).length>260){out.push(cur.trim());cur=''}cur+=s}if(cur.trim())out.push(cur.trim());return out};
const READ=(()=>{
 const native=()=>window.Android&&Android.speak,RATES=[.75,.9,1,1.15,1.3,1.5,1.75,2];
 let key='',q=[],i=0,on=false,open=false,touched=0,mark=null,run=0,voicesCb=null;
 const words=q=>q.reduce((n,c)=>n+c.t.split(' ').length,0);
 function collect(){const out=[],L=$('#lec');if(!L)return out;let sec='Introduction';
  for(const e of $$('h2,h3,p,li,tr,.eq,.tip,.warn,figcaption,summary',L)){if(e.closest('.toc2')||e.querySelector('.btn'))continue;let t=e.textContent,pre='';
   if(e.tagName==='H2'){t=t.replace(/^\d+\.\d+\s*/,'');sec=t}
   if(e.tagName==='TR'){const T=e.closest('table'),H=$$('th',T).map(x=>x.textContent);if(e.querySelector('th')){t='Table. Columns: '+H.filter(Boolean).join(', ')}else t=$$('td',e).map((d,k)=>{const v=d.textContent.trim();return!v||v==='–'?'':k&&H[k]?H[k]+': '+v:v}).filter(Boolean).join('; ')}
   else if(e.tagName==='LI'&&e.parentNode.tagName==='OL')pre=[...e.parentNode.children].indexOf(e)+1+'. ';
   else if(e.tagName==='SUMMARY')pre='Question. ';else if(e.classList.contains('ans'))pre='Answer. ';else if(e.classList.contains('eq'))pre='Formula. ';else if(e.classList.contains('tip'))pre='Note. ';else if(e.tagName==='FIGCAPTION')pre='Figure. ';
   if(!t.trim())continue;passages(speakable(t)).forEach((p,k)=>out.push({e,sec,t:(k?'':pre)+p+(/[.!?:]["”’)]*$/.test(p)?'':'.')}))}
  return out}
 const say=()=>{on=true;const r=++run;if(native())Android.speak(JSON.stringify(q.slice(i).map(c=>c.t)),i,S.rate,S.voice);
  else if(window.speechSynthesis){speechSynthesis.cancel();const one=()=>{if(r!==run||!on)return;const u=new SpeechSynthesisUtterance(q[i].t);u.lang='en-GB';u.rate=S.rate;const v=speechSynthesis.getVoices().find(v=>v.name===S.voice);if(v)u.voice=v;u.onstart=()=>r===run&&ev('start',i);u.onend=()=>{if(r!==run||!on)return;if(i+1<q.length){i++;one()}else ev('done')};u.onerror=e=>{if(r===run&&e.error!=='canceled'&&e.error!=='interrupted')ev('error')};speechSynthesis.speak(u)};one()}
  else return ev('error');draw()};
 const hush=()=>{on=false;run++;if(native())Android.hush();else if(window.speechSynthesis)speechSynthesis.cancel()};
 const show=()=>{if(mark)mark.classList.remove('say');const c=q[i];if(!c)return;const fresh=mark!==c.e;mark=c.e;mark.classList.add('say');const d=mark.closest('details');if(d)d.open=true;
  if(fresh&&Date.now()-touched>5000){const b=mark.getBoundingClientRect();if(b.top<80||b.bottom>innerHeight-190)mark.scrollIntoView({block:b.height>innerHeight/2?'start':'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}};
 function draw(msg){const z=$('#rd');z.hidden=!open;document.body.classList.toggle('rd',open);if(!open)return;const n=$('#nav').offsetHeight;if(n)z.style.setProperty('--nh',n+'px');const c=q[i]||{sec:''},min=Math.max(1,Math.round(words(q.slice(i))/150/S.rate));
  if(!z.firstChild){z.innerHTML=`<div class="now"><b></b><span></span></div><div class="ctl"><button class="ic" data-a="prev" aria-label="Previous passage">${ic('prev')}</button><button class="ic" data-a="play">${ic('play')}</button><button class="ic" data-a="next" aria-label="Next passage">${ic('next')}</button><select aria-label="Reading speed">${rates()}</select><button class="ic" data-a="close" aria-label="Close voice reader">${ic('close')}</button></div>`;
   z.onclick=e=>{const b=e.target.closest('[data-a]');if(b)act[b.dataset.a]()};$('select',z).onchange=e=>rate(+e.target.value)}
  $('.now b',z).textContent=msg||c.sec;$('.now b',z).style.whiteSpace=msg?'normal':'';$('.now span',z).textContent=msg?'':`${min} min left`;const p=$('[data-a=play]',z);p.innerHTML=ic(on?'pause':'play');p.setAttribute('aria-label',on?'Pause':'Play');$('select',z).value=S.rate}
 const rates=()=>RATES.map(r=>`<option value="${r}" ${r===S.rate?'selected':''}>${r}×</option>`).join('');
 const rate=r=>{S.rate=r;save();if(on)say();else draw()};
 const keep=()=>{if(key){S.listen[key]=i;save()}};
 // Moves by whole paragraph or list item, not by sentence.
 const jump=d=>{let k=i;const e=q[i].e;if(d>0){while(k<q.length&&q[k].e===e)k++;if(k>=q.length)return}else{while(k>0&&q[k-1].e===e)k--;if(k===i&&k>0){const f=q[k-1].e;k--;while(k>0&&q[k-1].e===f)k--}}i=k;keep();touched=0;show();on?say():draw()};
 const act={play(){if(on){hush();keep();draw()}else say()},prev:()=>jump(-1),next:()=>jump(1),close:()=>close()};
 function ev(kind,n){if(kind==='voices')return voicesCb&&voicesCb(n);if(!open){if(kind==='error'&&$('#vm'))$('#vm').textContent=HELP;return}
  if(kind==='start'){if(!on||!q[n])return;i=n;keep();show();draw()}
  else if(kind==='paused'){on=false;run++;draw()}
  else if(kind==='done'){on=false;i=0;keep();if(mark)mark.classList.remove('say');mark=null;draw('Finished. Next, do the practical work and the quiz.')}
  else if(kind==='error'){on=false;run++;draw(HELP)}}
 const HELP='No English voice is available. In phone settings, search for “Text-to-speech”, install Speech Services by Google and download an English voice.';
 function begin(at){q=collect();if(!q.length)return;i=at<q.length?at:0;open=true;touched=0;show();say()}
 function close(){if(open){if(on)hush();keep()}open=false;on=false;if(mark)mark.classList.remove('say');mark=null;q=[];const z=$('#rd');if(z){draw();label()}}
 const label=()=>{const b=$('#ls');if(b)b.innerHTML=ic('ear')+(S.listen[key]?'Continue listening':'Listen to this page')};
 window.ttsEvent=ev;
 for(const t of['touchmove','wheel'])addEventListener(t,()=>touched=Date.now(),{passive:true});
 document.addEventListener('click',e=>{if(!open||e.target.closest('a,button,summary,input,select'))return;const k=q.findIndex(c=>c.e.contains(e.target));if(k<0)return;i=k;touched=0;show();say()});
 return{get rates(){return rates()},button:`<button class="btn w" id="ls" style="margin:1rem 0 .2rem"></button><p class="mu" style="margin:.3rem 0 1rem">While it reads, tap any paragraph to jump there.</p>`,close,collect,
  ready(k){key=k;label();const b=$('#ls');if(b)b.onclick=()=>open?(on?0:say()):begin(S.listen[k]||0)},
  settings(){const v=$('#vo'),m=$('#vm');voicesCb=list=>{if(!$('#vo'))return;v.innerHTML='<option value="">Phone default (English)</option>'+list.map(x=>`<option value="${esc(x.n)}" ${x.n===S.voice?'selected':''}>${esc(x.l)}</option>`).join('')};
   if(native())Android.voices();else if(window.speechSynthesis){const f=()=>voicesCb(speechSynthesis.getVoices().filter(x=>/^en/i.test(x.lang)).map(x=>({n:x.name,l:x.name})));f();speechSynthesis.onvoiceschanged=f}
   v.onchange=()=>{S.voice=v.value;save()};$('#ra').onchange=e=>{S.rate=+e.target.value;save()};
   $('#vt').onclick=()=>{m.textContent='';const t='Set the gain first. Aim for an average of minus 18 decibels full scale, then build the mix around the voice.';if(native())Android.speak(JSON.stringify([t]),0,S.rate,S.voice);else if(window.speechSynthesis){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.rate=S.rate;const x=speechSynthesis.getVoices().find(x=>x.name===S.voice);if(x)u.voice=x;speechSynthesis.speak(u)}else m.textContent=HELP}}}
})();
