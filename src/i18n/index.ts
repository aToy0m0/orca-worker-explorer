// Picks text for Orca's UI language. Used by both the panel and the worker (no dependency on orca).
import { de } from './de'
import { en, type MessageKey, type Messages } from './en'
import { es } from './es'
import { fr } from './fr'
import { ja } from './ja'
import { ko } from './ko'
import { ptBR } from './pt-BR'
import { ru } from './ru'
import { tr } from './tr'
import { zhCN } from './zh-CN'
import { zhTW } from './zh-TW'

export type { MessageKey } from './en'
export type MessageParams = Readonly<Record<string, string | number>>
/** Untranslated text returned by the worker. The panel translates it when showing it. */
export type Msg = { key: MessageKey; params?: MessageParams }

export const LOCALES: Readonly<Record<string, Messages>> = {
  en, ja, 'zh-CN': zhCN, 'zh-TW': zhTW, ko, es, fr, 'pt-BR': ptBR, ru, tr, de
}

/**
 * Maps a BCP-47 language tag to a bundled language.
 * Traditional Chinese (zh-Hant, Taiwan, Hong Kong, Macau) is zh-TW, other Chinese is zh-CN, Portuguese is pt-BR.
 * Languages that are not bundled use English.
 */
export function resolveLocale(tag: string): string {
  const lower = tag.trim().replace(/_/g, '-').toLowerCase()
  const exact = Object.keys(LOCALES).find((k) => k.toLowerCase() === lower)
  if (exact !== undefined) return exact
  const [lang] = lower.split('-')
  if (lang === 'zh') return /-(hant|tw|hk|mo)\b/.test(lower) ? 'zh-TW' : 'zh-CN'
  if (lang === 'pt') return 'pt-BR'
  return lang in LOCALES ? lang : 'en'
}

export function format(template: string, params: MessageParams = {}): string {
  return template.replace(/\{(\w+)\}/g, (all, name: string) => (name in params ? String(params[name]) : all))
}

export function translate(locale: string, key: MessageKey, params?: MessageParams): string {
  return format(LOCALES[resolveLocale(locale)][key], params)
}
