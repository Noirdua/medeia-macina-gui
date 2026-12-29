import { useCallback, useEffect, useRef, useState } from 'react'
import { authHeaders } from '../lib/api'
import { jobListEqual, jobSnapshotEqual } from '../lib/jobEquality'
import type { JobSnapshot, ResultPayload } from '../types'

type Options = {
  online: boolean
  apiUrl: string
  token: string
  onCompletedResult: (result: ResultPayload, jobId?: string) => void
  onFailed: (message: string) => void
}

export default function useJobs({ online, apiUrl, token, onCompletedResult, onFailed }: Options) {
  const [job, setJob] = useState<JobSnapshot | null>(null)
  const [jobs, setJobs] = useState<JobSnapshot[]>([])
  const [jobsOpen, setJobsOpen] = useState(false)
  const [selectedJobId, setSelectedJobId] = useState('')
  const [jobDetail, setJobDetail] = useState<JobSnapshot | null>(null)
  const latestJobIdRef = useRef('')
  const lastHandledJobRef = useRef('')
  const selectedJobIdRef = useRef('')
  const jobsOpenRef = useRef(false)
  const wakePollRef = useRef<(() => void) | null>(null)
  const completedRef = useRef(onCompletedResult)
  const failedRef = useRef(onFailed)
  completedRef.current = onCompletedResult
  failedRef.current = onFailed

  const registerJob = useCallback((start: JobSnapshot) => {
    const jobId = start.job_id
    if (!jobId) return
    latestJobIdRef.current = jobId
    selectedJobIdRef.current = jobId
    setSelectedJobId(jobId)
    setJob(start)
    setJobDetail(start)
    setJobs((prev) => [start, ...prev.filter((item) => item.job_id !== jobId)])
    wakePollRef.current?.()
  }, [])

  const loadJobDetail = useCallback(async (jobId: string) => {
    setSelectedJobId(jobId)
    selectedJobIdRef.current = jobId
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/job/${jobId}`, {
        headers: authHeaders(token),
      })
      if (response.ok) {
        const nextDetail = await response.json() as JobSnapshot
        setJobDetail((prev) => (jobSnapshotEqual(prev, nextDetail) ? prev : nextDetail))
      }
    } catch {
      // keep previous detail; polling will retry
    }
  }, [apiUrl, token])

  const openJobs = useCallback(() => {
    setJobsOpen(true)
    jobsOpenRef.current = true
    const target = selectedJobIdRef.current || latestJobIdRef.current || jobs[0]?.job_id || ''
    if (target) void loadJobDetail(target)
    wakePollRef.current?.()
  }, [jobs, loadJobDetail])

  const closeJobs = useCallback(() => {
    setJobsOpen(false)
    jobsOpenRef.current = false
  }, [])

  const clearJobsHistory = useCallback(async () => {
    const base = apiUrl.replace(/\/+$/, '')
    const response = await fetch(`${base}/jobs/clear`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({}),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.ok === false) {
      throw new Error(data.error || `Could not clear job history (${response.status})`)
    }
    const remaining: JobSnapshot[] = Array.isArray(data.jobs) ? data.jobs : []
    setJobs((prev) => (jobListEqual(prev, remaining) ? prev : remaining))
    const selected = selectedJobIdRef.current
    if (selected && !remaining.some((item) => item.job_id === selected)) {
      selectedJobIdRef.current = ''
      latestJobIdRef.current = ''
      setSelectedJobId('')
      setJobDetail(null)
      setJob(null)
    } else if (selected) {
      void loadJobDetail(selected)
    }
    return data
  }, [apiUrl, token, loadJobDetail])

  useEffect(() => {
    if (!online) return
    const ACTIVE_POLL_MS = 900
    const IDLE_POLL_MS = 5000
    let cancelled = false
    let inFlight = false
    let pendingWake = false
    let timer: number | undefined
    const base = apiUrl.replace(/\/+$/, '')

    function scheduleNext(delayMs: number) {
      if (cancelled) return
      if (timer !== undefined) window.clearTimeout(timer)
      timer = window.setTimeout(() => void pollJobs(), delayMs)
    }

    async function pollJobs() {
      if (cancelled) return
      if (inFlight) {
        pendingWake = true
        return
      }
      inFlight = true
      let hasActive = false
      try {
        const response = await fetch(`${base}/jobs`, { headers: authHeaders(token) })
        if (!response.ok) return
        const data = await response.json().catch(() => ({}))
        if (cancelled || !Array.isArray(data.jobs)) return
        const list: JobSnapshot[] = data.jobs
        hasActive = list.some((item) => item.status !== 'completed' && item.status !== 'failed')
        setJobs((prev) => {
          const previous = new Map(prev.map((item) => [item.job_id, item]))
          const merged = list.map((item) => {
            const old = previous.get(item.job_id)
            if (!old) return item
            const candidate = { ...old, ...item }
            return jobSnapshotEqual(old, candidate) ? old : candidate
          })
          return jobListEqual(prev, merged) ? prev : merged
        })
        const latestId = latestJobIdRef.current
        const latest = list.find((item) => item.job_id === latestId)
        if (latest && latest.status !== 'completed' && latest.status !== 'failed') {
          setJob((prev) => {
            const candidate = prev && prev.job_id === latestId ? { ...prev, ...latest } : latest
            return jobSnapshotEqual(prev, candidate) ? prev : candidate
          })
        }
        if (latest && (latest.status === 'completed' || latest.status === 'failed')) {
          const key = `${latestId}:${latest.status}:${latest.updated || ''}`
          if (lastHandledJobRef.current !== key) {
            lastHandledJobRef.current = key
            const detailResponse = await fetch(`${base}/job/${latestId}`, { headers: authHeaders(token) })
            if (detailResponse.ok && !cancelled) {
              const detail = await detailResponse.json().catch(() => ({})) as JobSnapshot
              setJob((prev) => (jobSnapshotEqual(prev, detail) ? prev : detail))
              if (selectedJobIdRef.current === latestId || !selectedJobIdRef.current) {
                setJobDetail((prev) => (jobSnapshotEqual(prev, detail) ? prev : detail))
              }
              if (detail.status === 'completed' && detail.result) {
                completedRef.current(detail.result, latestId)
              }
              if (detail.status === 'failed') {
                const prefix = detail.number ? `Job #${detail.number}: ` : ''
                failedRef.current(`${prefix}${detail.error || detail.result?.title || 'Pipeline failed'}`)
              }
            }
          }
        }
        const selectedId = selectedJobIdRef.current
        if (jobsOpenRef.current && selectedId) {
          const detailResponse = await fetch(`${base}/job/${selectedId}`, { headers: authHeaders(token) })
          if (detailResponse.ok && !cancelled) {
            const detail = await detailResponse.json().catch(() => ({})) as JobSnapshot
            setJobDetail((prev) => (jobSnapshotEqual(prev, detail) ? prev : detail))
          }
        }
      } catch {
        // polling is best-effort; next interval retries
      } finally {
        inFlight = false
        if (!cancelled) {
          if (pendingWake) {
            pendingWake = false
            void pollJobs()
          } else {
            scheduleNext(hasActive || jobsOpenRef.current ? ACTIVE_POLL_MS : IDLE_POLL_MS)
          }
        }
      }
    }

    wakePollRef.current = () => {
      if (cancelled) return
      if (timer !== undefined) {
        window.clearTimeout(timer)
        timer = undefined
      }
      void pollJobs()
    }

    void pollJobs()
    return () => {
      cancelled = true
      wakePollRef.current = null
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [online, apiUrl, token])

  return {
    job,
    setJob,
    jobs,
    setJobs,
    jobsOpen,
    selectedJobId,
    jobDetail,
    setJobDetail,
    registerJob,
    loadJobDetail,
    openJobs,
    closeJobs,
    clearJobsHistory,
  }
}
