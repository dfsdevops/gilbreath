// Run with Playwright and Google Chrome. The default target is the local HTML file.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const target = process.env.GILBREATH_URL || pathToFileURL(path.join(__dirname, '../index.html')).href;

(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1100}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(target);
    const range = async (id, value) => page.locator('#'+id).evaluate((el,v) => {el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},value);
    const finish = async () => range('progress',await page.locator('#progress').getAttribute('max'));
    const status = () => page.locator('#status').innerText();
    const revealed = () => page.locator('#output .playing-card:not(.unrevealed)').count();
    const screenshotDir = process.env.GILBREATH_SCREENSHOTS || path.join(os.tmpdir(),'gilbreath-browser');
    fs.mkdirSync(screenshotDir,{recursive:true});
    assert.match(await status(),/8 \/ 8 pairs/);
    assert.equal(await revealed(),16);
    const checkFlow = async (targetPage = page) => {
      await targetPage.waitForFunction(() => document.querySelectorAll('.flow-arrow').length === +document.getElementById('progress').value);
      await targetPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const result = await targetPage.evaluate(() => {
        const flow = document.getElementById('card-flow').getBoundingClientRect();
        const a = document.getElementById('packet-a').getBoundingClientRect();
        const center = document.getElementById('output').getBoundingClientRect();
        const b = document.getElementById('packet-b').getBoundingClientRect();
        const faults = [];
        if (!(a.right < center.left && center.right < b.left)) faults.push('A / combined / B columns out of order');
        for (const id of ['packet-a','output','packet-b']) {
          const rows = [...document.querySelectorAll('#'+id+' [data-card]')].map(el => el.getBoundingClientRect());
          for (let i=1;i<rows.length;i++) if (rows[i].top<rows[i-1].bottom-1) faults.push(id+' cards are not in a vertical column');
        }
        for (const arrow of document.querySelectorAll('.flow-arrow')) {
          const id = arrow.dataset.flowCard;
          const source = document.querySelector('#packet-'+arrow.dataset.from.toLowerCase()+' [data-card="'+id+'"]');
          const target = document.querySelector('#output [data-card="'+id+'"]');
          if (!source || !target) {faults.push('Arrow lacks a source or destination');continue;}
          const row = target.closest('.destination-row').getBoundingClientRect();
          if (Math.abs(+arrow.dataset.endY-(row.top+row.height/2-flow.top))>1) faults.push('Arrow ends on wrong result row');
          const edge = (target.closest('.group') || document.getElementById('output')).getBoundingClientRect();
          const expectedX = (arrow.dataset.from==='A' ? edge.left-3 : edge.right+3)-flow.left;
          if (Math.abs(+arrow.dataset.endX-expectedX)>1) faults.push('Arrow uses wrong side of result');
          if (!arrow.getAttribute('marker-end')) faults.push('Arrowhead missing');
        }
        return faults;
      });
      assert.deepEqual(result,[]);
    };
    await checkFlow();
    await page.screenshot({path:path.join(screenshotDir,'flow-initial-1440.png'),fullPage:true});
    await page.locator('#repeats').selectOption('12');await finish();

    // Group selection traces exactly its cards, and survives DOM refresh with focus intact.
    await page.locator('[data-group="0"]').click();
    assert.equal(await page.locator('#original .mini-card:not(.dimmed)').count(),2);
    assert.equal(await page.locator('#output .group.active').count(),1);
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.group),'0');
    await checkFlow();
    assert.equal(await page.locator('.flow-arrow.focused').count(),2);
    assert.equal(await page.locator('.flow-arrow:not(.dimmed)').count(),2);
    await page.locator('#clear-focus').click();
    await page.locator('#colors').uncheck();
    assert.equal(await page.locator('.no-colors').count(),1);
    await page.locator('#colors').check();
    await page.locator('#view-sequence').click();
    assert.equal(await page.locator('#output .group').count(),0);
    assert.equal(await revealed(),24);
    await checkFlow();
    await page.locator('#view-groups').click();

    // Even cut with a one-by-one riffle has guaranteed pairs, but offset pairs fail.
    await range('cut',12);
    await page.locator('#strategy').selectOption('alternate');
    await finish();
    assert.match(await status(),/12 \/ 12 pairs/);
    await range('offset',1);
    assert.match(await status(),/0 \/ 11 pairs/);
    assert.equal(await page.locator('#result-line').getAttribute('data-state'),'broken');
    await range('offset',0);
    await page.locator('#reverse').uncheck();
    assert.match(await status(),/0 \/ 12 pairs/);
    await page.locator('#reverse').check();
    assert.match(await status(),/12 \/ 12 pairs/);

    // Scrubbing, stepping, automatic playback, pause, and speed.
    await page.locator('#rewind').click();
    assert.equal(await revealed(),0);
    await checkFlow();assert.equal(await page.locator('.flow-arrow').count(),0);
    await page.locator('#next').click();assert.equal(await revealed(),1);await checkFlow();
    await page.locator('#back').click();assert.equal(await revealed(),0);
    await range('progress',22);
    await page.locator('#speed').selectOption('110');
    await page.locator('#play').click();
    await page.waitForFunction(()=>document.getElementById('progress').value==='24');
    assert.equal(await page.locator('#play').getAttribute('aria-label'),'Replay shuffle');
    await page.locator('#play').click();
    await page.waitForFunction(()=>Number(document.getElementById('progress').value)>0);
    await page.locator('#play').click();
    assert.equal(await page.locator('#play').getAttribute('aria-label'),'Play shuffle');

    // Manual drops preserve the prefix and cannot overdraw an exhausted packet.
    await page.locator('#generalized').click();
    await page.locator('#repeats').selectOption('6');
    await range('cut',12);
    await page.locator('#strategy').selectOption('manual');
    await page.locator('#drop-count').selectOption('2');
    await page.locator('#draw-a').click();
    await page.locator('#draw-b').click();
    assert.match(await status(),/1 \/ 1 groups/);
    assert.deepEqual(await page.locator('#output .playing-card:not(.unrevealed)').evaluateAll(els=>els.map(e=>+e.dataset.card)),[11,10,12,13]);
    await page.locator('#drop-count').selectOption('5');
    await page.locator('#draw-a').click();await page.locator('#draw-a').click();
    assert.equal(await page.locator('#draw-a').isDisabled(),true);
    assert.equal(await revealed(),14);
    await page.locator('#draw-b').click();await page.locator('#draw-b').click();
    assert.equal(await revealed(),24);assert.match(await status(),/6 \/ 6 groups/);
    assert.equal(await page.locator('#draw-b').isDisabled(),true);
    await checkFlow();

    // Red marks all undealt repeats in a forming group, not just available packet tops.
    await page.locator('#rewind').click();
    assert.equal(await page.locator('.is-conflict').count(),0);
    await page.locator('#drop-count').selectOption('1');
    await page.locator('#draw-a').click(); // Original 12: diamonds.
    assert.deepEqual(await page.locator('.is-conflict').evaluateAll(els=>els.map(e=>+e.dataset.card).sort((a,b)=>a-b)),[3,7,15,19,23]);
    assert.equal(await page.locator('.is-conflict.used').count(),0);
    assert.equal(await page.locator('.is-conflict.next').count(),0);
    assert.equal(await page.locator('.conflict-mark').count(),5);
    assert.match(await page.locator('#conflict-note').innerText(),/Group 1 already has ♦/);
    await page.locator('#draw-a').click(); // Clubs joins diamonds.
    assert.equal(await page.locator('.is-conflict').count(),10);
    await page.locator('#draw-b').click(); // Spades joins them.
    assert.equal(await page.locator('.is-conflict').count(),15);
    await page.screenshot({path:path.join(screenshotDir,'conflicts-forming-group.png'),fullPage:true});
    await page.locator('#colors').uncheck();
    assert.equal(await page.locator('.is-conflict').count(),15); // Independent of group palette.
    await page.locator('#colors').check();
    await page.locator('#view-sequence').click();assert.equal(await page.locator('.is-conflict').count(),15);
    await page.locator('#view-groups').click();
    await page.locator('#draw-b').click(); // One of each completes the group.
    assert.equal(await page.locator('.is-conflict').count(),0);
    await page.locator('#back').click();assert.equal(await page.locator('.is-conflict').count(),15);
    await page.locator('#reverse').uncheck();
    assert.equal(await page.locator('#packet-b .next.is-conflict').count(),1); // Unsafe top card can now exist.
    assert.match(await page.locator('#packet-b .next').getAttribute('aria-label'),/would repeat.*available next/);
    await page.locator('#reverse').check();
    await range('offset',1);assert.equal(await page.locator('.is-conflict').count(),10);
    await range('offset',0);await finish();assert.equal(await page.locator('.is-conflict').count(),0);

    // Every supported cycle, all group offsets, and deck sizes render safely.
    for (const k of [3,4,5,6]) {
      await page.locator('#cycle').selectOption(String(k));
      await page.locator('#strategy').selectOption('clumps');
      await finish();
      assert.match(await status(),/6 \/ 6 groups/);
      for (let offset=1;offset<k;offset++) {await range('offset',offset);assert.equal(await page.locator('#output .ungrouped').count(),2);}
      await range('offset',0);
    }
    await page.locator('#repeats').selectOption('12');await finish();
    assert.equal(await revealed(),72);
    assert.match(await status(),/12 \/ 12 groups/);
    await range('cut',1);await finish();assert.match(await status(),/12 \/ 12 groups/);
    await range('cut',71);await finish();assert.match(await status(),/12 \/ 12 groups/);

    // Desktop and narrow layouts: check all content stays within the viewport.
    await page.locator('#cycle').selectOption('4');
    await page.locator('#repeats').selectOption('6');
    await range('cut',11);await finish();
    for (const width of [1440,1024,736,390,360,320]) {
      await page.setViewportSize({width,height:1000});
      await checkFlow();
      const overflow = await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
      assert.ok(overflow.scroll<=overflow.client,`Page overflow at ${width}px: ${JSON.stringify(overflow)}`);
      await page.screenshot({path:path.join(screenshotDir,`generalized-${width}.png`),fullPage:true});
    }
    await page.setViewportSize({width:1440,height:1100});
    await page.locator('#classic').click();await finish();
    await page.screenshot({path:path.join(screenshotDir,'classic-1440.png'),fullPage:true});

    // Coarse-pointer mobile, including the largest pattern at 320px.
    const mobile = await browser.newPage({viewport:{width:320,height:850},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
    mobile.on('pageerror',e=>errors.push(e.message));
    await mobile.goto(target);
    await mobile.locator('#generalized').click();
    await mobile.locator('#toggle-controls').click();
    assert.equal(await mobile.locator('#toggle-controls').getAttribute('aria-expanded'),'true');
    await mobile.locator('#cycle').selectOption('6');
    await mobile.locator('#toggle-controls').click();
    assert.equal(await mobile.locator('#shuffle-controls').isVisible(),false);
    await mobile.locator('#progress').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input',{bubbles:true}));});
    await checkFlow(mobile);
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'Touch layout overflows at 320px');
    await mobile.screenshot({path:path.join(screenshotDir,'touch-320.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('Passed browser checks: live red conflict highlights, three vertical columns, exact source/destination arrows, grouping, provenance, manual drops, reversals, offsets, playback, every cycle, desktop/mobile layout, and zero runtime errors.');
    console.log('Screenshots: '+screenshotDir);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
