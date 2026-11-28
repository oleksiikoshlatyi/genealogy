// Character-set detection for imported GEDCOM files.
//
// Many genealogy programs (especially older Windows ones) do not write UTF-8:
// files come as Windows-1251 / 1250 / 1252, KOI8-R, CP866, UTF-16 or ANSEL, and
// the `1 CHAR` header is often missing or wrong ("ANSI", or "UTF-8" on a cp1251
// file). Reading such a file with File.text() turns every non-ASCII letter into
// U+FFFD. This module picks the most plausible decoding instead.

const SINGLE_BYTE = ['windows-1251', 'windows-1252', 'windows-1250', 'koi8-r', 'ibm866'] as const

/** GEDCOM `CHAR` value → WHATWG TextDecoder label ('' = unknown / generic) */
function charsetLabel(v: string): string {
  const s = v.trim().toUpperCase().replace(/[\s_]/g, '-')
  if (!s) return ''
  if (/^UTF-?8$/.test(s)) return 'utf-8'
  if (s === 'UNICODE' || /^UTF-?16/.test(s)) return 'utf-16'
  if (s === 'ANSEL') return 'ansel'
  let m = s.match(/^(?:WINDOWS|WIN|CP|MS)-?(125\d)$/)
  if (m) return `windows-${m[1]}`
  if (/^(?:IBMPC|IBM-?PC|CP-?866|IBM-?866|DOS-?866)$/.test(s)) return 'ibm866'
  if (/^KOI-?8-?R$/.test(s)) return 'koi8-r'
  if (/^KOI-?8-?U$/.test(s)) return 'koi8-u'
  m = s.match(/^(?:ISO-?)?8859-?(\d{1,2})$/)
  if (m) return `iso-8859-${m[1]}`
  if (s === 'LATIN1' || s === 'LATIN-1') return 'windows-1252'
  return '' // ANSI, ASCII, MACINTOSH… — generic, decided by scoring
}

function declaredCharset(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 8192))
  const m = head.match(/^\s*1\s+CHAR\s+([^\r\n]+)/m)
  return m ? m[1] : ''
}

// ---- ANSEL (Z39.47) — GEDCOM 5.5 legacy default ----

const ANSEL_SPECIAL: Record<number, string> = {
  0xa1: 'Ł', 0xa2: 'Ø', 0xa3: 'Đ', 0xa4: 'Þ', 0xa5: 'Æ', 0xa6: 'Œ', 0xa7: 'ʹ', 0xa8: '·', 0xa9: '♭',
  0xaa: '®', 0xab: '±', 0xac: 'Ơ', 0xad: 'Ư', 0xae: 'ʼ', 0xb0: 'ʻ', 0xb1: 'ł', 0xb2: 'ø', 0xb3: 'đ',
  0xb4: 'þ', 0xb5: 'æ', 0xb6: 'œ', 0xb7: 'ʺ', 0xb8: 'ı', 0xb9: '£', 0xba: 'ð', 0xbc: 'ơ', 0xbd: 'ư',
  0xc0: '°', 0xc1: 'ℓ', 0xc2: '℗', 0xc3: '©', 0xc4: '♯', 0xc5: '¿', 0xc6: '¡', 0xc7: 'ß', 0xc8: '€',
}
const ANSEL_COMBINING: Record<number, string> = {
  0xe0: '̉', 0xe1: '̀', 0xe2: '́', 0xe3: '̂', 0xe4: '̃', 0xe5: '̄',
  0xe6: '̆', 0xe7: '̇', 0xe8: '̈', 0xe9: '̌', 0xea: '̊', 0xeb: '︠',
  0xec: '︡', 0xed: '̕', 0xee: '̋', 0xef: '̐', 0xf0: '̧', 0xf1: '̨',
  0xf2: '̣', 0xf3: '̤', 0xf4: '̥', 0xf5: '̳', 0xf6: '̲', 0xf7: '̦',
  0xf8: '̜', 0xf9: '̮', 0xfa: '︢', 0xfb: '︣', 0xfe: '̓',
}

/** ANSEL: combining marks precede their base letter; Unicode wants them after. */
export function decodeAnsel(bytes: Uint8Array): string {
  let out = ''
  let marks = ''
  for (const b of bytes) {
    if (b < 0x80) {
      out += String.fromCharCode(b) + marks
      marks = ''
    } else if (ANSEL_COMBINING[b]) marks += ANSEL_COMBINING[b]
    else {
      out += (ANSEL_SPECIAL[b] ?? '�') + marks
      marks = ''
    }
  }
  return (out + marks).normalize('NFC')
}

// ---- plausibility scoring ----

const ALLOWED_SYMBOLS = /[«»„“”‘’‚–—…№°§·•€£©®±× ]/u

/** Higher = more like real text. Only non-ASCII content matters (ASCII decodes identically everywhere). */
export function plausibility(text: string): number {
  let score = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)!
    if (c < 0x80) continue
    if (c === 0xfffd || (c >= 0x80 && c < 0xa0)) score -= 5
    else if (!/\p{L}|\p{M}/u.test(ch) && !ALLOWED_SYMBOLS.test(ch)) score -= 2 // box drawing etc.
  }
  for (const w of text.match(/[\p{L}\p{M}]+/gu) ?? []) {
    if (/^[A-Za-z]+$/.test(w)) continue
    const cyr = /\p{Script=Cyrillic}/u.test(w)
    const lat = /\p{Script=Latin}/u.test(w)
    if ((cyr && lat) || /\p{Script=Greek}/u.test(w)) {
      score -= 3
      continue
    }
    // case pattern: lower / UPPER / Capitalized are normal; mIxEd is mojibake (e.g. koi8 vs cp1251)
    const body = w.slice(1)
    const caseOk = body === body.toLowerCase() || w === w.toUpperCase()
    score += caseOk ? 1 : -2
    if (lat) {
      // real Latin-script names have a few accented letters, mojibake has mostly accented ones
      const letters = [...w]
      const accented = letters.filter((ch) => ch.codePointAt(0)! >= 0x80).length
      if (letters.length >= 3 && accented / letters.length > 0.5) score -= 3
      // õ/û are cp1252 misreadings of Hungarian ő/ű (cp1250) unless the word looks Portuguese
      if (/[õûÕÛ]/u.test(w) && !/[ãçâêÃÇ]/u.test(w)) score -= 1
    }
  }
  return score
}

function tryDecode(label: string, bytes: Uint8Array, fatal = false): string | null {
  try {
    if (label === 'ansel') return decodeAnsel(bytes)
    return new TextDecoder(label, { fatal }).decode(bytes)
  } catch {
    return null
  }
}

export interface DecodedGedcom {
  text: string
  /** encoding actually used, e.g. 'utf-8', 'windows-1251' */
  encoding: string
}

/** Decode raw GEDCOM bytes into text, detecting the character set. */
export function decodeGedcom(input: ArrayBuffer | Uint8Array): DecodedGedcom {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  // 1. byte-order marks
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8' }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le' }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be' }
  // 2. UTF-16 without BOM: the file starts with "0 HEAD" → "0\0" or "\00"
  if (bytes.length >= 4 && bytes[0] === 0x30 && bytes[1] === 0 && bytes[2] !== 0)
    return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'utf-16le' }
  if (bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 0x30)
    return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'utf-16be' }
  // 3. valid UTF-8 (pure ASCII included) is taken as is — false positives on legacy text are practically impossible
  const utf8 = tryDecode('utf-8', bytes, true)
  if (utf8 !== null) return { text: utf8, encoding: 'utf-8' }
  // 4. legacy single-byte: score candidates, the declared charset gets a small head start
  const declared = charsetLabel(declaredCharset(bytes))
  const labels: string[] = [...SINGLE_BYTE]
  if (declared && declared !== 'utf-8' && declared !== 'utf-16') {
    const i = labels.indexOf(declared)
    if (i >= 0) labels.splice(i, 1)
    labels.unshift(declared)
  }
  let best: DecodedGedcom | null = null
  let bestScore = -Infinity
  for (const label of labels) {
    const text = tryDecode(label, bytes)
    if (text === null) continue
    const s = plausibility(text) + (label === declared ? 2 : 0)
    if (s > bestScore) {
      best = { text, encoding: label }
      bestScore = s
    }
  }
  return best ?? { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8' }
}
