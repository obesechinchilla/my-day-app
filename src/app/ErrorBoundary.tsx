import { Component, type ReactNode } from 'react'
import { downloadBackup } from '@/shared/db'
import { Button } from '@/shared/ui'

interface Props {
  children: ReactNode
  /** Tries again when it changes, e.g. after navigating. */
  resetKey?: string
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
    return (
      <div role="alert" className="bg-surface text-ink rounded-card relative z-10 p-4">
        <p className="font-bold">Esta parte não abriu</p>
        <p className="text-muted mt-1">Seus dados continuam guardados. Tente de novo ou baixe uma cópia por segurança.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => this.setState({ failed: false })}>Tentar de novo</Button>
          <Button variant="secondary" onClick={() => void downloadBackup()}>
            Baixar cópia
          </Button>
        </div>
      </div>
    )
  }
}
