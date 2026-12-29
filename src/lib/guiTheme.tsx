import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CssBaseline } from '@mui/material'
import { ThemeProvider, alpha, createTheme, type Theme } from '@mui/material/styles'

export type GuiThemeOption = {
  id: string
  label: string
  description: string
  mode: 'dark' | 'light'
  background: string
  paper: string
  primary: string
  secondary: string
  success: string
  warning: string
  error: string
  divider: string
  primaryContrast?: string
}

export const GUI_THEMES: GuiThemeOption[] = [
  {
    id: 'medeia',
    label: 'Medeia',
    description: 'Default dark blue console theme',
    mode: 'dark',
    background: '#0f1113',
    paper: '#171a1d',
    primary: '#4f9cf9',
    secondary: '#b99cff',
    success: '#4ade80',
    warning: '#fbbf24',
    error: '#f87171',
    divider: 'rgba(255,255,255,0.08)',
  },
  {
    id: 'plain',
    label: 'Plain',
    description: 'Clean light theme',
    mode: 'light',
    background: '#f4f6f9',
    paper: '#ffffff',
    primary: '#2563eb',
    secondary: '#7c3aed',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
    divider: 'rgba(15,23,42,0.12)',
  },
  {
    id: 'bw-striped',
    label: 'B&W Striped',
    description: 'High contrast black and white',
    mode: 'dark',
    background: '#0c0c0c',
    paper: '#1a1a1a',
    primary: '#ffffff',
    secondary: '#d4d4d4',
    success: '#ffffff',
    warning: '#f5f5f5',
    error: '#ffb3b3',
    divider: 'rgba(255,255,255,0.28)',
    primaryContrast: '#000000',
  },
  {
    id: 'dim-striped',
    label: 'Dim Striped',
    description: 'Soft low-glare dark theme',
    mode: 'dark',
    background: '#181818',
    paper: '#242424',
    primary: '#a3a3a3',
    secondary: '#d4d4d4',
    success: '#86efac',
    warning: '#fcd34d',
    error: '#fca5a5',
    divider: 'rgba(255,255,255,0.12)',
  },
  {
    id: 'rainbow',
    label: 'Rainbow',
    description: 'Vibrant colorful dark theme',
    mode: 'dark',
    background: '#120f1a',
    paper: '#1e1830',
    primary: '#ff6ec7',
    secondary: '#70d6ff',
    success: '#4ade80',
    warning: '#facc15',
    error: '#ff5c7a',
    divider: 'rgba(255,255,255,0.12)',
  },
  {
    id: 'nord',
    label: 'Nord',
    description: 'Cool arctic blue-gray palette',
    mode: 'dark',
    background: '#2e3440',
    paper: '#3b4252',
    primary: '#88c0d0',
    secondary: '#b48ead',
    success: '#a3be8c',
    warning: '#ebcb8b',
    error: '#bf616a',
    divider: '#4c566a',
    primaryContrast: '#14202b',
  },
  {
    id: 'dracula',
    label: 'Dracula',
    description: 'Classic purple and pink dark theme',
    mode: 'dark',
    background: '#282a36',
    paper: '#343746',
    primary: '#bd93f9',
    secondary: '#ff79c6',
    success: '#50fa7b',
    warning: '#f1fa8c',
    error: '#ff5555',
    divider: '#44475a',
    primaryContrast: '#1b1d29',
  },
  {
    id: 'solarized-dark',
    label: 'Solarized Dark',
    description: 'Warm balanced dark palette',
    mode: 'dark',
    background: '#002b36',
    paper: '#073642',
    primary: '#268bd2',
    secondary: '#2aa198',
    success: '#859900',
    warning: '#b58900',
    error: '#dc322f',
    divider: '#586e75',
  },
  {
    id: 'matrix',
    label: 'Matrix',
    description: 'Green-on-black terminal look',
    mode: 'dark',
    background: '#0d0d0d',
    paper: '#001a00',
    primary: '#00ff41',
    secondary: '#00cc33',
    success: '#00ff41',
    warning: '#adff2f',
    error: '#ff5555',
    divider: '#003b00',
    primaryContrast: '#001a00',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    description: 'Deep teal/cyan palette',
    mode: 'dark',
    background: '#00212b',
    paper: '#003b46',
    primary: '#4dd0e1',
    secondary: '#26c6da',
    success: '#80cbc4',
    warning: '#ffd54f',
    error: '#ef9a9a',
    divider: '#006064',
    primaryContrast: '#00212b',
  },
  {
    id: 'high-contrast',
    label: 'High Contrast',
    description: 'Maximum contrast black and yellow',
    mode: 'dark',
    background: '#000000',
    paper: '#0a0a0a',
    primary: '#ffff00',
    secondary: '#ffffff',
    success: '#00ff00',
    warning: '#ffff00',
    error: '#ff0000',
    divider: '#ffffff',
    primaryContrast: '#000000',
  },
]

const THEME_STORAGE_KEY = 'medeia_gui_theme'

function normalizeThemeId(value: unknown): string {
  const raw = String(value || '').trim().toLowerCase()
  if (!raw) return 'medeia'
  const aliases: Record<string, string> = {
    default: 'medeia',
    dark: 'medeia',
    light: 'plain',
    bw: 'bw-striped',
    zebra: 'dim-striped',
    solarized: 'solarized-dark',
    'highcontrast': 'high-contrast',
  }
  const key = aliases[raw] || raw
  return GUI_THEMES.some((theme) => theme.id === key) ? key : 'medeia'
}

export function getStoredGuiTheme(): string {
  try {
    return normalizeThemeId(window.localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'medeia'
  }
}

export function buildGuiTheme(themeId: string): Theme {
  const normalized = normalizeThemeId(themeId)
  const option = GUI_THEMES.find((theme) => theme.id === normalized) || GUI_THEMES[0]
  const headColor = option.mode === 'light' ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.72)'
  const primaryPalette = option.primaryContrast
    ? { main: option.primary, contrastText: option.primaryContrast }
    : { main: option.primary }
  const selectionBackground = option.primary
  const selectionColor = option.primaryContrast || (option.mode === 'light' ? '#ffffff' : '#0b0f14')
  const scrollThumb = option.mode === 'light' ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.24)'
  const scrollThumbHover = alpha(option.primary, option.mode === 'light' ? 0.55 : 0.52)
  const scrollThumbActive = alpha(option.primary, option.mode === 'light' ? 0.75 : 0.72)
  const scrollTrack = 'transparent'
  return createTheme({
    palette: {
      mode: option.mode,
      divider: option.divider,
      background: { default: option.background, paper: option.paper },
      primary: primaryPalette,
      secondary: { main: option.secondary },
      success: { main: option.success },
      warning: { main: option.warning },
      error: { main: option.error },
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '"Inter", "Segoe UI", system-ui, sans-serif',
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          '::selection': {
            backgroundColor: selectionBackground,
            color: selectionColor,
          },
          '::-moz-selection': {
            backgroundColor: selectionBackground,
            color: selectionColor,
          },
          // Themed scrollbars everywhere (results table, probe table, dialogs, page).
          // color-scheme stops Chromium/Edge on Windows from drawing the bright default scrollbar.
          html: {
            colorScheme: option.mode,
          },
          // Phones: keep form controls at 16px so iOS Safari does not zoom in when one is focused.
          '@media (max-width:599.95px)': {
            'input:not([type="checkbox"]):not([type="radio"]), textarea, select, .MuiSelect-select': {
              fontSize: '16px !important',
            },
          },
          // Only apply standard scrollbar-width/color on browsers without ::-webkit-scrollbar
          // (e.g. Firefox); in Chromium/Edge 121+, setting scrollbar-width disables ::-webkit-scrollbar.
          '@supports not selector(::-webkit-scrollbar)': {
            '*': {
              scrollbarWidth: 'thin',
              scrollbarColor: `${scrollThumb} ${scrollTrack}`,
            },
          },
          '*::-webkit-scrollbar': {
            width: 10,
            height: 10,
          },
          '*::-webkit-scrollbar-track': {
            backgroundColor: scrollTrack,
          },
          '*::-webkit-scrollbar-thumb': {
            backgroundColor: scrollThumb,
            borderRadius: 999,
            border: '2px solid transparent',
            backgroundClip: 'padding-box',
          },
          '*::-webkit-scrollbar-thumb:hover': {
            backgroundColor: scrollThumbHover,
            border: '2px solid transparent',
            backgroundClip: 'padding-box',
          },
          '*::-webkit-scrollbar-thumb:active': {
            backgroundColor: scrollThumbActive,
            border: '2px solid transparent',
            backgroundClip: 'padding-box',
          },
          '*::-webkit-scrollbar-corner': {
            backgroundColor: 'transparent',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            border: `1px solid ${option.divider}`,
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: { backgroundImage: 'none' },
        },
      },
      MuiAccordion: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            border: `1px solid ${option.divider}`,
            boxShadow: 'none',
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: { userSelect: 'text' },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { userSelect: 'text' },
          head: { fontWeight: 700, color: headColor, whiteSpace: 'nowrap' },
        },
      },
    },
  })
}

type GuiThemeContextValue = {
  themeName: string
  setThemeName: (name: string) => void
  themes: GuiThemeOption[]
}

const GuiThemeContext = createContext<GuiThemeContextValue>({
  themeName: 'medeia',
  setThemeName: () => {},
  themes: GUI_THEMES,
})

export function useGuiTheme(): GuiThemeContextValue {
  return useContext(GuiThemeContext)
}

export function GuiThemeProvider({ children }: { children: ReactNode }) {
  const [themeName, setThemeNameState] = useState<string>(() => getStoredGuiTheme())
  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeName)
    } catch {}
  }, [themeName])
  const theme = useMemo(() => buildGuiTheme(themeName), [themeName])
  const value = useMemo<GuiThemeContextValue>(() => ({
    themeName,
    setThemeName: (name: string) => setThemeNameState(normalizeThemeId(name)),
    themes: GUI_THEMES,
  }), [themeName])
  return (
    <GuiThemeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </GuiThemeContext.Provider>
  )
}
