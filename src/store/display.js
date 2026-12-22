import { defineStore } from 'pinia'
import { fx, symbolOf } from '../lib/fx'
import { readStored, writeStored } from '../lib/storage'

const KEY = 'fv-display-currency'
const KNOWN = ['CNY', 'USD', 'HKD']

/** Codes for the currency symbols the payloads use. */
export const CODE_BY_SYMBOL = { '¥': 'CNY', '￥': 'CNY', '$': 'USD', 'HK$': 'HKD', '€': 'EUR', '£': 'GBP' }
export const codeOf = (currency) => CODE_BY_SYMBOL[currency] || (/^[A-Z]{3}$/.test(currency || '') ? currency : null)

// A stored code from an older build (or a hand-edited value) must not leave the
// select on a label-less option or spend FX calls on a currency we cannot show.
const knownCurrency = (value) => (KNOWN.includes(value) ? value : '')

// Display currency: '' keeps every figure in the stock's own currency. Anything
// else converts for reading only; the inputs stay native (DEVIATIONS D6).
export const useDisplayStore = defineStore('display', {
  state: () => ({ currency: knownCurrency(readStored(KEY, '')), rates: {}, loading: false, asOf: 0, requestId: 0 }),
  getters: {
    converted: (state) => Boolean(state.currency),
    symbol: (state) => symbolOf(state.currency || 'CNY'),
    rateBetween: (state) => (fromCode) => {
      if (!fromCode || fromCode === state.currency) return 1
      return state.rates[fromCode] || null
    },
  },
  actions: {
    async setCurrency (code) {
      this.requestId += 1
      this.currency = code || ''
      this.rates = {}
      this.asOf = 0
      this.loading = false
      writeStored(KEY, this.currency)
      if (this.currency) await this.loadRates()
    },
    async loadRates () {
      const currency = this.currency
      if (!currency) return
      const requestId = ++this.requestId
      const next = { [currency]: 1 }
      let asOf = 0
      this.loading = true
      try {
        for (const from of KNOWN) {
          if (from === currency) continue
          const result = await fx.convert(1, from, currency)
          if (requestId !== this.requestId) return
          if (result.ok) {
            next[from] = result.rate
            asOf = Math.max(asOf, result.asOf || 0)
          }
        }
        this.rates = next
        this.asOf = asOf
      } finally {
        if (requestId === this.requestId) this.loading = false
      }
    },
    reset () {
      this.requestId += 1
      this.currency = ''
      this.rates = {}
      this.asOf = 0
      this.loading = false
      writeStored(KEY, '')
    },
  },
})
