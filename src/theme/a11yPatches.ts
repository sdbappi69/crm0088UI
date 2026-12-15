/**
 * Two antd markup issues that axe (WCAG 2.2 AA) flags and that no token can fix:
 *  - Table: the hidden measure row copies header content (the select-all checkbox) under aria-hidden, so it is
 *    focusable while hidden. Marking the row inert takes it out of the focus order.
 *  - Tabs: role="tablist" sits on the whole nav, which also holds the "more" button and any extra content. The role
 *    moves to the inner list that holds only the tabs.
 * Applied to the document as antd renders, through one MutationObserver.
 */
function patch(root: ParentNode) {
  for (const row of root.querySelectorAll<HTMLElement>('.ant-table-measure-row:not([inert])')) row.inert = true
  for (const nav of root.querySelectorAll<HTMLElement>('.ant-tabs-nav[role="tablist"]')) {
    const list = nav.querySelector<HTMLElement>('.ant-tabs-nav-list')
    if (!list) continue
    list.setAttribute('role', 'tablist')
    const orientation = nav.getAttribute('aria-orientation')
    if (orientation) list.setAttribute('aria-orientation', orientation)
    nav.removeAttribute('role')
    nav.removeAttribute('aria-orientation')
  }
}

let started = false

export function startA11yPatches() {
  if (started || typeof MutationObserver === 'undefined') return
  started = true
  patch(document)
  new MutationObserver(() => patch(document)).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['role'] })
}
