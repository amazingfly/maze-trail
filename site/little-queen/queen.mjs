const player = document.querySelector('#player')
const playing = document.querySelector('#now-playing')
const library = document.querySelector('#library')
const status = document.querySelector('#status')
let selectedButton
let selectedId
let displayed

function selectClip(run, clip, button, start = false) {
  if (selectedButton) selectedButton.setAttribute('aria-pressed', 'false')
  selectedButton = button
  selectedId = clip.id
  button.setAttribute('aria-pressed', 'true')
  const label = run.title + ' · ' + clip.title
  player.setAttribute('aria-label', label)
  playing.textContent = label
  status.hidden = true
  player.poster = clip.poster
  player.src = clip.video
  if (start) {
    player.scrollIntoView({ block: 'nearest' })
    player.focus({ preventScroll: true })
    player.play().catch(() => {})
  }
}

function add(parent, tag, text, className) {
  const element = document.createElement(tag)
  if (text) element.textContent = text
  if (className) element.className = className
  parent.append(element)
  return element
}

function showLibrary(runs) {
  library.replaceChildren()
  let firstClip
  let currentClip
  for (const run of runs) {
    const section = add(library, 'section', '', 'library-section')
    const heading = add(section, 'h2', run.title)
    heading.id = `run-${run.id}`
    section.setAttribute('aria-labelledby', heading.id)
    const list = add(section, 'ul', '', 'clips')
    for (const clip of run.clips) {
      const item = add(list, 'li')
      const card = add(item, clip.video ? 'button' : 'div', '', 'clip')
      const thumbnail = add(card, 'span', '', 'clip-image')
      if (clip.poster) {
        const image = add(thumbnail, 'img')
        image.src = clip.poster
        image.alt = ''
        image.loading = 'lazy'
      }
      const icon = add(thumbnail, 'span', clip.video ? '▶' : '◷', 'clip-icon')
      icon.setAttribute('aria-hidden', 'true')
      add(card, 'span', clip.title)
      if (clip.video) {
        if (clip.status) add(card, 'small', clip.status)
        card.type = 'button'
        card.setAttribute('aria-pressed', 'false')
        card.addEventListener('click', () => selectClip(run, clip, card, true))
        firstClip ??= [run, clip, card]
        if (clip.id === selectedId) currentClip = [run, clip, card]
      } else {
        add(card, 'small', 'Rendering')
      }
    }
  }
  if (currentClip && (!player.paused || player.getAttribute('src') === currentClip[1].video)) {
    selectedButton = currentClip[2]
    selectedButton.setAttribute('aria-pressed', 'true')
  } else if (currentClip || firstClip) selectClip(...(currentClip ?? firstClip))
  else status.textContent = 'Videos are rendering.'
}

player.addEventListener('error', () => {
  status.hidden = false
  status.textContent = 'This video couldn’t load. Try another view.'
})

async function refreshLibrary() {
  try {
    // Pages can serve the same manifest from its CDN after a deploy.
    const response = await fetch(`./videos.json?check=${Date.now()}`, { cache: 'no-store' })
    if (!response.ok) throw new Error('Video library unavailable')
    const concerts = (await response.json()).filter(run => run.id === 'worldgen-concert')
    if (!concerts.length) throw new Error('Concerts unavailable')
    const latest = JSON.stringify(concerts)
    if (latest !== displayed) {
      showLibrary(concerts)
      displayed = latest
    }
  } catch {
    if (!displayed) status.textContent = 'Videos couldn’t load. Retrying…'
  }
}

await refreshLibrary()
setInterval(() => {
  if (!document.hidden) refreshLibrary()
}, 60_000)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshLibrary()
})
