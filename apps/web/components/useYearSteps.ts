import { useEffect, useMemo, useRef, useState } from 'react'
import type { SourceData } from '@/lib/geo'
import { countByYear, latestYears, yearSpan } from '@/lib/yearFilter'
import { stepIndex, stepsOf, type Step } from '@/lib/yearSteps'

export type RulerMode = 'seasons' | 'years'

/**
 * The picked years of the shown source (kept per source while the page is open) and the ruler over
 * them: the seasons of the year (all picked years together), or year by year through them. Returns
 * the sightings of the picked years, or of the step's year when year by year.
 */
export function useYearSteps(sourceId: string, data: SourceData) {
  const [yearChoice, setYearChoice] = useState<Record<string, number[]>>({})
  // a choice outside the data's years (a live source's range moves with the view) falls back to all
  const inRange = data.years ? (yearChoice[sourceId] ?? []).filter((y) => y >= data.years![0] && y <= data.years![1]) : []
  // to begin with: every year of the illustrative data, the latest 5 years of a real source
  const startYears = (first: number, last: number) => (sourceId === 'mock' ? yearSpan(first, last) : latestYears(first, last))
  const picked = data.years ? (inRange.length ? inRange : startYears(...data.years)) : null
  const pickedKey = picked?.join(',') ?? ''
  const setPicked = (years: number[]) => setYearChoice((c) => ({ ...c, [sourceId]: years }))

  const [rulerMode, setRulerMode] = useState<RulerMode>('seasons')
  const [step, setStep] = useState(0)
  const steps = useMemo(() => stepsOf(picked ?? []), [pickedKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const yearMode = rulerMode === 'years' && steps.length > 0
  const stepAt = Math.min(step, Math.max(0, steps.length - 1))
  // new steps (the picked years changed) keep the ruler on the same year and season when it is still there
  const lastStep = useRef<Step | null>(null)
  useEffect(() => {
    const s = lastStep.current
    const i = s ? stepIndex(steps, s.year, s.season) : -1
    if (i >= 0) setStep(i)
  }, [pickedKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    lastStep.current = steps[stepAt] ?? null
  })

  const activeYear = yearMode ? steps[stepAt]!.year : null
  const sightings = useMemo(
    () =>
      picked
        ? { ...data.sightings, features: data.sightings.features.filter((f) => (activeYear === null ? picked.includes(f.properties.y) : f.properties.y === activeYear)) }
        : data.sightings,
    [data, pickedKey, activeYear], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const yearCounts = useMemo(
    () => (data.years ? countByYear(data.sightings.features.map((f) => f.properties.y), ...data.years) : {}),
    [data],
  )

  return { picked, pickedKey, setPicked, yearCounts, rulerMode, setRulerMode, steps, stepAt, setStep, yearMode, sightings }
}
