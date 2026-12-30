import { en } from './en'
import type { I18nKey } from './en'

export type { I18nKey }

export type T = (key: I18nKey, vars?: Record<string, string | number>) => string

/** The app's texts, in English only (Daniel, 2026-12-30). */
export const t: T = (key, vars) => {
  let s: string = en[key] ?? key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  return s
}
