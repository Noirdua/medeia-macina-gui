import React, { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import { BugReport as BugReportIcon, Check as CheckIcon, ContentCopy as ContentCopyIcon } from '@mui/icons-material'
import { fetchDebugMetadata, isHydrusDetailsTarget } from '../lib/debugMetadata'

type Props = {
  apiUrl: string
  token: string
  online: boolean
  hash: string
  instance: string
  plugin?: string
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

export default function DebugMetadataButton({ apiUrl, token, online, hash, instance, plugin }: Props) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchDebugMetadata(apiUrl, token, instance, hash)
      setText(JSON.stringify(data, null, 2))
    } catch (err) {
      setText('')
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hash, instance])

  if (!hash || !instance || !isHydrusDetailsTarget(plugin, instance)) return null

  const copy = async () => {
    if (!text) return
    if (await copyText(text)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    }
  }

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        startIcon={<BugReportIcon fontSize="small" />}
        disabled={!online}
        onClick={() => setOpen(true)}
        data-testid="debug-metadata-button"
      >
        Debug
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullScreen={fullScreen}
        fullWidth
        maxWidth="md"
        aria-labelledby="debug-metadata-title"
      >
        <DialogTitle id="debug-metadata-title" sx={{ pb: 0.5 }}>
          Hydrus metadata (debug)
          <Box sx={{ fontSize: 12, fontFamily: 'monospace', color: 'text.secondary', wordBreak: 'break-all' }}>
            {instance} · {hash}
          </Box>
        </DialogTitle>
        <DialogContent dividers sx={{ p: { xs: 1, sm: 2 }, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          {loading ? <Box sx={{ p: 1 }}>Loading raw metadata…</Box> : null}
          {error ? <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert> : null}
          {text ? (
            <Box
              component="pre"
              data-testid="debug-metadata-json"
              sx={{
                m: 0,
                p: 1,
                flex: 1,
                minHeight: 0,
                overflow: 'auto',
                WebkitOverflowScrolling: 'touch',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: { xs: 11, sm: 12.5 },
                lineHeight: 1.45,
                whiteSpace: 'pre',
                userSelect: 'text',
                WebkitUserSelect: 'text',
                bgcolor: 'action.hover',
                borderRadius: 1,
              }}
            >
              {text}
            </Box>
          ) : null}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
          <Button size="small" onClick={() => void load()} disabled={loading}>Refresh</Button>
          <Box sx={{ flex: 1 }} />
          <Button
            size="small"
            variant="contained"
            startIcon={copied ? <CheckIcon fontSize="small" /> : <ContentCopyIcon fontSize="small" />}
            onClick={() => void copy()}
            disabled={!text}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button size="small" onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
