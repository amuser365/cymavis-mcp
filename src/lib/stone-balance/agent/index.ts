// Rock Balancing — agent interface v1.0 (RB2-F6). Local functions an external agent (or a later MCP
// adapter) calls with JSON requests; each returns a Reply (contracts.ts). The engine reports physical
// results; it does not judge beauty or read natural language. Reference: docs/stone-balance/agent-interface.md.

export { CONTRACT_VERSION, LIMITS, META, describeDiagnostic, fingerprintOf, type AgentRuntime, type Diagnostic, type Reply, type ReplyStatus } from './contracts';
export { getAsset, getCapabilities, getPreset, listAssets, listPresets } from './catalog';
export { createRecipe, editRecipe, normalizeRecipe, validateRecipeInput, type AgentPose, type Change, type Operation, type Placement, type StoneSource } from './operations';
export { analyzeRecipe, applySuggestion, engineBusy, suggestLocalPlacement, verifyRecipe, type SearchResult } from './analysis';
