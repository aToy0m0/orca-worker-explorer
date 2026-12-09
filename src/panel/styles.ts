// Panel CSS. Colors live in --wx-* and follow Orca's theme (--orca-*) by default.
// Choosing light or dark from the gear switches to fixed colors with the wx-light / wx-dark class on <html>.
export const css = `
:root {
  color-scheme: light dark;
  --wx-bg: var(--orca-background);
  --wx-fg: var(--orca-foreground);
  --wx-muted: var(--orca-muted-foreground);
  --wx-hover: color-mix(in srgb, var(--orca-accent) 65%, transparent);
  --wx-selected: var(--orca-accent);
  --wx-selected-fg: var(--orca-accent-foreground);
  --wx-border: var(--orca-border);
  --wx-input: var(--orca-background);
  --wx-popover: var(--orca-popover);
  --wx-popover-fg: var(--orca-popover-foreground);
  --wx-ring: var(--orca-ring);
  --wx-danger: var(--orca-destructive);
  --wx-drop: color-mix(in srgb, var(--orca-ring) 14%, transparent);
}
html.wx-light {
  color-scheme: light;
  --wx-bg: #fafafa; --wx-fg: #18181b; --wx-muted: #71717a;
  --wx-hover: #f0f0f2; --wx-selected: #e6e6ea; --wx-selected-fg: #18181b;
  --wx-border: #e4e4e7; --wx-input: #ffffff; --wx-popover: #ffffff; --wx-popover-fg: #18181b;
  --wx-ring: #a1a1aa; --wx-danger: #dc2626; --wx-drop: rgb(59 130 246 / .10);
}
html.wx-dark {
  color-scheme: dark;
  --wx-bg: #18181b; --wx-fg: #ececef; --wx-muted: #a1a1aa;
  --wx-hover: #26262a; --wx-selected: #313137; --wx-selected-fg: #fafafa;
  --wx-border: #2f2f35; --wx-input: #111113; --wx-popover: #222226; --wx-popover-fg: #ececef;
  --wx-ring: #71717a; --wx-danger: #f87171; --wx-drop: rgb(96 165 250 / .14);
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body {
  background: var(--wx-bg); color: var(--wx-fg);
  font: 13px/1.4 var(--orca-font-sans, system-ui, sans-serif);
  overflow: hidden; user-select: none;
}
button { font: inherit; color: inherit; }
.app { position: relative; display: flex; flex-direction: column; height: 100vh; }
.ghost {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  width: 28px; height: 28px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--wx-fg);
}
.ghost:hover:not(:disabled) { background: var(--wx-hover); }
.ghost:disabled { color: var(--wx-muted); opacity: .45; }
.ghost.on { background: var(--wx-selected); }

/* Tab row: [tab ×][tab ×][+] ... [gear] */
.tabrow { display: flex; align-items: center; gap: 4px; padding: 8px 8px 0 12px; }
.tabs { display: flex; align-items: flex-end; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.tabs::-webkit-scrollbar { display: none; }
.tab {
  display: flex; align-items: center; gap: 6px; flex: none; max-width: 200px;
  height: 34px; padding: 0 4px 0 6px; border-bottom: 2px solid transparent;
  color: var(--wx-muted); cursor: default;
}
.tab:hover { color: var(--wx-fg); }
.tab.active { color: var(--wx-fg); border-bottom-color: var(--wx-fg); }
.tab.dragging { opacity: .4; }
.tab.drop-target { background: var(--wx-drop); border-radius: 6px 6px 0 0; }
.tab .ico { display: flex; flex: none; }
/* Pinned tabs: the folder-with-pin icon in the text color, and no ×. */
.tab.pinned { padding-right: 8px; }
.tab.pinned .ico { color: var(--wx-fg); }
.tab .label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab .x {
  display: flex; align-items: center; justify-content: center; flex: none;
  width: 18px; height: 18px; padding: 0; border: 0; border-radius: 4px; background: none;
  color: var(--wx-muted); visibility: hidden;
}
.tab:hover .x, .tab.active .x { visibility: visible; }
.tab .x:hover { background: var(--wx-hover); color: var(--wx-fg); }
.tabrow .spacer { flex: 1; }

/* Toolbar: [back][forward][up][refresh][ path ][folder] */
.toolbar { display: flex; align-items: center; gap: 2px; padding: 8px 8px 6px 8px; }
.address {
  flex: 1; min-width: 0; height: 32px; margin-left: 4px; padding: 0 10px;
  border: 1px solid var(--wx-border); border-radius: 8px; outline: none;
  background: var(--wx-input); color: var(--wx-fg); font: inherit; user-select: text;
}
.address:focus { border-color: var(--wx-ring); }
.address::placeholder { color: var(--wx-muted); }

/* Tree */
.tree { flex: 1; min-height: 0; overflow: auto; padding: 2px 6px 8px; outline: none; }
/* Drop targets: the top rows open in a new tab; the list (or a folder row) copies there. */
.header.drop-target { background: var(--wx-drop); box-shadow: inset 0 0 0 2px var(--wx-ring); border-radius: 8px; }
.tree.drop-target { background: var(--wx-drop); box-shadow: inset 0 0 0 2px var(--wx-ring); border-radius: 8px; }
.row.drop-target { background: var(--wx-drop); box-shadow: inset 0 0 0 1px var(--wx-ring); }
.row {
  display: flex; align-items: center; gap: 6px; height: 28px; padding-right: 8px;
  border-radius: 6px; white-space: nowrap; cursor: default;
}
.row:hover { background: var(--wx-hover); }
.row.selected { background: var(--wx-selected); color: var(--wx-selected-fg); }
.tree:focus-within .row.selected { box-shadow: inset 0 0 0 1px var(--wx-ring); }
.row .twisty { display: flex; flex: none; width: 16px; justify-content: center; color: var(--wx-muted); transition: transform .12s; }
.row .twisty.open { transform: rotate(90deg); }
.row .twisty.none { visibility: hidden; }
.row .ico { display: flex; flex: none; color: var(--wx-muted); }
.row .name { overflow: hidden; text-overflow: ellipsis; }
.row.note { color: var(--wx-muted); font-size: 12px; }
.row.note.error { color: var(--wx-danger); }
.row.note:hover { background: none; }
.row input {
  flex: 1; min-width: 0; height: 24px; padding: 0 6px; border: 1px solid var(--wx-ring); border-radius: 4px;
  outline: none; background: var(--wx-input); color: var(--wx-fg); font: inherit; user-select: text;
}
.empty { padding: 40px 16px; text-align: center; color: var(--wx-muted); }
.empty .ico { display: flex; justify-content: center; margin-bottom: 8px; }
.empty .title { color: var(--wx-fg); font-weight: 600; margin-bottom: 4px; }
.empty.error .title { color: var(--wx-danger); }
.empty .path { margin-top: 6px; font-family: var(--orca-font-mono, monospace); font-size: 11px; word-break: break-all; }
.empty button {
  margin-top: 14px; padding: 6px 12px; border: 1px solid var(--wx-border); border-radius: 6px;
  background: var(--wx-input); color: var(--wx-fg);
}
.empty button:hover { background: var(--wx-hover); }

/* Status line */
.status {
  display: none; margin: 0 8px 8px; padding: 6px 10px; border-radius: 6px; font-size: 12px;
  background: var(--wx-hover); color: var(--wx-fg); overflow-wrap: anywhere;
}
.status.show { display: block; }
.status.error { color: var(--wx-danger); }

/* Right-click and settings menus */
.menu {
  position: fixed; z-index: 20; min-width: 230px; padding: 5px;
  background: var(--wx-popover); color: var(--wx-popover-fg);
  border: 1px solid var(--wx-border); border-radius: 10px; box-shadow: 0 10px 30px rgb(0 0 0 / .16);
}
.menu .item {
  display: flex; align-items: center; gap: 10px; width: 100%; height: 30px; padding: 0 10px;
  border: 0; border-radius: 6px; background: none; text-align: left; white-space: nowrap;
}
.menu .item:hover:not(:disabled) { background: var(--wx-hover); }
.menu .item:disabled { opacity: .45; }
.menu .item .ico { display: flex; color: var(--wx-muted); }
.menu .item .text { flex: 1; }
.menu .item .key { color: var(--wx-muted); font-size: 12px; }
.menu .item.danger, .menu .item.danger .ico { color: var(--wx-danger); }
.menu .item .check { width: 15px; color: var(--wx-fg); }
.menu hr { border: 0; border-top: 1px solid var(--wx-border); margin: 5px 4px; }
.menu .heading { padding: 6px 10px 4px; font-size: 11px; color: var(--wx-muted); }

/* Delete confirmation */
.backdrop { position: absolute; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center; background: rgb(0 0 0 / .25); }
.dialog {
  width: min(320px, calc(100% - 32px)); padding: 16px; border-radius: 12px;
  background: var(--wx-popover); color: var(--wx-popover-fg); border: 1px solid var(--wx-border);
  box-shadow: 0 16px 40px rgb(0 0 0 / .2);
}
.dialog .title { font-weight: 600; margin-bottom: 6px; }
.dialog .body { color: var(--wx-muted); font-size: 12px; word-break: break-all; }
.dialog .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.dialog button { padding: 6px 14px; border-radius: 6px; border: 1px solid var(--wx-border); background: none; }
.dialog button.primary { background: var(--wx-danger); border-color: var(--wx-danger); color: #fff; }
`
