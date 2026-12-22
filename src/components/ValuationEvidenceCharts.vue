<template>
  <div data-testid="financial-chart" :data-unit-state="unitOk ? 'reconciled' : 'unreconciled'">
    <p v-if="!unitOk" class="chart-empty faint">{{ t('chart_units_unreconciled') }}</p>
    <div v-else class="valuation-evidence">
      <p v-if="converted" class="valuation-evidence__converted faint" data-testid="chart-converted-note">{{ t('converted_note', { currency: display.currency, native: currency }) }}</p>
      <valuation-bridge-chart :symbol="symbol" :currency="currency" />
      <earnings-cash-chart :symbol="symbol" :currency="currency" :cashflow-basis="stock.cashflow_basis || ''" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplayStore } from '../store/display'
import { useStockStore } from '../store/stock'
import { usePolicyStore } from '../store/policy'
import { codeOf } from '../store/display'
import { quoteUnitReconciliation } from '../lib/unreconciledUnits'
import ValuationBridgeChart from './ValuationBridgeChart.vue'
import EarningsCashChart from './EarningsCashChart.vue'

const props = defineProps({ symbol: { type: String, default: '' } })
const { t } = useI18n()
const display = useDisplayStore()
const stockStore = useStockStore()
const policyStore = usePolicyStore()
const stock = computed(() => stockStore.stock || {})
const entry = computed(() => policyStore.entryOf(props.symbol))
const unitOk = computed(() => !stock.value.symbol || quoteUnitReconciliation(stock.value).ok)
const currency = computed(() => codeOf(stock.value.currency || entry.value?.inputs?.currency || ''))
const converted = computed(() => Boolean(display.currency) && display.currency !== currency.value)
</script>

<style scoped>
.valuation-evidence { display: grid; gap: 24px; min-width: 0; }
.valuation-evidence > :deep(.valuation-chart + .valuation-chart) { margin-top: 0; padding-top: 0; border-top: 0; }
</style>
