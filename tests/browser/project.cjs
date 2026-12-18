const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

(async () => {
  const browser = await chromium.launch({channel:'msedge', headless:true});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    page.on('pageerror',error=>console.error(error.message));
    page.on('dialog',dialog=>dialog.accept());
    const status = () => page.textContent('#status');
    async function save() {
      const download = page.waitForEvent('download');
      await page.click('#saveProject');
      console.log(await status());
      return JSON.parse(await fs.readFile(await (await download).path(),'utf8'));
    }
    async function open(data) {
      await page.setInputFiles('#projectFile',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
      await page.waitForFunction(()=>/工程已恢复|工程操作失败/.test(document.querySelector('#status').textContent));
      console.log(await status());
    }
    await page.goto('http://127.0.0.1:18765/');
    await page.waitForFunction(()=>customReady);
    for (const width of [390, 850, 1280]) {
      await page.setViewportSize({width,height:900});
      assert.ok(await page.evaluate(()=>{
        const rect = id => document.querySelector(id).getBoundingClientRect();
        const actions = rect('.project-tools'), nav = rect('#stepNav');
        return actions.right <= innerWidth && (nav.top >= actions.bottom || nav.right <= actions.left);
      }), 'header at ' + width);
    }
    await page.fill('#customName','TestBoard');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('zorokb.project.v1'))?.settings.customName === 'TestBoard');
    await page.click('#stepTab-chip');
    await page.selectOption('#chip','nrf52833');
    await page.selectOption('#packageSelect','nrf52833_qdaa');
    await page.click('.function-overview-auto');
    await page.click('#stepTab-download');
    await page.click('#apply');
    console.log(await status());
    await page.fill('#source','// manual change');
    const first = await save();
    assert.ok(first.output.edits.length);
    await page.click('#stepTab-chip');
    await page.selectOption('#chip','nrf52840');
    await open(first);
    assert.deepEqual(await save(),first);
    await page.reload();
    await page.click('#restoreDraft');
    await page.waitForFunction(()=>document.querySelector('#draftNotice').hidden);
    assert.deepEqual(await save(),first);
    const broken = structuredClone(first);
    broken.pins.row_0 = '999';
    await open(broken);
    assert.match(await status(),/失败/);
    assert.deepEqual(await save(),first);
    await page.click('#layoutDemoEncoder');
    await page.waitForFunction(()=>layoutKeys.some(isRotaryEncoder));
    const rotary = await save();
    await open(rotary);
    assert.deepEqual(await save(),rotary);
    await page.click('#stepTab-chip');
    await page.selectOption('#chip','nrf54lm20a');
    await page.selectOption('#scan','hc595');
    await page.selectOption('#rgbEnabled','on');
    await page.click('#pinoutTab-hardware');
    await page.click('.matrix-mapping-auto');
    await page.click('#pinoutTab-chip');
    await page.click('.function-overview-auto');
    await page.click('#stepTab-download');
    await page.click('#apply');
    console.log(await status());
    const rgb = await save();
    assert.ok(Object.keys(rgb.hcOutputs).length && rgb.settings.rgbData);
    assert.ok(rgb.output.fresh);
    await open(rgb);
    assert.deepEqual(await save(),rgb);
    await page.click('#stepTab-chip');
    await page.selectOption('#keyboardType','ec');
    await page.click('#pinoutTab-hardware');
    await page.click('.matrix-mapping-auto');
    const ec = await save();
    assert.equal(Object.keys(ec.muxChannels).length,Number(ec.settings.cols));
    await open(ec);
    assert.deepEqual(await save(),ec);
    console.log('Project round trip passed');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
