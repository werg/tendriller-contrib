const executableLanguages = new Set(['js', 'javascript', 'mjs', 'cjs', 'ts', 'typescript', 'mts', 'tsx', 'jsx', 'html']);

// One public contract for templates, snippets, qualification consumers and every
// executable Markdown fence. Historical prose and non-executable examples are data.
/** @type {[message: string, pattern: RegExp][]} */
const rules = [
  ['retains a retired API', /\btendrilSnippets\b|\bTendrilWorkflows\b|\bsessions\s*\.\s*activate\b|\btendril\s*\.\s*control\b|\bconnectHostedSignals\b|\bconnectSignals\b/u],
  ['retains a removed Chronolog API', /\bsession\.(?:finality(?=\.)|vaults)\b|\.finality\.[A-Za-z]+\s*\(|\.vaults\.|\b(?:finalityStatus|finalityPolicy|equivocationProofs|closeAuthorTime|voteAuthorTime|submitProofs|FINALITY_QUORUM_REQUIRED|vaultBoxPolicy|createCompartment|topicRings|createProvisioningRequest|importProvisioning|exportProvisioning|openWrapKey)\b|['"]chronolog\/(?:vaults|keys)['"]|\bkind\s*:\s*['"](?:fixed-validator|blockchain-anchor)['"]|\$(?:finality|permissions|signal_policy)\b|\bfinalizer\s*:/u],
  // The v2 application stack that Chronolog CR-1 removed; page logs use LogApplicationSession, anchor
  // statements (`finality`, `whenFinal`) and `chronolog/vfs`.
  ['retains the removed v2 application stack', /\b(?:createApplicationSession|createApplicationOwner|connectApplicationOwner|defineApplicationSpace|createLogGenesis|createPageGenesis|settledReadView|activateConsensus|createWitness|verifyExecutionWitness|NotaryReceipt|watermarkOf|watermarkLagMs|schedulePolicy|virtualFs|monotonicSeals)\b|\.connectPeer\s*\(|\bsession\.seal\s*\(|\bsession\.admission\b|\$admission\.schedule\b|['"]chronolog\/fs['"]/u],
  ['retains a removed session entry point', /\b(?:openNativeApplication|openBrowserApplication|openSqlApplication|prepareSqlApplication|connectApplications|connectApplicationWorker|createSqlMaterializationRuntime)\s*\(|@chronolog\/peer-session\/(?:sql-browser|sql-native|sql-wasm|tendriller)\b/u],
  ['retains a removed authority API', /\b(?:createGenerationRegistry|signTransitionRequest|signControlRevision|signApplicationDescriptor|AbandonedOperationError|createAuthorityProvider|signAppDescriptor|signMembership|mergeAuthority)\b|peer-generation-v1|eligible-members-v1/u],
  ['retains a removed operation API', /\.(?:reapply|reauthorRejected|recoveryPoint|connectControlParticipant|applied|shared)\s*\(|\b(?:afterOps|requiresRejected|onAssumptionFailed)\s*:/u],
  ['fixes application schema outside its program', /\b(?:schemaAdministrator|schemaDigest)\s*:/u],
  ['imports private sibling source', /(?:\.\.\/)+(?:tendriller|chronolog|chronolog-db)\/(?:server|runtime|contract|packages)\//u],
];

/** @param {string} source */
function executableSource(source) {
  const code = [];
  let fence;
  for (const line of source.split(/\r?\n/u)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence.character
          && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
      else if (fence.active) code.push(line);
    } else if (marker) {
      const [language] = marker[2].trim().toLowerCase().split(/\s+/u);
      fence = { character: marker[1][0], length: marker[1].length,
        active: executableLanguages.has(language) };
    }
  }
  return code.join('\n');
}

/** @param {string} source */
export function publicSourceViolations(source, { markdown = false } = {}) {
  const code = markdown ? executableSource(source) : source;
  return rules.filter(([, pattern]) => pattern.test(code)).map(([message]) => message);
}
