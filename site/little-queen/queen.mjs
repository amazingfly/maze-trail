const player = document.querySelector('#player')
const playing = document.querySelector('#now-playing')
const library = document.querySelector('#library')
const status = document.querySelector('#status')
let selectedButton

function selectClip(run, clip, button, start = false) {
  if (selectedButton) selectedButton.setAttribute('aria-pressed', 'false')
  selectedButton = button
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
  let firstClip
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
      } else {
        add(card, 'small', 'Rendering')
      }
    }
  }
  if (firstClip) selectClip(...firstClip)
  else status.textContent = 'Videos are rendering.'
}

player.addEventListener('error', () => {
  status.hidden = false
  status.textContent = 'This video couldn’t load. Try another view.'
})

try {
  const response = await fetch('./videos.json', { cache: 'no-cache' })
  if (!response.ok) throw new Error('Video library unavailable')
  showLibrary(await response.json())
} catch {
  status.textContent = 'Videos couldn’t load. Refresh to try again.'
}
