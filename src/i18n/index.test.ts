import { assert, test } from 'orca/testing'
import { en, type MessageKey } from './en'
import { format, LOCALES, resolveLocale, translate } from './index'

test('resolveLocale: maps Orca language tags to the bundled languages', () => {
  assert.equal(resolveLocale('ja'), 'ja')
  assert.equal(resolveLocale('ja-JP'), 'ja')
  assert.equal(resolveLocale('zh-CN'), 'zh-CN')
  assert.equal(resolveLocale('zh-Hans'), 'zh-CN')
  assert.equal(resolveLocale('zh-TW'), 'zh-TW')
  assert.equal(resolveLocale('zh-Hant-HK'), 'zh-TW')
  assert.equal(resolveLocale('pt'), 'pt-BR')
  assert.equal(resolveLocale('pt_BR'), 'pt-BR')
  assert.equal(resolveLocale('de-AT'), 'de')
  assert.equal(resolveLocale('it'), 'en')
  assert.equal(resolveLocale(''), 'en')
})

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

test('every language has the same keys and placeholders as English', () => {
  for (const [locale, messages] of Object.entries(LOCALES)) {
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(en).sort(), locale)
    for (const key of Object.keys(en) as MessageKey[]) {
      assert.ok(messages[key].trim() !== '', `${locale}.${key} is empty`)
      assert.deepEqual(placeholders(messages[key]), placeholders(en[key]), `${locale}.${key}`)
    }
  }
})

test('format and translate', () => {
  assert.equal(format('{a} and {b}', { a: 1 }), '1 and {b}')
  assert.equal(translate('ja', 'trashed', { name: 'a.md' }), 'ごみ箱に移動しました: a.md')
  assert.equal(translate('xx', 'trashed', { name: 'a.md' }), 'Moved to trash: a.md')
})
