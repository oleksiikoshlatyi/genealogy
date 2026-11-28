import { LANGS, setLang, t, useLang, type Lang } from './i18n'

/** Language picker: compact dropdown (UA / EN / PL …) with native language names in the list. */
export function LangSwitch() {
  const lang = useLang()
  const cur = LANGS.find((l) => l.code === lang)
  return (
    <label className="lang-select" title={t('lang.label')}>
      <span className="lang-select-code" aria-hidden="true">
        {cur?.short}
      </span>
      <select aria-label={t('lang.label')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label} ({l.short})
          </option>
        ))}
      </select>
      <span className="lang-select-caret" aria-hidden="true">
        ▾
      </span>
    </label>
  )
}
