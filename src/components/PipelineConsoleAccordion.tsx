import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Button,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import {
  ExpandMore as ExpandMoreIcon,
  Terminal as TerminalIcon,
} from '@mui/icons-material'

type Props = {
  command: string
  builtCommand: () => string
  setCommand: React.Dispatch<React.SetStateAction<string>>
  runCommand: () => void | Promise<void>
  online: boolean
  busy: string
}

export default function PipelineConsoleAccordion({
  command,
  builtCommand,
  setCommand,
  runCommand,
  online,
  busy,
}: Props) {
  return (
    <Accordion defaultExpanded disableGutters sx={{ '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <TerminalIcon fontSize="small" />
          <Typography variant="subtitle2">Pipeline console</Typography>
          <Typography variant="caption" color="text.secondary">Edit or paste a full CLI pipeline</Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <TextField
          label="CLI pipeline"
          value={command || builtCommand()}
          onChange={(event) => setCommand(event.target.value)}
          fullWidth
          multiline
          minRows={2}
          sx={{ mb: 1.5, '& .MuiInputBase-input': { fontFamily: 'monospace', fontSize: 13 } }}
        />
        <Button variant="contained" onClick={() => void runCommand()} disabled={!online || !(command || builtCommand()) || busy === 'run'}>
          {busy === 'run' ? 'Running…' : 'Run pipeline'}
        </Button>
      </AccordionDetails>
    </Accordion>
  )
}
