// Both bundles can join a document's group. Only the active chart sends a
// key, and only its peers receive it. No DOM events carry chart data.
function joinCursor(doc, name, source, receive) {
  const symbol = Symbol.for('chartur.cursor.v1');
  if (!doc[symbol]) Object.defineProperty(doc,symbol,{value:new Map(),configurable:true});
  const groups = doc[symbol];
  const group = groups.get(name) || {members:new Set()};
  groups.set(name,group);

  // The CSV report already contains parsed columns. JSON has the same
  // shape. Never use formatted ticks, display names for numbers or pixels.
  const numeric = source.xs?.length > 0;
  const kind = source.dateX ? 'date' : numeric ? 'number' : 'label';
  const byKey = new Map();
  const keys = (numeric ? source.xs : source.categories).map((value,i)=>{
    const key = JSON.stringify([kind,source.facet?.[i],value]);
    byKey.set(key,byKey.has(key) ? undefined : i);
    return key;
  });
  function follow(key) { receive(byKey.get(key)) }
  group.members.add(follow);
  if (group.owner) follow(group.key);
  function publish(owner,key) {
    group.owner = owner;
    group.key = key;
    for (const peer of group.members) if (peer!==follow) peer(key);
  }
  function dismiss() {
    if (group.owner===follow) publish();
  }
  return {
    get following() { return group.owner && group.owner!==follow },
    get current() { return group.owner===follow ? group.key : undefined },
    lookup:key=>byKey.get(key),
    select(i) { publish(follow,byKey.get(keys[i])===i ? keys[i] : undefined) },
    dismiss,
    leave() {
      dismiss();
      group.members.delete(follow);
      if (!group.members.size) groups.delete(name);
      if (!groups.size) delete doc[symbol];
    }
  };
}

// The overlay is a sibling of the SVG. Its labels come from the same
// localized table as View data, including derived values and missing cells.
function inspector(doc, svg, data, result, link, source) {
  function node(tag, name, text) {
    const n = doc.createElement(tag);
    if (name) n.setAttribute('data-chartur-'+name,'');
    if (text !== undefined) n.textContent = text;
    return n;
  }
  const stage = node('div','inspect'), slider = node('div','cursor');
  const line = node('div','guide'), card = node('div','callout'), style = node('style');
  style.textContent = `
    [data-chartur-inspect]{position:relative;cursor:crosshair}
    [data-chartur-cursor]{position:absolute;inset:0;pointer-events:none}
    [data-chartur-cursor]:focus-visible{outline:3px solid #007987;outline-offset:-3px}
    [data-chartur-guide]{position:absolute;background:#12404b;box-shadow:0 0 0 1px #fff9}
    [data-chartur-guide] i{position:absolute;width:9px;height:9px;background:#fff;border:2px solid #12404b;border-radius:100%;transform:translate(-50%,-50%);box-sizing:border-box}
    [data-chartur-callout]{position:absolute;z-index:1;box-sizing:border-box;width:max-content;max-width:min(20rem,100% - 16px);max-height:min(65%,22rem);overflow:auto;overscroll-behavior:contain;padding:11px 14px;border:1px solid #ffffff40;border-radius:10px;background:#102e36;color:white;box-shadow:0 4px 18px #021e2b30;font:normal 14px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    [data-chartur-callout][data-scroll]{pointer-events:auto}
    [data-chartur-callout] strong{display:block;color:white;font-size:15px}
    [data-chartur-callout] small{display:block;color:#a6e4da;font-size:12px}
    [data-chartur-callout] div{display:flex;justify-content:space-between;align-items:baseline;gap:14px;margin-top:4px;color:#cbe1e6}
    [data-chartur-callout] b{color:white;text-align:end}
    @media(forced-colors:active){[data-chartur-guide]{background:CanvasText}[data-chartur-guide] i{border-color:CanvasText}}
  `;
  const table = data.querySelector('table');
  const columns = Array.from(table.tHead.rows[0].cells,cell=>cell.textContent);
  const rows = Array.from(table.tBodies[0].rows);
  const da = data.lang === 'da';
  stage.append(svg,slider,style);
  slider.append(line,card);
  slider.lang = data.lang;
  slider.tabIndex = 0;
  slider.setAttribute('role','slider');
  slider.setAttribute('aria-label',(da?'Undersøg ':'Explore ')+table.caption.textContent);
  slider.setAttribute('aria-valuemin','1');
  slider.setAttribute('aria-valuemax',String(rows.length));
  slider.setAttribute('aria-orientation',result.inspection.sideways?'vertical':'horizontal');
  slider.setAttribute('aria-description',da?'Brug piletasterne. Esc skjuler værdier.':'Use arrow keys to explore. Escape hides values.');
  card.setAttribute('part','callout');
  card.setAttribute('aria-hidden','true');
  line.setAttribute('aria-hidden','true');

  let panels, indexed, selected = 0, sideways, width, height, measured;
  let pinned = false, lastX, lastY;
  const pct = (n,total)=>100*n/total+'%';
  function describe(index) {
    const cells = rows[index].cells;
    const label = cells[0].textContent;
    const facet = indexed[index].panel.name;
    const first = facet ? 2 : 1;
    const heading = facet ? facet+' · '+label : label;
    const number = (da?'Række ':'Row ')+(index+1)+(da?' af ':' of ')+rows.length;
    card.replaceChildren(node('small',null,number),node('strong',null,heading));
    const spoken = [number,heading];
    for (let j=first;j<cells.length;j++) {
      const row = node('div');
      row.append(node('span',null,columns[j]),node('b',null,cells[j].textContent));
      card.append(row);
      spoken.push(columns[j]+' '+cells[j].textContent);
    }
    slider.setAttribute('aria-valuenow',String(index+1));
    slider.setAttribute('aria-valuetext',spoken.join(', '));
    selected = index;
  }
  let cursor, restoring = false;
  function conceal() {
    line.hidden = card.hidden = true;
    doc.removeEventListener('keydown',escape);
    doc.removeEventListener('pointerdown',outside,true);
  }
  function hide() {
    if (cursor?.following) return;
    conceal();
    cursor?.dismiss();
  }
  function connect() {
    if (!link || cursor || !stage.isConnected || stage.ownerDocument!==doc) return;
    cursor = joinCursor(doc,link,source,index=>{
      conceal();
      pinned = false;
      if (index!==undefined && stage.ownerDocument===doc) paint(index);
    });
  }
  function outside(event) {
    if (!event.composedPath().includes(stage)) hide();
  }
  function escape(event) {
    if (event.key === 'Escape') hide();
  }
  function show(index) {
    connect();
    if (stage.ownerDocument!==doc || (index===selected && !card.hidden && !cursor?.following)) return;
    paint(index);
    doc.addEventListener('keydown',escape);
    doc.addEventListener('pointerdown',outside,true);
    cursor?.select(index);
  }
  function paint(index) {
    if (index!==selected) describe(index);
    const {panel,point} = indexed[index];
    const {x,y,w,h} = panel;
    const a = point[1];
    const left = sideways ? x : panel.dx+a;
    const top = sideways ? panel.dy+a : y;
    line.style.cssText = 'left:'+pct(left,width)+';top:'+pct(top,height)+';width:'+
      (sideways?pct(w,width):'1.5px')+';height:'+(sideways?'1.5px':pct(h,height));
    line.replaceChildren();
    const readings = point.slice(2);
    for (const value of new Set(readings)) {
      const dot = node('i');
      if (sideways) dot.style.left = pct(panel.dx+value-x,w);
      else dot.style.top = pct(panel.dy+value-y,h);
      line.append(dot);
    }
    line.hidden = card.hidden = false;
    const sw = stage.clientWidth, sh = stage.clientHeight;
    measured = sw;
    const px = left*sw/width, py = top*sh/height;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    card.scrollTop = 0;
    card.toggleAttribute('data-scroll',card.scrollHeight>card.clientHeight);
    // Leave the selected guide visible. On small screens use the other
    // side of the reading when there is too little space beside it.
    const beside = !sideways && Math.max(sw-px,px)>=cw+22;
    const low = !sideways && readings.length ? (panel.dy+Math.min(...readings))*sh/height : py;
    const high = !sideways && readings.length ? (panel.dy+Math.max(...readings))*sh/height : py;
    const anchor = sideways ? py : readings.length ? (low+high)/2 : py+h*sh/height/2;
    const cx = beside ? (px<sw/2 ? px+14 : px-cw-14) : (sideways ? (x+w/2)*sw/width : px)-cw/2;
    const cy = beside ? anchor-ch/2 : (low<sh-high ? high+14 : low-ch-14);
    card.style.left = Math.max(8,Math.min(cx,sw-cw-8))+'px';
    card.style.top = Math.max(8,Math.min(cy,sh-ch-8))+'px';
  }
  function layout({report,inspection}) {
    const active = !card.hidden && (slider.matches(':focus') || cursor?.following);
    if (!active) hide();
    ({width,height} = report);
    sideways = inspection.sideways;
    indexed = [];
    panels = inspection.panels.map((points,i)=>{
      const {x:dx=0,y:dy=0,name='',plot} = report.panels?.[i] ?? report;
      const panel = {points,dx,dy,name,x:dx+plot.x,y:dy+plot.y,w:plot.width,h:plot.height};
      for (const point of points) indexed[point[0]] = {panel,point};
      return panel;
    });
    describe(selected);
    if (active) paint(selected);
  }
  function reflow() {
    // Below 320 and above 2400 pixels the SVG scales within one layout.
    if (!card.hidden && stage.clientWidth!==measured) {
      paint(selected);
    }
  }
  function locate(event) {
    const mark = event.target.closest('circle[data-row],rect[data-row]');
    if (mark) {
      const panel = panels.length===1 ? panels[0] : panels[Number(mark.closest('g[data-panel]').dataset.panel)];
      return panel.points[Number(mark.dataset.row)][0];
    }
    const rect = stage.getBoundingClientRect();
    const x = (event.clientX-rect.left)*width/rect.width;
    const y = (event.clientY-rect.top)*height/rect.height;
    const p = panels.find(p=>x>=p.x-1 && x<=p.x+p.w+1 && y>=p.y-1 && y<=p.y+p.h+1);
    if (!p) return;
    const category = sideways ? y-p.dy : x-p.dx;
    const value = sideways ? x-p.dx : y-p.dy;
    // Resolve subpixel and repeated X positions by proximity to the
    // rendered value. A direct hit on a circle or rectangle wins above.
    const pixels = sideways ? rect.height/height : rect.width/width;
    let best, nearest = Infinity, perpendicular = Infinity;
    for (const point of p.points) {
      const distance = Math.round(Math.abs(point[1]-category)*pixels);
      if (distance>nearest) continue;
      let across = Infinity;
      for(let j=2;j<point.length;j++) across = Math.min(across,Math.abs(point[j]-value));
      if (distance<nearest || across<perpendicular) {
        best = point[0];
        nearest = distance;
        perpendicular = across;
      }
    }
    return best;
  }
  layout(result);
  slider.onfocus = ()=>{
    if (restoring) return;
    pinned = true;
    show(selected);
  };
  slider.onblur = ()=>{ pinned = false; hide() };
  slider.onkeydown = event=>{
    if (!card.hidden && card.hasAttribute('data-scroll') && ['PageDown','PageUp'].includes(event.key)) {
      event.preventDefault();
      card.scrollTop += (event.key==='PageUp'?-1:1)*card.clientHeight*0.8;
      return;
    }
    const step = {ArrowLeft:-1,ArrowDown:1,ArrowRight:1,ArrowUp:-1,Home:-rows.length,End:rows.length}[event.key];
    if (!step || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    pinned = true;
    show(Math.min(rows.length-1,Math.max(0,selected+step)));
  };
  stage.onpointermove = event=>{
    if (event.pointerType==='touch' || card.contains(event.target)) return;
    // A relayout can dispatch pointer events under a stationary mouse.
    if ((pinned || cursor?.following) && event.clientX===lastX && event.clientY===lastY) return;
    lastX = event.clientX;
    lastY = event.clientY;
    const index = locate(event);
    if (index===undefined) {
      if (!pinned) hide();
    } else {
      pinned = false;
      show(index);
    }
  };
  stage.onpointerleave = event=>{ if (!pinned && event.pointerType!=='touch') hide() };
  stage.onclick = event=>{
    if (card.contains(event.target)) return;
    const index = locate(event);
    if (index===undefined) return hide();
    pinned = true;
    show(index);
    slider.focus({preventScroll:true});
  };
  return {stage,slider,layout,reflow,connect,
    get current() { return cursor?.current },
    restore(key) {
      // Restoring focus after a data change must not broadcast row one.
      restoring = !!link;
      slider.focus({preventScroll:true});
      restoring = false;
      const index = cursor?.lookup(key);
      if (index!==undefined) { pinned = true; show(index) }
    },
    stop() {
      cursor?.leave();
      conceal();
      stage.removeAttribute('data-chartur-inspect');
      stage.onpointermove = stage.onpointerleave = stage.onclick = null;
      slider.onfocus = slider.onblur = slider.onkeydown = null;
      slider.remove();
      style.remove();
    }
  };
}
