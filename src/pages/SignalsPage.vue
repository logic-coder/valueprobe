<template>
  <div class="signals">
    <section class="panel">
      <div class="panel__head">
        <h1 class="panel__title">{{ paused ? t('signals_title_paused') : t('signals_title') }}</h1>
        <span v-if="artifact" class="faint">{{ paused
          ? t('signals_asof_paused', { date: artifact.generatedAt, pausedAt: artifact.pausedAt, version: artifact.policy.version })
          : t('signals_asof', { date: artifact.generatedAt, version: artifact.policy.version }) }}</span>
      </div>
      <div class="panel__body">
        <p class="signals__lead">{{ paused ? t('signals_lead_paused', { date: referenceDate }) : t('signals_lead') }}</p>
        <p class="signals__rule">{{ paused ? t('signals_rule_paused') : t('signals_rule') }}</p>
        <p v-if="error" class="signals__error" role="alert">
          {{ t('signals_load_failed') }}
          <a :href="dataUrl">{{ t('signals_download') }}</a>
        </p>
        <p v-else-if="!artifact" class="muted signals__loading" role="status">{{ t('signals_loading') }}</p>
        <template v-else>
          <p v-if="paused" class="signals__paused" role="status">{{ t('signals_paused_banner') }}</p>
          <p class="signals__summary">{{ paused
            ? t('signals_summary_paused', {
              universe: artifact.summary.universe,
              valued: artifact.summary.valued,
              v3: artifact.summary.v3Positive,
              legacy: artifact.summary.legacyV43Signals,
              signals: artifact.summary.signals,
              retained: rows.length,
            })
            : t('signals_summary', {
              universe: artifact.summary.universe,
              valued: artifact.summary.valued,
              v3: artifact.summary.v3Positive,
              legacy: artifact.summary.legacyV43Signals,
              signals: artifact.summary.signals,
              removed: artifact.summary.removedFromLegacyV43,
            }) }}</p>
          <p v-if="exclusions.length" class="signals__note signals__exclusions">{{ t('signals_exclusions', {
            total: exclusionTotal,
            breakdown: exclusions.map((row) => row.label + ' ' + row.count).join(localeSeparator),
          }) }}</p>
          <p v-if="paused" class="signals__note signals__reference-note">{{ t('signals_reference_note', { date: referenceDate }) }}</p>
          <p class="signals__note">{{ paused ? t('signals_evidence_note_paused', { count: rows.length }) : t('signals_evidence_note') }}</p>
          <p class="signals__links">
            <a :href="dataUrl" :download="paused ? 'signals-paused.json' : 'signals.json'">{{ paused ? t('signals_download_paused') : t('signals_download') }}</a>
            · <a href="#/method">{{ t('signals_method_link') }}</a>
          </p>
          <div class="signals__mobile-sort" data-testid="signals-mobile-sort">
            <label class="sr-only" for="signals-sort-key">{{ t('signals_sort_label') }}</label>
            <select id="signals-sort-key" :value="sortKey" @change="selectSort">
              <option value="">{{ t('signals_sort_default') }}</option>
              <option value="name">{{ t('peer_company') }}</option>
              <option value="quote">{{ t('signals_quote_column') }}</option>
              <option value="price">{{ t('stock_price') }}</option>
              <option value="v3">{{ t('signals_v3_column') }}</option>
              <option value="anchor">{{ t('signals_anchor_column') }}</option>
            </select>
            <button type="button" :disabled="!sortKey" :aria-label="t('signals_sort_toggle')" @click="toggleDirection">
              {{ t(sortKey ? (sortDescending ? 'signals_sort_descending' : 'signals_sort_ascending') : 'signals_sort_direction') }} <span aria-hidden="true">{{ sortKey ? (sortDescending ? '↓' : '↑') : '↕' }}</span>
            </button>
          </div>
          <div class="signals__scroll">
            <table class="signals__table">
              <caption class="sr-only">{{ paused ? t('signals_table_caption_paused') : t('signals_table_caption') }}</caption>
              <thead>
                <tr>
                  <th scope="col" :aria-sort="ariaSort('name')"><button type="button" class="signals__sort" @click="toggleSort('name')">{{ t('peer_company') }}<span class="signals__arrow" aria-hidden="true">{{ arrow('name') }}</span></button></th>
                  <th scope="col" :aria-sort="ariaSort('quote')"><button type="button" class="signals__sort" @click="toggleSort('quote')">{{ t('signals_quote_column') }}<span class="signals__arrow" aria-hidden="true">{{ arrow('quote') }}</span></button></th>
                  <th scope="col" :aria-sort="ariaSort('price')"><button type="button" class="signals__sort" @click="toggleSort('price')">{{ t('stock_price') }}<span class="signals__arrow" aria-hidden="true">{{ arrow('price') }}</span></button></th>
                  <th scope="col" :aria-sort="ariaSort('v3')"><button type="button" class="signals__sort" @click="toggleSort('v3')">{{ t('signals_v3_column') }}<span class="signals__arrow" aria-hidden="true">{{ arrow('v3') }}</span></button></th>
                  <th scope="col" :aria-sort="ariaSort('anchor')"><button type="button" class="signals__sort" @click="toggleSort('anchor')">{{ t('signals_anchor_column') }}<span class="signals__arrow" aria-hidden="true">{{ arrow('anchor') }}</span></button></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in sortedRows" :key="row.symbol">
                  <th scope="row">
                    <a :href="'#/stock/' + row.symbol + '/dcf'">{{ row.name }}</a>
                    <span class="faint">{{ row.symbol }}</span>
                  </th>
                  <td>{{ row.priceDate }}<span class="signals__margin">{{ row.currency }}</span></td>
                  <td>{{ money(row.currency, row.price) }}</td>
                  <td>{{ money(row.currency, row.v3Value) }}<span class="signals__margin">{{ margin(row.v3Margin) }}</span></td>
                  <td>
                    {{ money(row.currency, row.anchorValue) }}<span class="signals__margin">{{ margin(row.anchoredMargin) }}</span>
                    <span class="faint signals__source">{{ row.anchorSource === 'v4' ? t('signals_anchor_v4') : t('signals_anchor_v3') }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="signals__cards">
            <details v-for="row in sortedRows" :key="row.symbol" class="signals__card" :data-symbol="row.symbol">
              <summary>
                <span class="signals__card-head">
                  <span class="signals__card-name">{{ row.name }}<span class="faint">{{ row.symbol }}</span></span>
                  <span class="signals__card-chevron" aria-hidden="true">⌄</span>
                </span>
                <span class="signals__card-metrics">
                  <span class="signals__card-metric signals__card-margin"><span>{{ t('margin_of_safety') }}</span><strong data-testid="signal-card-margin">{{ margin(row.anchoredMargin) }}</strong></span>
                  <span class="signals__card-metric"><span>{{ t('signals_card_value') }}</span><span data-testid="signal-card-value">{{ money(row.currency, row.anchorValue) }}</span></span>
                  <span class="signals__card-metric"><span>{{ t('stock_price') }}</span><span data-testid="signal-card-price">{{ money(row.currency, row.price) }}</span></span>
                </span>
              </summary>
              <div class="signals__card-details">
                <dl>
                  <div><dt>{{ t('signals_anchor_column') }}</dt><dd>{{ money(row.currency, row.anchorValue) }} · {{ margin(row.anchoredMargin) }} · {{ row.anchorSource === 'v4' ? t('signals_anchor_v4') : t('signals_anchor_v3') }}</dd></div>
                  <div><dt>{{ t('signals_v3_column') }}</dt><dd>{{ money(row.currency, row.v3Value) }} · {{ margin(row.v3Margin) }}</dd></div>
                  <div><dt>{{ t('signals_quote_column') }}</dt><dd>{{ row.priceDate }} · {{ row.currency }}</dd></div>
                </dl>
                <a :href="'#/stock/' + row.symbol + '/dcf'">{{ t('signals_card_open') }}</a>
              </div>
            </details>
          </div>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getSignalArtifact, SIGNAL_DATA_URL, signalArtifactUrl } from '../api/signals'
import { money } from '../lib/format'
import { isKnownFactIssue } from '../config/knownFactIssues'

const { t, locale } = useI18n()
const artifact = ref(null)
const error = ref(false)
const dataUrl = computed(() => signalArtifactUrl.value || SIGNAL_DATA_URL)
const paused = computed(() => artifact.value?.state === 'paused')
const baseArtifact = computed(() => (paused.value ? artifact.value.lastQualified : artifact.value))
const referenceDate = computed(() => baseArtifact.value?.generatedAt || artifact.value?.generatedAt || '')
// A reference body cached from before a withhold must not resurrect a known
// issue row. The rebuilt artifact has already removed these rows; this gate also
// covers an older release body read by a newer client.
const rows = computed(() => (baseArtifact.value?.rows || []).filter((row) => !isKnownFactIssue(row.symbol)))
const sortKey = ref('')
const sortDescending = ref(true)
const sortedRows = computed(() => {
  if (!sortKey.value) return rows.value
  const key = sortKey.value
  const direction = sortDescending.value ? -1 : 1
  const collator = new Intl.Collator(locale.value)
  const strings = { name: 'name', quote: 'priceDate' }
  const numbers = { price: 'price', v3: 'v3Margin', anchor: 'anchoredMargin' }
  return [...rows.value].sort((a, b) => {
    let compared
    if (strings[key]) compared = collator.compare(String(a[strings[key]] ?? ''), String(b[strings[key]] ?? ''))
    else {
      const left = Number(a[numbers[key]])
      const right = Number(b[numbers[key]])
      if (!Number.isFinite(left) && !Number.isFinite(right)) compared = 0
      else if (!Number.isFinite(left)) return 1
      else if (!Number.isFinite(right)) return -1
      else compared = left - right
    }
    return compared * direction || String(a.symbol).localeCompare(String(b.symbol))
  })
})
const toggleSort = (key) => {
  if (sortKey.value === key) sortDescending.value = !sortDescending.value
  else {
    sortKey.value = key
    sortDescending.value = !['name', 'quote'].includes(key)
  }
}
const selectSort = (event) => {
  sortKey.value = event.target.value
  sortDescending.value = Boolean(sortKey.value) && !['name', 'quote'].includes(sortKey.value)
}
const toggleDirection = () => { if (sortKey.value) sortDescending.value = !sortDescending.value }
const ariaSort = (key) => sortKey.value === key ? (sortDescending.value ? 'descending' : 'ascending') : undefined
const arrow = (key) => sortKey.value !== key ? '↕' : sortDescending.value ? '↓' : '↑'
const exclusionTotal = computed(() => baseArtifact.value?.policy?.exclusions?.primaryTotal)
const margin = (value) => (value * 100).toFixed(1) + '%'
const localeSeparator = computed(() => (String(locale.value).startsWith('zh') ? '、' : ', '))
const exclusionLabels = {
  V4_MODEL_STATUS_NOT_OK: 'signals_excl_V4_MODEL_STATUS_NOT_OK',
  V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED: 'signals_excl_V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED',
  V4_QUOTE_UNIT_UNVERIFIED: 'signals_excl_V4_QUOTE_UNIT_UNVERIFIED',
  V4_QUOTE_HISTORICAL: 'signals_excl_V4_QUOTE_HISTORICAL',
  V4_MARGIN_BELOW_THRESHOLD: 'signals_excl_V4_MARGIN_BELOW_THRESHOLD',
  V3_MARGIN_BELOW_THRESHOLD: 'signals_excl_V3_MARGIN_BELOW_THRESHOLD',
}
const exclusions = computed(() => {
  const primary = baseArtifact.value?.policy?.exclusions?.primary || {}
  return Object.entries(primary)
    .filter(([, count]) => count > 0)
    .map(([code, count]) => ({ code, count, label: t(exclusionLabels[code] || 'signals_excl_OTHER') }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
})

onMounted(async () => {
  try { artifact.value = await getSignalArtifact() } catch { error.value = true }
})
</script>

<style scoped>
.signals { max-width: 1180px; margin: 28px auto 60px; }
.signals .panel__body { display: grid; gap: 12px; }
.signals__lead { font-size: 16px; line-height: 1.65; }
.signals__rule, .signals__summary { font-size: 14px; line-height: 1.65; }
.signals__note { color: var(--text-muted); font-size: 13px; line-height: 1.65; }
.signals__links { font-size: 14px; }
.signals__error { color: var(--danger, #b42318); }
.signals__paused { padding: 10px 12px; border: 1px solid var(--border); border-left: 4px solid var(--accent); border-radius: 6px; font-size: 14px; line-height: 1.6; }
.signals__scroll { overflow-x: auto; }
.signals__sort { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: inherit; text-align: right; cursor: pointer; }
.signals__sort:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 2px; }
.signals__arrow { color: var(--text-muted); font-size: 12px; }
.signals__cards { display: none; }
.signals__mobile-sort { display: none; }
.signals__table { width: 100%; min-width: 680px; border-collapse: collapse; font-size: 13px; }
.signals__table th, .signals__table td { padding: 8px 10px; border-bottom: 1px solid var(--border); text-align: right; vertical-align: top; }
.signals__table th:first-child, .signals__table td:first-child { text-align: left; }
.signals__table thead th { font-weight: 600; color: var(--text-muted); }
.signals__table tbody th { font-weight: 500; }
.signals__table tbody th span { display: block; }
.signals__margin { display: block; color: var(--text-muted); }
.signals__source { display: block; font-size: 12px; }
@media (max-width: 640px) {
  .signals__scroll { display: none; }
  .signals__mobile-sort { display: flex; align-items: center; gap: 8px; }
  .signals__mobile-sort label { font-size: 13px; color: var(--text-muted); }
  .signals__mobile-sort select, .signals__mobile-sort button { min-height: 44px; border: 1px solid var(--border-strong); border-radius: 6px; background: var(--surface); color: var(--text); font: inherit; font-size: 14px; }
  .signals__mobile-sort select { flex: 1; min-width: 0; padding: 0 8px; }
  .signals__mobile-sort button { flex: none; padding: 0 10px; }
  .signals__mobile-sort button:disabled { color: var(--text-muted); opacity: .65; }
  .signals__mobile-sort :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .signals__cards { display: grid; gap: 8px; }
  .signals__card { border: 1px solid var(--border); border-radius: 8px; background: var(--surface); }
  .signals__card summary { display: block; min-height: 44px; padding: 10px 12px; list-style: none; cursor: pointer; }
  .signals__card summary::-webkit-details-marker { display: none; }
  .signals__card summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 8px; }
  .signals__card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
  .signals__card-name { min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
  .signals__card-name .faint { display: block; margin-top: 2px; font-size: 12px; font-weight: 400; }
  .signals__card-chevron { flex: none; color: var(--text-muted); }
  .signals__card[open] .signals__card-chevron { transform: rotate(180deg); }
  .signals__card-metrics { display: grid; grid-template-columns: 1.1fr 1fr 1fr; gap: 6px 8px; margin-top: 8px; }
  .signals__card-metric { display: flex; flex-direction: column; gap: 1px; font-size: 14px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .signals__card-metric > span:first-child { color: var(--text-muted); font-size: 11px; line-height: 1.35; }
  .signals__card-margin strong { font-size: 18px; line-height: 1.25; }
  .signals__card-details { border-top: 1px solid var(--border); padding: 10px 12px; }
  .signals__card-details dl { display: grid; gap: 6px; margin: 0 0 6px; }
  .signals__card-details dl > div { display: grid; grid-template-columns: 7em 1fr; gap: 8px; }
  .signals__card-details dt { color: var(--text-muted); font-size: 12px; }
  .signals__card-details dd { margin: 0; font-size: 13px; overflow-wrap: anywhere; }
  .signals__card-details a { display: inline-flex; align-items: center; min-height: 44px; font-weight: 600; }
}
</style>
