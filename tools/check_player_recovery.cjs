// Deterministic adapter regression for a transient provider failure. Live playback has a separate suite.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async()=>{
  const base=process.argv[2], browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    await page.goto(base);
    const result=await page.evaluate(async()=>{
      const {lecturePlayer}=await import('./lecture-player.js');
      const host=document.createElement('div');document.body.append(host);
      let last, position=0;
      window.YT={Player:class {
        constructor(node,options){this.options=options;last=this;this.frame=document.createElement('iframe');node.replaceWith(this.frame);setTimeout(()=>options.events.onReady({target:this}),0);}
        getIframe(){return this.frame;} getCurrentTime(){return position;} getPlayerState(){return 1;}
        seekTo(){} playVideo(){} destroy(){this.frame.remove();}
      }};
      const observations=[],controller=lecturePlayer(host,'QzEXMGvlFf4',0,t=>observations.push(t));
      controller.seek(4380);
      await new Promise(resolve=>setTimeout(resolve,1450));
      last.options.events.onError({data:5});
      const fallback=host.querySelector('a').href;
      host.querySelector('.player-status button').click();
      await new Promise(resolve=>setTimeout(resolve,40));
      const restarted=last.options.playerVars.start;
      position=4380.5;last.options.events.onStateChange();position=122.5;last.options.events.onStateChange();
      last.options.events.onError({data:5});const afterManual=host.querySelector('a').href;
      controller.destroy();host.remove();return {fallback,restarted,afterManual,observations};
    });
    assert.equal(result.restarted,4380);assert(result.fallback.endsWith('?t=4380'));assert(result.afterManual.endsWith('?t=122'));assert(result.observations.includes(122.5));
    const report={kind:'Controlled YouTube adapter failure sequence',base,checkedUTC:new Date().toISOString(),result};
    if(process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2)+'\n');
    console.log(report);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});