import { mount } from './chartur.mjs'
const host = document.querySelector('#chart')
const save = document.querySelector('#save')
const examples = await (await fetch('./grammar-examples.json')).json()
const buttons = document.querySelectorAll('button[data-id]')
let chart
function show(selected) {
  const id = Number(selected.dataset.id)
  const spec = { ...examples[id], height: id === 1 ? 990 : 455 }
  if (chart) chart.update(spec)
  else chart = mount(host, spec)
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === selected))
  save.download = 'chartur-' + selected.textContent.toLowerCase() + '.svg'
  save.hidden = false
}
save.onclick = () => {
  save.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(host.querySelector('svg')))
}
for (const button of buttons) button.onclick = () => show(button)
show(buttons[0])
