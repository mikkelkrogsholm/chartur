const fields = ['type','title','subtitle','source','theme','x','y','unit','height','scale','locale','facet-by']
const inputs = ['data','format','spec']
const limit = 4194304

async function loadText(url,signal) {
  const response = await fetch(url,{signal})
  if (!response.ok) throw Error('Chart data returned HTTP ' + response.status)
  if (Number(response.headers.get('content-length')) > limit) throw Error('Chart data exceeds 4 MiB')
  const reader = response.body?.getReader()
  if (!reader) throw Error('Missing chart data')
  const decoder = new TextDecoder('utf-8',{fatal:true})
  let bytes = 0, text = ''
  try {
    while (true) {
      const {done,value} = await reader.read()
      if (done) return text + decoder.decode()
      if ((bytes += value.length) > limit) throw Error('Chart data exceeds 4 MiB')
      text += decoder.decode(value,{stream:true})
    }
  } finally { reader.cancel().catch(()=>{}) }
}

class CharturChart extends HTMLElement {
  static get observedAttributes() { return [...inputs,...fields,'table','inspect','link'] }
  constructor() {
    super()
    const root = this.attachShadow({mode:'open'})
    root.innerHTML = '<style>:host{display:block;min-width:0}:host([hidden]){display:none}</style><div part="chart"></div><div part="status" role="status"></div>'
    this._host = root.querySelector('div')
    this._status = root.lastElementChild
    this._media = matchMedia('(prefers-color-scheme: dark)')
    this._theme = () => { if(this.getAttribute('theme')==='auto') this._queue() }
    this._observe = new MutationObserver(()=>this._queue())
  }
  connectedCallback() {
    this._observe.observe(this,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['type']})
    this._media.addEventListener('change',this._theme)
    this._queue()
  }
  disconnectedCallback() {
    this._observe.disconnect()
    this._media.removeEventListener('change',this._theme)
    this._request?.abort()
    this._chart?.destroy()
    this._chart = this._cache = null
  }
  attributeChangedCallback(name,oldValue,value) {
    if (oldValue !== value && this.isConnected && this._host) this._queue()
  }
  _queue() {
    if (this._queued) return
    this._queued = true
    queueMicrotask(()=>{
      this._queued = false
      if (this.isConnected) this._draw()
    })
  }
  get report() { return this._chart?.report ?? null }
  get error() { return this._error ?? null }
  refresh() {
    this._cache = null
    if (this.isConnected) this._queue()
  }
  toSVG() {
    const svg = this._host.querySelector('svg')
    if (!svg) throw Error('No chart available')
    const copy = svg.cloneNode(true)
    copy.removeAttribute('style')
    return new XMLSerializer().serializeToString(copy)
  }
  _fail(error,resize=false) {
    // A resize failure leaves the matching drawing and data intact.
    if (!resize) mounts.get(this._host)?.clearData()
    this._error = error
    this._status.textContent = (this.report ? 'Showing previous chart. ' : '') + error.message
    this.dispatchEvent(new CustomEvent('chartur-error',{detail:error,bubbles:true}))
  }
  async _draw() {
    this._request?.abort()
    const controller = this._request = new AbortController()
    const {signal} = controller
    this._status.textContent = this.report ? '' : 'Loading chart…'
    try {
      const url = this.getAttribute('data')
      const scripts = this.querySelectorAll(':scope > script[type="text/csv"], :scope > script[type="application/json"]')
      if (scripts.length + Number(url!==null) !== 1) throw Error('Provide one data URL or one inline CSV or JSON script.')
      const inline = scripts[0]
      let text, format
      if (inline) {
        text = inline.textContent.trim()
        format = inline.type === 'text/csv' ? 'csv' : 'json'
      } else {
        if (!url.trim()) throw Error('Missing data URL')
        const src = new URL(url,this.baseURI)
        if (!['http:','https:'].includes(src.protocol)) throw Error('Use HTTP(S) for data URLs or inline the data for offline use.')
        format = this.getAttribute('format') || (/\.json$/i.test(src.pathname) ? 'json':'csv')
        if (this._inspect && this._cache?.src !== src.href) mounts.get(this._host)?.clearData()
        text = this._cache?.src === src.href ? this._cache.text : await loadText(src,signal)
        if (signal.aborted) return
        this._cache = {src:src.href,text}
      }
      if (!text.trim()) throw Error('Empty chart data')
      if (!['csv','json'].includes(format)) throw Error('Expected csv or json')
      const csv = format === 'csv' ? text : ''
      if (!csv && this.hasAttribute('spec')) throw Error('Use spec only with CSV data')
      const raw = csv ? this.getAttribute('spec') ?? '{}' : text
      const overrides = {}
      for (const key of fields) if (this.hasAttribute(key)) {
        let value = this.getAttribute(key)
        if (key === 'theme' && value === 'auto') value = this._media.matches ? 'night' : 'paper'
        if (key === 'theme' && value === 'editorial') value = 'paper'
        overrides[key==='facet-by'?'facetBy':key] = key==='height'?Number(value):value
      }
      let spec = raw
      if (Object.keys(overrides).length) {
        if (!csv) render(raw)
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed!=='object' || Array.isArray(parsed)) throw Error('Expected a chart object')
        spec = {...parsed,...overrides}
      }
      const table = this.hasAttribute('table')
      const link = this.getAttribute('link') ?? undefined
      const inspect = this.hasAttribute('inspect') || link!==undefined
      if (this._chart && this._table === table && this._inspect === inspect && this._link === link) this._chart.update(spec,csv)
      else this._chart = mount(this._host,spec,{csv,table,inspect,link,onError:e=>this._fail(e,true)})
      this._table = table
      this._inspect = inspect
      this._link = link
      this._error = null
      this._status.textContent = ''
      this.dispatchEvent(new CustomEvent('chartur-ready',{detail:this.report,bubbles:true}))
    } catch (error) { if (!signal.aborted) this._fail(error) }
  }
}
customElements.define('chartur-chart',CharturChart)
