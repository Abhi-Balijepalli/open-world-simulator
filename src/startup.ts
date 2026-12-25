// Keep the launch surface independent of Three and all the city data.
const steps = {
  engine: 'Starting flight systems',
  graphics: 'Initializing graphics',
  city: 'Building Seattle',
  streets: 'Preparing streets and traffic',
  assets: 'Loading textures and pilot',
  shaders: 'Compiling shaders',
  frame: 'Rendering first frame',
}

export async function prepare(step: keyof typeof steps, renderer?: string) {
  const total = Object.keys(steps).length
  const index = Object.keys(steps).indexOf(step) + 1
  const track = document.querySelector<HTMLElement>('#arrival .stepTrack')!
  const label = steps[step]
  performance.mark('emerald:' + step)
  document.getElementById('arrivalStatus')!.textContent = label
  document.getElementById('stepCount')!.textContent = `0${index} / 0${total}`
  track.setAttribute('aria-valuemax', String(total))
  track.setAttribute('aria-valuenow', String(index))
  track.setAttribute('aria-valuetext', `${label}, step ${index} of ${total}`)
  document.getElementById('stepFill')!.style.transform = `scaleX(${index / total})`
  if (renderer) document.getElementById('activeApi')!.textContent = renderer
  // Present each label before starting its synchronous work. No timed progress.
  await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
}
