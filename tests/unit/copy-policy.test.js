import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { legalMessages } from '../../src/i18n/legal-messages'
import { REASON_CODES, WARNING_CODES } from '../../src/lib/reasons'

// The published value always travels with its caveats. This test keeps the legal
// copy complete in both locales (vue-i18n silently falls back when a key is
// missing), keeps the banned self-labels out of every disclosure (with the one
// deliberate product-title exception below), and keeps the README gate chain in
// step with package.json so the documented gates are the ones CI runs.
const root = process.cwd()
const read = (path) => readFileSync(resolve(root, path), 'utf8')
const locales = ['zh-hans', 'en-us']
const banned = ['官方', 'official', '公允价', 'fair value']
// The product title is the one intentional exception: ValueProbe now names its
// published number "ValueProbe 公允价 / ValueProbe fair value". Every disclaimer
// and disclosure string stays on the banned-word guard.
const titleKeys = new Set(['official_title'])

describe('legal messages', () => {
  it('ships both locales with exactly the same key set', () => {
    expect(Object.keys(legalMessages).sort()).toEqual(['en-us', 'zh-hans'])
    const zh = Object.keys(legalMessages['zh-hans']).sort()
    const en = Object.keys(legalMessages['en-us']).sort()
    expect(en).toEqual(zh)
    expect(zh.length).toBeGreaterThan(40)
  })

  it('translates every reason and warning code', () => {
    for (const locale of locales) {
      for (const code of REASON_CODES) {
        expect(legalMessages[locale]['reason_' + code], locale + ' reason_' + code).toBeTruthy()
      }
      for (const code of WARNING_CODES) {
        expect(legalMessages[locale]['warning_' + code], locale + ' warning_' + code).toBeTruthy()
      }
    }
  })

  it('translates every valuation basis shown in the release artifacts', () => {
    const kinds = new Set(['v3', 'v4'].flatMap((version) => {
      const { entries } = JSON.parse(read('public/data/intrinsic/' + version + '.json'))
      return Object.values(entries).map((entry) => entry.inputs.baseKind).filter(Boolean)
    }))
    for (const locale of locales) {
      for (const kind of kinds) {
        expect(legalMessages[locale]['valuation_base_kind_' + kind], locale + ' ' + kind).toBeTruthy()
      }
    }
  })

  it('never labels the product as official, 公允价 or fair value', () => {
    for (const locale of locales) {
      for (const [key, value] of Object.entries(legalMessages[locale])) {
        expect(typeof value, locale + ' ' + key).toBe('string')
        expect(value.length, locale + ' ' + key).toBeGreaterThan(0)
        for (const word of banned) {
          if (titleKeys.has(key)) continue
          expect(value.toLowerCase()).not.toContain(word.toLowerCase())
        }
      }
    }
  })

  it('uses the frozen product names', () => {
    expect(legalMessages['zh-hans'].method_term_intrinsic).toBe('内在价值')
    expect(legalMessages['zh-hans'].method_term_policy).toBe('公开口径')
    expect(legalMessages['en-us'].method_term_intrinsic).toBe('Intrinsic value')
    expect(legalMessages['en-us'].method_term_policy).toBe('Public policy')
    expect(legalMessages['zh-hans'].disc_estimate).toContain('非投资建议')
    expect(legalMessages['en-us'].disc_estimate.toLowerCase()).toContain('not investment advice')
  })

  it('keeps the caps and caveats when warnings and method copy are written more plainly', () => {
    const zh = legalMessages['zh-hans']
    const zhUi = JSON.parse(read('src/i18n/zh-Hans.json'))
    expect(zh.warning_NO_WINDOW_ZERO_START).toContain('标准化每股币种的默认终值增速')
    expect(zh.warning_NO_WINDOW_ZERO_START).toContain('人民币 3%，美元与港币 4%')
    expect(zh.warning_NO_WINDOW_ZERO_START).toContain('0% 只用于起点')
    expect(zh.warning_SHORT_HISTORY).toContain('15%')
    expect(zh.warning_SHORT_HISTORY).toContain('五年窗口')
    expect(zh.method_rule_growth).toContain('10% 上限')
    expect(zh.method_rule_growth).toContain('负窗口按 0%')
    expect(zh.method_rule_growth).toContain('一年增速只供对照，不进入发布值')
    expect(zhUi.stress_owner_note).toContain('3 个百分点')
    expect(zhUi.stress_owner_note).toContain('正数说明估值高于市价，负数说明低于市价')
    expect(zhUi.stress_bank_note).toContain('1 个百分点')
    expect(zhUi.signals_lead).toContain('v4 和 v3 都可比')
    expect(zhUi.signals_lead).toContain('安全边际都达到 10%')
    expect(zhUi.signals_lead).toContain('v3 回退值')
  })

  it('describes the cash base and uncertain-growth terminal without overstating them', () => {
    const zh = legalMessages['zh-hans']
    const en = legalMessages['en-us']
    expect(zh.method_cash_upside).toContain('中位数须为正')
    expect(zh.method_cash_upside).not.toContain('均须为正')
    expect(en.method_cash_upside).toContain('median free-cash-flow figure must be positive')
    expect(en.method_cash_upside).not.toContain('consecutive positive fiscal years')
    expect(zh.method_cash_upside).toContain('现金只作交叉核对')
    expect(en.method_cash_upside).toContain('Cash is a cross-check only')
    const enText = JSON.parse(read('src/i18n/en-US.json'))
    expect(enText.basis_line).toContain('Per-share base')
    expect(enText.basis_line).not.toContain('EPS {base}')
    for (const message of [zh.method_rule_growth, zh.method_rule_horizon, zh.method_rule_band]) {
      expect(message).toContain('0%')
    }
    expect(zh.method_rule_band).toContain('终值增速按标准化每股币种的长期假设')
    expect(en.method_rule_band).toContain('Terminal growth follows the standardized per-share currency')
    expect(zh.warning_NO_WINDOW_ZERO_START).toContain('标准化每股币种的默认终值增速')
    expect(en.warning_NO_WINDOW_ZERO_START).toContain('standardized per-share currency')
    expect(enText.dcf_terminal_desc).not.toContain('default growth rate of 4%')
  })
})

describe('README gates', () => {
  it('documents the same split verify chain as package.json', () => {
    const pkg = JSON.parse(read('package.json'))
    const expand = (name) => [...pkg.scripts[name].matchAll(/npm run ([\w:-]+)/g)]
      .map((match) => match[1])
      .flatMap((step) => ['verify:core', 'verify:research'].includes(step) ? expand(step) : [step])
    const core = [...pkg.scripts['verify:core'].matchAll(/npm run ([\w:-]+)/g)].map((match) => match[1])
    const research = [...pkg.scripts['verify:research'].matchAll(/npm run ([\w:-]+)/g)].map((match) => match[1])
    const steps = expand('verify')
    expect(core).toEqual(['lint', 'test', 'test:real', 'signals:check', 'verify:data'])
    expect(research).toEqual(['research:v4:prospective:check', 'research:v4:published-candidate:check-claim', 'research:v4:bank-residual-income-validation:check', 'research:v4:bank-residual-income-source-audit:check', 'research:v4:bank-residual-income-outcome-capture:check', 'research:v4:bank-driver-design-audit:check', 'research:v4:bank-driver-historical-development:check'])
    expect(steps).toEqual([...core, ...research, 'smoke:pages'])
    expect(steps).toEqual(['lint', 'test', 'test:real', 'signals:check', 'verify:data', 'research:v4:prospective:check', 'research:v4:published-candidate:check-claim', 'research:v4:bank-residual-income-validation:check', 'research:v4:bank-residual-income-source-audit:check', 'research:v4:bank-residual-income-outcome-capture:check', 'research:v4:bank-driver-design-audit:check', 'research:v4:bank-driver-historical-development:check', 'smoke:pages'])
    expect(pkg.scripts.verify).toBe('npm run verify:core && npm run verify:research && npm run smoke:pages')
    const readme = read('README.md')
    expect(readme).toContain('npm run verify:core → npm run verify:research → smoke:pages')
    let cursor = -1
    for (const step of steps) {
      const at = readme.indexOf(step, cursor + 1)
      expect(at, step).toBeGreaterThan(cursor)
      cursor = at
    }
  })

  it('documents the refresh scripts that exist in package.json', () => {
    const pkg = JSON.parse(read('package.json'))
    const readme = read('README.md')
    for (const name of ['snapshot', 'intrinsic', 'verify:data', 'refresh']) {
      expect(pkg.scripts[name], name).toBeTruthy()
      expect(readme, name).toContain('npm run ' + name)
    }
    expect(pkg.scripts.refresh).toBe('npm run snapshot && npm run verify:data')
  })
})

describe('signal evidence disclosure', () => {
  it('states in both locales that the preregistered SPY 2011 confirmation failed', () => {
    const score = JSON.parse(read('scripts/research/v4-option3-spy-2011q3-score.json'))
    for (const locale of ['zh-Hans', 'en-US']) {
      const copy = JSON.parse(read('src/i18n/' + locale + '.json'))
      expect(copy.signals_evidence_note_paused).toContain('SPY 2011-09-30')
      expect(copy.signals_evidence_note_paused).toContain((score.primaryEstimand.estimate * 100).toFixed(2))
      expect(copy.signals_evidence_note_paused).toMatch(/[−-]8\.47pp/)
      expect(copy.signals_evidence_note_paused).toContain((score.safetyGates.maximumMissedOpportunityRegression.observed * 100).toFixed(1) + 'pp')
      expect(copy.signals_evidence_note).toContain('SPY 2011-09-30')
      expect(copy.signals_evidence_note_paused).toMatch(locale === 'zh-Hans' ? /未获确认/ : /did not confirm/)
    }
  })
})

describe('free-cash-flow basis note', () => {
  const sources = [
    'src/i18n/zh-Hans.json',
    'src/i18n/en-US.json',
    'docs/CALCULATION.md',
  ]

  it('does not promise a drill-down that the page does not implement', () => {
    for (const path of sources) {
      const text = read(path).toLowerCase()
      expect(text, path).not.toContain('点开查看')
      expect(text, path).not.toContain('you can inspect it')
    }
  })

  it('gates the invest warning on the free-cash-flow basis', () => {
    const source = read('src/components/DcfCalculator.vue')
    const note = source.slice(source.indexOf('data-testid="fcf-basis-note"') - 400, source.indexOf('data-testid="fcf-basis-note"'))
    expect(note).toContain("dcfBasedOn === 'freecashflow'")
    expect(note).not.toContain('name="warning"')
  })
})

describe('single price editor', () => {
  it('keeps the header as the only editable price on the stock page', () => {
    const source = read('src/components/DcfCalculator.vue')
    const form = source.slice(source.indexOf('<div class="line-height-2 dcf__form">'))
    expect(form).not.toContain('v-model="result.stockPrice"')
    expect(form).toContain('data-testid="price-echo"')
    expect(form).toContain('headerPriceHint')
  })

  it('uses distinct labels for snapshot date and publish date', () => {
    expect(legalMessages['zh-hans'].official_context).toContain('发布日')
    expect(legalMessages['en-us'].official_context).toContain('published')
    expect(read('src/i18n/zh-Hans.json')).toContain('"banner_published": "季度快照 · 采集日 {asOf}"')
    expect(read('src/i18n/en-US.json')).toContain('"banner_published": "Quarterly snapshot · captured {asOf}"')
  })

  it('does not repeat the read-only fundamentals note inside the calculator', () => {
    expect(read('src/components/DcfCalculator.vue')).not.toContain('fundamentals_readonly')
    expect(read('src/i18n/zh-Hans.json')).not.toContain('fundamentals_readonly')
    expect(read('src/i18n/en-US.json')).not.toContain('fundamentals_readonly')
  })
})

describe('reversible and self-explaining interface', () => {
  it('never force-reloads the shell on a policy mismatch', () => {
    const api = read('src/api/policy.js')
    expect(api).not.toContain('window.location.reload')
    expect(api).toContain('fv:policy-mismatch')
    const app = read('src/App.vue')
    expect(app).toContain('fv:policy-mismatch')
    expect(app).toContain('policy-mismatch')
  })

  it('offers undo for every local list deletion and confirm before manual mode', () => {
    const undo = read('src/composables/useUndoNotify.js')
    expect(undo).toContain('notifyUndo')
    for (const file of ['src/pages/WatchlistPage.vue', 'src/pages/ComparePage.vue', 'src/pages/HomePage.vue']) {
      const source = read(file)
      expect(source, file).toContain('notifyUndo')
    }
    const stock = read('src/pages/StockDcfPage.vue')
    expect(stock).toContain('to_manual_confirm')
    expect(stock).toContain('$q.dialog')
  })

  it('states the key assumptions beside the headline and gives empty states a next step', () => {
    const bar = read('src/components/dcf/DcfResultBar.vue')
    expect(bar).toContain('basisLine')
    expect(bar).toContain('value-basis-line')
    const calc = read('src/components/DcfCalculator.vue')
    expect(calc).toContain("t('basis_line'")
    const zh = JSON.parse(read('src/i18n/zh-Hans.json'))
    expect(zh.basis_line).toContain('{base}')
    expect(zh.reverse_not_started).toContain('调整假设')
    expect(zh.reverse_missing_inputs).toContain('页眉')
  })

  it('renders ISO currency codes with the same symbol the snapshots use', () => {
    const format = read('src/lib/format.js')
    expect(format).toContain('SYMBOL_BY_CODE')
    expect(format).toContain("CNY: '¥'")
    expect(format).toContain("USD: '$'")
    expect(format).toContain("HKD: 'HK$'")
  })
})
