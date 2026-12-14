import { Children, isValidElement, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Badge, Button, Drawer, Grid, Popover } from 'antd'
import { FilterOutlined } from '@ant-design/icons'
import { glassClass } from './glassClass'

interface Props {
  /** The list search: a <SearchInput>. It grows to fill the row (at least 240 px). */
  search?: ReactNode
  /** Filter controls, one row. What does not fit goes behind "More filters". */
  children?: ReactNode
  /** Always shown after the filters, for example a "Clear filters" link. */
  trailing?: ReactNode
  /** View controls at the end of the row (for example List / Board). The page's primary action goes in PageHeader. */
  actions?: ReactNode
  label?: string
}

/** A filter control is active when it holds a value (value, defaultValue or checked, also one level down). */
function isActive(node: ReactNode): boolean {
  if (!isValidElement(node)) return false
  const p = node.props as Record<string, unknown>
  if (p.checked === true) return true
  const v = p.value ?? p.defaultValue
  if (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '' && v !== false) return true
  return Children.toArray(p.children as ReactNode).some(isActive)
}

const SEARCH_MIN = 240
const GAP = 8
const MORE_WIDTH = 150
const GUESS = 170

/**
 * The toolbar above a list, on glass-1: the search grows, filters sit in one row and the ones that do not fit go
 * behind a "More filters" popover with a count of the active ones. Under 768 px the search is full width and the
 * filters open in a drawer.
 */
export function FilterBar({ search, children, trailing, actions, label = 'Filters' }: Props) {
  const screens = Grid.useBreakpoint()
  const mobile = screens.md === false
  const items = Children.toArray(children).filter(isValidElement)
  const bar = useRef<HTMLDivElement>(null)
  const filtersRow = useRef<HTMLDivElement>(null)
  const widths = useRef<number[]>([])
  const [fit, setFit] = useState(items.length)
  const [open, setOpen] = useState(false)
  const keys = items.map((el) => String(el.key)).join('|')
  const count = items.length

  // Measure the visible filters, then keep as many as fit next to the search; re-run on resize and when the set of
  // filters changes. Filters behind "More" keep the width they had when last shown.
  useLayoutEffect(() => {
    if (mobile || !bar.current) return
    const node = bar.current
    const compute = () => {
      filtersRow.current?.querySelectorAll<HTMLElement>(':scope > [data-filter-index]').forEach((el) => {
        widths.current[Number(el.dataset.filterIndex)] = el.offsetWidth
      })
      const fixed = [...node.querySelectorAll<HTMLElement>(':scope > [data-fixed]')].reduce((s, el) => s + el.offsetWidth + GAP, 0)
      const style = getComputedStyle(node)
      const inner = node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const width = (i: number) => (widths.current[i] ?? GUESS) + GAP
      let all = 0
      for (let i = 0; i < count; i++) all += width(i)
      let room = inner - SEARCH_MIN - GAP - fixed
      if (all <= room) return setFit(count)
      room -= MORE_WIDTH + GAP
      let n = 0
      for (let used = 0; n < count; n++) {
        used += width(n)
        if (used > room) break
      }
      setFit(n)
    }
    compute()
    const ro = new ResizeObserver(compute)
    ro.observe(node)
    return () => ro.disconnect()
    // keys says when the set of filters changed (the elements themselves are new on every render).
  }, [mobile, keys, count])

  const shown = mobile ? [] : items.slice(0, fit)
  const hidden = mobile ? items : items.slice(fit)
  const activeHidden = hidden.filter(isActive).length

  const moreList = (
    <div className="app-filterbar-more" role="group" aria-label={`More ${label.toLowerCase()}`}>
      {hidden}
    </div>
  )
  const moreButton = (
    <Button icon={<FilterOutlined />} aria-expanded={open} onClick={mobile ? () => setOpen(true) : undefined}>
      {mobile ? 'Filters' : 'More filters'}
      {activeHidden > 0 && <Badge count={activeHidden} size="small" className="app-filterbar-count" />}
      {activeHidden > 0 && <span className="p-sr-only">, {activeHidden} active</span>}
    </Button>
  )

  return (
    <div ref={bar} className={`app-filterbar ${glassClass(1)}${mobile ? ' app-filterbar-mobile' : ''}`} role="search" aria-label={label}>
      <div className="app-filterbar-search">{search}</div>
      {shown.length > 0 && (
        <div ref={filtersRow} className="app-filterbar-filters">
          {shown.map((el, i) => (
            <div key={el.key} data-filter-index={i} className="app-filterbar-item">
              {el}
            </div>
          ))}
        </div>
      )}
      {hidden.length > 0 &&
        (mobile ? (
          <div data-more>{moreButton}</div>
        ) : (
          <div data-more>
            <Popover trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen} content={moreList} arrow={false}>
              {moreButton}
            </Popover>
          </div>
        ))}
      {trailing && <div data-fixed className="app-filterbar-trailing">{trailing}</div>}
      {actions && <div data-fixed className="app-filterbar-actions">{actions}</div>}
      {mobile && (
        <Drawer open={open} onClose={() => setOpen(false)} placement="bottom" title={label} rootClassName="app-filterbar-drawer">
          {moreList}
        </Drawer>
      )}
    </div>
  )
}
