import test from 'node:test'
import assert from 'node:assert/strict'
import { jobListEqual, jobSnapshotEqual } from '../src/lib/jobEquality.ts'

function makeJob(overrides = {}) {
  return {
    job_id: 'job-1',
    number: 28,
    status: 'running',
    command: 'file -download -url https://example.com/1.mp3',
    error: '',
    percent: 42,
    status_text: 'downloading 67/574',
    stages: [{ index: 0, label: 'download', status: 'downloading', percent: 42, done: 67, total: 574, state: 'running' }],
    transfers: [{ label: 'track-1.mp3', completed: 512, total: 1024, percent: 50, state: 'running' }],
    logs: 'started',
    updated: 1700000000,
    ...overrides,
  }
}

test('jobSnapshotEqual returns true for structurally identical clones', () => {
  const a = makeJob()
  const b = makeJob()
  assert.equal(jobSnapshotEqual(a, b), true)
  assert.equal(jobSnapshotEqual(null, null), true)
  assert.equal(jobSnapshotEqual(a, null), false)
})

test('jobSnapshotEqual detects progress, stage, transfer, and log changes', () => {
  const base = makeJob()
  assert.equal(jobSnapshotEqual(base, makeJob({ percent: 43 })), false)
  assert.equal(jobSnapshotEqual(base, makeJob({ status_text: 'downloading 68/574' })), false)
  assert.equal(jobSnapshotEqual(base, makeJob({ logs: 'started\ndone' })), false)
  assert.equal(jobSnapshotEqual(base, makeJob({
    stages: [{ index: 0, label: 'download', status: 'downloading', percent: 43, done: 68, total: 574, state: 'running' }],
  })), false)
  assert.equal(jobSnapshotEqual(base, makeJob({
    transfers: [{ label: 'track-1.mp3', completed: 1024, total: 1024, percent: 100, state: 'done' }],
  })), false)
})

test('jobListEqual compares lists element-by-element', () => {
  const listA = [makeJob({ job_id: 'a' }), makeJob({ job_id: 'b' })]
  const listB = [makeJob({ job_id: 'a' }), makeJob({ job_id: 'b' })]
  const listC = [makeJob({ job_id: 'a' }), makeJob({ job_id: 'b', percent: 99 })]
  assert.equal(jobListEqual(listA, listB), true)
  assert.equal(jobListEqual(listA, listC), false)
  assert.equal(jobListEqual(listA, listA.slice(0, 1)), false)
})
