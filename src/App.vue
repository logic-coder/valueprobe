<template>
    <div class="app-shell">
    <button class="skip-link" type="button" @click="focusMain">{{ t('skip_to_content') }}</button>
    <div v-if="policyMismatch" class="policy-mismatch" role="status" data-testid="policy-mismatch">
      <span>{{ t('policy_mismatch_notice') }}</span>
      <button type="button" class="policy-mismatch__reload" @click="reloadShell">{{ t('policy_mismatch_reload') }}</button>
    </div>
    <header class="site-header">
      <div class="page-width-1440 site-header__inner">
        <a class="brand" href="#/" :aria-label="t('brand_home_label')">
          <svg class="brand__mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M4 22a12 12 0 1 1 24 0" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
            <path d="M16 22 23 11" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" />
            <circle cx="16" cy="22" r="2.4" fill="currentColor" />
          </svg>
          <span class="brand__name">value<em>probe</em></span>
          <span class="brand__tag">{{ t('brand_tag') }}</span>
        </a>

        <stock-search ref="searchInput" @select="openStock" />

        <div class="header-actions">
          <a href="#/watchlist" class="header-link watch-link" :aria-label="t('watchlist')">
            <q-icon name="star" size="16px" />
            <span v-if="watchlist.symbols.length" class="watch-link__count">{{ watchlist.symbols.length }}</span>
          </a>
          <a :href="compareHref" class="header-link compare-link" :aria-label="t('compare_title')" :title="t('compare_title')">
            <q-icon name="compare_arrows" size="16px" />
            <span v-if="compare.symbols.length" class="watch-link__count">{{ compare.symbols.length }}</span>
          </a>
          <a href="#" class="header-link locale-link" :class="{ 'text-bold': locale === 'zh-hans' }" @click.prevent="switchLocale('zh-hans')">中文</a>
          <a href="#" class="header-link locale-link" :class="{ 'text-bold': locale === 'en-us' }" @click.prevent="switchLocale('en-us')">EN</a>
          <q-select
            class="currency-select"
            dense
            borderless
            :model-value="display.currency"
            :options="currencyOptions"
            emit-value
            map-options
            hide-bottom-space
            :aria-label="t('display_currency')"
            @update:model-value="display.setCurrency"
          />
          <button class="icon-button theme-button" type="button" :aria-label="theme === 'dark' ? t('theme_to_light') : t('theme_to_dark')" @click="toggleTheme">
            <q-icon :name="theme === 'dark' ? 'light_mode' : 'dark_mode'" size="17px" />
          </button>
          <q-btn class="mobile-display" round flat icon="more_horiz" :aria-label="t('display_settings')">
            <q-menu auto-close>
              <q-list class="mobile-display__menu">
                <q-item tag="button" type="button" clickable :aria-pressed="locale === 'zh-hans'" @click="switchLocale('zh-hans')">
                  <q-item-section>简体中文</q-item-section>
                </q-item>
                <q-item tag="button" type="button" clickable :aria-pressed="locale === 'en-us'" @click="switchLocale('en-us')">
                  <q-item-section>English</q-item-section>
                </q-item>
                <q-separator />
                <q-item tag="button" type="button" clickable @click="toggleTheme">
                  <q-item-section>{{ t(theme === 'dark' ? 'theme_to_light' : 'theme_to_dark') }}</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
        </div>
      </div>
    </header>

    <section v-if="showTicker" class="ticker stock-head">
      <div class="page-width-1440 ticker__inner">
        <div class="ticker__crumb">
          <a href="#/">{{ t('stocks') }}</a> / {{ displayCompany }}
        </div>
        <div class="ticker__line">
          <div class="ticker__identity">
            <h1 class="ticker__name" :title="t('name_as_reported')">{{ displayCompany }}</h1>
            <div class="ticker__meta">
              <span class="ticker__code">{{ stock.symbol || '601398' }} · {{ stock.exchange_ || 'SHSE' }}</span>
              <button
                v-if="currentSymbol"
                type="button"
                class="star-button"
                :class="{ 'is-on': watched }"
                :aria-pressed="watched"
                :aria-label="watched ? t('watch_remove') : t('watch_add')"
                @click="toggleWatch"
              >
                <q-icon :name="watched ? 'star' : 'star_border'" size="18px" />
              </button>
              <button
                v-if="currentSymbol"
                type="button"
                class="compare-button icon-button"
                :class="{ 'is-on': comparing }"
                :aria-pressed="comparing"
                :aria-label="comparing ? t('compare_remove_one') : t('compare_add_one')"
                :title="comparing ? t('compare_remove_one') : t('compare_add_one')"
                @click="toggleCompare"
              >
                <q-icon name="compare_arrows" size="18px" />
              </button>
            </div>
          </div>
          <div class="ticker__price">
            <template v-if="workingPrice">
              <editable-value
                class="ticker__quote"
                :model-value="workingPrice.value"
                :display="money(stock.currency, workingPrice.value)"
                :native="codeOf(stock.currency) || stock.currency"
                :converted="convertedIn(stock.currency, workingPrice.value)"
                :label="t('working_price')"
                :currency="codeOf(stock.currency) || stock.currency"
                @update:model-value="dcfStore.setWorkingPrice(currentSymbol, $event)"
              />
              <div v-if="priceEdited" class="ticker__aside">{{ t('price_edited_note', { price: money(stock.currency, priceValue) }) }}</div>
            </template>
            <template v-else>
              <div class="ticker__quote">{{ moneyIn(stock.currency, priceValue) }}</div>
              <div class="ticker__aside">{{ t('price_native_note') }}</div>
            </template>
          </div>
        </div>
      </div>
    </section>

    <main id="main" class="site-main page-width-1440" tabindex="-1">
      <router-view v-if="ready" @find-stock="searchInput?.focus()" />
      <div v-else class="row justify-center q-pa-xl"><q-spinner-dots color="primary" size="34px" /></div>
    </main>

    <footer class="site-footer">
      <div class="page-width-1440 site-footer__inner">
        <span>{{ t('footer_tagline') }}</span>
        <span class="muted">{{ t('footer_note') }}</span>
        <a :href="repoUrl" target="_blank" rel="noreferrer">GitHub</a>
        <a :href="issuesUrl" target="_blank" rel="noreferrer">{{ t('footer_issues') }}</a>
        <a href="#/signals">{{ t('signals_title') }}</a>
        <a href="#/method">{{ t('footer_method') }}</a>
        <a href="#/about">{{ t('footer_about') }}</a>
        <a href="#/about">MIT</a>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { parseSymbol } from './config/markets'
import { readStored, writeStored } from './lib/storage'
import { REPO_URL, REPO_ISSUES_URL } from './config/site'
import { useStockStore } from './store/stock'
import { useCompareStore } from './store/compare'
import { useWatchlistStore } from './store/watchlist'
import { useDisplayStore, codeOf } from './store/display'
import { useDcfStore } from './store/dcf'
import { usePolicyStore } from './store/policy'
import { money, parseAmount } from './lib/format'
import EditableValue from './components/EditableValue.vue'
import StockSearch from './components/StockSearch.vue'
import { useMoney } from './composables/useMoney'
import { signalArtifactState } from './api/signals'

const { locale, t } = useI18n()
const focusMain = () => document.getElementById('main')?.focus()
const route = useRoute()
const router = useRouter()
const stockStore = useStockStore()
const watchlist = useWatchlistStore()
const compare = useCompareStore()
const currentSymbol = computed(() => {
  const parsed = parseSymbol(route.params.symbol || '')
  return parsed.ok ? parsed.symbol : ''
})
const watched = computed(() => Boolean(currentSymbol.value) && watchlist.symbols.includes(currentSymbol.value))
const toggleWatch = () => watchlist.toggle(currentSymbol.value)
const comparing = computed(() => Boolean(currentSymbol.value) && compare.symbols.includes(currentSymbol.value))
const toggleCompare = () => compare.toggle(currentSymbol.value)
const compareHref = computed(() => '#/compare' + (compare.symbols.length ? '?s=' + compare.symbols.join(',') : ''))
// Per-route document titles: a stock page names the company, other pages name themselves.
const ROUTE_TITLES = { home: 'home_title', watchlist: 'watchlist', compare: 'compare_title', about: 'about_title', method: 'method_title', signals: 'signals_title' }
// "/" focuses the lookup, the way search-first sites do; fields keep their own keys.
const searchInput = ref(null)
const isTyping = (target) => target instanceof HTMLElement
  && (target.matches('input, textarea, select, [contenteditable="true"]'))
const onSlash = (event) => {
  if (event.key !== '/' || event.isComposing || event.metaKey || event.ctrlKey || isTyping(event.target)) return
  event.preventDefault()
  searchInput.value?.focus()
}

const pageTitle = computed(() => {
  if (currentSymbol.value) return [displayCompany.value, 'valueprobe'].join(' · ')
  const paused = String(route.name) === 'signals' && signalArtifactState.value === 'paused'
  const key = paused ? 'signals_title_paused' : ROUTE_TITLES[String(route.name)]
  return key ? t(key) + ' · valueprobe' : t('doc_title')
})

// A bad or unrelated path renders the not-found page; the last stock's hero must not stay above it.
const showTicker = computed(() => Boolean(currentSymbol.value))
const repoUrl = REPO_URL
const issuesUrl = REPO_ISSUES_URL

const ready = ref(true)
const policyStore = usePolicyStore()
const publishedEntry = computed(() => policyStore.entryOf(currentSymbol.value))
const stock = computed(() => {
  if (stockStore.symbol === currentSymbol.value && stockStore.stock) return stockStore.stock
  const [exchange_, symbol] = currentSymbol.value.split(':')
  return { company: publishedEntry.value?.name || currentSymbol.value, currency: publishedEntry.value?.inputs.currency, exchange_, symbol }
})
// The published entry is authoritative beside its own valuation numbers; a quote feed may carry a stale or shared name.
const displayCompany = computed(() => publishedEntry.value?.name || stock.value.company || t('default_company'))
const priceValue = computed(() => {
  const entry = publishedEntry.value
  return String((entry ? entry.price : parseAmount(stock.value.price)) ?? '')
})
const dcfStore = useDcfStore()
const workingPrice = computed(() => (currentSymbol.value && dcfStore.workingPrice.symbol === currentSymbol.value ? dcfStore.workingPrice : null))
const priceEdited = computed(() => workingPrice.value !== null && Number(workingPrice.value.value) !== Number(priceValue.value))
watch(pageTitle, (value) => { document.title = value }, { immediate: true })
const display = useDisplayStore()
const { moneyIn, convertedIn } = useMoney()

const currencyOptions = computed(() => [
  { label: t('currency_native'), value: '' },
  { label: 'CNY', value: 'CNY' },
  { label: 'USD', value: 'USD' },
  { label: 'HKD', value: 'HKD' },
])

const theme = ref('light')
const applyTheme = (value) => {
  theme.value = value
  document.documentElement.dataset.theme = value
  writeStored('fv-theme', value)
}
const toggleTheme = () => applyTheme(theme.value === 'dark' ? 'light' : 'dark')

const openStock = symbol => router.push('/stock/' + symbol + '/dcf')

const switchLocale = (value) => {
  locale.value = value
  writeStored('fv-locale', value)
}

// A published-data/policy version mismatch is announced, never force-reloaded:
// the reader decides when it is safe to discard an in-progress trial.
const policyMismatch = ref(false)
const onPolicyMismatch = () => { policyMismatch.value = true }
const reloadShell = () => window.location.reload()

onMounted(() => {
  window.addEventListener('keydown', onSlash)
  window.addEventListener('fv:policy-mismatch', onPolicyMismatch)
  const saved = readStored('fv-theme')
  const system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  applyTheme(saved === 'dark' || saved === 'light' ? saved : system)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onSlash)
  window.removeEventListener('fv:policy-mismatch', onPolicyMismatch)
})
</script>
