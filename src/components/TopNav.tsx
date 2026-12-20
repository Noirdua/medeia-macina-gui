import {
  AppBar,
  Badge,
  Box,
  Chip,
  CircularProgress,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  AddCircleOutline as AddCircleOutlineIcon,
  Build as BuildIcon,
  Extension as ExtensionIcon,
  ListAlt as ListAltIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Tune as TuneIcon,
  Wifi as WifiIcon,
  WifiOff as WifiOffIcon,
} from '@mui/icons-material'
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

function actionIcon(id: string) {
  if (id === 'probe') return <TuneIcon fontSize="small" />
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
  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: 'rgba(15,17,19,0.82)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <Toolbar sx={{ maxWidth: 1200, width: '100%', mx: 'auto', px: { xs: 2, md: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1 }}>
          <Box sx={{
            width: 34,
            height: 34,
            borderRadius: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: 16,
            color: '#06131f',
            background: 'linear-gradient(135deg,#74c0fc,#4f9cf9)',
          }}>M</Box>
          <Box>
            <Typography variant="h6" sx={{ lineHeight: 1.1, fontWeight: 700 }}>Medeia</Typography>
            <Typography variant="caption" color="text.secondary">API console</Typography>
          </Box>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={page === 'advanced' ? 'advanced' : action}
            onChange={(_, value) => { if (value) onNavChange(value) }}
            sx={{ ml: 2, flexWrap: 'wrap' }}
          >
            {actionChoices.map((item) => (
              <ToggleButton key={item.id} value={item.id} sx={{ gap: 0.75, px: 1.5 }}>
                {actionIcon(item.id)}
                {item.label}
              </ToggleButton>
            ))}
            <ToggleButton value="advanced" sx={{ gap: 0.75, px: 1.5 }}>
              <TuneIcon fontSize="small" />
              Advanced
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <Tooltip title={online ? 'Connected — open settings' : 'Not connected — open settings'}>
          <Chip
            icon={online ? <WifiIcon /> : <WifiOffIcon />}
            label={online ? `Connected${authRequired ? ' · auth' : ''}` : 'Offline'}
            color={online ? 'success' : 'default'}
            variant="outlined"
            size="small"
            onClick={onOpenSettings}
            sx={{ mr: 1 }}
          />
        </Tooltip>
        <Tooltip title={activeJobCount ? `${activeJobCount} active job${activeJobCount === 1 ? '' : 's'}` : 'Jobs'}>
          <IconButton onClick={onOpenJobs} color="inherit">
            <Badge badgeContent={activeJobCount} color="primary">
              {activeJobCount ? <CircularProgress size={18} color="inherit" /> : <ListAltIcon />}
            </Badge>
          </IconButton>
        </Tooltip>
        <Tooltip title="Plugin tools">
          <span>
            <IconButton onClick={onOpenTools} color="inherit" disabled={!online}>
              <BuildIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Plugin settings">
          <span>
            <IconButton onClick={onOpenPlugins} color="inherit" disabled={!online}>
              <ExtensionIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Connection settings">
          <IconButton onClick={onOpenSettings} color="inherit">
            <SettingsIcon />
          </IconButton>
        </Tooltip>
      </Toolbar>
    </AppBar>
  )
}
