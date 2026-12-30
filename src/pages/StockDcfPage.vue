<template>
  <stock-not-found-page v-if="!parsed.ok" />
  <div v-else>
    <data-state-banner
      :state="state"
      :data-at="dataAt"
      :fallback="meta.fallback"
      :providers="meta.providers || []"
      :skips="meta.skips || []"
      :as-of="meta.asOf || ''"
      :busy="retrying"
      :disabled="loading"
      @retry="reload"
      @manual="toManual"
      @live="toLive"
    />
    <p v-if="quoteReverseHint" class="quote-reverse-hint">
      <router-link :to="{ name: 'quote-reverse', query: { symbol } }">{{ t('qr_entry') }}</router-link>
    </p>
    <div class="workspace">
      <div v-if="!tabReady" class="panel q-pa-md">
        <q-skeleton type="rect" height="160px" />
      </div>
      <dcf-tab
        v-else-if="isManual || stockStore.stock || policyStore.entryOf(symbol)"
        :symbol="symbol"
        @reload="reload"
      />
      <section v-if="tabReady && (isManual || stockStore.stock)" class="panel chart-panel">
        <div class="panel__head"><h2 class="panel__title">{{ t('chart_title') }}</h2></div>
        <div class="panel__body">
          <valuation-evidence-charts :symbol="symbol" />
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { useRoute } from 'vue-router'
import { parseSymbol } from '../config/markets'
import { modelAllowsComparison } from '../lib/comparisonEligibility'
import { invalidatePolicyMetadata } from '../api/policy'
import { addRecent } from '../lib/recent'
import { useStockStore } from '../store/stock'
import { useDcfStore } from '../store/dcf'
import { useDataStateStore } from '../store/dataState'
import { usePolicyStore } from '../store/policy'
import DcfTab from '../components/stock/DcfTab.vue'
import ValuationEvidenceCharts from '../components/ValuationEvidenceCharts.vue'
import DataStateBanner from '../components/DataStateBanner.vue'
import StockNotFoundPage from './StockNotFoundPage.vue'

const route = useRoute()
const { t } = useI18n()
const $q = useQuasar()
const stockStore = useStockStore()
const dcfStore = useDcfStore()
const sourceStore = useDataStateStore()
const policyStore = usePolicyStore()

const parsed = computed(() => parseSymbol(route.params.symbol || ''))
const symbol = computed(() => (parsed.value.ok ? parsed.value.symbol : ''))

const isManual = computed(() => sourceStore.stateOf(symbol.value) === 'manual')
// A record without a publishable point estimate still answers "what does this
// quote require", so the reverse entry stays reachable from its stock page.
const quoteReverseHint = computed(() => {
  const entry = policyStore.entryOf(symbol.value)
  if (!entry || entry.withheld) return false
  return !modelAllowsComparison(entry).eligible
})
const settled = ref(false)
const loading = ref(false)
const tabReady = computed(() => settled.value && !stockStore.loading && !loading.value)
const state = computed(() => sourceStore.stateOf(symbol.value))
const meta = computed(() => sourceStore.metaOf(symbol.value))
const dataAt = computed(() => meta.value.dataAt || 0)

const load = async () => {
  loading.value = true
  settled.value = false
  if (!parsed.value.ok) {
    stockStore.notFound = true
    loading.value = false
    return
  }
  const target = symbol.value
  try {
    await Promise.all([stockStore.loadStock(target), policyStore.load(target)])
    if (symbol.value !== target) return
    if (!stockStore.stock && !isManual.value) sourceStore.setMode(symbol.value, 'error')
    else {
      // Financials and view are not needed for the published headline, which is
      // already in the local release file. Let the page render, then fill them in.
      dcfStore.preFetch(target).catch(() => {})
    }
    if (symbol.value !== target) return
    if (stockStore.stock) addRecent(symbol.value, stockStore.stock.company)
    settled.value = true
  } finally {
    loading.value = false
  }
}

const retrying = ref(false)
const reload = async () => {
  if (retrying.value) return
  retrying.value = true
  try {
    invalidatePolicyMetadata()
    await load()
  } finally {
    retrying.value = false
  }
}

const toManual = () => {
  // Switching to manual mode drops the loaded financials and reseeds the
  // calculator. Ask first: a reader midway through a trial must not lose it.
  $q.dialog({
    title: t('to_manual'),
    message: t('to_manual_confirm'),
    cancel: { label: t('cancel'), flat: true },
    ok: { label: t('to_manual'), color: 'primary', unelevated: true },
    persistent: false,
  }).onOk(() => {
    sourceStore.markManual(symbol.value)
    dcfStore.financials.data = null
    stockStore.loadStock(symbol.value)
  })
}

const toLive = async () => {
  sourceStore.reset(symbol.value)
  await load()
}

watch(symbol, load)
onMounted(load)
</script>
