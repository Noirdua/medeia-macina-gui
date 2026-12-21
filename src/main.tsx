import React from 'react'
import ReactDOM from 'react-dom/client'
import AppErrorBoundary from './components/AppErrorBoundary'
import MedeiaPage from './pages/MedeiaPage'
import { GuiThemeProvider } from './lib/guiTheme'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <GuiThemeProvider>
      <AppErrorBoundary>
        <MedeiaPage />
      </AppErrorBoundary>
    </GuiThemeProvider>
  </React.StrictMode>,
)
