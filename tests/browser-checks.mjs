import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base=process.env.OSC_BASE||'http://127.0.0.1:8000/';
const browser=await chromium.launch({headless:true});
const errors=[];let count=0;
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.route('https://static.cloudflareinsights.com/**',route=>route.abort());
 await page.goto(base+'index.html');
 const paths=await page.locator('a.tile').evaluateAll(a=>a.map(x=>x.getAttribute('href')));
 assert.equal(paths.length,43);assert.equal(new Set(paths).size,43);
 for(const path of paths){
   for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
     const context=await browser.newContext({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500,reducedMotion:'reduce'});
     const p=await context.newPage();
     await p.route('https://static.cloudflareinsights.com/**',r=>r.abort());
     p.on('pageerror',e=>errors.push(path+' '+viewport.width+' runtime: '+e.message));
     try{
       await p.goto(base+path,{waitUntil:'domcontentloaded'});
       await p.locator('.osc-nav').waitFor({timeout:5000});
       assert.equal(await p.locator('.osc-reset').count(),1);
       const n=await p.locator('main input[type=range]').count();
       const controls=await p.locator('.osc-exact-row input').count();
       assert.equal(controls,n-(path==='acoustic-impedance.html'?2:0));
       const keys=await p.locator('main input[type=range]').evaluateAll(a=>a.map(x=>x.id));
       for(const id of keys){
         await p.evaluate(id=>{const e=document.getElementById(id);if(!e||e.disabled)return;const original=e.value;for(const value of [e.min,e.max,original]){e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));}},id);
       }
       const edits=p.locator('.osc-exact-row input');
       if(await edits.count()){let e=edits.first();if(await e.isVisible()){await e.fill(await e.getAttribute('min')||'0');await e.press('Tab');}}
       await p.waitForTimeout(100);
       if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+8))errors.push(path+' '+viewport.width+' horizontal overflow');
       const slower=p.locator('button').filter({hasText:/Slower/i}).first();
       if(await slower.count()&&await slower.isEnabled())await slower.click();
       const faster=p.locator('button').filter({hasText:/Faster/i}).first();
       if(await faster.count()&&await faster.isEnabled())await faster.click();
       await p.locator('.osc-reset').click();await p.locator('.osc-nav').waitFor({timeout:5000});
       count++;console.log('PASS',path,viewport.width);
     }catch(e){errors.push(path+' '+viewport.width+' '+e.message)}
     await context.close();
   }
 }
 // Verify physical simulation controls and important numerical readouts in the browser.
 await page.goto(base+'circuit-builder.html');await page.locator('#parallel').click();assert.match(await page.locator('#result').innerText(),/1\.198 A/);
 await page.locator('#example').click();assert.match(await page.locator('#result').innerText(),/0\.599 A/);
 await page.locator('#move').click();let part=page.locator('[data-part="1"]').first(),r=await part.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width/2,r.y+r.height/2+60,{steps:8});await page.mouse.up();assert.match(await page.locator('#result').innerText(),/0\.599 A/);
 await page.goto(base+'induction.html');await page.locator('#restart').click();await page.locator('#slower').click();assert.match(await page.locator('#rateLabel').innerText(),/0\.5/);await page.locator('#freeze').click();let before=await page.locator('#magnet').getAttribute('transform');await page.waitForTimeout(300);assert.equal(await page.locator('#magnet').getAttribute('transform'),before);
 await page.goto(base+'lenses.html');await page.locator('#zoomOut').click();assert.match(await page.locator('#rangeLabel').innerText(),/80/);await page.locator('#zoomIn').click();assert.match(await page.locator('#rangeLabel').innerText(),/40/);
 await page.close();
}catch(e){errors.push('Targeted browser checks: '+e.message)}
finally{await browser.close()}
console.log(JSON.stringify({pageViewportChecks:count,errors},null,2));if(errors.length)process.exitCode=1;
