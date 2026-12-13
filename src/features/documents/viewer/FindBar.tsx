import { Button, Input, Space, Typography } from 'antd'
import { DownOutlined, UpOutlined } from '@ant-design/icons'

/** Find box with next and previous. Enter goes to the next match, Shift+Enter to the previous one. */
export function FindBar({ term, onTerm, index, count, onStep }: { term: string; onTerm: (t: string) => void; index: number; count: number; onStep: (dir: 1 | -1) => void }) {
  return (
    <Space size={4}>
      <Input
        size="small"
        allowClear
        placeholder="Find"
        aria-label="Find in document"
        value={term}
        style={{ width: 170 }}
        onChange={(e) => onTerm(e.target.value)}
        onPressEnter={(e) => onStep(e.shiftKey ? -1 : 1)}
      />
      <Typography.Text type="secondary" style={{ fontSize: 12, minWidth: 54 }} aria-live="polite" data-testid="find-count">
        {term.trim() ? (!count ? 'No matches' : index < 0 ? `${count} ${count === 1 ? 'match' : 'matches'}` : `${index + 1} of ${count}`) : ''}
      </Typography.Text>
      <Button size="small" icon={<UpOutlined />} aria-label="Previous match" disabled={!count} onClick={() => onStep(-1)} />
      <Button size="small" icon={<DownOutlined />} aria-label="Next match" disabled={!count} onClick={() => onStep(1)} />
    </Space>
  )
}
