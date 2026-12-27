import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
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
import { formatBytes } from '../lib/api'
import { computeRowWindow } from '../lib/probeTableWindow'

const UPLOAD_WINDOW_THRESHOLD = 60
const UPLOAD_VIEWPORT_HEIGHT = 380
const UPLOAD_HEADER_HEIGHT = 38
const UPLOAD_ROW_HEIGHT = 52
const UPLOAD_OVERSCAN = 8
import type { UploadStageFile, UploadStageResult } from '../types'

type Props = {
  uploadStage: UploadStageResult
  stagedFiles: UploadStageFile[]
  stagedSelectable: UploadStageFile[]
  stagedSelected: Set<number>
  setStagedSelected: React.Dispatch<React.SetStateAction<Set<number>>>
  stagedSelectedCount: number
  allStagedSelected: boolean
  someStagedSelected: boolean
  uploadPath: string
  plugin: string
  defaultStore?: string
  instance: string
  uploadTagsAllowed: boolean
  uploadTags: string
  setUploadTags: React.Dispatch<React.SetStateAction<string>>
  online: boolean
  uploadingSelected: boolean
  uploadSelected: () => void | Promise<void>
  toggleStaged: (index: number) => void
  onClear: () => void
}

function UploadStagingCard({
  uploadStage,
  stagedFiles,
  stagedSelectable,
  stagedSelected,
  setStagedSelected,
  stagedSelectedCount,
  allStagedSelected,
  someStagedSelected,
  uploadPath,
  plugin,
  defaultStore = 'hydrusnetwork',
  instance,
  uploadTagsAllowed,
  uploadTags,
  setUploadTags,
  online,
  uploadingSelected,
  uploadSelected,
  toggleStaged,
  onClear,
}: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const shouldWindow = stagedFiles.length > UPLOAD_WINDOW_THRESHOLD

  useEffect(() => {
    setScrollTop(0)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [stagedFiles])

  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (!shouldWindow) return
    setScrollTop(event.currentTarget.scrollTop)
  }, [shouldWindow])

  const win = useMemo(() => (
    shouldWindow
      ? computeRowWindow({
        scrollTop,
        viewportHeight: UPLOAD_VIEWPORT_HEIGHT,
        rowHeight: UPLOAD_ROW_HEIGHT,
        rowCount: stagedFiles.length,
        overscan: UPLOAD_OVERSCAN,
        headerHeight: UPLOAD_HEADER_HEIGHT,
      })
      : { start: 0, end: stagedFiles.length, padTop: 0, padBottom: 0 }
  ), [shouldWindow, scrollTop, stagedFiles.length])

  const renderedFiles = stagedFiles.slice(win.start, win.end)

  return (
    <Card sx={{ mb: 2 }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Upload staging</Typography>
            <Typography variant="body2" color="text.secondary">
              {uploadStage.count || stagedFiles.length} file(s) from {uploadStage.path || uploadPath}
              {' '}→ {uploadStage.plugin || plugin || defaultStore}{uploadStage.instance ? ` / ${uploadStage.instance}` : ''}
            </Typography>
            {uploadStage.skipped_unsupported ? (
              <Typography variant="caption" color="text.secondary">
                {uploadStage.skipped_unsupported} unsupported file(s) skipped.
              </Typography>
            ) : null}
            {uploadStage.truncated ? (
              <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>
                Folder had more than 1000 files; only the first 1000 are listed.
              </Typography>
            ) : null}
          </Box>
                <Button size="small" onClick={onClear}>Clear</Button>
        </Stack>
        <Typography variant="caption" color={uploadStage.duplicate_count ? 'warning.main' : 'text.secondary'} sx={{ display: 'block', mb: 1.25 }}>
          {uploadStage.duplicate_checked
            ? (uploadStage.duplicate_count
              ? `${uploadStage.duplicate_count} duplicate file(s) detected and unchecked by default.`
              : 'No duplicate hashes found in the destination or selection.')
            : 'Duplicate check is unavailable for this destination.'}
        </Typography>
        <Paper ref={scrollRef} onScroll={handleScroll} variant="outlined" sx={{ maxHeight: 380, overflow: 'auto' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={allStagedSelected}
                    indeterminate={someStagedSelected}
                    disabled={!stagedSelectable.length}
                    onChange={() => {
                      if (allStagedSelected) setStagedSelected(new Set())
                      else setStagedSelected(new Set(stagedSelectable.map((item) => Number(item.index))))
                    }}
                  />
                </TableCell>
                <TableCell>File</TableCell>
                <TableCell>Hash</TableCell>
                <TableCell>Size</TableCell>
                <TableCell>Ext</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {win.padTop > 0 ? (
                <TableRow aria-hidden="true" sx={{ height: win.padTop }}>
                  <TableCell colSpan={6} sx={{ p: 0, border: 0 }} />
                </TableRow>
              ) : null}
              {renderedFiles.map((item) => {
                const index = Number(item.index)
                const selectable = item.supported !== false
                return (
                  <TableRow key={`${index}-${item.path}`} hover selected={stagedSelected.has(index)}>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={stagedSelected.has(index)}
                        disabled={!selectable}
                        onChange={() => toggleStaged(index)}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{item.relative_path || item.name}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{item.path}</Typography>
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11, wordBreak: 'break-all' }}>{item.hash || '—'}</TableCell>
                    <TableCell>{formatBytes(Number(item.size) || 0)}</TableCell>
                    <TableCell>{item.ext ? `.${item.ext}` : '—'}</TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                        {item.supported === false ? <Chip size="small" color="warning" label="Unsupported" /> : null}
                        {item.duplicate_in_store ? <Chip size="small" color="warning" label="In destination" /> : null}
                        {item.duplicate_in_selection ? <Chip size="small" color="info" label="Duplicate hash" /> : null}
                        {!item.duplicate && item.duplicate_checked && selectable ? (
                          <Chip size="small" color="success" variant="outlined" label="New" />
                        ) : null}
                      </Stack>
                    </TableCell>
                  </TableRow>
                )
              })}
              {win.padBottom > 0 ? (
                <TableRow aria-hidden="true" sx={{ height: win.padBottom }}>
                  <TableCell colSpan={6} sx={{ p: 0, border: 0 }} />
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </Paper>
        {uploadTagsAllowed ? (
          <TextField
            size="small"
            label="Tags (optional)"
            placeholder="type:video, tag…"
            value={uploadTags}
            onChange={(event) => setUploadTags(event.target.value)}
            helperText="Comma-separated tags applied to each uploaded file after upload; quote values containing commas."
            fullWidth
            sx={{ mt: 1.5 }}
          />
        ) : null}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5, alignItems: { sm: 'center' } }}>
          <Typography variant="body2" color="text.secondary">
            {stagedSelectedCount} of {stagedSelectable.length} selected
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button
            variant="contained"
            onClick={() => void uploadSelected()}
            disabled={!online || uploadingSelected || stagedSelectedCount === 0}
          >
            {uploadingSelected ? 'Starting…' : `Upload selected (${stagedSelectedCount})`}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  )
}

export default memo(UploadStagingCard)
