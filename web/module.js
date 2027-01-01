const engine = createEngine(Uint8Array.from(atob(binary), c => c.charCodeAt(0)));

export function render(spec, csv = '') {
  return engine(spec, csv);
}

export function fit(spec, csv = '') {
  return engine(spec, csv, 'fit');
}

export function html(spec, csv = '') {
  return engine(spec, csv, 'html').html;
}

const mounts = new WeakMap();

// Store the validated input, independent of subsequent edits by the caller.
// Validate strings as supplied so Blood can detect duplicate keys and bad numbers.
function snapshot(spec, csv, table, inspect) {
  const source = typeof spec === 'string' ? spec : JSON.stringify(spec, (_, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Non-finite number');
    return value;
  });
  const result = engine(source, csv, inspect ? 'inspect' : table ? 'table' : 'svg');
  return {spec:JSON.parse(source.trimStart()), csv, result};
}

// The fragment comes exclusively from the escaped Blood table writer.
// Parse as XML in an inert document. All user-supplied values are text.
function disclosure(doc, fragment, svg, visible) {
  const parser = new doc.defaultView.DOMParser();
  const tree = parser.parseFromString('<div xmlns="http://www.w3.org/1999/xhtml">'+fragment+'</div>', 'application/xhtml+xml');
  const root = tree.documentElement.firstElementChild;
  if (root?.localName !== 'details' || !root.querySelector('section > table > caption'))
    throw Error('Invalid Chartur table');
  // Inspect-only mounts read cells directly from the detached document.
  const details = visible ? doc.importNode(root,true) : root;
  details.lang = svg.getAttribute('lang');
  if (!visible) return details;
  details.setAttribute('data-chartur-table','');
  const summary = details.querySelector('summary');
  summary.setAttribute('part','summary');
  const label = summary.textContent+' · '+details.querySelector('caption').textContent;
  summary.setAttribute('aria-label',label);
  details.querySelector('section').setAttribute('aria-label',label);
  details.querySelector('table').setAttribute('part','table');
  const style = doc.createElement('style');
  style.textContent = `
    details[data-chartur-table]{margin:.5rem 0;max-width:100%;font:normal 1rem/1.5 system-ui,sans-serif}
    [data-chartur-table] summary{cursor:pointer;padding:.6rem .8rem;font-weight:600;list-style-position:inside}
    [data-chartur-table] section{overflow:auto;max-height:60vh}
    [data-chartur-table] :focus-visible{outline:2px solid currentColor;outline-offset:-3px}
    [data-chartur-table] table{width:100%;border-spacing:0;font:inherit;font-variant-numeric:tabular-nums;color:CanvasText;background:Canvas}
    [data-chartur-table] caption{padding:.75rem;text-align:start;font-weight:600;overflow-wrap:anywhere}
    [data-chartur-table] :is(th,td){padding:.5rem .75rem;border-bottom:1px solid GrayText;text-align:end;white-space:nowrap}
    [data-chartur-table] th:first-child{text-align:start}
    [data-chartur-table] thead th{position:sticky;top:0;background:Canvas}
  `;
  details.append(style);
  return details;
}

export function mount(element, spec, options = {}) {
  const doc = element?.ownerDocument;
  const win = doc?.defaultView;
  if (!win || !(element instanceof win.HTMLElement)) throw TypeError('Expected an HTML container');
  const {csv = '', responsive = true, table = false, link, inspect = link!==undefined, onError} = options;
  if (link!==undefined && (typeof link!=='string' || !link.trim() || !inspect))
    throw TypeError('Expected a nonempty link name with inspection enabled');
  if (typeof inspect !== 'boolean') throw TypeError('Expected a boolean for inspect');
  if (typeof table !== 'boolean') throw TypeError('Expected a boolean for table');
  if (typeof responsive !== 'boolean') throw TypeError('Expected a boolean for responsive');
  if (onError !== undefined && typeof onError !== 'function') throw TypeError('Expected a function for onError');

  let current, svg, plot, view, details, report, error = null;
  let observer, removal, frame, destroyed = false;
  function active() {
    if (destroyed) throw Error('This chart has been destroyed');
  }
  function widthFor(input) {
    if (!responsive) return input.result.report.width;
    const style = win.getComputedStyle(element);
    const width = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return width > 0 ? Math.max(320, Math.min(2400, Math.round(width))) : input.result.report.width;
  }
  function draw(input, width) {
    const result = width === input.result.report.width
      ? input.result : engine({...input.spec, width}, input.csv, inspect ? 'positions' : 'svg');
    const root = new win.DOMParser().parseFromString(result.svg, 'image/svg+xml').documentElement;
    if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg')
      throw Error('Invalid Chartur SVG');
    const next = doc.importNode(root,true);
    next.style.display = 'block';
    if (responsive) {
      next.style.width = '100%';
      next.style.height = 'auto';
    }
    // Commit only after the new input and layout have succeeded.
    if ((table || inspect) && input === current) {
      // Only the geometry changes on resize. Keep table and keyboard focus.
      svg.replaceWith(next);
      if (plot===svg) plot = next;
      view?.layout(result);
    } else {
      const data = table || inspect ? disclosure(doc,input.result.table,next,table) : null;
      const upcoming = inspect ? inspector(doc,next,data,result,link?.trim(),result.report.data ?? input.spec) : null;
      const focus = details?.querySelector('summary:focus,section:focus')?.localName;
      const exploring = view?.slider.matches(':focus');
      const key = view?.current;
      if (table) data.open = details?.open ?? false;
      delete input.result.table;
      view?.stop();
      view = upcoming;
      plot = view?.stage ?? next;
      if (view && !responsive) plot.style.width = result.report.width+'px';
      details = table ? data : null;
      if (details) element.replaceChildren(plot,details);
      else element.replaceChildren(plot);
      if (focus) details?.querySelector(focus)?.focus({preventScroll:true});
      view?.connect();
      if (exploring) view?.restore(key);
    }
    current = input;
    svg = next;
    report = result.report;
    error = null;
    return report;
  }
  function clearData() {
    view?.stop();
    view = null;
    if (details?.parentNode === element) details.remove();
    details = null;
  }
  function update(nextSpec, nextCsv = '') {
    active();
    try {
      const next = snapshot(nextSpec,nextCsv,table,inspect);
      return draw(next,widthFor(next));
    } catch (cause) {
      clearData();
      throw cause;
    }
  }
  function resize() {
    active();
    const width = widthFor(current);
    if (width !== report.width) return draw(current,width);
    view?.reflow();
    error = null;
    return report;
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    observer?.disconnect();
    removal?.disconnect();
    if (frame !== undefined) win.cancelAnimationFrame(frame);
    if (mounts.get(element)?.handle === handle) mounts.delete(element);
    clearData();
    if (plot?.parentNode === element) plot.remove();
    current = svg = plot = null;
  }
  const handle = {
    get report() { return report },
    get error() { return error },
    update, resize, destroy
  };

  update(spec,csv);
  mounts.get(element)?.handle.destroy();
  mounts.set(element,{handle,clearData});
  if (responsive && win.ResizeObserver) {
    observer = new win.ResizeObserver(() => {
      if (destroyed || frame !== undefined) return;
      // Changing the viewBox may itself change the observed height.
      frame = win.requestAnimationFrame(() => {
        frame = undefined;
        if (destroyed) return;
        try { resize() }
        catch (cause) {
          error = cause;
          onError?.(cause);
        }
      });
    });
    observer.observe(element);
  }
  if (observer || inspect) {
    let attached = element.isConnected;
    removal = new win.MutationObserver(() => {
      if (element.ownerDocument !== doc || plot.parentNode !== element || !plot.contains(svg) || (attached && !element.isConnected)) destroy();
      else if (!attached && element.isConnected) { attached = true; view?.connect() }
    });
    removal.observe(doc,{childList:true,subtree:true});
    const root = element.getRootNode();
    if (root !== doc) removal.observe(root,{childList:true,subtree:true});
  }
  return handle;
}
