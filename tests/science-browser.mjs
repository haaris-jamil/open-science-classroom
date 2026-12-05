import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.OSC_BASE||'http://127.0.0.1:8000/';
const browser=await chromium.launch();
const page=await browser.newPage({reducedMotion:'reduce'});
await page.route('https://static.cloudflareinsights.com/**',r=>r.abort());
let count=0, failures=[], coverage=new Set();
async function lab(name,fn){
 try{
 await page.goto(base+name+'.html',{waitUntil:'domcontentloaded'});
 await page.locator('.osc-nav').waitFor();
 await fn();coverage.add(name);console.log('SCIENCE PASS',name);
 }catch(e){failures.push(name+': '+e.message);console.error('SCIENCE FAIL',name,e.message)}
}
async function set(values){await page.evaluate(values=>{for(const [id,v] of Object.entries(values)){const e=document.getElementById(id);if(!e)throw Error('Missing '+id);e.value=String(v);if(e.type==='range'&&Math.abs(Number(e.value)-Number(v))>1e-8)throw Error('Input rounded '+id+' '+v+' to '+e.value);e.dispatchEvent(new Event('input',{bubbles:true}));}},values)}
async function read(id='result'){return page.locator('#'+id).textContent()}
async function click(id){await page.locator('#'+id).click()}
function nums(t){return [...t.replace(/([−])/g,'-').replace(/(\d+(?:\.\d+)?)\s*×\s*10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g,(_,a,b)=>String(Number(a)*10**Number([...b].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.includes(c)?'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c):'-').join('')))).matchAll(/[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)].map(m=>Number(m[0]))}
function near(a,b,t=.005,abs=.005){assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(abs,t*Math.abs(b)),a+' expected '+b);count++}
async function val(label,expected,id='result',tol=.005,abs=.005){const t=await read(id),i=t.indexOf(label);assert.ok(i>=0,'Missing '+label+' in '+t);near(nums(t.slice(i+label.length))[0],expected,tol,abs)}
function check(ok,msg){assert.ok(ok,msg);count++}
await lab('ohms-law',async()=>{for(const r of [2,10,30])for(const v of [0,6,12]){await set({r,v});near(nums(await read('meter'))[0],v/r,0,.0051)}});
await lab('potential-divider',async()=>{for(const r1 of [1,10,100])for(const r2 of [1,10,100]){await set({v:6,r1,r2});await val('Vout:',6*r2/(r1+r2));await val('Current:',6/(r1+r2))}});
await lab('resistivity',async()=>{for(const L of [.5,5,10])for(const A of [.1,1,5]){await set({L,A});let t=await read(),rho=nums(t.split('Resistivity:')[1])[0];await val('Resistance:',rho*1e-3*L/A,'result',.005,1e-7)}});
await lab('internal-resistance',async()=>{for(const r of [.1,1,5])for(const R of [.5,5,30]){await set({e:6,r,R});await val('Current:',6/(r+R));await val('Terminal voltage:',6*R/(R+r));await val('Internal drop:',6*r/(R+r))}});
await lab('potentiometer',async()=>{for(const x of [0,25,50,100]){await set({v:8,e:2,x});await val('Wire drop:',8*x/100);await val('Galvanometer:',100*(8*x/100-2))}});
await lab('magnetic-force',async()=>{for(const i of [-5,0,5])for(const a of [0,30,90,180]){await set({b:.5,i,l:.1,a});let F=.5*i*.1*Math.sin(a*Math.PI/180);await val('Wire force:',F);await val('Reaction on magnets:',-F);await val('Balance:',250+1000*F/9.81)}});
await lab('bridge-rectifier',async()=>{for(const p of [0,90,180,270,360]){await set({v:8,r:500,p});let v=8*Math.sin(p*Math.PI/180),out=Math.max(0,Math.abs(v)-1.4);await val('Input:',v);await val('Load:',out);await val('Current:',2*out)}});
await lab('forces',async()=>{for(const mass of [1,5,20])for(const push of [0,25,50]){await set({mass,push,opp:25});await val('Net force:',push-25,'acc');await val('Acceleration:',(push-25)/mass,'acc',.005,.0051)}});
await lab('energy',async()=>{for(const height of [5,20,30])for(const fraction of [0,50,100]){await set({mass:2,height,fraction});await val('Height:',height*(1-fraction/100));await val('Speed:',Math.sqrt(2*9.81*height*fraction/100), 'result',.005,.011);await val('Total energy:',2*9.81*height)}});
await lab('projectile-motion',async()=>{for(const speed of [5,18,25])for(const angle of [5,45,85]){await set({speed,angle});let a=angle*Math.PI/180;await val('Range:',speed**2*Math.sin(2*a)/9.81,'range',.005,.051);await val('Peak:',(speed*Math.sin(a))**2/19.62,'range',.005,.051)}});
await lab('pendulum',async()=>{for(const length of [.25,1,2])for(const gravity of [1,9.8,20]){await set({length,gravity});await val('Period:',2*Math.PI*Math.sqrt(length/gravity),'result',.001,.00051)}});
await lab('doppler',async()=>{for(const u of [-150,0,150])for(const v of [-100,0,100]){await set({f:400,u,v});await val('Left listener:',400*(343+v)/(343+u));await val('Right listener:',400*(343-v)/(343-u))}});
await lab('wave-explorer',async()=>{for(const freq of [.5,1,4])for(const velocity of [1,2,4]){await set({freq,velocity});await val('Wavelength:',velocity/freq,'lambda',.005,.0051)}});
await lab('interference',async()=>{for(const a1 of [0,.5,1])for(const a2 of [0,.5,1])for(const offset of [0,90,180]){await set({a1,a2,offset});await val('Resultant amplitude:',Math.hypot(a1+a2*Math.cos(offset*Math.PI/180),a2*Math.sin(offset*Math.PI/180)),'result',.005,.0051)}});
await lab('standing-waves',async()=>{for(const tension of [.4,1.6,6.4])for(const frequency of [.25,2,12]){await set({tension,frequency});await val('Wave speed:',Math.sqrt(tension/.1),'waveSpeed',.005,.0051);await val('Driving wavelength:',Math.sqrt(tension/.1)/frequency,'result',.005,.0051)}});
await lab('driven-resonance',async()=>{for(const f of [.5,1,2])for(const z of [.05,.15,1]){await set({f,f0:1,z});await val('Relative amplitude:',1/Math.hypot(1-f*f,2*z*f));await val('Phase lag:',Math.atan2(2*z*f,1-f*f)*180/Math.PI)}});
await lab('double-slit',async()=>{for(const d of [.1,.3,1])for(const l of [400,550,700]){await set({d,l,L:1.5});await val('spacing ≈',l*1e-9*1.5/(d*1e-3)*1000)}});
await lab('refraction',async()=>{await set({angle:30,n1:1,n2:1.5});await val('Angle of refraction:',Math.asin(1/3)*180/Math.PI,'result',.005,.051);await set({angle:60,n1:1.5,n2:1});check((await read()).includes('Total internal reflection'),'TIR');await val('Critical angle:',Math.asin(2/3)*180/Math.PI,'result',.005,.051)});
await lab('lenses',async()=>{for(const kind of [1,-1])for(const d of [5,10,20,35]){await set({kind,f:10,d});if(kind===1&&d===10){check((await read()).includes('infinity'),'parallel rays');continue}let f=10*kind,v=f*d/(d-f);await val('Image distance:',v);await val('Magnification:',-v/d);await val('Image height:',-5*v/d)}});
await lab('gas-laws',async()=>{for(const volume of [2,5,10])for(const temp of [200,300,500]){await set({volume,temp});await val('Pressure:',.2*8.314*temp/volume,'result',.005,.051)}});
await lab('nuclear-decay',async()=>{for(const [mode,daughter] of [['alpha','²³⁴₉₀Th'],['minus','¹⁴₇N'],['plus','¹⁸₈O'],['gamma','⁹⁹₄₃Tc']]){await set({mode});await click('run');check((await read()).includes(daughter),'daughter '+mode)}});
await lab('radioactive-decay',async()=>{await set({N:200,half:5});await click('reset');await val('Remaining:',200);await val('Expected:',200);await page.evaluate(()=>{t=5;remaining=life.filter(x=>x>t).length;update()});await val('Expected:',100);await page.evaluate(()=>{t=10;remaining=life.filter(x=>x>t).length;update()});await val('Expected:',50)});
await lab('pet-scanning',async()=>{await click('reset');await page.evaluate(()=>{for(let i=0;i<200;i++)event()});await val('Total coincidences:',200);await val('Displayed lines:',160);check(await page.evaluate(()=>events.every(q=>Math.abs(Math.hypot(q[0],q[1])-165)<1e-8&&Math.abs(Math.hypot(q[2],q[3])-165)<1e-8)),'detector radius')});
await lab('stellar-radius',async()=>{for(const t of [2500,5800,15000])for(const l of [.1,1,100]){await set({t,l});await val('Temperature:',t);await val('Luminosity:',l*3.828e26);await val('Radius:',Math.sqrt(l*3.828e26/(4*Math.PI*5.670374419e-8*t**4)))}});
await lab('hubble-law',async()=>{for(const H of [50,70,90])for(const d of [10,100,300]){await set({H,d,noise:0});await click('measure');await val('Predicted velocity:',H*d);await val('Redshift:',H*d/299792.458,'result',.005,1e-7);await val('Last measurement:',H*d)}});
await lab('line-spectra',async()=>{await click('all');check(await page.locator('#measurements tr').count()===45,'45 transitions');await click('balmer');check(await page.locator('#measurements tr').count()===8,'8 Balmer transitions');let rows=await page.locator('#measurements tr').evaluateAll(rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent)));for(let n=3;n<=10;n++){let row=rows.find(r=>r[0]===n+' → 2');assert.ok(row,'Missing Balmer transition '+n);near(Number(row[2]),1239.841984/(13.6057*(1/4-1/n**2)),.005)}});
await lab('xray',async()=>{for(const mu of [.1,1,5])for(const d of [0,1,5]){await set({mu,d});await val('Transmitted:',100*Math.exp(-mu*d));await val('Attenuated:',100*(1-Math.exp(-mu*d)))}});
await lab('moments',async()=>{await click('reset');await val('Net:',0);await set({p:1});await val('Net:',-60);await set({p:3});await val('Net:',60)});
await browser.close();console.log(JSON.stringify({assertions:count,covered:[...coverage],failures},null,2));if(failures.length)process.exitCode=1;
