// Policy hash constants, isolated from policy.js so that policy.js can be
// included in the algorithm module hash without a self-referential cycle.
// policy.js imports and re-exports these — the external API is unchanged.

// sha256(JSON.stringify(POLICY_V4) + algorithmModuleHash); pinned by tests and
// verify-data. The hash covers both the policy object and the production
// algorithm module source files (valuationV4.js, dcf.js, stockRecord.js,
// riskFree.js, policy.js) so a code change cannot ship without a hash update.
export const POLICY_V4_HASH = 'fc48ae6ea67f84cc32b99424383bc0a950c80b08763cbf13a64f907a79004c50'
