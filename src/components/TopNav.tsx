import { useState } from 'react'
import {
  AppBar,
  Badge,
  Box,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import {
  AddCircleOutline as AddCircleOutlineIcon,
  ArrowRight as ArrowRightIcon,
  Build as BuildIcon,
  Check as CheckIcon,
  Extension as ExtensionIcon,
  ListAlt as ListAltIcon,
  Palette as PaletteIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Link as LinkIcon,
  Tune as TuneIcon,
  Wifi as WifiIcon,
  WifiOff as WifiOffIcon,
} from '@mui/icons-material'
import { useGuiTheme } from '../lib/guiTheme'
import type { ActionInfo } from '../types'

type Props = {
  online: boolean
  authRequired: boolean
  activeJobCount: number
  page: string
  action: string
  actionChoices: ActionInfo[]
  onNavChange: (value: string) => void
  onOpenJobs: () => void
  onOpenTools: () => void
  onOpenPlugins: () => void
  onOpenSettings: () => void
}

function actionIcon(id: string, compact = false) {
  // Probe and Advanced both use the tune icon; with labels hidden on phones, give Probe a link icon.
  if (id === 'probe') return compact ? <LinkIcon fontSize="small" /> : <TuneIcon fontSize="small" />
  if (id === 'add') return <AddCircleOutlineIcon fontSize="small" />
  return <SearchIcon fontSize="small" />
}

export default function TopNav({
  online,
  authRequired,
  activeJobCount,
  page,
  action,
  actionChoices,
  onNavChange,
  onOpenJobs,
  onOpenTools,
  onOpenPlugins,
  onOpenSettings,
}: Props) {
  const muiTheme = useTheme()
  // Phones (MUI sm and below): icon-only navigation and a compact status chip.
  const compact = useMediaQuery(muiTheme.breakpoints.down('sm'))
  const { themeName, setThemeName, themes } = useGuiTheme()
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null)
  const [pluginsAnchor, setPluginsAnchor] = useState<HTMLElement | null>(null)
  const [themeAnchor, setThemeAnchor] = useState<HTMLElement | null>(null)

  const closeMenus = () => {
    setSettingsAnchor(null)
    setPluginsAnchor(null)
    setThemeAnchor(null)
  }

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: alpha(muiTheme.palette.background.default, 0.86),
        backdropFilter: 'blur(12px)',
        borderBottom: `1px solid ${muiTheme.palette.divider}`,
      }}
    >
      <Toolbar
        sx={{
          maxWidth: 1200,
          width: '100%',
          mx: 'auto',
          px: { xs: 1, sm: 2, md: 3 },
          gap: { xs: 0.25, sm: 0 },
          minHeight: { xs: 56, sm: 64 },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, sm: 1.5 }, flex: 1, minWidth: 0 }}>
          <Tooltip title="Medeia">
          <Box
            aria-label="Medeia"
            sx={{
            width: 34,
            height: 34,
            flex: '0 0 auto',
            borderRadius: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: 16,
            color: muiTheme.palette.primary.contrastText || '#06131f',
            background: `linear-gradient(135deg, ${muiTheme.palette.primary.light || muiTheme.palette.primary.main}, ${muiTheme.palette.primary.main})`,
          }}>M</Box>
          </Tooltip>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={page === 'advanced' ? 'advanced' : action}
            onChange={(_, value) => { if (value) onNavChange(value) }}
            sx={{
              ml: { xs: 0, sm: 2 },
              flexWrap: 'nowrap',
              minWidth: 0,
              ...(compact ? {
                '& .MuiToggleButton-root.Mui-selected': {
                  bgcolor: alpha(muiTheme.palette.primary.main, muiTheme.palette.mode === 'dark' ? 0.28 : 0.16),
                  color: muiTheme.palette.primary.main,
                  borderColor: alpha(muiTheme.palette.primary.main, 0.6),
                },
                '& .MuiToggleButton-root.Mui-selected:hover': {
                  bgcolor: alpha(muiTheme.palette.primary.main, muiTheme.palette.mode === 'dark' ? 0.36 : 0.24),
                },
              } : {}),
            }}
          >
            {actionChoices.map((item) => (
              <Tooltip key={item.id} title={compact ? item.label : ''}>
                <ToggleButton
                  value={item.id}
                  aria-label={item.label}
                  sx={compact
                    ? { px: 0, width: 42, minWidth: 42, height: 38, '& .MuiSvgIcon-root': { fontSize: 21 } }
                    : { gap: 0.75, px: 1.5 }}
                >
                  {actionIcon(item.id, compact)}
                  {compact ? null : item.label}
                </ToggleButton>
              </Tooltip>
            ))}
            <Tooltip title={compact ? 'Advanced' : ''}>
              <ToggleButton
                value="advanced"
                aria-label="Advanced"
                sx={compact
                  ? { px: 0, width: 42, minWidth: 42, height: 38, '& .MuiSvgIcon-root': { fontSize: 21 } }
                  : { gap: 0.75, px: 1.5 }}
              >
                <TuneIcon fontSize="small" />
                {compact ? null : 'Advanced'}
              </ToggleButton>
            </Tooltip>
          </ToggleButtonGroup>
        </Box>
        <Tooltip title={online ? 'Connected — open settings' : 'Not connected — open settings'}>
          {compact ? (
            <IconButton
              onClick={onOpenSettings}
              aria-label={online ? 'Connected — open settings' : 'Not connected — open settings'}
              size="small"
              sx={{
                width: 36,
                height: 36,
                border: '1px solid',
                borderColor: online ? alpha(muiTheme.palette.success.main, 0.6) : muiTheme.palette.divider,
                color: online ? muiTheme.palette.success.main : muiTheme.palette.text.secondary,
              }}
            >
              {online ? <WifiIcon fontSize="small" /> : <WifiOffIcon fontSize="small" />}
            </IconButton>
          ) : (
            <Chip
              icon={online ? <WifiIcon /> : <WifiOffIcon />}
              label={online ? `Connected${authRequired ? ' · auth' : ''}` : 'Offline'}
              color={online ? 'success' : 'default'}
              variant="outlined"
              size="small"
              onClick={onOpenSettings}
              sx={{ mr: 1 }}
            />
          )}
        </Tooltip>
        <Tooltip title={activeJobCount ? `${activeJobCount} active job${activeJobCount === 1 ? '' : 's'}` : 'Jobs'}>
          <IconButton onClick={onOpenJobs} color="inherit" aria-label="Jobs" size={compact ? 'small' : 'medium'} sx={compact ? { width: 38, height: 38 } : undefined}>
            <Badge badgeContent={activeJobCount} color="primary">
              {activeJobCount ? <CircularProgress size={18} color="inherit" /> : <ListAltIcon />}
            </Badge>
          </IconButton>
        </Tooltip>
        <Tooltip title="Settings and plugins">
          <IconButton
            onClick={(event) => setSettingsAnchor(event.currentTarget)}
            color="inherit"
            aria-label="Settings"
            size={compact ? 'small' : 'medium'}
            sx={compact ? { width: 38, height: 38 } : undefined}
          >
            <SettingsIcon />
          </IconButton>
        </Tooltip>
        <Menu
          anchorEl={settingsAnchor}
          open={Boolean(settingsAnchor)}
          onClose={closeMenus}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <MenuItem
            onClick={() => {
              closeMenus()
              onOpenSettings()
            }}
          >
            <ListItemIcon><SettingsIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Connection settings</ListItemText>
          </MenuItem>
          <Divider />
          <MenuItem
            onClick={(event) => {
              setPluginsAnchor(event.currentTarget)
              setThemeAnchor(null)
            }}
          >
            <ListItemIcon><ExtensionIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Plugins</ListItemText>
            <ArrowRightIcon fontSize="small" sx={{ ml: 2 }} />
          </MenuItem>
          <MenuItem
            onClick={(event) => {
              setThemeAnchor(event.currentTarget)
              setPluginsAnchor(null)
            }}
          >
            <ListItemIcon><PaletteIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Theme</ListItemText>
            <ArrowRightIcon fontSize="small" sx={{ ml: 2 }} />
          </MenuItem>
        </Menu>
        <Menu
          anchorEl={pluginsAnchor}
          open={Boolean(pluginsAnchor)}
          onClose={() => setPluginsAnchor(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        >
          <MenuItem
            disabled={!online}
            onClick={() => {
              closeMenus()
              onOpenPlugins()
            }}
          >
            <ListItemIcon><SettingsIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Plugin settings</ListItemText>
          </MenuItem>
          <MenuItem
            disabled={!online}
            onClick={() => {
              closeMenus()
              onOpenTools()
            }}
          >
            <ListItemIcon><BuildIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Plugin tools</ListItemText>
          </MenuItem>
        </Menu>
        <Menu
          anchorEl={themeAnchor}
          open={Boolean(themeAnchor)}
          onClose={() => setThemeAnchor(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        >
          {themes.map((item) => (
            <MenuItem
              key={item.id}
              selected={item.id === themeName}
              onClick={() => {
                setThemeName(item.id)
                closeMenus()
              }}
              sx={{ minWidth: 230 }}
            >
              <Box
                sx={{
                  width: 14,
                  height: 14,
                  borderRadius: '50%',
                  mr: 1.25,
                  flex: '0 0 auto',
                  background: `linear-gradient(135deg, ${item.primary}, ${item.paper})`,
                  border: `1px solid ${item.divider}`,
                }}
              />
              <Box sx={{ flex: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{item.label}</Typography>
                <Typography variant="caption" color="text.secondary">{item.description}</Typography>
              </Box>
              {item.id === themeName ? <CheckIcon fontSize="small" sx={{ ml: 1 }} /> : null}
            </MenuItem>
          ))}
        </Menu>
      </Toolbar>
    </AppBar>
  )
}
