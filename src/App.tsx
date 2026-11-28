import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Tree } from './Tree'
import { PersonEditor, makeDoc } from './PersonEditor'
import { clearAll, deleteFile, download, exportProjectZip, getFile, importProjectZip, loadProject, putFile, saveProject } from './store'
import { exportSite, safeName } from './exporter'
import { demoProject } from './demo'
import { exportGedcom, importGedcom } from './gedcom'
import { decodeGedcom } from './encoding'
import { addRelative } from './relatives'
import { CardSettings } from './CardSettings'
import { ReportDialog } from './ReportDialog'
import { defaultCardFields, emptyProject, fullName, newId, newPerson, searchText, years, type DocMeta, type Project } from './types'
import { DEFAULT_TITLES, t, useLang } from './i18n'
import { useNameMode } from './names'
import { NameSwitch } from './NameSwitch'
import { IconButton } from './IconButton'
import { LangSwitch } from './LangSwitch'

interface Toast {
  id: number
  kind: 'error' | 'info'
  text: string
}

export function App() {
  const lang = useLang()
  const nameMode = useNameMode()
  const [project, setProject] = useState<Project | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [cardSettings, setCardSettings] = useState(false)
  const [report, setReport] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const fileInput = useRef<HTMLInputElement>(null)
  const gedInput = useRef<HTMLInputElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const photoFor = useRef<string | null>(null)
  useEffect(() => {
    document.title = t('app.title')
    // the built-in default project title follows the UI language until the user renames it
    if (project && DEFAULT_TITLES.includes(project.title) && project.title !== t('app.defaultTitle'))
      setProject({ ...project, title: t('app.defaultTitle') })
  }, [lang, project])

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setToasts((ts) => [...ts, { id, kind, text }])
    if (kind === 'info') setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 6000)
  }, [])
  const fail = useCallback((e: unknown) => toast('error', e instanceof Error ? e.message : String(e)), [toast])

  useEffect(() => {
    const onErr = (e: ErrorEvent) => fail(e.error ?? e.message)
    const onRej = (e: PromiseRejectionEvent) => fail(e.reason)
    window.addEventListener('error', onErr)
    window.addEventListener('unhandledrejection', onRej)
    return () => {
      window.removeEventListener('error', onErr)
      window.removeEventListener('unhandledrejection', onRej)
    }
  }, [fail])

  useEffect(() => {
    loadProject().then((p) => {
      setProject(p)
      setSelectedId(window.innerWidth > 900 ? p.focusId : null)
    }, fail)
  }, [fail])

  // autosave (debounced)
  useEffect(() => {
    if (!project) return
    const h = setTimeout(() => saveProject(project).catch(fail), 400)
    return () => clearTimeout(h)
  }, [project, fail])

  // object URLs for stored files
  useEffect(() => {
    if (!project) return
    let alive = true
    const missing = Object.keys(project.docs).filter((id) => !urls[id])
    if (!missing.length) return
    Promise.all(missing.map(async (id) => [id, await getFile(id)] as const)).then((pairs) => {
      if (!alive) return
      const add: Record<string, string> = {}
      for (const [id, b] of pairs) if (b) add[id] = URL.createObjectURL(b)
      if (Object.keys(add).length) setUrls((u) => ({ ...u, ...add }))
    })
    return () => {
      alive = false
    }
  }, [project, urls])

  const update = useCallback((fn: (p: Project) => Project) => setProject((p) => (p ? fn(p) : p)), [])

  const people = useMemo(() => {
    if (!project) return []
    const q = query.trim().toLowerCase()
    return Object.values(project.people)
      .filter((p) => !q || searchText(p).includes(q))
      .sort((a, b) => fullName(a).localeCompare(fullName(b)))
  }, [project, query, nameMode])

  if (!project) return <div className="loading">…</div>

  const selected = selectedId ? project.people[selectedId] : undefined
  const focus = (id: string) => {
    update((p) => ({ ...p, focusId: id }))
    setSelectedId(id)
  }

  const addPerson = () => {
    const np = newPerson()
    update((p) => ({ ...p, people: { ...p.people, [np.id]: np }, focusId: p.focusId ?? np.id }))
    setSelectedId(np.id)
  }

  const addFiles = async (personId: string, files: FileList) => {
    try {
      const metas: DocMeta[] = []
      for (const f of Array.from(files)) {
        const m = makeDoc(personId, f)
        await putFile(m.id, f)
        metas.push(m)
      }
      update((p) => {
        const docs = { ...p.docs }
        for (const m of metas) docs[m.id] = m
        return { ...p, docs }
      })
    } catch (e) {
      fail(e)
    }
  }

  /** Store an image as a 'photo' document of the person and show it on the tree card. */
  const setPhoto = async (personId: string, f: File) => {
    if (!f.type.startsWith('image/')) {
      toast('error', t('photo.notImage'))
      return
    }
    try {
      const m: DocMeta = { ...makeDoc(personId, f), kind: 'photo', title: t('photo.title') }
      await putFile(m.id, f)
      update((p) => ({
        ...p,
        docs: { ...p.docs, [m.id]: m },
        people: p.people[personId] ? { ...p.people, [personId]: { ...p.people[personId], photoDocId: m.id } } : p.people,
      }))
    } catch (e) {
      fail(e)
    }
  }
  const pickPhoto = (personId: string) => {
    photoFor.current = personId
    photoInput.current?.click()
  }

  const removeDoc = async (docId: string) => {
    await deleteFile(docId).catch(fail)
    setUrls((prev) => {
      if (!prev[docId]) return prev
      URL.revokeObjectURL(prev[docId])
      const next = { ...prev }
      delete next[docId]
      return next
    })
    update((p) => {
      const docs = { ...p.docs }
      delete docs[docId]
      const ppl = { ...p.people }
      for (const x of Object.values(ppl)) if (x.photoDocId === docId) ppl[x.id] = { ...x, photoDocId: null }
      return { ...p, docs, people: ppl }
    })
  }

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label)
    try {
      await fn()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
    }
  }

  const reset = async (p: Project) => {
    await clearAll()
    Object.values(urls).forEach((u) => URL.revokeObjectURL(u))
    setUrls({})
    setProject(p)
    setSelectedId(window.innerWidth > 900 ? p.focusId : null)
    setListOpen(false)
  }

  return (
    <div className="app">
      {report && <ReportDialog project={project} initialId={selectedId ?? project.focusId} onClose={() => setReport(false)} onError={fail} />}
      {cardSettings && (
        <CardSettings
          value={project.cardFields ?? defaultCardFields()}
          onChange={(v) => update((p) => ({ ...p, cardFields: v }))}
          onClose={() => setCardSettings(false)}
        />
      )}
      <header className="app-header">
        <div className="brand">
          <img src="./favicon.svg" alt="" />
          <input className="title-input" title={t('app.rename')} placeholder={t('app.defaultTitle')} value={project.title} onChange={(e) => update((p) => ({ ...p, title: e.target.value }))} />
        </div>
        <div className="prefs">
          <NameSwitch project={project} />
          <LangSwitch />
        </div>
        <nav className="toolbar">
          <button className="primary" onClick={addPerson}>
            {t('menu.addPerson')}
          </button>
          <span className="sep" />
          <IconButton icon="💾" label={t('menu.save')} onClick={() => run(t('save.busy'), async () => download(await exportProjectZip(project), `${safeName(project.title)}.genealogy.zip`))} />
          <IconButton icon="📂" label={t('menu.open')} onClick={() => fileInput.current?.click()} />
          <IconButton
            icon="🌐"
            label={t('menu.export')}
            onClick={() =>
              run(t('export.busy'), async () => {
                download(await exportSite(project), `${safeName(project.title)}-site.zip`)
                toast('info', t('export.done'))
              })
            }
          />
          <span className="sep" />
          <IconButton icon="⬇️" label={t('menu.gedImport')} onClick={() => gedInput.current?.click()} />
          <IconButton icon="⬆️" label={t('menu.gedExport')} onClick={() => download(new Blob([exportGedcom(project)], { type: 'text/plain;charset=utf-8' }), `${safeName(project.title)}.ged`)} />
          <IconButton icon="📜" label={t('menu.report')} onClick={() => setReport(true)} />
          <IconButton icon="⚙️" label={t('menu.cardFields')} onClick={() => setCardSettings(true)} />
          <span className="sep" />
          <IconButton icon="🌳" label={t('menu.demo')} onClick={() => confirm(t('confirm.demo')) && reset(demoProject())} />
          <IconButton icon="🆕" label={t('menu.newTip')} onClick={() => confirm(t('confirm.new')) && reset(emptyProject())} />
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f && photoFor.current) setPhoto(photoFor.current, f)
            }}
          />
          <input
            ref={gedInput}
            type="file"
            accept=".ged,.gedcom,text/plain"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f && confirm(t('confirm.gedImport')))
                run('…', async () => {
                  const dec = decodeGedcom(await f.arrayBuffer())
                  const r = importGedcom(dec.text, f.name.replace(/\.(ged|gedcom)$/i, ''))
                  await reset(r.project)
                  toast(
                    'info',
                    t('ged.imported', { p: r.people, f: r.families }) +
                      (dec.encoding !== 'utf-8' ? ' ' + t('ged.encoding', { e: dec.encoding }) : '') +
                      (r.skippedMedia ? ' ' + t('ged.media', { n: r.skippedMedia }) : ''),
                  )
                })
            }}
          />
          <input
            ref={fileInput}
            type="file"
            accept=".zip"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f)
                run('…', async () => {
                  const p = await importProjectZip(f)
                  Object.values(urls).forEach((u) => URL.revokeObjectURL(u))
                  setUrls({})
                  setProject(p)
                  setSelectedId(window.innerWidth > 900 ? p.focusId : null)
                })
            }}
          />
        </nav>
      </header>

      <main>
        <aside className={`list ${listOpen ? 'open' : ''}`}>
          <div className="list-head">
            <input className="search" placeholder={t('list.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
            <button type="button" className="x list-close" aria-label={t('p.close')} onClick={() => setListOpen(false)}>
              ×
            </button>
          </div>
          <div className="list-items">
            {people.map((p) => (
              <button
                key={p.id}
                className={`list-item ${p.id === selectedId ? 'on' : ''}`}
                onClick={() => {
                  setSelectedId(p.id)
                  setListOpen(false)
                }}
                onDoubleClick={() => {
                  focus(p.id)
                  setListOpen(false)
                }}
              >
                <span className={`dot sex-${p.sex}`} />
                <span className="li-text">
                  <span className="li-name" title={fullName(p)}>{fullName(p)}</span>
                  {years(p) && <span className="li-years">{years(p)}</span>}
                </span>
              </button>
            ))}
          </div>
          <div className="muted small footnote">🔒 {t('app.local')}</div>
        </aside>

        <section className="canvas">
          {Object.keys(project.people).length > 0 && (
            <button type="button" className="mobile-list-btn" title={t('list.toggle')} aria-label={t('list.toggle')} onClick={() => setListOpen(true)}>
              👥
            </button>
          )}
          <Tree
            emptyActions={
              <>
                <button className="primary" onClick={addPerson}>
                  {t('tree.addFirst')}
                </button>
                <button onClick={() => reset(demoProject())}>{t('tree.loadDemo')}</button>
              </>
            }
            project={project}
            focusId={project.focusId}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onFocus={focus}
            photoUrl={(id) => urls[id]}
            onPickPhoto={pickPhoto}
            onDropPhoto={setPhoto}
            onAddRelative={(pid, kind) => {
              const nid = newId('p')
              update((pr) => addRelative(pr, pid, kind, nid).project)
              setSelectedId(nid)
            }}
          />
        </section>

        {selected && (
          <aside className="panel">
            <PersonEditor
              key={selected.id}
              project={project}
              person={selected}
              update={update}
              onPick={setSelectedId}
              onFocus={focus}
              onClose={() => setSelectedId(null)}
              docUrl={(d) => urls[d.id]}
              addFiles={addFiles}
              onPickPhoto={pickPhoto}
              removeDoc={removeDoc}
            />
          </aside>
        )}
      </main>

      {busy && <div className="busy">{busy}</div>}
      <div className="toasts">
        {toasts.map((x) => (
          <div key={x.id} className={`toast ${x.kind}`}>
            <b>{x.kind === 'error' ? t('err.title') : 'ℹ'}</b> {x.text}
            <button className="x" onClick={() => setToasts((ts) => ts.filter((y) => y.id !== x.id))}>
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
