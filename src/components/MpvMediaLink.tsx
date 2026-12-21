import { Link, Tooltip } from '@mui/material'
import { fileViewUrl, isLocalPath, isMpvPlayableTarget } from '../lib/api'

export type PlaybackMeta = {
  title?: string
  instance?: string
  hash?: string
  mime?: string
  ext?: string
}

type Props = {
  path: string
  meta?: PlaybackMeta
  apiUrl: string
  token: string
  online: boolean
  available?: boolean
  busy?: boolean
  onPlay: (path: string, meta?: PlaybackMeta) => void
}

export default function MpvMediaLink({ path, meta, apiUrl, token, online, available = true, busy = false, onPlay }: Props) {
  if (available && online && isMpvPlayableTarget(path, meta?.mime, meta?.ext)) {
    return (
      <Tooltip title="Play in mpv">
        <Link
          component="button"
          type="button"
          onClick={(event) => { event.preventDefault(); onPlay(path, meta) }}
          sx={{ wordBreak: 'break-all', textAlign: 'left', cursor: busy ? 'progress' : 'pointer' }}
        >
          {path}
        </Link>
      </Tooltip>
    )
  }
  if (isLocalPath(path)) {
    return (
      <Link href={fileViewUrl(apiUrl, token, path)} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>
        {path}
      </Link>
    )
  }
  if (/^https?:\/\//i.test(path)) {
    return (
      <Link href={path} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>
        {path}
      </Link>
    )
  }
  return <>{path}</>
}
