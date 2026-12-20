import {
  Box,
  Chip,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import type { TagTemplatePreviewItem } from '../types'

const ADVANCED_TAG_EXAMPLES = [
  "slug:replace($(title), ' ', _)",
  "code:padding(2, $(episode))",
  'short:left($(title), 20)',
  "channel:regex($(channel), '^kabbalah ', '')",
  'track:$(#)',
  'name:trim($(title))',
]

type Props = {
  advancedTemplates: string
  setAdvancedTemplates: React.Dispatch<React.SetStateAction<string>>
  advancedLoading: boolean
  advancedApplying: boolean
  advancedPreview: { action?: string; items?: TagTemplatePreviewItem[] } | null
  applyAdvancedTags: () => void | Promise<void>
}

export default function BulkAdvancedPanel({
  advancedTemplates,
  setAdvancedTemplates,
  advancedLoading,
  advancedApplying,
  advancedPreview,
  applyAdvancedTags,
}: Props) {
  return (
    <Box sx={{ mt: 1.5 }}>
      <TextField
        multiline
        minRows={2}
        maxRows={8}
        size="small"
        label="Advanced tag template commands (one per line)"
        placeholder={"slug:replace($(title), ' ', _)\ncode:padding(2, $(episode))\nshort:left($(title), 20)"}
        value={advancedTemplates}
        onChange={(event) => setAdvancedTemplates(event.target.value)}
        fullWidth
        helperText={'One template per line or comma-separated outside parentheses; quote values containing commas like title:"this and that, dfe". Supports $(namespace), $(#), column(), replace(), regex()/sub(), left(), right(), cutleft(), cutright(), trim(), padding(), default(), increment(), index(), date(), if(), if2(), slug(), lower(), upper(), caps()'}
      />
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 0.75, alignItems: 'center' }}>
        <Typography variant="caption" color="text.secondary">Examples:</Typography>
        {ADVANCED_TAG_EXAMPLES.map((example) => (
          <Chip
            key={example}
            size="small"
            label={example}
            onClick={() => setAdvancedTemplates((prev) => (prev.trim() ? `${prev.trim()}\n${example}` : example))}
            sx={{ cursor: 'pointer', fontFamily: 'monospace' }}
          />
        ))}
      </Stack>
      {advancedLoading ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25 }}>
          Calculating before/after preview…
        </Typography>
      ) : advancedPreview?.items?.length ? (
        <Paper variant="outlined" sx={{ mt: 1.25, maxHeight: 340, overflow: 'auto' }}>
          {advancedPreview.items.map((item) => {
            const before = item.before || []
            const after = item.after || []
            const addedLower = new Set((item.added || []).map((tag) => tag.toLowerCase()))
            const removedLower = new Set((item.removed || []).map((tag) => tag.toLowerCase()))
            return (
              <Box
                key={`${item.instance || 'store'}-${item.hash || item.index}`}
                sx={{ p: 1.5, borderBottom: '1px solid rgba(255,255,255,0.06)', '&:last-of-type': { borderBottom: 'none' } }}
              >
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center' }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    @{item.index} {item.title || item.hash?.slice(0, 12) || ''}
                  </Typography>
                  {item.added?.length ? <Chip size="small" color="success" label={`+${item.added.length}`} /> : null}
                  {item.removed?.length ? <Chip size="small" color="error" label={`-${item.removed.length}`} /> : null}
                  {item.resolved?.length ? (
                    <Typography variant="caption" color="text.secondary">
                      Resolved: {item.resolved.join(', ')}
                    </Typography>
                  ) : null}
                </Stack>
                {item.unresolved?.length ? (
                  <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 0.5 }}>
                    Unresolved: {item.unresolved.join(', ')}
                  </Typography>
                ) : null}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 1 }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>Before</Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {before.length ? before.map((tag) => (
                        <Chip
                          key={`before-${tag}`}
                          size="small"
                          label={tag}
                          color={removedLower.has(tag.toLowerCase()) ? 'error' : 'default'}
                          variant={removedLower.has(tag.toLowerCase()) ? 'filled' : 'outlined'}
                        />
                      )) : <Typography variant="caption" color="text.secondary">(no tags)</Typography>}
                    </Box>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>After</Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {after.length ? after.map((tag) => (
                        <Chip
                          key={`after-${tag}`}
                          size="small"
                          label={tag}
                          color={addedLower.has(tag.toLowerCase()) ? 'success' : 'default'}
                          variant={addedLower.has(tag.toLowerCase()) ? 'filled' : 'outlined'}
                        />
                      )) : <Typography variant="caption" color="text.secondary">(no tags)</Typography>}
                    </Box>
                  </Box>
                </Box>
              </Box>
            )
          })}
        </Paper>
      ) : null}
    </Box>
  )
}
