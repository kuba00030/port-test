export type Section = 'overview' | 'port-calls' | 'electrical'

export function sectionLink(section: Section, chargerId?: string) {
  return `#${section}${chargerId ? `/${encodeURIComponent(chargerId)}` : ''}`
}

export function readDestination(): { section: Section; chargerId?: string } {
  const [section, chargerId] = window.location.hash.slice(1).split('/')
  switch (section) {
    case 'port-calls':
      return { section }
    case 'electrical':
      try {
        return { section, chargerId: chargerId && decodeURIComponent(chargerId) }
      } catch {
        return { section }
      }
    default:
      return { section: 'overview' }
  }
}
