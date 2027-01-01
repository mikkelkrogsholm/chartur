import './chartur.js'
const host = document.querySelector('#chart')
const save = document.querySelector('#save')
const examples = await (await fetch('./grammar-examples.json')).json()
const buttons = document.querySelectorAll('button[data-id]')
const chart = document.createElement('chartur-chart')
const input = document.createElement('script')
input.type = 'application/json'
chart.append(input)
function show(selected) {
  const id = Number(selected.dataset.id)
  input.textContent = JSON.stringify({ ...examples[id], height: id === 1 ? 990 : 455 })
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === selected))
  save.download = 'chartur-' + selected.textContent.toLowerCase() + '.svg'
}
chart.addEventListener('chartur-ready', () => { save.hidden = false })
save.onclick = () => {
  save.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(chart.toSVG())
}
for (const button of buttons) button.onclick = () => show(button)
show(buttons[0])
host.replaceChildren(chart)
