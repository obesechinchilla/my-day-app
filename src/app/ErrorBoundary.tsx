import { Component, type ReactNode } from 'react'
import { Button } from '@/shared/ui'
import { BackupButton } from './BackupButton'

interface Props {
  children: ReactNode
  /** Tries again when it changes, e.g. after navigating. */
  resetKey?: string
  /** Shows nothing when it fails, for extras the app works without. */
  silent?: boolean
}

/** Keeps a failing screen from taking down the app, and always offers a way to save the data. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.silent) return null
    return (
      <div role="alert" className="bg-surface text-ink rounded-card relative z-10 p-4">
        <p className="font-bold">Esta parte não abriu</p>
        <p className="text-muted mt-1">Seus dados continuam guardados. Tente de novo ou reabra o app.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => this.setState({ failed: false })}>Tentar de novo</Button>
          {/* After a while in the background, iPhones can lose the database until the page is loaded again. */}
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Reabrir o app
          </Button>
          <BackupButton variant="secondary" />
        </div>
      </div>
    )
  }
}
