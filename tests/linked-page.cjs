'use strict';
const assert=require('node:assert/strict');
const pw=require('playwright-core');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
for(const engine of ['chromium','firefox','webkit']){
 const b=await pw[engine].launch();
 try{
  const p=await b.newPage();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const file=process.argv[2]||pathToFileURL(path.resolve('_site/linked.html')).href;
  await p.goto(file);
  await p.waitForFunction(()=>[...document.querySelectorAll('chartur-chart')].every(c=>c.error||c.report));
  const faults=await p.evaluate(()=>[...document.querySelectorAll('chartur-chart')].map(c=>c.error?.message));
  assert(faults.every(e=>!e),faults.join(','));
  const cursors=p.locator('[data-chartur-cursor]');
  const cards=p.locator('[data-chartur-callout]');
  assert.equal(await cursors.count(),2);
  for(const w of [320,390,850,860,1280]){
   await p.setViewportSize({width:w,height:900});
   await p.waitForTimeout(230);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout '+w);
   for(const i of [0,1]){
    const cursor=cursors.nth(i);
    await cursor.press('Home');
    await cursor.press('ArrowDown');
    const words=await cards.allInnerTexts();
    assert.equal(words.length,2);
    assert(words.every(s=>s.includes('Harbor')),words.join(','));
    assert(words[0].includes('442.615')&&words[1].includes('19.782'),words.join(','));
    assert(await cards.first().isVisible() && await cards.last().isVisible());
    if(i===0&&engine==='chromium'&&process.env.PREVIEW)await p.screenshot({path:process.env.PREVIEW+w+'.png',fullPage:true});
    await cursor.press('Escape');
    assert(await cards.first().isHidden()&&await cards.last().isHidden());
   }
  }
  assert.deepEqual(errors,[]);
  console.log(engine,'linked Harbor values, focus and dismiss passed at five sizes');
 }finally{await b.close()}
}
})().catch(err=>{console.error(err.message);process.exitCode=1});
