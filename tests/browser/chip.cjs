const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const dist = path.resolve(__dirname, '../../dist');

(async () => {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    for (const mode of ['file','http','http-missing']) {
      const page = await browser.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      if (mode !== 'file') {
        await page.route('http://localhost/**',route=>{
          const name = path.basename(new URL(route.request().url()).pathname);
          if (mode === 'http-missing' && name.endsWith('.json')) return route.abort();
          return route.fulfill({path:path.join(dist,name)});
        });
      }
      await page.goto(mode === 'file' ? pathToFileURL(path.join(dist,'index.html')).href : 'http://localhost/index.html');
      await page.click('#stepTab-chip');
      await page.waitForFunction(()=>customReady);
      for (const [chip,count] of [['nrf54lm20a',3],['nrf52833',2],['nrf52840',1]]) {
        await page.selectOption('#chip',chip);
        const options = await page.locator('#packageSelect option').evaluateAll(list=>list.map(o=>o.value));
        assert.equal(options.length,count);
        const shortcut = page.locator('#switch52833Package');
        assert.equal(await shortcut.isVisible(),chip === 'nrf52833');
        if (chip === 'nrf52833') {
          assert.match(await shortcut.textContent(), /QFN40 · QDAA/);
          await shortcut.click();
          assert.equal(await page.inputValue('#packageSelect'),'nrf52833_qdaa');
          assert.equal(await page.evaluate(()=>chipPins().length),40);
          assert.match(await page.locator('#chipDiagram svg').getAttribute('aria-label'),/QFN40/);
          await shortcut.click();
          assert.equal(await page.evaluate(()=>chipPins().length),73);
        }
        for (const id of options) {
          await page.selectOption('#packageSelect',id);
          await page.locator('#chipDiagram svg').waitFor({state:'visible'});
        }
      }
      await page.evaluate(()=>Promise.all([loadCadDxfTemplate(),loadPcbFootprints()]));
      assert.equal(await page.locator('script[src^="offline-data.js"]').count(),mode === 'http' ? 0 : 1);
      assert.deepEqual(errors,[]);
      console.log(mode, 'six packages, pin diagrams, CAD and PCB passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
