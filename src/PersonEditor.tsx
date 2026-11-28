import { useState } from 'react'
import { vocabulary } from './vocab'
import { checkPerson, PROOF_STATUSES } from './gps'
import { addRelative as addRelativeTo, type RelativeKind } from './relatives'
import { getMarriage, marriageKey, type Marriage } from './types'
import { childrenOf, fullName, lifeStatus, newId, newSource, sourceLabel, SOURCE_KINDS, type DocKind, type DocMeta, type LifeStatus, type Person, type Project, type NameForm, type Sex, type Source, type SourceKind } from './types'
import { t } from './i18n'
import { DocThumb, LifeHeart, PersonLink } from './PersonView'
import { IconButton } from './IconButton'

type Update = (fn: (p: Project) => Project) => void

interface Props {
  project: Project
  person: Person
  update: Update
  onPick: (id: string) => void
  onFocus: (id: string) => void
  onClose: () => void
  docUrl: (d: DocMeta) => string | undefined
  addFiles: (personId: string, files: FileList) => void
  onPickPhoto: (personId: string) => void
  removeDoc: (docId: string) => void
}

const KINDS: DocKind[] = ['birth', 'baptism', 'marriage', 'death', 'census', 'photo', 'other']

function Field({ label, value, onChange, multiline, placeholder, suggestions, listId }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean; placeholder?: string; suggestions?: string[]; listId?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} rows={3} />
      ) : (
        <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} list={suggestions ? listId : undefined} autoComplete="off" />
      )}
      {/* type-ahead suggestions; any custom text is still accepted */}
      {suggestions && listId && (
        <datalist id={listId}>
          {suggestions.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </label>
  )
}

function PersonSelect({ project, value, exclude, sex, onChange }: { project: Project; value: string | null; exclude: string; sex?: Sex; onChange: (id: string | null) => void }) {
  const options = Object.values(project.people)
    .filter((p) => p.id !== exclude && (!sex || p.sex === sex || p.sex === 'U'))
    .sort((a, b) => fullName(a).localeCompare(fullName(b)))
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{t('p.none')}</option>
      {options.map((p) => (
        <option key={p.id} value={p.id}>
          {fullName(p)}
        </option>
      ))}
    </select>
  )
}

function SourcePicker({ project, doc, update, setDoc }: { project: Project; doc: DocMeta; update: Update; setDoc: (id: string, patch: Partial<DocMeta>) => void }) {
  const [editing, setEditing] = useState(false)
  const src = doc.sourceId ? project.sources[doc.sourceId] : undefined
  const setSrc = (patch: Partial<Source>) =>
    src && update((pr) => ({ ...pr, sources: { ...pr.sources, [src.id]: { ...pr.sources[src.id], ...patch } } }))
  const used = src ? Object.values(project.docs).filter((d) => d.sourceId === src.id).length : 0
  const all = Object.values(project.sources).sort((a, b) => sourceLabel(a).localeCompare(sourceLabel(b)))
  return (
    <>
      <label className="field">
        <span>{t('src.label')}</span>
        <select
          value={src ? src.id : ''}
          onChange={(e) => {
            const v = e.target.value
            if (v === '__new') {
              const s = newSource({ kind: doc.archive ? 'archive' : 'other', publisher: doc.archive, url: doc.url })
              update((pr) => ({ ...pr, sources: { ...pr.sources, [s.id]: s }, docs: { ...pr.docs, [doc.id]: { ...pr.docs[doc.id], sourceId: s.id } } }))
              setEditing(true)
            } else {
              setDoc(doc.id, { sourceId: v || null })
              setEditing(false)
            }
          }}
        >
          <option value="">{t('src.none')}</option>
          {all.map((s) => (
            <option key={s.id} value={s.id}>
              {sourceLabel(s)}
            </option>
          ))}
          <option value="__new">{t('src.new')}</option>
        </select>
      </label>
      {src && (
        <>
          <Field label={t('src.page')} value={doc.sourcePage ?? ''} onChange={(v) => setDoc(doc.id, { sourcePage: v })} />
          {editing || !src.title ? (
            <div className="source-box">
              {used > 1 && <div className="muted small">{t('src.used', { n: used })}</div>}
              <div className="grid2">
                <label className="field">
                  <span>{t('src.kind')}</span>
                  <select value={src.kind} onChange={(e) => setSrc({ kind: e.target.value as SourceKind })}>
                    {SOURCE_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t('src.kind.' + k)}
                      </option>
                    ))}
                  </select>
                </label>
                <Field label={t('src.year')} value={src.year} onChange={(v) => setSrc({ year: v })} />
              </div>
              <Field label={t('src.title')} value={src.title} onChange={(v) => setSrc({ title: v })} />
              <Field label={t('src.author')} value={src.author} onChange={(v) => setSrc({ author: v })} />
              <Field label={t('src.publisher')} value={src.publisher} onChange={(v) => setSrc({ publisher: v })} />
              <Field label={t('src.url')} value={src.url} onChange={(v) => setSrc({ url: v })} />
              <Field label={t('src.notes')} value={src.notes} onChange={(v) => setSrc({ notes: v })} multiline />
              {src.title && (
                <div className="row" style={{ marginBottom: 8 }}>
                  <button onClick={() => setEditing(false)}>{t('src.done')}</button>
                </div>
              )}
            </div>
          ) : (
            <div className="row" style={{ marginBottom: 10 }}>
              <button className="ghost" onClick={() => setEditing(true)}>
                {t('src.edit')}
              </button>
              <button className="ghost" onClick={() => setDoc(doc.id, { sourceId: null })}>
                {t('src.unlink')}
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}

export function PersonEditor({ project, person, update, onPick, onFocus, onClose, docUrl, addFiles, removeDoc, onPickPhoto }: Props) {
  const id = person.id
  const set = (patch: Partial<Person>) => update((pr) => ({ ...pr, people: { ...pr.people, [id]: { ...pr.people[id], ...patch } } }))
  const setEv = (k: 'birth' | 'baptism' | 'death', f: 'date' | 'place', v: string) => {
    const patch: Partial<Person> = { [k]: { ...person[k], [f]: v } }
    if (k === 'death' && v.trim() && person.status === 'unknown') patch.status = 'deceased'
    set(patch)
  }
  const setDoc = (docId: string, patch: Partial<DocMeta>) => update((pr) => ({ ...pr, docs: { ...pr.docs, [docId]: { ...pr.docs[docId], ...patch } } }))
  const [linkSpouse, setLinkSpouse] = useState(false)
  const setAlt = (patch: Partial<NameForm>) => set({ alt: { ...person.alt, ...patch } })

  const addRelative = (kind: RelativeKind) => {
    const nid = newId('p')
    update((pr) => addRelativeTo(pr, id, kind, nid).project)
    onPick(nid)
  }

  const linkSpouseTo = (other: string | null) => {
    setLinkSpouse(false)
    if (!other || person.spouseIds.includes(other)) return
    update((pr) => {
      const a = pr.people[id], b = pr.people[other]
      return { ...pr, people: { ...pr.people, [id]: { ...a, spouseIds: [...a.spouseIds, other] }, [other]: { ...b, spouseIds: [...b.spouseIds, id] } } }
    })
  }
  const setMarriage = (other: string, patch: Partial<Marriage>) =>
    update((pr) => {
      const k = marriageKey(id, other)
      return { ...pr, marriages: { ...(pr.marriages ?? {}), [k]: { ...getMarriage(pr, id, other), ...patch } } }
    })
  const unlinkSpouse = (other: string) =>
    update((pr) => {
      const a = pr.people[id], b = pr.people[other]
      const marriages = { ...(pr.marriages ?? {}) }
      delete marriages[marriageKey(id, other)]
      return {
        ...pr,
        marriages,
        people: { ...pr.people, [id]: { ...a, spouseIds: a.spouseIds.filter((x) => x !== other) }, [other]: { ...b, spouseIds: b.spouseIds.filter((x) => x !== id) } },
      }
    })

  const remove = () => {
    if (!confirm(t('confirm.delete'))) return
    const orphaned = Object.values(project.docs)
      .filter((d) => d.personIds.includes(id) && d.personIds.every((x) => x === id))
      .map((d) => d.id)
    update((pr) => {
      const people: Record<string, Person> = {}
      for (const p of Object.values(pr.people)) {
        if (p.id === id) continue
        people[p.id] = {
          ...p,
          fatherId: p.fatherId === id ? null : p.fatherId,
          motherId: p.motherId === id ? null : p.motherId,
          spouseIds: p.spouseIds.filter((x) => x !== id),
        }
      }
      const docs: Record<string, DocMeta> = {}
      for (const d of Object.values(pr.docs)) {
        const nextIds = d.personIds.filter((x) => x !== id)
        if (nextIds.length > 0) docs[d.id] = { ...d, personIds: nextIds }
      }
      const rest = Object.keys(people)
      const marriages = Object.fromEntries(Object.entries(pr.marriages ?? {}).filter(([k]) => !k.split('|').includes(id)))
      return { ...pr, people, docs, marriages, focusId: pr.focusId === id ? rest[0] ?? null : pr.focusId }
    })
    orphaned.forEach((docId) => removeDoc(docId))
    onClose()
  }

  const docs = Object.values(project.docs).filter((d) => d.personIds.includes(id))
  const issues = checkPerson(project, person)
  const kids = childrenOf(project, id)

  return (
    <div className="editor">
      {issues.length > 0 && (
        <div className="gps-issues" role="status">
          <b>⚠ {t('gps.issuesTitle')}</b>
          <ul>
            {issues.map((x, i) => (
              <li key={i}>{x.text}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="editor-actions">
        <button onClick={() => onFocus(id)}>🌳 {t('p.focus')}</button>
        <div className="editor-actions-right">
          <IconButton icon="🗑️" label={t('p.delete')} className="danger" tipAlign="right" onClick={remove} />
          <IconButton icon="✕" label={t('p.close')} className="close-btn" tipAlign="right" onClick={onClose} />
        </div>
      </div>

      <div className="photo-row">
        <button className="photo-circle" aria-label={t(person.photoDocId ? 'photo.change' : 'photo.add')} title={t(person.photoDocId ? 'photo.change' : 'photo.add')} onClick={() => onPickPhoto(id)}>
          {(() => {
            const d = person.photoDocId ? project.docs[person.photoDocId] : undefined
            const url = d ? docUrl(d) : undefined
            return url ? <img src={url} alt="" /> : <span>{(person.firstName || person.lastName || '?')[0]}</span>
          })()}
        </button>
        <div className="photo-actions">
          <button onClick={() => onPickPhoto(id)}>{t(person.photoDocId ? 'photo.change' : 'photo.add')}</button>
          {person.photoDocId && (
            <button className="ghost" onClick={() => set({ photoDocId: null })}>
              {t('photo.remove')}
            </button>
          )}
        </div>
      </div>

      <div className="name-block">
        <h4>{t('name.orig')}</h4>
        <div className="grid2">
          <Field label={t('p.lastName')} value={person.lastName} onChange={(v) => set({ lastName: v })} />
          <Field label={t('p.firstName')} value={person.firstName} onChange={(v) => set({ firstName: v })} />
          <Field label={t('p.patronymic')} value={person.patronymic} onChange={(v) => set({ patronymic: v })} />
          <Field label={t('p.maidenName')} value={person.maidenName} onChange={(v) => set({ maidenName: v })} />
        </div>
        <Field label={t('name.lang')} placeholder={t('name.langPh')} value={person.nameLang} onChange={(v) => set({ nameLang: v })} />
      </div>
      <div className="name-block">
        <h4>
          {t('name.alt')}
          {!person.alt.lastName && !person.alt.firstName && !person.alt.patronymic && !person.alt.maidenName && (
            <button
              className="ghost"
              onClick={() => setAlt({ lastName: person.lastName, firstName: person.firstName, patronymic: person.patronymic, maidenName: person.maidenName })}
            >
              {t('name.copy')}
            </button>
          )}
        </h4>
        <div className="grid2">
          <Field label={t('p.lastName')} value={person.alt.lastName} onChange={(v) => setAlt({ lastName: v })} />
          <Field label={t('p.firstName')} value={person.alt.firstName} onChange={(v) => setAlt({ firstName: v })} />
          <Field label={t('p.patronymic')} value={person.alt.patronymic} onChange={(v) => setAlt({ patronymic: v })} />
          <Field label={t('p.maidenName')} value={person.alt.maidenName} onChange={(v) => setAlt({ maidenName: v })} />
        </div>
        <Field label={t('name.lang')} placeholder={t('name.altLangPh')} value={person.alt.lang} onChange={(v) => setAlt({ lang: v })} />
      </div>
      <Field label={t('p.altNames')} value={person.altNames} onChange={(v) => set({ altNames: v })} />
      <label className="field">
        <span>{t('p.sex')}</span>
        <div className="seg">
          {(['M', 'F', 'U'] as Sex[]).map((s) => (
            <button key={s} className={person.sex === s ? 'on' : ''} onClick={() => set({ sex: s })}>
              {t('p.sex.' + s)}
            </button>
          ))}
        </div>
      </label>
      <label className="field">
        <span>{t('p.status')}</span>
        <div className="seg">
          {(['alive', 'deceased', 'unknown'] as LifeStatus[]).map((st) => {
            const active = lifeStatus(person) === st
            const label = st === 'unknown' ? t('p.status.unknown') : t(`p.status.${st}.${person.sex}`)
            return (
              <button
                key={st}
                className={active ? `on status-btn-${st}` : ''}
                onClick={() => set({ status: st })}
              >
                {st !== 'unknown' && <LifeHeart status={st} size={13} pulse={active} />}
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </label>

      {(['birth', 'baptism', 'death'] as const).map((k) => (
        <div className="event" key={k}>
          <div className="event-label">{t('p.' + k)}</div>
          <div className="grid2">
            <input placeholder={t('p.date')} value={person[k].date} onChange={(e) => setEv(k, 'date', e.target.value)} />
            <input placeholder={t('p.place')} value={person[k].place} onChange={(e) => setEv(k, 'place', e.target.value)} />
          </div>
        </div>
      ))}
      <Field label={t('p.occupation')} value={person.occupation} onChange={(v) => set({ occupation: v })} />
      <Field label={t('p.residence')} value={person.residence} onChange={(v) => set({ residence: v })} placeholder={t('p.residenceHint')} />
      <div className="grid2">
        <Field label={t('p.estate')} value={person.estate} onChange={(v) => set({ estate: v })} placeholder={t('p.estateHint')} suggestions={vocabulary('estate', project)} listId="vocab-estate" />
        <Field label={t('p.religion')} value={person.religion} onChange={(v) => set({ religion: v })} placeholder={t('p.religionHint')} suggestions={vocabulary('religion', project)} listId="vocab-religion" />
      </div>
      <Field label={t('p.notes')} value={person.notes} onChange={(v) => set({ notes: v })} multiline />

      <h3>{t('p.family')}</h3>
      {(person.fatherId || person.motherId) && (
        <div className="proof-box">
          <span className="proof-label">{t('gps.proof')}</span>
          <div className="seg proof-seg">
            {PROOF_STATUSES.map((st) => (
              <button
                key={st}
                className={`${person.parentsProof?.status === st ? 'on' : ''} proof-${st}`}
                onClick={() => set({ parentsProof: { note: person.parentsProof?.note ?? '', status: person.parentsProof?.status === st ? '' : st } })}
              >
                {t('gps.ps.' + st)}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            placeholder={t('gps.notePh')}
            value={person.parentsProof?.note ?? ''}
            onChange={(e) => set({ parentsProof: { status: person.parentsProof?.status ?? '', note: e.target.value } })}
          />
        </div>
      )}
      <div className="rel">
        <span>{t('p.father')}</span>
        <PersonSelect project={project} value={person.fatherId} exclude={id} sex="M" onChange={(v) => set({ fatherId: v })} />
        {!person.fatherId && <button onClick={() => addRelative('father')}>{t('p.addFather')}</button>}
      </div>
      <div className="rel">
        <span>{t('p.mother')}</span>
        <PersonSelect project={project} value={person.motherId} exclude={id} sex="F" onChange={(v) => set({ motherId: v })} />
        {!person.motherId && <button onClick={() => addRelative('mother')}>{t('p.addMother')}</button>}
      </div>
      <div className="rel rel-list">
        <span>{t('p.spouses')}</span>
        <div>
          {person.spouseIds.map((s) => {
            const m = getMarriage(project, id, s)
            return (
              <div key={s} className="spouse-row">
                <div className="chip">
                  <PersonLink p={project.people[s]} onPick={onPick} />
                  <button className="x" onClick={() => unlinkSpouse(s)}>
                    ×
                  </button>
                </div>
                <div className="marriage-grid">
                  <label>
                    <span>{t('marr.date')}</span>
                    <input placeholder={t('p.date')} value={m.date} onChange={(e) => setMarriage(s, { date: e.target.value })} />
                  </label>
                  <label>
                    <span>{t('marr.divorce')}</span>
                    <input value={m.divorceDate} onChange={(e) => setMarriage(s, { divorceDate: e.target.value })} />
                  </label>
                  <label className="wide">
                    <span>{t('marr.place')}</span>
                    <input value={m.place} onChange={(e) => setMarriage(s, { place: e.target.value })} />
                  </label>
                </div>
              </div>
            )
          })}
          <div className="row">
            <button onClick={() => addRelative('spouse')}>{t('p.addSpouse')}</button>
            {linkSpouse ? (
              <PersonSelect project={project} value={null} exclude={id} onChange={linkSpouseTo} />
            ) : (
              <button className="ghost" onClick={() => setLinkSpouse(true)}>
                {t('p.linkSpouse')}
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="rel rel-list">
        <span>{t('p.children')}</span>
        <div>
          {kids.map((c) => (
            <div key={c.id}>
              <PersonLink p={c} onPick={onPick} />
            </div>
          ))}
          <button onClick={() => addRelative('child')}>{t('p.addChild')}</button>
        </div>
      </div>

      <h3>{t('p.docs')}</h3>
      <label className="upload">
        {t('doc.add')}
        <input
          type="file"
          multiple
          accept="image/*,application/pdf"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(id, e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      {docs.map((d) => {
        const url = docUrl(d)
        return (
          <div className="doc-edit" key={d.id}>
            <a href={url} target="_blank" rel="noreferrer">
              <DocThumb d={d} url={url} />
            </a>
            <div className="doc-fields">
              <Field label={t('doc.title')} value={d.title} onChange={(v) => setDoc(d.id, { title: v })} />
              <div className="grid2">
                <label className="field">
                  <span>{t('doc.kind')}</span>
                  <select value={d.kind} onChange={(e) => setDoc(d.id, { kind: e.target.value as DocKind })}>
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t('doc.kind.' + k)}
                      </option>
                    ))}
                  </select>
                </label>
                <Field label={t('doc.archive')} value={d.archive} onChange={(v) => setDoc(d.id, { archive: v })} />
              </div>
              <Field label={t('doc.reference')} value={d.reference} onChange={(v) => setDoc(d.id, { reference: v })} />
              {/* GPS: how strong is this evidence */}
              <div className="grid3 gps-class" title={t('gps.classHint')}>
                <label className="field">
                  <span>{t('gps.sourceType')}</span>
                  <select value={d.sourceType ?? ''} onChange={(e) => setDoc(d.id, { sourceType: e.target.value as DocMeta['sourceType'] })}>
                    <option value="">—</option>
                    {(['original', 'derivative', 'authored'] as const).map((k) => (
                      <option key={k} value={k}>
                        {t('gps.st.' + k)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t('gps.info')}</span>
                  <select value={d.info ?? ''} onChange={(e) => setDoc(d.id, { info: e.target.value as DocMeta['info'] })}>
                    <option value="">—</option>
                    {(['primary', 'secondary', 'unknown'] as const).map((k) => (
                      <option key={k} value={k}>
                        {t('gps.in.' + k)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t('gps.evidence')}</span>
                  <select value={d.evidence ?? ''} onChange={(e) => setDoc(d.id, { evidence: e.target.value as DocMeta['evidence'] })}>
                    <option value="">—</option>
                    {(['direct', 'indirect', 'negative'] as const).map((k) => (
                      <option key={k} value={k}>
                        {t('gps.ev.' + k)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <Field label={t('doc.url')} value={d.url} onChange={(v) => setDoc(d.id, { url: v })} />
              <SourcePicker project={project} doc={d} update={update} setDoc={setDoc} />
              <Field label={t('doc.transcription')} value={d.transcription} onChange={(v) => setDoc(d.id, { transcription: v })} multiline />
              <label className="field">
                <span>{t('doc.alsoFor')}</span>
                <select
                  value=""
                  onChange={(e) => e.target.value && setDoc(d.id, { personIds: [...new Set([...d.personIds, e.target.value])] })}
                >
                  <option value="">+ …</option>
                  {Object.values(project.people)
                    .filter((p) => !d.personIds.includes(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {fullName(p)}
                      </option>
                    ))}
                </select>
              </label>
              {d.personIds.length > 1 && (
                <div className="chips">
                  {d.personIds
                    .filter((x) => x !== id)
                    .map((x) => (
                      <span className="chip" key={x}>
                        <PersonLink p={project.people[x]} onPick={onPick} />
                        <button className="x" onClick={() => setDoc(d.id, { personIds: d.personIds.filter((y) => y !== x) })}>
                          ×
                        </button>
                      </span>
                    ))}
                </div>
              )}
              <div className="row">
                {d.mime.startsWith('image/') && (
                  <button className={person.photoDocId === d.id ? 'on' : 'ghost'} onClick={() => set({ photoDocId: person.photoDocId === d.id ? null : d.id })}>
                    {t('p.setPhoto')}
                  </button>
                )}
                <button
                  className="danger ghost"
                  onClick={() => {
                    if (!confirm(t('confirm.deleteDoc'))) return
                    if (d.personIds.length > 1) setDoc(d.id, { personIds: d.personIds.filter((x) => x !== id) })
                    else removeDoc(d.id)
                  }}
                >
                  {t('doc.delete')}
                </button>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export const makeDoc = (personId: string, f: File): DocMeta => ({
  id: newId('d'),
  personIds: [personId],
  title: f.name.replace(/\.[^.]+$/, ''),
  kind: f.type.startsWith('image/') ? 'other' : 'other',
  archive: '',
  reference: '',
  url: '',
  transcription: '',
  sourceId: null,
  sourcePage: '',
  fileName: f.name,
  mime: f.type || 'application/octet-stream',
  size: f.size,
  addedAt: new Date().toISOString(),
})
