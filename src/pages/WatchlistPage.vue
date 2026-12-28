<template>
  <div class="watchlist">
    <section class="panel">
      <div class="panel__head">
        <h1 class="panel__title">{{ t('watchlist') }}</h1>
        <span class="faint">{{ t('watchlist_hint') }}</span>
        <div class="wl__tools">
          <a v-if="store.symbols.length > 1" class="wl__tool" :href="'#/compare?s=' + store.symbols.slice(0, 5).join(',')">{{ t('compare_open') }}</a>
          <button type="button" class="wl__tool" @click="download('json')">{{ t('watch_export') }}</button>
          <button type="button" class="wl__tool" @click="download('csv')">{{ t('watch_export_csv') }}</button>
          <label class="wl__tool">
            {{ t('watch_import') }}
            <input class="sr-only" type="file" accept="application/json,.json" @change="(event) => importFrom(event, importWatchlist)" />
          </label>
          <label class="wl__tool">
            {{ t('watch_import_csv') }}
            <input class="sr-only wl__csv" type="file" accept=".csv,text/csv" @change="(event) => importFrom(event, importWatchCsv)" />
          </label>
        </div>
      </div>
      <div class="panel__body">
        <p v-if="allFailed" class="muted wl__failed">
          {{ t('rows_failed') }}
          <button type="button" class="wl__tool" :disabled="retrying" @click="retry">{{ retrying ? t('retrying') : t('retry') }}</button>
        </p>
        <div v-if="!store.symbols.length" class="empty-state">
          <span class="empty-state__title">{{ t('watchlist_empty_title') }}</span>
          <span class="muted">{{ t('watchlist_empty') }} <a href="#/">{{ t('watchlist_empty_link') }}</a></span>
          <ol class="empty-state__steps">
            <li>{{ t('watchlist_step_find') }}</li>
            <li>{{ t('watchlist_step_star') }}</li>
          </ol>
        </div>
        <div v-else class="wl__scroll">
        <table class="wl__table">
          <thead>
            <tr>
              <th scope="col">{{ t('peer_company') }}</th>
              <th scope="col">{{ t('stock_price') }}</th>
              <th scope="col">P/E</th>
              <th scope="col">{{ t('fair_value') }}</th>
              <th scope="col">{{ t('margin_of_safety') }}</th>
              <th scope="col"><span class="sr-only">{{ t('actions') }}</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.symbol">
              <th scope="row">
                <a :href="'#/stock/' + row.symbol + '/dcf'">{{ row.name }}</a>
                <span class="faint">{{ row.symbol }}</span>
                <span v-if="row.priceDate" class="faint wl__asof">{{ row.priceDate }}</span>
              </th>
              <td :data-label="t('stock_price')">{{ row.price === null ? 'n/a' : moneyIn(row.currency, row.price) }}
                  <span v-if="row.quoteNote" class="faint wl__asof">{{ row.quoteNote }}</span>
                </td>
              <td :data-label="'P/E'">{{ row.pe === null ? 'n/a' : row.pe.toFixed(1) + '×' }}</td>
              <td :data-label="t('fair_value')" :title="row.policyNote || null">
                {{ row.fairValue === null ? 'n/a' : moneyIn(row.currency, row.fairValue) }}
                <span v-if="row.trialOnly" class="faint wl__asof">{{ t('valuation_trial_only') }}</span>
                <span v-if="row.comparisonLabel" class="faint wl__asof">{{ row.comparisonLabel }}</span>
                <span v-if="row.policyNote" class="sr-only">{{ row.policyNote }}</span>
              </td>
              <td :data-label="t('margin_of_safety')" :title="row.policyNote || null">{{ row.mos === null ? 'n/a' : row.mos + '%' }}</td>
              <td>
                <button type="button" class="wl__remove" :aria-label="t('watch_remove') + ' ' + row.name + ' ' + row.symbol" @click="remove(row.symbol)">×</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="store.symbols.length === 1" class="empty-state__next muted">{{ t('watchlist_one') }}</p>
        <p class="faint wl__note">{{ t('list_margin_note') }}</p>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import { api } from '../api'
import { exportWatchlist, exportWatchlistCsv, importWatchCsv, importWatchlist } from '../lib/watchlist'
import { publishedListRow } from '../lib/watchlistView'
import { useWatchlistStore } from '../store/watchlist'
import { getPolicyEntry } from '../api/policy'
import { useMoney } from '../composables/useMoney'
import { useUndoNotify } from '../composables/useUndoNotify'

const { t } = useI18n()
const $q = useQuasar()
const { moneyIn } = useMoney()
const { notifyUndo } = useUndoNotify()
const store = useWatchlistStore()
const rows = ref([])
const retrying = ref(false)

const load = async () => {
  const symbols = store.symbols.slice()
  if (!symbols.length) { rows.value = []; return }
  // One release file per watched symbol, not the whole public summary: a list of three
  // rows should not download five hundred. The published entry replaces the provider
  // snapshot; without one the snapshot is all there is.
  const settled = await Promise.allSettled(symbols.map(async (symbol) => {
    const published = await getPolicyEntry(symbol)
    const entry = published?.entry ?? null
    return { entry, artifactMissing: published === null, stock: entry ? null : await api.getStock(symbol) }
  }))
  if (store.symbols.join(',') !== symbols.join(',')) return
  rows.value = settled.map((item, index) => {
    const loaded = item.status === 'fulfilled' ? item.value : { entry: null, artifactMissing: false, stock: null }
    return publishedListRow(loaded.stock, symbols[index], loaded.entry, t, loaded.artifactMissing)
  })
}

const allFailed = computed(() => rows.value.length > 0 && rows.value.every((row) => row.price === null))
const retry = async () => {
  retrying.value = true
  await load()
  retrying.value = false
}

const remove = (symbol) => {
  const snapshot = store.symbols.slice()
  store.remove(symbol)
  notifyUndo(t('watch_removed'), snapshot, (list) => store.restore(list))
}

const download = (kind) => {
  const csv = kind === 'csv'
  const blob = new Blob([csv ? exportWatchlistCsv() : exportWatchlist()], { type: csv ? 'text/csv' : 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'watchlist-' + new Date().toISOString().slice(0, 10) + (csv ? '.csv' : '.json')
  link.click()
  URL.revokeObjectURL(url)
  $q.notify({ message: t('watch_exported'), icon: 'download', color: 'positive', timeout: 1600 })
}

const importFrom = async (event, importer) => {
  const file = event.target.files?.[0]
  if (!file) return
  const before = store.symbols.length
  importer(await file.text())
  store.reload()
  const added = store.symbols.length - before
  $q.notify({
    message: added ? t('watch_imported', { count: added }) : t('watch_nothing'),
    icon: 'upload',
    color: added ? 'positive' : 'grey-8',
    timeout: 2000,
  })
  event.target.value = ''
}

watch(() => store.symbols, load)
onMounted(load)
</script>
