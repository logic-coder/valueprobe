#!/usr/bin/env node
// Capture §7.2 UI acceptance evidence from the real app against its local fixture transport.
// This is automated browser evidence, not the still-open unread-person usability test.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import { mockApi, snapshotFixture, indicatorFixture, financialFixture } from "../../tests/e2e/support/api-mock.js"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const evidenceDir = resolve(root, "docs/evidence/v4-ui-2026-12-20")
const afterDir = resolve(evidenceDir, "after")
const reportPath = resolve(evidenceDir, "acceptance.json")
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex")
const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim()
const pngSize = (bytes) => ({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) })

const QUESTION_IDS = ["dcf-identity", "dcf-reference-price", "dcf-quote-date", "dcf-fair-value", "dcf-margin-of-safety", "reverse-growth", "conservative-margin", "conservative-rule", "conservative-crossing"]
const failures = []
const report = {
  schemaVersion: 1,
  title: "ValueProbe V4 §7.2 automated page acceptance",
  generatedAt: new Date().toISOString(),
  transport: "Playwright Chromium against the local Vite app with tests/e2e/support/api-mock.js fixtures (no real market requests)",
  source: (() => {
    try {
      const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim()
      const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim().length > 0
      return { head, workingTreeDirty: dirty }
    } catch { return { head: null, workingTreeDirty: null } }
  })(),
  coverage: {
    normalMatrix: { widths: [360, 390, 768, 1440], locales: ["zh-hans", "en-us"], themes: ["light", "dark"], total: 16 },
    states: ["normal", "not-comparable", "trial-not-comparable", "no-quote", "unit-rejected", "request-failure", "retry-restored"],
    interactions: ["keyboard", "touch", "zoom-200", "zoom-400"],
    beforeBaseline: "before/ contains screenshots preserved from the previous implementation; see beforeFiles below"
  },
  limitations: [
    "Automated headless evidence only. The handoff explicitly requires a real unread-person three-minute usability check, which this script does not perform.",
    "Zoom is exercised through CDP Emulation.setDeviceMetricsOverride (CSS viewport halved and DPR doubled, or CSS width 360 at DPR 4). It is a browser-zoom-equivalent reflow check, not a claim that headless Ctrl+= changed browser zoom.",
    "The before screenshots were captured from the pre-change app with the same 390/768/1440 fixtures but only zh-hans/light; the new matrix captures after-code screens at all 16 width/language/theme combinations."
  ],
  beforeFiles: [],
  normalMatrix: [],
  states: [],
  interactions: {},
  failures,
  fatal: null
}

function check (ok, label) {
  if (!ok) failures.push(label)
  return Boolean(ok)
}

function pngInfo (path) {
  const bytes = readFileSync(path)
  return { bytes: bytes.length, sha256: sha(bytes), ...pngSize(bytes) }
}

if (!existsSync(evidenceDir)) mkdirSync(evidenceDir, { recursive: true })
for (const name of existsSync(resolve(evidenceDir, "before")) ? readdirSync(resolve(evidenceDir, "before")).sort() : []) {
  const path = resolve(evidenceDir, "before", name)
  if (statSync(path).isFile() && name.endsWith(".png")) report.beforeFiles.push({ path: "before/" + name, ...pngInfo(path) })
}
rmSync(afterDir, { recursive: true, force: true })
mkdirSync(afterDir, { recursive: true })

let base = process.env.UI_ACCEPTANCE_BASE_URL || null
let viteServer = null
let browser = null
let fatal = null

async function capture (page) {
  return await page.evaluate((ids) => {
    const text = (el) => el ? String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() : null
    const answers = {}
    for (const id of ids) {
      const el = document.querySelector("[data-testid=" + JSON.stringify(id) + "]")
      const r = el ? el.getBoundingClientRect() : null
      answers[id] = { present: Boolean(el), text: text(el), top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null, left: r ? Math.round(r.left) : null, right: r ? Math.round(r.right) : null }
    }
    const doc = document.documentElement
    const body = getComputedStyle(document.body)
    return {
      answers,
      language: doc.lang,
      theme: doc.getAttribute("data-theme"),
      bodyBackground: body.backgroundColor,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      clientWidth: doc.clientWidth,
      scrollWidth: doc.scrollWidth,
      devicePixelRatio: window.devicePixelRatio,
      heading: text(document.querySelector(".ticker__name")),
      documentTitle: String(document.title).replace(/\s+/g, " ").trim()
    }
  }, QUESTION_IDS)
}

async function shot (page, id, fullPage = false) {
  const bytes = await page.screenshot({ fullPage, animations: "disabled" })
  const relative = "after/" + id + ".png"
  writeFileSync(resolve(evidenceDir, relative), bytes)
  return { screenshot: relative, screenshotSha256: sha(bytes), screenshotBytes: bytes.length, screenshotPixels: pngSize(bytes) }
}

async function contextFor ({ width, height, locale = "zh-hans", theme = "light", mobile = width <= 390, dpr = 1 }) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: locale === "zh-hans" ? "zh-CN" : "en-US",
    colorScheme: theme,
    reducedMotion: "reduce",
    hasTouch: mobile,
    isMobile: mobile,
    deviceScaleFactor: dpr
  })
  await context.addInitScript(([nextLocale, nextTheme]) => {
    window.localStorage.setItem("fv-locale", nextLocale)
    window.localStorage.setItem("fv-theme", nextTheme)
  }, [locale, theme])
  return context
}

async function waitForValue (page, value) {
  await page.waitForFunction((wanted) => {
    const el = document.querySelector("[data-testid=dcf-fair-value]")
    return Boolean(el && String(el.textContent).includes(wanted))
  }, value, { timeout: 30000 })
}

async function gotoDcf (page, symbol = "SHSE:601398", value = "10.72") {
  await page.goto(base + "/#/stock/" + symbol + "/dcf", { waitUntil: "domcontentloaded" })
  await waitForValue(page, value)
}

try {
  if (!base) {
    const { createServer } = await import("vite")
    viteServer = await createServer({ root, logLevel: "error", server: { host: "127.0.0.1", port: 0 } })
    await viteServer.listen()
    base = viteServer.resolvedUrls.local[0]
  }
  report.target = base
  browser = await chromium.launch({ channel: "chromium", headless: true })

  // Sixteen normal-state after screenshots: each answer, identity and quote stays in the viewport.
  const heights = { 360: 800, 390: 844, 768: 1024, 1440: 1000 }
  for (const width of [360, 390, 768, 1440]) {
    for (const locale of ["zh-hans", "en-us"]) {
      for (const theme of ["light", "dark"]) {
        const id = "normal-" + width + "-" + locale + "-" + theme
        const context = await contextFor({ width, height: heights[width], locale, theme })
        try {
          const page = await context.newPage()
          await mockApi(page)
          await gotoDcf(page)
          await page.getByTestId("bridge-price").waitFor({ timeout: 30000 })
          await page.getByTestId("earnings-cash").getByRole("img").waitFor({ timeout: 30000 })
          await page.waitForTimeout(200)
          const observed = await capture(page)
          const bottom = Math.max(...QUESTION_IDS.map((key) => observed.answers[key].bottom ?? Infinity))
          const inside = QUESTION_IDS.every((key) => observed.answers[key].present && observed.answers[key].top >= 0 && observed.answers[key].bottom <= observed.innerHeight && observed.answers[key].left >= 0 && observed.answers[key].right <= observed.innerWidth)
          const entry = { id, width, height: observed.innerHeight, locale, theme, observed, firstScreenAnswersBottom: bottom, allAnswersInFirstScreen: inside, ...(await shot(page, id)) }
          report.normalMatrix.push(entry)
          check(observed.innerWidth === width, id + " CSS viewport width")
          check(observed.language === (locale === "zh-hans" ? "zh-hans" : "en"), id + " html language")
          check(observed.theme === theme, id + " theme attribute")
          check(observed.scrollWidth <= observed.clientWidth, id + " no root horizontal overflow")
          check(inside, id + " all first-screen answers inside viewport")
          check(observed.answers["dcf-identity"].text.includes("SHSE:601398") && observed.answers["dcf-identity"].text.includes("CNY"), id + " identity and currency")
          check(observed.answers["dcf-identity"].text.includes("工商银行") && observed.heading === "工商银行", id + " security name and page heading agree")
          check(observed.answers["dcf-quote-date"].text.includes("2026-12-18"), id + " quote date")
          check(observed.answers["dcf-reference-price"].text.includes("8.73"), id + " reference price")
          check(observed.answers["dcf-fair-value"].text.includes("10.72"), id + " default value")
          check(observed.answers["dcf-margin-of-safety"].text.includes("18.56%"), id + " margin")
          check(observed.answers["reverse-growth"].text.includes("8.80%") && observed.answers["reverse-growth"].text.includes("10.66") && observed.answers["reverse-growth"].text.includes("10.75"), id + " implied-growth domain reason")
          check(observed.answers["conservative-margin"].text.includes("8.78%"), id + " conservative margin")
          check(observed.answers["conservative-rule"].text.includes("80%") && observed.answers["conservative-rule"].text.includes("11%"), id + " stress inputs and from/to")
          check(observed.answers["conservative-crossing"].text.includes("18.56%") && observed.answers["conservative-crossing"].text.includes("8.78%"), id + " stress crossing retains both margins")
        } finally { await context.close() }
      }
    }
  }

  // A published cash-flow scenario is estimable, but not comparable: the guidance is explicit and no numeric margin is invented.
  {
    const context = await contextFor({ width: 390, height: 844 })
    try {
      const page = await context.newPage()
      await mockApi(page)
      await page.goto(base + "/#/stock/HKSE:01109/dcf", { waitUntil: "domcontentloaded" })
      await waitForValue(page, "23.20")
      await page.waitForTimeout(300)
      const observed = await capture(page)
      const comparability = clean(await page.getByTestId("dcf-comparability").innerText())
      const beforeHover = await shot(page, "state-not-comparable-390-zh-hans-light")
      await page.getByTestId("dcf-comparability").hover()
      await page.waitForTimeout(400)
      const bodyAfterHover = clean(await page.locator("body").innerText())
      const reasonStart = bodyAfterHover.indexOf("现金与盈利证据不足以支撑一个点估计")
      const comparabilityReason = reasonStart >= 0 ? bodyAfterHover.slice(reasonStart) : ""
      const reasonShot = await shot(page, "state-not-comparable-reason-390-zh-hans-light")
      const entry = { id: "state-not-comparable", width: 390, height: 844, locale: "zh-hans", theme: "light", observed, comparability, comparabilityReason, comparisonNoteCount: await page.getByTestId("comparison-note").count(), ...beforeHover, reasonScreenshot: reasonShot.screenshot }
      report.states.push(entry)
      check(observed.answers["dcf-identity"].text.includes("华润置地") && observed.answers["dcf-identity"].text.includes("HKSE:01109") && observed.answers["dcf-identity"].text.includes("HKD"), "not-comparable identity")
      check(observed.heading === "华润置地" && observed.documentTitle === "华润置地 · valueprobe", "not-comparable heading and title agree with identity")
      check(observed.answers["dcf-fair-value"].text.includes("23.20"), "not-comparable scenario value")
      check(comparability === "情景值", "not-comparable shows the scenario label")
      check(!observed.answers["dcf-margin-of-safety"].present, "not-comparable has no numeric margin injected")
      check(comparabilityReason.includes("现金与盈利证据不足以支撑一个点估计") && comparabilityReason.includes("按情景阅读"), "not-comparable pill explains why on hover")
      check(observed.scrollWidth <= observed.clientWidth, "not-comparable no root overflow")

      // 可试算但不可比: the published scenario still accepts an explicit user trial.
      // The official margin stays withheld; only the trial block may show its own margin.
      const discount = page.getByRole("slider", { name: "折现率" })
      await discount.scrollIntoViewIfNeeded()
      const originalRate = await discount.inputValue()
      await discount.focus()
      await page.keyboard.press("ArrowRight")
      await page.waitForTimeout(400)
      const trialRate = await discount.inputValue()
      const trial = page.getByTestId("dcf-trial")
      const trialVisible = await trial.isVisible().catch(() => false)
      const trialText = trialVisible ? clean(await trial.innerText()) : ""
      const trialValue = await page.getByTestId("dcf-trial-value").count() ? clean(await page.getByTestId("dcf-trial-value").innerText()) : ""
      const trialMargin = await page.getByTestId("dcf-trial-margin-of-safety").count() ? clean(await page.getByTestId("dcf-trial-margin-of-safety").innerText()) : ""
      const trialDifference = await page.getByTestId("trial-difference").count() ? clean(await page.getByTestId("trial-difference").innerText()) : ""
      const trialObserved = await capture(page)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(150)
      const trialShot = await shot(page, "state-trial-not-comparable-390-zh-hans-light", true)
      report.states.push({ id: "state-trial-not-comparable", width: 390, height: 844, locale: "zh-hans", theme: "light", observed: trialObserved, originalRate, trialRate, trialVisible, trialValue, trialMargin, trialDifference, trialText, officialMarginStaysWithheld: !trialObserved.answers["dcf-margin-of-safety"].present, ...trialShot })
      check(Number(trialRate) !== Number(originalRate), "not-comparable trial changes the real discount input")
      check(trialVisible && trialText.includes("我的试算") && trialText.includes("自定义"), "not-comparable trial is explicitly labeled My trial and custom")
      check(trialDifference.includes("较默认") && trialDifference.includes("HK$") && trialDifference.includes("%") && !trialDifference.includes("HK$ 0.00"), "not-comparable trial shows its signed amount and percentage difference from the default")
      check(trialValue.length > 0 && trialValue !== "n/a" && trialMargin.length > 0 && trialMargin !== "n/a", "not-comparable trial computes its own value and margin")
      check(!trialObserved.answers["dcf-margin-of-safety"].present, "not-comparable official margin stays withheld during a user trial")
      await page.getByTestId("restore-default-assumptions").click()
      await page.waitForTimeout(300)
      const restoredRate = await discount.inputValue()
      const trialGoneAfterRestore = await page.getByTestId("dcf-trial").count() === 0
      report.states.at(-1).restoredRate = restoredRate
      report.states.at(-1).trialGoneAfterRestore = trialGoneAfterRestore
      check(Number(restoredRate) === Number(originalRate) && trialGoneAfterRestore, "not-comparable trial restores to the original scenario")
    } finally { await context.close() }
  }

  // A cleared quote preserves the default value and gives a next action in the original currency.
  {
    const context = await contextFor({ width: 390, height: 844 })
    try {
      const page = await context.newPage()
      await mockApi(page)
      await gotoDcf(page)
      await page.getByRole("button", { name: /^参考报价/ }).click()
      await page.getByRole("spinbutton", { name: /参考报价/ }).fill("")
      await page.keyboard.press("Enter")
      await page.getByTestId("dcf-reference-price").waitFor({ timeout: 10000 })
      await page.waitForTimeout(300)
      const observed = await capture(page)
      const state = await page.getByTestId("dcf-reference-price").getAttribute("data-state")
      const unavailable = await page.getByTestId("valuation-bridge-unavailable").count() ? clean(await page.getByTestId("valuation-bridge-unavailable").innerText()) : ""
      const chartShown = await page.getByTestId("earnings-cash").getByRole("img").count()
      const entry = { id: "state-no-quote", width: 390, height: 844, locale: "zh-hans", theme: "light", observed, referenceState: state, bridgeUnavailable: unavailable, earningsCashImageCount: chartShown, ...(await shot(page, "state-no-quote-390-zh-hans-light")) }
      report.states.push(entry)
      check(state === "missing" && observed.answers["dcf-reference-price"].text === "—", "no-quote shows missing reference price")
      check(observed.answers["dcf-fair-value"].text.includes("10.72"), "no-quote keeps default value")
      check((observed.answers["dcf-margin-of-safety"].text || "").includes("n/a") && !(observed.answers["dcf-margin-of-safety"].text || "").includes("18.56%"), "no-quote replaces the numeric margin with n/a")
      check((observed.answers["reverse-growth"].text || "").includes("缺少参考报价") && (observed.answers["reverse-growth"].text || "").includes("CNY"), "no-quote gives original-currency next action")
      check(unavailable.includes("缺少参考报价") || unavailable.includes("报价"), "no-quote chart explains the missing reference price")
      check(chartShown >= 1, "no-quote earnings chart still renders")
    } finally { await context.close() }
  }

  // Unit rejection: value is shown, margin is withheld with a reason, and misleading per-share charts are withdrawn.
  {
    const context = await contextFor({ width: 390, height: 844 })
    try {
      const page = await context.newPage()
      await mockApi(page)
      await page.goto(base + "/#/stock/NASDAQ:CMCSA/dcf", { waitUntil: "domcontentloaded" })
      await waitForValue(page, "82.60")
      await page.waitForTimeout(300)
      const observed = await capture(page)
      const note = await page.getByTestId("comparison-note").innerText()
      const unitState = await page.getByTestId("financial-chart").getAttribute("data-unit-state")
      const bridgeCount = await page.getByTestId("valuation-bridge").count()
      const earningsCount = await page.getByTestId("earnings-cash").count()
      const entry = { id: "state-unit-rejected", width: 390, height: 844, locale: "zh-hans", theme: "light", observed, comparisonNote: clean(note), unitState, bridgeCount, earningsCount, ...(await shot(page, "state-unit-rejected-390-zh-hans-light")) }
      report.states.push(entry)
      check(observed.answers["dcf-identity"].text.includes("COMCAST") && observed.answers["dcf-identity"].text.includes("NASDAQ:CMCSA") && observed.answers["dcf-identity"].text.includes("USD"), "unit-rejected identity")
      check(observed.heading === "COMCAST CORP" && observed.documentTitle === "COMCAST CORP · valueprobe", "unit-rejected heading and title agree with identity")
      check(observed.answers["dcf-fair-value"].text.includes("82.60"), "unit-rejected still shows the published value")
      check(!observed.answers["dcf-margin-of-safety"].present, "unit-rejected has no margin")
      check(entry.comparisonNote.includes("财报每股单位与报价单位尚未确认"), "unit-rejected states the reason")
      check(unitState === "unreconciled" && bridgeCount === 0 && earningsCount === 0, "unit-rejected hides both misleading charts")
      check(observed.scrollWidth <= observed.clientWidth, "unit-rejected no root overflow")
    } finally { await context.close() }
  }

  // Request failure -> retry: the other answers survive, and retry restores both series.
  {
    const context = await contextFor({ width: 390, height: 844 })
    try {
      const page = await context.newPage()
      const state = await mockApi(page)
      state.down.add("eastmoney")
      let withhold = true
      await page.route("**/data/SHSE-601398.json", async (route) => {
        if (withhold) {
          const history = JSON.parse(JSON.stringify(indicatorFixture))
          delete history.eps_without_nri
          delete history.free_cash_flow_per_share
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...snapshotFixture, history, financials: financialFixture }) })
        }
        return route.fallback()
      })
      await gotoDcf(page)
      const cash = page.getByTestId("earnings-cash")
      await cash.getByRole("alert").waitFor({ timeout: 30000 })
      await page.waitForTimeout(200)
      const failedObserved = await capture(page)
      const failureText = clean(await cash.getByRole("alert").innerText())
      report.states.push({ id: "state-request-failure", width: 390, height: 844, locale: "zh-hans", theme: "light", observed: failedObserved, alert: failureText, earningsCashImageCount: await cash.getByRole("img").count(), ...(await shot(page, "state-request-failure-390-zh-hans-light", true)) })
      check(failedObserved.answers["dcf-fair-value"].text.includes("10.72") && failedObserved.answers["dcf-margin-of-safety"].text.includes("18.56%"), "failure leaves valuation usable")
      check(failureText.includes("年度每股数据暂时无法取得") && failureText.includes("重试"), "failure explains itself and offers retry")
      withhold = false
      await cash.getByRole("button", { name: "重试图表数据" }).click()
      await cash.getByRole("img").waitFor({ timeout: 30000 })
      await page.waitForTimeout(250)
      const retried = await capture(page)
      const lines = { eps: await cash.locator(".earnings-cash__line--eps").count(), cash: await cash.locator(".earnings-cash__line--cash").count() }
      report.states.push({ id: "state-retry-restored", width: 390, height: 844, locale: "zh-hans", theme: "light", observed: retried, restoredLines: lines, alertCount: await cash.getByRole("alert").count(), ...(await shot(page, "state-retry-restored-390-zh-hans-light", true)) })
      check(lines.eps === 1 && lines.cash === 1, "retry restores EPS and cash-flow lines")
      check(await cash.getByRole("alert").count() === 0, "retry clears the alert")
    } finally { await context.close() }
  }

  // Real keyboard events: first action moves focus to Assumptions; Enter/Space open both native chart tables.
  {
    const context = await contextFor({ width: 1440, height: 1000 })
    try {
      const page = await context.newPage()
      await mockApi(page)
      await gotoDcf(page)
      await page.getByTestId("bridge-price").waitFor({ timeout: 30000 })
      const adjust = page.getByRole("button", { name: "调整假设", exact: true })
      await adjust.focus()
      check(await adjust.evaluate((el) => el === document.activeElement), "keyboard can focus the single adjust action")
      await page.keyboard.press("Enter")
      await page.waitForTimeout(150)
      const focusAfter = await page.evaluate(() => ({ tag: document.activeElement?.tagName || null, text: (document.activeElement?.innerText || "").replace(/\s+/g, " ").trim() }))
      const box = await page.getByTestId("dcf-identity").boundingBox()
      const header = await page.locator(".site-header").boundingBox()
      const assumptions = page.locator("#dcf-assumptions")
      const assumptionsBox = await assumptions.boundingBox()
      check(focusAfter.tag === "H2" && focusAfter.text === "调整假设", "keyboard Enter moves focus to Assumptions heading")
      check(Boolean(box && header && assumptionsBox) && assumptionsBox.y >= header.y + header.height, "keyboard action reveals assumptions below the sticky header")
      const summaries = page.getByTestId("financial-chart").locator("summary")
      await summaries.nth(0).focus()
      await page.keyboard.press("Enter")
      await page.getByTestId("valuation-bridge-table").waitFor({ state: "visible", timeout: 5000 })
      await summaries.nth(1).focus()
      await page.keyboard.press("Space")
      await page.getByTestId("earnings-cash-table").waitFor({ state: "visible", timeout: 5000 })
      const bridgeTable = clean(await page.getByTestId("valuation-bridge-table").innerText())
      const cashTable = clean(await page.getByTestId("earnings-cash-table").innerText())
      check(bridgeTable.includes("9.57") && bridgeTable.includes("8.73") && bridgeTable.includes("10.72"), "keyboard-opened bridge table carries price/default/stress values")
      check(cashTable.includes("5.03") && cashTable.includes("+4.03"), "keyboard-opened earnings/cash table carries exact values")
      report.interactions.keyboard = { viewport: "1440x1000", locale: "zh-hans", theme: "light", adjustFocused: true, afterEnter: focusAfter, assumptionsTop: Math.round(assumptionsBox?.y ?? -1), headerBottom: Math.round((header?.y ?? 0) + (header?.height ?? 0)), bridgeTableOpenedByEnter: true, cashTableOpenedBySpace: true, bridgeValues: ["9.57", "8.73", "10.72"], cashValues: ["5.03", "+4.03"], ...(await shot(page, "keyboard-chart-tables-open-1440-zh-hans-light", true)) }
    } finally { await context.close() }
  }

  // Real touch events: a phone signal card expands; a discount-rate slider responds and restores.
  {
    const context = await contextFor({ width: 390, height: 844, mobile: true })
    try {
      const page = await context.newPage()
      await mockApi(page)
      await page.goto(base + "/#/signals", { waitUntil: "domcontentloaded" })
      const cards = page.locator(".signals__card")
      await cards.first().waitFor({ timeout: 30000 })
      const count = await cards.count()
      const first = cards.first()
      const before = { docWidth: await page.evaluate(() => document.documentElement.scrollWidth), cardWidth: Math.round((await first.boundingBox()).width), detailsHidden: !(await first.locator(".signals__card-details").isVisible()) }
      const summary = first.locator("summary")
      await summary.scrollIntoViewIfNeeded()
      const summaryBox = await summary.boundingBox()
      check(summaryBox.height >= 44, "phone signal summary meets 44px touch target")
      await page.touchscreen.tap(summaryBox.x + summaryBox.width / 2, summaryBox.y + summaryBox.height / 2)
      await first.waitFor({ state: "attached" })
      await page.waitForFunction(() => document.querySelector(".signals__card")?.hasAttribute("open"))
      const card = { company: clean(await first.locator(".signals__card-name").innerText()).slice(0, 120), text: clean(await first.innerText()).slice(0, 500), href: await first.locator(".signals__card-details a").getAttribute("href") }
      report.interactions.touch = { viewport: "390x844", locale: "zh-hans", theme: "light", mobile: true, signalCardCount: count, before, card, ...(await shot(page, "touch-signal-card-open-390-zh-hans-light")) }
      check(count === 26 && await page.locator(".signals__scroll").isHidden(), "phone uses 26 expandable cards, not the desktop table")
      check(before.detailsHidden && card.text.includes("HK$ 97.89") && card.text.includes("2026-12-18") && card.href === "#/stock/HKSE:00001/dcf", "touch opens compact signal details with v3 evidence and next link")
      await gotoDcf(page)
      const slider = page.getByRole("slider", { name: "折现率" })
      await slider.scrollIntoViewIfNeeded()
      const sliderBox = await slider.boundingBox()
      const beforeValue = await slider.inputValue()
      await page.touchscreen.tap(sliderBox.x + sliderBox.width * 0.7, sliderBox.y + sliderBox.height / 2)
      await page.waitForTimeout(250)
      const afterValue = await slider.inputValue()
      const restore = page.locator(".dcf__restore--head")
      const trialAfterTap = await restore.isVisible()
      check(afterValue !== beforeValue && trialAfterTap, "touch changes the discount slider and reveals trial state")
      await restore.tap()
      await page.waitForTimeout(200)
      report.interactions.touch.slider = { label: "折现率", beforeValue, afterValue, trialAfterTap, afterRestore: await slider.inputValue() }
      check(await slider.inputValue() === "10", "touch restore returns discount rate to 10")
      const restoredShot = await shot(page, "touch-slider-restored-390-zh-hans-light")
      report.interactions.touch.slider.restoredScreenshot = restoredShot.screenshot
    } finally { await context.close() }
  }

  // Browser-zoom-equivalent reflow at 200% and 400% using CDP device metrics overrides.
  for (const zoom of [{ label: "zoom-200", width: 720, height: 500, dpr: 2 }, { label: "zoom-400", width: 360, height: 250, dpr: 4 }]) {
    const context = await contextFor({ width: 1440, height: 1000, dpr: 1 })
    try {
      const page = await context.newPage()
      await mockApi(page)
      const cdp = await context.newCDPSession(page)
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: zoom.width, height: zoom.height, deviceScaleFactor: zoom.dpr, mobile: false })
      await gotoDcf(page)
      await page.getByTestId("bridge-price").waitFor({ timeout: 30000 })
      const observed = await capture(page)
      const allWithinWidth = QUESTION_IDS.every((key) => observed.answers[key].present && observed.answers[key].left >= 0 && observed.answers[key].right <= observed.innerWidth)
      const scroll = await page.evaluate(() => ({ docHeight: document.documentElement.scrollHeight, scrollY: window.scrollY, canScrollDown: (() => { window.scrollTo(0, document.documentElement.scrollHeight); const y = window.scrollY; return y; })() }))
      const visible = await page.getByTestId("dcf-identity").isVisible()
      await page.evaluate(() => window.scrollTo(0, 0))
      // Playwright's page.screenshot resets the CDP metrics override to the
      // context viewport. Capture through the same CDP session that holds the
      // zoom so the saved pixels really show the zoomed reflow.
      const zoomPng = Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false })).data, "base64")
      const zoomRelative = "after/" + zoom.label + "-zh-hans-light.png"
      writeFileSync(resolve(evidenceDir, zoomRelative), zoomPng)
      const shotResult = { screenshot: zoomRelative, screenshotSha256: sha(zoomPng), screenshotBytes: zoomPng.length, screenshotPixels: pngSize(zoomPng) }
      report.interactions[zoom.label] = { effectiveCssWidth: observed.innerWidth, effectiveCssHeight: observed.innerHeight, devicePixelRatio: observed.devicePixelRatio, rootScrollWidth: observed.scrollWidth, documentHeight: scroll.docHeight, scrolledTo: scroll.canScrollDown, answersPresent: QUESTION_IDS.filter((key) => observed.answers[key].present), allAnswersWithinWidth: allWithinWidth, identityVisibleAfterScroll: visible, method: "CDP Emulation.setDeviceMetricsOverride on a 1440x1000 initial viewport", ...shotResult }
      check(observed.innerWidth === zoom.width && observed.devicePixelRatio === zoom.dpr, zoom.label + " effective viewport and DPR")
      check(observed.scrollWidth <= observed.innerWidth && allWithinWidth, zoom.label + " reflows without horizontal clipping")
      check(shotResult.screenshotPixels.width === 1440 && shotResult.screenshotPixels.height === 1000, zoom.label + " screenshot resolution preserved at zoomed DPR")
    } finally { await context.close() }
  }
} catch (error) {
  fatal = error?.stack || String(error)
} finally {
  report.generatedAt = new Date().toISOString()
  report.fatal = fatal
  report.status = failures.length === 0 && !fatal ? "pass-automated" : "fail"
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n")
  if (browser) await browser.close()
  if (viteServer) await viteServer.close()
}
if (failures.length || fatal) {
  console.error(JSON.stringify({ status: report.status, failures, fatal }, null, 2))
  process.exitCode = 1
} else {
  console.log(JSON.stringify({ status: report.status, normalCases: report.normalMatrix.length, stateCases: report.states.length, interactions: Object.keys(report.interactions), report: reportPath.replaceAll("\\", "/") }))
}
