import { t } from './i18n'
// GEDCOM 5.5.1 import / export — runs entirely in the browser.
import { getMarriage, marriageKey, emptyProject, lifeStatus, newPerson, newSource, SOURCE_KINDS, type LifeEvent, type Person, type Project, type SourceKind } from './types'
import { extOf } from './store'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** free-text date → GEDCOM date */
export function toGedDate(s: string): string {
  const v = s.trim()
  if (!v) return ''
  let prefix = ''
  if (/^(около|ок\.|близько|бл\.|~|прибл|circa|c\.|abt|about)/i.test(v)) prefix = 'ABT '
  else if (/^(до|before|bef)/i.test(v)) prefix = 'BEF '
  else if (/^(после|після|after|aft)/i.test(v)) prefix = 'AFT '
  let m = v.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (m && MONTHS[+m[2] - 1]) return `${prefix}${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`
  m = v.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/)
  if (m && MONTHS[+m[2] - 1]) return `${prefix}${+m[1]} ${MONTHS[+m[2] - 1]} ${m[3]}`
  m = v.match(/(\d{4})-(\d{2})(?!-)/)
  if (m && MONTHS[+m[2] - 1]) return `${prefix}${MONTHS[+m[2] - 1]} ${m[1]}`
  m = v.match(/\d{4}/)
  if (m) return `${prefix}${m[0]}`
  return `(${v})`
}

/** GEDCOM date → our free-text date */
export function fromGedDate(s: string): string {
  let v = s.trim()
  if (!v) return ''
  if (/^\(.*\)$/.test(v)) return v.slice(1, -1)
  let prefix = ''
  const pm = v.match(/^(ABT|CAL|EST|BEF|AFT)\s+/i)
  if (pm) {
    const w = { ABT: 'date.abt', CAL: 'date.abt', EST: 'date.abt', BEF: 'date.bef', AFT: 'date.aft' }[pm[1].toUpperCase()]!
    prefix = t(w) + ' '
    v = v.slice(pm[0].length)
  }
  const m = v.match(/^(?:(\d{1,2})\s+)?([A-Z]{3})\s+(\d{4})$/i)
  if (m) {
    const mon = MONTHS.indexOf(m[2].toUpperCase()) + 1
    if (mon > 0) return prefix + `${m[3]}-${String(mon).padStart(2, '0')}` + (m[1] ? `-${m[1].padStart(2, '0')}` : '')
  }
  return prefix + v
}

// ---------------- export ----------------

function textLines(level: number, tag: string, text: string): string[] {
  const parts = text.replace(/\r/g, '').split('\n')
  const out: string[] = []
  parts.forEach((part, i) => {
    const chunks = part.match(/.{1,200}/gu) ?? ['']
    chunks.forEach((c, j) => {
      if (i === 0 && j === 0) out.push(`${level} ${tag} ${c}`.trimEnd())
      else out.push(`${level + 1} ${j === 0 ? 'CONT' : 'CONC'} ${c}`.trimEnd())
    })
  })
  return out
}

export function exportGedcom(p: Project, opts: { docPath?: (docId: string) => string | undefined } = {}): string {
  const L: string[] = ['0 HEAD', '1 SOUR GENEALOGY-EDITOR', '2 NAME Genealogy editor', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8']
  const people = Object.values(p.people)
  const iref = new Map(people.map((x, i) => [x.id, `@I${i + 1}@`]))

  // families: every (father, mother) couple of children + every spouse pair
  const fams = new Map<string, { h: string | null; w: string | null; kids: string[] }>()
  const famKey = (a: string | null, b: string | null) => `${a ?? ''}|${b ?? ''}`
  const ensure = (h: string | null, w: string | null) => {
    const k = famKey(h, w)
    if (!fams.has(k)) fams.set(k, { h, w, kids: [] })
    return fams.get(k)!
  }
  for (const x of people) {
    for (const s of x.spouseIds) {
      const o = p.people[s]
      if (!o) continue
      const [h, w] = x.sex === 'F' || (o.sex === 'M' && x.sex !== 'M') ? [o.id, x.id] : [x.id, o.id]
      ensure(h, w)
    }
  }
  for (const x of people) {
    if (!x.fatherId && !x.motherId) continue
    ensure(x.fatherId && p.people[x.fatherId] ? x.fatherId : null, x.motherId && p.people[x.motherId] ? x.motherId : null).kids.push(x.id)
  }
  const famList = [...fams.values()]
  const fref = famList.map((_, i) => `@F${i + 1}@`)
  const sources = Object.values(p.sources ?? {})
  const sref = new Map(sources.map((x, i) => [x.id, `@S${i + 1}@`]))

  const ev = (tag: string, e: LifeEvent) => {
    if (!e.date && !e.place) return
    L.push(`1 ${tag}`)
    if (e.date) L.push(`2 DATE ${toGedDate(e.date)}`)
    if (e.place) L.push(`2 PLAC ${e.place}`)
  }

  for (const x of people) {
    L.push(`0 ${iref.get(x.id)} INDI`)
    const given = [x.firstName, x.patronymic].filter(Boolean).join(' ')
    L.push(`1 NAME ${given ? `${given} ` : ''}/${x.lastName}/`)
    if (given) L.push(`2 GIVN ${given}`)
    if (x.lastName) L.push(`2 SURN ${x.lastName}`)
    if (x.nameLang) L.push(`2 _LANG ${x.nameLang}`)
    if (x.maidenName) {
      L.push(`1 NAME ${given ? `${given} ` : ''}/${x.maidenName}/`)
      L.push('2 TYPE birth')
    }
    const a = x.alt
    if (a && (a.lastName || a.firstName || a.patronymic || a.maidenName)) {
      const ag = [a.firstName, a.patronymic].filter(Boolean).join(' ')
      L.push(`1 NAME ${ag ? `${ag} ` : ''}/${a.lastName}/`)
      L.push('2 TYPE aka')
      if (ag) L.push(`2 GIVN ${ag}`)
      if (a.lastName) L.push(`2 SURN ${a.lastName}`)
      L.push('2 _ALT Y')
      if (a.lang) L.push(`2 _LANG ${a.lang}`)
      if (a.maidenName) {
        L.push(`1 NAME ${ag ? `${ag} ` : ''}/${a.maidenName}/`)
        L.push('2 TYPE birth')
        L.push('2 _ALT Y')
      }
    }
    if (x.altNames) L.push(...textLines(1, '_ALTNAMES', x.altNames))
    L.push(`1 SEX ${x.sex}`)
    ev('BIRT', x.birth)
    ev('CHR', x.baptism)
    if (x.death.date || x.death.place) ev('DEAT', x.death)
    else if (lifeStatus(x) === 'deceased') L.push('1 DEAT Y')
    else if (x.status === 'alive') L.push('1 _ALIVE Y')
    if (x.occupation) L.push(`1 OCCU ${x.occupation}`)
    if (x.estate) L.push(`1 CAST ${x.estate}`)
    if (x.religion) L.push(`1 RELI ${x.religion}`)
    if (x.residence) L.push('1 RESI', `2 PLAC ${x.residence}`)
    if (x.notes) L.push(...textLines(1, 'NOTE', x.notes))
    famList.forEach((f, i) => {
      if (f.kids.includes(x.id)) L.push(`1 FAMC ${fref[i]}`)
      if (f.h === x.id || f.w === x.id) L.push(`1 FAMS ${fref[i]}`)
    })
    for (const d of Object.values(p.docs).filter((d) => d.personIds.includes(x.id))) {
      L.push('1 OBJE')
      const path = opts.docPath?.(d.id) ?? `files/${d.id}.${extOf(d.fileName, d.mime)}`
      L.push(`2 FILE ${path}`)
      L.push(`3 FORM ${extOf(d.fileName, d.mime)}`)
      L.push(`3 TITL ${d.title || d.fileName}`)
      const ref = [d.archive, d.reference].filter(Boolean).join(', ')
      if (ref || d.url || d.transcription) {
        L.push(...textLines(2, 'NOTE', [ref, d.url, d.transcription].filter(Boolean).join('\n')))
      }
    }
    // source citations for this person's evidence documents
    for (const d of Object.values(p.docs).filter((d) => d.personIds.includes(x.id) && d.sourceId && sref.has(d.sourceId))) {
      L.push(`1 SOUR ${sref.get(d.sourceId!)}`)
      if (d.sourcePage) L.push(`2 PAGE ${d.sourcePage}`)
      L.push(`2 NOTE ${d.title || d.fileName}`)
    }
  }
  famList.forEach((f, i) => {
    L.push(`0 ${fref[i]} FAM`)
    if (f.h) L.push(`1 HUSB ${iref.get(f.h)}`)
    if (f.w) L.push(`1 WIFE ${iref.get(f.w)}`)
    if (f.h && f.w) {
      const m = getMarriage(p, f.h, f.w)
      ev('MARR', { date: m.date, place: m.place })
      if (m.divorceDate) ev('DIV', { date: m.divorceDate, place: '' })
    }
    for (const k of f.kids) L.push(`1 CHIL ${iref.get(k)}`)
  })
  sources.forEach((x) => {
    L.push(`0 ${sref.get(x.id)} SOUR`)
    if (x.title) L.push(`1 TITL ${x.title}`)
    if (x.author) L.push(`1 AUTH ${x.author}`)
    const publ = [x.publisher, x.year].filter(Boolean).join(', ')
    if (publ) L.push(`1 PUBL ${publ}`)
    L.push(`1 _TYPE ${x.kind}`)
    if (x.url) L.push(`1 _URL ${x.url}`)
    if (x.notes) L.push(...textLines(1, 'NOTE', x.notes))
  })
  L.push('0 TRLR')
  return L.join('\n') + '\n'
}

// ---------------- import ----------------

interface GNode {
  level: number
  xref?: string
  tag: string
  value: string
  kids: GNode[]
}

function parse(text: string): GNode[] {
  const roots: GNode[] = []
  const stack: GNode[] = []
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n|\r/)) {
    const m = raw.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s(.*))?$/)
    if (!m) continue
    const n: GNode = { level: +m[1], xref: m[2], tag: m[3].toUpperCase(), value: m[4] ?? '', kids: [] }
    if (n.tag === 'CONC' || n.tag === 'CONT') {
      const parent = stack[n.level - 1]
      if (parent) parent.value += (n.tag === 'CONT' ? '\n' : '') + n.value
      continue
    }
    while (stack.length > n.level) stack.pop()
    if (n.level === 0) roots.push(n)
    else stack[n.level - 1]?.kids.push(n)
    stack[n.level] = n
  }
  return roots
}

const child = (n: GNode, tag: string) => n.kids.find((k) => k.tag === tag)
const childVal = (n: GNode | undefined, tag: string) => (n ? child(n, tag)?.value.trim() ?? '' : '')

export interface GedImportResult {
  project: Project
  people: number
  families: number
  skippedMedia: number
}

export function importGedcom(text: string, title = t('ged.defaultTitle')): GedImportResult {
  const roots = parse(text)
  if (!roots.some((r) => r.tag === 'HEAD')) throw new Error(t('err.notGedcom'))
  const p = emptyProject()
  p.title = title
  const byRef = new Map<string, Person>()
  let skippedMedia = 0

  for (const r of roots.filter((r) => r.tag === 'INDI')) {
    const isAlt = (n: GNode) => childVal(n, '_ALT') === 'Y'
    const allNames = r.kids.filter((k) => k.tag === 'NAME')
    const names = allNames.filter((n) => !isAlt(n))
    const altNames = allNames.filter(isAlt)
    const main = names.find((n) => !/birth|maiden/i.test(childVal(n, 'TYPE'))) ?? names[0]
    const parseName = (n?: GNode) => {
      if (!n) return { given: '', surname: '' }
      const m = n.value.match(/^([^/]*)\/([^/]*)\/?(.*)$/)
      const given = (childVal(n, 'GIVN') || (m ? m[1] : n.value)).trim()
      const surname = (childVal(n, 'SURN') || (m ? m[2] : '')).trim()
      return { given, surname }
    }
    const nm = parseName(main)
    // "aka" spellings from other programs are alternative spellings, never a maiden name
    const isAka = (n: GNode) => /^aka$/i.test(childVal(n, 'TYPE').trim())
    const maiden = names.filter((n) => n !== main && !isAka(n)).map(parseName).find((x) => x.surname && x.surname !== nm.surname)
    const foreignAka = names.filter((n) => n !== main && isAka(n))
    const [firstName, ...rest] = nm.given.split(/\s+/)
    const altMain = altNames.find((n) => !/birth|maiden/i.test(childVal(n, 'TYPE'))) ?? foreignAka[0]
    const fmtName = (n: GNode) => {
      const x = parseName(n)
      return [x.surname, x.given].filter(Boolean).join(' ')
    }
    const extraAka = foreignAka.filter((n) => n !== altMain).map(fmtName).filter(Boolean)
    const altMaiden = altNames.find((n) => /birth|maiden/i.test(childVal(n, 'TYPE')))
    const an = parseName(altMain)
    const [altFirst, ...altRest] = an.given.split(/\s+/)
    const alt = {
      lastName: an.surname,
      firstName: altFirst ?? '',
      patronymic: altRest.join(' '),
      maidenName: altMaiden ? parseName(altMaiden).surname : '',
      lang: altMain ? childVal(altMain, '_LANG') : '',
    }
    const evt = (tag: string): LifeEvent => {
      const e = child(r, tag)
      return { date: fromGedDate(childVal(e, 'DATE')), place: childVal(e, 'PLAC') }
    }
    const sex = childVal(r, 'SEX').toUpperCase()
    const deatNode = child(r, 'DEAT')
    const status = deatNode ? 'deceased' : childVal(r, '_ALIVE').toUpperCase() === 'Y' ? 'alive' : 'unknown'
    const person = newPerson({
      firstName: firstName ?? '',
      patronymic: rest.join(' '),
      lastName: nm.surname,
      maidenName: maiden?.surname ?? '',
      altNames: [childVal(r, '_ALTNAMES'), ...extraAka].filter(Boolean).join(', '),
      nameLang: main ? childVal(main, '_LANG') : '',
      alt,
      sex: sex === 'M' || sex === 'F' ? sex : 'U',
      status,
      birth: evt('BIRT'),
      baptism: child(r, 'CHR') ? evt('CHR') : evt('BAPM'),
      death: evt('DEAT'),
      occupation: childVal(r, 'OCCU'),
      estate: childVal(r, 'CAST'),
      religion: childVal(r, 'RELI'),
      // RESI usually carries the place in PLAC (or ADDR); take the latest-listed record
      residence: (() => {
        const rs = r.kids.filter((k) => k.tag === 'RESI')
        const last = rs[rs.length - 1]
        return last ? childVal(last, 'PLAC') || childVal(last, 'ADDR') || last.value : ''
      })(),
      notes: r.kids.filter((k) => k.tag === 'NOTE' && !k.value.startsWith('@')).map((k) => k.value).join('\n\n'),
    })
    skippedMedia += r.kids.filter((k) => k.tag === 'OBJE').length
    p.people[person.id] = person
    if (r.xref) byRef.set(r.xref, person)
  }

  for (const r of roots.filter((r) => r.tag === 'SOUR')) {
    const kind = childVal(r, '_TYPE') as SourceKind
    const publ = childVal(r, 'PUBL')
    const ym = publ.match(/^(.*?),\s*(\d{4}(?:[-–]\d{2,4})?)$/)
    const src = newSource({
      kind: SOURCE_KINDS.includes(kind) ? kind : 'other',
      title: childVal(r, 'TITL') || childVal(r, 'ABBR'),
      author: childVal(r, 'AUTH'),
      publisher: ym ? ym[1] : publ,
      year: ym ? ym[2] : '',
      url: childVal(r, '_URL') || childVal(r, 'WWW'),
      notes: [childVal(r, 'NOTE'), childVal(r, 'TEXT')].filter(Boolean).join('\n\n'),
    })
    p.sources[src.id] = src
  }

  const fams = roots.filter((r) => r.tag === 'FAM')
  for (const f of fams) {
    const h = byRef.get(childVal(f, 'HUSB'))
    const w = byRef.get(childVal(f, 'WIFE'))
    if (h && w) {
      if (!h.spouseIds.includes(w.id)) h.spouseIds.push(w.id)
      if (!w.spouseIds.includes(h.id)) w.spouseIds.push(h.id)
      const marr = child(f, 'MARR')
      const div = child(f, 'DIV')
      const m = {
        date: fromGedDate(childVal(marr, 'DATE')),
        place: childVal(marr, 'PLAC'),
        divorceDate: fromGedDate(childVal(div, 'DATE')),
      }
      if (m.date || m.place || m.divorceDate) p.marriages = { ...(p.marriages ?? {}), [marriageKey(h.id, w.id)]: m }
    }
    for (const c of f.kids.filter((k) => k.tag === 'CHIL')) {
      const kid = byRef.get(c.value.trim())
      if (!kid) continue
      if (h) kid.fatherId = h.id
      if (w) kid.motherId = w.id
    }
  }
  p.focusId = Object.keys(p.people)[0] ?? null
  if (!p.focusId) throw new Error(t('err.noIndi'))
  return { project: p, people: Object.keys(p.people).length, families: fams.length, skippedMedia }
}
