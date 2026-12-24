import { useEffect, useState } from 'react'
import { postApi } from '../lib/api'
import type { JobSnapshot, PluginInfo, UrlStageResult } from '../types'

type Options = {
  apiUrl: string
  token: string
  plugins: PluginInfo[]
  defaultStore?: string
  setCommand: React.Dispatch<React.SetStateAction<string>>
  setBusy: React.Dispatch<React.SetStateAction<string>>
  setError: React.Dispatch<React.SetStateAction<string>>
  registerJob: (job: JobSnapshot) => void
}

export function parseMultiUrlList(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const token of String(text || '').split(/[\n,]+/)) {
    const value = token.trim()
    if (!value || seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

export default function useMultiUrl({
  apiUrl,
  token,
  plugins,
  defaultStore = 'hydrusnetwork',
  setCommand,
  setBusy,
  setError,
  registerJob,
}: Options) {
  const [multiUrls, setMultiUrls] = useState('')
  const [multiMerge, setMultiMerge] = useState(true)
  const [multiFormat, setMultiFormat] = useState('auto')
  const [multiOutputPath, setMultiOutputPath] = useState('')
  const [multiDelete, setMultiDelete] = useState(false)
  const [multiDuplicatePolicy, setMultiDuplicatePolicy] = useState('ignore')
  const [multiUrlStage, setMultiUrlStage] = useState<UrlStageResult | null>(null)
  const [multiUrlStagedSelected, setMultiUrlStagedSelected] = useState<Set<number>>(new Set())
  const [multiUrlStaging, setMultiUrlStaging] = useState(false)
  const [multiPlugin, setMultiPlugin] = useState('')
  const [multiInstance, setMultiInstance] = useState('')
  const [multiTags, setMultiTags] = useState('')
  const [multiPicking, setMultiPicking] = useState(false)

  const instancesFor = (name: string) => plugins.find((item) => item.name === name)?.instances || []

  function multiPluginChange(name: string) {
    setMultiPlugin(name)
    setMultiInstance(instancesFor(name)[0] || '')
    setMultiTags('')
  }

  async function pickMultiOutput() {
    setMultiPicking(true)
    setError('')
    try {
      const ext = multiFormat === 'auto' ? 'mka' : multiFormat
      const data = await postApi(apiUrl, '/dialog/pick', {
        mode: 'save',
        title: 'Save merged output file',
        initial: multiOutputPath.trim(),
        default_name: `merged.${ext}`,
        default_ext: `.${ext}`,
      }, token)
      if (!data.cancelled && data.path) setMultiOutputPath(String(data.path))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setMultiPicking(false)
    }
  }

  async function stageMultiUrls() {
    const urls = parseMultiUrlList(multiUrls)
    if (!urls.length) return
    setMultiUrlStaging(true)
    setError('')
    try {
      const data = await postApi(apiUrl, '/urls/stage', { urls }, token) as UrlStageResult
      setMultiUrlStage(data)
      setMultiUrlStagedSelected(new Set(
        (data.urls || [])
          .filter((entry) => entry.available !== false)
          .map((entry) => Number(entry.index)),
      ))
    } catch (err) {
      setMultiUrlStage(null)
      setMultiUrlStagedSelected(new Set())
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setMultiUrlStaging(false)
    }
  }

  function toggleMultiUrlStaged(index: number) {
    setMultiUrlStagedSelected((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  function builtMultiCommand(): string {
    const stagedEntries = multiUrlStage?.urls || []
    const urls = multiUrlStage
      ? stagedEntries
        .filter((entry) => multiUrlStagedSelected.has(Number(entry.index)))
        .map((entry) => entry.url)
      : parseMultiUrlList(multiUrls)
    if (!urls.length) return ''
    const quoted = (value: string) => `"${value.replace(/"/g, '')}"`
    const downloadStage = `file -download -url ${quoted(urls.join(','))} -query ${quoted(`duplicate:${multiDuplicatePolicy}`)}`
    const stages: string[] = [downloadStage]
    if (multiMerge) {
      let mergeStage = 'file -merge'
      if (multiFormat && multiFormat !== 'auto') mergeStage += ` -format ${multiFormat}`
      if (multiOutputPath.trim()) mergeStage += ` -path ${quoted(multiOutputPath.trim())}`
      if (multiDelete) mergeStage += ' -delete'
      stages.push(mergeStage)
    }
    if (multiPlugin) {
      let addStage = `file -add -plugin ${quoted(multiPlugin)}`
      if (multiInstance) addStage += ` -instance ${quoted(multiInstance)}`
      stages.push(addStage)
      const tagsAllowed = Boolean(plugins.find((item) => item.name === multiPlugin)?.supports_tags)
      const tags = tagsAllowed
        ? multiTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
        : []
      if (tags.length && multiInstance) {
        stages.push(`metadata -add -instance ${quoted(multiInstance)} -tag ${quoted(tags.join(','))}`)
      }
    }
    return stages.join(' | ')
  }

  async function runMultiPipeline() {
    const built = builtMultiCommand()
    if (!built) return
    setCommand(built)
    setBusy('run')
    setError('')
    try {
      const start = await postApi(apiUrl, '/run', { command: built }, token)
      registerJob(start as JobSnapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    if (multiPlugin) return
    const preferred = plugins.find((item) => item.name === defaultStore)
      || plugins.find((item) => (item.cmdlets || []).includes('add-file'))
    if (!preferred) return
    setMultiPlugin(preferred.name)
    setMultiInstance(preferred.instances?.[0] || '')
  }, [plugins, multiPlugin, defaultStore])

  const multiUrlValues = parseMultiUrlList(multiUrls)
  const multiStagedEntries = multiUrlStage?.urls || []
  const multiStagedSelectedCount = multiStagedEntries.filter((entry) => multiUrlStagedSelected.has(Number(entry.index))).length
  const allMultiStagedSelected = multiStagedEntries.length > 0 && multiStagedSelectedCount === multiStagedEntries.length
  const someMultiStagedSelected = multiStagedSelectedCount > 0 && !allMultiStagedSelected
  const multiInstanceChoices = instancesFor(multiPlugin)
  const multiTagsAllowed = Boolean(plugins.find((item) => item.name === multiPlugin)?.supports_tags)

  return {
    multiUrls,
    setMultiUrls,
    multiMerge,
    setMultiMerge,
    multiFormat,
    setMultiFormat,
    multiOutputPath,
    setMultiOutputPath,
    multiDelete,
    setMultiDelete,
    multiDuplicatePolicy,
    setMultiDuplicatePolicy,
    multiUrlStage,
    setMultiUrlStage,
    multiUrlStagedSelected,
    setMultiUrlStagedSelected,
    multiUrlStaging,
    multiPlugin,
    setMultiPlugin,
    multiInstance,
    setMultiInstance,
    multiTags,
    setMultiTags,
    multiPicking,
    multiPluginChange,
    pickMultiOutput,
    stageMultiUrls,
    toggleMultiUrlStaged,
    builtMultiCommand,
    runMultiPipeline,
    multiUrlValues,
    multiStagedEntries,
    multiStagedSelectedCount,
    allMultiStagedSelected,
    someMultiStagedSelected,
    multiInstanceChoices,
    multiTagsAllowed,
  }
}
