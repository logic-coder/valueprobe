<template>
  <figure class="valuation-chart valuation-bridge" data-testid="valuation-bridge">
    <figcaption class="valuation-chart__intro">
      <h3 class="valuation-chart__title">{{ t('chart_bridge_title') }}</h3>
      <p class="valuation-chart__hint">{{ t('chart_bridge_hint', { unit: unitLabel }) }}</p>
    </figcaption>
    <template v-if="bridge">
      <div class="valuation-bridge__scale" role="img" :aria-label="ariaLabel">
        <div class="valuation-bridge__plot" aria-hidden="true">
          <div class="valuation-bridge__band" :style="bandStyle"></div>
          <div class="valuation-bridge__axis"></div>
          <span
            v-for="stop in stops"
            :key="stop.key"
            class="valuation-bridge__marker"
            :class="'valuation-bridge__marker--' + stop.key"
            :style="{ left: stop.position + '%' }"
          >{{ stop.glyph }}</span>
        </div>
        <div class="valuation-bridge__ticks" aria-hidden="true">
          <span v-for="tick in axis.ticks" :key="tick" :class="{ 'is-zero': tick === 0 }">{{ tickText(tick) }}</span>
        </div>
      </div>
      <ul class="valuation-chart__keys">
        <li v-for="stop in stops" :key="stop.key" :data-testid="'bridge-' + stop.key">
          <span class="valuation-chart__glyph" :class="'is-' + stop.key" aria-hidden="true">{{ stop.glyph }}</span>
          <span class="valuation-chart__keylabel">{{ t(stop.labelKey) }}</span>
          <strong>{{ moneyIn(currency, stop.value) }}</strong>
          <span v-if="stop.margin !== null" class="valuation-chart__margin">{{ percent(stop.margin) }}</span>
        </li>
      </ul>
      <p class="valuation-bridge__band-label">
        <span class="valuation-bridge__band-swatch" aria-hidden="true"></span>
        {{ t('chart_bridge_band') }} {{ moneyIn(currency, band.low) }} – {{ moneyIn(currency, band.high) }}
      </p>
      <details class="valuation-chart__details">
        <summary>{{ t('chart_values_toggle') }}</summary>
        <div class="valuation-chart__table-wrap">
          <table data-testid="valuation-bridge-table">
            <caption class="sr-only">{{ t('chart_bridge_title') }}</caption>
            <thead>
              <tr>
                <th scope="col">{{ t('chart_col_item') }}</th>
                <th scope="col">{{ t('chart_col_value') }}</th>
                <th scope="col">{{ t('chart_col_margin') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="stop in stops" :key="stop.key">
                <th scope="row">{{ t(stop.labelKey) }}</th>
                <td>{{ moneyIn(currency, stop.value) }}</td>
                <td>{{ stop.margin === null ? '—' : percent(stop.margin) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
    <p v-else class="chart-empty faint" data-testid="valuation-bridge-unavailable">{{ t('chart_bridge_unavailable') }}</p>
  </figure>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDcfStore } from '../store/dcf'
import { usePolicyStore } from '../store/policy'
import { useStockStore } from '../store/stock'
import { useDataStateStore } from '../store/dataState'
import { codeOf } from '../store/display'
import { quoteAllowsComparison } from '../lib/comparisonEligibility'
import { marginStress } from '../lib/marginStress'
import { percent } from '../lib/format'
import { useMoney } from '../composables/useMoney'
import { valueAxis } from '../lib/valuationCharts'

const props = defineProps({ symbol: { type: String, required: true }, currency: { type: String, default: '' } })
const { t } = useI18n()
const { moneyIn, amountIn, display } = useMoney()
const dcfStore = useDcfStore()
const policyStore = usePolicyStore()
const stockStore = useStockStore()
const sourceStore = useDataStateStore()

const unitCode = computed(() => display.currency || codeOf(props.currency) || props.currency || '—')
const unitLabel = computed(() => t('chart_bridge_unit', { currency: unitCode.value }))
const entry = computed(() => policyStore.entryOf(props.symbol))
const price = computed(() => {
  const shared = dcfStore.workingPrice
  const raw = shared.symbol === props.symbol ? shared.value : (entry.value?.price ?? stockStore.stock?.price)
  const value = Number(raw)
  return raw !== null && raw !== '' && Number.isFinite(value) && value > 0 ? value : null
})
const stressRows = computed(() => {
  const current = entry.value
  const trial = dcfStore.chartTrial
  if (!current || !price.value || (trial.symbol === props.symbol && trial.active) || sourceStore.stateOf(props.symbol) === 'manual' || !quoteAllowsComparison(current).eligible) return null
  const rows = marginStress(current, price.value)
  return rows && rows.length === 3 && rows.every((row) => Number.isFinite(row.value) && Number.isFinite(row.margin)) ? rows : null
})
const bridge = computed(() => stressRows.value ? { rows: stressRows.value, price: price.value } : null)
const rawStops = computed(() => {
  if (!bridge.value) return []
  const [fallback, first, second] = bridge.value.rows
  return [
    { key: 'price', glyph: '◆', value: bridge.value.price, margin: null, labelKey: 'chart_reference_price' },
    { key: 'default', glyph: '●', value: fallback.value, margin: fallback.margin, labelKey: 'chart_default_value' },
    { key: 'stress1', glyph: '▼', value: first.value, margin: first.margin, labelKey: 'stress_earnings' },
    { key: 'stress2', glyph: '■', value: second.value, margin: second.margin, labelKey: 'stress_joint' },
  ]
})
const band = computed(() => {
  const values = bridge.value ? bridge.value.rows.slice(1).map((row) => row.value) : []
  return values.length ? { low: Math.min(...values), high: Math.max(...values) } : { low: 0, high: 0 }
})
const axis = computed(() => valueAxis([0, ...rawStops.value.map((stop) => stop.value)]))
const percentOf = (value) => {
  const scale = axis.value
  return scale ? Math.min(100, Math.max(0, ((value - scale.min) / (scale.max - scale.min)) * 100)) : 0
}
const stops = computed(() => rawStops.value.map((stop) => ({ ...stop, position: Number(percentOf(stop.value).toFixed(3)) })))
const bandStyle = computed(() => {
  const left = percentOf(band.value.low)
  const right = percentOf(band.value.high)
  return { left: left + '%', width: Math.max(0, right - left) + '%' }
})
const tickText = (value) => {
  const amount = amountIn(props.currency, value)
  return amount === null ? '≈ n/a' : Number(amount.toFixed(4)).toString()
}
const ariaLabel = computed(() => {
  const value = (key) => stops.value.find((stop) => stop.key === key)?.value ?? 0
  return t('chart_bridge_aria', {
    price: moneyIn(props.currency, value('price')), defaultValue: moneyIn(props.currency, value('default')),
    stressOneLabel: t('stress_earnings'), stressOne: moneyIn(props.currency, value('stress1')),
    stressTwoLabel: t('stress_joint'), stressTwo: moneyIn(props.currency, value('stress2')), unit: unitLabel.value,
  })
})
</script>

<style scoped>
.valuation-chart { margin: 0; padding: 0; min-width: 0; max-width: 560px; }
.valuation-chart + .valuation-chart { margin-top: 26px; padding-top: 22px; border-top: 1px solid var(--border); }
.valuation-chart__intro { margin: 0 0 8px; }
.valuation-chart__title { margin: 0; font-family: var(--font); font-size: 15px; line-height: 1.45; font-weight: 650; color: var(--text); }
.valuation-chart__hint { margin: 3px 0 0; color: var(--text-muted); font-size: 12px; line-height: 1.45; }
.valuation-bridge__scale { max-width: 540px; margin: 7px 0 0; }
.valuation-bridge__plot { position: relative; height: 76px; margin: 0 10px; }
.valuation-bridge__axis { position: absolute; left: 0; right: 0; top: 30px; height: 2px; background: var(--border-strong); }
.valuation-bridge__band { position: absolute; top: 18px; height: 26px; min-width: 2px; border-top: 1px dashed var(--text-faint); border-bottom: 1px dashed var(--text-faint); background: repeating-linear-gradient(135deg, var(--accent-soft) 0 3px, transparent 3px 8px); }
.valuation-bridge__marker { position: absolute; z-index: 1; display: grid; place-items: center; width: 18px; height: 18px; transform: translate(-50%, -50%); color: var(--text); font-size: 15px; line-height: 1; font-weight: 700; }
.valuation-bridge__marker--price, .valuation-bridge__marker--default { top: 9px; }
.valuation-bridge__marker--stress1 { top: 53px; }
.valuation-bridge__marker--stress2 { top: 64px; }
.valuation-bridge__marker--default { color: var(--accent-strong); }
.valuation-bridge__marker--stress1, .valuation-bridge__marker--stress2 { color: var(--warn); }
.valuation-bridge__ticks { display: flex; justify-content: space-between; gap: 4px; margin: 1px 10px 0; color: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums; line-height: 1.4; white-space: nowrap; }
.valuation-bridge__ticks .is-zero { font-weight: 700; color: var(--text); }
.valuation-chart__keys { list-style: none; margin: 10px 0 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 18px; font-size: 13px; line-height: 1.45; }
.valuation-chart__keys li { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 6px; min-width: 0; }
.valuation-chart__glyph { flex: none; width: 1em; color: var(--text); text-align: center; font-weight: 700; }
.valuation-chart__glyph.is-default { color: var(--accent-strong); }
.valuation-chart__glyph.is-stress1, .valuation-chart__glyph.is-stress2 { color: var(--warn); }
.valuation-chart__keylabel { color: var(--text-muted); }
.valuation-chart__keys strong { font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }
.valuation-chart__margin { color: var(--text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.valuation-bridge__band-label { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin: 7px 0 0; font-size: 12px; color: var(--text-muted); }
.valuation-bridge__band-swatch { width: 20px; height: 10px; border-top: 1px dashed var(--text-faint); border-bottom: 1px dashed var(--text-faint); background: repeating-linear-gradient(135deg, var(--accent-soft) 0 3px, transparent 3px 8px); }
.valuation-chart__details { margin: 10px 0 0; font-size: 12px; }
.valuation-chart__details summary { display: inline-flex; align-items: center; min-height: 36px; cursor: pointer; color: var(--accent-strong); font-size: 12px; text-decoration: underline; text-underline-offset: 2px; }
.valuation-chart__details summary:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; border-radius: 3px; }
.valuation-chart__table-wrap { max-width: 100%; overflow-x: auto; margin-top: 3px; }
.valuation-chart table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.valuation-chart th, .valuation-chart td { padding: 5px 6px; text-align: left; border-top: 1px solid var(--border); vertical-align: top; }
.valuation-chart thead th { color: var(--text-muted); font-weight: 600; white-space: nowrap; }
.valuation-chart tbody th { font-weight: 600; }
.valuation-chart td { white-space: nowrap; }
@media (max-width: 520px) {
  .valuation-chart__keys { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .valuation-bridge__band { top: 18px; height: 26px; }
}
</style>
