import type { CSSProperties } from 'react'
import { Alert, App, Button, Card, Checkbox, DatePicker, Drawer, Dropdown, Input, Modal, Popover, Segmented, Select, Space, Table, Tabs, Tag, Tooltip } from 'antd'
import { FileTextOutlined, PlusOutlined, TeamOutlined } from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { contrastRatio } from '../theme/contrast'
import { usePrefs } from '../theme/PreferencesProvider'
import { PageHeader, SectionTray, StatCard, StatusTag, EmptyState, UserAvatar, AvatarStack, AppLogo, FilterBar, DueDate, Glass } from '../components/ui'
import { SearchInput } from '../components/ui/SearchInput'
import { AuthShell } from '../layouts/AuthLayout'
import { ChartsGuide } from './ChartsGuide'
import SignIn from '../pages/public/SignIn'
import { ThemeSegmented } from '../components/ThemeSwitcher'
import { TONES } from '../theme/tokens'
import { STATUS_TONES, type StatusKind } from '../theme/statusTones'

const SWATCHES = ['canvas', 'tray', 'surface', 'elevated', 'surface-subtle', 'ink', 'text', 'text-2', 'text-3', 'hairline', 'input-border', 'brand', 'brand-hover', 'brand-soft', 'primary-fill', 'focus']
const TYPE = ['display', 'h1', 'h2', 'h3', 'body', 'small', 'eyebrow', 'kpi'] as const
const PEOPLE = ['Morgan Reyes', 'Dana Brooks', 'Chris Nguyen', 'Sam Patel', 'Aisha Khan', 'Jamie Carter', 'Linda Okafor', 'Priya Shah']

/** Development only (/dev/style-guide): every building block and token in the current theme. Not in the production bundle. */
/** Live contrast of each swatch against the surface and the canvas, read from the CSS variables in use. */
function useRatios(): Record<string, string> {
  const { isDark } = usePrefs()
  const [ratios, setRatios] = useState<Record<string, string>>({})
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const css = getComputedStyle(document.documentElement)
      const v = (n: string) => css.getPropertyValue(`--app-${n}`).trim()
      const out: Record<string, string> = {}
      for (const s of SWATCHES) {
        try {
          out[s] = `${contrastRatio(v(s), v('surface')).toFixed(2)} on surface, ${contrastRatio(v(s), v('canvas')).toFixed(2)} on canvas`
        } catch {
          out[s] = ''
        }
      }
      setRatios(out)
    })
    return () => cancelAnimationFrame(id)
  }, [isDark])
  return ratios
}

export default function StyleGuide() {
  const [modal, setModal] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [search, setSearch] = useState<string | undefined>()
  const { message, notification } = App.useApp()
  const ratios = useRatios()
  return (
    <div className="app-content p-style-guide">
      <PageHeader eyebrow="Development" title="Tidewater style guide" description="Tokens and building blocks in the current theme. Switch the theme to check both." actions={<ThemeSegmented />} />

      <SectionTray>
        <h2 className="app-h2">Color</h2>
        <div className="p-sg-swatches">
          {SWATCHES.map((s) => (
            <div key={s} className="p-sg-swatch" style={{ '--sw': `var(--app-${s})` } as CSSProperties}>
              <span className="p-sg-chip" />
              <span className="app-cell-stack">
                <code className="app-small">--app-{s}</code>
                <span className="app-small app-muted tabular">{ratios[s]}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="app-gradient p-sg-gradient"><span className="app-display">Gradient</span></div>
      </SectionTray>

      <h2 className="app-h2 p-sg-h">Glass</h2>
      <div className="p-sg-glass-stage">
        <span className="p-sg-glass-blob" aria-hidden />
        <div className="p-sg-glass-row">
          {([1, 2, 3] as const).map((lvl) => (
            <Glass key={lvl} level={lvl} interactive className="p-sg-glass">
              <span className="app-eyebrow">glass-{lvl}</span>
              <strong>{['Subtle', 'Standard', 'Elevated'][lvl - 1]}</strong>
              <span className="app-small app-muted">{['Header band, filter bar, stat cards, cards', 'Sidebar, bottom bar, floating buttons, toasts', 'Sticky header, Cmd K, modals, drawers, menus'][lvl - 1]}</span>
            </Glass>
          ))}
          <Glass level={2} tint className="p-sg-glass app-on-dark">
            <span className="app-eyebrow p-sg-tint-label">glass-2 tint</span>
            <strong className="p-sg-tint-text">Ink sidebar</strong>
            <span className="app-small p-sg-tint-text">Light text on ink glass</span>
          </Glass>
        </div>
        <Space wrap className="app-mt-4">
          <Button className="app-btn-glass">Glass secondary</Button>
          <Dropdown menu={{ items: [{ key: 'a', label: 'Menu item' }, { key: 'b', label: 'Another item' }] }}><Button className="app-btn-glass">Dropdown</Button></Dropdown>
          <Popover content="A popover on glass-3." title="Popover"><Button className="app-btn-glass">Popover</Button></Popover>
          <Tooltip title="Tooltips are ink glass"><Button className="app-btn-glass">Tooltip</Button></Tooltip>
          <Button className="app-btn-glass" onClick={() => message.success('A message toast on glass')}>Message</Button>
          <Button className="app-btn-glass" onClick={() => notification.info({ title: 'Notification', description: 'A notification on glass-3.' })}>Notification</Button>
          <Button className="app-btn-glass" onClick={() => setDrawer(true)}>Drawer</Button>
          <Button className="app-btn-glass" onClick={() => setModal(true)}>Modal</Button>
        </Space>
        <p className="app-small app-muted app-mt-3 app-mb-0">Hover raises one level, pressing compresses. Account &gt; Preferences &gt; Reduce transparency (or the system setting) turns every surface solid.</p>
      </div>

      <h2 className="app-h2 p-sg-h">Type</h2>
      <div className="p-card">
        {TYPE.map((t) => (
          <div key={t} className={`app-${t} p-sg-type`}>{t}: Your clients, documents and deadlines</div>
        ))}
      </div>

      <h2 className="app-h2 p-sg-h">Status tones</h2>
      <div className="p-card">
        <Space wrap>{TONES.map((t) => <StatusTag key={t} tone={t}>{t}</StatusTag>)}</Space>
        {(Object.keys(STATUS_TONES) as StatusKind[]).map((k) => (
          <div key={k} className="app-mt-3">
            <div className="app-eyebrow">{k}</div>
            <Space wrap>{Object.keys(STATUS_TONES[k]).map((s) => <StatusTag key={s} kind={k} status={s}>{s}</StatusTag>)}</Space>
          </div>
        ))}
      </div>

      <h2 className="app-h2 p-sg-h">Stat cards</h2>
      <div className="dash-tiles">
        <StatCard featured label="Open engagements" value={42} sub="6 deadlines in 14 days" icon={<FileTextOutlined />} />
        <StatCard label="Clients" value={128} icon={<TeamOutlined />} />
        <StatCard label="Overdue" value={3} tone="danger" />
        <StatCard label="Waiting on client" value={9} tone="warning" />
      </div>

      <ChartsGuide />

      <h2 className="app-h2 p-sg-h">Controls</h2>
      <div className="p-card">
        <Space wrap>
          <Button type="primary" icon={<PlusOutlined />}>Primary</Button>
          <Button>Default</Button>
          <Button type="text">Text</Button>
          <Button type="link">Link</Button>
          <Button danger>Danger</Button>
          <Button disabled>Disabled</Button>
          <Button onClick={() => setModal(true)}>Open modal</Button>
        </Space>
        <FilterBar label="Example filters" search={<SearchInput value={search} onSearch={setSearch} placeholder="Search clients" aria-label="Search the example" />} actions={<Segmented aria-label="View" options={['List', 'Board']} />}>
          <Select className="app-w-180" placeholder="Any status" aria-label="Status" options={[{ value: 'a', label: 'Active' }]} />
          <Select className="app-w-180" placeholder="Any type" aria-label="Type" options={[{ value: 'i', label: 'Individuals' }]} />
          <Select className="app-w-180" placeholder="Anyone assigned" aria-label="Assigned to" options={[{ value: 'm', label: 'Morgan Reyes' }]} />
          <DatePicker aria-label="Date" className="app-w-180" />
          <Select className="app-w-120" placeholder="Any year" aria-label="Year" defaultValue={2026} options={[{ value: 2026, label: '2026' }]} />
          <Input className="app-w-120" placeholder="Tag" aria-label="Tag" />
          <Checkbox>Overdue only</Checkbox>
        </FilterBar>
        <p className="app-small app-muted">Searched for: {search ?? 'nothing yet'} (300 ms debounce, Escape clears). Narrow the window to see filters move behind More filters.</p>
        <Space wrap>
          <Tag>Plain tag</Tag>
          <DueDate>12/31/2026</DueDate>
          <DueDate overdue>12/01/2026</DueDate>
        </Space>
        <Alert className="app-mt-3" type="info" showIcon title="An informational alert." />
        <Alert className="app-mt-2" type="warning" showIcon title="A warning alert." />
      </div>

      <h2 className="app-h2 p-sg-h">People and logo</h2>
      <div className="p-card">
        <Space wrap size={16}>
          {PEOPLE.map((p, i) => <UserAvatar key={p} id={`u-${i}`} name={p} size="lg" labelled />)}
          <AvatarStack people={PEOPLE.map((p, i) => ({ id: `u-${i}`, name: p }))} />
          <AppLogo />
        </Space>
      </div>

      <h2 className="app-h2 p-sg-h">Table and empty states</h2>
      <Table
        rowKey="id"
        pagination={false}
        dataSource={[{ id: 1, name: 'Jamie Carter', status: 'ACTIVE' }, { id: 2, name: 'Blue Ridge Bakery Inc', status: 'PROSPECTIVE' }]}
        columns={[{ title: 'Name', dataIndex: 'name' }, { title: 'Status', dataIndex: 'status', render: (s: string) => <StatusTag kind="client" status={s}>{s}</StatusTag> }]}
      />
      <div className="dash-lists app-mt-4">
        {(['document', 'folder', 'inbox', 'search'] as const).map((a) => (
          <Card key={a}><EmptyState art={a} title={`Empty: ${a}`} description="A short line that says what to do next." /></Card>
        ))}
      </div>

      <h2 className="app-h2 p-sg-h">Sign-in</h2>
      <p className="app-muted">The sign-in page in the current theme (switch the theme above for the other one). A preview: it does not take focus or input. The brand panel holds only the headline and the three value points: no figures on public pages.</p>
      <div className="p-sg-auth" inert>
        <AuthShell>
          <SignIn />
        </AuthShell>
      </div>

      <Tabs className="app-mt-6" items={[{ key: 'a', label: 'First tab', children: 'Tab content' }, { key: 'b', label: 'Second tab', children: 'More content' }]} />
      <Modal open={modal} title="Modal title" onCancel={() => setModal(false)} onOk={() => setModal(false)}>A modal on glass-3.</Modal>
      <Drawer open={drawer} title="Drawer title" onClose={() => setDrawer(false)}>A drawer on glass-3.</Drawer>
    </div>
  )
}
