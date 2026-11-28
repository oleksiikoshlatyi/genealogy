// Read-only person card + documents. Used by the exported mini-site and as a part of the editor.
import { getMarriage, marriageLine } from './types'
import { childrenOf, fullName, joinName, lifeStatus, otherForm, shownForm, sourceLabel, type DocMeta, type Person, type Project, type Source } from './types'
import { t } from './i18n'

export function statusLabel(p: Person): string {
  const st = lifeStatus(p)
  if (st === 'unknown') return ''
  return t(`p.status.${st}.${p.sex}`)
}

export function LifeHeart({ status, size = 14, pulse = true }: { status: 'alive' | 'deceased'; size?: number; pulse?: boolean }) {
  if (status === 'alive') {
    return (
      <svg
        className={`life-heart heart-alive ${pulse ? 'pulse' : ''}`}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    )
  }
  return (
    <svg
      className="life-heart heart-deceased"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09L10.3 9.4l3.1 2.1-2.6 4.2 1.2 5.65z" />
      <path d="M16.5 3c-1.52 0-2.96.62-3.95 1.72l-1.15 3.6 3.2 2.25-2.75 4.45.9 5.58c4.8-4.42 9.25-7.65 9.25-12.1C22 5.42 19.58 3 16.5 3z" />
    </svg>
  )
}

export function StatusBadge({ p }: { p: Person }) {
  const st = lifeStatus(p)
  if (st === 'unknown') return null
  const label = statusLabel(p)
  return (
    <span className={`status-pill status-${st}`} title={label}>
      <LifeHeart status={st} size={13} />
      {label}
    </span>
  )
}

export function PersonLink({ p, onPick }: { p?: Person; onPick: (id: string) => void }) {
  if (!p) return <span className="muted">{t('p.none')}</span>
  return (
    <button className="link" onClick={() => onPick(p.id)}>
      {fullName(p)}
    </button>
  )
}

export function DocThumb({ d, url }: { d: DocMeta; url?: string }) {
  if (url && d.mime.startsWith('image/')) return <img className="doc-thumb" src={url} alt="" />
  return <div className="doc-thumb doc-thumb-file">{d.mime === 'application/pdf' ? 'PDF' : 'FILE'}</div>
}

/** Allow only http(s) links; bare domains get https:// prepended. */
function safeHref(raw: string | undefined): string | undefined {
  const s = (raw ?? '').trim()
  if (!s) return undefined
  if (/^https?:\/\//i.test(s)) return s
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(s)) return 'https://' + s
  return undefined
}

export function SourceLine({ s, page }: { s?: Source; page?: string }) {
  if (!s) return null
  const extra = [s.author && s.title ? s.author : '', s.publisher && (s.title || s.author) ? s.publisher : '', s.year].filter(Boolean).join(', ')
  const href = safeHref(s.url)
  return (
    <div className="doc-source">
      <span className="muted">{t('src.view')} ({t('src.kind.' + s.kind).toLowerCase()}):</span> <b>{sourceLabel(s)}</b>
      {extra && ` — ${extra}`}
      {page && ` · ${page}`}
      {href && (
        <a href={href} target="_blank" rel="noreferrer">
          ↗
        </a>
      )}
      {s.notes && <div className="muted">{s.notes}</div>}
    </div>
  )
}

export function DocView({ d, url, source }: { d: DocMeta; url?: string; source?: Source }) {
  const extHref = safeHref(d.url)
  return (
    <div className="doc">
      <a href={url} target="_blank" rel="noreferrer">
        <DocThumb d={d} url={url} />
      </a>
      <div className="doc-body">
        <div className="doc-title">{d.title || d.fileName}</div>
        <div className="muted small">
          {t('doc.kind.' + d.kind)}
          {d.archive && ` · ${d.archive}`}
          {d.reference && ` · ${d.reference}`}
        </div>
        {extHref && (
          <a className="small" href={extHref} target="_blank" rel="noreferrer">
            {t('doc.url')} ↗
          </a>
        )}
        <SourceLine s={source} page={d.sourcePage} />
        {d.transcription && <div className="doc-transcription">{d.transcription}</div>}
        {url && (
          <a className="small" href={url} target="_blank" rel="noreferrer">
            {t('doc.open')} ↗
          </a>
        )}
      </div>
    </div>
  )
}

function OtherName({ person }: { person: Person }) {
  const o = otherForm(person)
  if (!o) return null
  return (
    <div className="other-name">
      {joinName(o)}
      {o.maidenName && ` (${o.maidenName})`}
      {o.lang && <span className="muted small"> · {o.lang}</span>}
    </div>
  )
}

function Event({ label, e }: { label: string; e: { date: string; place: string } }) {
  if (!e.date && !e.place) return null
  return (
    <div className="kv">
      <span>{label}</span>
      <b>{[e.date, e.place].filter(Boolean).join(', ')}</b>
    </div>
  )
}

export function PersonView({
  project,
  person,
  onPick,
  docUrl,
}: {
  project: Project
  person: Person
  onPick: (id: string) => void
  docUrl: (d: DocMeta) => string | undefined
}) {
  const P = project.people
  const docs = Object.values(project.docs).filter((d) => d.personIds.includes(person.id))
  const kids = childrenOf(project, person.id)
  return (
    <div className="person-view">
      <h2>{fullName(person)}</h2>
      {shownForm(person).maidenName && <div className="muted">({t('p.maidenName').toLowerCase()}: {shownForm(person).maidenName})</div>}
      <OtherName person={person} />
      {person.altNames && <div className="muted small">{person.altNames}</div>}
      <div className="pv-status">
        <StatusBadge p={person} />
      </div>
      <div className="section">
        <Event label={t('p.birth')} e={person.birth} />
        <Event label={t('p.baptism')} e={person.baptism} />
        <Event label={t('p.death')} e={person.death} />
        {person.occupation && (
          <div className="kv">
            <span>{t('p.occupation')}</span>
            <b>{person.occupation}</b>
          </div>
        )}
        {(['residence', 'estate', 'religion'] as const).map(
          (k) =>
            person[k] && (
              <div className="kv" key={k}>
                <span>{t('p.' + k)}</span>
                <b>{person[k]}</b>
              </div>
            ),
        )}
      </div>
      <div className="section">
        <div className="kv">
          <span>{t('p.father')}</span>
          <PersonLink p={person.fatherId ? P[person.fatherId] : undefined} onPick={onPick} />
        </div>
        <div className="kv">
          <span>{t('p.mother')}</span>
          <PersonLink p={person.motherId ? P[person.motherId] : undefined} onPick={onPick} />
        </div>
        {person.spouseIds.length > 0 && (
          <div className="kv">
            <span>{t('p.spouses')}</span>
            <div>
              {person.spouseIds.map((id) => {
                const m = getMarriage(project, person.id, id)
                const line = marriageLine(m)
                return (
                  <div key={id}>
                    <PersonLink p={P[id]} onPick={onPick} />
                    {line && <div className="pv-marriage">⚭ {line}</div>}
                  </div>
                )
              })}
            </div>
          </div>
        )}
        {kids.length > 0 && (
          <div className="kv">
            <span>{t('p.children')}</span>
            <div>
              {kids.map((c) => (
                <div key={c.id}>
                  <PersonLink p={c} onPick={onPick} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {person.notes && <div className="section notes">{person.notes}</div>}
      {docs.length > 0 && (
        <div className="section">
          <h3>{t('p.docs')}</h3>
          {docs.map((d) => (
            <DocView key={d.id} d={d} url={docUrl(d)} source={d.sourceId ? project.sources?.[d.sourceId] : undefined} />
          ))}
        </div>
      )}
    </div>
  )
}
