// Translation for the panel, picked by Orca's UI language (orca.locale).
import { resolveLocale, translate, type MessageKey, type MessageParams, type Msg } from '../i18n'

export const t = (key: MessageKey, params?: MessageParams): string => translate(orca.locale, key, params)
/** Translates text that came from the worker. */
export const tm = (msg: Msg): string => t(msg.key, msg.params)

document.documentElement.lang = resolveLocale(orca.locale)
