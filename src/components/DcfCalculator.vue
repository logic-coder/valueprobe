<template>
  <div class="dcf" data-testid="dcf">
    <nav class="dcf__nav" :aria-label="t('dcf_sections')">
      <button type="button" @click="focusAssumptions">{{ t('adjust_assumptions') }}</button>
      <button v-if="stressRows" type="button" @click="goToSection('dcf-stress')">{{ t('dcf_section_stress') }}</button>
      <button v-if="sensitivityGrid" type="button" @click="goToSection('dcf-sensitivity')">{{ t('dcf_section_sensitivity') }}</button>
      <button v-if="comparisonEnabled || hasPeers" type="button" @click="goToSection('dcf-checks')">{{ t('dcf_section_checks') }}</button>
    </nav>
    <q-card flat class="dcf__card panel">
      <div>
          <div class="dcf__band-col">
          <div v-if="!resultLoading && publicationNotice" class="dcf__official-note" data-testid="official-unavailable">
            {{ publicationNotice }}
            <button v-if="industryTrialOnly && !trialActive && basisReady" type="button" class="wl__tool" @click="markNonScenarioEdited">
              {{ t('valuation_start_trial') }}
            </button>
          </div>
          <dcf-result-bar
            :loading="resultLoading"
            :stock="stock"
            :official-present="Boolean(publishedOfficial)"
            :official-result="publishedOfficial || {}"
            :trial-active="trialActive"
            :trial-result="result"
            :live-summary="liveSummary"
            :basis-line="publishedOfficial ? basisLine : ''"
            :show-implied="comparisonEnabled"
            :comparison-enabled="comparisonEnabled"
            :official-comparison-enabled="officialComparisonEnabled"
            :comparison-status="policyEntry?.comparisonStatus || ''"
            :comparability="publishedOfficial ? policyEntry?.inputs.comparability || '' : ''"
            :official-context="officialContext"
            :trial-context="trialContext"
            :unavailable="!trialActive && !publishedOfficial"
            :margin-label="marginLabel"
            :reverse-state="reverseState"
            :reverse-low="reverseState === 'reverse_outside_range' ? result.reverseLow : null"
            :reverse-high="reverseState === 'reverse_outside_range' ? result.reverseHigh : null"
            :reverse-roe="reverseState === 'reverse_outside_range' ? result.reverseRoe : null"
            :cash="publishedOfficial ? policyEntry?.cash : null"
            :cash-unchecked="Boolean(publishedOfficial) && policyInputs?.model === 'owner' && !(Number(policyInputs?.cashMedian) > 0)"
            :security-key="props.symbol"
            :security-name="policyEntry?.name || ''"
            :quote-price="Number(result.stockPrice) > 0 ? Number(result.stockPrice) : null"
            :quote-date-label="quoteDateLabel"
            :stress="glanceStress"
            @reset="resetToDefaults"
          />
          </div>

        <q-card-section id="dcf-assumptions" ref="assumptionsHead" class="dcf__work" tabindex="-1">
          <div class="dcf__work-head">
          <dcf-header
            :providers="providers"
            :pinned-source="pinnedSource || ''"
            :edited="assumptionsEdited"
            @reset="resetToDefaults"
            @pin="pinSource"
          />
            <span v-if="!resultLoading" data-testid="assumption-state" class="dcf__pill" :class="assumptionsEdited ? 'dcf__pill--custom' : 'dcf__pill--default'">
              {{ t(assumptionsEdited ? 'scenario_custom' : 'default_assumptions') }}
            </span>
          </div>
          <p class="dcf__work-lead">{{ t('work_lead') }}</p>

          <div class="line-height-2 dcf__form">
            <div class="dcf__fields">
              <div class="dcf__field">
                <div class="dcf__field-head">
                  <div class="dcf__field-label">{{ t(baseField === 'eps' ? 'work_eps' : 'work_cash') }}</div>
                  <div v-if="baseField === 'eps' && stock.eps_period === 'FY'" class="dcf__field-hint">{{ t('eps_period_fy') }}</div>
                  <div v-else-if="baseField === 'eps'" class="dcf__field-hint">{{ t('work_eps_hint') }}</div>
                </div>
                <div class="dcf__field-control">
                  <q-skeleton v-if="loading" type="rect" height="28px" width="80px" />
                  <div v-else class="dcf__value dcf__value--eps">
                    <editable-value v-model="form[baseField]" :display="money(stock.currency, form[baseField])"
                      :native="currencyCode" :label="t(baseField === 'eps' ? 'earnings_per_share' : 'cash_per_share')" :currency="currencyCode" />
                  </div>
                </div>
              </div>

              <div class="dcf__field">
                <div class="dcf__field-head">
                  <div class="dcf__field-label">
                    <a-popover placement="top">
                      <span>{{ t('work_discount') }} <q-icon class="text-grey-7" name="help" /></span>
                      <template #content>{{ t('discount_rate_desc') }}</template>
                    </a-popover>
                  </div>
                </div>
                <div class="dcf__field-control">
                  <div class="stepper">
                    <q-btn class="stepper__btn" unelevated dense icon="remove" :aria-label="t('decrease')" @click="stepDiscount(-1)" />
                    <q-skeleton v-if="loading" type="rect" height="28px" width="80px" />
                    <input v-else v-model.number="form.discountRate" class="input-section" data-testid="field-discount" :aria-label="t('discount_rate')" type="number" :min="DISCOUNT_RATE_MIN" :max="DISCOUNT_RATE_MAX" @change="clampDiscount" />
                    <q-btn class="stepper__btn" unelevated dense icon="add" :aria-label="t('increase')" @click="stepDiscount(1)" />
                    <span class="stepper__unit">%</span>
                  </div>
                </div>
                <assumption-track
                  :current="Number(form.discountRate)"
                  :origin="defaultDiscount"
                  :min="6"
                  :max="16"
                  :label="t('track_default')"
                  :input-label="t('discount_rate')"
                  :reset-label="t('restore_default_assumptions')"
                  testid="track-discount"
                  @update:current="setDiscount"
                  @reset="resetDiscount"
                />
                <div v-if="!loading && rateNote" class="dcf__field-note dcf__rate-note" data-testid="discount-currency-note">
                  <q-icon name="info" size="14px" />
                  {{ t(rateNote) }}
                </div>
                <div v-if="!loading && !basisReady" class="dcf__field-note dcf__rate-note">{{ t('basis_unavailable') }}</div>
              </div>

              <div class="dcf__field">
                <div class="dcf__field-head">
                  <div class="dcf__field-label">{{ t('initial_growth') }}</div>
                </div>
                <div class="dcf__field-control">
                  <div class="stepper" :class="{ 'stepper--custom': growthOffDefault }">
                    <q-btn class="stepper__btn" unelevated dense icon="remove" :aria-label="t('decrease')" @click="decGrowthRate" />
                    <q-skeleton v-if="loading" type="rect" height="28px" width="80px" />
                    <input
                      v-else-if="dcfBasedOn === 'eps'"
                      v-model="form.growthRate"
                      class="input-section"
                      data-testid="field-growth"
                      :aria-label="t('growth_rate')"
                      type="number"
                      :max="growthCeiling"
                      outlined
                      @change="clampGrowth"
                    />
                    <input
                      v-else-if="dcfBasedOn === 'freecashflow'"
                      v-model="form.freecashflowGrowthRate"
                      class="input-section"
                      :aria-label="t('growth_rate')"
                      type="number"
                      :max="growthCeiling"
                      outlined
                      @change="clampGrowth"
                    />
                    <q-btn class="stepper__btn" unelevated dense icon="add" :aria-label="t('increase')" @click="incGrowthRate" />
                    <span class="stepper__unit">%</span>
                  </div>
                </div>
                <assumption-track
                  :current="currentGrowth"
                  :origin="defaultGrowth"
                  :min="0"
                  :max="growthCeiling"
                  :label="t('track_default')"
                  :input-label="t('growth_rate')"
                  :reset-label="t('restore_default_assumptions')"
                  testid="track-growth"
                  @update:current="applyGrowth"
                  @reset="resetGrowth"
                />
                <p class="dcf__field-note">{{ t('growth_cap_note') }} {{ growthCapDetail }}</p>
              </div>
            </div>


            <scenario-bar :keys="scenarioKeys" :active="activeScenario" @pick="setScenario" @reset="resetScenario" />
            <div v-if="!loading && stock.predictability != null && stock.predictability <= 1" class="dcf__warn">
              <q-icon name="error" size="15px" />
              <span>{{ t('dcf_low_predictability_warning') }}</span>
            </div>
            <q-separator />
            <details class="dcf__advanced" data-testid="advanced-assumptions">
              <summary>
                {{ t('advanced_assumptions') }}
                <span v-if="defaultTerminalGrowth != null" class="dcf__advanced-hint">{{ t('advanced_terminal_hint', { rate: percent(defaultTerminalGrowth) }) }}</span>
              </summary>
              <div class="dcf__terminal-row">
                <span class="dcf__field-label">{{ t('terminal_growth_short') }}</span>
                <div class="stepper stepper--sm">
                  <q-btn class="stepper__btn" unelevated dense icon="remove" :aria-label="t('decrease')" @click="stepTerminalGrowth(-1)" />
                  <q-skeleton v-if="loading" type="rect" height="15px" width="50px" />
                  <input v-else v-model="form.terminalGrowthRate" class="input-section" data-testid="field-terminal-growth" type="number" :min="TERMINAL_GROWTH_MIN" :aria-label="t('terminal_growth_short')" outlined @change="clampTerminal" />
                  <q-btn class="stepper__btn" unelevated dense icon="add" :aria-label="t('increase')" @click="stepTerminalGrowth(1)" />
                  <span class="stepper__unit">%</span>
                </div>
              </div>
              <p v-if="defaultTerminalGrowth != null" class="dcf__field-note">{{ t('default_terminal_growth_note', { rate: percent(defaultTerminalGrowth) }) }}</p>
              <div class="dcf__scenario">
                <a-popover placement="top">
                  <span class="dcf__scenario-label">{{ t('model') }} <q-icon class="text-grey-7" name="help" size="14px" /></span>
                  <template #content>{{ t('model_help') }}</template>
                </a-popover>
                <div class="dcf__scenario-btns" role="group" :aria-label="t('model')">
                  <q-btn
                    v-for="key in models"
                    :key="key"
                    dense
                    flat
                    size="sm"
                    padding="xs md"
                    :class="{ 'is-active': model === key }"
                    :label="t('model_' + key)"
                    @click="model = key"
                  />
                </div>
                <span class="dcf__scenario-note dcf__model-note">{{ t('model_suggested', { model: t('model_' + suggested) }) }}</span>
                <span v-if="classificationHint" class="dcf__scenario-note dcf__model-note">{{ classificationHint }}</span>
              </div>
              <!-- earnings basis -->
              <div class="dcf__row basis-row" role="radiogroup" :aria-label="t('earnings_basis')">
                <span class="basis-option">
                  <label class="basis-option__choice">
                    <q-radio v-model="dcfBasedOn" dense val="eps" :aria-label="t('eps')" />
                    {{ t('eps') }}
                    <span v-if="stock.eps_period === 'FY'" class="faint">{{ t('eps_period_fy') }}</span>
                  </label>
                  <a-popover placement="top" :label="t('eps') + ' ' + t('help')">
                    <q-icon class="text-grey-7" name="help" />
                    <template #content>{{ t('eps_desc') }}</template>
                  </a-popover>
                </span>
                <span class="basis-option">
                  <label class="basis-option__choice">
                    <q-radio v-model="dcfBasedOn" dense val="freecashflow" :disable="firmClaim" :aria-label="t('total_freecashflow')" />
                    {{ t('total_freecashflow') }}
                  </label>
                  <a-popover placement="top" :label="t('total_freecashflow') + ' ' + t('help')">
                    <q-icon class="text-grey-7" name="help" />
                    <template #content>{{ t('total_freecashflow_desc') }}</template>
                  </a-popover>
                </span>
              </div>
              <div
                v-if="!loading && stock.cashflow_basis && (stock.cashflow_basis !== 'invest' || dcfBasedOn === 'freecashflow')"
                class="dcf__rate-note"
                data-testid="fcf-basis-note"
              >
                <q-icon v-if="stock.cashflow_basis === 'invest'" name="info" size="16px" />
                {{ stock.cashflow_basis === 'ocf' ? t('fcf_basis_ocf') : stock.cashflow_basis === 'none' ? t('fcf_basis_none') : stock.cashflow_basis === 'fcff' ? t('fcf_basis_fcff') : stock.cashflow_basis === 'invest' ? t('fcf_basis_invest') : t('fcf_basis_equity') }}
              </div>
              <div v-if="!loading && residualIncome" class="dcf__rate-note" data-testid="residual-income-note">{{ t('residual_income_note') }}</div>
              <q-separator />

              <!-- stock price: the header is the only editor; this line only echoes it -->
              <div class="dcf__row dcf__price-echo">
                <div class="text-left">{{ t('stock_price') }}</div>
                <q-skeleton v-if="loading" type="rect" height="15px" width="50px" />
                <div v-else class="dcf__value" data-testid="price-echo">
                  {{ money(stock.currency, result.stockPrice) }}
                </div>
              </div>
              <div v-if="!loading && headerPriceHint" class="dcf__price-hint">{{ headerPriceHint }}</div>
              <q-separator />

              <!-- tangible book value -->
              <div class="dcf__row dcf__book">
                <div class="dcf__book-label">
                  <a-popover placement="top">
                    <span>
                      {{ t('book') }}
                      <q-icon class="text-grey-7" name="help" />
                    </span>
                    <template #content>{{ t('book_desc') }}</template>
                  </a-popover>
                  <label class="dcf__toggle">
                    <q-checkbox v-model="result.addToFairValue" size="xs" :disable="residualIncome" :aria-label="t('add_to_fair_value')" />
                    {{ t('add_to_fair_value') }}
                  </label>
                </div>
                <q-skeleton v-if="loading" type="rect" height="15px" width="50px" />
                <div v-else class="dcf__value">
                  <editable-value v-if="isManual" v-model="result.tbv" :display="money(stock.currency, result.tbv)" :native="currencyCode" :converted="convertedIn(stock.currency, result.tbv)" :label="t('book')" :currency="currencyCode" />
                  <template v-else>{{ moneyIn(stock.currency, result.tbv) }}</template>
                </div>
                <p v-if="result.addToFairValue && !residualIncome" class="dcf__book-note">{{ t('tbv_double_count_note') }}</p>
              </div>
              <q-separator />

              <div class="stage-grid">
                <section class="stage-panel">
                  <h3 class="stage-panel__title">
                    <a-popover placement="top">
                      <span>
                        {{ t('dcf_growth_in_the_next') }}
                        <q-icon class="text-grey-7" name="help" />
                      </span>
                      <template #content>{{ t('dcf_growth_in_the_next_desc') }}</template>
                    </a-popover>
                  </h3>
                  <div class="stage-row">
                    <span>{{ t('dcf_years') }}</span>
                    <div class="stepper">
                      <q-btn class="stepper__btn" unelevated dense icon="remove" :aria-label="t('decrease')" @click="form.years > 0 ? form.years-- : (form.years = 0)" />
                      <q-skeleton v-if="loading" type="rect" height="15px" width="50px" />
                      <input v-else v-model="form.years" class="input-section" data-testid="field-growth-years" :aria-label="t('growth_year_in_the_next')" type="number" outlined />
                      <q-btn class="stepper__btn" unelevated dense icon="add" :aria-label="t('increase')" @click="form.years++" />
                    </div>
                  </div>
                  <p v-if="!loading && growthNote" class="stage-panel__note">{{ growthNote }}</p>
                  <div class="stage-row stage-row--result">
                    <span>{{ t('growth_in_the_next_fair_value') }}</span>
                    <q-skeleton v-if="loading" type="rect" height="15px" width="50px" />
                    <strong v-else>{{ moneyIn(stock.currency, result.growthValue) }}</strong>
                  </div>
                </section>

                <section class="stage-panel">
                  <h3 class="stage-panel__title">
                    <a-popover placement="top">
                      <span>
                        {{ t('dcf_terminal') }}
                        <q-icon class="text-grey-7" name="help" />
                      </span>
                      <template #content>{{ t('dcf_terminal_desc') }}</template>
                    </a-popover>
                  </h3>
                  <div class="stage-row">
                    <span>{{ t('dcf_years') }}</span>
                    <div class="stepper">
                      <q-btn class="stepper__btn" unelevated dense icon="remove" :aria-label="t('decrease')" @click="decTerminalYears" />
                      <q-skeleton v-if="loading" type="rect" height="15px" width="50px" />
                      <input v-else v-model="form.yearsOfTerminalGrowth" class="input-section" :aria-label="t('years_of_terminal_growth')" type="number" outlined />
                      <q-btn class="stepper__btn" unelevated dense icon="add" :aria-label="t('increase')" @click="form.yearsOfTerminalGrowth++" />
                    </div>
                  </div>
                  <p v-if="!loading" class="stage-panel__note">{{ stageNote }}</p>
                  <div class="stage-row stage-row--result">
                    <span>{{ t('terminal_fair_value') }}</span>
                    <q-skeleton v-if="loading" type="rect" height="15px" width="50px" />
                    <strong v-else>{{ moneyIn(stock.currency, result.finiteTerminalValue) }}</strong>
                  </div>
                  <div v-if="!loading && result.continuationValue != null" class="stage-row stage-row--result">
                    <span>{{ t('continuation_value') }}</span>
                    <strong>{{ moneyIn(stock.currency, result.continuationValue) }}</strong>
                  </div>
                </section>
              </div>
              <q-separator />

              <!-- business predictability -->
              <div class="dcf__row">
                <div class="text-left text-subtitle2">
                  <a-popover placement="top">
                    <span>{{ t('business_predictability') }} <q-icon class="text-grey-7" name="help" /></span>
                    <template #content>{{ t('business_predictability_desc') }}</template>
                  </a-popover>
                </div>
                <div class="dcf__value">
                  <q-skeleton v-if="loading" type="rect" height="15px" width="150px" />
                  <q-rating
                    v-else
                    class="dcf__rating"
                    :model-value="stock.predictability"
                    :max="5"
                    color="grey"
                    color-selected="orange"
                    icon="star_border"
                    icon-half="star_half"
                    color-half="orange"
                    icon-selected="star"
                    size="1rem"
                    readonly
                    no-dimming
                  />
                </div>
              </div>
              <q-btn flat dense size="sm" class="dcf__wacc-btn" icon="functions" :label="t('wacc')" :aria-label="t('wacc')" @click="openWacc" />
            </details>
            <div v-if="display.converted" class="text-caption faint q-px-sm q-py-xs">
              {{ t('converted_note', { currency: display.currency, native: stock.currency || '' }) }}
            </div>
          </div>
        </q-card-section>

          <div v-if="stressRows || showProvenance || showSensitivity" class="dcf__diagnostics" :class="{ 'dcf__diagnostics--single': diagnosticsSingleColumn }">
            <div v-if="stressRows || showProvenance" class="dcf__diagnostics-main">
              <margin-stress v-if="!resultLoading && stressRows" id="dcf-stress" tabindex="-1" :rows="stressRows" :bank="policyInputs?.model === 'residual'"
                :quote="moneyIn(stock.currency, stressQuote)" :custom="assumptionsEdited" :currency="stock.currency || '¥'"
                :expectation="priceExpectation" :continuation="continuationStress(policyEntry, stressQuote)" :years="policyInputs?.years" />
              <policy-provenance
                v-if="showProvenance"
                :entry="policyEntry"
                :currency="stock.currency || '¥'"
                :earnings-label="earningsDateLabel"
                :quote-label="quoteDateLabel"
                :share-basis-label="shareBasisLabel"
                :show-explanation="showPublished"
              />
            </div>

            <sensitivity-panel
              v-if="showSensitivity"
              id="dcf-sensitivity"
              class="dcf__sens"
              tabindex="-1"
              :grid="sensitivityGrid"
              :currency="stock.currency || '¥'"
              :price="comparisonEnabled ? result.stockPrice : null"
            />
          </div>

          <div id="dcf-checks" class="dcf__evidence" tabindex="-1">
          <multiple-check-panel
            v-if="!loading && comparisonEnabled"
            class="dcf__mcheck"
            :bases="{ eps: form.eps, freecashflow: firmClaim ? null : form.freecashflow, tbv: result.tbv }"
            :price="result.stockPrice"
            :currency="stock.currency || '¥'"
            :fair-value="result.fairValue"
            :long-run="residualIncome ? null : form.eps"
          />

          <peer-compare-panel
            v-if="!loading && hasPeers"
            class="dcf__peers"
            :symbol="props.symbol"
            :basis-value="dcfBasedOn === 'freecashflow' ? form.freecashflow : form.eps"
            :fair-value="result.fairValue"
            :currency="stock.currency || '¥'"
            @open="openPeer"
          />
          </div>
      </div>
    </q-card>

    <div class="dcf__table">
      <slot name="financial-data" />
    </div>

    <wacc-dialog v-model:visible="waccVisible" v-model:wacc="wacc" :rate="waccRate" @apply="applyWacc" />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch, onBeforeUnmount, onMounted, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStockStore } from '../store/stock'
import { useDcfStore } from '../store/dcf'
import { usePolicyStore } from '../store/policy'
import { useDataStateStore } from '../store/dataState'
import { readManual, writeManual } from '../lib/manual'
import { adoptGrowth, officialGrowth, growthInputCeiling, clampGrowthInput, clampDiscountRate, clampTerminalGrowth, DISCOUNT_RATE_MIN, DISCOUNT_RATE_MAX, TERMINAL_GROWTH_MIN } from '../lib/assumptions'
import { buildDefaults, impliedGrowth, impliedOwnerGrowth, marginOfSafety, presentValue, residualIncomeValue, valueBand, fundingConsistentOwnerEarnings } from '../lib/dcf'
import { impliedResidualGrowth } from '../lib/impliedResidualGrowth'
import { REASON } from '../lib/reasons'
import { marginStress as calculateMarginStress, continuationStress } from '../lib/marginStress'
import MarginStress from './dcf/MarginStress.vue'
import AssumptionTrack from './dcf/AssumptionTrack.vue'
import { firmFreeCashFlow, suggestedModel, VALUATION_MODELS } from '../lib/valuationModel'
import { money, percent } from '../lib/format'
import { useMoney } from '../composables/useMoney'
import { codeOf } from '../store/display'
import { useLocale } from '../composables/useLocale'
import { rateForCurrency, reportingCurrency } from '../lib/riskFree'
import { quoteDateStatus } from '../lib/policy'
import { quoteAllowsComparison } from '../lib/comparisonEligibility'
import APopover from './APopover.vue'
import EditableValue from './EditableValue.vue'
import PolicyProvenance from './dcf/PolicyProvenance.vue'
import DcfHeader from './dcf/DcfHeader.vue'
import DcfResultBar from './dcf/DcfResultBar.vue'
import ScenarioBar from './dcf/ScenarioBar.vue'
import WaccDialog from './dcf/WaccDialog.vue'
import SensitivityPanel from './SensitivityPanel.vue'
import MultipleCheckPanel from './MultipleCheckPanel.vue'
import PeerComparePanel from './PeerComparePanel.vue'
import { buildSensitivityGrid } from '../lib/sensitivity'
import { peersFor } from '../lib/peers'
import { ERP_DEFAULT, buildUpRate } from '../lib/wacc'
import { applyScenario } from '../lib/scenarios'
import { useRouter } from 'vue-router'
import { providerLabel, registry } from '../data'
import { pinProvider, pinnedProvider } from '../data/preferences'

const { t } = useI18n()
const stockStore = useStockStore()
const dcfStore = useDcfStore()
const policyStore = usePolicyStore()
const sourceStore = useDataStateStore()
const props = defineProps({ symbol: { type: String, default: '' } })
const router = useRouter()
const { moneyIn, convertedIn, display } = useMoney()
const { listSeparator } = useLocale()

const emit = defineEmits(['change', 'change-result', 'reload'])

const isLoading = ref(true)
const loading = computed(() => dcfStore.loading)
const resultLoading = computed(() => isLoading.value || loading.value)
const stock = computed(() => stockStore.stock || {
  symbol: props.symbol,
  currency: policyEntry.value?.inputs.currency,
})
const currencyCode = computed(() => codeOf(stock.value.currency) || stock.value.currency || '')

const financials = computed(() => dcfStore.financials.data)
const selectedRate = computed(() => rateForCurrency(dcfStore.rates.byCurrency, reportingCurrency(stock.value) || stock.value.currency))
const indicator = computed(() => selectedRate.value.value)
const rateNote = computed(() => {
  const info = selectedRate.value
  if (!info.value || info.source === 'fallback') return 'discount_fallback_note'
  if (info.source === 'usd_proxy') return 'discount_hkd_proxy_note'
  if (info.source === 'bundled' || info.source === 'snapshot') return 'rate_bundled_note'
  return null
})
const growthNote = computed(() => {
  const key = dcfBasedOn.value === 'eps' ? 'eps' : 'fcf'
  if (stock.value?.growth_refused?.[key] === 'short') return t('growth_refused_note')
  const span = stock.value?.growth_window?.[dcfBasedOn.value === 'eps' ? 'eps' : 'fcf']
  const window = span ? t('growth_window', span) : ''
  if (dcfBasedOn.value === 'eps') {
    const latest = Number(stock.value?.ttm_eps_nri ?? stock.value?.ttm_eps)
    const base = Number.isFinite(stock.value?.earnings_base) ? stock.value.earnings_base : latest
    const official = officialGrowth({
      growth10: stock.value?.earning_growth_10y,
      growth5: stock.value?.earning_growth_5y,
      hasPositiveBase: base > 0 && Number.isFinite(latest),
    })
    const adopted = form.growthRate
    if (official.reason === 'missing') return t('growth_missing_note')
    if (official.reason === 'zeroed') {
      const historical = official.historical10 ?? official.historical5
      return t('growth_zeroed_note', { historical, window, adopted })
    }
    if (official.reason === 'no-window') return t('growth_no_window_note', { adopted })
    if (official.reason === 'capped') {
      return t('growth_capped_note', { historical: official.historical10 ?? official.historical5, window, cap: official.cap, adopted })
    }
    return t('growth_adopted_note', { historical: official.historical10 ?? official.historical5, window, adopted })
  }
  const info = adoptGrowth(stock.value?.cashflow_growth_10y)
  const adopted = form.freecashflowGrowthRate
  if (info.reason === 'missing') return t('growth_missing_note')
  if (info.reason === 'capped') return t('growth_capped_note', { historical: info.historical, window, cap: info.adopted, adopted })
  return t('growth_adopted_note', { historical: info.historical, window, adopted })
})
const stageNote = computed(() => {
  const years = (Number(form.years) || 0) + (Number(form.yearsOfTerminalGrowth) || 0)
  const discount = Number(form.discountRate)
  const terminal = Number(form.terminalGrowthRate)
  const effective = result.effectiveTerminalGrowth
  if (Number.isFinite(discount) && Number.isFinite(terminal) && Number.isFinite(effective) && terminal - effective > 0.005) {
    return t('stage_cap_note', { effective: effective.toFixed(2) })
  }
  return t('stage_horizon_note', { years })
})
const isManual = computed(() => sourceStore.stateOf(props.symbol) === 'manual')
const finiteOrNull = (value) => {
  if (value == null || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
const freecashflow = computed(() => {
  if (isManual.value) return finiteOrNull(stock.value.free_cash_flow_per_share)
  const row = financials.value?.ttm?.at(-1)
  return finiteOrNull(row?.free_cash_flow_per_share)
})
const models = VALUATION_MODELS
const suggested = computed(() => suggestedModel(stock.value))
const classificationHint = computed(() => {
  const record = stock.value
  if (!record) return ''
  if (record.industry) return t('industry_' + record.industry)
  return record.classification_basis === 'columns' ? t('classification_columns') : ''
})
const firmClaim = computed(() => firmFreeCashFlow(stock.value))
const model = ref('owner')
const policyEntry = computed(() => policyStore.entryOf(props.symbol))
const entryComparison = computed(() => quoteAllowsComparison(policyEntry.value))
// History/unit/cash-scenario blocks cannot be bypassed by editing the quote or
// assumptions; a scenario point value can still be tried manually, but never
// becomes the default comparable margin.
const quoteComparisonBlocked = computed(() => !isManual.value && Boolean(policyEntry.value?.comparisonStatus))
const officialComparisonEnabled = computed(() => !isManual.value && entryComparison.value.eligible)
const showProvenance = computed(() => !resultLoading.value && policyEntry.value && !isManual.value)
const policyInputs = computed(() => {
  const entry = policyEntry.value
  if (!entry?.inputs || entry.reasons.includes(REASON.UNIT_UNRECONCILED)) return null
  return entry.inputs
})
const fundingOwnerPath = computed(() => model.value === 'owner' && dcfBasedOn.value === 'eps' && policyInputs.value?.valuationPath === 'owner-funding-consistent' && Number(policyInputs.value?.fundingRoe) > 0)
const nonScenarioEdited = ref(false)
const activeScenario = ref('base')
const assumptionsEdited = computed(() => nonScenarioEdited.value || activeScenario.value !== 'base')
const trialActive = computed(() => isManual.value || assumptionsEdited.value)
const comparisonEnabled = computed(() => !quoteComparisonBlocked.value &&
  (trialActive.value || officialComparisonEnabled.value))
const showPublished = computed(() => !trialActive.value && policyEntry.value?.status === 'ok')
const defaultPrice = ref('')
const quoteEdited = computed(() => finiteOrNull(result.stockPrice) !== finiteOrNull(defaultPrice.value))
let seeding = false
const officialContext = computed(() => {
  const artifact = policyStore.metadataOf(props.symbol)
  const version = artifact?.policyVersion || ''
  const asOf = artifact?.generatedAt || ''
  return t('official_context', { version, asOf })
})
// The three assumptions that actually move the headline, stated on the result
// itself instead of hiding behind help icons. Readers should not need to open a
// popover to know what the published number is built from.
const basisLine = computed(() => {
  const i = policyInputs.value
  if (!i || !Number.isFinite(Number(i.growth))) return ''
  return t('basis_line', {
    base: moneyIn(stock.value.currency, i.eps),
    growth: percent(i.growth),
    rate: percent(i.discountRate),
  })
})
const trialContext = computed(() => policyEntry.value && !isManual.value
  ? t('official_trial_context', { version: policyStore.metadataOf(props.symbol)?.policyVersion || '' })
  : t('valuation_trial_context'))
const officialReason = computed(() => (policyEntry.value?.reasons || []).map((code) => t('reason_' + code)).join(listSeparator.value) || t('policy_refused_title'))
const industryTrialOnly = computed(() => policyEntry.value?.reasons.includes(REASON.INDUSTRY_MODEL_PENDING) === true)
const publicationNotice = computed(() => {
  if (isManual.value) return ''
  if (policyStore.errorOf(props.symbol)) return t('official_load_failed')
  if (!policyEntry.value) return t('official_outside')
  return policyEntry.value.status === 'ok' ? '' : t('official_unavailable', { reason: officialReason.value })
})
const priceStatus = computed(() => quoteDateStatus(policyEntry.value?.price, policyEntry.value?.priceDate))
const marginLabel = computed(() => {
  if (quoteEdited.value && !isManual.value && Number(result.stockPrice) > 0) return 'valuation_custom_margin'
  if (!quoteEdited.value && showPublished.value && ['historical', 'unknown'].includes(priceStatus.value)) return 'valuation_snapshot_margin'
  return 'margin_of_safety'
})
const earningsDateLabel = computed(() => {
  const entry = policyEntry.value
  if (!entry?.earningsDate) return t('valuation_earnings_unknown')
  return t(entry.earningsPeriod === 'FY' ? 'valuation_earnings_fy' : 'valuation_earnings_ttm', { date: entry.earningsDate })
})
const shareBasisLabel = computed(() => {
  const factor = Number(stock.value?.split_to_quote)
  if (!(factor > 0) || Math.abs(factor - 1) < 1e-9) return ''
  const shares = 1 / factor
  const rounded = Number.isInteger(shares) ? String(shares) : String(Math.round(shares * 1000) / 1000)
  return t('valuation_depositary_ratio', { shares: rounded })
})
const quoteDateLabel = computed(() => {
  const entry = policyEntry.value
  if (quoteEdited.value) return t(Number(result.stockPrice) > 0 ? 'valuation_custom_quote' : 'quote_missing')
  if (priceStatus.value === 'missing' || priceStatus.value === 'unknown') return t('quote_' + priceStatus.value)
  return t(priceStatus.value === 'historical' ? 'valuation_quote_historical' : 'valuation_quote_dated', { date: entry.priceDate })
})
const headerPriceHint = computed(() => t('price_edit_here'))
const residualIncome = computed(() => model.value === 'residual' && dcfBasedOn.value === 'eps')
const basisReady = computed(() => (dcfBasedOn.value === 'eps' ? Number(form.eps) : Number(form.freecashflow)) > 0)
const reverseState = computed(() => {
  if (!showPublished.value && !trialActive.value) return 'reverse_not_started'
  if (!(Number(result.stockPrice) > 0)) return 'reverse_missing_quote'
  if (!basisReady.value || !(Number(form.years) > 0) ||
    finiteOrNull(form.discountRate) === null || finiteOrNull(form.terminalGrowthRate) === null) return 'reverse_missing_inputs'
  if ((residualIncome.value || fundingOwnerPath.value) && result.reverseStatus === 'outside') return 'reverse_outside_range'
  if ((residualIncome.value || fundingOwnerPath.value) && result.reverseStatus === 'flat') return 'reverse_no_unique'
  if ((residualIncome.value || fundingOwnerPath.value) && result.reverseStatus === 'multiple') return 'reverse_multiple_solutions'
  if ((residualIncome.value || fundingOwnerPath.value) && result.reverseStatus === 'unconverged') return 'reverse_unconverged'
  return headline.value.reverseGrowthRate == null ? 'reverse_no_solution' : ''
})
const assumptionsHead = ref(null)
const scrollToSection = (section) => {
  if (!section) return
  const headerHeight = document.querySelector('.site-header')?.getBoundingClientRect().height || 0
  const top = section.getBoundingClientRect().top + window.scrollY - headerHeight - 12
  window.scrollTo({ top, behavior: 'auto' })
}
const focusAssumptions = () => {
  const section = assumptionsHead.value?.$el
  scrollToSection(section)
  section?.querySelector('h2')?.focus({ preventScroll: true })
}
const goToSection = (id) => {
  const section = document.getElementById(id)
  scrollToSection(section)
  section?.focus({ preventScroll: true })
}

const dcfBasedOn = ref('eps')
const baseField = computed(() => dcfBasedOn.value === 'eps' ? 'eps' : 'freecashflow')
const form = reactive({
  eps: null, freecashflow: null, freecashflowGrowthRate: null, years: null,
  growthRate: null, terminalGrowthRate: null, yearsOfTerminalGrowth: null, discountRate: null,
})
const result = reactive({
  tbv: null, stockPrice: null, growthValue: null, terminalValue: null, finiteTerminalValue: null, continuationValue: null, reverseGrowthRate: null,
  marginOfSafety: null, addToFairValue: false, fairValue: null, fairLow: null, fairHigh: null,
  fadeYears: null, reverseStatus: '', reverseLow: null, reverseHigh: null, reverseRoe: null, effectiveTerminalGrowth: null,
})
const publishedOfficial = computed(() => {
  const entry = policyEntry.value
  if (entry?.status !== 'ok') return null
  return {
    fairValue: entry.value,
    marginOfSafety: !officialComparisonEnabled.value ? null : quoteEdited.value ? marginOfSafety(result.stockPrice, entry.value) : entry.marginOfSafety,
    fairLow: entry.band?.low ?? null,
    fairHigh: entry.band?.high ?? null,
    reverseGrowthRate: showPublished.value ? result.reverseGrowthRate : null,
  }
})
const headline = computed(() => {
  if (showPublished.value) {
    const entry = policyEntry.value
    return {
      ...result,
      fairValue: entry.value,
      marginOfSafety: publishedOfficial.value.marginOfSafety,
      fairLow: entry.band?.low ?? null,
      fairHigh: entry.band?.high ?? null,
    }
  }
  if (trialActive.value) return result
  return { fairValue: null, marginOfSafety: null, fairLow: null, fairHigh: null, reverseGrowthRate: null }
})
const defaultDiscount = computed(() => {
  const n = Number(policyInputs.value?.discountRate ?? baseAssumptions.value?.discountRate)
  return Number.isFinite(n) ? n : null
})
const defaultGrowth = computed(() => {
  const published = policyInputs.value?.growth
  const n = Number(published ?? baseAssumptions.value?.growthRate)
  return Number.isFinite(n) ? n : null
})
const currentGrowth = computed(() => finiteOrNull(dcfBasedOn.value === 'eps' ? form.growthRate : form.freecashflowGrowthRate))
const growthOffDefault = computed(() => currentGrowth.value != null && defaultGrowth.value != null && Math.abs(currentGrowth.value - defaultGrowth.value) > 1e-9)
const growthCeiling = computed(() => growthInputCeiling(policyInputs.value?.sustainableGrowth))
const growthCapDetail = computed(() => {
  const gStar = finiteOrNull(policyInputs.value?.sustainableGrowth)
  if (gStar != null) return t('growth_cap_company', { cap: percent(growthInputCeiling(gStar)) })
  return t('growth_cap_fifteen')
})
const defaultTerminalGrowth = computed(() => {
  const n = Number(policyInputs.value?.terminalGrowthRate ?? baseAssumptions.value?.terminalGrowthRate)
  return Number.isFinite(n) ? n : null
})
const stressQuote = computed(() => result.stockPrice)
const stressRows = computed(() => {
  if (isManual.value || !officialComparisonEnabled.value) return null
  const rows = calculateMarginStress(policyEntry.value, stressQuote.value)
  // The default case is already the page's published intrinsic value; show only stricter cases.
  return rows ? rows.slice(1) : null
})
// The first screen carries the strictest calculated case. It is the same last
// row as the full stress section, with the inputs which produced it made plain.
const glanceStress = computed(() => {
  if (trialActive.value || !officialComparisonEnabled.value) return null
  const row = stressRows.value?.at(-1)
  const inputs = policyInputs.value
  const fromMargin = finiteOrNull(publishedOfficial.value?.marginOfSafety)
  if (!row || !inputs || fromMargin === null || finiteOrNull(row.margin) === null || !(Number(row.value) > 0)) return null
  const rate = finiteOrNull(inputs.discountRate)
  const growth = finiteOrNull(inputs.growth)
  if (rate === null || growth === null) return null
  return {
    value: row.value,
    margin: row.margin,
    fromMargin,
    rateFrom: rate,
    rateTo: rate + 1,
    growthFrom: growth,
    growthTo: Math.max(0, growth - 3),
    residual: inputs.model === 'residual',
  }
})
const priceExpectation = computed(() => {
  const inputs = policyInputs.value
  if (assumptionsEdited.value || !officialComparisonEnabled.value || !inputs || !(stressQuote.value > 0)) return ''
  // Owner implied growth already sits on the left card; repeating it here confuses readers.
  if (inputs.model === 'residual' && inputs.tangibleBook > 0) {
    return t('stress_book', { multiple: (Number(stressQuote.value) / inputs.tangibleBook).toFixed(2) })
  }
  return ''
})
const hasPeers = computed(() => peersFor(props.symbol).length > 0)
// Recalculation is announced, but only after typing pauses: a live region that
// fires on every keystroke is noise, not feedback.
const liveSummary = ref('')
let announceTimer = 0
watch([() => headline.value.fairValue, () => headline.value.marginOfSafety], () => {
  window.clearTimeout(announceTimer)
  announceTimer = window.setTimeout(() => {
    liveSummary.value = t('live_result', {
      value: moneyIn(stock.value.currency, headline.value.fairValue),
      margin: percent(headline.value.marginOfSafety),
    })
  }, 300)
})
const openPeer = (symbol) => router.push('/stock/' + symbol + '/dcf')
const initData = async () => {
  seeding = true
  if (!isManual.value) await dcfStore.loadRates()
  const defaults = buildDefaults(isManual.value ? null : indicator.value, stock.value, freecashflow.value)
  const manual = isManual.value ? readManual(props.symbol) : null
  Object.assign(form, defaults.dcfForm, manual ? {
    eps: manual.eps !== '' ? Number(manual.eps) : defaults.dcfForm.eps,
    freecashflow: manual.freecashflow !== '' ? Number(manual.freecashflow) : defaults.dcfForm.freecashflow,
    growthRate: manual.growthRate !== '' ? Number(manual.growthRate) : defaults.dcfForm.growthRate,
    freecashflowGrowthRate: manual.freecashflowGrowthRate !== '' ? Number(manual.freecashflowGrowthRate) : defaults.dcfForm.freecashflowGrowthRate,
    discountRate: manual.discountRate !== '' ? Number(manual.discountRate) : defaults.dcfForm.discountRate,
    terminalGrowthRate: manual.terminalGrowthRate !== '' ? Number(manual.terminalGrowthRate) : defaults.dcfForm.terminalGrowthRate,
    years: manual.years !== '' ? Number(manual.years) : defaults.dcfForm.years,
    yearsOfTerminalGrowth: manual.yearsOfTerminalGrowth !== '' ? Number(manual.yearsOfTerminalGrowth) : defaults.dcfForm.yearsOfTerminalGrowth,
  } : {})
  Object.assign(result, defaults.dcfResultForm, manual ? {
    tbv: manual.tangibleBook !== '' ? Number(manual.tangibleBook) : defaults.dcfResultForm.tbv,
    stockPrice: manual.price !== '' ? manual.price : defaults.dcfResultForm.stockPrice,
  } : {})
  // The published policy is the default source of truth for the headline. Its
  // frozen inputs seed a local calculation; edits below change only this page's
  // state and never write back to POLICY_V1 or the committed artifact.
  const published = isManual.value ? null : policyInputs.value
  if (published) {
    const input = published
    model.value = input.model === 'residual' ? 'residual' : 'owner'
    dcfBasedOn.value = input.basis === 'freecashflow' ? 'freecashflow' : 'eps'
    form.eps = finiteOrNull(input.eps)
    form.growthRate = input.growth == null ? null : Number(input.growth)
    form.discountRate = Number(input.discountRate)
    form.terminalGrowthRate = Number(input.terminalGrowthRate)
    form.years = Number(input.years)
    form.yearsOfTerminalGrowth = Number(input.yearsOfTerminalGrowth)
    // F02: Inherit the official residual-income fade years so that bank
    // trial valuations use the same excess-ROE duration as the published value.
    result.fadeYears = finiteOrNull(input.residualFadeYears)
    result.tbv = finiteOrNull(input.tangibleBook)
    result.addToFairValue = Boolean(input.addToFairValue)
    // Value and margin are a published pair at the artifact's own price/date.
    // Seeding the price too keeps the default headline internally coherent;
    // editing it later recomputes only this page's margin.
    result.stockPrice = policyEntry.value?.price == null ? '' : String(policyEntry.value.price)
  } else {
    model.value = suggested.value
  }
  if (!isManual.value && policyEntry.value?.reasons.includes(REASON.UNIT_UNRECONCILED)) {
    if (manual?.eps === '' || manual?.eps == null) form.eps = null
    if (manual?.freecashflow === '' || manual?.freecashflow == null) form.freecashflow = null
    if (manual?.growthRate === '' || manual?.growthRate == null) form.growthRate = null
    if (manual?.freecashflowGrowthRate === '' || manual?.freecashflowGrowthRate == null) form.freecashflowGrowthRate = null
    if (manual?.tangibleBook === '' || manual?.tangibleBook == null) result.tbv = null
  }
  defaultPrice.value = result.stockPrice
  nonScenarioEdited.value = false
  // The calculator always seeds from the public policy. The pasted-link preset
  // was removed together with the share surface (DEVIATIONS D37).
  if (!isManual.value) {
    if (freecashflow.value == null) form.freecashflow = null
  }
  activeScenario.value = 'base'
  calculate()
  await nextTick()
  baseAssumptions.value = snapshotAssumptions()
  seeding = false
}

const calculate = () => {
  result.effectiveTerminalGrowth = null
  form.discountRate = clampDiscountRate(form.discountRate)
  form.terminalGrowthRate = clampTerminalGrowth(form.terminalGrowthRate)
  if (form.years < 0) form.years = 0
  if (form.yearsOfTerminalGrowth < 0) form.yearsOfTerminalGrowth = 0
  const base = dcfBasedOn.value === 'eps' ? Number(form.eps) : Number(form.freecashflow)
  const growth = finiteOrNull(dcfBasedOn.value === 'eps' ? form.growthRate : form.freecashflowGrowthRate)
  if (!(base > 0)) {
    result.fairValue = null
    result.fairLow = null
    result.fairHigh = null
    result.growthValue = null
    result.terminalValue = null
    result.finiteTerminalValue = null
    result.continuationValue = null
    result.marginOfSafety = 'n/a'
    result.reverseGrowthRate = null
    result.reverseStatus = 'invalid'
    result.reverseLow = null
    result.reverseHigh = null
    result.reverseRoe = null
    return
  }
  if (growth === null) {
    result.fairValue = null
    result.fairLow = null
    result.fairHigh = null
    result.growthValue = null
    result.terminalValue = null
    result.finiteTerminalValue = null
    result.continuationValue = null
    result.marginOfSafety = 'n/a'
    if (residualIncome.value) {
      const reverse = impliedResidualGrowth(result.tbv, base, form.discountRate,
        form.terminalGrowthRate, form.years, result.fadeYears ?? form.years, result.stockPrice)
      result.reverseGrowthRate = reverse.growth
      result.reverseStatus = reverse.status
      result.reverseLow = reverse.low ?? null
      result.reverseHigh = reverse.high ?? null
      result.reverseRoe = reverse.roe ?? null
    } else if (fundingOwnerPath.value) {
      const reverse = impliedOwnerGrowth({ base, fundingRoe: Number(policyInputs.value.fundingRoe), discountRate: form.discountRate, price: result.stockPrice, terminalGrowthRate: form.terminalGrowthRate, years: form.years, yearsOfTerminalGrowth: form.yearsOfTerminalGrowth })
      result.reverseGrowthRate = reverse.growth
      result.reverseStatus = reverse.status
      result.reverseLow = reverse.low ?? null
      result.reverseHigh = reverse.high ?? null
      result.reverseRoe = reverse.roe ?? null
    } else {
      result.reverseStatus = ''
      result.reverseLow = null
      result.reverseHigh = null
      result.reverseRoe = null
      result.reverseGrowthRate = impliedGrowth(
        result.tbv, form.years, form.discountRate, base, result.stockPrice,
        form.terminalGrowthRate, result.stockPrice, form.yearsOfTerminalGrowth, result.addToFairValue,
      )
    }
    return
  }
  const band = valueBand({
    residual: residualIncome.value,
    tbv: result.tbv,
    base,
    discountRate: form.discountRate,
    growthRate: growth,
    terminalGrowthRate: form.terminalGrowthRate,
    years: form.years,
    yearsOfTerminalGrowth: form.yearsOfTerminalGrowth,
    addToFairValue: result.addToFairValue,
    fadeYears: result.fadeYears,
    ownerEarnings: fundingOwnerPath.value,
    fundingRoe: Number(policyInputs.value?.fundingRoe) || null,
  })
  result.fairLow = band.low
  result.fairHigh = band.high
  if (residualIncome.value) {
    result.fairValue = residualIncomeValue(result.tbv, base, form.discountRate, growth, form.terminalGrowthRate, form.years, result.fadeYears ?? form.years)?.fairValue ?? null
    result.growthValue = null
    result.terminalValue = null
    result.finiteTerminalValue = null
    result.continuationValue = null
    result.marginOfSafety = quoteComparisonBlocked.value || result.fairValue == null ? 'n/a' : marginOfSafety(result.stockPrice, result.fairValue)
    const reverse = impliedResidualGrowth(result.tbv, base, form.discountRate,
      form.terminalGrowthRate, form.years, result.fadeYears ?? form.years, result.stockPrice)
    result.reverseGrowthRate = reverse.growth
    result.reverseStatus = reverse.status
    result.reverseLow = reverse.low ?? null
    result.reverseHigh = reverse.high ?? null
    result.reverseRoe = reverse.roe ?? null
    return
  }
  if (fundingOwnerPath.value) {
    const owner = fundingConsistentOwnerEarnings({ base, fundingRoe: Number(policyInputs.value.fundingRoe), growth, terminalGrowthRate: form.terminalGrowthRate, discountRate: form.discountRate, years: form.years, yearsOfTerminalGrowth: form.yearsOfTerminalGrowth })
    result.fairValue = owner?.fairValue ?? null
    result.growthValue = owner?.growthValue ?? null
    result.terminalValue = owner?.terminalValue ?? null
    result.finiteTerminalValue = owner?.finiteTerminalValue ?? null
    result.continuationValue = owner?.continuationValue ?? null
    result.effectiveTerminalGrowth = owner?.effectiveTerminalGrowth ?? null
    result.marginOfSafety = result.fairValue == null || quoteComparisonBlocked.value ? 'n/a' : marginOfSafety(result.stockPrice, result.fairValue)
    const reverse = impliedOwnerGrowth({ base, fundingRoe: Number(policyInputs.value.fundingRoe), discountRate: form.discountRate, price: result.stockPrice, terminalGrowthRate: form.terminalGrowthRate, years: form.years, yearsOfTerminalGrowth: form.yearsOfTerminalGrowth })
    result.reverseGrowthRate = reverse.growth
    result.reverseStatus = reverse.status
    result.reverseLow = reverse.low ?? null
    result.reverseHigh = reverse.high ?? null
    result.reverseRoe = reverse.roe ?? null
    return
  }
  result.reverseStatus = ''
  result.reverseLow = null
  result.reverseHigh = null
  result.reverseRoe = null
  const computedValues = presentValue(result.tbv, form.years, form.discountRate, growth, base, form.terminalGrowthRate, form.yearsOfTerminalGrowth, result.addToFairValue)
  result.fairValue = computedValues.fairValue
  result.growthValue = computedValues.growthValue
  result.terminalValue = computedValues.terminalValue
  result.finiteTerminalValue = computedValues.finiteTerminalValue
  result.continuationValue = computedValues.continuationValue
  result.effectiveTerminalGrowth = computedValues.effectiveTerminalGrowth
  result.marginOfSafety = quoteComparisonBlocked.value ? 'n/a' : marginOfSafety(result.stockPrice, result.fairValue)
  result.reverseGrowthRate = impliedGrowth(
    result.tbv, form.years, form.discountRate, base, result.stockPrice,
    form.terminalGrowthRate, result.stockPrice, form.yearsOfTerminalGrowth, result.addToFairValue,
  )
}

// SENS: five by five neighbours of the current rate/growth pair, all through the kernel.
const sensitivityGrid = computed(() => {
  const growthRate = finiteOrNull(dcfBasedOn.value === 'eps' ? form.growthRate : form.freecashflowGrowthRate)
  if (growthRate === null) return null
  return buildSensitivityGrid({
  discountRate: form.discountRate,
  growthRate,
  tbv: result.tbv,
  years: form.years,
  base: dcfBasedOn.value === 'eps' ? form.eps : form.freecashflow,
  terminalGrowthRate: form.terminalGrowthRate,
  yearsOfTerminalGrowth: form.yearsOfTerminalGrowth,
  addToFairValue: result.addToFairValue,
  residualIncome: residualIncome.value,
  fadeYears: result.fadeYears,
  })
})
const showSensitivity = computed(() => !loading.value && Boolean(sensitivityGrid.value))
const diagnosticsSingleColumn = computed(() => !(stressRows.value || showProvenance.value) || !showSensitivity.value)

// Pin one provider for this code (empty = automatic order).
const providers = registry.providers.map((provider) => ({ id: provider.id, label: t(providerLabel(provider.id)) }))
const pinnedSource = ref(pinnedProvider(props.symbol))
const pinSource = (id) => {
  pinProvider(props.symbol, id)
  pinnedSource.value = id || null
  emit('reload')
}

// Scenarios: a fixed preset over the three dials, restored from a base snapshot.
const scenarioKeys = ['bear', 'base', 'bull']
const baseAssumptions = ref(null)
// Assignments made by a preset must not look like a manual edit: the watcher
// below only clears the highlight once this flag is down.
const applyingScenario = ref(false)
const growthField = () => (dcfBasedOn.value === 'eps' ? 'growthRate' : 'freecashflowGrowthRate')
const snapshotAssumptions = () => ({
  discountRate: Number(form.discountRate) || 0,
  growthRate: finiteOrNull(form[growthField()]),
  terminalGrowthRate: Number(form.terminalGrowthRate) || 0,
  field: growthField(),
})
const applyAssumptions = (assumptions) => {
  form.discountRate = assumptions.discountRate
  form[assumptions.field] = assumptions.growthRate
  form.terminalGrowthRate = assumptions.terminalGrowthRate
}
// Every preset is applied to the saved baseline, never to the current values,
// so repeatedly hopping bull -> bear cannot stack the deltas.
const setScenario = async (key) => {
  if (!baseAssumptions.value) baseAssumptions.value = snapshotAssumptions()
  const next = applyScenario(baseAssumptions.value, key)
  activeScenario.value = key
  applyingScenario.value = true
  form.discountRate = clampDiscountRate(next.discountRate)
  form[baseAssumptions.value.field] = next.growthRate
  form.terminalGrowthRate = clampTerminalGrowth(next.terminalGrowthRate)
  await nextTick()
  applyingScenario.value = false
}
const resetScenario = async () => {
  if (!baseAssumptions.value) return
  applyingScenario.value = true
  applyAssumptions(baseAssumptions.value)
  activeScenario.value = 'base'
  await nextTick()
  applyingScenario.value = false
}
const scenarioAtBase = () => {
  const base = baseAssumptions.value
  return Boolean(base)
    && finiteOrNull(form.discountRate) === finiteOrNull(base.discountRate)
    && finiteOrNull(form[base.field]) === finiteOrNull(base.growthRate)
    && finiteOrNull(form.terminalGrowthRate) === finiteOrNull(base.terminalGrowthRate)
}
const markScenarioEdited = () => {
  if (!seeding) activeScenario.value = scenarioAtBase() ? 'base' : 'custom'
}
const rebase = async () => {
  applyingScenario.value = true
  activeScenario.value = 'base'
  baseAssumptions.value = null
  calculate()
  await nextTick()
  baseAssumptions.value = snapshotAssumptions()
  applyingScenario.value = false
}

// WACC build-up: fills the discount input; the kernel only ever sees the result.
const waccVisible = ref(false)
const wacc = reactive({ riskFree: 4, erp: ERP_DEFAULT, beta: 1, sizePremium: 0 })
const waccRate = computed(() => buildUpRate(wacc))
const openWacc = () => {
  const rf = Number(indicator.value)
  wacc.riskFree = Number.isFinite(rf) ? rf : Math.max(0, Number(form.discountRate) - 6)
  wacc.erp = ERP_DEFAULT
  wacc.beta = 1
  wacc.sizePremium = 0
  waccVisible.value = true
}
const applyWacc = () => {
  if (waccRate.value === null) return
  form.discountRate = clampDiscountRate(waccRate.value)
  waccVisible.value = false
}

const setDiscount = (value) => {
  form.discountRate = clampDiscountRate(value)
}
const resetDiscount = () => {
  if (defaultDiscount.value != null) setDiscount(defaultDiscount.value)
}
const applyGrowth = (value) => {
  const field = dcfBasedOn.value === 'eps' ? 'growthRate' : 'freecashflowGrowthRate'
  const next = clampGrowthInput(value, growthCeiling.value)
  if (next === null) return
  if (finiteOrNull(form[field]) !== next) form[field] = next
}
const resetGrowth = () => applyGrowth(defaultGrowth.value)
const stepGrowth = (delta) => {
  const field = dcfBasedOn.value === 'eps' ? 'growthRate' : 'freecashflowGrowthRate'
  const current = finiteOrNull(form[field])
  if (current === null) return
  applyGrowth(current + delta)
}
const clampGrowth = () => {
  const field = dcfBasedOn.value === 'eps' ? 'growthRate' : 'freecashflowGrowthRate'
  applyGrowth(form[field])
}
const incGrowthRate = () => stepGrowth(1)
const decGrowthRate = () => stepGrowth(-1)
const stepDiscount = (delta) => {
  const current = finiteOrNull(form.discountRate)
  if (current !== null) form.discountRate = clampDiscountRate(current + delta)
}
const clampDiscount = () => {
  form.discountRate = clampDiscountRate(form.discountRate)
}
const stepTerminalGrowth = (delta) => {
  const current = finiteOrNull(form.terminalGrowthRate)
  if (current !== null) form.terminalGrowthRate = clampTerminalGrowth(current + delta)
}
const clampTerminal = () => {
  form.terminalGrowthRate = clampTerminalGrowth(form.terminalGrowthRate)
}
const decTerminalYears = () => {
  if (form.yearsOfTerminalGrowth > 0) form.yearsOfTerminalGrowth--
  else form.yearsOfTerminalGrowth = 0
}

const resetToDefaults = async () => {
  await initData()
  focusAssumptions()
}

const markNonScenarioEdited = () => {
  if (!seeding) nonScenarioEdited.value = true
}

const persistManual = () => {
  if (!isManual.value || !props.symbol) return
  const existing = readManual(props.symbol) || { symbol: props.symbol }
  writeManual(props.symbol, {
    ...existing,
    price: result.stockPrice ?? '',
    eps: form.eps ?? '',
    freecashflow: form.freecashflow ?? '',
    tangibleBook: result.tbv ?? '',
    growthRate: form.growthRate ?? '',
    freecashflowGrowthRate: form.freecashflowGrowthRate ?? '',
    discountRate: form.discountRate ?? '',
    terminalGrowthRate: form.terminalGrowthRate ?? '',
    years: form.years ?? '',
    yearsOfTerminalGrowth: form.yearsOfTerminalGrowth ?? '',
  })
}

watch(() => ({ ...form }), (next, previous) => {
  if (form.years < 0) form.years = 0
  calculate()
  persistManual()
  const scenarioField = key => key === 'discountRate' || key === 'terminalGrowthRate' || key === growthField()
  if (Object.keys(next).some(key => !scenarioField(key) && !Object.is(next[key], previous?.[key]))) markNonScenarioEdited()
  if (!applyingScenario.value) markScenarioEdited()
}, { deep: true })
watch(model, () => {
  if (!seeding) rebase()
  calculate()
  markNonScenarioEdited()
})
watch(firmClaim, (blocked) => {
  if (blocked && dcfBasedOn.value === 'freecashflow') dcfBasedOn.value = 'eps'
})
watch(dcfBasedOn, () => {
  if (!seeding) rebase()
  calculate()
  markNonScenarioEdited()
})
watch(() => [result.tbv, result.addToFairValue], () => {
  calculate()
  persistManual()
  markNonScenarioEdited()
})
watch(() => result.stockPrice, () => {
  calculate()
  persistManual()
})
watch(() => [props.symbol, result.stockPrice], ([symbol, price]) => dcfStore.setWorkingPrice(symbol, price))
watch(() => dcfStore.workingPrice, (shared) => {
  if (shared.symbol === props.symbol && shared.value !== result.stockPrice) result.stockPrice = shared.value
})
watch(() => [props.symbol, trialActive.value], ([symbol, active]) => dcfStore.setChartTrial(symbol, active), { immediate: true })
onBeforeUnmount(() => {
  dcfStore.releaseWorkingPrice(props.symbol)
  dcfStore.releaseChartTrial(props.symbol)
})
watch(() => result.fairValue, () => {
  emit('change-result', result.reverseGrowthRate, dcfBasedOn.value)
})
watch(() => props.symbol, () => {
  inited.value = false
})

// The stock payload arrives after the route resolves, and the calculator mounts
// first, so seeding has to wait for it instead of reading an empty object.
const inited = ref(false)
const hasStock = computed(() => Boolean(stockStore.stock || policyEntry.value))

const boot = async () => {
  if (inited.value || !hasStock.value) return
  if (display.converted && !display.asOf) display.loadRates()
  inited.value = true
  isLoading.value = true
  await initData()
  isLoading.value = false
}

onMounted(boot)
// The page unmounts the calculator while a symbol change loads, so one boot per
// instance is enough; this also covers a payload landing after mount.
watch(hasStock, (value) => { if (value) boot() })
watch(() => policyEntry.value?.status, async (status, previous) => {
  if (inited.value && !seeding && status && status !== previous && !isManual.value && !assumptionsEdited.value) {
    await initData()
  }
})
</script>
