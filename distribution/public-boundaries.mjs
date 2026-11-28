const executableLanguages = new Set(['js', 'javascript', 'mjs', 'cjs', 'ts', 'typescript', 'mts', 'tsx', 'jsx', 'html']);

// Check every executable Markdown example (js/ts/html fences) for removed APIs;
// prose and non-executable fences are not code.
function activeExamples(source) {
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

export function publicSourceViolations(source, { markdown = false } = {}) {
  const code = markdown ? activeExamples(source) : source;
  const errors = [];
  if (/\btendrilSnippets\b|\bTendrilWorkflows\b|\bsessions\s*\.\s*activate\b|\btendril\s*\.\s*control\b|\bconnectHostedSignals\b|\bconnectSignals\b/u.test(code)) {
    errors.push('retains a retired API');
  }
  if (/\bsession\.(?:finality|vaults)\b|\b(?:finalityStatus|equivocationProofs|closeAuthorTime|voteAuthorTime|vaultBoxPolicy|createCompartment|topicRings|createProvisioningRequest|importProvisioning|exportProvisioning|openWrapKey)\b|['"]chronolog\/(?:vaults|keys)['"]|\bkind\s*:\s*['"](?:fixed-validator|blockchain-anchor)['"]|ctx\.query\(\s*['"]\$permissions/u.test(code)) {
    errors.push('retains a removed Chronolog API');
  }
  if (/(?:\.\.\/)+(?:tendriller|chronolog|chronolog-db)\/(?:server|runtime|contract|packages)\//u.test(code)) {
    errors.push('imports private sibling source');
  }
  return errors;
}
