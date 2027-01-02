import type { ReaderTarget } from '../lib/readableNotes'
import React, { useState } from 'react'
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Link,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { AutoAwesome as AutoAwesomeIcon, Check as CheckIcon, ContentCopy as ContentCopyIcon, MenuBook as MenuBookIcon, PlayArrow as PlayArrowIcon } from '@mui/icons-material'
import MpvMediaLink, { type PlaybackMeta } from './MpvMediaLink'
import DebugMetadataButton from './DebugMetadataButton'
import DetailsNotesRelations from './DetailsNotesRelations'
import { isLocalPath } from '../lib/api'
import { hasActiveTextSelection } from '../lib/api'
import type { ItemDetails, PluginInfo, ResultTable, UploadTargetField } from '../types'

type Props = {
  table: ResultTable & { details: ItemDetails }
  hasTable: boolean
  detailTitle: string
  detailPlaybackMeta: PlaybackMeta
  detailPlayableTarget: string
  detailBookTarget: string
  openBook: (path: string, meta?: PlaybackMeta, goto?: string | ReaderTarget) => void | Promise<void>
  openRelatedItem?: (hash: string, instance: string) => void | Promise<void>
  apiUrl: string
  token: string
  online: boolean
  mpvAvailable: boolean
  bookReaderAvailable: boolean
  ocrAvailable: boolean
  ocrLabel?: string
  ocrText: string
  extractOcr: () => void | Promise<void>
  busy: string
  playInMpv: (path: string, meta?: PlaybackMeta) => void | Promise<void>
  tagEditable: boolean
  urlEditable: boolean
  deleteFileEditable: boolean
  deleteItemEditable: boolean
  currentUrlLinks: { href: string; label: string }[]
  hasUrlField: boolean
  titleEditing: boolean
  setTitleEditing: React.Dispatch<React.SetStateAction<boolean>>
  titleDraft: string
  setTitleDraft: React.Dispatch<React.SetStateAction<string>>
  editTitle: (value: string) => void | Promise<void>
  urlEditing: boolean
  setUrlEditing: React.Dispatch<React.SetStateAction<boolean>>
  urlDraft: string
  setUrlDraft: React.Dispatch<React.SetStateAction<string>>
  editingUrl: string
  setEditingUrl: React.Dispatch<React.SetStateAction<string>>
  editUrls: (action: 'add' | 'delete' | 'replace', urls: string[], oldUrl?: string) => void | Promise<void>
  setDeleteKind: React.Dispatch<React.SetStateAction<'file' | 'hydrus' | 'hydrus-bulk'>>
  setDeleteTargetPath: React.Dispatch<React.SetStateAction<string>>
  setDeleteHydrusHash: React.Dispatch<React.SetStateAction<string>>
  setDeleteHydrusInstance: React.Dispatch<React.SetStateAction<string>>
  setDeleteHydrusPlugin: React.Dispatch<React.SetStateAction<string>>
  defaultStore?: string
  setDeleteDialogOpen: React.Dispatch<React.SetStateAction<boolean>>
  editTags: (action: 'add' | 'delete' | 'replace', tags: string[], oldTag?: string) => void | Promise<void>
  editingTag: string
  setEditingTag: React.Dispatch<React.SetStateAction<string>>
  tagDraft: string
  setTagDraft: React.Dispatch<React.SetStateAction<string>>
  storePlugins: PluginInfo[]
  pipePlugin: string
  handlePipePluginChange: (name: string) => void
  pipeInstances: string[]
  pipeInstance: string
  setPipeInstance: React.Dispatch<React.SetStateAction<string>>
  pipeTagsAllowed: boolean
  pipeTags: string
  setPipeTags: React.Dispatch<React.SetStateAction<string>>
  pipeTargetFields: UploadTargetField[]
  pipeTargetValues: Record<string, string>
  setPipeTargetValues: React.Dispatch<React.SetStateAction<Record<string, string>>>
  pipeTargetsLoading: boolean
  copyCurrentItem: () => void | Promise<void>
  scrapeItem?: () => void | Promise<void>
}

// Keep phone-specific layout separate so desktop styles stay unchanged.
const phone = '@media (max-width:599.95px)'

export default function ItemDetailsPanel({
  table,
  hasTable,
  detailTitle,
  detailPlaybackMeta,
  detailPlayableTarget,
  detailBookTarget,
  openBook,
  openRelatedItem,
  apiUrl,
  token,
  online,
  mpvAvailable,
  bookReaderAvailable,
  ocrAvailable,
  ocrLabel = 'Extract text',
  ocrText,
  extractOcr,
  busy,
  playInMpv,
  tagEditable,
  urlEditable,
  deleteFileEditable,
  deleteItemEditable,
  currentUrlLinks,
  hasUrlField,
  titleEditing,
  setTitleEditing,
  titleDraft,
  setTitleDraft,
  editTitle,
  urlEditing,
  setUrlEditing,
  urlDraft,
  setUrlDraft,
  editingUrl,
  setEditingUrl,
  editUrls,
  setDeleteKind,
  setDeleteTargetPath,
  setDeleteHydrusHash,
  setDeleteHydrusInstance,
  setDeleteHydrusPlugin,
  defaultStore = 'hydrusnetwork',
  setDeleteDialogOpen,
  editTags,
  editingTag,
  setEditingTag,
  tagDraft,
  setTagDraft,
  storePlugins,
  pipePlugin,
  handlePipePluginChange,
  pipeInstances,
  pipeInstance,
  setPipeInstance,
  pipeTagsAllowed,
  pipeTags,
  setPipeTags,
  pipeTargetFields,
  pipeTargetValues,
  setPipeTargetValues,
  pipeTargetsLoading,
  copyCurrentItem,
  scrapeItem,
}: Props) {
  const missingRequiredTarget = pipeTargetFields.find(
    (field) => field.required && !String(pipeTargetValues[field.key] || '').trim(),
  )
  const copyTargetHash = String(table.details?.target?.hash || '').trim()
  const copyTargetInstance = String(table.details?.target?.instance || '').trim()
  const copyPath = String(
    table.details?.capabilities?.file_path
    || table.details?.fields?.find((field) => field.label === 'Path')?.value
    || '',
  ).trim()
  const canCopyItem = Boolean(copyTargetHash || copyTargetInstance || copyPath)
  const copyDestinationLabel = `${pipePlugin || 'plugin'}${pipeInstance ? ` / ${pipeInstance}` : ''}`
  const [copiedTags, setCopiedTags] = useState(false)
  const allTagStrings = [
    ...(table.details?.tag_groups || []).flatMap((group) => (group.values || []).map((value) => `${group.namespace}:${value}`)),
    ...(table.details?.tags || []),
  ]
  const copyAllTags = async () => {
    const text = allTagStrings.join(', ')
    if (!text) return
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
      else {
        const area = document.createElement('textarea')
        area.value = text
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        document.execCommand('copy')
        document.body.removeChild(area)
      }
      setCopiedTags(true)
      window.setTimeout(() => setCopiedTags(false), 1400)
    } catch {}
  }
  return (
    <Paper
      variant="outlined"
      data-testid="item-details-panel"
      sx={{
        p: 2,
        mb: hasTable ? 2 : 0,
        [phone]: {
          minWidth: 0,
          maxWidth: '100%',
          boxSizing: 'border-box',
          padding: '12px',
          overflowWrap: 'anywhere',
          '& > *, & .MuiStack-root > *, & .MuiGrid-root': { minWidth: 0, maxWidth: '100%' },
          '& [data-detail-grid] > *': { minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere' },
          '& a, & input, & textarea': { overflowWrap: 'anywhere' },
          '& .MuiButtonBase-root:not(.MuiChip-root)': {
            minHeight: 44,
            minWidth: 44,
            maxWidth: '100%',
          },
          '& .MuiChip-root': {
            maxWidth: '100%',
            height: 'auto',
            minHeight: 32,
          },
          '& .MuiChip-label': {
            whiteSpace: 'normal',
            overflowWrap: 'anywhere',
            minWidth: 0,
            paddingTop: '4px',
            paddingBottom: '4px',
            marginLeft: 0,
          },
          '& .MuiChip-deleteIcon': { flexShrink: 0 },
          '& pre, & table': {
            display: 'block',
            maxWidth: '100%',
            overflowX: 'auto',
            overflowWrap: 'normal',
          },
          '& img, & video, & canvas': { maxWidth: '100%', height: 'auto' },
          '& .MuiInputBase-root, & .MuiInputBase-select': { minWidth: 0 },
          '& fieldset legend > span': { maxWidth: '100%', overflow: 'hidden' },
        },
      }}
    >
      {ocrText ? (
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 1.5, [phone]: { overflowWrap: 'anywhere' } }}>{ocrText}</Typography>
      ) : null}
      <Stack
        direction="row"
        spacing={1}
        data-testid="item-details-header"
        sx={{
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          mb: 1.5,
          [phone]: {
            flexWrap: 'wrap',
            justifyContent: 'flex-start',
            alignItems: 'center',
            gap: '8px',
            '& > :not(style) ~ :not(style)': { marginLeft: 0 },
            '& > .MuiButton-root, & > .MuiStack-root': { flexShrink: 0 },
          },
        }}
      >
        <Typography variant="h6" sx={{
          fontWeight: 700,
          lineHeight: 1.3,
          [phone]: { flex: '0 0 100%', width: '100%', minWidth: 0, overflowWrap: 'anywhere' },
        }}>
          {detailTitle}
        </Typography>
        {tagEditable && scrapeItem ? (
          <Button
            size="small"
            variant="outlined"
            startIcon={<AutoAwesomeIcon fontSize="small" />}
            disabled={!online || busy === 'run'}
            onClick={() => void scrapeItem()}
          >
            Scrape metadata
          </Button>
        ) : null}
        {(mpvAvailable && detailPlayableTarget) || (bookReaderAvailable && detailBookTarget) ? (
          <Stack direction="row" spacing={0.5} sx={{ [phone]: { flexWrap: 'wrap' } }}>
            {mpvAvailable && detailPlayableTarget ? (
              <Tooltip title="Play in mpv">
                <span>
                  <IconButton
                    aria-label="Play in mpv"
                    size="small"
                    color="primary"
                    disabled={!online || busy === 'mpv'}
                    onClick={() => void playInMpv(detailPlayableTarget, detailPlaybackMeta)}
                  >
                    <PlayArrowIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            ) : null}
            {bookReaderAvailable && detailBookTarget ? (
              <Tooltip title="Open in ebook reader">
                <span>
                  <IconButton
                    aria-label="Open in ebook reader"
                    size="small"
                    color="primary"
                    disabled={!online}
                    onClick={() => void openBook(detailBookTarget, detailPlaybackMeta)}
                  >
                    <MenuBookIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            ) : null}
          </Stack>
        ) : null}
        {ocrAvailable ? (
          <Button
            size="small"
            variant="outlined"
            data-testid="details-text-action"
            disabled={!online || busy === 'ocr'}
            onClick={() => void extractOcr()}
            sx={{ whiteSpace: 'nowrap', flexShrink: 0, [phone]: { minHeight: 36 } }}
          >
            {busy === 'ocr' ? (ocrLabel === 'Extract text' ? 'Reading…' : 'Saving…') : ocrLabel}
          </Button>
        ) : null}
        <DebugMetadataButton
          apiUrl={apiUrl}
          token={token}
          online={online}
          hash={copyTargetHash}
          instance={copyTargetInstance}
          plugin={table.details?.target?.plugin}
        />
      </Stack>
      <Box data-detail-grid sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '150px 1fr' }, rowGap: 1, columnGap: 2 }}>
        {table.details.fields.map((field) => (
          <React.Fragment key={field.label}>
            <Typography variant="body2" color="text.secondary">{field.label}</Typography>
            <Box sx={{ minWidth: 0 }}>
              {field.label === 'Title' && tagEditable && titleEditing ? (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <TextField
                    size="small"
                    label="Title"
                    value={titleDraft}
                    onChange={(event) => setTitleDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && titleDraft.trim()) void editTitle(titleDraft)
                    }}
                    sx={{ flex: 1 }}
                  />
                  <Button
                    size="small"
                    variant="contained"
                    disabled={!titleDraft.trim() || busy === 'title'}
                    onClick={() => void editTitle(titleDraft)}
                  >
                    Save
                  </Button>
                  <Button size="small" onClick={() => { setTitleEditing(false); setTitleDraft('') }}>Cancel</Button>
                </Stack>
              ) : (
                <>
                  {field.links?.length ? field.links.map((link) => (
                    <Link key={link.href} href={link.href} target="_blank" rel="noreferrer" sx={{ display: 'block', wordBreak: 'break-all' }}>{link.label}</Link>
                  )) : field.href ? (
                    <Link href={field.href} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                  ) : field.label === 'Path' && bookReaderAvailable && detailBookTarget ? (
                    <Tooltip title="Open in ebook reader">
                      <Link
                        component="span"
                        role="button"
                        tabIndex={0}
                        aria-label={`Open ${String(field.value)} in ebook reader`}
                        onClick={(event) => {
                          if (hasActiveTextSelection()) return
                          event.preventDefault()
                          void openBook(String(field.value), detailPlaybackMeta)
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            void openBook(String(field.value), detailPlaybackMeta)
                          }
                        }}
                        sx={{ wordBreak: 'break-all', textAlign: 'left', userSelect: 'text' }}
                      >
                        {field.value}
                      </Link>
                    </Tooltip>
                  ) : field.label === 'Path' ? (
                    <MpvMediaLink
                      path={String(field.value)}
                      meta={detailPlaybackMeta}
                      apiUrl={apiUrl}
                      token={token}
                      online={online}
                      available={mpvAvailable}
                      busy={busy === 'mpv'}
                      onPlay={(target, meta) => void playInMpv(target, meta)}
                    />
                  ) : isLocalPath(field.value) ? (
                    <MpvMediaLink
                      path={String(field.value)}
                      apiUrl={apiUrl}
                      token={token}
                      online={online}
                      available={mpvAvailable}
                      busy={busy === 'mpv'}
                      onPlay={(target, meta) => void playInMpv(target, meta)}
                    />
                  ) : /^https?:\/\//i.test(field.value) ? (
                    <Link href={field.value} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                  ) : (
                    <Typography variant="body2" sx={{ wordBreak: 'break-word', [phone]: { overflowWrap: 'anywhere' } }}>{field.value}</Typography>
                  )}
                  {field.label === 'Title' && tagEditable ? (
                    <Button
                      size="small"
                      variant="outlined"
                      sx={{ mt: 0.75 }}
                      onClick={() => { setTitleEditing(true); setTitleDraft(field.value) }}
                    >
                      Edit title
                    </Button>
                  ) : null}
                  {field.label === 'Url' && urlEditable ? (
                    <Button
                      size="small"
                      variant="outlined"
                      sx={{ ml: 1, mt: 0.5 }}
                      onClick={() => { setUrlEditing(true); setUrlDraft(''); setEditingUrl('') }}
                    >
                      Edit URL
                    </Button>
                  ) : null}
                  {field.label === 'Path' && deleteFileEditable ? (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      sx={{ ml: 1, mt: 0.5 }}
                      onClick={() => {
                        setDeleteKind('file')
                        setDeleteTargetPath(String(table.details?.capabilities?.file_path || field.value || ''))
                        setDeleteDialogOpen(true)
                      }}
                    >
                      Delete file
                    </Button>
                  ) : null}
                  {field.label === 'Path' && deleteItemEditable ? (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      sx={{ ml: 1, mt: 0.5 }}
                      onClick={() => {
                        setDeleteKind('hydrus')
                        setDeleteTargetPath(String(field.value || ''))
                        setDeleteHydrusHash(String(table.details?.target?.hash || ''))
                        setDeleteHydrusInstance(String(table.details?.target?.instance || ''))
                        setDeleteHydrusPlugin(String(table.details?.capabilities?.delete_plugin || table.details?.target?.plugin || defaultStore))
                        setDeleteDialogOpen(true)
                      }}
                    >
                      Delete permanently
                    </Button>
                  ) : null}
                </>
              )}
            </Box>
          </React.Fragment>
        ))}
        {urlEditable && !hasUrlField ? (
          <React.Fragment>
            <Typography variant="body2" color="text.secondary">Url</Typography>
            <Box sx={{ minWidth: 0 }}>
              <Button
                size="small"
                variant="outlined"
                onClick={() => { setUrlEditing(true); setUrlDraft(''); setEditingUrl('') }}
              >
                Add URL
              </Button>
            </Box>
          </React.Fragment>
        ) : null}
      </Box>

      {canCopyItem && storePlugins.length ? (
        <Paper variant="outlined" sx={{ p: 1.5, mt: 1.5 }}>
          <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
            Copy / add to plugin instance
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.25 }}>
            Copy this file from its current storage into another configured plugin instance.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              select
              size="small"
              label="Destination plugin"
              value={storePlugins.some((item) => item.name === pipePlugin) ? pipePlugin : ''}
              onChange={(event) => handlePipePluginChange(event.target.value)}
              sx={{ minWidth: 190 }}
            >
              <MenuItem value="">Choose plugin…</MenuItem>
              {storePlugins.map((item) => (
                <MenuItem key={item.name} value={item.name}>{item.label ? `${item.name} — ${item.label}` : item.name}</MenuItem>
              ))}
            </TextField>
            {pipeInstances.length ? (
              <TextField
                select
                size="small"
                label="Destination instance"
                value={pipeInstances.includes(pipeInstance) ? pipeInstance : ''}
                onChange={(event) => setPipeInstance(event.target.value)}
                sx={{ minWidth: 170 }}
              >
                <MenuItem value="">Choose instance…</MenuItem>
                {pipeInstances.map((name) => (
                  <MenuItem key={name} value={name}>{name}</MenuItem>
                ))}
              </TextField>
            ) : null}
            <Button
              variant="contained"
              disabled={
                !online
                || busy === 'run'
                || !pipePlugin
                || pipeTargetsLoading
                || (pipeInstances.length > 0 && !pipeInstance.trim())
                || Boolean(missingRequiredTarget)
              }
              onClick={() => void copyCurrentItem()}
            >
              {busy === 'run' ? 'Copying…' : 'Add to instance'}
            </Button>
          </Stack>
          {pipeTargetsLoading && !pipeTargetFields.length ? (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25 }}>
              Loading destination options…
            </Typography>
          ) : null}
          {pipeTargetFields.length ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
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
              label={`Tags to apply in ${copyDestinationLabel} (optional)`}
              placeholder="type:book, author:…"
              value={pipeTags}
              onChange={(event) => setPipeTags(event.target.value)}
              helperText="Comma-separated tags applied in the destination after copying."
              fullWidth
              sx={{ mt: 1.25 }}
            />
          ) : null}
        </Paper>
      ) : null}

      {urlEditable && urlEditing ? (
        <Paper variant="outlined" sx={{ p: 1.5, mt: 1.5 }}>
          <Stack spacing={1}>
            <Typography variant="subtitle2">URLs</Typography>
            {currentUrlLinks.length ? currentUrlLinks.map((link) => (
              <Stack key={link.href} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                <Link href={link.href} target="_blank" rel="noreferrer" sx={{ flex: 1, minWidth: 0, wordBreak: 'break-all' }}>{link.label}</Link>
                <Button
                  size="small"
                  onClick={() => { setEditingUrl(link.label); setUrlDraft(link.label) }}
                >
                  Edit
                </Button>
                <Button
                  size="small"
                  color="error"
                  disabled={busy === 'urls'}
                  onClick={() => void editUrls('delete', [link.label])}
                >
                  Remove
                </Button>
              </Stack>
            )) : (
              <Typography variant="body2" color="text.secondary">No URLs associated.</Typography>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField
                size="small"
                label={editingUrl ? 'Replace URL' : 'Add URL'}
                placeholder="https://example.com/..."
                value={urlDraft}
                onChange={(event) => setUrlDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || !urlDraft.trim()) return
                  if (editingUrl) void editUrls('replace', [urlDraft.trim()], editingUrl)
                  else void editUrls('add', [urlDraft.trim()])
                }}
                sx={{ flex: 1 }}
              />
              {editingUrl ? (
                <Button
                  size="small"
                  variant="contained"
                  disabled={!urlDraft.trim() || busy === 'urls'}
                  onClick={() => void editUrls('replace', [urlDraft.trim()], editingUrl)}
                >
                  Replace
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="contained"
                  disabled={!urlDraft.trim() || busy === 'urls'}
                  onClick={() => void editUrls('add', [urlDraft.trim()])}
                >
                  Add URL
                </Button>
              )}
              {editingUrl ? (
                <Button size="small" onClick={() => { setEditingUrl(''); setUrlDraft('') }}>Cancel</Button>
              ) : null}
              <Button size="small" onClick={() => { setUrlEditing(false); setEditingUrl(''); setUrlDraft('') }}>Close</Button>
            </Stack>
          </Stack>
        </Paper>
      ) : null}

      {table.details.tag_groups?.length || table.details.tags?.length ? <Divider sx={{ my: 2 }} /> : null}
      {allTagStrings.length ? (
        <Stack direction="row" spacing={1} sx={{ mb: 1, alignItems: 'center', justifyContent: 'space-between', [phone]: { flexWrap: 'wrap', gap: '8px', '& > :not(style) ~ :not(style)': { marginLeft: 0 } } }}>
          <Typography variant="subtitle2">Tags</Typography>
          <Button
            size="small"
            startIcon={copiedTags ? <CheckIcon fontSize="small" /> : <ContentCopyIcon fontSize="small" />}
            onClick={() => void copyAllTags()}
          >
            {copiedTags ? 'Copied' : 'Copy tags'}
          </Button>
        </Stack>
      ) : null}
      {table.details.tag_groups?.map((group) => (
        <Stack key={group.namespace} direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 1.25, alignItems: 'center' }}>
          <Typography variant="caption" sx={{ minWidth: 92, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.4, [phone]: { maxWidth: '100%', overflowWrap: 'anywhere' } }}>
            {group.namespace}
          </Typography>
          {group.values.map((value) => {
            const full = `${group.namespace}:${value}`
            return (
              <Chip
                key={full}
                size="small"
                label={value}
                sx={{ userSelect: 'text', WebkitUserSelect: 'text' }}
                onClick={tagEditable ? () => { setEditingTag(full); setTagDraft(full) } : undefined}
                onDelete={tagEditable ? () => void editTags('delete', [full]) : undefined}
              />
            )
          })}
        </Stack>
      ))}
      {table.details.tags?.length ? (
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
          {table.details.tags.map((tag) => (
            <Chip
              key={tag}
              size="small"
              variant="outlined"
              label={tag}
              sx={{ userSelect: 'text', WebkitUserSelect: 'text' }}
              onClick={tagEditable ? () => { setEditingTag(tag); setTagDraft(tag) } : undefined}
              onDelete={tagEditable ? () => void editTags('delete', [tag]) : undefined}
            />
          ))}
        </Stack>
      ) : null}

      {tagEditable ? (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 2 }}>
          <TextField
            size="small"
            label={editingTag ? `Replace ${editingTag}` : 'Add tag'}
            placeholder="namespace:value"
            value={tagDraft}
            onChange={(event) => setTagDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && tagDraft.trim()) {
                void editTags(editingTag ? 'replace' : 'add', [tagDraft], editingTag)
              }
            }}
            fullWidth
          />
          <Button
            variant="contained"
            disabled={!tagDraft.trim() || busy === 'tags'}
            onClick={() => void editTags(editingTag ? 'replace' : 'add', [tagDraft], editingTag)}
          >
            {editingTag ? 'Replace' : 'Add'}
          </Button>
          {editingTag ? <Button onClick={() => { setEditingTag(''); setTagDraft('') }}>Cancel</Button> : null}
        </Stack>
      ) : null}
      <DetailsNotesRelations
        apiUrl={apiUrl}
        token={token}
        online={online}
        hash={copyTargetHash}
        instance={copyTargetInstance}
        onOpenItem={openRelatedItem}
        onOpenReader={detailBookTarget ? (location) => {
          void openBook(detailBookTarget, detailPlaybackMeta, location)
        } : undefined}
      />
    </Paper>
  )
}
