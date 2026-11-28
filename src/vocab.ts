// Suggested values for "estate" (сословие) and "religion" fields.
// Shown as type-ahead suggestions; any custom value is still allowed.
import { getLang, type Lang } from './i18n'
import type { Project } from './types'

export type VocabKey = 'estate' | 'religion'

const ESTATES: Partial<Record<Lang, string[]>> = {
  ru: [
    'крестьянин', 'крестьянка', 'государственный крестьянин', 'удельный крестьянин', 'помещичий (крепостной) крестьянин',
    'однодворец', 'казак', 'казачка', 'мещанин', 'мещанка', 'цеховой', 'купец 1-й гильдии', 'купец 2-й гильдии', 'купец 3-й гильдии',
    'купеческая жена', 'почётный гражданин', 'личный почётный гражданин', 'разночинец', 'дворянин', 'дворянка',
    'потомственный дворянин', 'личный дворянин', 'шляхтич', 'духовное сословие', 'священник', 'диакон', 'псаломщик',
    'солдат', 'отставной солдат', 'солдатская жена', 'солдатский сын', 'кантонист', 'инородец', 'колонист',
  ],
  uk: [
    'селянин', 'селянка', 'державний селянин', 'удільний селянин', 'поміщицький (кріпак) селянин', 'однодворець',
    'козак', 'козачка', 'міщанин', 'міщанка', 'цеховий', 'купець 1-ї гільдії', 'купець 2-ї гільдії', 'купець 3-ї гільдії',
    'почесний громадянин', 'особистий почесний громадянин', 'різночинець', 'дворянин', 'дворянка', 'спадковий дворянин',
    'особистий дворянин', 'шляхтич', 'духовний стан', 'священник', 'диякон', 'псаломщик', 'солдат', 'відставний солдат',
    'солдатська дружина', 'солдатський син', 'кантоніст', 'інородець', 'колоніст',
  ],
  en: [
    'peasant', 'state peasant', 'serf', 'smallholder (odnodvorets)', 'Cossack', 'burgher (meshchanin)', 'guild artisan',
    'merchant, 1st guild', 'merchant, 2nd guild', 'merchant, 3rd guild', 'honorary citizen', 'raznochinets',
    'noble', 'hereditary noble', 'personal noble', 'szlachta', 'clergy', 'priest', 'deacon', 'psalmist (sexton)',
    'soldier', 'retired soldier', "soldier's wife", "soldier's son", 'cantonist', 'colonist',
  ],
}

const RELIGIONS: Partial<Record<Lang, string[]>> = {
  ru: [
    'православный', 'православная', 'греко-католик', 'греко-католичка', 'римо-католик', 'римо-католичка', 'старообрядец',
    'старообрядка', 'единоверец', 'лютеранин', 'лютеранка', 'реформат (кальвинист)', 'реформатка', 'армяно-григорианин',
    'иудей', 'иудейка', 'караим', 'мусульманин', 'мусульманка', 'меннонит', 'баптист', 'штундист',
  ],
  uk: [
    'православний', 'православна', 'греко-католик', 'греко-католичка', 'римо-католик', 'римо-католичка', 'старообрядець',
    'старообрядниця', 'лютеранин', 'лютеранка', 'реформат (кальвініст)', 'реформатка', 'вірменин-григоріанин', 'юдей',
    'юдейка', 'караїм', 'мусульманин', 'мусульманка', 'меноніт', 'баптист', 'штундист',
  ],
  en: [
    'Orthodox', 'Greek Catholic', 'Roman Catholic', 'Old Believer', 'Lutheran', 'Reformed (Calvinist)', 'Armenian Apostolic',
    'Jewish', 'Karaite', 'Muslim', 'Mennonite', 'Baptist', 'Stundist',
  ],
}

/** Standard list for the current UI language plus values already used in the project (custom ones included). */
export function vocabulary(key: VocabKey, project: Project): string[] {
  const dict = key === 'estate' ? ESTATES : RELIGIONS
  const lang = getLang()
  const base = dict[lang] ?? (lang === 'be' ? dict.ru : dict.en) ?? []
  const used = Object.values(project.people)
    .map((p) => p[key].trim())
    .filter(Boolean)
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of [...used, ...base]) {
    const k = v.toLowerCase()
    if (!seen.has(k)) {
      seen.add(k)
      out.push(v)
    }
  }
  return out
}
