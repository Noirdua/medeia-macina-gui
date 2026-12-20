import { useRef, useState } from 'react'
import {
  Box,
  Button,
  Checkbox,
  Divider,
  Menu,
  MenuItem,
  MenuList,
  Paper,
  Popper,
  Typography,
} from '@mui/material'
import {
  ChevronRight as ChevronRightIcon,
  ExpandMore as ExpandMoreIcon,
  Tune as TuneIcon,
} from '@mui/icons-material'
import { pluginInstances, pluginSupportsAllFilesToggle } from '../lib/plugins'
import type { PluginInfo } from '../types'

type Props = {
  plugins: PluginInfo[]
  action: string
  plugin: string
  instance: string
  allFilesEnabled: boolean
  onChoose: (plugin: string, instance?: string) => void
  onToggleAllFiles: () => void
}

export default function WorkbenchScopeSelector({
  plugins,
  action,
  plugin,
  instance,
  allFilesEnabled,
  onChoose,
  onToggleAllFiles,
}: Props) {
  const [menuEl, setMenuEl] = useState<HTMLElement | null>(null)
  const [instanceMenuEl, setInstanceMenuEl] = useState<HTMLElement | null>(null)
  const [hoveredPlugin, setHoveredPlugin] = useState('')
  const closeTimer = useRef<number | null>(null)

  function cancelClose() {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  function closeMenu() {
    cancelClose()
    setMenuEl(null)
    setInstanceMenuEl(null)
    setHoveredPlugin('')
  }

  function scheduleClose() {
    cancelClose()
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null
      closeMenu()
    }, 180)
  }

  function select(nextPlugin: string, nextInstance?: string) {
    onChoose(nextPlugin, nextInstance)
    closeMenu()
  }

  function hoverPlugin(name: string, anchor: HTMLElement) {
    if (!pluginInstances(plugins, name).length) {
      setHoveredPlugin('')
      setInstanceMenuEl(null)
      return
    }
    setHoveredPlugin(name)
    setInstanceMenuEl(anchor)
  }

  const hoveredInstances = pluginInstances(plugins, hoveredPlugin)

  return (
    <>
      <Button
        variant="outlined"
        size="small"
        onClick={(event) => {
          cancelClose()
          setMenuEl(event.currentTarget)
        }}
        startIcon={<TuneIcon fontSize="small" />}
        endIcon={<ExpandMoreIcon fontSize="small" />}
        sx={{
          minHeight: 40,
          minWidth: { md: 210 },
          maxWidth: { md: 280 },
          justifyContent: 'space-between',
          textTransform: 'none',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {plugin || 'Any plugin'}{instance ? ` / ${instance}` : ''}
        </Box>
      </Button>
      <Menu
        anchorEl={menuEl}
        open={Boolean(menuEl)}
        onClose={closeMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        MenuListProps={{
          dense: true,
          onMouseEnter: cancelClose,
          onMouseLeave: scheduleClose,
          sx: { minWidth: 200 },
        }}
      >
        <MenuItem
          selected={!plugin}
          onClick={() => select('', '')}
          onMouseEnter={() => { setHoveredPlugin(''); setInstanceMenuEl(null) }}
        >
          Any plugin
        </MenuItem>
        {plugins.map((item) => {
          const count = pluginInstances(plugins, item.name).length
          return (
            <MenuItem
              key={item.name}
              selected={plugin === item.name}
              onClick={() => select(item.name)}
              onMouseEnter={(event) => hoverPlugin(item.name, event.currentTarget)}
              sx={{ justifyContent: 'space-between', gap: 2 }}
            >
              <span>{item.name}</span>
              {count ? <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary' }} /> : null}
            </MenuItem>
          )
        })}
      </Menu>
      <Popper
        open={Boolean(instanceMenuEl) && Boolean(hoveredPlugin)}
        anchorEl={instanceMenuEl}
        placement="right-start"
        sx={{ zIndex: (theme) => theme.zIndex.modal + 1 }}
      >
        <Paper
          elevation={8}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          sx={{ ml: 0.5, minWidth: 160, py: 0.5 }}
        >
          <MenuList dense>
            {action === 'search' && hoveredInstances.length ? (
              <MenuItem
                selected={plugin === hoveredPlugin && instance === '*'}
                onClick={() => select(hoveredPlugin, '*')}
                sx={{ justifyContent: 'space-between', gap: 2 }}
              >
                <span>*</span>
                <Typography component="span" variant="caption" color="text.secondary">
                  all instances
                </Typography>
              </MenuItem>
            ) : null}
            {hoveredInstances.map((name) => (
              <MenuItem
                key={name}
                selected={plugin === hoveredPlugin && instance === name}
                onClick={() => select(hoveredPlugin, name)}
              >
                {name}
              </MenuItem>
            ))}
            {action === 'search' && hoveredPlugin === plugin && pluginSupportsAllFilesToggle(plugins, hoveredPlugin) ? (
              <>
                <Divider sx={{ my: 0.5 }} />
                <MenuItem
                  selected={allFilesEnabled}
                  onClick={() => { onToggleAllFiles(); closeMenu() }}
                >
                  <Checkbox
                    size="small"
                    checked={allFilesEnabled}
                    sx={{ p: 0, mr: 1 }}
                  />
                  All files
                </MenuItem>
              </>
            ) : null}
          </MenuList>
        </Paper>
      </Popper>
    </>
  )
}
