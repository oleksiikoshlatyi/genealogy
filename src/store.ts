// Local persistence: everything stays in this browser (IndexedDB).
import { createStore, get, set, del, keys } from 'idb-keyval'
import JSZip from 'jszip'
import { emptyProject, normalizeProject, type Project } from './types'
import { t } from './i18n'

const meta = createStore('genealogy-db', 'project')
const files = createStore('genealogy-files', 'blobs')

export async function loadProject(): Promise<Project> {
  const p = (await get('current', meta)) as Project | undefined
  return p && p.format === 'genealogy-project' ? normalizeProject(p) : emptyProject()
}

export async function saveProject(p: Project): Promise<void> {
  await set('current', { ...p, updatedAt: new Date().toISOString() }, meta)
}

export const putFile = (id: string, blob: Blob) => set(id, blob, files)
export const getFile = (id: string) => get(id, files) as Promise<Blob | undefined>
export const deleteFile = (id: string) => del(id, files)

export async function clearAll(): Promise<void> {
  for (const k of await keys(files)) await del(k, files)
  await del('current', meta)
}

export function extOf(name: string, mime: string): string {
  const m = name.match(/\.([a-z0-9]{1,5})$/i)
  if (m) return m[1].toLowerCase()
  if (mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('image/')) return mime.slice(6).replace('jpeg', 'jpg')
  return 'bin'
}

/** Project file = ZIP with project.json + files/<docId>.<ext> */
export async function exportProjectZip(p: Project): Promise<Blob> {
  const zip = new JSZip()
  zip.file('project.json', JSON.stringify(p, null, 2))
  for (const d of Object.values(p.docs)) {
    const b = await getFile(d.id)
    if (b) zip.file(`files/${d.id}.${extOf(d.fileName, d.mime)}`, b)
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' })
}

export async function importProjectZip(file: Blob): Promise<Project> {
  const zip = await JSZip.loadAsync(file)
  const pj = zip.file('project.json')
  if (!pj) throw new Error(t('err.noProjectJson'))
  const raw = JSON.parse(await pj.async('string')) as Project
  if (raw?.format !== 'genealogy-project') throw new Error(t('err.badFormat'))
  const p = normalizeProject(raw)
  await clearAll()
  for (const d of Object.values(p.docs)) {
    const f = zip.file(`files/${d.id}.${extOf(d.fileName, d.mime)}`)
    if (f) await putFile(d.id, new Blob([await f.async('arraybuffer')], { type: d.mime }))
  }
  await saveProject(p)
  return p
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
