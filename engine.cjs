// CommonJS and browser host. The module has zero imports. Each request gets
// a fresh instance, keeping long-running editors independent of input history.
function createEngine(wasm) {
  const module = new WebAssembly.Module(wasm)
  const encoder = new TextEncoder()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  return function chartur(spec, csv = '', format = 'svg') {
    const options = typeof spec === 'string' ? spec : JSON.stringify(spec, (_, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Non-finite number')
      return value
    })
    if (typeof options !== 'string' || typeof csv !== 'string') throw Error('Expected a chart specification and optional CSV text')
    const request = encoder.encode(options), rows = encoder.encode(csv)
    if (request.length + rows.length > 4194304) throw Error('Chart inputs are limited to 4 MiB')
    const e = new WebAssembly.Instance(module).exports
    e.__wasm_call_ctors?.()
    function allocate(n) {
      const ptr = e.blood_alloc(Math.max(1, n), 16) >>> 0
      if (!ptr) throw Error('Unable to allocate memory for this chart')
      return ptr
    }
    function input(data) {
      const ptr = allocate(data.length)
      new Uint8Array(e.memory.buffer, ptr, data.length).set(data)
      return [ptr, data.length]
    }
    const a = input(request), b = input(rows)
    let capacity = Math.min(16777216, 49152 + 6*(request.length + rows.length))
    let out = allocate(capacity)
    const inspect = format === 'inspect' || format === 'positions'
    if (!inspect && !['svg','html','fit','table'].includes(format)) throw Error('Unknown Chartur output format')
    const render = format === 'fit' ? e.chartur_fit : format === 'html' ? e.chartur_html :
      inspect ? e.chartur_render_inspect : format === 'table' ? e.chartur_render_table : e.chartur_render
    const args = inspect ? [Number(format === 'inspect')] : []
    let size = render(...a, ...b, out, capacity, ...args)
    if (size < 0 && size >= -33554432) {
      capacity = -size
      out = allocate(capacity)
      size = render(...a, ...b, out, capacity, ...args)
    }
    if (size <= 0) throw Error('Invalid input or chart exceeds the 32 MiB output limit')
    const result = new Uint8Array(e.memory.buffer, out, size)
    const split = result.indexOf(10)
    const report = JSON.parse(decoder.decode(result.subarray(0, split)))
    if (report.error) throw Error(report.error)
    if (format === 'fit') return report
    if (format === 'html') return {html: decoder.decode(result.subarray(split+1))}
    if (format === 'table' || inspect) {
      const end = split + 1 + report.bytes
      const output = {svg: decoder.decode(result.subarray(split+1,end)), report}
      if (format !== 'positions') output.table = decoder.decode(result.subarray(end))
      if (inspect) {
        output.inspection = report.inspection
        delete report.inspection
      }
      return output
    }
    return {svg: decoder.decode(result.subarray(split+1)), report}
  }
}
if (typeof module !== 'undefined') module.exports = { createEngine }
