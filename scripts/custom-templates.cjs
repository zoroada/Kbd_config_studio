const fs = require('node:fs');
const path = require('node:path');
const all = require('../dist/templates.json');
const names = ['CT40', 'lm20a', 'Soap40EC'];
const subset = names.map(name => {
  const template = all.find(item => item.name === name);
  if (!template) throw Error('缺少模板 ' + name);
  return template;
});
fs.writeFileSync(path.join(__dirname, '../dist/custom-templates.json'), JSON.stringify(subset));
require('./offline-data.cjs');
