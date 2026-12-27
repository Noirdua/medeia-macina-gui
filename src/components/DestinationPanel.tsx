import { memo } from 'react'
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import type { PluginInfo, UploadTargetField } from '../types'

type Props = {
  anyNeedsDestination: boolean
  selectedIndices: number[]
  toggleRow: (index: number) => void
  clearSelection: () => void
  storePlugins: PluginInfo[]
  pipePlugin: string
  handlePipePluginChange: (name: string) => void
  pipeInstances: string[]
  pipeInstance: string
  setPipeInstance: React.Dispatch<React.SetStateAction<string>>
  busy: string
  runPipe: () => void | Promise<void>
  pipeTagsAllowed: boolean
  pipeTags: string
  setPipeTags: React.Dispatch<React.SetStateAction<string>>
  pipeTargetFields: UploadTargetField[]
  pipeTargetValues: Record<string, string>
  setPipeTargetValues: React.Dispatch<React.SetStateAction<Record<string, string>>>
  pipeTargetsLoading: boolean
  formatHint?: string
}

const MAX_SELECTION_CHIPS = 24

function DestinationPanel({
  anyNeedsDestination,
  selectedIndices,
  toggleRow,
  clearSelection,
  storePlugins,
  pipePlugin,
  handlePipePluginChange,
  pipeInstances,
  pipeInstance,
  setPipeInstance,
  busy,
  runPipe,
  pipeTagsAllowed,
  pipeTags,
  setPipeTags,
  pipeTargetFields,
  pipeTargetValues,
  setPipeTargetValues,
  pipeTargetsLoading,
  formatHint = '',
}: Props) {
  const missingRequiredTarget = pipeTargetFields.find(
    (field) => field.required && !String(pipeTargetValues[field.key] || '').trim(),
  )
  return (
      <Paper variant="outlined" sx={{ mb: 1.5, p: 2, borderColor: 'primary.main' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle2">
              {anyNeedsDestination
                ? `Download ${selectedIndices.length} selected row${selectedIndices.length === 1 ? '' : 's'} to`
                : `Copy / add ${selectedIndices.length} selected row${selectedIndices.length === 1 ? '' : 's'} to instance`}
            </Typography>
            {selectedIndices.slice(0, MAX_SELECTION_CHIPS).map((rowIndex) => (

              <Chip

                key={rowIndex}

                size="small"

                color="primary"

                label={`@${rowIndex}`}

                onDelete={() => toggleRow(rowIndex)}

              />

            ))}

            {selectedIndices.length > MAX_SELECTION_CHIPS ? (

              <Chip

                size="small"

                variant="outlined"

                label={`+${selectedIndices.length - MAX_SELECTION_CHIPS} more`}

              />

            ) : null}
          </Stack>
          <Button size="small" onClick={clearSelection}>Clear selection</Button>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          {anyNeedsDestination
            ? `Choose where the downloaded files should go.${formatHint ? ` Format: ${formatHint}.` : ''} The provider download is added to that destination.`
            : 'Choose a destination plugin and instance. The selected files are copied from their current storage into that destination.'}
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField select size="small" label="Plugin" value={pipePlugin} onChange={(event) => handlePipePluginChange(event.target.value)} sx={{ minWidth: 200 }}>
            <MenuItem value="">Choose plugin…</MenuItem>
            {storePlugins.map((item) => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}
          </TextField>
          {pipeInstances.length ? (
            <TextField select size="small" label="Instance" value={pipeInstance} onChange={(event) => setPipeInstance(event.target.value)} sx={{ minWidth: 180 }}>
              <MenuItem value="">Choose instance…</MenuItem>
              {pipeInstances.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
            </TextField>
          ) : null}
          <Button
            variant="contained"
            disabled={
              busy === 'run'
              || !pipePlugin
              || pipeTargetsLoading
              || (pipeInstances.length > 0 && !pipeInstance.trim())
              || Boolean(missingRequiredTarget)
            }
            onClick={() => void runPipe()}
          >
            {busy === 'run' ? 'Running…' : anyNeedsDestination ? 'Download' : (pipeInstance ? 'Add to instance' : 'Add to store')}
          </Button>
        </Stack>
        {pipeTargetsLoading && !pipeTargetFields.length ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25 }}>
            Loading destination options…
          </Typography>
        ) : null}
        {pipeTargetFields.length ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
            {pipeTargetFields.map((field) => {
              const label = `${field.label || field.key}${field.required ? ' *' : ''}`
              const value = pipeTargetValues[field.key] || ''
              const update = (next: string) => setPipeTargetValues((prev) => ({ ...prev, [field.key]: next }))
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
        {missingRequiredTarget ? (
          <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 1 }}>
            {missingRequiredTarget.label || missingRequiredTarget.key} is required for {pipePlugin}{pipeInstance ? ` / ${pipeInstance}` : ''}.
          </Typography>
        ) : null}
        {pipeTagsAllowed ? (
          <TextField
            size="small"
            label="Tags (optional)"
            placeholder="type:book, author:…"
            value={pipeTags}
            onChange={(event) => setPipeTags(event.target.value)}
                helperText="Comma-separated tags applied to each selected item after adding. Quote values containing commas."
            fullWidth
            sx={{ mt: 1.5 }}
          />
        ) : null}
      </Paper>
  )
}

export default memo(DestinationPanel)
