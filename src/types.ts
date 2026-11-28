import { t } from './i18n'

export type Sex = 'M' | 'F' | 'U'

export interface LifeEvent {
  date: string // free text: "1899-03-14", "около 1890", "до 1905"
  place: string
}

export interface Person {
  id: string
  firstName: string
  lastName: string
  patronymic: string
  maidenName: string
  altNames: string // other spellings, comma separated
  sex: Sex
  birth: LifeEvent
  baptism: LifeEvent
  death: LifeEvent
  occupation: string
  notes: string
  fatherId: string | null
  motherId: string | null
  spouseIds: string[]
  photoDocId: string | null
}

export type DocKind = 'birth' | 'baptism' | 'marriage' | 'death' | 'census' | 'photo' | 'other'

export interface DocMeta {
  id: string
  personIds: string[]
  title: string
  kind: DocKind
  archive: string // archive name
  reference: string // fond / opis / delo / sheet
  url: string // online source
  transcription: string
  sourceId?: string | null // optional link to a Source the evidence was taken from
  sourcePage?: string // where exactly in the source: page, entry no., URL fragment
  fileName: string
  mime: string
  size: number
  addedAt: string
}

export type SourceKind = 'archive' | 'book' | 'periodical' | 'website' | 'database' | 'family' | 'oral' | 'other'
export const SOURCE_KINDS: SourceKind[] = ['archive', 'book', 'periodical', 'website', 'database', 'family', 'oral', 'other']

/** Where evidence came from. One source can back many documents. */
export interface Source {
  id: string
  kind: SourceKind
  title: string
  author: string // author, compiler or informant
  publisher: string // publisher / repository / holder
  year: string
  url: string
  notes: string
}

export function newSource(patch: Partial<Source> = {}): Source {
  return { id: newId('s'), kind: 'other', title: '', author: '', publisher: '', year: '', url: '', notes: '', ...patch }
}

export function sourceLabel(s: Source | undefined): string {
  if (!s) return ''
  return s.title || [s.author, s.publisher].filter(Boolean).join(', ') || '…'
}

export interface Project {
  format: 'genealogy-project'
  version: 1
  title: string
  people: Record<string, Person>
  docs: Record<string, DocMeta>
  sources: Record<string, Source>
  focusId: string | null
  updatedAt: string
}

export const emptyEvent = (): LifeEvent => ({ date: '', place: '' })

export function newId(prefix: string): string {
  const r = crypto.getRandomValues(new Uint32Array(2))
  return prefix + r[0].toString(36) + r[1].toString(36)
}

export function newPerson(patch: Partial<Person> = {}): Person {
  return {
    id: newId('p'),
    firstName: '',
    lastName: '',
    patronymic: '',
    maidenName: '',
    altNames: '',
    sex: 'U',
    birth: emptyEvent(),
    baptism: emptyEvent(),
    death: emptyEvent(),
    occupation: '',
    notes: '',
    fatherId: null,
    motherId: null,
    spouseIds: [],
    photoDocId: null,
    ...patch,
  }
}

export function emptyProject(): Project {
  return {
    format: 'genealogy-project',
    version: 1,
    title: t('app.defaultTitle'),
    people: {},
    docs: {},
    sources: {},
    focusId: null,
    updatedAt: new Date().toISOString(),
  }
}

export function fullName(p: Person | undefined): string {
  if (!p) return ''
  const n = [p.lastName, p.firstName, p.patronymic].filter(Boolean).join(' ')
  return n || '—'
}

/** Fill fields added in later versions so older saved projects keep working. */
export function normalizeProject(p: Project): Project {
  return { ...p, sources: p.sources ?? {} }
}

export function years(p: Person): string {
  const y = (s: string) => {
    const m = s.match(/\d{4}/)
    return m ? (/(около|близько|~|ок\.|c\.|abt|about|circa)/i.test(s) ? '~' : '') + m[0] : s ? '?' : ''
  }
  const b = y(p.birth.date || p.baptism.date)
  const d = y(p.death.date)
  if (!b && !d) return ''
  return `${b || '?'} – ${d}`
}

export function childrenOf(project: Project, id: string): Person[] {
  return Object.values(project.people)
    .filter((c) => c.fatherId === id || c.motherId === id)
    .sort((a, b) => (a.birth.date || '').localeCompare(b.birth.date || ''))
}
