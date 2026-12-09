import { describe, expect, it } from 'vitest'
import { clampZoom, coreBounds, selectionPadding, stationsToGeoJSON } from './map-data'
import { stations } from '@/test-fixtures'

describe('stationsToGeoJSON', () => {
  it('creates one point per station with coordinates, colour and bike label', () => {
    const fc = stationsToGeoJSON(stations)
    expect(fc.features).toHaveLength(4) // station 5 has no coordinates
    const first = fc.features[0]!
    expect(first.geometry.coordinates).toEqual([15.97, 45.8])
    expect(first.properties).toEqual({ id: 1, color: '#15803d', label: '5' })
    expect(fc.features.find((f) => f.properties.id === 2)?.properties.color).toBe('#be123c')
    expect(fc.features.find((f) => f.properties.id === 4)?.properties.color).toBe('#71717a')
  })
  it('handles an empty list', () => expect(stationsToGeoJSON([]).features).toEqual([]))
})

describe('coreBounds', () => {
  const core: [number, number][] = Array.from({ length: 98 }, (_, i) => [15.9 + (i % 10) * 0.01, 45.78 + Math.floor(i / 10) * 0.01])
  it('ignores far outliers (5th..95th percentile)', () => {
    const b = coreBounds([...core, [16.5, 46.3], [15.2, 45.2]])!
    expect(b[0][0]).toBeGreaterThanOrEqual(15.9)
    expect(b[1][0]).toBeLessThanOrEqual(16.0)
    expect(b[1][1]).toBeLessThan(45.9)
    expect(b[0][1]).toBeGreaterThanOrEqual(45.78)
  })
  it('uses the full extent for tiny sets and returns null for none', () => {
    expect(coreBounds([[1, 2], [3, 4]])).toEqual([[1, 2], [3, 4]])
    expect(coreBounds([[1, 2]])).toEqual([[1, 2], [1, 2]])
    expect(coreBounds([])).toBeNull()
  })
})

describe('clampZoom / selectionPadding', () => {
  it('keeps zoom within 13..15', () => {
    expect(clampZoom(9)).toBe(13)
    expect(clampZoom(13)).toBe(13)
    expect(clampZoom(14.2)).toBe(14.2)
    expect(clampZoom(15)).toBe(15)
    expect(clampZoom(19)).toBe(15)
  })
  it('pads the bottom on mobile only', () => {
    expect(selectionPadding(true, 800).bottom).toBe(0)
    expect(selectionPadding(false, 800).bottom).toBe(520)
  })
})
