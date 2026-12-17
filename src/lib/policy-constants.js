// Policy hash constants, isolated from policy.js so that policy.js can be
// included in the algorithm module hash without a self-referential cycle.
// policy.js imports and re-exports these — the external API is unchanged.

// sha256(JSON.stringify(POLICY_V4) + algorithmModuleHash); pinned by tests and
// verify-data. The hash covers both the policy object and the production
// algorithm module source files (valuationV4.js, dcf.js, stockRecord.js,
// riskFree.js, policy.js) so a code change cannot ship without a hash update.
export const POLICY_V4_HASH = 'd4373998216b7f5f90b5c41732f0721cfe3b6385a6d537db6b3e895ce04dc152'
