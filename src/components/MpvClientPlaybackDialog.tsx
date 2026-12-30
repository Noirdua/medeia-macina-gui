import React, { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { Check as CheckIcon, ContentCopy as ContentCopyIcon, OpenInNew as OpenInNewIcon } from '@mui/icons-material'
import { clientPlayerName, type MpvClientLink } from '../lib/mpvPlayback'

async function copyStreamLink(text: string): Promise<boolean> {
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

export default function MpvClientPlaybackDialog({ link, onClose }: { link: MpvClientLink | null; onClose: () => void }) {
  const [copyState, setCopyState] = useState<'' | 'copied' | 'failed'>('')
  useEffect(() => setCopyState(''), [link])
  if (!link) return null
  const player = clientPlayerName(link.platform)

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      sx={{ '& .MuiDialog-paper': { m: { xs: 1.5, sm: 4 }, width: { xs: 'calc(100% - 24px)', sm: undefined } } }}
    >
      <DialogTitle sx={{ overflowWrap: 'anywhere' }}>Play on this device</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {link.title ? <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>{link.title}</Typography> : null}
          {link.warning ? <Alert severity="warning">{link.warning}</Alert> : null}
          <Typography variant="body2">
            If {player} did not open, tap the button below. You can also copy the stream link and open it in a media player.
          </Typography>
          <Button
            component="a"
            href={link.href}
            rel="noreferrer"
            variant="contained"
            startIcon={<OpenInNewIcon />}
            sx={{ minHeight: 44 }}
          >
            Open in {player}
          </Button>
          <Button
            variant="outlined"
            startIcon={copyState === 'copied' ? <CheckIcon /> : <ContentCopyIcon />}
            onClick={async () => setCopyState(await copyStreamLink(link.stream_url) ? 'copied' : 'failed')}
            sx={{ minHeight: 44 }}
          >
            {copyState === 'copied' ? 'Copied' : 'Copy stream link'}
          </Button>
          {copyState === 'failed' ? (
            <TextField
              label="Stream link"
              value={link.stream_url}
              InputProps={{ readOnly: true }}
              onFocus={(event) => event.target.select()}
              helperText="Select and copy this link manually."
              fullWidth
            />
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
