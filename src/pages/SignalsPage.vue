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
        <p class="signals__lead">{{ paused ? t('signals_lead_paused') : t('signals_lead') }}</p>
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
              retained: artifact.summary.retainedSignals,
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
          <p v-if="paused" class="signals__note signals__reference-note">{{ t('signals_reference_note') }}</p>
          <p class="signals__note">{{ paused ? t('signals_evidence_note_paused') : t('signals_evidence_note') }}</p>
          <p class="signals__links">
            <a :href="dataUrl" :download="paused ? 'signals-paused.json' : 'signals.json'">{{ paused ? t('signals_download_paused') : t('signals_download') }}</a>
            · <a href="#/method">{{ t('signals_method_link') }}</a>
          </p>
          <div class="signals__scroll">
            <table class="signals__table">
              <caption class="sr-only">{{ paused ? t('signals_table_caption_paused') : t('signals_table_caption') }}</caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('peer_company') }}</th>
                  <th scope="col">{{ t('signals_quote_column') }}</th>
                  <th scope="col">{{ t('stock_price') }}</th>
                  <th scope="col">{{ t('signals_v3_column') }}</th>
                  <th scope="col">{{ t('signals_anchor_column') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in rows" :key="row.symbol">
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

const { t, locale } = useI18n()
const artifact = ref(null)
const error = ref(false)
const dataUrl = computed(() => signalArtifactUrl.value || SIGNAL_DATA_URL)
const paused = computed(() => artifact.value?.state === 'paused')
const baseArtifact = computed(() => (paused.value ? artifact.value.lastQualified : artifact.value))
const rows = computed(() => baseArtifact.value?.rows || [])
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
.signals__table { width: 100%; min-width: 680px; border-collapse: collapse; font-size: 13px; }
.signals__table th, .signals__table td { padding: 8px 10px; border-bottom: 1px solid var(--border); text-align: right; vertical-align: top; }
.signals__table th:first-child, .signals__table td:first-child { text-align: left; }
.signals__table thead th { font-weight: 600; color: var(--text-muted); }
.signals__table tbody th { font-weight: 500; }
.signals__table tbody th span { display: block; }
.signals__margin { display: block; color: var(--text-muted); }
.signals__source { display: block; font-size: 12px; }
</style>
