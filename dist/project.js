// Project data is independent of the firmware ZIP. Only restore known form controls.
(() => {
  const draftKey = 'zorokb.project.v1';
  const fields = [
    'customName','customPid','rows','cols','keyboardType','scan','polarity',
    'customLayers','macroCount','comboCount','tapDanceCount','ecGain',
    'rgbEnabled','rgbType','rgbCount','rgbMos','rgbBrightness','rgbStartup',
    'chip','packageSelect','lfclock','battery','statusPin','rgbData','rgbPower'
  ];
  let pending = false, baseline, timer, restoring = false, changed = false;

  function capture() {
    dimensions();
    return {
      format: 'ZoroKB', version: 1,
      settings: Object.fromEntries(fields.map(id => [id, $(id).value])),
      pins: Object.fromEntries(selectedPins()), muxChannels, hcOutputs,
      keys: layoutKeys, labels: layoutLabels, origin: layoutOrigin, uidByName,
      output: {base, files, current, edits: [...editedFiles], fresh: !!customSnapshot && customSnapshot === customState()}
    };
  }

  function check(condition, reason = '工程数据格式不正确') {
    if (!condition) throw Error(reason);
  }

  function validate(data) {
    check(data?.format === 'ZoroKB' && data.version === 1, '请选择版本 1 的 ZoroKB 工程文件');
    const {settings, keys, labels, output} = data;
    for (const id of fields) check(typeof settings[id] === 'string');
    check(['default','custom','import'].includes(data.origin));
    check(Array.isArray(keys) && keys.length <= 2048);
    const ids = new Set();
    for (const key of keys) {
      check(/^(key|encoder)\d{1,9}$/.test(key.id) && !ids.has(key.id));
      ids.add(key.id);
      check(Number.isInteger(key.row) && Number.isInteger(key.col));
      validateKeyGeometry(key);
      for (const entry of key.encoderEntries || []) validateKeyGeometry({...key,...entry});
      const pos = explicitSplitPosition(key);
      if (pos) check(pos.group >= 0 && pos.group < 512 && pos.variant >= 0 && pos.variant < 512);
    }
    check(labels === null || (Array.isArray(labels) && labels.length <= 512 &&
      labels.every(group => Array.isArray(group) && group.every(item => typeof item === 'string'))));
    for (const mapping of [data.muxChannels, data.hcOutputs]) {
      for (const [col, value] of Object.entries(mapping)) {
        check(/^\d+$/.test(col) && +col < 32 && Number.isInteger(value) && value >= 0 && value < 32);
      }
    }
    for (const [name,uid] of Object.entries(data.uidByName)) {
      check(/^[a-z0-9]+$/i.test(name) && /^0x[\da-f]{2}(, 0x[\da-f]{2}){7}$/.test(uid));
    }
    check(typeof output.base === 'string' && /^[a-z0-9]*$/i.test(output.base));
    check(typeof output.fresh === 'boolean' && typeof output.current === 'string');
    check(output.files && !Array.isArray(output.files) && typeof output.files === 'object');
    check(!output.fresh || Object.hasOwn(output.files, 'keyboard/' + output.base + '/config.h'));
    check(Number.isInteger(+settings.rows) && +settings.rows >= 1 && +settings.rows <= 16 &&
      Number.isInteger(+settings.cols) && +settings.cols >= 1 && +settings.cols <= 32, '矩阵尺寸无效');
    for (const [path,content] of Object.entries(output.files)) {
      check(/^(keyboard|boards\/zorokb)\/[a-zA-Z0-9]+\/[\w-][\w.-]*$/.test(path) &&
        path.split('/').at(-2) === output.base && typeof content === 'string', '工程中的输出文件路径或内容无效');
    }
    check(Array.isArray(output.edits) && output.edits.every(path => Object.hasOwn(output.files,path)));
    check(!output.current || Object.hasOwn(output.files,output.current));
  }

  function assign(control, value) {
    control.value = value;
    check(control.value === value, '无法恢复设置 ' + control.id);
  }

  function applyProject(data) {
    const {settings, output} = data;
    resetLayoutState();
    layoutKeys = data.keys;
    layoutLabels = data.labels;
    layoutOrigin = data.origin;
    layoutIdCounter = Math.max(0,...layoutKeys.map(k => Number(k.id.replace(/^\D+/,'')) + 1));
    muxChannels = data.muxChannels;
    hcOutputs = data.hcOutputs;
    uidByName = Object.assign(Object.create(null), data.uidByName);
    activeMatrixColumn = 0;
    editedFiles.clear();
    // The chip rebuilds package options, then the package rebuilds GPIO options.
    for (const id of fields) {
      assign($(id), settings[id]);
      if (id === 'chip') {
        layoutDimensions = dimensions().join(',');
        syncLayout();
        $('chip').onchange();
      }
      if (id === 'packageSelect') $('packageSelect').onchange();
    }
    const controls = [...$('customPins').querySelectorAll('select')];
    check(controls.length === Object.keys(data.pins).length, '矩阵引脚数量不匹配');
    for (const control of controls) assign(control, data.pins[control.id]);
    $('rgbEnabled').onchange();
    files = output.files;
    base = output.base;
    current = '';
    if (Object.keys(files).length) {
      renderFiles();
      if (output.current) show(output.current);
      for (const path of output.edits) editedFiles.add(path);
    }
    customSnapshot = output.fresh ? customState() : '';
  }

  async function ready() {
    if (!customReady) await ensureChipPage();
    check(customReady, '芯片或模板尚未加载完成，请重试');
  }

  async function open(text) {
    const data = JSON.parse(text);
    validate(data);
    await ready();
    if (!window.confirm('打开工程会替换当前配置和文件，并清空撤销记录。继续吗？')) return;
    const previous = structuredClone(capture());
    const history = {undo:layoutHistory, redo:layoutRedoHistory};
    restoring = true;
    try {
      applyProject(data);
    } catch (error) {
      applyProject(previous);
      layoutHistory = history.undo;
      layoutRedoHistory = history.redo;
      throw error;
    } finally {
      restoring = false;
    }
    $('kle').value = '';
    setLayoutSubpage('editor');
    showWizardPage('matrix');
    pending = false;
    $('draftNotice').hidden = true;
    message('工程已恢复。请检查配置后再导出固件。');
    baseline = undefined;
    changed = true;
    flush();
  }

  function flush() {
    if (!changed || pending || restoring || !customReady || layoutPointer) return;
    let text;
    try { text = JSON.stringify(capture()); } catch { return; }
    changed = false;
    if (text === baseline) return;
    try {
      localStorage.setItem(draftKey,text);
      baseline = text;
      $('saveProject').title = '本地草稿已保存 · 点击下载工程文件';
    } catch {
      changed = true;
      message('浏览器无法保存草稿，请点击「保存工程」下载备份。',true);
    }
  }

  function schedule(event) {
    if (restoring) return;
    if (event?.target.closest?.('#draftNotice, header, #projectFile, .layout-subnav')) return;
    if (event?.type === 'pointerup' && !layoutPointer) return;
    if (event?.type === 'keyup' && !['Delete','Backspace','z','y'].includes(event.key)) return;
    changed = true;
    if (pending) return;
    clearTimeout(timer);
    timer = setTimeout(flush,600);
  }

  const report = error => message('工程操作失败：' + error.message,true);
  $('saveProject').onclick = async () => {
    try {
      await ready();
      const data = capture();
      validate(data);
      const filename = data.settings.customName.replace(/[^a-z0-9_-]/gi,'') || 'Keyboard';
      downloadBlob(new Blob([JSON.stringify(data)],{type:'application/json'}),filename + '.zorokb.json');
      message('工程文件已导出。');
    } catch (error) { report(error); }
  };
  $('openProject').onclick = () => $('projectFile').click();
  $('projectFile').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    try { await open(await file.text()); } catch (error) { report(error); }
  };
  $('restoreDraft').onclick = async () => {
    try { await open(localStorage.getItem(draftKey)); } catch (error) { report(error); }
  };
  $('discardDraft').onclick = () => {
    if (!window.confirm('确定删除上次的本地草稿？')) return;
    try {
      localStorage.removeItem(draftKey);
      pending = false;
      $('draftNotice').hidden = true;
      if (changed) schedule();
    } catch (error) { report(error); }
  };
  try {
    pending = !!localStorage.getItem(draftKey);
    $('draftNotice').hidden = !pending;
  } catch { report(Error('本地存储不可用，请手动保存工程')); }
  for (const type of ['input','change','click','pointerup','keyup']) {
    document.addEventListener(type,schedule,true);
  }
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',() => { if (document.hidden) flush(); });
})();
