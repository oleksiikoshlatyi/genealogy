import JSZip from 'jszip'
import { extOf, getFile } from './store'
import type { Project } from './types'
import { exportGedcom } from './gedcom'
import { getLang, t } from './i18n'

export interface SiteData {
  project: Project
  docPaths: Record<string, string>
  exportedAt: string
  lang?: string // UI language at export time = default language of the mini-site
}

/** Builds the offline mini-site: index.html (viewer) + data.js + docs/ */
export async function exportSite(p: Project, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const res = await fetch('./viewer.html', { cache: 'no-cache' })
  if (!res.ok) throw new Error(t('err.noViewer', { s: res.status }))
  let html = await res.text()
  html = html.replace('<head>', '<head>\n    <script src="data.js"></script>')
  html = html.replace(/<html lang="[^"]*"/, `<html lang="${getLang()}"`)
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(p.title)}</title>`)

  const zip = new JSZip()
  const root = zip.folder(safeName(p.title) || 'genealogy')!
  const docPaths: Record<string, string> = {}
  const docs = Object.values(p.docs)
  let i = 0
  for (const d of docs) {
    const b = await getFile(d.id)
    if (b) {
      const path = `docs/${d.id}.${extOf(d.fileName, d.mime)}`
      root.file(path, b)
      docPaths[d.id] = path
    }
    onProgress?.(++i, docs.length)
  }
  const data: SiteData = { project: p, docPaths, exportedAt: new Date().toISOString(), lang: getLang() }
  root.file('data.js', 'window.__GENEALOGY__ = ' + JSON.stringify(data) + ';\n')
  root.file('index.html', html)
  root.file('tree.ged', exportGedcom(p, { docPath: (id) => docPaths[id] }))
  return zip.generateAsync({ type: 'blob', compression: 'STORE' })
}

export function safeName(s: string): string {
  return s.trim().replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60)
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}
