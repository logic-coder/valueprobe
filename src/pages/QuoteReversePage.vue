<template>
  <div class="quote-reverse">
    <h1 class="quote-reverse__title">{{ t('qr_title') }}</h1>
    <p class="muted">{{ t('qr_lead') }}</p>

    <section class="panel quote-reverse__block">
      <div class="panel__head"><span class="panel__title">{{ t('qr_inputs') }}</span></div>
      <div class="panel__body">
        <div class="quote-reverse__grid">
          <label class="quote-reverse__field">
            <span>{{ t('qr_price') }}</span>
            <input v-model="form.price" class="input-section" data-testid="qr-price" type="number" step="0.01" />
          </label>
          <label class="quote-reverse__field">
            <span>{{ t('qr_shares') }}</span>
            <input v-model="form.shares" class="input-section" data-testid="qr-shares" type="number" step="1" />
          </label>
          <label class="quote-reverse__field">
            <span>{{ t('qr_years') }}</span>
            <input v-model="form.years" class="input-section" data-testid="qr-years" type="number" step="1" min="0" />
          </label>
          <label class="quote-reverse__field">
            <span>{{ t('qr_required_return') }}</span>
            <input v-model="form.requiredReturn" class="input-section" data-testid="qr-return" type="number" step="0.1" />
          </label>
        </div>

        <details class="quote-reverse__advanced">
          <summary>{{ t('qr_advanced') }}</summary>
          <div class="quote-reverse__grid">
            <label class="quote-reverse__field">
              <span>{{ t('qr_mature_growth') }}</span>
              <input v-model="form.matureGrowth" class="input-section" data-testid="qr-growth" type="number" step="0.1" />
            </label>
            <label class="quote-reverse__field">
              <span>{{ t('qr_distributable') }}</span>
              <input v-model="form.distributableCashPv" class="input-section" data-testid="qr-distributable" type="number" step="1" />
            </label>
            <label class="quote-reverse__field">
              <span>{{ t('qr_transition') }}</span>
              <input v-model="form.transitionCashPv" class="input-section" data-testid="qr-transition" type="number" step="1" />
            </label>
          </div>
        </details>

        <div v-if="presets.length" class="quote-reverse__presets">
          <span class="muted">{{ t('qr_sensitivity') }}</span>
          <button v-for="preset in presets" :key="preset.label" type="button" class="wl__tool" @click="applyPreset(preset)">
            {{ preset.label }}
          </button>
        </div>
      </div>
    </section>

    <section class="panel quote-reverse__block" data-testid="qr-result">
      <div class="panel__head"><span class="panel__title">{{ t('qr_result') }}</span></div>
      <div class="panel__body">
        <p v-if="result.reason === 'no-solution'" data-testid="qr-no-solution">{{ t('qr_no_solution') }}</p>
        <p v-else-if="invalid" data-testid="qr-invalid">{{ t('qr_invalid') }}</p>
        <template v-else>
          <p>
            {{ t('qr_first_mature_year') }}：<strong data-testid="qr-mature-year">{{ firstMatureYear }}</strong>
          </p>
          <p>
            {{ t('qr_required_cash') }}：<strong data-testid="qr-required-cash">{{ formatAmount(result.requiredCash) }}</strong>
          </p>
          <p v-if="result.covered" data-testid="qr-covered">{{ t('qr_covered') }}</p>
          <p v-if="roundTrip !== null" class="muted">
            {{ t('qr_roundtrip') }}：{{ formatAmount(roundTrip) }}
          </p>
        </template>
        <p class="muted">{{ t('qr_no_value_note') }}</p>
      </div>
    </section>

    <section v-if="evidence" class="panel quote-reverse__block">
      <div class="panel__head"><span class="panel__title">{{ t('qr_evidence') }}</span></div>
      <div class="panel__body">
        <p v-if="evidence.priceNote" class="muted">{{ t('qr_price_note') }}：{{ evidence.priceNote }}</p>
        <p v-if="evidence.sharesBasis">{{ t('qr_shares_basis') }}：{{ evidence.sharesBasis }}</p>
        <div v-if="evidence.cashBridge">
          <p>{{ t('qr_cash_bridge') }}（{{ evidence.cashBridge.periodEnd }}，{{ evidence.cashBridge.unit }}）</p>
          <p class="muted">{{ evidence.cashBridge.formula }}</p>
        </div>
        <ul v-if="evidence.disclosures?.length">
          <li v-for="item in evidence.disclosures" :key="item.url">
            <a :href="item.url" target="_blank" rel="noreferrer">{{ item.label }}</a>
            <span class="muted"> · {{ item.filedAt }}</span>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { parseSymbol } from '../config/markets'
import { priceFromMatureCash, requiredMatureCash } from '../lib/quoteReverse'
import { useStockStore } from '../store/stock'

const route = useRoute()
const { t } = useI18n()
const stockStore = useStockStore()

const form = reactive({
  price: null,
  shares: null,
  years: 5,
  requiredReturn: 11,
  matureGrowth: 2,
  distributableCashPv: 0,
  transitionCashPv: 0,
})

const parsed = computed(() => parseSymbol(String(route.query.symbol || '')))
const evidence = computed(() => stockStore.stock?.quote_reverse || null)
const presets = computed(() => evidence.value?.sensitivities || [])
const currencyCode = computed(() => evidence.value?.sharesCurrency || 'USD')

const numeric = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(String(value).replace(/[^0-9.eE+-]/g, ''))
  return Number.isFinite(number) ? number : null
}

const result = computed(() => requiredMatureCash({
  price: numeric(form.price),
  shares: numeric(form.shares),
  years: numeric(form.years),
  requiredReturn: numeric(form.requiredReturn),
  matureGrowth: numeric(form.matureGrowth),
  distributableCashPv: numeric(form.distributableCashPv),
  transitionCashPv: numeric(form.transitionCashPv),
}))

const invalid = computed(() => result.value.requiredCash === null && result.value.reason !== 'no-solution')
const firstMatureYear = computed(() => (numeric(form.years) === null ? '—' : numeric(form.years) + 1))
const roundTrip = computed(() => {
  if (result.value.requiredCash === null) return null
  const price = priceFromMatureCash({
    shares: numeric(form.shares),
    years: numeric(form.years),
    requiredReturn: numeric(form.requiredReturn),
    matureGrowth: numeric(form.matureGrowth),
    distributableCashPv: numeric(form.distributableCashPv),
    transitionCashPv: numeric(form.transitionCashPv),
    requiredCash: result.value.requiredCash,
  })
  return price === null ? null : price
})

const formatAmount = (value) => {
  if (value === null || !Number.isFinite(value)) return '—'
  const absolute = Math.abs(value)
  const scaled = absolute >= 1e9 ? [value / 1e9, 'B'] : absolute >= 1e6 ? [value / 1e6, 'M'] : [value, '']
  return `${currencyCode.value} ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(scaled[0])}${scaled[1]}`
}

const applyPreset = (preset) => {
  for (const key of ['shares', 'transitionCashPv', 'distributableCashPv']) {
    if (preset[key] !== undefined) form[key] = preset[key]
  }
}

const seed = (stock) => {
  if (!stock) return
  const price = numeric(stock.price)
  if (price !== null) form.price = price
  form.shares = stock.quote_reverse?.shares ?? null
}

// The route keeps one component across symbols, so a query change has to
// reload: without this the page keeps showing the previous security. The
// assumptions reset with it, because a new security is a new question.
watch(parsed, async (next) => {
  if (!next.ok) return
  await stockStore.loadStock(next.symbol)
  Object.assign(form, { years: 5, requiredReturn: 11, matureGrowth: 2, distributableCashPv: 0, transitionCashPv: 0 })
  seed(stockStore.stock)
}, { immediate: true })

watch(() => stockStore.stock, seed)
</script>
