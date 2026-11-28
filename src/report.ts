// "Proof of descent" report: the direct line from an ancestor to the applicant, generation by
// generation, with the evidence documents (numbered appendices), the parent–child link proof,
// name variants and a list of gaps. Printable HTML (open → print to PDF) or ZIP with the files.
import { t } from './i18n'
import { checkPerson } from './gps'
import {
  displayDate,
  fullName,
  getMarriage,
  joinName,
  lifeStatus,
  marriageLine,
  origForm,
  type DocKind,
  type DocMeta,
  type LifeEvent,
  type Person,
  type Project,
} from './types'

export interface LineStep {
  person: Person
  /** Ahnentafel (Sosa–Stradonitz) number relative to the applicant (applicant = 1, father = 2, mother = 3 …) */
  ahnen: number
}

/** All known ancestors of a person with their Ahnentafel numbers (nearest first). */
export function ancestorsOf(project: Project, id: string): LineStep[] {
  const out: LineStep[] = []
  const seen = new Set<string>([id])
  let level: LineStep[] = project.people[id] ? [{ person: project.people[id], ahnen: 1 }] : []
  while (level.length) {
    const next: LineStep[] = []
    for (const s of level) {
      const f = s.person.fatherId ? project.people[s.person.fatherId] : undefined
      const m = s.person.motherId ? project.people[s.person.motherId] : undefined
      if (f && !seen.has(f.id)) next.push({ person: f, ahnen: s.ahnen * 2 })
      if (m && !seen.has(m.id)) next.push({ person: m, ahnen: s.ahnen * 2 + 1 })
    }
    next.forEach((s) => seen.add(s.person.id))
    out.push(...next)
    level = next
  }
  return out
}

/** Generation of an Ahnentafel number: 1 → 0 (applicant), 2–3 → 1 (parents), 4–7 → 2 … */
export const generationOf = (ahnen: number) => Math.floor(Math.log2(ahnen))

/** Direct line from the ancestor (first) down to the applicant (last); null if not related that way. */
export function directLine(project: Project, applicantId: string, ancestorId: string): LineStep[] | null {
  const target = ancestorsOf(project, applicantId).find((s) => s.person.id === ancestorId)
  if (!target) return null
  const steps: LineStep[] = []
  for (let n = target.ahnen; n >= 1; n = Math.floor(n / 2)) steps.push({ person: undefined as unknown as Person, ahnen: n })
  // walk down from the applicant following the bits of the Ahnentafel number
  let cur = project.people[applicantId]
  const byAhnen = new Map<number, Person>([[1, cur]])
  const bits = target.ahnen.toString(2).slice(1) // after the leading 1: 0 = father, 1 = mother
  let n = 1
  for (const b of bits) {
    const nextId = b === '0' ? cur.fatherId : cur.motherId
    cur = project.people[nextId!]
    n = n * 2 + (b === '0' ? 0 : 1)
    byAhnen.set(n, cur)
  }
  return steps.map((s) => ({ person: byAhnen.get(s.ahnen)!, ahnen: s.ahnen }))
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const ev = (e: LifeEvent) => [displayDate(e.date), e.place.trim()].filter(Boolean).join(', ')
const KIND_ORDER: DocKind[] = ['birth', 'baptism', 'marriage', 'death', 'census', 'other', 'photo']
const isBirthDoc = (d: DocMeta) => d.kind === 'birth' || d.kind === 'baptism'

export interface Appendix {
  n: number
  doc: DocMeta
  /** file name inside the ZIP, e.g. "appendix/03-birth.jpg" */
  file: string
}

export interface Report {
  html: string
  appendix: Appendix[]
  gaps: string[]
}

/**
 * Build the report. `imgSrc(app)` returns what to put into <img src> for image appendices
 * (a data: URL for the print view, the relative ZIP path for the archive), or undefined.
 */
export function buildReport(project: Project, line: LineStep[], imgSrc: (a: Appendix) => string | undefined, ext: (d: DocMeta) => string): Report {
  const P = project.people
  const docsOf = (id: string) =>
    Object.values(project.docs)
      .filter((d) => d.personIds.includes(id))
      .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))

  // appendix numbering: ancestor first, then down the line; marriage docs shared by a couple only once
  const appendix: Appendix[] = []
  const appOf = new Map<string, number>()
  const addApp = (d: DocMeta) => {
    if (appOf.has(d.id)) return appOf.get(d.id)!
    const n = appendix.length + 1
    appendix.push({ n, doc: d, file: `appendix/${String(n).padStart(2, '0')}-${d.kind}.${ext(d)}` })
    appOf.set(d.id, n)
    return n
  }
  const otherParentOf = (child: Person, parent: Person) => (child.fatherId === parent.id ? child.motherId : child.fatherId)

  const gaps: string[] = []
  const gens = line.map((s, i) => {
    const p = s.person
    const child = line[i + 1]?.person
    const partnerId = child ? otherParentOf(child, p) : null
    const partner = partnerId ? P[partnerId] : undefined
    const docs = docsOf(p.id).filter((d) => d.kind !== 'photo')
    const marriageDocs = partner ? docsOf(partner.id).filter((d) => d.kind === 'marriage' && !docs.includes(d)) : []
    const all = [...docs, ...marriageDocs]
    all.forEach(addApp)
    const name = fullName(p)
    const g = i + 1
    // for later generations a missing birth record is reported once, as the missing parent link
    if (i === 0 && !docs.some(isBirthDoc)) gaps.push(t('rep.gap.birth', { g, name }))
    if (lifeStatus(p) === 'deceased' && !docs.some((d) => d.kind === 'death')) gaps.push(t('rep.gap.death', { g, name }))
    if (partner && !all.some((d) => d.kind === 'marriage')) gaps.push(t('rep.gap.marriage', { g, name, partner: fullName(partner) }))
    if (child && !docsOf(child.id).some(isBirthDoc)) gaps.push(t('rep.gap.link', { g, g2: g + 1, child: fullName(child) }))
    return { s, p, g, child, partner, all }
  })
  // GPS: conflicts / implausible dates of people in the line
  const conflicts = line.flatMap((s) => checkPerson(project, s.person)).map((x) => x.text)

  const cite = (d: DocMeta) => {
    const src = d.sourceId ? project.sources?.[d.sourceId] : undefined
    return [
      d.archive && `${t('doc.archive')}: ${d.archive}`,
      d.reference && `${t('doc.reference')}: ${d.reference}`,
      src && `${t('rep.source')}: ${[src.title, src.author, src.publisher, src.year].filter(Boolean).join(', ')}`,
      d.sourcePage && `${t('rep.page')}: ${d.sourcePage}`,
      d.url && d.url,
    ]
      .filter(Boolean)
      .map((x) => esc(String(x)))
      .join('; ')
  }
  const klass = (d: DocMeta) =>
    [d.sourceType && t('gps.st.' + d.sourceType), d.info && t('gps.in.' + d.info), d.evidence && t('gps.ev.' + d.evidence)].filter(Boolean).join(', ')
  const docLine = (d: DocMeta) =>
    `<li><b>${esc(t('rep.app'))} ${appOf.get(d.id)}</b> — ${esc(t('doc.kind.' + d.kind))}: ${esc(d.title || d.fileName)}${klass(d) ? ` <span class="cls">[${esc(klass(d))}]</span>` : ''}${cite(d) ? `<br><span class="cite">${cite(d)}</span>` : ''}</li>`

  const applicant = line[line.length - 1].person
  const ancestor = line[0].person
  const row = (k: string, v: string) => (v ? `<tr><th>${esc(k)}</th><td>${v}</td></tr>` : '')

  // 1. chart
  const chart = gens
    .map(
      ({ p, g, partner, s }) => `
    <div class="box"><div class="gen">${esc(t('rep.gen', { g }))} · № ${s.ahnen}</div>
      <div class="nm">${esc(joinName(origForm(p)) || '—')}</div>
      <div class="ev">${[ev(p.birth) && '* ' + esc(ev(p.birth)), displayDate(p.death.date) && '† ' + esc(displayDate(p.death.date))].filter(Boolean).join(' &nbsp; ')}</div>
      ${partner ? `<div class="ev">⚭ ${esc(fullName(partner))}${marriageLine(getMarriage(project, p.id, partner.id)) ? ' — ' + esc(marriageLine(getMarriage(project, p.id, partner.id))) : ''}</div>` : ''}
    </div>`,
    )
    .join('<div class="arrow">↓</div>')

  // 2. generations
  const details = gens
    .map(({ p, g, child, partner, all, s }) => {
      const alt = joinName(p.alt)
      const parents = [p.fatherId && P[p.fatherId], p.motherId && P[p.motherId]].filter(Boolean).map((x) => esc(fullName(x as Person))).join(', ')
      const m = partner ? marriageLine(getMarriage(project, p.id, partner.id)) : ''
      const linkDocs = child ? docsOf(child.id).filter(isBirthDoc) : []
      const proof = child?.parentsProof
      const link = child
        ? `<p class="${linkDocs.length ? 'ok' : 'warn'}">${esc(t('rep.linkTo', { g2: g + 1, child: fullName(child) }))}: ${
            linkDocs.length ? linkDocs.map((d) => `${esc(t('rep.app'))} ${appOf.get(d.id)}`).join(', ') : esc(t('rep.linkMissing'))
          }${proof?.status ? `<br><b>${esc(t('gps.proof'))}:</b> ${esc(t('gps.ps.' + proof.status))}` : ''}${
            proof?.note ? `<br><span class="cite">${esc(t('gps.reasoning'))}: ${esc(proof.note)}</span>` : ''
          }</p>`
        : ''
      return `
    <section class="gen-sec"><h3>${esc(t('rep.gen', { g }))} — ${esc(fullName(p))} <span class="muted">(№ ${s.ahnen}${g === 1 ? ', ' + esc(t('rep.ancestor')) : ''}${g === gens.length ? ', ' + esc(t('rep.applicant')) : ''})</span></h3>
      <table class="kv">
        ${row(t('name.orig'), esc(joinName(origForm(p))))}
        ${row(t('name.alt'), esc(alt))}
        ${row(t('p.maidenName'), esc(p.maidenName))}
        ${row(t('p.birth'), esc(ev(p.birth)))}
        ${row(t('p.baptism'), esc(ev(p.baptism)))}
        ${row(t('rep.marriage'), partner ? esc(fullName(partner)) + (m ? ' — ' + esc(m) : '') : '')}
        ${row(t('p.death'), esc(ev(p.death)))}
        ${row(t('p.residence'), esc(p.residence))}
        ${row(t('p.estate'), esc(p.estate))}
        ${row(t('p.religion'), esc(p.religion))}
        ${row(t('p.occupation'), esc(p.occupation))}
        ${row(t('rep.parents'), parents)}
      </table>
      <h4>${esc(t('rep.evidence'))}</h4>
      ${all.length ? `<ul class="docs">${all.map(docLine).join('')}</ul>` : `<p class="warn">${esc(t('rep.noDocs'))}</p>`}
      ${link}
    </section>`
    })
    .join('')

  // 3. name variants
  const variants = gens
    .map(({ p }) => {
      const cells = [joinName(origForm(p)), joinName(p.alt), [p.maidenName, p.alt.maidenName].filter(Boolean).join(' / '), p.altNames]
      return `<tr>${cells.map((c) => `<td>${esc(c || '')}</td>`).join('')}</tr>`
    })
    .join('')

  // 5. appendix
  const app = appendix
    .map((a) => {
      const src = imgSrc(a)
      return `<section class="app"><h3>${esc(t('rep.app'))} ${a.n}. ${esc(t('doc.kind.' + a.doc.kind))} — ${esc(a.doc.title || a.doc.fileName)}</h3>
      <p class="cite">${esc(a.doc.personIds.map((id) => fullName(P[id])).join(', '))}${cite(a.doc) ? ' · ' + cite(a.doc) : ''}</p>
      ${a.doc.transcription ? `<p class="tr"><b>${esc(t('doc.transcription'))}:</b> ${esc(a.doc.transcription)}</p>` : ''}
      ${src ? `<img src="${esc(src)}" alt="">` : `<p class="muted">${esc(t('rep.file'))}: ${esc(a.file)}</p>`}</section>`
    })
    .join('')

  const html = `<!doctype html><html lang="${esc(document.documentElement.lang || 'ru')}"><head><meta charset="utf-8">
<title>${esc(t('rep.title'))} — ${esc(fullName(applicant))}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font: 11pt/1.45 -apple-system, 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; color: #222; max-width: 190mm; margin: 0 auto; padding: 12px; }
  h1 { font-size: 18pt; margin: 0 0 4px; } h2 { font-size: 14pt; margin: 22px 0 8px; border-bottom: 1px solid #ccc; padding-bottom: 3px; }
  h3 { font-size: 12pt; margin: 14px 0 6px; } h4 { font-size: 10.5pt; margin: 8px 0 4px; }
  .muted { color: #777; font-weight: normal; } .cite { color: #555; font-size: 9.5pt; }
  table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #ddd; padding: 4px 6px; text-align: left; vertical-align: top; font-size: 10pt; }
  table.kv th { width: 32%; background: #f6f6f3; font-weight: 600; } table.meta th { width: 30%; background: #f6f6f3; }
  .chart { display: flex; flex-direction: column; align-items: center; } .box { border: 1px solid #999; border-radius: 6px; padding: 6px 12px; width: 85%; box-sizing: border-box; text-align: center; break-inside: avoid; }
  .gen { font-size: 9pt; color: #666; } .nm { font-weight: 700; } .ev { font-size: 9.5pt; color: #444; } .arrow { font-size: 14pt; color: #999; line-height: 1.2; }
  .ok { color: #2f6f5e; } .warn { color: #a5402d; } ul.docs { margin: 0; padding-left: 18px; } ul.docs li { margin: 3px 0; }
  .gen-sec { break-inside: avoid; } .app { break-before: page; } .app img { max-width: 100%; max-height: 230mm; border: 1px solid #ddd; margin-top: 6px; }
  .tr { white-space: pre-wrap; font-size: 10pt; background: #f6f6f3; padding: 6px; } .cls { color: #555; font-size: 9pt; } .note { font-size: 9pt; color: #666; border-left: 3px solid #ddd; padding-left: 8px; }
  .printbar { position: sticky; top: 0; background: #fff; padding: 8px 0; border-bottom: 1px solid #eee; margin-bottom: 10px; } @media print { .printbar { display: none; } }
</style></head><body>
<div class="printbar"><button onclick="window.print()">🖨 ${esc(t('rep.print'))}</button></div>
<h1>${esc(t('rep.title'))}</h1>
<table class="meta">
  ${row(t('rep.applicant'), esc(fullName(applicant)))}
  ${row(t('rep.ancestor'), esc(fullName(ancestor)) + ` (№ ${line[0].ahnen})`)}
  ${row(t('rep.generations'), String(line.length))}
  ${row(t('rep.project'), esc(project.title))}
  ${row(t('rep.compiled'), esc(displayDate(new Date().toISOString().slice(0, 10))))}
</table>
<p class="note">${esc(t('rep.disclaimer'))}</p>
<h2>1. ${esc(t('rep.chart'))}</h2><div class="chart">${chart}</div>
<h2>2. ${esc(t('rep.details'))}</h2>${details}
<h2>3. ${esc(t('rep.variants'))}</h2>
<table><tr><th>${esc(t('name.orig'))}</th><th>${esc(t('name.alt'))}</th><th>${esc(t('p.maidenName'))}</th><th>${esc(t('p.altNames'))}</th></tr>${variants}</table>
<h2>4. ${esc(t('rep.gaps'))}</h2>
${gaps.length ? `<ul>${gaps.map((g) => `<li class="warn">⚠ ${esc(g)}</li>`).join('')}</ul>` : `<p class="ok">✓ ${esc(t('rep.noGaps'))}</p>`}
<h2>5. ${esc(t('gps.conflicts'))}</h2>
${conflicts.length ? `<ul>${conflicts.map((c) => `<li class="warn">⚠ ${esc(c)}</li>`).join('')}</ul>` : `<p class="ok">✓ ${esc(t('gps.noConflicts'))}</p>`}
<h2>6. ${esc(t('rep.appendix'))}</h2>
${appendix.length ? `<ol>${appendix.map((a) => `<li>${esc(t('doc.kind.' + a.doc.kind))} — ${esc(a.doc.title || a.doc.fileName)} <span class="cite">(${esc(a.file)})</span></li>`).join('')}</ol>${app}` : `<p class="muted">${esc(t('rep.noAppendix'))}</p>`}
</body></html>`
  return { html, appendix, gaps }
}
