import React from 'react'

type AppErrorBoundaryProps = { children: React.ReactNode }
type AppErrorBoundaryState = { error: Error | null; componentStack: string }

export default class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null, componentStack: '' }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error, componentStack: '' }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    this.setState({ error, componentStack: info.componentStack || '' })
    console.error('Medeia GUI render error:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: 'Consolas, monospace', color: '#f3f3f3', background: '#15181b', minHeight: '100vh' }}>
          <h2 style={{ color: '#ff7b72' }}>Medeia GUI crashed</h2>
          <p style={{ color: '#c9d1d9' }}>Open the browser DevTools console for the full stack trace.</p>
          <pre style={{ whiteSpace: 'pre-wrap', background: '#0d1117', padding: 16, borderRadius: 8, overflow: 'auto' }}>
            {this.state.error.stack || this.state.error.message}
            {this.state.componentStack ? `\nComponent stack:${this.state.componentStack}` : ''}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ padding: '8px 16px', borderRadius: 6, border: 0, background: '#4f9cf9', color: '#08131f', fontWeight: 700, cursor: 'pointer' }}
          >
            Reload GUI
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
