const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const all = require('../dist/templates.json');
const subset = require('../dist/custom-templates.json');
assert.deepEqual(subset, ['CT40', 'lm20a', 'Soap40EC'].map(name => all.find(t => t.name === name)),
  '请运行 node scripts/custom-templates.cjs 更新自定义模板');

const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    value: '', style: {}, addEventListener(){}, replaceChildren(){}, append(){}, querySelectorAll(){return []}
  });
  return elements.get(id);
}
element('mode').value = 'custom';
let attempts = 0;
const ctx = vm.createContext({
  document: {head: {append(script){script.onerror()}}, getElementById: element, createElement: () => element(Symbol())},
  window: {confirm: () => false}, requestAnimationFrame(){}, queueMicrotask(){},
  fetch: async url => {
    if (url === 'custom-templates.json') {
      attempts++;
      return {ok: attempts > 1, json: async () => subset};
    }
    return {ok: true, json: async () => require('../dist/' + url)};
  }
});
const run = code => vm.runInContext(code, ctx);
for (const name of ['app','custom']) run(fs.readFileSync(__dirname + '/../dist/' + name + '.js','utf8'));
run('setupPinout=()=>{}; modeChange=()=>{}; generateCustom=()=>approveReplacement()');

async function test(){
  await run('ensureChipPage()');
  assert.equal(run('customReady'), false);
  assert.equal(!!element('apply').disabled, false);
  await element('apply').onclick();
  assert.equal(run('customReady'), true);
  assert.equal(attempts, 2);
  assert.equal(run('templates.length'), 3);
  run("current='config.h'");
  element('source').value = '// edited';
  element('source').oninput();
  run('clearOutput()');
  await element('download').onclick();
  assert.match(element('status').textContent, /已取消/);
  assert.equal(run('files[current]'), '// edited');
  assert.equal(run('editedFiles.size'), 1);
  ctx.window.confirm = () => true;
  await element('apply').onclick();
  assert.equal(run('editedFiles.size'), 0);
  console.log('Custom templates, retry and manual edit protection pass');
}
test().catch(error => {console.error(error); process.exitCode = 1});
