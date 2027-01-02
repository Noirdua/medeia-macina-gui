import React, { useEffect, useMemo, useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  Divider,
  Link,
  Stack,
  Typography,
} from '@mui/material'
import {
  Check as CheckIcon,
  ContentCopy as ContentCopyIcon,
  ExpandMore as ExpandMoreIcon,
  StickyNote2 as StickyNote2Icon,
  AccountTree as AccountTreeIcon,
  WorkspacePremium as WorkspacePremiumIcon,
} from '@mui/icons-material'
import {
  describeNoteJson,
  fetchDetailsExtras,
  relationItemLabel,
  relationKing,
  splitNoteLinks,
  thumbnailUrl,
  type DetailsExtras,
  type NoteEntry,
  type RelationItem,
} from '../lib/detailsExtras'
import { AddNote, BookmarksNote, PlainNote, RawNote, ScreenClipNote } from './ReadableNotes'
import { isBookmarksNote, isScreenClipNote, type ReaderTarget } from '../lib/readableNotes'

const phone = '@media (max-width:599.95px)'

type Props = {
  apiUrl: string
  token: string
  online: boolean
  hash: string
  instance: string
  onOpenItem?: (hash: string, instance: string) => void | Promise<void>
  onOpenReader?: (target: ReaderTarget) => void
  reloadKey?: number
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {}
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '0'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.focus()
    area.select()
    area.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

function NoteText({ text }: { text: string }) {
  const parts = useMemo(() => splitNoteLinks(text), [text])
  return (
    <Typography
      component="div"
      variant="body2"
      sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word', userSelect: 'text', minWidth: 0 }}
    >
      {parts.map((part, index) => part.href ? (
        <Link key={index} href={part.href} target="_blank" rel="noreferrer" sx={{ overflowWrap: 'anywhere' }}>{part.text}</Link>
      ) : (
        <React.Fragment key={index}>{part.text}</React.Fragment>
      ))}
    </Typography>
  )
}

function NoteCard({ note, apiUrl, token, hash, instance, onOpenItem, onOpenReader, onChanged }: {
  note: NoteEntry
  apiUrl: string
  token: string
  hash: string
  instance: string
  onOpenItem?: (hash: string, instance: string) => void | Promise<void>
  onOpenReader?: (target: ReaderTarget) => void
  onChanged: () => void
}) {
  const info = useMemo(() => describeNoteJson(note.content), [note.content])
  const bookmarks = isBookmarksNote(note.name, note.content)
  const clip = isScreenClipNote(note.name, note.content)
  const [raw, setRaw] = useState(false)
  const [copied, setCopied] = useState(false)
  const structured = bookmarks || clip || !info.isJson
  return (
    <Accordion
      disableGutters
      elevation={0}
      defaultExpanded
      data-testid="details-note"
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, '&:before': { display: 'none' }, minWidth: 0, overflow: 'hidden' }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ minWidth: 0, '& .MuiAccordionSummary-content': { minWidth: 0, my: 1 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flexWrap: 'wrap', rowGap: 0.5 }}>
          <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere', minWidth: 0 }}>{note.name}</Typography>
          {info.isJson && !bookmarks && !clip ? <Chip size="small" label={info.summary} /> : null}
        </Stack>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0, minWidth: 0 }}>
        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', mb: 0.5, flexWrap: 'wrap' }}>
          <Button size="small" onClick={() => setRaw((v) => !v)} aria-pressed={raw}>{raw ? 'Hide raw' : 'View raw'}</Button>
          <Button
            size="small"
            startIcon={copied ? <CheckIcon fontSize="small" /> : <ContentCopyIcon fontSize="small" />}
            aria-label={'Copy note ' + note.name}
            onClick={async () => {
              if (await copyText(note.content)) {
                setCopied(true)
                window.setTimeout(() => setCopied(false), 1500)
              }
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </Stack>
        {raw || !structured ? (
          <Stack spacing={0.5} sx={{ minWidth: 0 }}>
            {!structured ? <Typography variant="body2" color="text.secondary">{info.summary ? 'Stored data · ' + info.summary : 'Stored data'}</Typography> : null}
            <RawNote content={note.content} />
          </Stack>
        ) : bookmarks ? (
          <BookmarksNote apiUrl={apiUrl} token={token} hash={hash} instance={instance} content={note.content} onOpenItem={onOpenItem} onOpenReader={onOpenReader} />
        ) : clip ? (
          <ScreenClipNote content={note.content} instance={instance} onOpenItem={onOpenItem} />
        ) : (
          <PlainNote apiUrl={apiUrl} token={token} hash={hash} instance={instance} note={note} onChanged={onChanged} />
        )}
      </AccordionDetails>
    </Accordion>
  )
}

function RelationThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return <Box sx={{ width: 56, height: 56, borderRadius: 1, bgcolor: 'action.hover', flexShrink: 0 }} aria-hidden />
  }
  return (
    <Box
      component="img"
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      sx={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 1, flexShrink: 0, bgcolor: 'action.hover' }}
    />
  )
}

export function RelationRow({
  item,
  apiUrl,
  token,
  instance,
  onOpen,
  showKing = false,
}: {
  item: RelationItem
  apiUrl: string
  token: string
  instance: string
  onOpen?: (hash: string, instance: string) => void | Promise<void>
  showKing?: boolean
}) {
  const label = relationItemLabel(item)
  const content = (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
      <RelationThumb src={thumbnailUrl(apiUrl, token, instance, item.hash)} alt={label} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere', fontWeight: item.is_self ? 700 : 400 }}>{label}</Typography>
        <Stack direction="row" spacing={0.5} useFlexGap sx={{ mt: 0.25, flexWrap: 'wrap', columnGap: 0.75, rowGap: 0.5 }}>
          {showKing && item.is_king ? <Chip size="small" color="warning" icon={<WorkspacePremiumIcon />} label="King" /> : null}
          {item.is_self ? <Chip size="small" variant="outlined" label="This file" /> : null}
          {item.clip_label ? <Chip size="small" color="primary" variant="outlined" label={item.clip_label} sx={{ maxWidth: '100%' }} /> : null}
          {item.ext ? <Typography variant="caption" color="text.secondary">{item.ext}</Typography> : null}
        </Stack>
      </Box>
    </Stack>
  )
  if (item.is_self || !onOpen) {
    return <Box data-testid="relation-item" sx={{ py: 0.5, minWidth: 0 }}>{content}</Box>
  }
  return (
    <Link
      component="button"
      type="button"
      underline="hover"
      color="inherit"
      data-testid="relation-item"
      onClick={() => void onOpen(item.hash, instance)}
      sx={{ display: 'block', width: '100%', textAlign: 'left', py: 0.5, minWidth: 0 }}
    >
      {content}
    </Link>
  )
}

export default function DetailsNotesRelations({ apiUrl, token, online, hash, instance, onOpenItem, onOpenReader }: Props) {
  const [data, setData] = useState<DetailsExtras | null>(null)
  const [reload, setReload] = useState(0)
  const valid = /^[0-9a-f]{64}$/i.test(hash)

  useEffect(() => {
    let cancelled = false
    setData(null)
    if (!online || !valid) return
    fetchDetailsExtras(apiUrl, token, instance, hash)
      .then((result) => { if (!cancelled) setData(result) })
      .catch(() => { if (!cancelled) setData(null) })
    return () => { cancelled = true }
  }, [apiUrl, token, online, hash, instance, valid, reload])

  if (!data || data.supported === false) return null
  const notes = data.notes || []
  const groups = (data.relations?.groups || []).filter((group) => group.items?.length)
  const king = relationKing(data.relations)
  const thisIsKing = Boolean(king && groups.some((group) => group.kind === 'duplicates' && group.items.some(
    (item) => item.is_self && item.hash.toLowerCase() === king,
  )))
  if (!notes.length && !groups.length) return null

  return (
    <Box data-testid="details-notes-relations" sx={{ mt: 2, minWidth: 0, maxWidth: '100%' }}>
      {notes.length ? (
        <Box sx={{ minWidth: 0 }}>
          <Divider sx={{ mb: 1.5 }} />
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 1 }}>
            <StickyNote2Icon fontSize="small" color="action" />
            <Typography variant="subtitle2">Notes ({notes.length})</Typography>
          </Stack>
          <Stack spacing={1} sx={{ minWidth: 0 }}>
            {notes.map((note) => (
              <NoteCard key={note.name} note={note} apiUrl={apiUrl} token={token} hash={hash} instance={instance} onOpenItem={onOpenItem} onOpenReader={onOpenReader} onChanged={() => setReload((n) => n + 1)} />
            ))}
            <AddNote apiUrl={apiUrl} token={token} hash={hash} instance={instance} existing={notes.map((n) => n.name)} onChanged={() => setReload((n) => n + 1)} />
          </Stack>
        </Box>
      ) : null}
      {groups.length ? (
        <Box sx={{ minWidth: 0, mt: notes.length ? 2 : 0 }}>
          <Divider sx={{ mb: 1.5 }} />
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 1, flexWrap: 'wrap' }}>
            <AccountTreeIcon fontSize="small" color="action" />
            <Typography variant="subtitle2">Relations</Typography>
            {thisIsKing ? <Chip size="small" color="warning" icon={<WorkspacePremiumIcon />} label="This file is the king" /> : null}
          </Stack>
          <Stack spacing={1} sx={{ minWidth: 0 }}>
            {groups.map((group) => (
              <Accordion
                key={group.kind}
                disableGutters
                elevation={0}
                defaultExpanded={group.kind === 'duplicates' || group.kind === 'alternates'}
                data-testid="relation-group"
                sx={{ border: 1, borderColor: 'divider', borderRadius: 1, '&:before': { display: 'none' }, minWidth: 0, overflow: 'hidden' }}
              >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="subtitle2">{group.label} ({group.count})</Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ pt: 0 }}>
                  <Stack divider={<Divider flexItem />} sx={{ minWidth: 0 }}>
                    {group.items.map((item) => (
                      <RelationRow
                        key={item.hash}
                        item={item}
                        showKing={group.kind === 'duplicates' && Boolean(king) && item.hash.toLowerCase() === king}
                        apiUrl={apiUrl}
                        token={token}
                        instance={instance}
                        onOpen={onOpenItem}
                      />
                    ))}
                  </Stack>
                </AccordionDetails>
              </Accordion>
            ))}
          </Stack>
        </Box>
      ) : null}
    </Box>
  )
}
