// Genealogical Proof Standard helpers: automatic plausibility / conflict checks.
// Dates are free text, so we compare what can be parsed: full ISO dates exactly, otherwise years.
import { t } from './i18n'
import { childrenOf, fullName, getMarriage, type Person, type Project } from './types'

interface D {
  y: number
  /** days since epoch when the full date is known, else null */
  day: number | null
  approx: boolean
}

export function parseDate(s: string): D | null {
  const v = s.trim()
  if (!v) return null
  const approx = /(около|ок\.|близько|бл\.|~|прибл|circa|c\.|abt|about|до|після|после|before|after|bef|aft|est|cal)/i.test(v)
  let m = v.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (m) return { y: +m[1], day: Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5, approx }
  m = v.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/)
  if (m) return { y: +m[3], day: Date.UTC(+m[3], +m[2] - 1, +m[1]) / 864e5, approx }
  m = v.match(/\d{4}/)
  return m ? { y: +m[0], day: null, approx } : null
}

/** a - b in years (fractional when both full dates are known); null if unknown. Approximate dates get tolerance via `slack`. */
function diffYears(a: D | null, b: D | null): number | null {
  if (!a || !b) return null
  if (a.day !== null && b.day !== null) return (a.day - b.day) / 365.25
  return a.y - b.y
}
const loose = (...ds: (D | null)[]) => ds.some((d) => !d || d.approx || d.day === null)

export interface Issue {
  personId: string
  text: string
}

/** Plausibility checks for one person (as person, as parent and as spouse). */
export function checkPerson(project: Project, p: Person): Issue[] {
  const out: Issue[] = []
  const add = (key: string, vars: Record<string, string | number> = {}) => out.push({ personId: p.id, text: t(key, { name: fullName(p), ...vars }) })
  const birth = parseDate(p.birth.date) ?? parseDate(p.baptism.date)
  const bapt = parseDate(p.baptism.date)
  const death = parseDate(p.death.date)
  const realBirth = parseDate(p.birth.date)

  const d0 = diffYears(death, birth)
  if (d0 !== null && d0 < (loose(death, birth) ? -1 : 0)) add('gps.deathBeforeBirth')
  const b0 = diffYears(bapt, realBirth)
  if (b0 !== null && b0 < (loose(bapt, realBirth) ? -1 : 0)) add('gps.baptBeforeBirth')
  if (!death && p.status !== 'deceased' && birth && new Date().getFullYear() - birth.y > 110) add('gps.tooOld', { y: birth.y })
  if (d0 !== null && d0 > 115) add('gps.lifespan', { n: Math.round(d0) })

  // as a parent
  for (const c of childrenOf(project, p.id)) {
    const cb = parseDate(c.birth.date) ?? parseDate(c.baptism.date)
    const age = diffYears(cb, birth)
    const tol = loose(cb, birth) ? 1 : 0
    if (age !== null) {
      if (age < (p.sex === 'F' ? 13 : 14) - tol) add('gps.parentTooYoung', { child: fullName(c), n: Math.round(age) })
      if (p.sex === 'F' && age > 52 + tol) add('gps.motherTooOld', { child: fullName(c), n: Math.round(age) })
      if (p.sex !== 'F' && age > 80 + tol) add('gps.parentTooOld', { child: fullName(c), n: Math.round(age) })
    }
    const afterDeath = diffYears(cb, death)
    // a father may die up to ~10 months before the birth
    const limit = (p.sex === 'F' ? 0 : 0.85) + (loose(cb, death) ? 1 : 0)
    if (afterDeath !== null && afterDeath > limit) add('gps.childAfterDeath', { child: fullName(c) })
  }

  // as a spouse
  for (const sid of p.spouseIds) {
    const m = parseDate(getMarriage(project, p.id, sid).date)
    if (!m) continue
    const age = diffYears(m, birth)
    if (age !== null && age < 14 - (loose(m, birth) ? 1 : 0)) add('gps.marriedTooYoung', { n: Math.round(age) })
    const ad = diffYears(m, death)
    if (ad !== null && ad > (loose(m, death) ? 1 : 0)) add('gps.marriedAfterDeath')
  }
  return out
}

export function checkProject(project: Project): Issue[] {
  return Object.values(project.people).flatMap((p) => checkPerson(project, p))
}

export type ProofStatus = 'proven' | 'probable' | 'possible' | 'disproven' | ''
export const PROOF_STATUSES: ProofStatus[] = ['proven', 'probable', 'possible', 'disproven']
