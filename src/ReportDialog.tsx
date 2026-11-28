import JSZip from 'jszip'
import { useEffect, useMemo, useState } from 'react'
import { t } from './i18n'
import { ancestorsOf, buildReport, directLine, generationOf } from './report'
import { download, extOf, getFile } from './store'
import { fullName, type Project } from './types'

interface Props {
  project: Project
  initialId: string | null
  onClose: () => void
  onError: (e: unknown) => void
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })

/** Choose applicant + ancestor, then open a printable report or download it as a ZIP with the appendix files. */
export function ReportDialog({ project, initialId, onClose, onError }: Props) {
  const people = useMemo(() => Object.values(project.people).sort((a, b) => fullName(a).localeCompare(fullName(b))), [project])
  const [applicant, setApplicant] = useState(initialId && project.people[initialId] ? initialId : people[0]?.id ?? '')
  const ancestors = useMemo(() => (applicant ? ancestorsOf(project, applicant) : []), [project, applicant])
  const [ancestor, setAncestor] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    // default: the most distant known ancestor
    setAncestor(ancestors.length ? ancestors[ancestors.length - 1].person.id : '')
  }, [ancestors])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const line = applicant && ancestor ? directLine(project, applicant, ancestor) : null
  const ext = (d: { fileName: string; mime: string }) => extOf(d.fileName, d.mime)

  const openPrint = async () => {
    if (!line) return
    // open the window synchronously (popup blockers), fill it when images are read
    const w = window.open('', '_blank')
    setBusy(true)
    try {
      const pre = buildReport(project, line, () => undefined, ext)
      const urls = new Map<number, string>()
      for (const a of pre.appendix)
        if (a.doc.mime.startsWith('image/')) {
          const b = await getFile(a.doc.id)
          if (b) urls.set(a.n, await blobToDataUrl(b))
        }
      const { html } = buildReport(project, line, (a) => urls.get(a.n), ext)
      if (w) {
        w.document.open()
        w.document.write(html)
        w.document.close()
      } else download(new Blob([html], { type: 'text/html;charset=utf-8' }), 'report.html')
    } catch (e) {
      w?.close()
      onError(e)
    } finally {
      setBusy(false)
    }
  }

  const downloadZip = async () => {
    if (!line) return
    setBusy(true)
    try {
      const { html, appendix } = buildReport(project, line, (a) => (a.doc.mime.startsWith('image/') ? a.file : undefined), ext)
      const zip = new JSZip()
      zip.file('report.html', html)
      for (const a of appendix) {
        const b = await getFile(a.doc.id)
        if (b) zip.file(a.file, b)
      }
      const name = fullName(project.people[applicant]).replace(/[\\/:*?"<>|]+/g, '_').trim() || 'report'
      download(await zip.generateAsync({ type: 'blob' }), `${t('rep.fileName')}-${name}.zip`)
    } catch (e) {
      onError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rep-title">
        <div className="modal-head">
          <h2 id="rep-title">{t('rep.title')}</h2>
          <button className="ghost close-btn" aria-label={t('p.close')} onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="muted small">{t('rep.hint')}</p>
        <label className="field">
          <span>{t('rep.applicant')}</span>
          <select value={applicant} onChange={(e) => setApplicant(e.target.value)}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {fullName(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('rep.ancestor')}</span>
          <select value={ancestor} onChange={(e) => setAncestor(e.target.value)} disabled={!ancestors.length}>
            {ancestors.map((a) => (
              <option key={a.person.id} value={a.person.id}>
                № {a.ahnen} — {fullName(a.person)} ({t('rep.up', { g: generationOf(a.ahnen) })})
              </option>
            ))}
          </select>
        </label>
        {!ancestors.length && <p className="warn-text">{t('rep.noAncestors')}</p>}
        {line && (
          <p className="muted small">
            {t('rep.lineInfo', { n: line.length })}: {line.map((s) => fullName(s.person)).join(' → ')}
          </p>
        )}
        <div className="modal-foot">
          <button onClick={downloadZip} disabled={!line || busy}>
            📦 {t('rep.zip')}
          </button>
          <button className="primary" onClick={openPrint} disabled={!line || busy}>
            🖨 {t('rep.open')}
          </button>
        </div>
      </div>
    </div>
  )
}
