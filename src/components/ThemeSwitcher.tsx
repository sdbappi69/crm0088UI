import { Button, Dropdown, Segmented, Tooltip } from 'antd'
import { DesktopOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons'
import { usePrefs } from '../theme/PreferencesProvider'
import type { ThemeMode } from '../api/types'

const options: { value: ThemeMode; label: string; icon: React.ReactNode }[] = [
  { value: 'light', label: 'Light', icon: <SunOutlined /> },
  { value: 'dark', label: 'Dark', icon: <MoonOutlined /> },
  { value: 'system', label: 'System', icon: <DesktopOutlined /> },
]

/** Header icon button with a Light / Dark / System menu. Saves to the user profile. */
export function ThemeSwitcher({ className }: { className?: string } = {}) {
  const { prefs, isDark, save } = usePrefs()
  return (
    <Dropdown
      trigger={['click']}
      menu={{
        selectable: true,
        selectedKeys: [prefs.themeMode],
        items: options.map((o) => ({ key: o.value, label: o.label, icon: o.icon })),
        onClick: ({ key }) => save({ themeMode: key as ThemeMode }),
      }}
    >
      <Tooltip title="Theme">
        <Button type="text" shape="circle" className={className} aria-label="Theme" icon={prefs.themeMode === 'system' ? <DesktopOutlined /> : isDark ? <MoonOutlined /> : <SunOutlined />} />
      </Tooltip>
    </Dropdown>
  )
}

/** Inline segmented control (auth pages, preferences page). */
export function ThemeSegmented({ onChange }: { onChange?: (m: ThemeMode) => void }) {
  const { prefs, update } = usePrefs()
  return (
    <Segmented
      size="small"
      value={prefs.themeMode}
      onChange={(v) => {
        update({ themeMode: v as ThemeMode })
        onChange?.(v as ThemeMode)
      }}
      options={options.map((o) => ({ value: o.value, icon: o.icon, title: o.label }))}
    />
  )
}
