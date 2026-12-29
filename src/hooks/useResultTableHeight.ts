import { useLayoutEffect, useState, type RefObject } from 'react'
import { computeResultTableMaxHeight } from '../lib/resultTableLayout'

/** Fit the results table into the space remaining below the controls, before the browser paints. */
export default function useResultTableHeight(ref: RefObject<HTMLDivElement>): number | undefined {
  const [maxHeight, setMaxHeight] = useState<number>()

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const card = el.closest<HTMLElement>('.MuiCard-root') ?? el.parentElement

    const update = () => {
      if (!el.getClientRects().length) return
      const rect = el.getBoundingClientRect()
      const next = computeResultTableMaxHeight({
        viewportHeight: document.documentElement.clientHeight || window.innerHeight,
        // Use the document position so scrolling the outer page on a small screen
        // does not change the table's height.
        tableTop: rect.top + window.scrollY,
        belowTable: card ? card.getBoundingClientRect().bottom - rect.bottom : 0,
      })
      setMaxHeight((previous) => previous === next ? previous : next)
    }

    update()

    let frame = 0
    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        update()
      })
    }

    const ancestors: HTMLElement[] = []
    for (let node: HTMLElement = el; node.parentElement && node !== document.body;) {
      node = node.parentElement
      if (node === document.body || node === document.documentElement) break
      ancestors.push(node)
    }

    const observed = new Set<Element>()
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    const syncObservers = () => {
      if (!resizeObserver) return
      // Only observe surrounding panels. Their heights are independent of the table,
      // and ignoring the table's own rows keeps scrolling and typing inexpensive.
      const surrounding = new Set<Element>()
      let child: Element = el
      for (const parent of ancestors) {
        for (const sibling of Array.from(parent.children)) {
          if (sibling !== child) surrounding.add(sibling)
        }
        child = parent
      }
      for (const item of observed) {
        if (!surrounding.has(item)) {
          resizeObserver.unobserve(item)
          observed.delete(item)
        }
      }
      for (const item of surrounding) {
        if (!observed.has(item)) {
          resizeObserver.observe(item)
          observed.add(item)
        }
      }
    }
    syncObservers()

    const mutationObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
      syncObservers()
      schedule()
    })
    for (const parent of ancestors) mutationObserver?.observe(parent, { childList: true })

    window.addEventListener('resize', update)
    window.visualViewport?.addEventListener('resize', schedule)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
      window.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('resize', schedule)
    }
  }, [ref])

  return maxHeight
}
