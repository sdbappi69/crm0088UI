import { useEffect, useRef, useState } from 'react'
import { Button, Modal, Typography } from 'antd'
import { ClockCircleOutlined } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'
import { IdleTimer } from './idleTimer'
import { key } from '../../config/storageKeys'

/** Shown on the sign-in page after an idle sign-out. */
export const IDLE_FLAG = key('idleSignedOut')

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

/**
 * Signs the user out after the firm's idle timeout (GET /me firm.idleTimeoutMinutes, default 15), with a countdown
 * modal one minute before. Signing out goes through the AuthProvider, which clears the query cache.
 */
export function IdleTimeout() {
  const { me, signOut } = useAuth()
  const minutes = me?.firm?.idleTimeoutMinutes ?? 15
  const [remaining, setRemaining] = useState<number | null>(null)
  const timer = useRef<IdleTimer | null>(null)
  const stayRef = useRef<HTMLButtonElement>(null)
  // The timer must survive GET /me refreshes: depend on the user id only, and reach signOut through a ref.
  const signOutRef = useRef(signOut)
  useEffect(() => {
    signOutRef.current = signOut
  }, [signOut])
  const userId = me?.user.id

  useEffect(() => {
    if (!userId) return
    const t = new IdleTimer({
      timeoutMs: minutes * 60_000,
      warnBeforeMs: Math.min(60_000, minutes * 60_000),
      onWarn: (ms) => setRemaining(Math.ceil(ms / 1000)),
      onReset: () => setRemaining(null),
      onTimeout: () => {
        setRemaining(null)
        try {
          sessionStorage.setItem(IDLE_FLAG, String(minutes))
        } catch {
          /* ignore */
        }
        void signOutRef.current()
      },
    })
    timer.current = t
    t.start()
    const onActivity = () => t.activity()
    const onVisible = () => document.visibilityState === 'visible' && t.check()
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }))
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      t.stop()
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity))
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, minutes])

  const open = remaining !== null
  const mm = Math.floor((remaining ?? 0) / 60)
  const ss = String((remaining ?? 0) % 60).padStart(2, '0')
  return (
    <Modal
      open={open}
      title={
        <span>
          <ClockCircleOutlined /> Are you still there?
        </span>
      }
      closable={false}
      mask={{ closable: false }}
      keyboard={false}
      afterOpenChange={(o) => o && stayRef.current?.focus()}
      footer={[
        <Button key="out" onClick={() => void signOut()}>
          Sign out now
        </Button>,
        <Button key="stay" type="primary" ref={stayRef} onClick={() => {
            timer.current?.stay()
            setRemaining(null)
          }}>
          Stay signed in
        </Button>,
      ]}
    >
      <Typography.Paragraph>
        For your security you will be signed out in{' '}
        <b role="timer" aria-live="polite" data-testid="idle-countdown">
          {mm}:{ss}
        </b>{' '}
        because there has been no activity for a while.
      </Typography.Paragraph>
    </Modal>
  )
}
