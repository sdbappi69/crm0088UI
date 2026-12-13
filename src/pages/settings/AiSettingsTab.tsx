import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, App, AutoComplete, Button, Card, Col, Input, InputNumber, Popconfirm, Row, Select, Skeleton, Space, Switch, Tag, Tooltip, Typography } from 'antd'
import { CheckCircleFilled, CloseCircleFilled, KeyOutlined, LockOutlined } from '@ant-design/icons'
import { aiSettingsApi } from '../../api/endpoints'
import { qk, useAiModels, useAiSettings } from '../../api/hooks'
import type { AiFeatureKey, AiFeatures, AiSettings, AiTestResult } from '../../api/types'
import { aiErrorMessage } from '../../ai/errors'
import { AiIcon } from '../../components/Ai'
import { fromNow } from '../../utils/format'
import { ASSISTANT_NAME, brand } from '../../config/brand'

/** One row per AI feature (AiFeature on the backend). Say exactly what each one sends to the provider. */
const FEATURES: { key: AiFeatureKey; label: string; sends: string }[] = [
  { key: 'noteSummary', label: 'Note summaries', sends: "Sends one note's title and text when someone asks for a summary." },
  { key: 'assistant', label: `${ASSISTANT_NAME} chat`, sends: 'Sends chat messages and the page you are on (ids only). Never page content.' },
]

interface Draft {
  enabled: boolean
  model: string | null
  features: AiFeatures
  dailyRequestLimit: number
}

const draftOf = (s: AiSettings): Draft => ({ enabled: s.enabled, model: s.model, features: s.features, dailyRequestLimit: s.dailyRequestLimit })

function StatusCard({ s }: { s: AiSettings }) {
  if (s.mode === 'OLLAMA_SERVER') {
    return <Alert type="info" showIcon title="This server uses a local AI model. No API key is needed." description={s.model ? `Model: ${s.model}` : undefined} />
  }
  const tested = s.lastTestAt ? (
    <span>
      Last test {fromNow(s.lastTestAt)}: {s.lastTestOk ? <Typography.Text type="success">passed</Typography.Text> : <Typography.Text type="danger">failed</Typography.Text>}
    </span>
  ) : (
    'Not tested yet'
  )
  if (s.hasKey && s.enabled) {
    return (
      <Alert
        type="success"
        showIcon
        title={<Space>Connected<Tag>{s.model ?? 'No model'}</Tag></Space>}
        description={<Space wrap separator="·"><span className="p-mono">sk-...{s.apiKeyLast4}</span>{tested}</Space>}
      />
    )
  }
  if (s.hasKey) {
    return <Alert type="warning" showIcon title="Key saved, AI turned off" description={<Space wrap separator="·"><span className="p-mono">sk-...{s.apiKeyLast4}</span>{tested}</Space>} />
  }
  return <Alert type="info" showIcon title="Not set up" description="Add your workspace's OpenAI API key to turn on the AI features." />
}

/** Settings > AI. Only for AI_SETTINGS_MANAGE (the tab is hidden for everyone else). */
export default function AiSettingsTab() {
  const settings = useAiSettings()
  const qc = useQueryClient()
  const { message } = App.useApp()
  const [draft, setDraft] = useState<Draft | null>(null)
  // The key lives only in this input's state until it is sent, then it is cleared. It never goes into React Query,
  // context, storage, the URL or logs.
  const [keyInput, setKeyInput] = useState('')
  const [replacing, setReplacing] = useState(false)
  const [busy, setBusy] = useState<'key' | 'save' | 'test' | 'remove' | null>(null)
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null)
  const [modelOpen, setModelOpen] = useState(false)
  const [modelHint, setModelHint] = useState(false)

  const s = settings.data
  const ollama = s?.mode === 'OLLAMA_SERVER'
  const models = useAiModels(!!s && (s.hasKey || ollama))

  if (settings.isError) return <Alert type="error" showIcon title="AI settings could not be loaded." description={aiErrorMessage(settings.error, true)} />
  if (!s) return <Skeleton active paragraph={{ rows: 8 }} />

  const d = draft ?? draftOf(s)
  const set = (patch: Partial<Draft>) => setDraft({ ...d, ...patch })
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(draftOf(s))
  // Test connection needs a model: the one selected in the form, or a saved one; and a key (except Ollama).
  const testBlocked = !ollama && !(d.model ?? s.model) ? 'Choose a model first' : !ollama && !s.hasKey ? 'Add an API key first' : null

  const applied = async (view: AiSettings) => {
    qc.setQueryData(qk.aiSettings, view)
    await qc.invalidateQueries({ queryKey: qk.ai })
  }

  /** Tests the model selected in the form (saved or not), or the given one right after a new key. */
  const runTest = async (quiet = false, model: string | null = d.model ?? s.model): Promise<AiTestResult | null> => {
    setBusy('test')
    try {
      const r = await aiSettingsApi.test(model)
      setTest(r.ok ? { ok: true, text: `Connection OK. ${r.model} answered in ${r.latencyMs} ms.` } : { ok: false, text: `The test failed. ${r.message ?? ''}`.trim().slice(0, 200) })
      await qc.invalidateQueries({ queryKey: qk.ai })
      return r
    } catch (e) {
      setTest({ ok: false, text: aiErrorMessage(e, true) })
      if (!quiet) message.error(aiErrorMessage(e, true))
      return null
    } finally {
      setBusy(null)
    }
  }

  const saveKey = async () => {
    const key = keyInput
    setKeyInput('') // cleared right away, whatever the outcome
    if (!key.trim()) return
    setBusy('key')
    try {
      const view = await aiSettingsApi.setKey(key)
      await applied(view)
      setReplacing(false)
      message.success('Key saved')
      if (view.model) {
        // The backend picks a model for a new key: select it in the form and test it.
        setDraft((cur) => (cur ? { ...cur, model: view.model } : null))
        setModelHint(false)
        setBusy(null)
        await runTest(true, view.model)
      } else {
        setModelHint(true)
        setModelOpen(true)
      }
    } catch (e) {
      message.error(aiErrorMessage(e, true))
    } finally {
      setKeyInput('')
      setBusy(null)
    }
  }

  const removeKey = async () => {
    setBusy('remove')
    try {
      await applied(await aiSettingsApi.deleteKey())
      setDraft(null)
      setTest(null)
      message.success('Key removed. AI is off.')
    } catch (e) {
      message.error(aiErrorMessage(e, true))
    } finally {
      setBusy(null)
    }
  }

  const save = async () => {
    setBusy('save')
    try {
      const view = await aiSettingsApi.update(d)
      await applied(view)
      setDraft(null)
      message.success('AI settings saved')
    } catch (e) {
      message.error(aiErrorMessage(e, true))
    } finally {
      setBusy(null)
    }
  }

  const toggleFeature = (key: AiFeatureKey, on: boolean) => {
    set({ features: { ...d.features, [key]: on } })
  }

  const modelOptions = (models.data ?? s.recommendedModels.map((id) => ({ id, recommended: true }))).map((m) => ({
    value: m.id,
    label: (
      <Space>
        {m.id}
        {m.recommended && <Tag color="green">Recommended</Tag>}
      </Space>
    ),
  }))

  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} lg={14}>
        <Space orientation="vertical" size={20} style={{ width: '100%' }}>
          <StatusCard s={s} />

          {!ollama && (
            <Card size="small" title={<Space><KeyOutlined />OpenAI API key</Space>}>
              <div data-assist="settings.ai.key">
                {s.hasKey && !replacing ? (
                  <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                    <Space>
                      <LockOutlined className="p-muted" />
                      <span className="p-mono" aria-label="Saved key">sk-...{s.apiKeyLast4}</span>
                      {s.keyUpdatedAt && <span className="p-muted" style={{ fontSize: 12 }}>saved {fromNow(s.keyUpdatedAt)}{s.keyUpdatedByName ? ` by ${s.keyUpdatedByName}` : ''}</span>}
                    </Space>
                    <Space>
                      <Button onClick={() => setReplacing(true)}>Replace key</Button>
                      <Popconfirm title="Remove the API key?" description="AI features will stop working for everyone in your workspace." okText="Remove key" okButtonProps={{ danger: true }} onConfirm={removeKey}>
                        <Button danger loading={busy === 'remove'}>Remove key</Button>
                      </Popconfirm>
                    </Space>
                  </Space>
                ) : (
                  <form
                    autoComplete="off"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void saveKey()
                    }}
                  >
                    <Space.Compact style={{ width: '100%' }}>
                      <Input.Password
                        aria-label="OpenAI API key"
                        name="tax0088-ai-credential"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        placeholder="sk-..."
                        value={keyInput}
                        onChange={(e) => setKeyInput(e.target.value)}
                        visibilityToggle={false}
                      />
                      <Button type="primary" htmlType="submit" loading={busy === 'key'} disabled={!keyInput.trim()}>
                        Save and test
                      </Button>
                    </Space.Compact>
                    {replacing && (
                      <Button type="link" style={{ paddingInline: 0 }} onClick={() => { setReplacing(false); setKeyInput('') }}>
                        Cancel
                      </Button>
                    )}
                  </form>
                )}
                <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0', fontSize: 13 }}>
                  Create a key at{' '}
                  <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">
                    platform.openai.com/api-keys
                  </a>
                  . {brand.name} encrypts it and never shows it again. Usage is billed to your OpenAI account.
                </Typography.Paragraph>
              </div>
            </Card>
          )}

          <Card size="small" title={<Space><AiIcon />Model and features</Space>} extra={<Space><span className="p-muted">Enable AI</span><Switch aria-label="Enable AI" checked={d.enabled} onChange={(v) => set({ enabled: v })} /></Space>}>
            <div data-assist="settings.ai.model" style={{ marginBottom: 16 }}>
              <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>Model</Typography.Text>
              {models.isError ? (
                <AutoComplete
                  aria-label="Model"
                  style={{ width: '100%', maxWidth: 360 }}
                  value={d.model ?? ''}
                  onChange={(v: string) => set({ model: v || null })}
                  options={s.recommendedModels.map((m) => ({ value: m }))}
                  placeholder="Model id, for example gpt-4.1-mini"
                />
              ) : (
                <Select
                  aria-label="Model"
                  style={{ width: '100%', maxWidth: 360 }}
                  value={d.model ?? undefined}
                  allowClear
                  open={modelOpen}
                  onOpenChange={setModelOpen}
                  onChange={(v?: string) => {
                    set({ model: v ?? null })
                    if (v) setModelHint(false)
                  }}
                  loading={models.isFetching}
                  options={modelOptions}
                  placeholder="Choose a model"
                />
              )}
              {models.isError && <div className="p-muted" style={{ fontSize: 12, marginTop: 4 }}>The model list could not be loaded. Type a model id.</div>}
              {modelHint && !d.model && <div role="status" style={{ fontSize: 12, marginTop: 4 }}>Choose a model, then press Test connection.</div>}
            </div>

            <Typography.Text strong style={{ display: 'block', marginBottom: 4 }}>Features</Typography.Text>
            {FEATURES.map((f) => (
              <div key={f.key} className="p-list-item">
                <div className="p-list-item-main">
                  <div>{f.label}</div>
                  <div className="p-muted" style={{ fontSize: 12 }}>{f.sends}</div>
                </div>
                <Switch aria-label={f.label} checked={d.features[f.key]} onChange={(v) => toggleFeature(f.key, v)} />
              </div>
            ))}

            <div style={{ marginTop: 16 }}>
              <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>Daily request limit</Typography.Text>
              <InputNumber aria-label="Daily request limit" min={1} max={2000} precision={0} value={d.dailyRequestLimit} onChange={(v) => set({ dailyRequestLimit: Number(v ?? 1) })} />
              <span className="p-muted" style={{ marginLeft: 8, fontSize: 12 }}>requests per day for the whole workspace</span>
            </div>

            <Space wrap style={{ marginTop: 20 }}>
              <Button type="primary" loading={busy === 'save'} disabled={!dirty} onClick={save}>Save</Button>
              {testBlocked ? (
                <Tooltip title={testBlocked}>
                  <span style={{ display: 'inline-block', cursor: 'not-allowed' }}>
                    <Button disabled>Test connection</Button>
                  </span>
                </Tooltip>
              ) : (
                <Button loading={busy === 'test'} onClick={() => void runTest()}>Test connection</Button>
              )}
              {dirty && <Button onClick={() => setDraft(null)}>Discard changes</Button>}
            </Space>
            {test && (
              <div role="status" style={{ marginTop: 12 }}>
                {test.ok ? <CheckCircleFilled style={{ color: '#16a34a' }} /> : <CloseCircleFilled style={{ color: '#ef4444' }} />} {test.text}
              </div>
            )}
          </Card>
        </Space>
      </Col>
      <Col xs={24} lg={10}>
        <Card size="small" title="Privacy">
          <Typography.Paragraph style={{ fontSize: 13 }}>
            Requests go from the {brand.name} server to OpenAI with your workspace's key. Your browser never talks to OpenAI.
          </Typography.Paragraph>
          <Typography.Paragraph style={{ fontSize: 13 }}>
            OpenAI does not use API inputs for training by default. It may keep them for up to 30 days to monitor for abuse.
          </Typography.Paragraph>
          <Typography.Paragraph style={{ fontSize: 13, marginBottom: 0 }}>
            AI never changes your data. Every AI result is a suggestion that a person confirms.
          </Typography.Paragraph>
        </Card>
      </Col>

    </Row>
  )
}
