import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { App, Avatar, Button, Card, Col, Descriptions, Form, Input, Modal, Radio, Row, Space, Switch, Tabs, Tag, Typography } from 'antd'
import { CheckCircleFilled, DesktopOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { PageHeader } from '../../components/ui/PageHeader'
import { useAuth } from '../../auth/AuthProvider'
import { defaultPrefs, usePrefs } from '../../theme/PreferencesProvider'
import type { ThemeMode, UserPreferences } from '../../api/types'
import { useAvailable } from '../../config/availability'
import { demoApi } from '../../api/endpoints'
import { DemoTitle } from '../../demo/Demo'
import { useDemoMessage } from '../../demo/useDemoMessage'

function ThemeCard({ mode, active, onClick }: { mode: ThemeMode; active: boolean; onClick: () => void }) {
  const light = { bg: '#f4f6f8', side: '#ffffff', card: '#ffffff', line: '#e6eaee' }
  const dark = { bg: '#0b1116', side: '#121a21', card: '#16212a', line: '#22303a' }
  const half = (c: typeof light) => (
    <div style={{ flex: 1, background: c.bg, display: 'flex' }}>
      <div style={{ width: '28%', background: c.side, borderRight: `1px solid ${c.line}` }} />
      <div style={{ flex: 1, padding: 8 }}>
        <div style={{ height: 10, width: '60%', background: 'var(--p-primary)', borderRadius: 3, marginBottom: 6 }} />
        <div style={{ height: 26, background: c.card, border: `1px solid ${c.line}`, borderRadius: 4 }} />
      </div>
    </div>
  )
  const label = { light: 'Light', dark: 'Dark', system: 'System' }[mode]
  const icon = { light: <SunOutlined />, dark: <MoonOutlined />, system: <DesktopOutlined /> }[mode]
  return (
    <div className={`p-theme-card ${active ? 'active' : ''}`} onClick={onClick} role="button" aria-pressed={active}>
      <div className="p-theme-preview">
        {mode === 'light' && half(light)}
        {mode === 'dark' && half(dark)}
        {mode === 'system' && (<>{half(light)}{half(dark)}</>)}
      </div>
      <Space style={{ justifyContent: 'space-between', width: '100%' }}>
        <span>{icon} {label}</span>
        {active && <CheckCircleFilled style={{ color: 'var(--p-primary)' }} />}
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
    <div style={{ maxWidth: 760 }}>
      <Typography.Title level={5}>Theme</Typography.Title>
      <Row gutter={[12, 12]} data-assist="account.theme">
        {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => (
          <Col key={m} xs={24} sm={8}><ThemeCard mode={m} active={prefs.themeMode === m} onClick={() => update({ themeMode: m })} /></Col>
        ))}
      </Row>
      <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>System follows your device setting and switches automatically.</Typography.Paragraph>

      <Form layout="horizontal" labelCol={{ span: 10 }} wrapperCol={{ span: 14 }} style={{ marginTop: 24 }} labelAlign="start" colon={false}>
        <Form.Item label="Compact density" extra="Smaller rows and controls. Good for big tables.">
          <Switch checked={prefs.compact} onChange={(v) => update({ compact: v })} />
        </Form.Item>
        <Form.Item label="Start with the menu collapsed">
          <Switch checked={prefs.sidebarCollapsed} onChange={(v) => update({ sidebarCollapsed: v })} />
        </Form.Item>
        <Form.Item label="Date format">
          <Radio.Group value={prefs.dateFormat} onChange={(e) => update({ dateFormat: e.target.value })} optionType="button"
            options={(['MM/DD/YYYY', 'MMM D, YYYY', 'YYYY-MM-DD'] as const).map((f) => ({ value: f, label: dayjs('2026-12-11').format(f) }))} />
        </Form.Item>
      </Form>
      <Space style={{ marginTop: 8 }}>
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
      <Typography.Paragraph type="secondary" style={{ marginTop: 12, fontSize: 12 }}>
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
        <Space size={16} style={{ marginBottom: 16 }}>
          <Avatar size={64} style={{ background: 'var(--p-primary)', fontSize: 26 }}>{me?.user.name?.[0]}</Avatar>
          <div>
            <Typography.Title level={4} style={{ margin: 0 }}>{me?.user.name}</Typography.Title>
            <Typography.Text type="secondary">{me?.user.email}</Typography.Text>
          </div>
          {profileOn && <Button onClick={() => { profileForm.setFieldsValue({ name: me?.user.name }); setEditing(true) }}>Edit profile</Button>}
        </Space>
        <Descriptions bordered size="small" column={1} items={[
          { label: me?.kind === 'CLIENT' ? 'Firm' : 'Firm', children: me?.firm?.name ?? '-' },
          { label: roleNames.length > 1 ? 'Roles' : 'Role', children: roleNames.length ? roleNames.map((r) => <Tag key={r} color="gold">{r}</Tag>) : me?.kind === 'CLIENT' ? 'Client' : '-' },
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
                Object.keys(localStorage).filter((k) => k.startsWith('tax0088.')).forEach((k) => localStorage.removeItem(k))
                Object.keys(sessionStorage).filter((k) => k.startsWith('tax0088.')).forEach((k) => sessionStorage.removeItem(k))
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
