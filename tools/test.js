// Checks the maths and the audio processing. Usage: node tools/test.js
const D=require('../web/dsp.js'),A=require('assert'),near=(a,b,t,m)=>A(Math.abs(a-b)<=t,`${m}: ${a} vs ${b}`),sr=48000,c=D.calc;
near(c.delayMs(2),5.83,.01,'delay');near(c.wavelength(100),3.43,.001,'wl');near(c.spl(95,1,8),76.94,.01,'spl');near(c.exposureH(94),1,.001,'exp');near(c.trackGB(32,1),16.59,.01,'gb');near(c.mode(7,1),24.5,.01,'mode');near(c.beat(120),500,0,'beat');near(c.streamGB(16000,1),7.2,.01,'rec');
for(const k of['voice','band']){const b=D[k](sr);A(b.length===sr*4&&b.every(Number.isFinite),k);A(D.peak(b)<=.96&&D.db(D.rms(b))>-30,k+' level');console.log(k,'rms',D.db(D.rms(b)).toFixed(1),'peak',D.db(D.peak(b)).toFixed(1))}
// steady tone 8 dB over threshold at 4:1 -> 6 dB reduction
const s=new Float32Array(sr).map((_,i)=>D.lin(-12)*Math.sin(2*Math.PI*1000*i/sr)),r=D.dynamics(s,sr,{threshold:-20,ratio:4,attack:5,release:200,knee:.01});near(r.gr[r.gr.length-1],6,.4,'compressor');
const q=s.map(x=>x*D.lin(-40)),g=D.dynamics(q,sr,{gate:true,threshold:-30,range:20,attack:1,release:50});near(g.gr[g.gr.length-1],20,.3,'gate shut');near(D.dynamics(s,sr,{gate:true,threshold:-30,range:20,attack:1,release:50}).gr.pop(),0,.3,'gate open');
const pk=D.pink(sr*4);const e=(f)=>{let a=0,b=0;for(let i=0;i<sr*4;i++){a+=pk[i]*Math.cos(2*Math.PI*f*i/sr);b+=pk[i]*Math.sin(2*Math.PI*f*i/sr)}return a*a+b*b};const av=f=>{let t=0;for(let k=0;k<40;k++)t+=e(f*(.9+k*.005));return 10*Math.log10(t)};near(av(200)-av(3200),12,3.5,'pink slope over 4 octaves');console.log('all maths and DSP checks passed');
