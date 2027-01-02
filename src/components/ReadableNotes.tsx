import React, { useEffect, useMemo, useState } from 'react'
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import {
  DeleteOutline as DeleteOutlineIcon,
  EditOutlined as EditOutlinedIcon,
  ContentCopy as ContentCopyIcon,
  MenuBook as MenuBookIcon,
} from '@mui/icons-material'
import { describeNoteJson, splitNoteLinks, type NoteEntry } from '../lib/detailsExtras'
import {
  clipHashOf,
  clipImageUrl,
  deleteNote,
  formatNoteDate,
  isBookmarksNote,
  isScreenClipNote,
  loadBookmarks,
  parseJsonObject,
  parseMarkdown,
  percentLabel,
  placeLabel, readerTarget, type ReaderTarget,
  saveBookmarks,
  setNote,
  shortHash,
  type AnnotationEntry,
  type BookmarkEntry,
  type BookmarksState,
} from '../lib/readableNotes'

type Common = {
  apiUrl: string
  token: string
  hash: string
  instance: string
  onOpenItem?: (hash: string, instance: string) => void | Promise<void>
  onOpenReader?: (target: ReaderTarget) => void
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {}
  return false
}

const secondary = { fontSize: 12, color: 'text.secondary', overflowWrap: 'anywhere' } as const

function InlineText({ text }: { text: string }) {
  const parts = useMemo(() => splitNoteLinks(text), [text])
  return (
    <>
      {parts.map((part, index) => part.href ? (
        <Link key={index} href={part.href} target="_blank" rel="noreferrer" sx={{ overflowWrap: 'anywhere' }}>{part.text}</Link>
      ) : <React.Fragment key={index}>{part.text}</React.Fragment>)}
    </>
  )
}

export function PlainText({ text }: { text: string }) {
  return (
    <Typography component="div" variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word', minWidth: 0 }}>
      <InlineText text={text} />
    </Typography>
  )
}

function inlineMarkdown(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`)/g
  let last = 0
  let key = 0
  for (const match of text.matchAll(re)) {
    const start = match.index ?? 0
    if (start > last) out.push(<InlineText key={key++} text={text.slice(last, start)} />)
    if (match[2] !== undefined) out.push(<strong key={key++}>{match[2]}</strong>)
    else if (match[3] !== undefined) out.push(<em key={key++}>{match[3]}</em>)
    else out.push(<code key={key++}>{match[4]}</code>)
    last = start + match[0].length
  }
  if (last < text.length) out.push(<InlineText key={key++} text={text.slice(last)} />)
  return out
}

export function MarkdownText({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text])
  return (
    <Box sx={{ minWidth: 0, overflowWrap: 'anywhere', '& p': { my: 0.5 } }}>
      {blocks.map((block, index) => {
        if (block.kind === 'heading') {
          return <Typography key={index} variant={block.level <= 1 ? 'subtitle1' : 'subtitle2'} sx={{ mt: index ? 1 : 0, fontWeight: 600 }}>{inlineMarkdown(block.text)}</Typography>
        }
        if (block.kind === 'quote') {
          return <Box key={index} sx={{ borderLeft: 3, borderColor: 'divider', pl: 1, my: 0.5, color: 'text.secondary', whiteSpace: 'pre-wrap' }}>{inlineMarkdown(block.text)}</Box>
        }
        if (block.kind === 'list') {
          return <Box key={index} component="ul" sx={{ my: 0.5, pl: 2.5 }}>{block.items.map((item, i) => <li key={i}>{inlineMarkdown(item)}</li>)}</Box>
        }
        return <Typography key={index} component="p" variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{inlineMarkdown(block.text)}</Typography>
      })}
    </Box>
  )
}

export function IdLine({ hash, fileId, label = '' }: { hash?: string; fileId?: number; label?: string }) {
  const [copied, setCopied] = useState(false)
  if (!hash && !fileId) return null
  return (
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }} data-testid="note-ids">
      <Typography component="span" sx={secondary}>
        {label}{hash ? 'Hash ' + shortHash(hash) : ''}{hash && fileId ? ' · ' : ''}{fileId ? 'File id ' + fileId : ''}
      </Typography>
      {hash ? (
        <IconButton
          size="small"
          aria-label={'Copy hash ' + hash}
          title={copied ? 'Copied' : 'Copy hash'}
          onClick={async () => {
            if (await copyText(hash)) {
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1200)
            }
          }}
          sx={{ p: 0.25 }}
        >
          <ContentCopyIcon sx={{ fontSize: 14 }} />
        </IconButton>
      ) : null}
    </Stack>
  )
}

function EntryActions({ onEdit, onDelete, onOpen, busy }: { onEdit?: () => void; onDelete?: () => void; onOpen?: () => void; busy?: boolean }) {
  return (
    <Stack direction="row" spacing={0.25} sx={{ flexShrink: 0, alignItems: 'center' }}>
      {onOpen ? <IconButton size="small" aria-label="Open in reader" title="Open in reader" onClick={onOpen}><MenuBookIcon fontSize="small" /></IconButton> : null}
      {onEdit ? <IconButton size="small" aria-label="Edit" title="Edit" disabled={busy} onClick={onEdit}><EditOutlinedIcon fontSize="small" /></IconButton> : null}
      {onDelete ? <IconButton size="small" aria-label="Delete" title="Delete" disabled={busy} onClick={onDelete}><DeleteOutlineIcon fontSize="small" /></IconButton> : null}
    </Stack>
  )
}

function Meta({ parts }: { parts: string[] }) {
  const text = parts.filter(Boolean).join(' · ')
  return text ? <Typography sx={secondary}>{text}</Typography> : null
}

type EditState = { title: string; value: string; multiline: boolean; save: (value: string) => Promise<void> } | null

export function BookmarksNote({ apiUrl, token, hash, instance, content, onOpenItem, onOpenReader }: Common & { content: string }) {
  const fallback = useMemo(() => (parseJsonObject(content) || {}) as BookmarksState, [content])
  const [state, setState] = useState<BookmarksState>(fallback)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<EditState>(null)
  const [draft, setDraft] = useState('')
  const [confirm, setConfirm] = useState<{ label: string; run: () => Promise<void> } | null>(null)

  useEffect(() => {
    let cancelled = false
    loadBookmarks(apiUrl, token, instance, hash)
      .then((result) => { if (!cancelled && result.available) setState(result.data) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [apiUrl, token, instance, hash, content])

  async function commit(next: BookmarksState, payload: BookmarksState) {
    const previous = state
    setState(next)
    setBusy(true)
    setError('')
    try {
      const saved = await saveBookmarks(apiUrl, token, instance, hash, payload)
      setState(saved)
    } catch (err) {
      setState(previous)
      setError(err instanceof Error ? err.message : 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')

  function editBookmark(item: BookmarkEntry) {
    setDraft(item.label || '')
    setEdit({
      title: 'Edit bookmark',
      value: item.label || '',
      multiline: false,
      save: async (value) => {
        const stamp = now()
        const updated = { ...item, label: value.trim(), updated: stamp }
        await commit(
          { ...state, bookmarks: (state.bookmarks || []).map((b) => b.id === item.id ? updated : b) },
          { bookmarks: [updated], deleted: {} },
        )
      },
    })
  }

  function editAnnotation(item: AnnotationEntry, field: 'label' | 'text') {
    setDraft(String(item[field] || ''))
    setEdit({
      title: field === 'text' ? 'Edit note' : 'Edit label',
      value: String(item[field] || ''),
      multiline: field === 'text',
      save: async (value) => {
        const updated = { ...item, [field]: value, updated: now() }
        await commit(
          { ...state, annotations: (state.annotations || []).map((a) => a.id === item.id ? updated : a) },
          { bookmarks: [], deleted: {}, annotations: [updated] },
        )
      },
    })
  }

  function remove(id: string, label: string) {
    setConfirm({
      label,
      run: async () => {
        const stamp = now()
        await commit(
          {
            ...state,
            bookmarks: (state.bookmarks || []).filter((b) => b.id !== id),
            annotations: (state.annotations || []).filter((a) => a.id !== id),
            deleted: { ...(state.deleted || {}), [id]: stamp },
          },
          { bookmarks: [], deleted: { [id]: stamp }, ...(state.annotations ? { annotations: [] } : {}) },
        )
      },
    })
  }

  function removePosition() {
    setConfirm({
      label: 'the last read position',
      run: async () => {
        const stamp = now()
        await commit({ ...state, position: null }, { bookmarks: [], deleted: {}, position_deleted: stamp })
      },
    })
  }

  const open = (entry?: Omit<BookmarkEntry, 'id'> | null) => {
    if (!onOpenReader || !entry) return undefined
    const target = readerTarget(entry)
    return target ? () => onOpenReader(target) : undefined
  }
  const bookmarks = state.bookmarks || []
  const annotations = state.annotations || []
  const notes = annotations.filter((a) => a.type !== 'highlight' && a.type !== 'clip')
  const highlights = annotations.filter((a) => a.type === 'highlight')
  const clips = annotations.filter((a) => a.type === 'clip')
  const position = state.position

  const section = (title: string, count: number, children: React.ReactNode) => count ? (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4, color: 'text.secondary' }}>{title} ({count})</Typography>
      <Stack divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />} sx={{ minWidth: 0 }}>{children}</Stack>
    </Box>
  ) : null

  return (
    <Stack spacing={1.25} sx={{ minWidth: 0 }} data-testid="readable-bookmarks">
      {position?.location ? (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', minWidth: 0 }} data-testid="resume-position">
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Resume at {placeLabel(position, 'last position')}{percentLabel(position.fraction) && !/%$/.test(placeLabel(position, '')) ? ' · ' + percentLabel(position.fraction) : ''}
            </Typography>
            <Meta parts={[formatNoteDate(position.updated)]} />
          </Box>
          <EntryActions onOpen={open(position)} onDelete={removePosition} busy={busy} />
        </Stack>
      ) : null}
      {section('Bookmarks', bookmarks.length, bookmarks.map((item) => (
        <Stack key={item.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start', py: 0.5, minWidth: 0 }} data-testid="bookmark-entry">
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2">{placeLabel(item, 'Bookmark')}</Typography>
            <Meta parts={[item.page !== undefined && !/page/i.test(item.label || '') ? 'Page ' + item.page : '', percentLabel(item.fraction), formatNoteDate(item.updated || item.created)]} />
          </Box>
          <EntryActions onOpen={open(item)} onEdit={() => editBookmark(item)} onDelete={() => remove(item.id, placeLabel(item, 'this bookmark'))} busy={busy} />
        </Stack>
      )))}
      {section('Reading notes', notes.length, notes.map((item) => (
        <Stack key={item.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start', py: 0.5, minWidth: 0 }} data-testid="reading-note-entry">
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <PlainText text={item.text || ''} />
            <Meta parts={[placeLabel(item, ''), percentLabel(item.fraction), formatNoteDate(item.updated || item.created)]} />
          </Box>
          <EntryActions onOpen={open(item)} onEdit={() => editAnnotation(item, 'text')} onDelete={() => remove(item.id, 'this reading note')} busy={busy} />
        </Stack>
      )))}
      {section('Highlights', highlights.length, highlights.map((item) => (
        <Stack key={item.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start', py: 0.5, minWidth: 0 }} data-testid="highlight-entry">
          <Box sx={{ flex: 1, minWidth: 0, borderLeft: 3, borderColor: item.color || 'warning.main', pl: 1 }}>
            {item.quote ? <Typography variant="body2" sx={{ fontStyle: 'italic', overflowWrap: 'anywhere' }}>“{item.quote}”</Typography> : null}
            {item.text ? <PlainText text={item.text} /> : null}
            <Meta parts={[placeLabel(item, ''), percentLabel(item.fraction), formatNoteDate(item.updated || item.created)]} />
          </Box>
          <EntryActions onOpen={open(item)} onEdit={() => editAnnotation(item, 'text')} onDelete={() => remove(item.id, 'this highlight')} busy={busy} />
        </Stack>
      )))}
      {section('Screen clips', clips.length, clips.map((item) => {
        const clipHash = clipHashOf(item)
        return (
          <Stack key={item.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start', py: 0.5, minWidth: 0 }} data-testid="clip-entry">
            {clipHash || item.file_id ? (
              <Box
                component="img"
                src={clipImageUrl(apiUrl, token, instance, clipHash, item.file_id)}
                alt="Screen clip"
                loading="lazy"
                onClick={() => { if (clipHash && onOpenItem) void onOpenItem(clipHash, instance) }}
                sx={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 1, flexShrink: 0, bgcolor: 'action.hover', cursor: clipHash && onOpenItem ? 'pointer' : 'default' }}
              />
            ) : null}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2">{placeLabel(item, 'Screen clip')}{item.text === 'Region clip' ? ' · region' : ''}</Typography>
              <Meta parts={[item.page !== undefined && !/page/i.test(item.label || '') ? 'Page ' + item.page : '', percentLabel(item.fraction), formatNoteDate(item.updated || item.created)]} />
              <IdLine hash={clipHash} fileId={item.file_id} />
            </Box>
            <EntryActions onOpen={open(item)} onEdit={() => editAnnotation(item, 'label')} onDelete={() => remove(item.id, 'this screen clip entry')} busy={busy} />
          </Stack>
        )
      }))}
      {!position?.location && !bookmarks.length && !annotations.length ? <Typography sx={secondary}>No bookmarks, notes or clips yet.</Typography> : null}
      {error ? <Typography color="error" variant="body2" role="alert">{error}</Typography> : null}

      <Dialog open={Boolean(edit)} onClose={() => setEdit(null)} fullWidth maxWidth="sm">
        <DialogTitle>{edit?.title}</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth multiline={edit?.multiline} minRows={edit?.multiline ? 3 : 1} value={draft} onChange={(e) => setDraft(e.target.value)} sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEdit(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => { const current = edit; setEdit(null); if (current) void current.save(draft) }}>Save</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)}>
        <DialogTitle>Delete?</DialogTitle>
        <DialogContent><DialogContentText>Delete {confirm?.label}? This cannot be undone.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => { const current = confirm; setConfirm(null); if (current) void current.run() }}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}

export function ScreenClipNote({ content, instance, onOpenItem }: { content: string; instance: string; onOpenItem?: (hash: string, instance: string) => void | Promise<void> }) {
  const note = parseJsonObject(content) || {}
  const source = String(note.source || '').toLowerCase()
  const page = note.page !== undefined && note.page !== null ? String(note.page) : ''
  const region = note.region && typeof note.region === 'object'
  return (
    <Stack spacing={0.5} sx={{ minWidth: 0 }} data-testid="readable-screen-clip">
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        Screen clip{page ? ' · Page ' + page : percentLabel(note.fraction) ? ' · ' + percentLabel(note.fraction) : ''}{region ? ' · region' : ''}
      </Typography>
      {note.title ? <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{String(note.title)}</Typography> : null}
      <Meta parts={[formatNoteDate(note.time), note.source_deleted ? 'Source book deleted' : '']} />
      {/^[0-9a-f]{64}$/.test(source) ? (
        <Stack spacing={0.25} sx={{ minWidth: 0 }}>
          {onOpenItem ? (
            <Link component="button" type="button" variant="body2" onClick={() => void onOpenItem(source, instance)} sx={{ alignSelf: 'flex-start' }}>Open source book</Link>
          ) : null}
          <IdLine label="Source · " hash={source} fileId={typeof note.source_file_id === 'number' ? note.source_file_id : undefined} />
        </Stack>
      ) : null}
      <IdLine label="Clip · " hash={typeof note.hash === 'string' ? note.hash : ''} fileId={typeof note.file_id === 'number' ? note.file_id : undefined} />
    </Stack>
  )
}

export function PlainNote({ apiUrl, token, hash, instance, note, onChanged }: Common & { note: NoteEntry; onChanged: () => void }) {
  const markdown = note.name.trim().toLowerCase() === 'reading notes'
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note.content)
  const [text, setText] = useState(note.content)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { setText(note.content) }, [note.content])

  async function save() {
    const previous = text
    setText(draft)
    setEditing(false)
    try {
      await setNote(apiUrl, token, instance, hash, note.name, draft)
      onChanged()
    } catch (err) {
      setText(previous)
      setError(err instanceof Error ? err.message : 'Could not save the note.')
    }
  }

  async function remove() {
    setConfirm(false)
    const previous = text
    setText('')
    try {
      await deleteNote(apiUrl, token, instance, hash, note.name)
      onChanged()
    } catch (err) {
      setText(previous)
      setError(err instanceof Error ? err.message : 'Could not delete the note.')
    }
  }

  if (!text && !editing) return null
  return (
    <Stack spacing={0.5} sx={{ minWidth: 0 }} data-testid="readable-plain-note">
      {editing ? (
        <Stack spacing={1}>
          <TextField fullWidth multiline minRows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button size="small" onClick={() => setEditing(false)}>Cancel</Button>
            <Button size="small" variant="contained" onClick={() => void save()}>Save</Button>
          </Stack>
        </Stack>
      ) : (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>{markdown ? <MarkdownText text={text} /> : <PlainText text={text} />}</Box>
          <EntryActions onEdit={() => { setDraft(text); setEditing(true) }} onDelete={() => setConfirm(true)} />
        </Stack>
      )}
      {error ? <Typography color="error" variant="body2">{error}</Typography> : null}
      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Delete note?</DialogTitle>
        <DialogContent><DialogContentText>Delete the note “{note.name}”? This cannot be undone.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => void remove()}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}

export function AddNote({ apiUrl, token, hash, instance, existing, onChanged }: Common & { existing: string[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  async function save() {
    const clean = name.trim()
    if (!clean || clean.toLowerCase() === 'bookmarks') {
      setError('Choose a note name other than "bookmarks".')
      return
    }
    if (existing.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setError('A note with this name already exists. Edit that note instead.')
      return
    }
    try {
      await setNote(apiUrl, token, instance, hash, clean, text)
      setOpen(false)
      setName('')
      setText('')
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the note.')
    }
  }
  return (
    <Box sx={{ mt: 1 }}>
      {open ? (
        <Stack spacing={1}>
          <TextField size="small" label="Note name" value={name} onChange={(e) => setName(e.target.value)} />
          <TextField size="small" label="Note" multiline minRows={3} value={text} onChange={(e) => setText(e.target.value)} />
          {error ? <Typography color="error" variant="body2">{error}</Typography> : null}
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button size="small" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="small" variant="contained" onClick={() => void save()}>Add</Button>
          </Stack>
        </Stack>
      ) : <Button size="small" onClick={() => { setError(''); setOpen(true) }}>Add note</Button>}
    </Box>
  )
}

export function RawNote({ content }: { content: string }) {
  const info = describeNoteJson(content)
  if (!info.isJson) return <PlainText text={content} />
  return (
    <Box component="pre" sx={{ m: 0, p: 1, bgcolor: 'action.hover', borderRadius: 1, fontSize: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 360, overflow: 'auto', maxWidth: '100%' }}>
      {info.pretty}
    </Box>
  )
}
