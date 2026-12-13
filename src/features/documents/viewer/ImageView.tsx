import { useEffect, useRef, useState } from 'react'
import { Button, Space, Tooltip } from 'antd'
import { RotateRightOutlined, ZoomInOutlined, ZoomOutOutlined } from '@ant-design/icons'

const ZOOMS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]

/** R5.3: images with zoom and rotate. "Fit" keeps the whole picture on screen. */
export function ImageView({ blob, name }: { blob: Blob; name: string }) {
  const img = useRef<HTMLImageElement>(null)
  const [zoom, setZoom] = useState<number | 'fit'>('fit')
  const [rotation, setRotation] = useState(0)
  useEffect(() => {
    const u = URL.createObjectURL(blob)
    if (img.current) img.current.src = u
    return () => URL.revokeObjectURL(u)
  }, [blob])
  const z = zoom === 'fit' ? 1 : zoom
  const idx = ZOOMS.indexOf(z)
  return (
    <div className="p-imageview">
      <div className="p-viewer-tools">
        <Space size={4}>
          <Tooltip title="Zoom out"><Button size="small" icon={<ZoomOutOutlined />} aria-label="Zoom out" disabled={idx === 0} onClick={() => setZoom(ZOOMS[Math.max(0, idx - 1)])} /></Tooltip>
          <Button size="small" onClick={() => setZoom('fit')} aria-label="Fit to screen" style={{ minWidth: 56 }}>{zoom === 'fit' ? 'Fit' : `${Math.round(z * 100)}%`}</Button>
          <Tooltip title="Zoom in"><Button size="small" icon={<ZoomInOutlined />} aria-label="Zoom in" disabled={idx === ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, idx + 1)])} /></Tooltip>
          <Tooltip title="Rotate"><Button size="small" icon={<RotateRightOutlined />} aria-label="Rotate" onClick={() => setRotation((r) => (r + 90) % 360)} /></Tooltip>
        </Space>
      </div>
      <div className={`p-imageview-stage${zoom === 'fit' ? ' p-fit' : ''}`}>
        {(
          <img
            ref={img}
            alt={name}
            data-testid="image-preview"
            style={{ transform: `rotate(${rotation}deg)${zoom === 'fit' ? '' : ` scale(${z})`}`, transformOrigin: zoom === 'fit' ? 'center' : 'top left' }}
          />
        )}
      </div>
    </div>
  )
}
