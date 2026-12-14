// Incremental return on equity evidence layering (F06).
//
// The v4 kernel previously estimated incremental ROE as ΔEPS / ΔBVPS, which:
// - Discarded non-positive increments (selective positive bias).
// - Did not detect share buybacks, issuances, or book-value distortions.
// - Fell back silently to the level ROE when the increment was unusable.
//
// This module classifies the reliability of the increment into evidence tiers
// (A–D) and returns both the estimate and its quality, so the caller can make
// an informed decision rather than receiving a single number or null.

const finite = (v) => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const positive = (v) => {
  const n = finite(v)
  return n !== null && n > 0 ? n : null
}

const round4 = (v) => Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null

// Evidence tiers per the design document.
export const EVIDENCE_TIER = Object.freeze({
  A: 'A', // Reliable: comparable totals, stable equity, clean adjustments.
  B: 'B', // Approximate: per-share data with minor equity distortions.
  C: 'C', // Conservative proxy: only level ROE or incomplete history.
  D: 'D', // Distorted: book value unreliable, data conflicts, or severe gaps.
})

/**
 * Assess incremental return on equity with evidence tiering.
 *
 * @param {Array} annual  annual financial rows with per-share fields.
 * @param {object} [opts]
 * @param {number} [opts.levelRoe]  the level ROE (EPS/book × 100) for context.
 * @param {number} [opts.discountRate]  required return in percent (for context).
 * @returns {{
 *   incrementalRoe: number|null,
 *   tier: string,
 *   reasons: string[],
 *   observations: string[],
 * }}
 */
export function assessIncrementalReturn (annual, opts = {}) {
  const reasons = []
  const observations = []
  const levelRoe = finite(opts.levelRoe)
  const r = finite(opts.discountRate)

  const rows = (Array.isArray(annual) ? annual : [])
    .filter((row) => row?.date
      && positive(row.book_value_per_share) !== null
      && finite(row.eps_without_nri) !== null)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(-6)

  if (rows.length < 4) {
    return {
      incrementalRoe: null,
      tier: EVIDENCE_TIER.C,
      reasons: ['INC_INSUFFICIENT_HISTORY'],
      observations: ['Fewer than 4 comparable fiscal intervals available'],
    }
  }

  const first = rows[0]
  const last = rows.at(-1)
  const firstBook = first.book_value_per_share
  const lastBook = last.book_value_per_share
  const firstEps = first.eps_without_nri
  const lastEps = last.eps_without_nri

  const addedBook = lastBook - firstBook
  const addedEps = lastEps - firstEps

  // ---- Detect equity distortions ----

  // Share count changes: check for stock splits, heavy buybacks, or issuances.
  // We don't have share count per row directly, but we can detect large BVPS
  // swings that are inconsistent with earnings retention.
  const bookRatio = lastBook / firstBook
  const hasBookDecline = addedBook < 0
  const hasBookStagnation = Math.abs(addedBook) < firstBook * 0.05
  const hasExtremeBookChange = bookRatio > 3 || bookRatio < 0.33

  // Check intermediate rows for continuity.
  let bookGaps = 0
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1].book_value_per_share
    const curr = rows[i].book_value_per_share
    if (prev > 0 && curr > 0) {
      const change = Math.abs(curr / prev - 1)
      if (change > 0.5) bookGaps++ // >50% jump or drop in a single year
    }
  }

  // Detect negative book value or near-zero book.
  const minBook = Math.min(...rows.map((r) => r.book_value_per_share))
  const hasNearZeroBook = minBook > 0 && minBook < firstBook * 0.1

  // ---- Evidence classification ----

  // Tier D: Book value is distorted beyond repair.
  if (hasExtremeBookChange || hasNearZeroBook) {
    observations.push('Book value per share shows extreme swings or near-zero values')
    return {
      incrementalRoe: null,
      tier: EVIDENCE_TIER.D,
      reasons: ['INC_BOOK_DISTORTED'],
      observations,
    }
  }

  // Tier D: Multiple large book-value discontinuities suggest splits/restructurings.
  if (bookGaps >= 2) {
    observations.push(`${bookGaps} large year-over-year book-value discontinuities detected`)
    return {
      incrementalRoe: null,
      tier: EVIDENCE_TIER.D,
      reasons: ['INC_BOOK_DISCONTINUITY'],
      observations,
    }
  }

  // Book decline (buybacks): the ΔBVPS denominator is negative or near-zero.
  // This makes ΔEPS/ΔBVPS meaningless as a capital-efficiency measure.
  if (hasBookDecline || hasBookStagnation) {
    observations.push(
      hasBookDecline
        ? 'Book value declined — likely buybacks or distributions; ΔBVPS cannot represent new capital'
        : 'Book value barely changed — retained earnings may be offset by buybacks or distributions'
    )
    // Fall back to level ROE with explicit C-tier quality.
    return {
      incrementalRoe: levelRoe ?? null,
      tier: EVIDENCE_TIER.C,
      reasons: ['INC_BOOK_NOT_COMPARABLE'],
      observations,
    }
  }

  // At this point, book value grew meaningfully (>5% of starting book).
  // We can compute an increment, but we must handle negative or zero earnings growth.

  if (addedEps <= 0) {
    // Negative or zero earnings growth despite positive capital growth.
    // This is valid evidence of capital inefficiency — NOT discarded.
    observations.push(`Earnings declined/stagnated despite book growth of ${round4(addedBook)} per share`)
    const rawIncrement = (addedEps / addedBook) * 100
    return {
      incrementalRoe: round4(rawIncrement),
      tier: EVIDENCE_TIER.B,
      reasons: ['INC_NEGATIVE_INCREMENT_PRESERVED'],
      observations,
    }
  }

  // Positive book growth and positive earnings growth: compute the increment.
  const rawIncrement = (addedEps / addedBook) * 100

  // Tier A: Clean data — stable growth, single minor discontinuity at most.
  // Tier B: Approximate — one discontinuity or moderate noise.
  const tier = bookGaps === 0 ? EVIDENCE_TIER.A : EVIDENCE_TIER.B
  if (bookGaps === 1) {
    observations.push('One book-value discontinuity detected — estimate is approximate')
  }

  // Cap absurdly high increments. An increment > 100% is almost always a
  // distortion (e.g., tiny book base with large earnings jump), not a
  // sustainable economic return.
  if (rawIncrement > 100) {
    observations.push(`Raw increment of ${round4(rawIncrement)}% exceeds 100% — capping to 100% and marking as distorted`)
    return {
      incrementalRoe: 100,
      tier: EVIDENCE_TIER.D,
      reasons: ['INC_ABSURDLY_HIGH'],
      observations,
    }
  }

  // Negative increment was already handled above; very low positive increments
  // (below 2%) are kept as valid evidence of low capital efficiency.
  if (rawIncrement < 2 && rawIncrement >= 0) {
    observations.push(`Very low increment of ${round4(rawIncrement)}% — capital is barely earning above zero`)
  }

  // Compare with level ROE for additional context.
  if (levelRoe !== null && r !== null) {
    if (rawIncrement < r) {
      observations.push(`Increment ${round4(rawIncrement)}% is below cost of equity ${r}%`)
    }
    if (rawIncrement < levelRoe * 0.5) {
      observations.push(`Increment is less than half the level ROE — marginal capital is much less productive`)
    }
  }

  return {
    incrementalRoe: round4(rawIncrement),
    tier,
    reasons: [],
    observations,
  }
}
