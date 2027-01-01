(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const icons = {
    up:'m6 15 6-6 6 6', x:'M6 6l12 12M6 18 18 6', plus:'M12 4v16M4 12h16',
    layers:'m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
    copy:'M8 8h13v13H8zM15 5V3H3v12h2',
    align:'M4 5h16M8 10h12M8 15h12M4 20h16',
    alert:'M12 3 2 21h20L12 3Zm0 6v5m0 3v.2',
    line:'M2 18 9 8l5 5 8-10', rule:'M1 12h4m4 0h6m4 0h4',
    bar:'M4 20v-9h3v9zm7 0V4h3v16zm7 0V9h3v11z',
    point:'M3 15a2 2 0 1 1 4 0 2 2 0 1 1-4 0Zm7-8a2 2 0 1 1 4 0 2 2 0 1 1-4 0Zm7 5a2 2 0 1 1 4 0 2 2 0 1 1-4 0Z',
    band:'M2 10 9 6l6 2 7-5v10l-7 6-6-3-7 4Z',
    area:'M2 20v-6l6-6 5 3 9-8v17Z',
    undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
    redo:'M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
    folder:'M2 9V6a2 2 0 0 1 2-2h6l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20',
    download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    down:'m6 9 6 6 6-6', left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6', close:'M5 5l14 14m0-14L5 19',
    expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
    table:'M3 4h18v16H3zM3 9h18M3 14.5h18M9 9v11',
    inspect:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 16l5 5M7 12V9m3 3V6m3 6v-2',
    code:'M7 6l-5 6 5 6m10-12 5 6-5 6M14 4l-4 16'
  };
  function drawIcon(node,name) {
    // All icon names are fixed controls or validated mark names.
    const filled=['point','bar','band','area'].includes(name);
    node.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(filled?'currentColor':'none')+'" fill-opacity="'+(name==='area'||name==='band' ? 0.23 : 1)+'" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';
    return node;
  }
  const glyph = name => drawIcon(el('i'),name);
  document.querySelectorAll('[data-icon]').forEach(n => drawIcon(n,n.dataset.icon));
  const engine = createEngine(Uint8Array.from(atob(binary),c=>c.charCodeAt(0)));
  const modes = Array.from(document.querySelectorAll('[data-panel]'));
  const names = ['Range band','Facets','Regression','Rolling mean','Log scale','Cumulative','Difference','Stacked','Calendar'];
  const marks = ['line','point','bar','area','band','rule'];
  const stats = {identity:'Original values',rolling:'Rolling mean',mean:'Mean',median:'Median',regression:'Linear fit',cumulative:'Cumulative',change:'Change'};
  const cap = s => s[0].toUpperCase()+s.slice(1);
  function pretty(value,depth=0) {
    if (typeof value !== 'object'||value===null) return JSON.stringify(value);
    if (Array.isArray(value) && value.every(v=>v===null||typeof v!=='object')) return JSON.stringify(value);
    const pad = '  '.repeat(depth);
    const array = Array.isArray(value);
    return (array?'[':'{')+'\n'+Object.entries(value)
      .map(([k,v])=>pad+'  '+(array?'':JSON.stringify(k)+': ')+pretty(v,depth+1))
      .join(',\n')+'\n'+pad+(array?']':'}');
  }
  let toastTimer;
  function notify(message) {
    clearTimeout(toastTimer);
    $('toast').textContent=message;
    $('toast').hidden=false;
    toastTimer=setTimeout(()=>$('toast').hidden=true,3200);
  }
  function svgNode(source) {
    const root=new DOMParser().parseFromString(source,'image/svg+xml').documentElement;
    if(root.localName!=='svg'||root.namespaceURI!=='http://www.w3.org/2000/svg') throw Error('Could not render the SVG');
    return document.importNode(root,true);
  }
  let current, active='layers', openLayer=-1, page=0, draft=false, timer;
  const past=[], future=[];
  const raw=$('source');
  function button(action,label,disabled,onClick) {
    const b=el('button','icon');
    b.title=label;
    b.setAttribute('aria-label',label);
    b.disabled=disabled;
    b.append(glyph(action));
    b.onclick=onClick;
    return b;
  }
  function toolbar() {
    $('undo').disabled=!draft&&!past.length;
    $('redo').disabled=draft||!future.length;
    for (const id of ['saveSVG','saveHTML','saveJSON','saveReport','format','copy','expand','status','warnings']) $(id).disabled=draft||!current;
    $('restore').disabled=!draft||!current;
    for(const b of modes) b.disabled=draft&&b.dataset.panel!=='json';
    $('chart').classList.toggle('invalid',draft);
    $('validation').textContent=draft?'Checking…':'Valid specification';
  }
  function panel(mode) {
    if (draft && mode!=='json') return;
    active=mode;
    for(const b of modes) {
      const match=b.dataset.panel===mode;
      b.setAttribute('aria-pressed',String(match));
      $(b.dataset.panel).hidden=!match;
    }
    if (!current) return;
    if (mode==='layers') renderLayers();
    if (mode==='json') {
      if (!draft && raw.value!==current.raw) raw.value=current.raw;
      highlight();
    }
    if (mode==='inspect') inspect();
    if (mode==='data') grid();
  }
  for(const b of modes) b.onclick=()=>panel(b.dataset.panel);
  function remember(list,item) {
    list.push(item);
    let sum=0;
    for(let i=list.length-1;i>=0;i--) {
      sum+=list[i].raw.length;
      if(sum>8000000 || list.length-i>40) { list.splice(0,i+1); break }
    }
  }
  function snapshot() {
    return {raw:current.raw,example:current.example,selected:openLayer};
  }
  function draw(source,example,how='push') {
    clearTimeout(timer);
    const result=engine(source);
    const spec=JSON.parse(source.trimStart());
    if(spec.type!=='layers') throw Error('Open a chart with type “layers”. Use Chartur Studio for single chart types.');
    spec.layers??=[];
    const graph=svgNode(result.svg);
    if(current && how==='push' && current.raw!==source) {
      remember(past,snapshot());
      future.length=0;
    }
    current={raw:source,example,spec,...result};
    draft=false;
    $('chart').replaceChildren(graph);
    $('problem').hidden=true;
    const r=result.report;
    $('chart').style.setProperty('--ratio',r.width/r.height);
    $('status').textContent=r.width+' × '+r.height+' px    ·    '+spec.series[0].values.length+' rows    ·    '+spec.layers.length+(spec.recipe?' overlay':' layer')+(spec.layers.length===1?'':'s')+'    ·    '+(r.bytes/1024).toFixed(1)+' KiB';
    const warnings=r.warnings||[];
    $('warnings').hidden=!warnings.length;
    $('warnings').querySelector('span').textContent=warnings.length;
    $('warnings').title=warnings.join('\n');
    page=Math.min(page,Math.floor((spec.series[0].values.length-1)/100));
    [...$('gallery').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===example)));
    toolbar();
    panel(active);
  }
  function failed(e) {
    $('problem').hidden=false;
    $('headline').textContent=current?'Preview shows the last valid chart':'Check your chart';
    $('reason').textContent=e.message;
    $('validation').textContent='Check the JSON';
  }
  function restore() {
    clearTimeout(timer);
    draft=false;
    raw.value=current.raw;
    $('problem').hidden=true;
    toolbar();
    panel('json');
  }
  function step(from,to) {
    if(draft && current) { restore(); return }
    if(!from.length) return;
    const old=from.pop();
    remember(to,snapshot());
    openLayer=old.selected;
    draw(old.raw,old.example,'history');
  }
  $('undo').onclick=()=>step(past,future);
  $('redo').onclick=()=>step(future,past);
  $('restore').onclick=restore;
  $('warnings').onclick=$('status').onclick=()=>panel('inspect');
  function change(fn,selected=openLayer) {
    const spec=JSON.parse(current.raw.trimStart());
    spec.layers??=[];
    fn(spec);
    const prior=openLayer;
    openLayer=selected;
    try {
      draw(pretty(spec),current.example);
      return true;
    } catch(e) {
      openLayer=prior;
      panel(active);
      notify(e.message);
      return false;
    }
  }
  function field(parent,name,input,wide=false) {
    const label=el('label',wide?'wide':'',name);
    input.setAttribute('aria-label',name);
    label.append(input);
    parent.append(label);
    return input;
  }
  function choose(parent,name,choices,value,update,labels) {
    const input=field(parent,name,el('select'));
    for(const key of choices) input.add(new Option(labels?.[key]??key,key));
    input.value=value;
    input.onchange=()=>update(input.value);
  }
  function textField(parent,name,value,update,number=false,wide=false) {
    const input=field(parent,name,el('input'),wide);
    input.type=number?'number':'text';
    if(number) input.step='any';
    input.value=value;
    input.onchange=()=>{
      if(number && !Number.isFinite(input.valueAsNumber)) { input.value=value; notify('Enter a number'); return }
      update(number?input.valueAsNumber:input.value);
    };
    return input;
  }
  function check(parent,name,value,update) {
    const label=el('label','check');
    const input=el('input');
    input.type='checkbox';
    input.checked=value;
    input.onchange=()=>update(input.checked);
    label.append(input,name);
    parent.append(label);
  }
  const labeled = names => Object.fromEntries(names.map(x=>[x,cap(x)]));
  const move=(i,direction)=>change(s=>{
    const item=s.layers.splice(i,1)[0];
    s.layers.splice(i+direction,0,item);
  },i+direction);

  function renderAxis(host) {
    const {spec}=current;
    host.replaceChildren();
    host.hidden=!!spec.xs;
    if(host.hidden) return;
    host.className='axisChoice';
    const blocked=spec.layers.some(l=>l.mark==='bar') ||
      (spec.recipe && !['line','area','scatter'].includes(spec.recipe));
    const row=el('div','row'), options=el('div');
    options.setAttribute('role','group');
    options.setAttribute('aria-label','X spacing');
    options.setAttribute('aria-describedby',host.id+'Hint');
    row.append(el('h3',null,'X spacing'),options);
    for(const enabled of [false,true]) {
      const button=el('button',null,enabled?'Calendar days':'Categories');
      button.disabled=enabled && !!blocked;
      button.setAttribute('aria-pressed',String(enabled===!!spec.dateX));
      button.onclick=()=>{
        if(enabled===!!spec.dateX) return;
        change(s=>{
          // Keep the marks and overlays when leaving a recipe's required X scale.
          if(s.recipe) {
            const mark=s.recipe==='scatter'?'point':s.recipe;
            s.layers.unshift(...s.series.map(({name},i)=>({
              mark,y:name,...(mark==='line' && s.theme==='ink' && i>0?{dashed:true}:{})
            })));
            delete s.recipe;
          }
          if(enabled) s.dateX=true;
          else delete s.dateX;
        },-1);
        host.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      };
      options.append(button);
    }
    const hint=el('p',null,blocked
      ? 'This chart needs categories. Use line, area or point layers without bars for calendar days.'
      : spec.dateX?'Gaps show elapsed days. Enter YYYY-MM-DD in row order.'
      : 'Rows are equally spaced. Use YYYY-MM-DD labels to switch to calendar days.');
    if(spec.recipe && !blocked) hint.textContent+=' Switching converts the recipe to layers.';
    hint.id=host.id+'Hint';
    host.append(row,hint);
  }
  function renderLayers() {
    renderAxis($('layerAxis'));
    const {spec} = current;
    const layers=spec.layers;
    const stack=$('stack'),settings=$('settings');
    const priorScroll=$('layers').scrollTop;
    stack.replaceChildren();
    settings.replaceChildren();
    const base=spec.recipe?spec.series.length:0;
    $('add').disabled=layers.length+base>=8;
    const recipe=$('recipe');
    recipe.replaceChildren();
    function recipeField(container) {
      const fieldset=el('div','fields');
      const options=(spec.xs||spec.dateX)?['scatter']:['line','area','bar','horizontal','stacked','dot','dumbbell','slope','difference'].filter(k=>{
        if(['difference','dumbbell'].includes(k) && spec.series.length!==2) return false;
        if(['dot','horizontal','dumbbell'].includes(k) && layers.some(l=>!['point','rule'].includes(l.mark))) return false;
        if(k==='slope' && !spec.facet && spec.categories.length!==2) return false;
        return spec.scale!=='log'||!['area','stacked','bar','horizontal'].includes(k);
      });
      if(layers.length) options.unshift('');
      choose(fieldset,'Base recipe',options,spec.recipe||'',v=>change(s=>{
        if(v) s.recipe=v;
        else delete s.recipe;
      }),{...labeled(options.filter(Boolean)),'':'None'});
      if(spec.recipe) fieldset.append(el('p',null,base+' series · '+layers.length+' overlay'+(layers.length===1?'':'s')));
      container.append(fieldset);
    }
    if(spec.recipe) recipeField(recipe);
    const series=spec.series.map(s=>s.name);
    for(const [i,l] of layers.entries()) {
      const open=openLayer===i;
      const item=el('div','layer'+(open?' open':''));
      const bar=el('div','layerbar');
      const toggle=el('button','toggle');
      toggle.setAttribute('aria-expanded',String(open));
      const icon=glyph(l.mark);
      const painted=$('chart').querySelector('[data-layer="'+(base+i)+'"] path, [data-layer="'+(base+i)+'"] circle, [data-layer="'+(base+i)+'"] rect');
      const color=l.color||[painted?.getAttribute('fill'),painted?.getAttribute('stroke')].find(v=>/^#[0-9a-f]{6}$/i.test(v));
      if(color) icon.style.color=color;
      if(spec.theme==='night') icon.classList.add('night');
      const name=l.label||(l.stat&&l.stat!=='identity'?stats[l.stat]+' · '+l.y:l.y)||String(l.value);

      const caret=glyph('down');
      caret.className='caret';
      toggle.append(caret,icon,cap(l.mark),el('span','summary',name));
      toggle.onclick=()=>{
        openLayer=open?-1:i;
        renderLayers();
        const activeButton=stack.children[i].querySelector('.toggle');
        activeButton.focus({preventScroll:true});
        stack.children[i].scrollIntoView({block:'nearest'});
      };
      bar.append(toggle,
        button('up','Move layer '+(i+1)+' earlier',i===0,()=>move(i,-1)),
        button('down','Move layer '+(i+1)+' later',i===layers.length-1,()=>move(i,1)),
        button('x','Remove layer '+(i+1),!base&&layers.length===1,()=>change(s=>s.layers.splice(i,1),-1)));
      item.append(bar);
      stack.append(item);
      if(!open) continue;
      const f=el('div','fields');
      item.append(f);
      const set=(key,v)=>change(s=>s.layers[i][key]=v);
      const available=marks.filter(m=>(!['dot','dumbbell','horizontal'].includes(spec.recipe)||['point','rule'].includes(m))&&!(m==='bar'&&(spec.xs||spec.dateX))&&!(m==='band'&&series.length<2)
        &&!(spec.scale==='log'&&['bar','area'].includes(m)));
      choose(f,'Mark',available,l.mark,m=>change(s=>{
        const next=s.layers[i];
        next.mark=m;
        if(!['line','rule'].includes(m)) delete next.dashed;
        if(m!=='band') delete next.y2;
        if(m!=='point') delete next.size;
        if(m==='rule') {
          delete next.y; delete next.stat; delete next.window;
          next.value=spec.series[0].values.find(v=>v!=null&&(spec.scale!=='log'||v>0))??1;
        } else {
          if(!next.y) next.y=series[0];
          delete next.value;
          if(m==='band') next.y2=series.find(y=>y!==next.y);
        }
      }),labeled(available));
      if(l.mark==='rule') textField(f,'Value',l.value,v=>set('value',v),true);
      else {
        choose(f,l.mark==='band'?'Lower series':'Series',series,l.y,v=>set('y',v));
        if(l.mark==='band') choose(f,'Upper series',series,l.y2,v=>set('y2',v));
        if(l.mark==='point') {
          const shared=layers.find((other,j)=>j!==i && other.size)?.size;
          const choices=shared?[shared]:series;
          choose(f,'Point area',['',...choices],l.size||'',v=>change(s=>{
            if(v) s.layers[i].size=v;
            else delete s.layers[i].size;
          }),Object.fromEntries([['','Fixed'],...choices.map(name=>[name,name])]));
        }
        choose(f,'Statistic',Object.keys(stats),l.stat||'identity',v=>change(s=>{
          const next=s.layers[i];
          if(v!=='rolling') delete next.window;
          if(v==='identity') delete next.stat;
          else next.stat=v;
        }),stats);
        if(l.stat==='rolling') textField(f,'Window',l.window??3,v=>set('window',v),true);
      }
      const palette=el('div','colorField');
      const picker=el('input');
      picker.type='color';
      picker.setAttribute('aria-label','Pick color');
      picker.value=color||'#315fad';
      const hex=el('input');
      hex.type='text';
      hex.setAttribute('aria-label','Hex color');
      hex.value=l.color||'';
      hex.placeholder='Auto';
      hex.maxLength=7;
      picker.onchange=()=>set('color',picker.value);
      hex.onchange=()=>{
        if(hex.value) set('color',hex.value);
        else change(s=>delete s.layers[i].color);
      };
      palette.append(picker,hex);
      const group=el('div','colorGroup','Color');
      group.append(palette);
      f.append(group);
      textField(f,'Legend label',l.label||'',v=>set('label',v)).placeholder=l.y||String(l.value);
      if(['line','rule'].includes(l.mark)) check(f,'Dashed',!!l.dashed,v=>set('dashed',v));
    }
    const fields=el('div','fields');
    settings.append(el('h2',null,'Chart'),fields);
    const set=(key,v)=>change(s=>s[key]=v);
    textField(fields,'Title',spec.title||'',v=>set('title',v),false,true);
    textField(fields,'Subtitle',spec.subtitle||'',v=>set('subtitle',v),false,true);
    const scales=['linear','sqrt','log'];
    choose(fields,'Y scale',scales,spec.scale||'linear',v=>change(s=>{
      s.scale=v;
      if(v==='log') s.zero=false;
    }),{linear:'Linear',sqrt:'Square root',log:'Logarithmic'});
    const themes=['paper','nordic','night','bold','ink'];
    choose(fields,'Theme',themes,spec.theme||'paper',v=>set('theme',v),labeled(themes));
    textField(fields,'Width',spec.width||960,v=>set('width',v),true);
    textField(fields,'Height',spec.height||560,v=>set('height',v),true);
    if(spec.facet) textField(fields,'Facet columns',spec.columns||2,v=>set('columns',v),true);
    check(fields,'Show legend',spec.labels!==false,v=>set('labels',v));
    if(spec.scale!=='log'&&!spec.layers.some(l=>['area','bar'].includes(l.mark))) check(fields,'Include zero',!!spec.zero,v=>set('zero',v));
    if(!base && spec.series.length+layers.length<=8) recipeField(settings);
    $('layers').scrollTop=priorScroll;
  }
  $('add').onclick=()=>{
    const s=current.spec;
    const source=s.layers.find(l=>l.y && l.mark!=='band')||s.layers[0]||{};
    const y=source.y||s.series[0].name;
    const index=s.layers.length;
    const mark=!['dot','dumbbell','horizontal'].includes(s.recipe)&&s.layers.some(l=>l.mark==='point' && l.y===y)?'line':'point';
    const layer={mark,y};
    if(mark==='line') { layer.stat='median'; layer.dashed=true; }
    if(change(next=>next.layers.push(layer),index)) {
      $('stack').lastChild.scrollIntoView({block:'nearest'});
      $('stack').lastChild.querySelector('select').focus({preventScroll:true});
    }
  };

  function grid() {
    renderAxis($('dataAxis'));
    const {spec} = current;
    const categories=spec.categories||spec.xs;
    const n=categories.length, start=page*100, end=Math.min(n,start+100);
    $('rowCount').textContent=n>100?(start+1)+'–'+end+' of '+n+' rows':n+' rows';
    $('back').hidden=$('forward').hidden=n<=100;
    $('back').disabled=page===0;
    $('forward').disabled=end===n;
    const table=el('table');
    const header=table.createTHead().insertRow();
    const columns=[...(spec.facet?['Facet']:[]),...(spec.categories?[spec.dateX?'Date':'Category']:[]),...(spec.xs?['X']:[]),...spec.series.map(s=>s.name)];
    for(const name of columns) {
      const th=el('th',null,name);
      th.scope='col';
      header.append(th);
    }
    const body=table.createTBody();
    for(let i=start;i<end;i++) {
      const r=body.insertRow();
      for(const field of ['facet','categories','xs']) {
        if(!spec[field]) continue;
        const th=el('th',null,spec[field][i]);
        th.scope='row';
        if(field==='categories' && !spec.xs) {
          const label=el('input');
          label.value=spec.categories[i];
          label.setAttribute('aria-label','Row '+(i+1)+(spec.dateX?' date':' category'));
          label.onchange=()=>change(next=>next.categories[i]=label.value);
          th.replaceChildren(label);
        }
        r.append(th);
      }
      spec.series.forEach((s,j)=>{
        const field=el('input');
        field.inputMode='decimal';
        field.setAttribute('aria-label','Row '+(i+1)+' '+s.name);
        field.value=s.values[i]??'';
        field.placeholder='—';
        field.onchange=()=>{
          const text=field.value.trim();
          const val=text?Number(text):null;
          if(text && (!Number.isFinite(val)||!/^[-+]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:e[+-]?\d+)?$/i.test(text))) {
            field.value=s.values[i]??'';
            notify('Enter a number or leave the cell empty.');
            return;
          }
          change(next=>next.series[j].values[i]=val);
        };
        r.insertCell().append(field);
      });
    }
    const host=$('grid'),scroll=host.scrollTop,left=host.scrollLeft;
    host.replaceChildren(table);
    host.scrollTop=scroll;
    host.scrollLeft=left;
  }
  $('back').onclick=()=>{page--;grid();$('grid').scrollTop=0};
  $('forward').onclick=()=>{page++;grid();$('grid').scrollTop=0};
  function inspect() {
    $('messages').replaceChildren(...(current.report.warnings||[]).map(w=>el('p',null,w)));
    $('report').textContent=JSON.stringify(current.report,null,2);
  }

  function scrollCode() {
    $('highlight').scrollTop=$('numbers').scrollTop=raw.scrollTop;
    $('highlight').scrollLeft=raw.scrollLeft;
  }
  function highlight() {
    const source=raw.value;
    const plain=source.length>80000;
    $('highlight').parentNode.classList.toggle('plain',plain);
    $('numbers').hidden=plain;
    if(plain) { $('highlight').replaceChildren(); return }
    $('numbers').textContent=source.split('\n').map((_,i)=>i+1).join('\n')+'\n';
    const fragment=document.createDocumentFragment();
    let next=0;
    for(const match of source.matchAll(/"(?:\\.|[^"\\])*"(?:(\s*:))?|[-+]?\d+(?:\.\d+)?(?:e[+-]?\d+)?|true|false|null/gi)) {
      const token=match[0];
      fragment.append(source.slice(next,match.index),el('span',match[1]?'key':token.startsWith('"')?'string':'num',token));
      next=match.index+token.length;
    }
    fragment.append(source.slice(next)+'\n');
    $('highlight').replaceChildren(fragment);
    scrollCode();
  }
  raw.onscroll=scrollCode;
  raw.oninput=()=>{
    clearTimeout(timer);
    draft=true;
    toolbar();
    highlight();
    timer=setTimeout(()=>{
      try { draw(raw.value,current?.example??-1) }
      catch(e) { failed(e) }
    },180);
  };
  $('format').onclick=()=>draw(pretty(current.spec),current.example);
  $('copy').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(current.raw);
      notify('Copied JSON');
    } catch {
      raw.focus();
      raw.select();
      notify('JSON selected. Use your keyboard to copy.');
    }
  };

  function save(extension,contents,type) {
    const blob=new Blob([contents],{type});
    const url=URL.createObjectURL(blob);
    const anchor=el('a');
    anchor.download=((current.spec.title||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80)||'chartur')+extension;
    anchor.href=url;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),20000);
  }
  $('saveSVG').onclick=()=>save('.svg',current.svg,'image/svg+xml;charset=utf-8');
  $('saveHTML').onclick=()=>{
    try { save('.html',engine(current.raw,'','html').html,'text/html;charset=utf-8') }
    catch(e) { notify(e.message) }
  };
  $('saveJSON').onclick=()=>save('.json',current.raw,'application/json');
  $('saveReport').onclick=()=>save('-report.json',JSON.stringify(current.report,null,2),'application/json');
  $('open').onclick=()=>$('file').click();
  if(window.parent!==window) {
    const frameKey=document.querySelector('meta[name="chartur-frame"]')?.content;
    $('toStudio').hidden=false;
    $('toStudio').onclick=()=>window.parent.postMessage(frameKey?{type:'chartur:studio',frameKey}:'chartur:studio','*');
    window.addEventListener('message',e=>{
      if((frameKey?e.data?.frameKey!==frameKey:e.source!==window.parent) || e.data?.type!=='chartur:open' || typeof e.data.raw!=='string') return;
      try {
        openLayer=-1;
        page=0;
        draw(e.data.raw,-1);
        if(e.data.copied) notify("Recipe copied. Notes, highlights and compact mode stay in Studio.");
        panel('layers');
      } catch(error) { notify(error.message) }
    });
  }
  $('file').onchange=async()=>{
    const file=$('file').files[0];
    if(!file) return;
    $('file').value='';
    try {
      if(file.size>4194304) throw Error('Open a JSON, CSV or TSV file up to 4 MiB.');
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      const table=/\.(csv|tsv)$/i.test(file.name);
      let source=text;
      if(table) {
        if(!text.trim()) throw Error('Open a table with column headers and at least one row.');
        const {categories,series}=engine({type:'line'},text).report.data;
        source=pretty({
          type:'layers',title:file.name.slice(0,-4),categories,series,
          layers:series.map(({name})=>({mark:'line',y:name}))
        });
      }
      draw(source,-1);
      openLayer=-1;
      page=0;
      panel(table?'layers':active);
      if(table) $('layers').scrollTop=0;
      notify('Opened '+file.name);
    } catch(e) { notify(e.message) }
  };
  $('expand').onclick=()=>{
    $('large').replaceChildren(svgNode(current.svg));
    $('large').style.setProperty('--ratio',current.report.width/current.report.height);
    $('full').showModal();
  };
  $('close').onclick=()=>$('full').close();
  $('full').onclick=e=>{if(e.target===$('full')) $('full').close()};
  document.addEventListener('keydown',e=>{
    if($('full').open || !(e.ctrlKey||e.metaKey)) return;
    const k=e.key.toLowerCase();
    if(k==='s') {
      e.preventDefault();
      if(!draft) $(e.shiftKey?'saveSVG':'saveJSON').click();
    }
    if(['INPUT','TEXTAREA'].includes(e.target.tagName)) return;
    if(k==='z'||k==='y') {
      e.preventDefault();
      $(e.shiftKey||k==='y'?'redo':'undo').click();
    }
  });

  function select(index) {
    try {
      openLayer=-1;
      page=0;
      draw(pretty(examples[index]),index);
      $('layers').scrollTop=raw.scrollTop=raw.scrollLeft=0;
      const b=$('gallery').children[index];
      $('gallery').scrollLeft=b.offsetLeft-$('gallery').offsetLeft-4;
    } catch(e) { failed(e) }
  }
  for(const [i,spec] of examples.entries()) {
    const b=el('button','example');
    const sample=el('span','sample');
    sample.setAttribute('aria-hidden','true');
    b.title=spec.title;
    b.setAttribute('aria-label',names[i]);
    b.append(sample,el('span',null,names[i]));
    b.onclick=()=>select(i);
    $('gallery').append(b);
    try {
      const svg=svgNode(engine(spec).svg);
      sample.style.background=svg.querySelector('rect')?.getAttribute('fill')||'white';
      sample.append(svg);
    } catch(e) { sample.textContent='Unavailable' }
  }
  $('previous').onclick=()=>select(((current?.example??0)+examples.length-1)%examples.length);
  $('next').onclick=()=>select(((current?.example??-1)+1)%examples.length);
  select(0);
})();
