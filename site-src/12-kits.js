// Club collections share their artwork with downloadable kits and photo references.
function teamJersey(team, size = 64, variant = 'home') {
  return KITS.renderKit(team, variant, { width: size, full: false })
}

function renderKitCollection(main, team) {
  const section = h('section', 'kit-collection section')
  section.setAttribute('aria-label', 'Club kits')
  section.innerHTML = '<div class="kit-heading"><div><h2>Club collection</h2><p>Home, away &amp; third · Shirts, shorts and socks</p></div><div class="kit-view" role="group" aria-label="Kit view"><button type="button" data-view="front" aria-pressed="true">Front</button><button type="button" data-view="back" aria-pressed="false">Back</button></div></div>'
  const grid = h('div', 'kit-grid')
  let view = 'front'
  const cards = KITS.VARIANTS.map((variant, index) => {
    const kit = KITS.getKit(team, variant)
    const card = h('article', 'kit-card')
    const stage = h('div', 'kit-stage')
    stage.innerHTML = '<span class="kit-edition">0' + (index + 1) + ' / ' + kit.label.toUpperCase() + '</span>' + KITS.renderKit(team, variant, { width: 210 })
    const info = h('div', 'kit-info')
    const title = h('h3'); title.textContent = kit.label + ' kit'
    const design = h('p'); design.textContent = kit.design
    const swatches = h('div', 'kit-swatches')
    for (const [label, color] of [['Shirt', kit.base], ['Trim', kit.trim], ['Shorts', kit.shorts]]) {
      const swatch = h('span'); swatch.style.background = color
      swatch.title = label + ': ' + color
      swatch.setAttribute('aria-label', swatch.title)
      swatch.setAttribute('role', 'img')
      swatches.appendChild(swatch)
    }
    const download = h('button', 'kit-download', 'Download kit')
    download.type = 'button'
    download.setAttribute('aria-label', 'Download ' + kit.label.toLowerCase() + ' kit')
    download.onclick = () => {
      const svg = KITS.renderKit(team, variant, { view, width: 1200 })
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = (team.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'club') + '-' + variant + '-' + view + '.svg'
      document.body.appendChild(link); link.click(); link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    const footer = h('div', 'kit-footer'); footer.append(swatches, download)
    info.append(title, design, footer); card.append(stage, info); grid.appendChild(card)
    return { stage, variant }
  })
  section.querySelectorAll('[data-view]').forEach(button => {
    button.onclick = () => {
      view = button.dataset.view
      section.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button)))
      for (const { stage, variant } of cards) {
        stage.querySelector('svg').remove()
        stage.insertAdjacentHTML('beforeend', KITS.renderKit(team, variant, { view, width: 210 }))
      }
    }
  })
  section.appendChild(grid)
  main.appendChild(section)
}
