import React from 'react'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  Checkbox,
  CardContent,
  Chip,
  MenuItem,
  Paper,
  Radio,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { hasActiveTextSelection } from '../lib/api'
import { formatBytes } from '../lib/api'
import type { PluginInfo, Probe, ProbeField, UploadTargetField } from '../types'
import { isDownloadableProbeRow, isSpecialProbeRow } from '../lib/probeSelection'

type ProbeFormatRow = {
  id: string
  label?: string
  format?: string
  ext?: string
  size?: number
  size_estimated?: boolean
  kind?: string
  resolution?: string
  source?: string
  type_label?: string
  vcodec?: string
  acodec?: string
  height?: number
  abr?: number
  [key: string]: any
}

type Props = {
  probe: Probe
  setProbe: React.Dispatch<React.SetStateAction<Probe | null>>
  probeRows: string[][]
  extraProbeFields: ProbeField[]
  runProbe: (value?: string) => void | Promise<void>
  probeOptions: Record<string, string>
  setProbeOptions: React.Dispatch<React.SetStateAction<Record<string, string>>>
  probeFormats: ProbeFormatRow[]
  filteredProbeFormats: ProbeFormatRow[]
  probeKindOptions: string[]
  probeFilter: string
  setProbeFilter: React.Dispatch<React.SetStateAction<string>>
  fileListMode: boolean
  bestVideoFormat?: ProbeFormatRow | null
  bestAudioFormat?: ProbeFormatRow | null
  setProbeFormat: (id: string) => void
  probeFormat: string
  kindLabel: (kind?: string) => string
  selectedProbeFormat?: ProbeFormatRow | null
  probePlugin: string
  handleProbePluginChange: (name: string) => void
  probeInstances: string[]
  probeInstance: string
  setProbeInstance: React.Dispatch<React.SetStateAction<string>>
  storePlugins: PluginInfo[]
  online: boolean
  busy: string
  runProbeDownload: () => void | Promise<void>
  multiSelect: boolean
  probeSelectedIds: string[]
  toggleProbeSelected: (id: string) => void
  setProbeSelectedIds: React.Dispatch<React.SetStateAction<string[]>>
  runProbeMultiDownload: (scope: 'selected' | 'all') => void | Promise<void>
  probeTagsAllowed: boolean
  probeTags: string
  setProbeTags: React.Dispatch<React.SetStateAction<string>>
  probeTargetFields: UploadTargetField[]
  probeTargetValues: Record<string, string>
  setProbeTargetValues: React.Dispatch<React.SetStateAction<Record<string, string>>>
  probeTargetsLoading: boolean
}

export default function ProbeResultCard({
  probe,
  setProbe,
  probeRows,
  extraProbeFields,
  runProbe,
  probeOptions,
  setProbeOptions,
  probeFormats,
  filteredProbeFormats,
  probeKindOptions,
  probeFilter,
  setProbeFilter,
  fileListMode,
  bestVideoFormat,
  bestAudioFormat,
  setProbeFormat,
  probeFormat,
  kindLabel,
  selectedProbeFormat,
  probePlugin,
  handleProbePluginChange,
  probeInstances,
  probeInstance,
  setProbeInstance,
  storePlugins,
  online,
  busy,
  runProbeDownload,
  multiSelect,
  probeSelectedIds,
  toggleProbeSelected,
  setProbeSelectedIds,
  runProbeMultiDownload,
  probeTagsAllowed,
  probeTags,
  setProbeTags,
  probeTargetFields,
  probeTargetValues,
  setProbeTargetValues,
  probeTargetsLoading,
}: Props) {
  const theme = useTheme()
  const selectedRowBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.30 : 0.16)
  const selectedRowHoverBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.42 : 0.24)
  const formatProbeSize = (row: ProbeFormatRow) => {
    const size = Number(row.size) || 0
    if (!size) return '—'
    return `${row.size_estimated ? '~' : ''}${formatBytes(size)}`
  }
  const selectedIdSet = new Set(probeSelectedIds)
  // Rows a multi-select download can include: currently visible (filtered) rows with their own file URL.
  const visibleDownloadableRows = filteredProbeFormats.filter(isDownloadableProbeRow)
  const visibleDownloadableIds = visibleDownloadableRows.map((row) => row.id)
  const visibleSelectedCount = visibleDownloadableIds.filter((id) => selectedIdSet.has(id)).length
  const allVisibleSelected = visibleDownloadableIds.length > 0 && visibleSelectedCount === visibleDownloadableIds.length
  const selectedDownloadCount = probeFormats.filter((row) => selectedIdSet.has(row.id) && isDownloadableProbeRow(row)).length
  const specialRowSelected = multiSelect && (probeFormat === '__borrow__' || probeFormat === '__screenshot__')
  const showMultiActions = multiSelect && !specialRowSelected
  const missingRequiredTargetField = probeTargetFields.find(
    (field) => field.required && !String(probeTargetValues[field.key] || '').trim(),
  )
  return (
    <Card sx={{ mb: 2 }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Probe result</Typography>
          <Button size="small" onClick={() => setProbe(null)}>Clear</Button>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '140px 1fr' }, rowGap: 1, columnGap: 2, mb: probe.warning || probe.formats?.length ? 2 : 0 }}>
          {probeRows.map(([label, value]) => (
            <React.Fragment key={label}>
              <Typography variant="body2" color="text.secondary">{label}</Typography>
              <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{value || '—'}</Typography>
            </React.Fragment>
          ))}
          {extraProbeFields.map((field) => (
            <React.Fragment key={`probe-extra-${field.label}`}>
              <Typography variant="body2" color="text.secondary">{field.label}</Typography>
              <Typography variant="body2" sx={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{field.value || '—'}</Typography>
            </React.Fragment>
          ))}
        </Box>
        {probe.editions && probe.editions.length ? (
          <Box sx={{ mb: 2 }}>
            <Stack direction="row" spacing={1} sx={{ mb: 1, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <Typography variant="subtitle2">Editions ({probe.editions.length})</Typography>
              <Typography variant="caption" color="text.secondary">
                Select an edition to probe its Archive.org copy.
              </Typography>
            </Stack>
            <Paper variant="outlined" sx={{ maxHeight: 260, overflow: 'auto' }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox" />
                    <TableCell>Edition</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Language</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Archive ID</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {probe.editions.map((edition) => (
                    <TableRow
                      key={edition.edition_id}
                      hover
                      selected={Boolean(edition.current)}
                      onClick={() => { if (hasActiveTextSelection()) return; if (edition.url) void runProbe(edition.url) }}
                      sx={{ cursor: edition.url ? 'pointer' : 'default' }}
                    >
                      <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()}>
                        <Radio
                          size="small"
                          checked={Boolean(edition.current)}
                          onChange={() => { if (edition.url) void runProbe(edition.url) }}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {edition.title || edition.edition_id}
                        </Typography>
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center', mt: 0.25 }}>
                          <Typography variant="caption" color="text.secondary">{edition.edition_id}</Typography>
                          {edition.current ? <Chip size="small" color="primary" label="Current" /> : null}
                          {edition.borrowable ? <Chip size="small" color="success" variant="outlined" label="Borrowable" /> : null}
                        </Stack>
                      </TableCell>
                      <TableCell>{edition.publish_date || '—'}</TableCell>
                      <TableCell>{edition.languages || '—'}</TableCell>
                      <TableCell>{edition.status || '—'}</TableCell>
                      <TableCell sx={{ wordBreak: 'break-all' }}>{edition.archive_id || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        ) : null}
        {probe.warning ? <Alert severity="warning" sx={{ mb: 2 }}>{probe.warning}</Alert> : null}
        {probe.options && probe.options.length ? (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 1.5 }}>
            {probe.options.map((option) => {
              const key = String(option.key || '').trim()
              if (!key) return null
              const choices = Array.isArray(option.choices) ? option.choices : []
              const current = probeOptions[key] || String(option.default || choices[0] || '')
              return (
                <Stack key={key} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary">{option.label || key}</Typography>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={current}
                    onChange={(_, value) => {
                      if (value) setProbeOptions((prev) => ({ ...prev, [key]: String(value) }))
                    }}
                  >
                    {choices.map((choice) => (
                      <ToggleButton key={choice} value={choice}>{choice}</ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </Stack>
              )
            })}
          </Stack>
        ) : null}
        {probe.borrowable ? (
          <Alert severity="info" sx={{ mb: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
              <Typography variant="body2" sx={{ flex: 1 }}>
                Borrowable item — select the Borrow row below to borrow via Archive.org, or read it online.
              </Typography>
              {probe.read_url ? (
                <Button
                  size="small"
                  variant="outlined"
                  component="a"
                  href={probe.read_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Read online
                </Button>
              ) : null}
              {probe.borrow_url && probe.borrow_url !== probe.read_url ? (
                <Button
                  size="small"
                  variant="outlined"
                  component="a"
                  href={probe.borrow_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Archive borrow page
                </Button>
              ) : null}
            </Stack>
          </Alert>
        ) : null}
        {probe.duplicate_check?.duplicate ? (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {probe.duplicate_check.summary || `Already in storage (${probe.duplicate_check.count || 0}).`}
            </Typography>
            {(probe.duplicate_check.matches || []).slice(0, 8).map((match, index) => (
              <Typography
                key={`${match.store || 'store'}-${match.hash || index}`}
                variant="caption"
                sx={{ display: 'block', wordBreak: 'break-all' }}
              >
                {match.title || '(untitled)'} — {match.plugin || match.store || match.instance || 'storage'}
                {match.ext ? ` .${match.ext}` : ''}
                {match.hash ? ` (${match.hash})` : ''}
              </Typography>
            ))}
          </Alert>
        ) : null}
        {probeFormats.length ? (
          <>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mb: 1.5, alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={probeFilter}
                onChange={(_, value) => { if (value) setProbeFilter(value) }}
              >
                <ToggleButton value="all">All</ToggleButton>
                {probeKindOptions.map((kind) => (
                  <ToggleButton key={kind} value={kind}>
                    {kind === 'muxed' ? 'Video + audio' : kind === 'audio' ? 'Audio only' : kind === 'file' ? 'Files' : kindLabel(kind).replace(' / ', ' / ')}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              {multiSelect ? null : (
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={!bestVideoFormat}
                  onClick={() => { if (bestVideoFormat) setProbeFormat(bestVideoFormat.id) }}
                >
                  Best video
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={!bestAudioFormat}
                  onClick={() => { if (bestAudioFormat) setProbeFormat(bestAudioFormat.id) }}
                >
                  Best audio
                </Button>
              </Stack>
              )}
            </Stack>
            <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      {multiSelect ? (
                        <Checkbox
                          size="small"
                          checked={allVisibleSelected}
                          indeterminate={visibleSelectedCount > 0 && !allVisibleSelected}
                          disabled={!visibleDownloadableIds.length}
                          onChange={() => {
                            if (allVisibleSelected) {
                              const visible = new Set(visibleDownloadableIds)
                              setProbeSelectedIds((prev) => prev.filter((id) => !visible.has(id)))
                            } else {
                              setProbeSelectedIds((prev) => Array.from(new Set([...prev, ...visibleDownloadableIds])))
                            }
                            if (specialRowSelected) setProbeFormat('')
                          }}
                          inputProps={{ 'aria-label': allVisibleSelected ? 'Clear selection' : 'Select all visible rows' }}
                          title={allVisibleSelected ? 'Clear' : 'Select all'}
                        />
                      ) : null}
                    </TableCell>
                    {fileListMode ? (
                      <>
                        <TableCell>File</TableCell>
                        <TableCell>Format</TableCell>
                        <TableCell>Ext</TableCell>
                        <TableCell>Size</TableCell>
                        <TableCell>Source</TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell>Format</TableCell>
                        <TableCell>Type</TableCell>
                        <TableCell>Ext</TableCell>
                        <TableCell>Resolution</TableCell>
                        <TableCell>Size</TableCell>
                        <TableCell>Video</TableCell>
                        <TableCell>Audio</TableCell>
                      </>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredProbeFormats.map((row) => {
                    const special = isSpecialProbeRow(row)
                    const checkboxRow = multiSelect && !special
                    const selectable = !checkboxRow || isDownloadableProbeRow(row)
                    const selected = checkboxRow ? selectedIdSet.has(row.id) : probeFormat === row.id
                    const activateRow = () => {
                      if (checkboxRow) {
                        if (!selectable) return
                        toggleProbeSelected(row.id)
                        if (specialRowSelected) setProbeFormat('')
                        return
                      }
                      setProbeFormat(row.id)
                    }
                    return (
                      <TableRow
                        key={row.id}
                        hover
                        selected={selected}
                        onClick={() => { if (hasActiveTextSelection()) return; activateRow() }}
                        sx={{
                          cursor: 'pointer',
                          '&.Mui-selected': { bgcolor: selectedRowBg },
                          '&.Mui-selected:hover': { bgcolor: selectedRowHoverBg },
                        }}
                      >
                        <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()}>
                          {checkboxRow ? (
                            <Checkbox
                              size="small"
                              checked={selected}
                              disabled={!selectable}
                              onChange={() => activateRow()}
                              inputProps={{ 'aria-label': `Select ${row.label || row.id}` }}
                            />
                          ) : (
                            <Radio
                              size="small"
                              checked={selected}
                              onChange={() => activateRow()}
                            />
                          )}
                        </TableCell>
                        {fileListMode ? (
                          <>
                            <TableCell sx={{ wordBreak: 'break-all' }}>{row.label || row.id}</TableCell>
                            <TableCell>{row.format || row.type_label || kindLabel(row.kind)}</TableCell>
                            <TableCell>{row.ext || '—'}</TableCell>
                            <TableCell>{row.id === '__borrow__' ? '—' : formatProbeSize(row)}</TableCell>
                            <TableCell>{row.source}</TableCell>
                          </>
                        ) : (
                          <>
                            <TableCell>{row.label || row.id}</TableCell>
                            <TableCell>{kindLabel(row.kind)}</TableCell>
                            <TableCell>{row.ext}</TableCell>
                            <TableCell>{row.resolution}</TableCell>
                            <TableCell>{formatProbeSize(row)}</TableCell>
                            <TableCell>{row.vcodec}</TableCell>
                            <TableCell>{row.acodec}</TableCell>
                          </>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {!filteredProbeFormats.length ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                No formats match this filter.
              </Typography>
            ) : null}
            {probe.playlist ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                Choose a format here. Download the videos from the result table below.
              </Typography>
            ) : (
            <Paper variant="outlined" sx={{ mt: 2, p: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>{showMultiActions ? 'Download files' : 'Download selected format'}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                {showMultiActions
                  ? `${selectedDownloadCount} selected. Download selected fetches the checked rows; Download all fetches the ${visibleDownloadableRows.length} downloadable row${visibleDownloadableRows.length === 1 ? '' : 's'} currently shown${probeFilter !== 'all' ? ' by this filter' : ''}.`
                  : selectedProbeFormat
                  ? selectedProbeFormat.id === '__borrow__'
                    ? 'Selected: Borrow & download via Archive.org — requires configured Archive.org credentials.'
                    : `Selected format ${selectedProbeFormat.label || selectedProbeFormat.id} — ${selectedProbeFormat.format || kindLabel(selectedProbeFormat.kind)} (${selectedProbeFormat.ext || 'file'}${selectedProbeFormat.resolution && selectedProbeFormat.resolution !== selectedProbeFormat.format ? `, ${selectedProbeFormat.resolution}` : ''}${selectedProbeFormat.size ? `, ${formatProbeSize(selectedProbeFormat)}` : ''})`
                  : 'Select a format row above, then choose where to store it.'}
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField select size="small" label="Plugin" value={probePlugin} onChange={(event) => handleProbePluginChange(event.target.value)} sx={{ minWidth: 200 }}>
                  <MenuItem value="">Choose plugin…</MenuItem>
                  {storePlugins.map((item) => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}
                </TextField>
                {probeInstances.length ? (
                  <TextField select size="small" label="Instance" value={probeInstance} onChange={(event) => setProbeInstance(event.target.value)} sx={{ minWidth: 180 }}>
                    <MenuItem value="">Choose instance…</MenuItem>
                    {probeInstances.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                  </TextField>
                ) : null}
                {showMultiActions ? (
                  <>
                    <Button
                      variant="contained"
                      disabled={
                        !online
                        || busy === 'run'
                        || probeTargetsLoading
                        || selectedDownloadCount === 0
                        || !probePlugin
                        || (probeInstances.length > 0 && !probeInstance.trim())
                        || Boolean(missingRequiredTargetField)
                      }
                      onClick={() => void runProbeMultiDownload('selected')}
                    >
                      {busy === 'run' ? 'Running…' : `Download selected (${selectedDownloadCount})`}
                    </Button>
                    <Button
                      variant="outlined"
                      disabled={
                        !online
                        || busy === 'run'
                        || probeTargetsLoading
                        || visibleDownloadableRows.length === 0
                        || !probePlugin
                        || (probeInstances.length > 0 && !probeInstance.trim())
                        || Boolean(missingRequiredTargetField)
                      }
                      onClick={() => void runProbeMultiDownload('all')}
                    >
                      {busy === 'run' ? 'Running…' : `Download all (${visibleDownloadableRows.length})`}
                    </Button>
                  </>
                ) : (
                <Button
                  variant="contained"
                  disabled={
                    !online
                    || busy === 'run'
                    || probeTargetsLoading
                    || !probeFormat
                    || !probePlugin
                    || (probeInstances.length > 0 && !probeInstance.trim())
                    || Boolean(missingRequiredTargetField)
                  }
                  onClick={() => void runProbeDownload()}
                >
                  {busy === 'run'
                    ? 'Running…'
                    : probeFormat === '__borrow__'
                      ? 'Borrow & download'
                      : probeFormat === '__screenshot__'
                        ? 'Capture screenshot'
                        : 'Download'}
                </Button>
                )}
              </Stack>
              {probeTargetsLoading && !probeTargetFields.length ? (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25 }}>
                  Loading destination options…
                </Typography>
              ) : null}
              {probeTargetFields.length ? (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
                  {probeTargetFields.map((field) => {
                    const label = `${field.label || field.key}${field.required ? ' *' : ''}`
                    const value = probeTargetValues[field.key] || ''
                    const update = (next: string) => setProbeTargetValues((prev) => ({ ...prev, [field.key]: next }))
                    if (field.choices?.length) {
                      return (
                        <Autocomplete
                          key={field.key}
                          freeSolo
                          options={field.choices}
                          value={value}
                          inputValue={value}
                          onChange={(_, next) => update(String(next || ''))}
                          onInputChange={(_, next) => update(next)}
                          renderInput={(params) => (
                            <TextField
                              {...params}
                              size="small"
                              label={label}
                              placeholder={field.placeholder || ''}
                              helperText={field.help || undefined}
                              required={field.required}
                            />
                          )}
                        />
                      )
                    }
                    return (
                      <TextField
                        key={field.key}
                        size="small"
                        label={label}
                        placeholder={field.placeholder || ''}
                        value={value}
                        onChange={(event) => update(event.target.value)}
                        helperText={field.help || undefined}
                        required={field.required}
                      />
                    )
                  })}
                </Box>
              ) : null}
              {missingRequiredTargetField ? (
                <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 1 }}>
                  {missingRequiredTargetField.label || missingRequiredTargetField.key} is required for this destination.
                </Typography>
              ) : null}
              {probeTagsAllowed ? (
                <TextField
                  size="small"
                  label="Tags (optional)"
                  placeholder="type:video, tag…"
                  value={probeTags}
                  onChange={(event) => setProbeTags(event.target.value)}
                  helperText="Comma-separated tags applied after adding."
                  fullWidth
                  sx={{ mt: 1.5 }}
                />
              ) : null}
            </Paper>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
