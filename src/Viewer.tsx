// Read-only viewer = the exported mini-site. Data comes from data.js (window.__GENEALOGY__).
import { useMemo, useState } from 'react'
import { Tree } from './Tree'
import { PersonView } from './PersonView'
import { fullName, years } from './types'
import type { SiteData } from './exporter'
import { t } from './i18n'

declare global {
  interface Window {
    __GENEALOGY__?: SiteData
  }
}

export function Viewer() {
  const data = window.__GENEALOGY__
  const [focusId, setFocusId] = useState<string | null>(data?.project.focusId ?? null)
  const [selectedId, setSelectedId] = useState<string | null>(data?.project.focusId ?? null)
  const [query, setQuery] = useState('')
  const people = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return Object.values(data.project.people)
      .filter((p) => !q || `${fullName(p)} ${p.maidenName} ${p.altNames}`.toLowerCase().includes(q))
      .sort((a, b) => fullName(a).localeCompare(fullName(b)))
  }, [data, query])

  if (!data) return <div className="loading">data.js не найден — откройте index.html из распакованной папки сайта.</div>
  const { project, docPaths } = data
  const selected = selectedId ? project.people[selectedId] : undefined
  const pick = (id: string) => setSelectedId(id)
  const focus = (id: string) => {
    setFocusId(id)
    setSelectedId(id)
  }

  return (
    <div className="app viewer">
      <header>
        <div className="brand">
          <h1>{project.title}</h1>
        </div>
        <nav>
          <span className="badge">{t('viewer.badge')}</span>
        </nav>
      </header>
      <main>
        <aside className="list">
          <input className="search" placeholder={t('list.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="list-items">
            {people.map((p) => (
              <button key={p.id} className={`list-item ${p.id === selectedId ? 'on' : ''}`} onClick={() => pick(p.id)} onDoubleClick={() => focus(p.id)}>
                <span className={`dot sex-${p.sex}`} />
                <span className="li-name">{fullName(p)}</span>
                <span className="li-years">{years(p)}</span>
              </button>
            ))}
          </div>
        </aside>
        <section className="canvas">
          <Tree project={project} focusId={focusId} selectedId={selectedId} onSelect={pick} onFocus={focus} photoUrl={(id) => docPaths[id]} />
        </section>
        <aside className="panel">
          {selected ? (
            <>
              <button className="ghost" onClick={() => focus(selected.id)}>
                🌳 {t('p.focus')}
              </button>
              <PersonView project={project} person={selected} onPick={pick} docUrl={(d) => docPaths[d.id]} />
            </>
          ) : (
            <div className="muted">{t('viewer.select')}</div>
          )}
        </aside>
      </main>
    </div>
  )
}
