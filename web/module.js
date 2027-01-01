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
function snapshot(spec, csv) {
  const source = typeof spec === 'string' ? spec : JSON.stringify(spec, (_, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Non-finite number');
    return value;
  });
  const result = render(source, csv);
  return {spec:JSON.parse(source.trimStart()), csv, result};
}

export function mount(element, spec, options = {}) {
  const doc = element?.ownerDocument;
  const win = doc?.defaultView;
  if (!win || !(element instanceof win.HTMLElement)) throw TypeError('Expected an HTML container');
  const {csv = '', responsive = true, onError} = options;
  if (typeof responsive !== 'boolean') throw TypeError('Expected a boolean for responsive');
  if (onError !== undefined && typeof onError !== 'function') throw TypeError('Expected a function for onError');

  let current, svg, report, error = null;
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
      ? input.result : render({...input.spec, width}, input.csv);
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
    element.replaceChildren(next);
    current = input;
    svg = next;
    report = result.report;
    error = null;
    return report;
  }
  function update(nextSpec, nextCsv = '') {
    active();
    const next = snapshot(nextSpec,nextCsv);
    return draw(next,widthFor(next));
  }
  function resize() {
    active();
    const width = widthFor(current);
    if (width !== report.width) return draw(current,width);
    error = null;
    return report;
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    observer?.disconnect();
    removal?.disconnect();
    if (frame !== undefined) win.cancelAnimationFrame(frame);
    if (mounts.get(element) === handle) mounts.delete(element);
    if (svg?.parentNode === element) svg.remove();
    current = svg = null;
  }
  const handle = {
    get report() { return report },
    get error() { return error },
    update, resize, destroy
  };

  update(spec,csv);
  mounts.get(element)?.destroy();
  mounts.set(element,handle);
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
    let attached = element.isConnected;
    removal = new win.MutationObserver(() => {
      if (svg.parentNode !== element || (attached && !element.isConnected)) destroy();
      else if (element.isConnected) attached = true;
    });
    removal.observe(doc,{childList:true,subtree:true});
    const root = element.getRootNode();
    if (root !== doc) removal.observe(root,{childList:true,subtree:true});
  }
  return handle;
}
