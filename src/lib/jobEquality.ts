// Pure structural equality helpers for job polling snapshots so unchanged polls
// do not trigger full-page React re-renders. Kept free of React/MUI imports for node --test.
import type { JobSnapshot, JobStage, JobTransfer } from '../types'

function stagesEqual(a?: readonly JobStage[], b?: readonly JobStage[]): boolean {
  if (a === b) return true
  const left = a || []
  const right = b || []
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    const x = left[i]
    const y = right[i]
    if (
      x.index !== y.index
      || x.label !== y.label
      || x.status !== y.status
      || x.percent !== y.percent
      || x.done !== y.done
      || x.total !== y.total
      || x.state !== y.state
    ) {
      return false
    }
  }
  return true
}

function transfersEqual(a?: readonly JobTransfer[], b?: readonly JobTransfer[]): boolean {
  if (a === b) return true
  const left = a || []
  const right = b || []
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    const x = left[i]
    const y = right[i]
    if (
      x.label !== y.label
      || x.completed !== y.completed
      || x.total !== y.total
      || x.percent !== y.percent
      || x.state !== y.state
      || x.path !== y.path
    ) {
      return false
    }
  }
  return true
}

export function jobSnapshotEqual(a: JobSnapshot | null | undefined, b: JobSnapshot | null | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.job_id === b.job_id
    && a.number === b.number
    && a.status === b.status
    && a.command === b.command
    && a.error === b.error
    && a.percent === b.percent
    && a.status_text === b.status_text
    && a.logs === b.logs
    && a.updated === b.updated
    && a.finished === b.finished
    && (a.result?.rows?.length ?? 0) === (b.result?.rows?.length ?? 0)
    && a.result?.title === b.result?.title
    && stagesEqual(a.stages, b.stages)
    && transfersEqual(a.transfers, b.transfers)
  )
}

export function jobListEqual(prev: readonly JobSnapshot[], next: readonly JobSnapshot[]): boolean {
  if (prev === next) return true
  if (prev.length !== next.length) return false
  for (let i = 0; i < prev.length; i += 1) {
    if (!jobSnapshotEqual(prev[i], next[i])) return false
  }
  return true
}
