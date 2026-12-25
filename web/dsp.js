// Signal generation and processing. Pure functions, no DOM, so they can be tested in Node.
const DSP=(()=>{
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const db=x=>20*Math.log10(Math.max(x,1e-9)),lin=d=>Math.pow(10,d/20);
const rms=b=>{let s=0;for(let i=0;i<b.length;i++)s+=b[i]*b[i];return Math.sqrt(s/b.length)};
const peak=b=>{let p=0;for(let i=0;i<b.length;i++){const a=Math.abs(b[i]);if(a>p)p=a}return p};
const norm=(b,target)=>{const g=lin(target)/(rms(b)||1);for(let i=0;i<b.length;i++)b[i]*=g;const p=peak(b);if(p>.95)for(let i=0;i<b.length;i++)b[i]*=.95/p;return b};
const white=(n,seed=1)=>{const r=rng(seed),b=new Float32Array(n);for(let i=0;i<n;i++)b[i]=r()*2-1;return b};
const pink=(n,seed=2)=>{const w=white(n,seed),b=new Float32Array(n);let a=0,c=0,d=0,e=0,f=0,g=0,h=0;for(let i=0;i<n;i++){const x=w[i];a=.99886*a+x*.0555179;c=.99332*c+x*.0750759;d=.969*d+x*.153852;e=.8665*e+x*.3104856;f=.55*f+x*.5329522;g=-.7616*g-x*.016898;b[i]=(a+c+d+e+f+g+h+x*.5362)*.11;h=x*.115926}return b};
// band-pass resonator
const bp=(sr,f,q)=>{const w=2*Math.PI*f/sr,al=Math.sin(w)/(2*q),a0=1+al,b0=al/a0,a1=-2*Math.cos(w)/a0,a2=(1-al)/a0;let x1=0,x2=0,y1=0,y2=0;return x=>{const y=b0*(x-x2)-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y}};
// Four seconds of speech-like sound: vowels, consonant noise, loud and quiet syllables.
const voice=sr=>{const n=sr*4,b=new Float32Array(n),r=rng(7),V=[[730,1090,2440],[530,1840,2480],[300,870,2240],[270,2290,3010],[570,840,2410]],syl=n/14|0,lev=[.9,.5,.7,.25,0,1,.6,.35,.8,0,.2,.45,1,0];
 for(let s=0;s<14;s++){if(!lev[s])continue;const v=V[(s*3)%5],f=v.map((x,i)=>bp(sr,x,[6,9,11][i])),lo=bp(sr,180,1.2),hs=bp(sr,6500,1.5),cons=s%3===0;let ph=0;
  for(let i=0;i<syl;i++){const t=i/syl,f0=135*(1+.12*Math.sin(s*1.7)-.12*t+.01*Math.sin(i/sr*2*Math.PI*5));ph+=f0/sr;if(ph>=1)ph-=1;const g=(ph<.4?Math.sin(Math.PI*ph/.4):0)-.25+(r()-.5)*.03;
   const e=Math.min(1,Math.max(0,(t-.12)/.1))*Math.min(1,(1-t)/.25);let x=(lo(g)*.6+f[0](g)*1.4+f[1](g)*.9+f[2](g)*.6)*e;
   if(cons)x+=hs(r()*2-1)*.55*Math.max(0,1-Math.abs(t-.08)/.08);else if(t<.03)x+=(r()-.5)*.25*(1-t/.03);b[s*syl+i]=x*lev[s]}}
 return norm(b,-20)};
// Four seconds at 120 BPM: kick, snare, hat, bass and chord.
const band=sr=>{const n=sr*4,b=new Float32Array(n),r=rng(5),st=sr/4|0;const add=(at,len,fn)=>{for(let i=0;i<len&&at+i<n;i++)b[at+i]+=fn(i/sr)};
 for(let s=0;s<16;s++){const at=s*st;if(s%4===0||s===10)add(at,sr*.3|0,t=>Math.sin(2*Math.PI*(55*t+4.5*(1-Math.exp(-t*30))))*Math.exp(-t*11)*.9+(r()-.5)*Math.exp(-t*300)*.6);
  if(s%4===2){const f=bp(sr,3200,.7);add(at,sr*.2|0,t=>(f(r()*2-1)*1.3+Math.sin(2*Math.PI*195*t)*.5)*Math.exp(-t*18))}
  {const f=bp(sr,9500,1);add(at,sr*.07|0,t=>f(r()*2-1)*Math.exp(-t*60)*.5)}
  const root=[55,55,73.42,61.74][s>>2];add(at,st,t=>{const e=Math.min(1,t*200)*Math.exp(-t*4);return(Math.sin(2*Math.PI*root*t)+.45*Math.sin(4*Math.PI*root*t)+.25*Math.sin(6*Math.PI*root*t)+.1*Math.sin(16*Math.PI*root*t))*e*.42})}
 [[220,261.6,329.6],[220,261.6,329.6],[220,293.7,370],[246.9,293.7,370]].forEach((c,k)=>add(k*sr,sr,t=>{const e=Math.min(1,t*20)*Math.min(1,(1-t)*20)*.075;let x=0;for(const f of c)for(let h=1;h<7;h++)x+=Math.sin(2*Math.PI*f*h*t)/h;return x*e}));
 return norm(b,-18)};
// Compressor / gate. Returns processed audio and gain reduction in dB (one value per 64 samples).
const dynamics=(b,sr,p)=>{const o=new Float32Array(b.length),gr=[],ca=Math.exp(-1/(sr*p.attack/1000)),cr=Math.exp(-1/(sr*p.release/1000)),mk=lin(p.makeup||0),mix=p.mix==null?1:p.mix,det=Math.exp(-1/(sr*.004));let g=p.gate?-(p.range||0):0,env=0,hold=0;
 for(let i=0;i<b.length;i++){const a=Math.abs(b[i]);env=a>env?a:env*det;const L=db(env);let t;
  if(p.gate){if(L>p.threshold){t=0;hold=sr*.03}else if(hold-->0)t=0;else t=-p.range;g=t>g?t+(g-t)*ca:t+(g-t)*cr}
  else{const ov=L-p.threshold,k=p.knee||6;t=ov<=-k/2?0:ov>=k/2?-ov*(1-1/p.ratio):-(1-1/p.ratio)*(ov+k/2)**2/(2*k);g=t<g?t+(g-t)*ca:t+(g-t)*cr}
  if(i%64===0)gr.push(-g);o[i]=(b[i]*lin(g)*mix+b[i]*(1-mix))*mk}
 return{out:o,gr}};
const calc={wavelength:f=>343/f,delayMs:m=>m/343*1000,spl:(l,d1,d2)=>l-20*Math.log10(d2/d1),exposureH:l=>8/Math.pow(2,(l-85)/3),rt60:(v,a)=>.161*v/a,mode:(d,n)=>n*343/(2*d),beat:bpm=>60000/bpm,streamGB:(kbps,h)=>kbps*3600*h/8e6,trackGB:(tr,h,sr=48000,bits=24)=>tr*h*3600*sr*bits/8/1e9};
return{rng,db,lin,rms,peak,norm,white,pink,voice,band,dynamics,calc}})();
if(typeof module!=='undefined')module.exports=DSP;
