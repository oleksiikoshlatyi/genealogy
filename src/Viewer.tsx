// Read-only viewer = the exported mini-site. Data comes from data.js (window.__GENEALOGY__).
import { useMemo, useState } from 'react'
import { Tree } from './Tree'
import { PersonView } from './PersonView'
import { fullName, searchText, years } from './types'
import { useNameMode } from './names'
import { NameSwitch } from './NameSwitch'
import type { SiteData } from './exporter'
import { initLang, t, useLang } from './i18n'
import { LangSwitch } from './LangSwitch'

if (window.__GENEALOGY__?.lang) initLang(window.__GENEALOGY__.lang)

declare global {
  interface Window {
    __GENEALOGY__?: SiteData
  }
}

export function Viewer() {
  useLang()
  const nameMode = useNameMode()
  const data = window.__GENEALOGY__
  const [focusId, setFocusId] = useState<string | null>(data?.project.focusId ?? null)
  const [selectedId, setSelectedId] = useState<string | null>(data?.project.focusId ?? null)
  const [query, setQuery] = useState('')
  const people = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return Object.values(data.project.people)
      .filter((p) => !q || searchText(p).includes(q))
      .sort((a, b) => fullName(a).localeCompare(fullName(b)))
  }, [data, query, nameMode])

  if (!data) return <div className="loading">{t('viewer.noData')}</div>
  const { project, docPaths } = data
  const selected = selectedId ? project.people[selectedId] : undefined
  const pick = (id: string) => setSelectedId(id)
  const focus = (id: string) => {
    setFocusId(id)
    setSelectedId(id)
  }

  return (
    <div className="app viewer">
      <header className="viewer-header">
        <div className="brand">
          <h1>{project.title}</h1>
          <span className="badge">{t('viewer.badge')}</span>
        </div>
        <div className="prefs">
          <NameSwitch />
          <LangSwitch />
        </div>
      </header>
      <main>
        <aside className="list">
          <input className="search" placeholder={t('list.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="list-items">
            {people.map((p) => (
              <button key={p.id} className={`list-item ${p.id === selectedId ? 'on' : ''}`} onClick={() => pick(p.id)} onDoubleClick={() => focus(p.id)}>
                <span className={`dot sex-${p.sex}`} />
                <span className="li-text">
                  <span className="li-name" title={fullName(p)}>{fullName(p)}</span>
                  {years(p) && <span className="li-years">{years(p)}</span>}
                </span>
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
