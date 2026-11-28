// Creating a new relative of an existing person — shared by the side editor and the tree context menu.
import { emptyName, newId, newPerson, type Person, type Project, type Sex } from './types'

export type RelativeKind = 'father' | 'mother' | 'spouse' | 'child' | 'son' | 'daughter' | 'brother' | 'sister'

/** Can this relative be added right now? (a parent slot must be free; siblings need a known parent) */
export function canAddRelative(person: Person, kind: RelativeKind): boolean {
  if (kind === 'father') return !person.fatherId
  if (kind === 'mother') return !person.motherId
  if (kind === 'brother' || kind === 'sister') return !!(person.fatherId || person.motherId)
  return true
}

/** Pure: returns the updated project and the id of the new person (null if not possible).
 *  Pass `id` to make it deterministic (React may run state updaters twice). */
export function addRelative(pr: Project, personId: string, kind: RelativeKind, id = newId('p')): { project: Project; id: string | null } {
  const person = pr.people[personId]
  if (!person || !canAddRelative(person, kind)) return { project: pr, id: null }
  const male = kind === 'father' || kind === 'son' || kind === 'brother'
  const female = kind === 'mother' || kind === 'daughter' || kind === 'sister'
  const sex: Sex = male ? 'M' : female ? 'F' : kind === 'spouse' ? (person.sex === 'M' ? 'F' : person.sex === 'F' ? 'M' : 'U') : 'U'
  // the paternal surname is inherited by the father, by a man's children and by siblings
  const isChild = kind === 'child' || kind === 'son' || kind === 'daughter'
  const isSibling = kind === 'brother' || kind === 'sister'
  const inherit = kind === 'father' || isSibling || (isChild && person.sex === 'M')
  const np = newPerson({
    id,
    nameLang: person.nameLang,
    alt: { ...emptyName(), lastName: inherit ? person.alt.lastName : '', lang: person.alt.lang },
    sex,
    lastName: inherit ? person.lastName : '',
  })
  const people = { ...pr.people, [np.id]: np }
  const me = { ...person }
  if (kind === 'father') me.fatherId = np.id
  if (kind === 'mother') me.motherId = np.id
  if (kind === 'spouse') {
    me.spouseIds = [...me.spouseIds, np.id]
    np.spouseIds = [personId]
  }
  if (isChild) {
    if (me.sex === 'F') np.motherId = personId
    else np.fatherId = personId
    const sp = me.spouseIds[0]
    if (sp && people[sp]) {
      if (me.sex === 'F') np.fatherId = sp
      else np.motherId = sp
    }
  }
  if (isSibling) {
    np.fatherId = me.fatherId
    np.motherId = me.motherId
  }
  people[personId] = me
  return { project: { ...pr, people }, id: np.id }
}
