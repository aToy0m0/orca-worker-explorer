// Small DOM helpers.

type Props = {
  class?: string
  title?: string
  html?: string
  text?: string
  attrs?: Record<string, string>
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | null | false | undefined)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props.class) el.className = props.class
  if (props.title) el.title = props.title
  if (props.html !== undefined) el.innerHTML = props.html
  if (props.text !== undefined) el.textContent = props.text
  for (const [k, v] of Object.entries(props.attrs ?? {})) el.setAttribute(k, v)
  for (const child of children) if (child) el.append(child)
  return el
}

export function iconButton(cls: string, icon: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', { class: cls, title: label, html: icon, attrs: { 'aria-label': label, type: 'button' } })
  b.addEventListener('click', (e) => {
    e.stopPropagation()
    onClick()
  })
  return b
}
