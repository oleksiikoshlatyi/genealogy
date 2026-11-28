import { t } from './i18n'
import { getNameMode } from './names'

export type Sex = 'M' | 'F' | 'U'
export type LifeStatus = 'alive' | 'deceased' | 'unknown'

export interface LifeEvent {
  date: string // free text: "1899-03-14", "около 1890", "до 1905"
  place: string
}

/** One way of writing a person's name. */
export interface NameForm {
  lastName: string
  firstName: string
  patronymic: string
  maidenName: string
  lang: string // optional: language / script of this spelling
}

export const emptyName = (): NameForm => ({ lastName: '', firstName: '', patronymic: '', maidenName: '', lang: '' })

export interface Person {
  id: string
  firstName: string
  lastName: string
  patronymic: string
  maidenName: string
  altNames: string // other spellings, comma separated
  nameLang: string // language / script of the original (document) spelling
  alt: NameForm // alternative spelling (e.g. modern / translated)
  sex: Sex
  status: LifeStatus
  birth: LifeEvent
  baptism: LifeEvent
  death: LifeEvent
  occupation: string
  residence: string // place of residence
  estate: string // social estate / class (сословие), GEDCOM CAST
  religion: string // GEDCOM RELI
  notes: string
  fatherId: string | null
  motherId: string | null
  spouseIds: string[]
  photoDocId: string | null
  /** how well the link to the parents is proven (GPS) and the written reasoning */
  parentsProof?: { status: '' | 'proven' | 'probable' | 'possible' | 'disproven'; note: string }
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
  // Genealogical Proof Standard classification (all optional)
  sourceType?: '' | 'original' | 'derivative' | 'authored' // original record / copy, extract, index / compiled work
  info?: '' | 'primary' | 'secondary' | 'unknown' // informant had first-hand knowledge?
  evidence?: '' | 'direct' | 'indirect' | 'negative' // for the parentage question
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
  /** what tree cards show (missing keys = defaults) */
  cardFields?: CardFields
  /** marriage events keyed by marriageKey(a, b) */
  marriages?: Record<string, Marriage>
}

/** A marriage of two people (the spouse link itself lives in Person.spouseIds). */
export interface Marriage {
  date: string // free text like LifeEvent.date
  place: string
  divorceDate: string
}
export const emptyMarriage = (): Marriage => ({ date: '', place: '', divorceDate: '' })
/** Order-independent key of a couple. */
export const marriageKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
export const getMarriage = (p: Project, a: string, b: string): Marriage => ({ ...emptyMarriage(), ...(p.marriages?.[marriageKey(a, b)] ?? {}) })
/** "26.01.1914, с. Ясенево; развод 1930" for display. */
export function marriageLine(m: Marriage): string {
  const main = [displayDate(m.date), m.place.trim()].filter(Boolean).join(', ')
  const div = m.divorceDate.trim() ? `${t('marr.divorced')} ${displayDate(m.divorceDate)}` : ''
  return [main, div].filter(Boolean).join('; ')
}
export const hasMarriageData = (m: Marriage) => !!(m.date.trim() || m.place.trim() || m.divorceDate.trim())

export type CardFieldKey =
  | 'photo'
  | 'altName'
  | 'maidenName'
  | 'birthDate'
  | 'birthPlace'
  | 'deathDate'
  | 'deathPlace'
  | 'residence'
  | 'estate'
  | 'religion'
  | 'occupation'
  | 'spouse'
  | 'status'
  | 'docs'
  | 'siblings'
export type CardFields = Record<CardFieldKey, boolean>

/** Settings dialog groups, in display order. */
export const CARD_FIELD_GROUPS: { group: string; keys: CardFieldKey[] }[] = [
  { group: 'cf.gName', keys: ['altName', 'maidenName'] },
  { group: 'cf.gEvents', keys: ['birthDate', 'birthPlace', 'deathDate', 'deathPlace'] },
  { group: 'cf.gFacts', keys: ['residence', 'estate', 'religion', 'occupation'] },
  { group: 'cf.gOther', keys: ['spouse', 'photo', 'status', 'docs'] },
  { group: 'cf.gTree', keys: ['siblings'] },
]

export const defaultCardFields = (): CardFields => ({
  photo: true,
  altName: false,
  maidenName: false,
  birthDate: true,
  birthPlace: true,
  deathDate: true,
  deathPlace: false,
  residence: false,
  estate: false,
  religion: false,
  occupation: false,
  spouse: true,
  status: true,
  docs: true,
  siblings: true,
})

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
    nameLang: '',
    alt: emptyName(),
    sex: 'U',
    status: 'unknown',
    birth: emptyEvent(),
    baptism: emptyEvent(),
    death: emptyEvent(),
    occupation: '',
    residence: '',
    estate: '',
    religion: '',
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
    cardFields: defaultCardFields(),
    marriages: {},
  }
}

export const origForm = (p: Person): NameForm => ({ lastName: p.lastName, firstName: p.firstName, patronymic: p.patronymic, maidenName: p.maidenName, lang: p.nameLang ?? '' })
export const hasName = (n: NameForm | undefined) => !!n && !!(n.lastName || n.firstName || n.patronymic || n.maidenName)
export const joinName = (n: NameForm) => [n.lastName, n.firstName, n.patronymic].filter(Boolean).join(' ')

/** Name form to display under the current mode; falls back to the original when there is no alternative. */
export function shownForm(p: Person): NameForm {
  return getNameMode() === 'alt' && hasName(p.alt) ? p.alt : origForm(p)
}
/** The other form (for a secondary line on the card), or null if there is none. */
export function otherForm(p: Person): NameForm | null {
  if (!hasName(p.alt)) return null
  return getNameMode() === 'alt' ? origForm(p) : p.alt
}

export function fullName(p: Person | undefined): string {
  if (!p) return ''
  return joinName(shownForm(p)) || '—'
}

/** Text to search in: every spelling of the name. */
export function searchText(p: Person): string {
  return [joinName(origForm(p)), p.maidenName, joinName(p.alt ?? emptyName()), p.alt?.maidenName, p.altNames].filter(Boolean).join(' ').toLowerCase()
}

/** Fill fields added in later versions so older saved projects keep working. */
export function normalizeProject(p: Project): Project {
  const people: Record<string, Person> = {}
  for (const [id, x] of Object.entries(p.people ?? {})) {
    const rawStatus = x.status
    const status: LifeStatus = rawStatus === 'alive' || rawStatus === 'deceased' || rawStatus === 'unknown' ? rawStatus : 'unknown'
    people[id] = {
      ...x,
      status,
      nameLang: x.nameLang ?? '',
      alt: { ...emptyName(), ...(x.alt ?? {}) },
      residence: x.residence ?? '',
      estate: x.estate ?? '',
      religion: x.religion ?? '',
    }
  }
  return { ...p, people, sources: p.sources ?? {}, cardFields: { ...defaultCardFields(), ...(p.cardFields ?? {}) }, marriages: p.marriages ?? {} }
}

/** Effective life status: explicit choice, or deceased if death date/place is filled. */
export function lifeStatus(p: Person): LifeStatus {
  if (p.status === 'alive' || p.status === 'deceased') return p.status
  if (p.death.date.trim() || p.death.place.trim()) return 'deceased'
  return 'unknown'
}

export function years(p: Person): string {
  const y = (s: string) => {
    const m = s.match(/\d{4}/)
    return m ? (/(около|близько|~|ок\.|c\.|abt|about|circa)/i.test(s) ? '~' : '') + m[0] : s ? '?' : ''
  }
  const b = y(p.birth.date || p.baptism.date)
  const d = y(p.death.date)
  if (!b && !d) return ''
  if (d) return `${b || '?'} – ${d}`
  return lifeStatus(p) === 'deceased' ? `${b} – ?` : b
}

/** Free-text date for display: ISO parts become DD.MM.YYYY / MM.YYYY, everything else stays as typed. */
export function displayDate(s: string): string {
  return s
    .trim()
    .replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3.$2.$1')
    .replace(/(\d{4})-(\d{2})(?![\d-])/g, '$2.$1')
}

export function childrenOf(project: Project, id: string): Person[] {
  return Object.values(project.people)
    .filter((c) => c.fatherId === id || c.motherId === id)
    .sort((a, b) => (a.birth.date || '').localeCompare(b.birth.date || ''))
}
