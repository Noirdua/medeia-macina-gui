import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import {
  ExpandMore as ExpandMoreIcon,
  Tune as TuneIcon,
} from '@mui/icons-material'
import type { CommandArg, CommandInfo } from '../types'

type Props = {
  commands: CommandInfo[]
  builderName: string
  selectBuilderCommand: (name: string) => void
  builderSelection: string
  setBuilderSelection: React.Dispatch<React.SetStateAction<string>>
  builderInfo: CommandInfo | null
  builderArgs: CommandArg[]
  builderFlags: Record<string, boolean>
  setBuilderFlags: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  builderValues: Record<string, string>
  setBuilderValues: React.Dispatch<React.SetStateAction<Record<string, string>>>
  builderExtra: string
  setBuilderExtra: React.Dispatch<React.SetStateAction<string>>
  builtFromBuilder: () => string
  setCommand: React.Dispatch<React.SetStateAction<string>>
  runBuilt: () => void | Promise<void>
  online: boolean
  busy: string
}

export default function CommandBuilderAccordion({
  commands,
  builderName,
  selectBuilderCommand,
  builderSelection,
  setBuilderSelection,
  builderInfo,
  builderArgs,
  builderFlags,
  setBuilderFlags,
  builderValues,
  setBuilderValues,
  builderExtra,
  setBuilderExtra,
  builtFromBuilder,
  setCommand,
  runBuilt,
  online,
  busy,
}: Props) {
  return (
    <Accordion defaultExpanded disableGutters sx={{ mb: 1.5, '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <TuneIcon fontSize="small" />
          <Typography variant="subtitle2">Command builder</Typography>
          <Typography variant="caption" color="text.secondary">Every CLI cmdlet and option</Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <TextField select size="small" label="Command" value={builderName} onChange={(event) => selectBuilderCommand(event.target.value)} sx={{ minWidth: 280 }}>
            <MenuItem value="">Choose a command…</MenuItem>
            {commands.map((item) => (
              <MenuItem key={item.name} value={item.name}>
                {item.name}{item.summary ? ` — ${item.summary}` : ''}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label="Pipe selection (optional)"
            placeholder="@1 |"
            value={builderSelection}
            onChange={(event) => setBuilderSelection(event.target.value)}
            sx={{ minWidth: 180 }}
          />
        </Stack>
        {builderInfo ? (
          <>
            <Typography variant="body2" sx={{ mt: 1.5 }}>{builderInfo.summary}</Typography>
            {builderInfo.usage ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                {builderInfo.usage}
              </Typography>
            ) : null}
            {builderArgs.length ? (
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
                {builderArgs.map((arg) => {
                  const key = arg.name
                  const label = `${String(key).replace(/^-+/, '')}${arg.required ? ' *' : ''}${arg.variadic ? ' (list)' : ''}`
                  if (String(arg.type).toLowerCase() === 'flag') {
                    return (
                      <FormControlLabel
                        key={key}
                        control={
                          <Checkbox
                            size="small"
                            checked={Boolean(builderFlags[key])}
                            onChange={(event) => setBuilderFlags((prev) => ({ ...prev, [key]: event.target.checked }))}
                          />
                        }
                        label={label}
                      />
                    )
                  }
                  if (arg.choices?.length) {
                    return (
                      <TextField
                        key={key}
                        select
                        size="small"
                        label={label}
                        value={builderValues[key] || ''}
                        onChange={(event) => setBuilderValues((prev) => ({ ...prev, [key]: event.target.value }))}
                        helperText={arg.description}
                      >
                        <MenuItem value="">(none)</MenuItem>
                        {arg.choices.map((choice) => <MenuItem key={choice} value={choice}>{choice}</MenuItem>)}
                      </TextField>
                    )
                  }
                  return (
                    <TextField
                      key={key}
                      size="small"
                      label={label}
                      value={builderValues[key] || ''}
                      onChange={(event) => setBuilderValues((prev) => ({ ...prev, [key]: event.target.value }))}
                      helperText={arg.description}
                      multiline={key === 'query'}
                      minRows={key === 'query' ? 2 : undefined}
                    />
                  )
                })}
              </Box>
            ) : null}
            <TextField
              size="small"
              label="Extra arguments"
              placeholder="quoted positional values or flags"
              value={builderExtra}
              onChange={(event) => setBuilderExtra(event.target.value)}
              sx={{ mt: 1.5 }}
              fullWidth
              helperText="Appended verbatim, e.g. a tag list or leaf command value."
            />
            {builderInfo.examples?.length ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, wordBreak: 'break-all' }}>
                Examples: {builderInfo.examples.slice(0, 3).join('   •   ')}
              </Typography>
            ) : null}
            <Box component="pre" sx={{ mt: 1.5, mb: 0, p: 1.5, borderRadius: 1, bgcolor: 'action.hover', fontSize: 12, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
              {builtFromBuilder()}
            </Box>
            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
              <Button variant="outlined" onClick={() => setCommand(builtFromBuilder())} disabled={!builtFromBuilder()}>Use command</Button>
              <Button variant="contained" onClick={() => void runBuilt()} disabled={!online || !builtFromBuilder() || busy === 'run'}>Run</Button>
            </Stack>
          </>
        ) : null}
      </AccordionDetails>
    </Accordion>
  )
}
