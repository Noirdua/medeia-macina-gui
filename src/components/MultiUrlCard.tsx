import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { PlayArrow as PlayArrowIcon } from '@mui/icons-material'
import { computeRowWindow } from '../lib/probeTableWindow'
import type { PluginInfo, UrlStageEntry, UrlStageResult } from '../types'

const MULTI_WINDOW_THRESHOLD = 60
const MULTI_VIEWPORT_HEIGHT = 320
const MULTI_HEADER_HEIGHT = 38
const MULTI_ROW_HEIGHT = 64
const MULTI_OVERSCAN = 8

type Props = {
  multiUrlValues: string[]
  multiUrls: string
  setMultiUrls: React.Dispatch<React.SetStateAction<string>>
  multiUrlStage: UrlStageResult | null
  setMultiUrlStage: React.Dispatch<React.SetStateAction<UrlStageResult | null>>
  multiUrlStagedSelected: Set<number>
  setMultiUrlStagedSelected: React.Dispatch<React.SetStateAction<Set<number>>>
  stageMultiUrls: () => void | Promise<void>
  multiUrlStaging: boolean
  online: boolean
  multiStagedSelectedCount: number
  multiStagedEntries: UrlStageEntry[]
  allMultiStagedSelected: boolean
  someMultiStagedSelected: boolean
  toggleMultiUrlStaged: (index: number) => void
  multiDuplicatePolicy: string
  setMultiDuplicatePolicy: React.Dispatch<React.SetStateAction<string>>
  multiMerge: boolean
  setMultiMerge: React.Dispatch<React.SetStateAction<boolean>>
  multiFormat: string
  setMultiFormat: React.Dispatch<React.SetStateAction<string>>
  multiOutputPath: string
  setMultiOutputPath: React.Dispatch<React.SetStateAction<string>>
  pickMultiOutput: () => void | Promise<void>
  multiPicking: boolean
  multiDelete: boolean
  setMultiDelete: React.Dispatch<React.SetStateAction<boolean>>
  plugins: PluginInfo[]
  multiPlugin: string
  multiPluginChange: (name: string) => void
  multiInstanceChoices: string[]
  multiInstance: string
  setMultiInstance: React.Dispatch<React.SetStateAction<string>>
  multiTagsAllowed: boolean
  multiTags: string
  setMultiTags: React.Dispatch<React.SetStateAction<string>>
  builtMultiCommand: () => string
  runMultiPipeline: () => void | Promise<void>
  busy: string
  setCommand: React.Dispatch<React.SetStateAction<string>>
}

function MultiUrlCard({
  multiUrlValues,
  multiUrls,
  setMultiUrls,
  multiUrlStage,
  setMultiUrlStage,
  multiUrlStagedSelected,
  setMultiUrlStagedSelected,
  stageMultiUrls,
  multiUrlStaging,
  online,
  multiStagedSelectedCount,
  multiStagedEntries,
  allMultiStagedSelected,
  someMultiStagedSelected,
  toggleMultiUrlStaged,
  multiDuplicatePolicy,
  setMultiDuplicatePolicy,
  multiMerge,
  setMultiMerge,
  multiFormat,
  setMultiFormat,
  multiOutputPath,
  setMultiOutputPath,
  pickMultiOutput,
  multiPicking,
  multiDelete,
  setMultiDelete,
  plugins,
  multiPlugin,
  multiPluginChange,
  multiInstanceChoices,
  multiInstance,
  setMultiInstance,
  multiTagsAllowed,
  multiTags,
  setMultiTags,
  builtMultiCommand,
  runMultiPipeline,
  busy,
  setCommand,
}: Props) {
  const stageScrollRef = useRef<HTMLDivElement | null>(null)
  const [stageScrollTop, setStageScrollTop] = useState(0)
  const shouldWindowStage = multiStagedEntries.length > MULTI_WINDOW_THRESHOLD

  useEffect(() => {
    setStageScrollTop(0)
    if (stageScrollRef.current) stageScrollRef.current.scrollTop = 0
  }, [multiStagedEntries])

  const handleStageScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (!shouldWindowStage) return
    setStageScrollTop(event.currentTarget.scrollTop)
  }, [shouldWindowStage])

  const stageWin = useMemo(() => (
    shouldWindowStage
      ? computeRowWindow({
        scrollTop: stageScrollTop,
        viewportHeight: MULTI_VIEWPORT_HEIGHT,
        rowHeight: MULTI_ROW_HEIGHT,
        rowCount: multiStagedEntries.length,
        overscan: MULTI_OVERSCAN,
        headerHeight: MULTI_HEADER_HEIGHT,
      })
      : { start: 0, end: multiStagedEntries.length, padTop: 0, padBottom: 0 }
  ), [shouldWindowStage, stageScrollTop, multiStagedEntries.length])

  const renderedStagedEntries = multiStagedEntries.slice(stageWin.start, stageWin.end)

  return (
    <Card sx={{ mb: 2 }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Multi-URL download & merge</Typography>
            <Typography variant="body2" color="text.secondary">
              Download multiple URLs in one pipeline, optionally merge them into a single file, and send the result to a plugin.
            </Typography>
          </Box>
          <Chip size="small" label={`${multiUrlValues.length} URL${multiUrlValues.length === 1 ? '' : 's'}`} />
        </Stack>
        <TextField
          multiline
          minRows={4}
          maxRows={10}
          label="URLs"
          placeholder={"https://example.com/part1.mp3\nhttps://example.com/part2.mp3"}
          value={multiUrls}
          onChange={(event) => {
            setMultiUrls(event.target.value)
            if (multiUrlStage) {
              setMultiUrlStage(null)
              setMultiUrlStagedSelected(new Set())
            }
          }}
          helperText="One URL per line or comma-separated. Runs as a single pipeline job."
          fullWidth
          sx={{ mt: 1.5 }}
        />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.25, alignItems: { sm: 'center' } }}>
          <Button
            variant="outlined"
            onClick={() => void stageMultiUrls()}
            disabled={!online || multiUrlStaging || multiUrlValues.length === 0}
          >
            {multiUrlStaging ? 'Checking URLs…' : 'Stage URLs (check + duplicates)'}
          </Button>
          <Typography variant="caption" color="text.secondary">
            Detects the tool for each URL and shows existing store matches with hashes before running.
          </Typography>
        </Stack>
        {multiUrlStage ? (
          <Box sx={{ mt: 1.5 }}>
            <Stack direction="row" spacing={1} sx={{ mb: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle2">
                Staged URLs ({multiStagedSelectedCount}/{multiStagedEntries.length} selected)
              </Typography>
              <Chip
                size="small"
                color={multiUrlStage.duplicate_count ? 'warning' : 'success'}
                variant={multiUrlStage.duplicate_count ? 'filled' : 'outlined'}
                label={multiUrlStage.duplicate_checked
                  ? (multiUrlStage.duplicate_count
                    ? `${multiUrlStage.duplicate_count} duplicate URL(s)`
                    : 'No duplicates found')
                  : 'Duplicate check unavailable'}
              />
              <Button size="small" onClick={() => { setMultiUrlStage(null); setMultiUrlStagedSelected(new Set()) }}>
                Clear staging
              </Button>
            </Stack>
            <Paper ref={stageScrollRef} onScroll={handleStageScroll} variant="outlined" sx={{ maxHeight: 320, overflow: 'auto' }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={allMultiStagedSelected}
                        indeterminate={someMultiStagedSelected}
                        disabled={!multiStagedEntries.length}
                        onChange={() => {
                          if (allMultiStagedSelected) setMultiUrlStagedSelected(new Set())
                          else setMultiUrlStagedSelected(new Set(multiStagedEntries.map((entry) => Number(entry.index))))
                        }}
                      />
                    </TableCell>
                    <TableCell>URL</TableCell>
                    <TableCell>Tool</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Duplicate hash / matches</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {stageWin.padTop > 0 ? (
                    <TableRow aria-hidden="true" sx={{ height: stageWin.padTop }}>
                      <TableCell colSpan={5} sx={{ p: 0, border: 0 }} />
                    </TableRow>
                  ) : null}
                  {renderedStagedEntries.map((entry) => {
                    const index = Number(entry.index)
                    const matches = entry.matches || []
                    return (
                      <TableRow key={`${index}-${entry.url}`} hover selected={multiUrlStagedSelected.has(index)}>
                        <TableCell padding="checkbox">
                          <Checkbox
                            size="small"
                            checked={multiUrlStagedSelected.has(index)}
                            onChange={() => toggleMultiUrlStaged(index)}
                          />
                        </TableCell>
                        <TableCell sx={{ minWidth: 260 }}>
                          {entry.label ? (
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{entry.label}</Typography>
                          ) : null}
                          <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all', display: 'block' }}>
                            {entry.url}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {entry.tool || '—'}
                          {entry.ext ? ` (${entry.ext})` : ''}
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                            {entry.duplicate ? (
                              <Chip size="small" color="warning" label={`Duplicate (${matches.length})`} />
                            ) : (
                              <Chip
                                size="small"
                                color="success"
                                variant="outlined"
                                label={entry.duplicate_checked ? 'No matches' : 'Not checked'}
                              />
                            )}
                            {entry.available === false ? (
                              <Chip
                                size="small"
                                color="error"
                                label={entry.status_code ? `Unavailable (HTTP ${entry.status_code})` : 'Unavailable'}
                              />
                            ) : entry.available === true ? (
                              <Chip size="small" color="success" variant="outlined" label="Reachable" />
                            ) : null}
                          </Stack>
                          {entry.available === false && entry.check_error ? (
                            <Typography variant="caption" color="error.main" sx={{ display: 'block', mt: 0.25 }}>
                              {entry.check_error}
                            </Typography>
                          ) : null}
                        </TableCell>
                        <TableCell sx={{ minWidth: 220 }}>
                          {matches.length ? matches.map((match, matchIndex) => (
                            <Box key={`${index}-match-${matchIndex}`} sx={{ mb: matchIndex === matches.length - 1 ? 0 : 0.75 }}>
                              <Typography variant="caption" sx={{ display: 'block' }}>
                                {match.title || '(untitled)'} — {match.plugin || match.store || match.instance || 'storage'}
                                {match.ext ? ` .${match.ext}` : ''}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                                {match.hash || '—'}
                              </Typography>
                            </Box>
                          )) : (
                            <Typography variant="caption" color="text.secondary">
                              {entry.duplicate_checked ? 'No matches' : 'Duplicate check unavailable'}
                            </Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  {stageWin.padBottom > 0 ? (
                    <TableRow aria-hidden="true" sx={{ height: stageWin.padBottom }}>
                      <TableCell colSpan={5} sx={{ p: 0, border: 0 }} />
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        ) : null}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5, alignItems: { sm: 'center' } }}>
          <TextField
            select
            size="small"
            label="If URL already in store"
            value={multiDuplicatePolicy}
            onChange={(event) => setMultiDuplicatePolicy(event.target.value)}
            sx={{ minWidth: 230 }}
          >
            <MenuItem value="ignore">Download anyway (needed for merge)</MenuItem>
            <MenuItem value="skip">Skip duplicate URLs</MenuItem>
            <MenuItem value="cancel">Cancel pipeline</MenuItem>
          </TextField>
          <Typography variant="caption" color="text.secondary">
            Merge pipelines need local copies even when the source URL already exists in a store.
          </Typography>
        </Stack>
        <Paper variant="outlined" sx={{ p: 1.5, mt: 1.5 }}>
          <FormControlLabel
            control={<Checkbox size="small" checked={multiMerge} onChange={(event) => setMultiMerge(event.target.checked)} />}
            label="Merge downloaded files into one file"
          />
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' }, mt: 0.75 }}>
            <TextField
              select
              size="small"
              label="Output format"
              value={multiFormat}
              onChange={(event) => setMultiFormat(event.target.value)}
              disabled={!multiMerge}
              sx={{ minWidth: 150 }}
            >
              {['auto', 'mka', 'm4b', 'm4a', 'mp3', 'aac', 'opus', 'mp4', 'mkv', 'pdf', 'txt'].map((fmt) => (
                <MenuItem key={fmt} value={fmt}>{fmt}</MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="Output file (optional)"
              placeholder="Leave blank for automatic name"
              value={multiOutputPath}
              onChange={(event) => setMultiOutputPath(event.target.value)}
              disabled={!multiMerge}
              sx={{ flex: 1, minWidth: 220 }}
            />
            <Button
              variant="outlined"
              onClick={() => void pickMultiOutput()}
              disabled={!multiMerge || multiPicking}
              sx={{ whiteSpace: 'nowrap' }}
            >
              {multiPicking ? 'Selecting…' : 'Choose file…'}
            </Button>
            <FormControlLabel
              control={<Checkbox size="small" checked={multiDelete} onChange={(event) => setMultiDelete(event.target.checked)} disabled={!multiMerge} />}
              label="Delete source files after merge"
            />
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 1.5, mt: 1.5 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' } }}>
            <TextField
              select
              size="small"
              label="Upload to plugin"
              value={multiPlugin}
              onChange={(event) => multiPluginChange(event.target.value)}
              sx={{ minWidth: 210 }}
            >
              <MenuItem value="">(none — keep files only)</MenuItem>
              {plugins.map((item) => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}
            </TextField>
            {multiInstanceChoices.length ? (
              <TextField
                select
                size="small"
                label="Instance"
                value={multiInstance}
                onChange={(event) => setMultiInstance(event.target.value)}
                sx={{ minWidth: 160 }}
              >
                {multiInstanceChoices.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
              </TextField>
            ) : null}
            {multiPlugin && multiTagsAllowed ? (
              <TextField
                size="small"
                label="Tags (optional)"
                placeholder="type:audiobook, merged…"
                value={multiTags}
                onChange={(event) => setMultiTags(event.target.value)}
                helperText="Comma-separated tags applied to the final uploaded file; quote values containing commas."
                sx={{ flex: 1, minWidth: 220 }}
              />
            ) : null}
          </Stack>
        </Paper>
        {builtMultiCommand() ? (
          <Box component="pre" sx={{ mt: 1.5, mb: 0, p: 1.5, borderRadius: 1, bgcolor: 'action.hover', fontSize: 12, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
            {builtMultiCommand()}
          </Box>
        ) : null}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
          <Button
            variant="contained"
            startIcon={<PlayArrowIcon />}
            onClick={() => void runMultiPipeline()}
            disabled={!online || busy === 'run' || !builtMultiCommand()}
          >
            {busy === 'run' ? 'Running…' : 'Run pipeline'}
          </Button>
          <Button
            variant="outlined"
            onClick={() => setCommand(builtMultiCommand())}
            disabled={!builtMultiCommand()}
          >
            Send to pipeline console
          </Button>
          <Button
            variant="text"
            onClick={() => {
              setMultiUrls('')
              setMultiOutputPath('')
              setMultiDelete(false)
              setMultiFormat('auto')
              setMultiMerge(true)
              setMultiTags('')
              setMultiDuplicatePolicy('ignore')
              setMultiUrlStage(null)
              setMultiUrlStagedSelected(new Set())
            }}
          >
            Clear
          </Button>
        </Stack>
      </CardContent>
    </Card>
  )
}

export default memo(MultiUrlCard)
