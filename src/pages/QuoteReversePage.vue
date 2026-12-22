<template>
  <div class="quote-reverse">
    <h1 class="quote-reverse__title">{{ t('qr_title') }}</h1>
    <p v-if="stock">{{ stock.company || symbol }} · {{ currencyCode || symbol }}</p>
    <p class="muted">{{ t('qr_lead') }}</p>

    <section class="panel quote-reverse__block">
      <div class="panel__head"><span class="panel__title">{{ t('qr_inputs') }}</span></div>
      <div class="panel__body">
        <div class="quote-reverse__grid">
          <label class="quote-reverse__field">
            <span>{{ currencyCode ? t('qr_price_currency', { currency: currencyCode }) : t('qr_price') }}</span>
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
            {{ t('qr_first_mature_year') }}{{ labelSeparator }}<strong data-testid="qr-mature-year">{{ firstMatureYear }}</strong>
          </p>
          <p>
            {{ t('qr_required_cash') }}{{ labelSeparator }}<strong data-testid="qr-required-cash">{{ formatAmount(result.requiredCash) }}</strong>
          </p>
          <p v-if="result.covered" data-testid="qr-covered">{{ t('qr_covered') }}</p>
          <p v-if="roundTrip !== null" class="muted">
            {{ t('qr_roundtrip') }}{{ labelSeparator }}{{ formatAmount(roundTrip) }}
          </p>
        </template>
        <p class="muted">{{ t('qr_no_value_note') }}</p>
      </div>
    </section>

    <section v-if="evidence" class="panel quote-reverse__block">
      <div class="panel__head"><span class="panel__title">{{ t('qr_evidence') }}</span></div>
      <div class="panel__body">
        <p v-if="evidence.priceNote" class="muted">{{ t('qr_price_note') }}{{ labelSeparator }}{{ evidence.priceNote }}</p>
        <p v-if="evidence.sharesBasis">{{ t('qr_shares_basis') }}{{ labelSeparator }}{{ evidence.sharesBasis }}</p>
        <div v-if="evidence.cashBridge">
          <p>{{ t('qr_cash_bridge') }}{{ openParenthesis }}{{ evidence.cashBridge.periodEnd }}{{ listSeparator }}{{ evidence.cashBridge.unit }}{{ closeParenthesis }}</p>
          <p class="muted">{{ evidence.cashBridge.formula }}</p>
          <p class="muted">{{ t('qr_cash_bridge_note') }}</p>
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
import { computed, reactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocale } from '../composables/useLocale'
import { useRoute } from 'vue-router'
import { api } from '../api'
import { parseSymbol } from '../config/markets'
import { parseAmount } from '../lib/format'
import { priceFromMatureCash, requiredMatureCash } from '../lib/quoteReverse'
import { cashflowCurrency } from '../lib/riskFree'

const route = useRoute()
const { t } = useI18n()
const { listSeparator, labelSeparator, openParenthesis, closeParenthesis } = useLocale()
const stock = shallowRef(null)

const defaults = {
  price: null,
  shares: null,
  years: 5,
  requiredReturn: 11,
  matureGrowth: 2,
  distributableCashPv: 0,
  transitionCashPv: 0,
}
const form = reactive({ ...defaults })

const symbol = computed(() => parseSymbol(String(route.query.symbol || '')).symbol || '')
const currencyCode = computed(() => cashflowCurrency(stock.value))
const evidence = computed(() => {
  const record = stock.value?.quote_reverse
  return record?.sharesCurrency && record.sharesCurrency === currencyCode.value ? record : null
})
const presets = computed(() => evidence.value?.sensitivities || [])

const result = computed(() => requiredMatureCash(form))
const invalid = computed(() => result.value.requiredCash === null && result.value.reason !== 'no-solution')
const firstMatureYear = computed(() => Number(form.years) + 1)
const roundTrip = computed(() => result.value.covered || result.value.requiredCash === null
  ? null : priceFromMatureCash({ ...form, requiredCash: result.value.requiredCash }))

const formatAmount = (value) => {
  if (value === null || !Number.isFinite(value)) return '—'
  const absolute = Math.abs(value)
  const scaled = absolute >= 1e9 ? [value / 1e9, 'B'] : absolute >= 1e6 ? [value / 1e6, 'M'] : [value, '']
  const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(scaled[0]) + scaled[1]
  return currencyCode.value ? `${currencyCode.value} ${amount}` : amount
}

const applyPreset = (preset) => {
  form.shares = preset.shares ?? evidence.value?.shares ?? defaults.shares
  form.transitionCashPv = preset.transitionCashPv ?? defaults.transitionCashPv
  form.distributableCashPv = preset.distributableCashPv ?? defaults.distributableCashPv
}

watch(symbol, async (next, _, onCleanup) => {
  stock.value = null
  Object.assign(form, defaults)
  if (!next) return
  // A quote request can finish after the reader has left this security.
  let current = true
  onCleanup(() => { current = false })
  const loaded = await api.getStock(next).catch(() => null)
  if (!current || !loaded) return
  stock.value = loaded
  const quote = parseAmount(loaded.price)
  form.price = currencyCode.value && Number.isFinite(quote) && quote > 0 ? quote : null
  form.shares = evidence.value?.shares ?? null
}, { immediate: true })
</script>
