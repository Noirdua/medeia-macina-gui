import { memo } from 'react'
import {
  Button,
  Chip,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { AutoAwesome as AutoAwesomeIcon } from '@mui/icons-material'
import BulkAdvancedPanel from './BulkAdvancedPanel'
import type { TagTemplatePreviewItem } from '../types'

type Props = {
  selectedIndices: number[]
  toggleRow: (index: number) => void
  clearSelection: () => void
  bulkModeCount: number
  activeBulkMode: 'tags' | 'urls' | 'advanced'
  setBulkActionMode: React.Dispatch<React.SetStateAction<'tags' | 'urls' | 'advanced'>>
  bulkTagEditable: boolean
  bulkUrlEditable: boolean
  bulkTagMode: 'add' | 'delete'
  setBulkTagMode: React.Dispatch<React.SetStateAction<'add' | 'delete'>>
  bulkTagDraft: string
  setBulkTagDraft: React.Dispatch<React.SetStateAction<string>>
  editBulkTags: (action: 'add' | 'delete', tags: string[]) => void | Promise<void>
  bulkUrlAction: 'add' | 'delete'
  setBulkUrlAction: React.Dispatch<React.SetStateAction<'add' | 'delete'>>
  bulkUrlDraft: string
  setBulkUrlDraft: React.Dispatch<React.SetStateAction<string>>
  editBulkUrls: (action: 'add' | 'delete', urls: string[]) => void | Promise<void>
  advancedAction: 'add' | 'delete'
  setAdvancedAction: React.Dispatch<React.SetStateAction<'add' | 'delete'>>
  advancedTemplates: string
  setAdvancedTemplates: React.Dispatch<React.SetStateAction<string>>
  advancedPreview: { action?: string; items?: TagTemplatePreviewItem[] } | null
  advancedLoading: boolean
  advancedApplying: boolean
  applyAdvancedTags: () => void | Promise<void>
  bulkDeleteEditable: boolean
  busy: string
  setDeleteKind: React.Dispatch<React.SetStateAction<'file' | 'hydrus' | 'hydrus-bulk'>>
  setDeleteBulkIndices: React.Dispatch<React.SetStateAction<number[]>>
  setDeleteDialogOpen: React.Dispatch<React.SetStateAction<boolean>>
  onScrapeSelected?: () => void | Promise<void>
}

const MAX_SELECTION_CHIPS = 24

function BulkActionPanel({
  selectedIndices,
  toggleRow,
  clearSelection,
  bulkModeCount,
  activeBulkMode,
  setBulkActionMode,
  bulkTagEditable,
  bulkUrlEditable,
  bulkTagMode,
  setBulkTagMode,
  bulkTagDraft,
  setBulkTagDraft,
  editBulkTags,
  bulkUrlAction,
  setBulkUrlAction,
  bulkUrlDraft,
  setBulkUrlDraft,
  editBulkUrls,
  advancedAction,
  setAdvancedAction,
  advancedTemplates,
  setAdvancedTemplates,
  advancedPreview,
  advancedLoading,
  advancedApplying,
  applyAdvancedTags,
  bulkDeleteEditable,
  busy,
  setDeleteKind,
  setDeleteBulkIndices,
  setDeleteDialogOpen,
  onScrapeSelected,
}: Props) {
  return (
    <Paper variant="outlined" sx={{ mb: 1.5, p: 2, borderColor: 'primary.main' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center' }}>
          <Typography variant="subtitle2">
            Bulk actions for {selectedIndices.length} selected row{selectedIndices.length === 1 ? '' : 's'}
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
        <Stack direction="row" spacing={0.75}>
          {bulkTagEditable && onScrapeSelected ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AutoAwesomeIcon fontSize="small" />}
              disabled={busy === 'run'}
              onClick={() => void onScrapeSelected()}
            >
              Scrape metadata
            </Button>
          ) : null}
          <Button size="small" onClick={clearSelection}>Clear selection</Button>
        </Stack>
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ alignItems: { md: 'center' } }}>
        {bulkModeCount > 1 ? (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={activeBulkMode}
            onChange={(_, value) => { if (value) setBulkActionMode(value) }}
          >
            {bulkTagEditable ? <ToggleButton value="tags">Tags</ToggleButton> : null}
            {bulkUrlEditable ? <ToggleButton value="urls">URLs</ToggleButton> : null}
            {bulkTagEditable ? <ToggleButton value="advanced">Advanced</ToggleButton> : null}
          </ToggleButtonGroup>
        ) : null}
        {activeBulkMode === 'tags' && bulkTagEditable ? (
          <>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={bulkTagMode}
              onChange={(_, value) => { if (value) setBulkTagMode(value) }}
            >
              <ToggleButton value="add">Add</ToggleButton>
              <ToggleButton value="delete">Remove</ToggleButton>
            </ToggleButtonGroup>
            <TextField
              size="small"
              label={bulkTagMode === 'add' ? 'Add tag to selected rows' : 'Remove tag from selected rows'}
              placeholder="namespace:value"
              value={bulkTagDraft}
              onChange={(event) => setBulkTagDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && bulkTagDraft.trim()) {
                  void editBulkTags(bulkTagMode, [bulkTagDraft.trim()])
                }
              }}
              sx={{ flex: 1 }}
            />
            <Button
              variant="contained"
              disabled={!bulkTagDraft.trim() || busy === 'bulk-tags'}
              onClick={() => void editBulkTags(bulkTagMode, [bulkTagDraft.trim()])}
            >
              {busy === 'bulk-tags' ? 'Working…' : bulkTagMode === 'add' ? 'Add tag' : 'Remove tag'}
            </Button>
          </>
        ) : activeBulkMode === 'urls' && bulkUrlEditable ? (
          <>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={bulkUrlAction}
              onChange={(_, value) => { if (value) setBulkUrlAction(value) }}
            >
              <ToggleButton value="add">Add</ToggleButton>
              <ToggleButton value="delete">Remove</ToggleButton>
            </ToggleButtonGroup>
            <TextField
              size="small"
              label={bulkUrlAction === 'add' ? 'Add URL to selected rows' : 'Remove URL from selected rows'}
              placeholder="https://example.com/..."
              value={bulkUrlDraft}
              onChange={(event) => setBulkUrlDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && bulkUrlDraft.trim()) {
                  void editBulkUrls(bulkUrlAction, [bulkUrlDraft.trim()])
                }
              }}
              sx={{ flex: 1 }}
            />
            <Button
              variant="contained"
              disabled={!bulkUrlDraft.trim() || busy === 'bulk-urls'}
              onClick={() => void editBulkUrls(bulkUrlAction, [bulkUrlDraft.trim()])}
            >
              {busy === 'bulk-urls' ? 'Working…' : bulkUrlAction === 'add' ? 'Add URL' : 'Remove URL'}
            </Button>
          </>
        ) : activeBulkMode === 'advanced' && bulkTagEditable ? (
          <>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={advancedAction}
              onChange={(_, value) => { if (value) setAdvancedAction(value) }}
            >
              <ToggleButton value="add">Add tags</ToggleButton>
              <ToggleButton value="delete">Remove tags</ToggleButton>
            </ToggleButtonGroup>
            <Button
              variant="contained"
              disabled={
                advancedApplying
                || advancedLoading
                || !advancedTemplates.trim()
                || !advancedPreview?.items?.some((item) => (item.resolved?.length || 0) > 0)
              }
              onClick={() => void applyAdvancedTags()}
            >
              {advancedApplying ? 'Applying…' : 'Apply advanced tags'}
            </Button>
          </>
        ) : null}
        {bulkDeleteEditable ? (
          <Button
            variant="outlined"
            color="error"
            disabled={busy !== '' || !selectedIndices.length}
            onClick={() => {
              setDeleteKind('hydrus-bulk')
              setDeleteBulkIndices([...selectedIndices])
              setDeleteDialogOpen(true)
            }}
          >
            Delete selected
          </Button>
        ) : null}
      </Stack>
      {activeBulkMode === 'advanced' && bulkTagEditable ? (
        <BulkAdvancedPanel
          advancedTemplates={advancedTemplates}
          setAdvancedTemplates={setAdvancedTemplates}
          advancedLoading={advancedLoading}
          advancedApplying={advancedApplying}
          advancedPreview={advancedPreview}
          applyAdvancedTags={applyAdvancedTags}
        />
      ) : null}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        Bulk actions apply to all selected rows. Title tags can be added or renamed in bulk/advanced templates but cannot be deleted or left blank; delete runs Hydrus super delete (including trash).
      </Typography>
    </Paper>
  )
}

export default memo(BulkActionPanel)
