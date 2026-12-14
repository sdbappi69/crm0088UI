import { useEffect } from 'react'
import { App, Button, Card, Col, ColorPicker, Descriptions, Divider, Form, Input, InputNumber, Row, Select, Skeleton, Switch, Typography } from 'antd'
import { firmSettingsApi, adminKeys, useFirmSettings, useInvalidating } from '../admin/api'
import { useAuth } from '../../auth/AuthProvider'
import { useApiError } from '../../api/errors'
import { INDUSTRY_LABEL, overridesOf, TERM_PRESETS } from '../terms/presets'
import { resolveBrand } from '../../theme/brandColors'
import { usePrefs } from '../../theme/PreferencesProvider'
import { initials } from '../../components/ui/avatarTone'
import type { CSSProperties } from 'react'
import type { FirmSettings, Industry, Terminology } from '../../api/types'

const TERM_KEYS: { key: keyof Terminology; label: string }[] = [
  { key: 'client', label: 'Client (one)' },
  { key: 'clients', label: 'Clients (many)' },
  { key: 'engagement', label: 'Engagement (one)' },
  { key: 'engagements', label: 'Engagements (many)' },
  { key: 'caseworker', label: 'Caseworker' },
  { key: 'year', label: 'Year' },
]

/** R14.1, R14.2, D8: firm profile, industry with terminology, branding, session and retention settings. */
export function FirmTab() {
  const s = useFirmSettings()
  const [form] = Form.useForm<FirmSettings>()
  const { refreshMe } = useAuth()
  const { message } = App.useApp()
  const showError = useApiError()
  const save = useInvalidating(firmSettingsApi.update, [adminKeys.firm])
  useEffect(() => {
    if (s.data) form.setFieldsValue({ ...s.data, terminology: overridesOf(s.data.industry, s.data.terminology) as Terminology })
  }, [s.data, form])
  const industry = (Form.useWatch('industry', form) ?? s.data?.industry ?? 'ACCOUNTING') as Industry
  const terms = (Form.useWatch('terminology', form) ?? {}) as Partial<Terminology>
  const color = Form.useWatch(['branding', 'brandColor'], form) as string | null | undefined
  const logo = Form.useWatch(['branding', 'logoUrl'], form) as string | null | undefined
  const { isDark } = usePrefs()
  const preview = resolveBrand(isDark ? 'dark' : 'light', color)
  const previewVars = { '--p-preview-brand': preview.brand, '--app-gradient-base': preview.gradientBase } as CSSProperties
  const preset = TERM_PRESETS[industry]
  const shown = (k: keyof Terminology) => terms[k]?.trim() || preset[k]
  if (s.isPending) return <Skeleton active />

  return (
    <Form
      form={form}
      layout="vertical"
      requiredMark={false}
      style={{ maxWidth: 900 }}
      onFinish={async (v) => {
        try {
          await save.mutateAsync(v)
          await refreshMe()
          message.success('Firm settings saved')
        } catch (e) {
          showError(e, { form })
        }
      }}
    >
      <Row gutter={16}>
        <Col xs={24} md={14}>
          <Form.Item name="name" label="Firm name" rules={[{ required: true, whitespace: true }]}>
            <Input maxLength={120} />
          </Form.Item>
        </Col>
        <Col xs={24} md={10}>
          <Form.Item name="industry" label="Industry" extra="Sets the default words, folder names and workflows.">
            <Select options={(Object.keys(INDUSTRY_LABEL) as Industry[]).map((k) => ({ value: k, label: INDUSTRY_LABEL[k] }))} />
          </Form.Item>
        </Col>
      </Row>
      <Divider titlePlacement="start">Terminology</Divider>
      <Typography.Paragraph type="secondary">Leave a word empty to use the industry default (shown in grey).</Typography.Paragraph>
      <Row gutter={16}>
        {TERM_KEYS.map((t) => (
          <Col xs={24} sm={12} md={8} key={t.key}>
            <Form.Item name={['terminology', t.key]} label={t.label}>
              <Input placeholder={preset[t.key]} maxLength={40} />
            </Form.Item>
          </Col>
        ))}
      </Row>
      <Card size="small" title="Preview" style={{ marginBottom: 24 }}>
        <Descriptions
          size="small"
          column={{ xs: 1, md: 2 }}
          items={[
            { label: 'Menu', children: `Dashboard, ${shown('clients')}, ${shown('engagements')}, My Tasks` },
            { label: 'Button', children: `New ${shown('client').toLowerCase()}` },
            { label: 'Column', children: `Assigned ${shown('caseworker').toLowerCase()}` },
            { label: 'Folder', children: `${shown('year')} 2026` },
          ]}
        />
      </Card>
      <Divider titlePlacement="start">Branding</Divider>
      <Row gutter={16} align="middle">
        <Col xs={24} md={12}>
          <Form.Item name={['branding', 'logoUrl']} label="Logo URL" rules={[{ type: 'url', message: 'Enter a full https:// URL' }]}>
            <Input placeholder="https://example.com/logo.png" allowClear />
          </Form.Item>
        </Col>
        <Col xs={12} md={6}>
          <Form.Item name={['branding', 'brandColor']} label="Brand color" getValueFromEvent={(c) => c?.toHexString?.() ?? null}>
            <ColorPicker allowClear showText />
          </Form.Item>
        </Col>
        <Col xs={12} md={6}>
          <div aria-label="Portal header preview" className="p-brand-preview" style={previewVars}>
            {logo ? <img src={logo} alt="" height={24} /> : <span className="p-brand-swatch app-gradient" aria-hidden>{initials(form.getFieldValue('name') ?? '')}</span>}
            <span className="app-cell-stack">
              <span className="p-truncate app-small app-strong">{form.getFieldValue('name')}</span>
              <span className="p-brand-sample app-small">Link and button color</span>
            </span>
          </div>
          {preview.adjusted && (
            <Typography.Text type="secondary" className="app-small app-block app-mt-2" data-testid="brand-adjusted">
              Adjusted for readability: {preview.requested} shows as {preview.brand} so text keeps a 5:1 contrast.
            </Typography.Text>
          )}
        </Col>
      </Row>
      <Divider titlePlacement="start">Security and data</Divider>
      <Row gutter={16}>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name="idleTimeoutMinutes" label="Sign out after inactivity (minutes)" rules={[{ required: true, type: 'number', min: 2, max: 240 }]}>
            <InputNumber min={2} max={240} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['retention', 'years']} label="Keep documents for (years)" rules={[{ required: true, type: 'number', min: 1, max: 30 }]}>
            <InputNumber min={1} max={30} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['retention', 'recycleBinDays']} label="Recycle bin keeps files (days)" rules={[{ required: true, type: 'number', min: 1, max: 365 }]}>
            <InputNumber min={1} max={365} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['upload', 'maxFileMb']} label="Largest upload (MB)" rules={[{ required: true, type: 'number', min: 1, max: 500 }]}>
            <InputNumber min={1} max={500} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['upload', 'maxFiles']} label="Files per upload" rules={[{ required: true, type: 'number', min: 1, max: 100 }]}>
            <InputNumber min={1} max={100} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name="conflictCheckEnabled" label="Conflict check on new clients" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Col>
      </Row>
      <Button type="primary" htmlType="submit" loading={save.isPending}>
        Save firm settings
      </Button>
    </Form>
  )
}
