import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { App, Button, Card, Col, Descriptions, Form, Input, Modal, Radio, Row, Space, Switch, Tabs, Tag, Typography } from 'antd'
import { CheckCircleFilled, DesktopOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { PageHeader } from '../../components/ui/PageHeader'
import { UserAvatar } from '../../components/ui/UserAvatar'
import { useAuth } from '../../auth/AuthProvider'
import { defaultPrefs, usePrefs } from '../../theme/PreferencesProvider'
import type { ThemeMode, UserPreferences } from '../../api/types'
import { useAvailable } from '../../config/availability'
import { demoApi } from '../../api/endpoints'
import { DemoTitle } from '../../demo/Demo'
import { useDemoMessage } from '../../demo/useDemoMessage'
import { LEGACY_STORAGE_PREFIX, STORAGE_PREFIX } from '../../config/storageKeys'

function ThemeCard({ mode, active, onClick }: { mode: ThemeMode; active: boolean; onClick: () => void }) {
  const half = (m: 'light' | 'dark') => (
    <div className={`p-tp-half p-tp-${m}`}>
      <div className="p-tp-side" />
      <div className="p-tp-main">
        <div className="p-tp-bar" />
        <div className="p-tp-card" />
      </div>
    </div>
  )
  const label = { light: 'Light', dark: 'Dark', system: 'System' }[mode]
  const icon = { light: <SunOutlined />, dark: <MoonOutlined />, system: <DesktopOutlined /> }[mode]
  return (
    <div className={`p-theme-card ${active ? 'active' : ''}`} onClick={onClick} role="button" aria-pressed={active}>
      <div className="p-theme-preview">
        {mode === 'light' && half('light')}
        {mode === 'dark' && half('dark')}
        {mode === 'system' && (<>{half('light')}{half('dark')}</>)}
      </div>
      <Space className="p-theme-card-foot">
        <span>{icon} {label}</span>
        {active && <CheckCircleFilled className="app-brand-text" />}
      </Space>
    </div>
  )
}

function Preferences() {
  const { prefs, update, save } = usePrefs()
  const { message } = App.useApp()
  const [initial, setInitial] = useState<UserPreferences>(prefs)
  const [saving, setSaving] = useState(false)
  const changed = JSON.stringify(initial) !== JSON.stringify(prefs)

  return (
    <div className="app-max-760">
      <Typography.Title level={5}>Theme</Typography.Title>
      <Row gutter={[12, 12]} data-assist="account.theme">
        {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => (
          <Col key={m} xs={24} sm={8}><ThemeCard mode={m} active={prefs.themeMode === m} onClick={() => update({ themeMode: m })} /></Col>
        ))}
      </Row>
      <Typography.Paragraph type="secondary" className="app-mt-2">System follows your device setting and switches automatically.</Typography.Paragraph>

      <Form layout="horizontal" labelCol={{ span: 10 }} wrapperCol={{ span: 14 }} className="app-mt-6" labelAlign="start" colon={false}>
        <Form.Item label="Compact density" extra="Smaller rows and controls. Good for big tables.">
          <Switch checked={prefs.compact} onChange={(v) => update({ compact: v })} />
        </Form.Item>
        <Form.Item label="Reduce transparency" extra="Solid surfaces instead of frosted glass. Also follows the system setting.">
          <Switch checked={!!prefs.reduceTransparency} onChange={(v) => update({ reduceTransparency: v })} aria-label="Reduce transparency" />
        </Form.Item>
        <Form.Item label="Start with the menu collapsed">
          <Switch checked={prefs.sidebarCollapsed} onChange={(v) => update({ sidebarCollapsed: v })} />
        </Form.Item>
        <Form.Item label="Date format">
          <Radio.Group value={prefs.dateFormat} onChange={(e) => update({ dateFormat: e.target.value })} optionType="button"
            options={(['MM/DD/YYYY', 'MMM D, YYYY', 'YYYY-MM-DD'] as const).map((f) => ({ value: f, label: dayjs('2026-12-11').format(f) }))} />
        </Form.Item>
      </Form>
      <Space className="app-mt-2">
        <Button
          type="primary"
          loading={saving}
          disabled={!changed}
          onClick={async () => {
            setSaving(true)
            await save()
            setInitial(prefs)
            setSaving(false)
            message.success('Preferences saved to your profile. They will follow you to any device.')
          }}
        >
          Save preferences
        </Button>
        <Button disabled={!changed} onClick={() => update(initial)}>Undo changes</Button>
        <Button
          disabled={JSON.stringify(prefs) === JSON.stringify(defaultPrefs)}
          onClick={async () => {
            await save(defaultPrefs)
            setInitial(defaultPrefs)
            message.success('Preferences reset to the defaults (theme: System).')
          }}
        >
          Reset to defaults
        </Button>
      </Space>
      <Typography.Paragraph type="secondary" className="app-mt-3 app-small">
        Changes preview instantly. Saving stores them with PUT /me/preferences.
      </Typography.Paragraph>
    </div>
  )
}

function Profile() {
  const { me, adapter, setMe, roleNames } = useAuth()
  const demoDone = useDemoMessage()
  const profileOn = useAvailable('account.profileSave')
  const resetDemoOn = useAvailable('account.resetDemoData')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [profileForm] = Form.useForm()
  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} lg={14}>
        <Space size={16} className="app-mb-4">
          <UserAvatar id={me?.user.id ?? ''} name={me?.user.name ?? ''} size="xl" />
          <div>
            <Typography.Title level={4} className="app-m-0">{me?.user.name}</Typography.Title>
            <Typography.Text type="secondary">{me?.user.email}</Typography.Text>
          </div>
          {profileOn && <Button onClick={() => { profileForm.setFieldsValue({ name: me?.user.name }); setEditing(true) }}>Edit profile</Button>}
        </Space>
        <Descriptions bordered size="small" column={1} items={[
          { label: me?.kind === 'CLIENT' ? 'Firm' : 'Firm', children: me?.firm?.name ?? '-' },
          { label: roleNames.length > 1 ? 'Roles' : 'Role', children: roleNames.length ? roleNames.map((r) => <Tag key={r}>{r}</Tag>) : me?.kind === 'CLIENT' ? 'Client' : '-' },
          { label: 'Identity provider', children: adapter.kind === 'entra' ? 'Microsoft Entra External ID' : 'Demo sign-in (local)' },
        ]} />
      </Col>
      <Col xs={24} lg={10}>
        {resetDemoOn && (
          <Card size="small" title={<DemoTitle>Demo</DemoTitle>}>
            <Typography.Paragraph type="secondary">Clears demo sign-ups, saved preferences and changes, then reloads with fresh sample data.</Typography.Paragraph>
            <Button
              danger
              onClick={() => {
                // Also any leftover keys from before the rename (src/config/migrateLegacyStorage.ts).
                const ours = (k: string) => k.startsWith(STORAGE_PREFIX) || k.startsWith(LEGACY_STORAGE_PREFIX)
                Object.keys(localStorage).filter(ours).forEach((k) => localStorage.removeItem(k))
                Object.keys(sessionStorage).filter(ours).forEach((k) => sessionStorage.removeItem(k))
                window.location.href = '/'
              }}
            >
              Reset demo data
            </Button>
          </Card>
        )}
      </Col>

      {profileOn && (
      <Modal open={editing} title={<DemoTitle>Edit profile</DemoTitle>} okText="Save" confirmLoading={busy} onCancel={() => setEditing(false)} onOk={() => profileForm.submit()} forceRender>
        <Form
          form={profileForm}
          layout="vertical"
          onFinish={async (v) => {
            setBusy(true)
            const saved = await demoApi.saveProfile(v)
            if (me) setMe({ ...me, user: { ...me.user, name: saved.user?.name ?? v.name } })
            setBusy(false)
            setEditing(false)
            demoDone('Profile saved for this session.')
          }}
        >
          <Form.Item name="name" label="Display name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Phone"><Input /></Form.Item>
        </Form>
      </Modal>
      )}

    </Row>
  )
}

export default function Account() {
  const [params, setParams] = useSearchParams()
  return (
    <>
      <PageHeader title="My account" subtitle="Your profile and personal UI preferences." />
      <Card>
        <Tabs
          activeKey={params.get('tab') ?? 'profile'}
          onChange={(k) => setParams({ tab: k })}
          items={[
            { key: 'profile', label: 'Profile', children: <Profile /> },
            { key: 'preferences', label: 'UI preferences', children: <Preferences /> },
          ]}
        />
      </Card>
    </>
  )
}
