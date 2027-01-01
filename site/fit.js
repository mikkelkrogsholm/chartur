// The table remains readable even when the interactive renderer is unavailable.
const rows = [...document.querySelectorAll('#districts tbody tr')]
const data = {
  title: 'Cycle trips by district',
  categories: rows.map(row => row.cells[0].textContent),
  series: [{ name: 'Morning', values: rows.map(row => Number(row.cells[1].textContent)) }]
}
const container = document.querySelector('#fit-chart')
const summary = document.querySelector('#fit-summary')
const dimensions = document.querySelector('#fit-size')
const save = document.querySelector('#fit-save')
const buttons = document.querySelectorAll('#fit [data-view]')
const size = ({ width, height }) => width + ' × ' + height + ' px'

async function start() {
  const { fit, render } = await import('./chartur.mjs')
  let selected = 'bars'
  function show(view) {
    // Limit the starting chart to a narrow column. Never scale down the SVG.
    const width = Math.max(320, Math.min(480, container.clientWidth))
    const spec = { ...data, type: view === 'bars' ? 'horizontal' : 'bar', width, height: 340 }
    const plan = fit(spec)
    const result = render(view === 'fit' ? { ...spec, ...plan.recommended } : spec)
    const { report, svg } = result
    const { fullCategories, totalCategories } = report.coverage
    const scroll = report.width > container.clientWidth
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
    container.replaceChildren(document.importNode(root, true))
    if (selected !== view) container.scrollLeft = 0
    container.tabIndex = scroll ? 0 : -1
    selected = view
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.view === view))
    dimensions.textContent = size(report)
    const count = document.createElement('strong')
    count.textContent = fullCategories + ' of ' + totalCategories + ' names in full.'
    const unchanged = plan.recommended.width === spec.width && plan.recommended.height === spec.height
    const action = view === 'fit' ? 'Recommended size ' + size(plan.recommended) + '.' :
      unchanged ? 'Chartur keeps this size.' : 'Chartur recommends ' + size(plan.recommended) + '.'
    summary.replaceChildren(count, ' ' + action,
      plan.fullCoverage ? '' : ' Some labels still do not fit.',
      scroll ? ' Scroll sideways to see the full chart.' : '')
    save.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    save.download = 'districts-' + view + '.svg'
    save.hidden = false
  }
  show(selected)
  for (const button of buttons) {
    button.disabled = false
    button.onclick = () => show(button.dataset.view)
  }
  let width = container.clientWidth
  new ResizeObserver(() => {
    if (width === container.clientWidth) return
    width = container.clientWidth
    show(selected)
  }).observe(container)
}

// Load the planner only as the section comes into view.
const loader = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return
  loader.disconnect()
  start().catch(() => { summary.textContent = 'Chart unavailable. Open the data table to see all six districts.' })
}, { rootMargin: '250px' })
loader.observe(container)
