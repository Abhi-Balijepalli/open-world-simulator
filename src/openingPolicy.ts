export function shouldOpen(params: URLSearchParams, reduced: boolean) {
  if (['inspect', 'section', 'cleanup'].some((k) => params.has(k)) || params.get('start'))
    return false
  if (params.has('intro')) return params.get('intro') !== '0'
  return !reduced && !params.has('autoplay') && !params.has('qa')
}
