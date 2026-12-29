import { POLICY_VERSION } from './policy'

// The two policies use different discount-rate arithmetic. Keep their help
// strings in the locale files and select one from the release metadata that
// actually priced the entry, so a copy rewrite cannot silently describe v3
// arithmetic for a v4 value.
export function discountRateDescriptionKey (policyVersion, fallback = POLICY_VERSION) {
  const version = typeof policyVersion === 'string' && /^v[0-9]+$/.test(policyVersion) ? policyVersion : fallback
  return `discount_rate_desc_${version}`
}