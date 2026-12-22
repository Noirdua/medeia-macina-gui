import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import {
  AddCircleOutline as AddCircleOutlineIcon,
  Search as SearchIcon,
  Tune as TuneIcon,
} from '@mui/icons-material'
import WorkbenchScopeSelector from './WorkbenchScopeSelector'
import type { PluginInfo, QueryField, UploadTargetField } from '../types'

type Props = {
  action: string
  query: string
  setQuery: React.Dispatch<React.SetStateAction<string>>
  url: string
  setUrl: React.Dispatch<React.SetStateAction<string>>
  uploadPath: string
  pickingPath: boolean
  pickUploadPath: (kind: 'file' | 'folder') => void | Promise<void>
  online: boolean
  busy: string
  stagingUpload: boolean
  plugins: PluginInfo[]
  plugin: string
  instance: string
  querySpecials: Record<string, string>
  setQuerySpecials: React.Dispatch<React.SetStateAction<Record<string, string>>>
  specialFields: QueryField[]
  selectedPlugin: PluginInfo | null
  urlIntent: string
  composedSearchQuery: () => string
  runCommand: () => void | Promise<void>
  runProbe: (value?: string) => void | Promise<void>
  stageUpload: () => void | Promise<void>
  uploadTargetFields: UploadTargetField[]
  uploadTargetValues: Record<string, string>
  setUploadTargetValues: React.Dispatch<React.SetStateAction<Record<string, string>>>
  uploadTargetsLoading: boolean
  chooseScope: (plugin: string, instance?: string) => void
  onDetectUrlProbe: (value: string) => void
}

export default function WorkbenchCard({
  action,
  query,
  setQuery,
  url,
  setUrl,
  uploadPath,
  pickingPath,
  pickUploadPath,
  online,
  busy,
  stagingUpload,
  plugins,
  plugin,
  instance,
  querySpecials,
  setQuerySpecials,
  specialFields,
  selectedPlugin,
  urlIntent,
  composedSearchQuery,
  runCommand,
  runProbe,
  stageUpload,
  uploadTargetFields,
  uploadTargetValues,
  setUploadTargetValues,
  uploadTargetsLoading,
  chooseScope,
  onDetectUrlProbe,
}: Props) {
  return (
    <Card sx={{ mb: 1.5 }}>
      <CardContent sx={{ p: { xs: 1.5, md: 1.75 }, '&:last-child': { pb: { xs: 1.5, md: 1.75 } } }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1}
          sx={{ alignItems: { xs: 'stretch', md: 'center' } }}
        >
          {action === 'search' ? (
            <TextField
              size="small"
              label="Query"
              placeholder="Search terms…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter' && composedSearchQuery()) void runCommand() }}
              sx={{ flex: 1, minWidth: 0 }}
              autoFocus
            />
          ) : action === 'add' ? (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ flex: 1, minWidth: 0 }}>
              <TextField
                size="small"
                label="Selected file or folder"
                placeholder="Choose a file or folder…"
                value={uploadPath}
                onClick={() => { if (!pickingPath) void pickUploadPath('file') }}
                InputProps={{ readOnly: true, sx: { cursor: 'pointer' } }}
                sx={{ flex: 1, minWidth: 0 }}
              />
              <Button
                variant="outlined"
                onClick={() => void pickUploadPath('file')}
                disabled={!online || pickingPath}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                {pickingPath ? 'Selecting…' : 'File…'}
              </Button>
              <Button
                variant="outlined"
                onClick={() => void pickUploadPath('folder')}
                disabled={!online || pickingPath}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                Folder…
              </Button>
            </Stack>
          ) : (
            <TextField
              size="small"
              label="URL"
              placeholder="https://…"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || !url.trim()) return
                if (action === 'probe') void runProbe()
                else void runCommand()
              }}
              sx={{ flex: 1, minWidth: 0 }}
            />
          )}
          {action !== 'probe' ? (
            <WorkbenchScopeSelector
              plugins={plugins}
              action={action}
              plugin={plugin}
              instance={instance}
              allFilesEnabled={querySpecials.all === 'true'}
              onChoose={chooseScope}
              onToggleAllFiles={() => setQuerySpecials((prev) => ({
                ...prev,
                all: prev.all === 'true' ? '' : 'true',
              }))}
            />
          ) : null}
          <Button
            variant="contained"
            startIcon={
              busy === 'search' && action === 'search'
                ? <CircularProgress size={16} color="inherit" />
                : action === 'search'
                  ? <SearchIcon />
                  : action === 'probe'
                    ? <TuneIcon />
                    : <AddCircleOutlineIcon />
            }
            onClick={() => {
              if (action === 'probe') void runProbe()
              else if (action === 'add') void stageUpload()
              else void runCommand()
            }}
            disabled={
              !online
              || busy === 'run'
              || busy === 'search'
              || busy === 'probe'
              || stagingUpload
              || (action === 'add' && (uploadTargetsLoading || uploadTargetFields.some((field) => field.required && !(uploadTargetValues[field.key] || '').trim())))
              || (action === 'search'
                ? !composedSearchQuery()
                : action === 'probe'
                  ? !url.trim()
                  : action === 'add'
                    ? !uploadPath.trim()
                    : true)
            }
            sx={{ minHeight: 40, minWidth: 110, whiteSpace: 'nowrap', flexShrink: 0, alignSelf: { xs: 'stretch', md: 'center' } }}
          >
            {action === 'probe'
              ? (busy === 'probe' ? 'Probing…' : 'Probe')
              : action === 'add'
                ? (stagingUpload ? 'Staging…' : 'Stage')
                : (busy === 'search' ? 'Searching…' : busy === 'run' ? 'Running…' : 'Search')}
          </Button>
        </Stack>

        {action === 'add' && (uploadTargetFields.length || uploadTargetsLoading) ? (
          <Paper variant="outlined" sx={{ mt: 1, p: 1.25 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              Upload destination{selectedPlugin?.label || selectedPlugin?.name ? ` — ${selectedPlugin?.label || selectedPlugin?.name}` : ''}{instance ? ` / ${instance}` : ''}
            </Typography>
            {uploadTargetsLoading && !uploadTargetFields.length ? (
              <Typography variant="body2" color="text.secondary">Loading destination fields…</Typography>
            ) : (
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                {uploadTargetFields.map((field) => {
                  const label = `${field.label || field.key}${field.required ? ' *' : ''}`
                  const value = uploadTargetValues[field.key] || ''
                  const update = (next: string) => setUploadTargetValues((prev) => ({ ...prev, [field.key]: next }))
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
            )}
          </Paper>
        ) : null}

        {action === 'search' && /^https?:\/\//i.test(query.trim()) ? (
          <Alert
            severity="info"
            sx={{ mt: 1.5, py: 0.5 }}
            action={(
              <Button size="small" onClick={() => onDetectUrlProbe(query.trim())}>
                Probe
              </Button>
            )}
          >
            URL detected — probe it for formats, then choose a download option in the probe result.
          </Alert>
        ) : action === 'probe' && urlIntent ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            {urlIntent}
          </Typography>
        ) : null}

        {action === 'search' && specialFields.length ? (
          <Paper variant="outlined" sx={{ mt: 1.5, p: 1.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              Special fields for {selectedPlugin?.name}
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr' }, gap: 1.5 }}>
              {specialFields.map((field) => {
                const value = querySpecials[field.key] || ''
                const label = field.key.charAt(0).toUpperCase() + field.key.slice(1)
                if (field.choices?.length) {
                  return (
                    <TextField
                      key={field.key}
                      select
                      size="small"
                      label={label}
                      value={value}
                      onChange={(event) => setQuerySpecials((prev) => ({ ...prev, [field.key]: event.target.value }))}
                    >
                      <MenuItem value="">(any)</MenuItem>
                      {field.choices.map((choice) => <MenuItem key={choice} value={choice}>{choice}</MenuItem>)}
                    </TextField>
                  )
                }
                return (
                  <TextField
                    key={field.key}
                    size="small"
                    label={label}
                    placeholder={`${field.key}:…`}
                    value={value}
                    onChange={(event) => setQuerySpecials((prev) => ({ ...prev, [field.key]: event.target.value }))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && composedSearchQuery()) void runCommand()
                    }}
                  />
                )
              })}
            </Box>
          </Paper>
        ) : null}

      </CardContent>
    </Card>
  )
}
