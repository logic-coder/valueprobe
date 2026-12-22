import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { readStored } from '../../src/lib/storage'
import { fx } from '../../src/lib/fx'
import { useDisplayStore } from '../../src/store/display'
import { useMoney } from '../../src/composables/useMoney'

const boot = (stored) => {
  window.localStorage.clear()
  if (stored !== undefined) window.localStorage.setItem('fv-display-currency', stored)
  setActivePinia(createPinia())
  return useDisplayStore()
}

describe('display currency', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('restores a supported code', () => {
    expect(boot('USD').currency).toBe('USD')
  })

  it('drops a code the select cannot show', () => {
    expect(boot('BTC').currency).toBe('')
    expect(boot('').currency).toBe('')
  })

  it('offers a converted reference only for a different display currency', () => {
    const display = boot('USD')
    display.rates.CNY = 0.14
    const { convertedIn } = useMoney()
    expect(convertedIn('¥', 7)).toBe('≈ $0.98')
    expect(display.currency).toBe('USD')
    display.rates.CNY = null
    expect(convertedIn('¥', 7)).toBe('≈ n/a')
  })

  it('keeps the native value when no conversion is active', () => {
    boot('')
    const { convertedIn } = useMoney()
    expect(convertedIn('¥', 7)).toBe('')
    const same = boot('CNY')
    expect(same.currency).toBe('CNY')
    expect(convertedIn('¥', 7)).toBe('')
  })

  it('reset clears the state and the stored value', () => {
    const display = boot('HKD')
    display.reset()
    expect(display.currency).toBe('')
    expect(readStored('fv-display-currency')).toBe('')
  })

  it('drops the old rate table on a currency switch and never uses it while loading', async () => {
    const display = boot('USD')
    display.rates = { USD: 1, CNY: 0.14 }
    display.asOf = 1
    vi.spyOn(fx, 'convert').mockResolvedValue({ ok: false, reason: 'unavailable' })
    const pending = display.setCurrency('CNY')
    expect(display.currency).toBe('CNY')
    expect(display.rates).toEqual({})
    expect(display.rateBetween('USD')).toBeNull()
    expect(display.loading).toBe(true)
    expect(useMoney().moneyIn('$', 100)).toBe('≈ n/a')
    await pending
    expect(display.loading).toBe(false)
    expect(display.rates).toEqual({ CNY: 1 })
    expect(useMoney().moneyIn('$', 100)).toBe('≈ n/a')
  })

  it('ignores an older currency load that finishes after a newer switch', async () => {
    const display = boot('USD')
    let releaseOld
    const oldLoad = new Promise((resolve) => { releaseOld = resolve })
    vi.spyOn(fx, 'convert').mockImplementation((_amount, from, to) => {
      if (to === 'CNY') return oldLoad.then((rate) => ({ ok: true, rate, asOf: 1 }))
      return Promise.resolve({ ok: true, rate: from === 'CNY' ? 0.14 : 0.128, asOf: 1 })
    })
    const old = display.setCurrency('CNY')
    const latest = display.setCurrency('USD')
    await latest
    expect(display.rates).toEqual({ USD: 1, CNY: 0.14, HKD: 0.128 })
    releaseOld(7.2)
    await old
    expect(display.currency).toBe('USD')
    expect(display.rates).toEqual({ USD: 1, CNY: 0.14, HKD: 0.128 })
    expect(display.loading).toBe(false)
  })
})
