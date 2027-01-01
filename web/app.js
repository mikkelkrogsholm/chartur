(() => {
  const $ = id => document.getElementById(id);
  // Load the second editor once. Each editor keeps its own draft and undo stack.
  const grammarFrame = $('grammarFrame');
  // Local WebKit frames can change WindowProxy identity during first paint.
  const frameKey = crypto.getRandomValues(new Uint32Array(4)).join('-');
  function openGrammar(raw, copied = false) {
    const deliver = () => {
      if (raw) grammarFrame.contentWindow.postMessage({type:'chartur:open',raw,frameKey,copied}, '*');
    };
    $('grammarDialog').showModal();
    if (!grammarFrame.hasAttribute('srcdoc')) {
      grammarFrame.onload = () => { grammarFrame.onload = null; deliver() };
      grammarFrame.srcdoc = grammarSource.replace('<head>', '<head><meta name="chartur-frame" content="'+frameKey+'">')
        .replace('__CHARTUR_BINARY__', () => binary);
    } else deliver();
  }
  $('openGrammar').onclick = () => openGrammar();
  $('asLayers').onclick = () => {
    if (!rendered) return;
    const {type='line', highlight, annotations, compact, reference, referenceLabel, ...data} = rendered.data;
    const layers = reference == null ? [] : [{
      mark:'rule',value:reference,dashed:true,...(referenceLabel ? {label:referenceLabel} : {})
    }];
    const spec = {...data,type:'layers',recipe:type,layers};
    try {
      const raw = pretty(spec);
      engine(raw);
      openGrammar(raw, true);
    } catch (e) { notify(e.message) }
  };
  window.addEventListener('message', event => {
    if (event.data?.type === 'chartur:studio' && event.data.frameKey === frameKey)
      $('grammarDialog').close();
  });
  const all = selector => [...document.querySelectorAll(selector)];
  function pretty(obj) {
    const text = JSON.stringify(obj,null,2);
    return text.length>1000000 ? JSON.stringify(obj) : text;
  }
  const defaults = {
    type: 'line', theme: 'paper', width: 960, height: 560, title: '', subtitle: '',
    source: '', note: '', unit: '', prefix: '', locale: 'en', zero: false, compact: false, labels: true, highlight: -1
  };
  const types = {
    line: ['Line', 'M2 17 10 6 17 12 26 2'],
    area: ['Area', 'M2 18V13L10 4 17 9 26 2V18Z'],
    difference: ['Difference', 'M2 4 10 14 18 7 26 17 18 16 10 6 2 14Z'],
    slope: ['Slope', 'M3 17 25 3M3 5 25 15M3 2V7M3 15v4M25 1V5M25 13v4'],
    scatter: ['Scatter', 'M3 16h.1M7 9h.1M12 14h.1M15 5h.1M20 11h.1M24 3h.1'],
    bar: ['Column', 'M3 18V9h4v9zM12 18V2h4v16zM21 18V6h4v12z'],
    stacked: ['Stacked', 'M3 18V9h4v9zM12 18V12h4v6zM21 18V7h4v11zM3 5h4M12 4h4M12 8h4M21 3h4'],
    horizontal: ['Bar', 'M2 2h24v3H2zM2 9h15v3H2zM2 16h20v3H2z'],
    dot: ['Dot', 'M2 4H18M2 11H10M2 18H22M18 4a1.5 1.5 0 1 1 3 0 1.5 1.5 0 1 1-3 0M10 11a1.5 1.5 0 1 1 3 0 1.5 1.5 0 1 1-3 0M22 18a1.5 1.5 0 1 1 3 0 1.5 1.5 0 1 1-3 0'],
    dumbbell: ['Dumbbell', 'M7 6H21M11 16H17M3 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0M21 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0M7 16a2 2 0 1 1 4 0 2 2 0 1 1-4 0M17 16a2 2 0 1 1 4 0 2 2 0 1 1-4 0']
  };
  const themes = {
    paper: ['#00796b','#c45224','#5264bb'],
    nordic: ['#2859b9','#bd4d4a','#197973'],
    bold: ['#713acf','#c23832','#0a7960'],
    ink: ['#222222','#585858','#767676'],
    night: ['#63dbc5','#ffad76','#a9b5ff']
  };
  const icons = {
    annotate:'M4 3h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-9l-6 4v-4H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM12 6v8M8 10h8',
    undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
    redo:'M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
    folder:'M2 9V6a2 2 0 0 1 2-2h6l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20',
    download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    down:'m6 9 6 6 6-6', left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6', close:'M5 5l14 14m0-14L5 19',
    warning:'M10 4a2.3 2.3 0 0 1 4 0l8 14a2 2 0 0 1-2 3H4a2 2 0 0 1-2-3ZM12 9v5m0 3v.1',
    expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
    design:'M3 6h5m5 0h8M3 17h10m5 0h3M8 4h5v4H8zM13 15h5v4h-5z',
    table:'M3 4h18v16H3zM3 9h18M3 14.5h18M9 9v11',
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    inspect:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 16l5 5M7 12V9m3 3V6m3 6v-2',
    image:'M3 3h18v18H3zM3 17l5-5 3 3 5-6 5 5M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
    window:'M3 4h18v16H3zM3 9h18M6 6.5h.2M9 6.5h.2M7 16l4-4 3 3 3-3',
    vector:'M3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4zM7 5h10M7 19h10M5 7v10M19 7v10',
    code:'M7 6l-5 6 5 6m10-12 5 6-5 6M14 4l-4 16'
  };
  // Only static icon paths are inserted as markup. Chart input is always passed to Blood.
  function setupControls() {
    for (const i of all('[data-icon]')) {
      i.setAttribute('aria-hidden','true');
      i.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i.dataset.icon]+'"/></svg>';
    }
    for (const [type,[name,path]] of Object.entries(types)) {
      const button = document.createElement('button');
      button.dataset.type = type;
      const weight = type === 'scatter' ? 3.8 : 1.9;
      const fill = type === 'area' || type === 'difference' ? 'currentColor' : 'none';
      button.innerHTML = '<svg viewBox="0 0 28 21" aria-hidden="true"><path stroke="currentColor" stroke-width="'+weight+'" stroke-linecap="round" stroke-linejoin="round" fill="'+fill+'" fill-opacity=".26" d="'+path+'"/></svg>'+name;
      button.onclick = () => updateDesign('type', type);
      $('types').append(button);
    }
    for (const [name,colors] of Object.entries(themes)) {
      const button = document.createElement('button');
      button.dataset.theme = name;
      const strip = document.createElement('span');
      strip.className = 'palette';
      for (const color of colors) {
        const swatch = document.createElement('span');
        swatch.style.backgroundColor = color;
        strip.append(swatch);
      }
      button.append(strip, name[0].toUpperCase()+name.slice(1));
      button.onclick = () => updateDesign('theme', name);
      $('themes').append(button);
    }
  }

  let engine, current, rendered;
  let previous = [], future = [], lastEdit, editTime, pending, toastTimer;
  function notify(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').hidden = true, 3800);
  }
  function isJSON(text) { return /^[\s\uFEFF]*[\[{]/.test(text) }
  function settings() {
    if (!isJSON(current.raw)) return current.options;
    try {
      const obj = JSON.parse(current.raw.trimStart());
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
    } catch { /* The engine supplies the diagnostic. */ }
    return null;
  }
  function historyButtons() {
    $('undo').disabled = previous.length === 0;
    $('redo').disabled = future.length === 0;
  }
  function commit(next, field) {
    const now = performance.now();
    if (!field || field !== lastEdit || now - editTime > 750) {
      previous.push(current);
      // Large files get a shorter undo history.
      let total = 0;
      for (let i=previous.length-1;i>=0;i--) {
        total += previous[i].raw.length;
        if (total > 12000000 || previous.length-i > 64) { previous.splice(0,i+1); break }
      }
    }
    editTime = now;
    lastEdit = field;
    future = [];
    current = next;
    refresh(field);
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(current);
    current = from.pop();
    lastEdit = null;
    refresh();
  }
  function updateDesign(key, value, field) {
    const config = settings();
    if (!config) return;
    if ((config[key] ?? defaults[key]) === value) return;
    const updated = {...config, [key]:value};
    if (value === undefined) delete updated[key];
    if (key === 'type' && !['line','area'].includes(value)) delete updated.compact;
    if (isJSON(current.raw)) {
      let savedXs = current.savedXs;
      if (key === 'type' && config.type === 'scatter' && value !== 'scatter' && Array.isArray(config.xs)) {
        savedXs = config.xs;
        if (config.xs.every(Number.isFinite)) updated.categories ??= config.xs.map(String);
        delete updated.xs;
      }
      if (key === 'type' && value === 'scatter' && savedXs) updated.xs = savedXs;
      if (key === 'type' && value === 'scatter' && !updated.xs && Array.isArray(config.categories)
          && config.categories.every(v => typeof v === 'string' && v.trim() && Number.isFinite(Number(v)))) {
        updated.xs = config.categories.map(Number);
      }
      commit({raw:pretty(updated), savedXs}, field);
    } else commit({...current, options:updated, sample:undefined}, field);
  }
  function setValue(input, value) {
    if (typeof value === 'object') value = '';
    if (input.value !== String(value)) input.value = value;
  }
  function refresh(field) {
    historyButtons();
    const json = isJSON(current.raw);
    const config = settings();
    const values = {...defaults,...config};
    if (field !== 'raw') setValue($('raw'),current.raw);
    $('format').textContent = json ? 'Chart JSON' : 'CSV / TSV';
    $('raw').classList.toggle('json',json);
    $('convert').disabled = true;
    $('columns').hidden = json;
    $('compact').hidden = !['line','area'].includes(values.type) && !values.compact;
    $('dataHint').textContent = json
      ? 'Use null for a missing value. Scatter charts need a numeric xs array. Slope charts need exactly two rows.'
      : 'Separate columns with commas, semicolons or tabs. Leave missing values empty.';
    for (const key of ['x','y']) if (field !== key) setValue($(key),values[key] ?? '');
    for (const button of all('[data-type],[data-theme]')) {
      const active = button.dataset.type ? values.type === button.dataset.type : values.theme === button.dataset.theme;
      button.setAttribute('aria-pressed',String(!!config && active));
      button.disabled = !config;
    }
    for (const input of all('[data-field]')) {
      input.disabled = !config;
      const key = input.dataset.field;
      if (field === key) continue;
      if (input.type === 'checkbox') input.checked = values[key];
      else if (key === 'highlight') setValue(input, Number.isInteger(values[key]) && values[key]>=0 ? values[key]+1 : '');
      else setValue(input,values[key] ?? '');
    }
    for (const sample of all('[data-sample]')) sample.setAttribute('aria-pressed',String(Number(sample.dataset.sample)===current.sample));
    hideTip();
    $('fitPlan').hidden = true;
    clearTimeout(pending);
    rendered = null;
    $('addNote').disabled = $('annotate').disabled = $('export').disabled = $('expand').disabled = true;
    showFormats(false);
    if (field) pending = setTimeout(render, 110);
    else render();
  }

  function svgNode(source) {
    const root = new DOMParser().parseFromString(source,'image/svg+xml').documentElement;
    if (root.localName !== 'svg') throw new Error('The rendered chart is not valid SVG.');
    return document.importNode(root,true);
  }
  function fit() {
    if (!rendered) return;
    const {width,height} = rendered.report;
    const scale = Math.min($('canvas').clientWidth/width, $('canvas').clientHeight/height);
    $('chart').style.width = width*scale+'px';
    if ($('large').open) {
      const proofScale = $('zoom').getAttribute('aria-pressed') === 'true'
        ? 1 : Math.min($('scroll').clientWidth/width,$('scroll').clientHeight/height);
      $('proof').style.width = width*proofScale+'px';
    }
  }
  // Inspection uses the renderer's row indices and reported plot bounds.
  // Temporary UI elements live outside the SVG and never enter the export.
  function pointAt(event) {
    if (!rendered) return;
    const pin = event.target.closest('[data-pin],[data-annotation]');
    if (pin) {
      const {row,series=0} = rendered.data.annotations[pin.dataset.pin ?? pin.dataset.annotation];
      return {row,series};
    }
    const mark = event.target.closest('[data-row]');
    if (mark) return {row:+mark.dataset.row, series:+mark.closest('[data-series]').dataset.series};
    const {report, data} = rendered;
    if (!['line','area','difference','slope'].includes(report.type)) return;
    const {plot,rows,domain} = report;
    const bounds = $('chart').getBoundingClientRect();
    const x = ((event.clientX-bounds.left)*report.width/bounds.width-plot.x)/plot.width;
    const y = ((event.clientY-bounds.top)*report.height/bounds.height-plot.y)/plot.height;
    if (x<0 || x>1 || y<0 || y>1) return;
    const row = Math.round(x*(rows-1));
    const value = domain[1] - y*(domain[1]-domain[0]);
    let distance = Infinity, series = -1;
    data.series.forEach((s,i) => {
      const v = s.values[row];
      if (v !== null && Math.abs(v-value)<distance) { series=i; distance=Math.abs(v-value) }
    });
    if (series >= 0) return {row,series};
  }
  function displayValue(value) {
    if (value == null) return 'Missing';
    const {locale,prefix,unit} = rendered.data;
    const text = locale==='da' ? String(value).replace('.',',') : String(value);
    return (prefix || '')+text+(unit || '');
  }
  function rowName(row) {
    const {categories,xs} = rendered.data;
    const name = categories?.[row];
    if (xs && name && name!==String(xs[row])) return name+' · x = '+xs[row];
    return name ?? String(xs[row]);
  }
  function hideTip() {
    $('tip').hidden = true;
    $('chart').style.cursor = '';
  }
  function hover(event) {
    const point = pointAt(event);
    if (!point || event.pointerType==='touch') { hideTip(); return }
    const {data} = rendered;
    const box = $('tip');
    const title = document.createElement('strong');
    title.textContent = rowName(point.row);
    box.replaceChildren(title);
    data.series.forEach((s,i) => {
      const row = document.createElement('div'), label = document.createElement('span');
      row.className = 'row'+(i===point.series?' active':'');
      label.textContent = s.name;
      row.append(label,displayValue(s.values[point.row]));
      box.append(row);
    });
    const action = document.createElement('small');
    const edit = data.annotations?.some(a => a.row===point.row && (a.series??0)===point.series);
    action.textContent = edit ? 'Click to edit note' : 'Click to annotate';
    box.append(action);
    box.hidden = false;
    const x = event.clientX + 16 + box.offsetWidth < innerWidth ? event.clientX+16 : event.clientX-box.offsetWidth-16;
    box.style.left = Math.max(4,x)+'px';
    box.style.top = Math.max(4,Math.min(event.clientY-16,innerHeight-box.offsetHeight-8))+'px';
    $('chart').style.cursor = 'crosshair';
  }

  let noteIndex;
  function notes() {
    const annotations = settings()?.annotations;
    return Array.isArray(annotations) ? annotations : [];
  }
  function removeNote(index) {
    updateDesign('annotations',notes().filter((_,i) => i!==index));
    $('annotation').close();
  }
  function listNotes() {
    const items = notes();
    $('notes').replaceChildren();
    $('noteHint').hidden = !!items.length;
    items.slice(0,8).forEach((item,index) => {
      const row = document.createElement('div');
      row.className = 'row';
      const edit = document.createElement('button'), remove = document.createElement('button');
      const label = document.createElement('span');
      label.textContent = typeof item?.text==='string' ? item.text : 'Invalid note';
      edit.title = label.textContent;
      edit.append(label);
      edit.disabled = !rendered;
      edit.onclick = () => openNote(index);
      remove.className = 'icon';
      remove.setAttribute('aria-label','Delete note '+(index+1));
      remove.textContent = '×';
      remove.onclick = () => removeNote(index);
      row.append(edit,remove);
      $('notes').append(row);
    });
    $('addNote').disabled = $('annotate').disabled = !rendered || items.length>=8;
  }
  function updateNoteValue() {
    const row = Number($('noteRow').value)-1;
    const series = Number($('noteSeries').value);
    const value = rendered.data.series[series]?.values[row];
    $('noteValue').textContent = value == null ? 'Choose a row and series with a value.'
      : rowName(row)+' · '+displayValue(value);
    $('saveNote').disabled = value == null;
  }
  function openNote(index=-1,point) {
    if (!rendered) return;
    hideTip();
    const {data,report} = rendered;
    const items = notes();
    if (point) index = items.findIndex(a => a.row===point.row && (a.series??0)===point.series);
    if (index<0 && items.length>=8) { notify('A chart can have up to eight notes.'); return }
    noteIndex = index;
    const selected = items[index] || point;
    const series = selected ? (selected.series ?? 0) : data.series.findIndex(s=>s.values.some(v=>v!=null));
    const row = selected ? selected.row : data.series[series].values.findIndex(v=>v!=null);
    $('noteTitle').textContent = index<0 ? 'Add note' : 'Edit note';
    $('noteRow').max = report.rows;
    $('noteRow').value = row+1;
    $('noteSeries').replaceChildren(...data.series.map((s,i) => new Option(s.name,i)));
    $('noteSeries').value = series;
    $('noteText').value = selected?.text || '';
    $('noteText').setCustomValidity('');
    $('removeNote').hidden = index<0;
    updateNoteValue();
    $('annotation').showModal();
    $('noteText').focus();
  }
  function wireNotes() {
    $('chart').onpointermove = hover;
    $('chart').onpointerleave = hideTip;
    document.addEventListener('scroll',hideTip,true);
    $('chart').onclick = event => {
      const label = event.target.closest('[data-annotation],[data-pin]');
      if (label) { openNote(Number(label.dataset.annotation ?? label.dataset.pin)); return }
      const point = pointAt(event);
      if (point) openNote(-1,point);
    };
    $('addNote').onclick = $('annotate').onclick = () => openNote();
    $('removeNote').onclick = () => removeNote(noteIndex);
    $('noteRow').oninput = $('noteSeries').onchange = updateNoteValue;
    $('noteText').oninput = () => $('noteText').setCustomValidity('');
    $('noteForm').onsubmit = event => {
      event.preventDefault();
      const text = $('noteText').value.trim();
      if (!text || new TextEncoder().encode(text).length>180) {
        $('noteText').setCustomValidity('Enter a note of 1–180 UTF-8 bytes.');
        $('noteText').reportValidity();
        return;
      }
      const items = notes().slice();
      items[noteIndex<0 ? items.length : noteIndex] = {row:Number($('noteRow').value)-1,series:Number($('noteSeries').value),text};
      $('annotation').close();
      updateDesign('annotations',items);
    };
  }

  // Fit compares layouts in Blood. Applying both dimensions is a single undo step.
  function compareSizes() {
    $('compareSizes').hidden = true;
    try {
      const plan = isJSON(current.raw) ? engine(current.raw,'','fit') : engine(current.options,current.raw,'fit');
      const {width,height} = plan.recommended;
      const before = rendered?.report;
      const after = plan.candidates.find(c=>c.width===width && c.height===height);
      if (width===before?.width && height===before?.height) {
        $('fitSummary').textContent = 'Larger sizes did not improve this layout. Try shorter labels or fewer rows.';
        return;
      }
      const c = after.coverage;
      const size = width+' × '+height+' px';
      const improvements = [];
      if (before && c.fullCategories>before.coverage.fullCategories)
        improvements.push(c.fullCategories+' of '+c.totalCategories+' category labels fit in full, up from '+before.coverage.fullCategories+'.');
      if (before && c.omittedNumericTicks<before.coverage.omittedNumericTicks)
        improvements.push("Fewer numeric ticks are hidden at this size.")
      if (before && after.annotationsPlaced>before.annotationsPlaced)
        improvements.push(after.annotationsPlaced+' of '+notes().length+' notes fit, up from '+before.annotationsPlaced+'.');
      if (!improvements.length) improvements.push(plan.fullCoverage
        ? 'All requested labels and notes fit at this size.'
        : 'More text fits at this size. Some labels or notes still need space.');
      $('fitSummary').textContent = improvements.join(' ');
      $('applySize').textContent = 'Use '+size;
      $('applySize').hidden = false;
      $('applySize').onclick = () => {
        const updated = {...settings(),width,height};
        if (isJSON(current.raw)) commit({raw:pretty(updated),savedXs:current.savedXs});
        else commit({raw:current.raw,options:updated});
        notify('Chart resized to '+size);
      };
    } catch (e) { $('fitSummary').textContent = e.message }
  }
  function showFit(report) {
    const c = report?.coverage;
    const complete = c && c.totalCategories===c.fullCategories && !c.shortenedFields
      && !c.omittedNumericTicks && !c.omittedValueLabels && !c.missingReferenceLabel && report.annotationsPlaced===notes().length;
    $('fitPlan').hidden = complete || !report && !$('reason').textContent.includes('Insufficient plot space');
    if ($('fitPlan').hidden) return;
    $('compareSizes').hidden = false;
    $('applySize').hidden = true;
    $('fitSummary').textContent = 'Check whether a larger chart can show more text.';
    if (!$('inspect').hidden && report && report.marks<2000) compareSizes();
  }

  function inspect(report, spec) {
    const rounded = report.ticks.map(v=>Number(v.toPrecision(14)));
    const ticks = new Set(rounded).size===rounded.length ? rounded : report.ticks;
    const rows = [
      ['Type',types[report.type][0]], ['Rows',report.rows], ['Series',report.series],
      ['Values',report.marks], ['Missing',report.missing], ['SVG size',report.bytes.toLocaleString('en')+' bytes'],
      ['Canvas',report.width+' × '+report.height+' px'],
      ['Plot',report.plot.width+' × '+report.plot.height+' px'],
      ['Value axis',report.domain.join(' – ')], ['Ticks',ticks.join(', ')]
    ];
    if (report.coverage.totalCategories) {
      const c = report.coverage;
      rows.push(['Categories shown',c.visibleCategories+' of '+c.totalCategories],
        ['Unshortened labels',c.fullCategories+' of '+c.totalCategories]);
    }
    if (settings()?.compact) rows.push(['Vertices',report.vertices],['Omitted',report.omitted]);
    if (report.xDomain) rows.push(['X axis',report.xDomain.join(' – ')]);
    if (notes().length) rows.push(['Notes placed',report.annotationsPlaced+' of '+notes().length]);
    $('report').replaceChildren();
    for (const [name, value] of rows) {
      const term = document.createElement('dt'), def = document.createElement('dd');
      term.textContent = name;
      def.textContent = value;
      $('report').append(term,def);
    }
    $('messages').replaceChildren();
    for (const warning of report.warnings) {
      const item = document.createElement('li');
      item.textContent = warning;
      $('messages').append(item);
    }
    $('spec').value = spec;
    $('inspectionError').hidden = $('dataError').hidden = true;
    $('warnings').hidden = !report.warnings.length;
    $('warnings').querySelector('span').textContent = report.warnings.length === 1 ? '1 warning' : report.warnings.length+' warnings';
    $('size').textContent = report.width+' × '+report.height+' px';
    $('pngSize').textContent = $('size').textContent;
    $('stats').textContent = report.rows+' row'+(report.rows===1?'':'s')+' · '+report.series+' series';
    $('size').hidden = $('stats').hidden = false;
  }
  function error(message) {
    $("asLayers").disabled = true;
    rendered = null;
    listNotes();
    $('reason').textContent = $('dataError').textContent = $('inspectionError').textContent = message;
    showFit(null);
    $('inspectionError').hidden = $('dataError').hidden = $('problem').hidden = false;
    $('chart').hidden = $('warnings').hidden = $('size').hidden = $('stats').hidden = true;
    $('addNote').disabled = $('annotate').disabled = $('export').disabled = $('expand').disabled = true;
    $('convert').hidden = true;
    $('report').replaceChildren();
    $('messages').replaceChildren();
    $('chart').replaceChildren();
    $('spec').value = '';
    const type = settings()?.type;
    const alternative = examples.findIndex(item => item.type === type);
    $('tryExample').hidden = alternative < 0;
    if (alternative >= 0) {
      $('tryExample').textContent = 'Load '+types[type][0].toLowerCase()+' example';
      $('tryExample').onclick = () => selectExample(alternative);
    }
  }
  function render() {
    try {
      if (!current.raw.trim()) throw new Error('Paste a table with headers or a chart in JSON format.');
      if (settings()?.type === "layers") throw Error("Open this JSON file with Open file or paste it into Grammar → JSON.");
      const json = isJSON(current.raw);
      const {svg,report} = json ? engine(current.raw) : engine(current.options,current.raw);
      const {x,y,...design} = current.options || {};
      const spec = json ? current.raw : pretty({...design,...report.data});
      $('chart').replaceChildren(svgNode(svg));
      $('chart').hidden = false;
      $('problem').hidden = true;
      inspect(report, spec);
      rendered = {svg,report,spec,data:JSON.parse(spec.trimStart())};
      $("asLayers").disabled = false;
      listNotes();
      showFit(report);
      $('convert').disabled = false;
      $('convert').hidden = json && !!rendered.data.xs;
      $('convert').textContent = json ? 'Edit as CSV' : 'Edit as JSON';
      fit();
      $('export').disabled = $('expand').disabled = false;
    } catch (e) { error(e.message) }
  }
  function switchPanel(name) {
    for (const button of all('[data-panel]')) {
      const active = button.dataset.panel === name;
      $(button.dataset.panel).hidden = !active;
      button.setAttribute('aria-pressed',String(active));
    }
    if (name==='inspect' && !$('fitPlan').hidden && !$('compareSizes').hidden
        && rendered && rendered.report.marks<2000) compareSizes();
  }
  function showFormats(show) {
    $('formats').hidden = !show;
    $('export').setAttribute('aria-expanded',String(show));
  }

  // CSV keeps design fields separately. Scatter uses JSON to preserve independent X values.
  function csvState(spec) {
    const {categories,series,...options} = spec;
    const names = series.map(s=>s.name);
    let first = 'Category';
    while (names.includes(first)) first += '_';
    const rows = [[first,...names]];
    categories.forEach((name,i) => rows.push([name,...series.map(s => s.values[i])]));
    const quote = value => /[";,\r\n\t]/.test(value) ? '"'+String(value).replaceAll('"','""')+'"' : value;
    return {options,raw:rows.map(row => row.map(quote).join(',')).join('\n')};
  }
  function exampleState(sample) {
    const spec = examples[sample];
    const state = spec.xs ? {raw:pretty(spec)} : csvState(spec);
    return {...state,sample};
  }
  function convert() {
    if (!rendered) return;
    if (!isJSON(current.raw)) {
      if (current.options.x || current.options.y) {
        notify('The chart JSON contains only the selected columns. Undo restores the table.');
      }
      commit({raw:rendered.spec});
      return;
    }
    try {
      const next = csvState(rendered.data);
      const {report} = engine(next.options,next.raw);
      const {categories,series} = rendered.data;
      if (JSON.stringify({categories,series:series.map(({name,values})=>({name,values}))}) !== JSON.stringify(report.data))
        throw new Error('CSV would change your data. Keep this chart in JSON.');
      commit(next);
    } catch (e) { notify(e.message) }
  }
  function selectExample(index) {
    $('gallery').close();
    commit(exampleState(index));
    if (matchMedia('(max-width:860px)').matches) window.scrollTo(0,0);
  }
  function arrows() {
    const el = $('strip');
    $('prev').disabled = el.scrollLeft < 1;
    $('next').disabled = el.scrollLeft + el.clientWidth >= el.scrollWidth-1;
  }
  function gallery() {
    for (const [index,example] of examples.entries()) {
      const thumb = document.createElement('span');
      thumb.className = 'thumb';
      thumb.setAttribute('aria-hidden','true');
      thumb.append(svgNode(engine(example).svg));
      for (const id of ['strip','grid']) {
        const button = document.createElement('button');
        button.className = 'sample';
        button.title = example.title;
        button.dataset.sample = index;
        button.setAttribute('aria-pressed',String(index === current.sample));
        const caption = document.createElement('span');
        caption.textContent = id === 'strip' ? types[example.type][0] : example.title;
        button.setAttribute('aria-label',types[example.type][0]+' example, '+example.title);
        button.append(thumb.cloneNode(true),caption);
        button.onclick = () => selectExample(index);
        $(id).append(button);
      }
    }
    $('strip').addEventListener('scroll',arrows);
    new ResizeObserver(arrows).observe($('strip'));
    for (const id of ['next','prev']) $(id).onclick = () => {
      $('strip').scrollBy({left:(id === 'next' ? 1 : -1)*$('strip').clientWidth*.8,
        behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    };
    $('browseMobile').onclick = $('browse').onclick = () => $('gallery').showModal();
  }

  async function loadFile(file) {
    if (!file) return;
    try {
      if (file.size > 4194304) throw new Error('Choose a file up to 4 MiB.');
      const raw = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if (isJSON(raw)) {
        let layered = false;
        try { layered = JSON.parse(raw.trimStart())?.type === "layers" } catch {}
        if (layered) { engine(raw); openGrammar(raw); return }
      }
      commit({raw,options:{}});
      switchPanel('data');
      if (matchMedia('(max-width:860px)').matches) window.scrollTo(0,0);
    } catch (e) { notify(e.message) }
  }
  async function raster(svg,width,height) {
    const image = new Image();
    const url = URL.createObjectURL(svg);
    try {
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(image,0,0,width,height);
      const png = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
      if (!png) throw new Error('Could not encode the chart as PNG.');
      return png;
    } finally { URL.revokeObjectURL(url) }
  }
  async function download(format) {
    showFormats(false);
    if (!rendered) return;
    try {
      const {svg,report,spec} = rendered;
      const name = (settings().title || 'chartur').trim().toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,80) || 'chartur';
      let file = new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
      if (format==='png') file = await raster(file,report.width,report.height);
      if (format==='json') file = new Blob([spec],{type:'application/json;charset=utf-8'});
      if (format==='html') {
        const {html} = isJSON(current.raw) ? engine(current.raw,'','html') : engine(current.options,current.raw,'html');
        if (!html) throw new Error('Responsive HTML export is unavailable in this build.');
        file = new Blob([html],{type:'text/html;charset=utf-8'});
      }
      const link = document.createElement('a');
      link.download = name+'.'+format;
      link.href = URL.createObjectURL(file);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    } catch (e) { notify(e.message) }
  }

  function wire() {
    for (const button of all('[data-panel]')) button.onclick = () => switchPanel(button.dataset.panel);
    $('compareSizes').onclick = compareSizes;
    $('stats').onclick = $('warnings').onclick = () => switchPanel('inspect');
    $('edit').onclick = () => { switchPanel('data'); $('raw').focus() };
    $('size').onclick = () => {
      switchPanel('design');
      const width = document.querySelector('[data-field=width]');
      width.focus();
      width.select();
    };
    for (const input of all('[data-field],#x,#y')) {
      const key = input.dataset.field || input.id;
      input.oninput = () => {
        let value = input.value;
        if (input.type === 'checkbox') value = input.checked;
        if (input.type === 'number') value = Number(value);
        if (key === 'reference' && !input.value) value = undefined;
        if (key === 'highlight') value = input.value === '' ? -1 : value-1;
        updateDesign(key, value, input.type==='checkbox' || input.tagName==='SELECT' ? null : key);
      };
      input.onblur = () => { lastEdit = null };
    }
    let replacing = false;
    $('raw').onbeforeinput = () => {
      replacing = $('raw').selectionStart === 0 && $('raw').selectionEnd === $('raw').value.length;
    };
    $('raw').oninput = e => {
      const raw = $('raw').value;
      const replace = replacing && (!raw || e.inputType === 'insertFromPaste' || raw.includes('\n'));
      let options = current.options || {};
      if (replace || isJSON(current.raw)) {
        const {type,theme,locale,width,height} = settings() || {};
        options = current.sample === undefined ? {type,theme,locale,width,height} : {};
      }
      replacing = false;
      commit({raw,options}, 'raw');
    };
    $('raw').onblur = () => { lastEdit = null; replacing = false };
    $('convert').onclick = convert;
    $('selectAll').onclick = () => { $('raw').focus(); $('raw').select() };
    $('import').onclick = $('open').onclick = () => $('file').click();
    $('file').onchange = () => { loadFile($('file').files[0]); $('file').value = '' };
    document.ondragover = e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() };
    document.ondrop = e => {
      if (e.dataTransfer.files.length) { e.preventDefault(); loadFile(e.dataTransfer.files[0]) }
    };
    $('export').onclick = () => showFormats($('formats').hidden);
    for (const button of all('[data-save]')) button.onclick = () => download(button.dataset.save);
    document.addEventListener('click',e => { if (!e.target.closest('.export')) showFormats(false) });
    document.addEventListener('focusin',e => { if (!e.target.closest('.export')) showFormats(false) });
    $('expand').onclick = () => {
      if (!rendered) return;
      $('proof').replaceChildren($('chart').firstElementChild.cloneNode(true));
      $('zoom').setAttribute('aria-pressed','false');
      $('large').showModal();
      fit();
    };
    $('large').onclose = () => $('proof').replaceChildren();
    $('zoom').onclick = () => {
      $('zoom').setAttribute('aria-pressed',String($('zoom').getAttribute('aria-pressed')!=='true'));
      fit();
    };
    for (const button of all('[data-close]')) button.onclick = () => button.closest('dialog').close();
    for (const dialog of all('dialog')) dialog.onclick = e => {
      const r = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) dialog.close();
    };
    $('undo').onclick = () => travel(previous,future);
    $('redo').onclick = () => travel(future,previous);
    document.addEventListener('keydown',e => {
      if (e.key==='Escape') hideTip();
      if (e.key==='Escape' && !$('formats').hidden) { showFormats(false); $('export').focus() }
      if (document.querySelector('dialog[open]') || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key.toLowerCase()==='z' || e.key.toLowerCase()==='y') {
        e.preventDefault();
        if (e.shiftKey || e.key.toLowerCase()==='y') travel(future,previous);
        else travel(previous,future);
      }
    });
    const observer = new ResizeObserver(fit);
    observer.observe($('canvas'));
    observer.observe($('scroll'));
  }
  current = exampleState(0);
  try {
    setupControls();
    engine = createEngine(Uint8Array.from(atob(binary),c => c.charCodeAt(0)));
    wire();
    wireNotes();
    refresh();
    gallery();
  } catch (e) { error(e.message) }
})();
