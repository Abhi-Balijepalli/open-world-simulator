// The accent 3.42 seconds into the second clip meets the turn at 3.95.
// Use the same lead-in for a muted flight or the bundled greeting.
export const scoreDelay = 3.95 - 3.42
export const openingLead = 6.589 - scoreDelay

export function shouldOpen(params: URLSearchParams, reduced: boolean) {
  if (['inspect', 'section', 'cleanup'].some((k) => params.has(k)) || params.get('start'))
    return false
  if (params.has('intro')) return params.get('intro') !== '0'
  return !reduced && !params.has('autoplay') && !params.has('qa')
}
