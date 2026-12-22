<template>
  <figure class="valuation-chart earnings-cash" data-testid="earnings-cash">
    <figcaption class="valuation-chart__intro">
      <h3 class="valuation-chart__title">{{ t('chart_eps_title') }}</h3>
      <p class="valuation-chart__hint">{{ t('chart_eps_hint', { years: MAX_YEARS, unit: unitLabel }) }}</p>
    </figcaption>
    <p v-if="loading" class="earnings-cash__status" role="status">{{ t('chart_eps_loading') }}</p>
    <div v-else-if="bothFailed" class="earnings-cash__notice" role="alert">
      <p>{{ t('chart_eps_error') }}</p>
      <button type="button" class="earnings-cash__retry" @click="load">{{ t('chart_eps_retry') }}</button>
    </div>
    <template v-else>
      <p v-if="warning" class="earnings-cash__notice" role="status">{{ warning }}</p>
      <template v-if="hasData">
        <svg
          class="earnings-cash__svg"
          :viewBox="'0 0 360 232'"
          role="img"
          :aria-label="ariaLabel"
          preserveAspectRatio="xMidYMid meet"
        >
          <g aria-hidden="true">
            <line
              v-for="tick in plot.ticks"
              :key="'grid-' + tick.value"
              :x1="plot.left" :x2="plot.right" :y1="tick.y" :y2="tick.y"
              :class="tick.value === 0 ? 'earnings-cash__zero' : 'earnings-cash__grid'"
              vector-effect="non-scaling-stroke"
            />
            <text
              v-for="tick in plot.ticks"
              :key="'ytick-' + tick.value"
              :x="plot.left - 8" :y="tick.y + 4"
              text-anchor="end"
              :class="['earnings-cash__tick', { 'is-zero': tick.value === 0 }]"
            >{{ tick.label }}</text>
            <text
              v-for="year in plot.years"
              :key="'year-' + year.year"
              :x="year.x" y="220" text-anchor="middle" class="earnings-cash__year"
            >{{ year.year }}</text>
            <path
              v-for="(path, index) in cashPaths"
              :key="'cash-path-' + index"
              :d="path"
              class="earnings-cash__line earnings-cash__line--cash"
              vector-effect="non-scaling-stroke"
            />
            <path
              v-for="(path, index) in epsPaths"
              :key="'eps-path-' + index"
              :d="path"
              class="earnings-cash__line earnings-cash__line--eps"
              vector-effect="non-scaling-stroke"
            />
            <rect
              v-for="point in cashPoints"
              :key="'cash-point-' + point.year"
              :x="point.x - 3.6" :y="point.y - 3.6" width="7.2" height="7.2" rx="0.8"
              class="earnings-cash__point earnings-cash__point--cash"
              vector-effect="non-scaling-stroke"
            />
            <circle
              v-for="point in epsPoints"
              :key="'eps-point-' + point.year"
              :cx="point.x" :cy="point.y" r="3.2"
              class="earnings-cash__point earnings-cash__point--eps"
              vector-effect="non-scaling-stroke"
            />
          </g>
        </svg>
        <ul class="earnings-cash__legend">
          <li><span class="earnings-cash__glyph is-eps" aria-hidden="true">●</span>{{ t('chart_eps_legend_eps') }}</li>
          <li><span class="earnings-cash__glyph is-cash" aria-hidden="true">■</span>{{ t('chart_eps_legend_cash') }}</li>
        </ul>
        <details class="valuation-chart__details">
          <summary>{{ t('chart_values_toggle') }}</summary>
          <dl class="earnings-cash__definitions">
            <div><dt>{{ t('chart_eps_legend_eps') }}</dt><dd>{{ t(definitionKeys.eps) }}</dd></div>
            <div><dt>{{ t('chart_eps_legend_cash') }}</dt><dd>{{ t(definitionKeys.cash) }}</dd></div>
            <div><dt>{{ t('chart_eps_basis_label') }}</dt><dd>{{ t('chart_eps_basis', { unit: unitLabel }) }}</dd></div>
          </dl>
          <div class="valuation-chart__table-wrap">
            <table data-testid="earnings-cash-table">
              <caption class="sr-only">{{ t('chart_eps_title') }}</caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('chart_col_period') }}</th>
                  <th scope="col">{{ t('chart_col_eps') }}</th>
                  <th scope="col">{{ t('chart_col_cash') }}</th>
                  <th scope="col">{{ t('chart_col_difference') }}</th>
                  <th scope="col">{{ t('chart_col_check') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in rows" :key="row.year">
                  <th scope="row">{{ row.year }}</th>
                  <td>{{ formatValue(row.eps) }}</td>
                  <td>{{ formatValue(row.cash) }}</td>
                  <td>{{ formatDifference(row) }}</td>
                  <td>{{ noteFor(row) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </template>
      <p v-else class="chart-empty faint" data-testid="earnings-cash-empty">{{ t('chart_eps_empty') }}</p>
      <button v-if="retryable" type="button" class="earnings-cash__retry" @click="load">{{ t('chart_eps_retry') }}</button>
    </template>
  </figure>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '../api'
import { buildAnnualComparison, seriesSegments, valueAxis } from '../lib/valuationCharts'
import { chartBasisKind, chartDefinitionKeys } from '../lib/chartBasis'
import { useMoney } from '../composables/useMoney'

const MAX_YEARS = 10
const props = defineProps({
  symbol: { type: String, required: true },
  currency: { type: String, default: '' },
  cashflowBasis: { type: String, default: '' },
})
const { t } = useI18n()
const { amountIn, display } = useMoney()
const rows = ref([])
const loading = ref(true)
const failedEps = ref(false)
const failedCash = ref(false)
let requestToken = 0

const unitLabel = computed(() => t('chart_eps_unit', { currency: display.currency || props.currency || '—' }))
const definitionKeys = computed(() => chartDefinitionKeys(chartBasisKind(props.symbol, props.cashflowBasis)))
const bothFailed = computed(() => !loading.value && failedEps.value && failedCash.value)
const retryable = computed(() => failedEps.value || failedCash.value)
const anyData = computed(() => rows.value.some((row) => row.eps !== null || row.cash !== null))
const hasData = computed(() => anyData.value)
const warning = computed(() => {
  if (loading.value || bothFailed.value) return ''
  if (retryable.value) return t('chart_eps_partial')
  if (!anyData.value) return ''
  if (!rows.value.some((row) => row.eps !== null)) return t('chart_eps_missing_eps')
  if (!rows.value.some((row) => row.cash !== null)) return t('chart_eps_missing_cash')
  return ''
})

async function load () {
  const token = ++requestToken
  loading.value = true
  failedEps.value = false
  failedCash.value = false
  const [epsResult, cashResult] = await Promise.allSettled([
    api.getIndicatorData(props.symbol, 'eps_without_nri'),
    api.getIndicatorData(props.symbol, 'free_cash_flow_per_share'),
  ])
  if (token !== requestToken) return
  const eps = epsResult.status === 'fulfilled' && Array.isArray(epsResult.value) ? epsResult.value : []
  const cash = cashResult.status === 'fulfilled' && Array.isArray(cashResult.value) ? cashResult.value : []
  failedEps.value = epsResult.status === 'rejected' || !Array.isArray(epsResult.value)
  failedCash.value = cashResult.status === 'rejected' || !Array.isArray(cashResult.value)
  rows.value = eps.length || cash.length ? buildAnnualComparison(eps, cash, MAX_YEARS) : []
  loading.value = false
}

watch(() => props.symbol, () => {
  rows.value = []
  load()
}, { immediate: true })
onBeforeUnmount(() => { requestToken += 1 })

const plot = computed(() => {
  const values = [0]
  for (const row of rows.value) {
    if (row.eps !== null) values.push(row.eps)
    if (row.cash !== null) values.push(row.cash)
  }
  const axis = valueAxis(values)
  const left = 48
  const right = 344
  const top = 16
  const bottom = 188
  const width = right - left
  const height = bottom - top
  const x = (index) => rows.value.length === 1 ? (left + right) / 2 : left + (index / (rows.value.length - 1)) * width
  const y = (value) => top + ((axis.max - value) / (axis.max - axis.min)) * height
  const ticks = axis.ticks.map((value) => ({ value, y: y(value), label: tickLabel(value) }))
  const step = Math.max(1, Math.ceil(rows.value.length / 5))
  const last = rows.value.length - 1
  const years = rows.value.map((row, index) => ({ year: row.year, x: x(index), index }))
    .filter((item) => item.index === last || (last - item.index) % step === 0)
  return { left, right, top, bottom, width, height, x, y, ticks, years }
})

const epsPaths = computed(() => pathsFor('eps'))
const cashPaths = computed(() => pathsFor('cash'))
const epsPoints = computed(() => pointsFor('eps'))
const cashPoints = computed(() => pointsFor('cash'))
function pathsFor (field) {
  const { x, y } = plot.value
  return seriesSegments(rows.value, field).map((segment) => segment
    .map((point, index) => (index ? 'L' : 'M') + x(point.index).toFixed(1) + ' ' + y(point.value).toFixed(1))
    .join(' '))
}
function pointsFor (field) {
  const { x, y } = plot.value
  return rows.value.map((row, index) => row[field] === null ? null : { year: row.year, x: x(index), y: y(row[field]), value: row[field] })
    .filter(Boolean)
}
const ariaLabel = computed(() => {
  const period = rows.value.length ? rows.value[0].year + '–' + rows.value[rows.value.length - 1].year : ''
  return t('chart_eps_aria', { range: period, unit: unitLabel.value })
})
function convertedNumber (value) {
  const amount = amountIn(props.currency, value)
  return amount === null ? null : Number(amount.toFixed(4)).toString()
}
function tickLabel (value) { return convertedNumber(value) ?? '≈ n/a' }
function formatValue (value) { return value === null ? '—' : (convertedNumber(value) ?? '≈ n/a') }
function formatDifference (row) {
  if (row.eps === null || row.cash === null) return '—'
  const shown = convertedNumber(row.cash - row.eps)
  if (shown === null) return '≈ n/a'
  const difference = Number(shown)
  return (difference > 0 ? '+' : '') + shown
}
function noteFor (row) {
  const notes = []
  if (row.eps === null || row.cash === null) {
    if (row.eps === null) notes.push(t('chart_missing_field', { field: t('chart_col_eps') }))
    if (row.cash === null) notes.push(t('chart_missing_field', { field: t('chart_col_cash') }))
    return notes.join(t('chart_note_separator'))
  }
  if (row.eps < 0) notes.push(t('chart_negative_earnings'))
  if (row.cash < 0) notes.push(t('chart_negative_cash'))
  const difference = row.cash - row.eps
  if (row.eps > 0 && Math.abs(difference) > row.eps) notes.push(difference > 0 ? t('chart_cash_far_above') : t('chart_cash_far_below'))
  return notes.length ? notes.join(t('chart_note_separator')) : '—'
}
</script>

<style scoped>
.valuation-chart { margin: 0; padding: 0; min-width: 0; max-width: 560px; }
.valuation-chart + .valuation-chart { margin-top: 26px; padding-top: 22px; border-top: 1px solid var(--border); }
.valuation-chart__intro { margin: 0 0 8px; }
.valuation-chart__title { margin: 0; font-family: var(--font); font-size: 15px; line-height: 1.45; font-weight: 650; color: var(--text); }
.valuation-chart__hint { margin: 3px 0 0; color: var(--text-muted); font-size: 12px; line-height: 1.45; }
.earnings-cash__status { margin: 8px 0; color: var(--text-muted); font-size: 13px; line-height: 1.5; }
.earnings-cash__notice { margin: 8px 0; padding: 7px 10px; border-left: 3px solid var(--warn); background: var(--warn-soft); color: var(--text); font-size: 12px; line-height: 1.5; }
.earnings-cash__notice p { margin: 0; }
.earnings-cash__retry { min-height: 40px; margin-top: 7px; padding: 6px 12px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--surface); color: var(--accent-strong); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.earnings-cash__retry:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.earnings-cash__svg { display: block; width: 100%; max-width: 440px; height: auto; overflow: visible; }
.earnings-cash__grid { stroke: var(--border); stroke-width: 1; }
.earnings-cash__zero { stroke: var(--text); stroke-width: 1.8; }
.earnings-cash__tick { fill: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.earnings-cash__tick.is-zero { fill: var(--text); font-weight: 700; }
.earnings-cash__year { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.earnings-cash__line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.earnings-cash__line--eps { stroke: var(--accent-strong); }
.earnings-cash__line--cash { stroke: var(--warn); stroke-dasharray: 6 4; }
.earnings-cash__point--eps { fill: var(--accent-strong); stroke: var(--surface); stroke-width: 1; }
.earnings-cash__point--cash { fill: var(--surface); stroke: var(--warn); stroke-width: 1.8; }
.earnings-cash__legend { list-style: none; display: flex; flex-wrap: wrap; gap: 5px 18px; margin: 5px 0 0; padding: 0; font-size: 13px; line-height: 1.5; color: var(--text); }
.earnings-cash__legend li { display: inline-flex; align-items: baseline; gap: 5px; }
.earnings-cash__glyph { font-size: 16px; line-height: 1; }
.earnings-cash__glyph.is-eps { color: var(--accent-strong); }
.earnings-cash__glyph.is-cash { color: var(--warn); }
.valuation-chart__details { margin: 8px 0 0; font-size: 12px; }
.valuation-chart__details summary { display: inline-flex; align-items: center; min-height: 36px; cursor: pointer; color: var(--accent-strong); font-size: 12px; text-decoration: underline; text-underline-offset: 2px; }
.valuation-chart__details summary:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; border-radius: 3px; }
.valuation-chart__table-wrap { max-width: 100%; overflow-x: auto; margin-top: 3px; }
.earnings-cash__definitions { margin: 3px 0 10px; }
.earnings-cash__definitions div { margin: 0 0 4px; }
.earnings-cash__definitions dt { display: inline; font-weight: 600; color: var(--text); }
.earnings-cash__definitions dt::after { content: ' '; }
.earnings-cash__definitions dd { display: inline; margin: 0; color: var(--text-muted); }
.earnings-cash table { width: 100%; min-width: 400px; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.earnings-cash th, .earnings-cash td { padding: 5px 6px; text-align: right; border-top: 1px solid var(--border); vertical-align: top; white-space: nowrap; }
.earnings-cash thead th { color: var(--text-muted); font-weight: 600; }
.earnings-cash thead th:first-child, .earnings-cash tbody th, .earnings-cash tbody td:last-child { text-align: left; }
.earnings-cash tbody th { font-weight: 600; }
.earnings-cash tbody td:last-child { white-space: normal; min-width: 96px; color: var(--text-muted); }
</style>
