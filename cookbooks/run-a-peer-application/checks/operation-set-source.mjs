// Single-format deletion gate for the executable peer consumers and specimens.
export function operationSetSourceViolations(source) {
  const errors=[];
  if (/peer-generation-v1|eligible-members-v1|createGenerationRegistry|signTransitionRequest|signControlRevision|signApplicationDescriptor|AbandonedOperationError/u.test(source)) errors.push('removed ordering authority API');
  if (/\.(?:takeover|handover|reapply|recoveryPoint|connectControlParticipant|applied|shared)\s*\(/u.test(source)) errors.push('removed operation or recovery API');
  if (/\b(?:openNativeApplication|openBrowserApplication|openSqlApplication|prepareSqlApplication|connectApplications|connectApplicationWorker)\s*\(/u.test(source)) errors.push('removed session composition entry');
  if (/\b(?:createAuthorityProvider|signAppDescriptor|signMembership|mergeAuthority|createSqlMaterializationRuntime)\s*\(|@chronolog\/peer-session\/(?:sql-browser|sql-native|sql-wasm|tendriller)\b/u.test(source)) errors.push('removed authority or SQLite composition');
  if (/\b(?:schemaAdministrator|schemaDigest)\s*:/u.test(source)) errors.push('fixed application schema admission');
  if (/\.finality\.[A-Za-z]+\s*\(|\bsession\.finality\b|\b(?:finalityStatus|finalityPolicy|equivocationProofs|closeAuthorTime|voteAuthorTime|submitProofs|FINALITY_QUORUM_REQUIRED)\b|\$(?:finality|permissions|signal_policy)\b|\bkind\s*:\s*['"](?:none|fixed-validator|blockchain-anchor|predicate)['"]|\bfinalizer\s*:/u.test(source)) errors.push('removed finality or permissions API');
  if (/\b(?:vaultBoxPolicy|topicRings|createCompartment|openWrapKey|createProvisioningRequest|exportProvisioning|importProvisioning)\b|\.vaults\.|chronolog\/(?:vaults|keys)\b/u.test(source)) errors.push('removed vault, ring or key API');
  return errors;
}
