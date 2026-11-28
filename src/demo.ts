// Fictional demo family (invented names and places) — safe for a public repo.
import { emptyMarriage, emptyProject, marriageKey, newPerson, newSource, type Marriage, type Person, type Project } from './types'

export function demoProject(): Project {
  const p = emptyProject()
  p.title = 'Демо: семья Вербицких (вымышленная)'
  const add = (x: Partial<Person>) => {
    const n = newPerson(x)
    p.people[n.id] = n
    return n
  }
  const ivan = add({ lastName: 'Вербицкий', firstName: 'Иван', patronymic: 'Петрович', alt: { lastName: 'Вербицький', firstName: 'Іван', patronymic: 'Петрович', maidenName: '', lang: 'украинский' }, sex: 'M', birth: { date: '1862', place: 'с. Ясенево, Каменский уезд, Подольская губерния, Российская империя' }, death: { date: '1931', place: 'с. Ясенево, Каменский район, Винницкая область, УССР' }, occupation: 'земледелец', estate: 'крестьянин', religion: 'православный', residence: 'с. Ясенево, двор № 14, Каменский уезд, Подольская губерния' })
  const anna = add({ lastName: 'Вербицкая', firstName: 'Анна', maidenName: 'Ковальчук', alt: { lastName: 'Вербицька', firstName: 'Анна', patronymic: '', maidenName: 'Ковальчук', lang: 'украинский' }, sex: 'F', birth: { date: 'около 1866', place: 'с. Дубки, Каменский уезд, Подольская губерния, Российская империя' }, death: { date: '1940', place: '' } })
  const stepan = add({ lastName: 'Вербицкий', firstName: 'Степан', patronymic: 'Иванович', alt: { lastName: 'Вербицький', firstName: 'Степан', patronymic: 'Іванович', maidenName: '', lang: 'украинский' }, sex: 'M', birth: { date: '1889-03-14', place: 'с. Ясенево, Каменский уезд, Подольская губерния, Российская империя' }, baptism: { date: '1889-03-16', place: 'церковь св. Николая, с. Ясенево, Каменский уезд, Подольская губерния' }, death: { date: '1958', place: 'г. Каменск, Винницкая область, УССР, СССР' }, fatherId: ivan.id, motherId: anna.id, estate: 'мещанин', residence: 'г. Каменск, ул. Садовая, д. 12, Винницкая область, УССР', occupation: 'учитель' })
  const maria = add({ lastName: 'Вербицкая', firstName: 'Мария', maidenName: 'Гаврилюк', alt: { lastName: 'Вербицька', firstName: 'Марія', patronymic: '', maidenName: 'Гаврилюк', lang: 'украинский' }, sex: 'F', birth: { date: '1893', place: 'с. Ольшаны, Брацлавский уезд, Подольская губерния, Российская империя' }, death: { date: '1971', place: 'г. Каменск, Винницкая область, УССР, СССР' } })
  add({ lastName: 'Вербицкая', firstName: 'Ольга', patronymic: 'Ивановна', alt: { lastName: 'Вербицька', firstName: 'Ольга', patronymic: 'Іванівна', maidenName: '', lang: 'украинский' }, sex: 'F', birth: { date: '1892', place: 'с. Ясенево, Каменский уезд, Подольская губерния, Российская империя' }, fatherId: ivan.id, motherId: anna.id })
  const petro = add({ lastName: 'Вербицкий', firstName: 'Пётр', patronymic: 'Степанович', alt: { lastName: 'Вербицький', firstName: 'Петро', patronymic: 'Степанович', maidenName: '', lang: 'украинский' }, sex: 'M', birth: { date: '1915', place: 'с. Ясенево, Каменский уезд, Подольская губерния, Российская империя' }, death: { date: '1989', place: 'г. Каменск, Винницкая область, УССР, СССР' }, fatherId: stepan.id, motherId: maria.id })
  add({ lastName: 'Вербицкая', firstName: 'Евдокия', patronymic: 'Степановна', alt: { lastName: 'Вербицька', firstName: 'Євдокія', patronymic: 'Степанівна', maidenName: '', lang: 'украинский' }, sex: 'F', status: 'deceased', birth: { date: '1919', place: 'с. Ясенево, Каменский уезд, Подольская губерния' }, fatherId: stepan.id, motherId: maria.id })
  const nina = add({ lastName: 'Вербицкая', firstName: 'Нина', maidenName: 'Олейник', alt: { lastName: 'Вербицька', firstName: 'Ніна', patronymic: '', maidenName: 'Олійник', lang: 'украинский' }, sex: 'F', status: 'deceased', birth: { date: '1921', place: 'г. Каменск, Подольская губерния, УССР' } })
  add({ lastName: 'Вербицкий', firstName: 'Андрей', patronymic: 'Петрович', alt: { lastName: 'Вербицький', firstName: 'Андрій', patronymic: 'Петрович', maidenName: '', lang: 'украинский' }, sex: 'M', status: 'alive', birth: { date: '1948', place: 'г. Каменск, Винницкая область, УССР, СССР' }, fatherId: petro.id, motherId: nina.id })
  const link = (a: Person, b: Person, m?: Partial<Marriage>) => {
    a.spouseIds.push(b.id)
    b.spouseIds.push(a.id)
    if (m) p.marriages = { ...(p.marriages ?? {}), [marriageKey(a.id, b.id)]: { ...emptyMarriage(), ...m } }
  }
  link(ivan, anna, { date: '1885-10-20', place: 'церковь св. Николая, с. Ясенево, Каменский уезд, Подольская губерния' })
  link(stepan, maria, { date: '1914-01-26', place: 'церковь св. Николая, с. Ясенево, Каменский уезд, Подольская губерния' })
  link(petro, nina, { date: '1946-06-15', place: 'ЗАГС г. Каменск, Винницкая область, УССР' })
  const book = newSource({ kind: 'book', title: 'Ясенево: история села (вымышленная книга)', author: 'А. Н. Примерный', publisher: 'Каменск', year: '1998' })
  p.sources[book.id] = book
  p.focusId = stepan.id
  return p
}
