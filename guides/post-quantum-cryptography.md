# Post-quantum application cryptography

New Tendriller applications use Chronolog's **ML-DSA-65 signatures** and
**ML-KEM-768 recipient keys**. Native recipient wrapping uses pure ML-KEM-768
with AES-256-GCM; it does not include X25519 or RSA. The public participant shape is `publicKey` (the ML-DSA-65 signer) and
`wrapKey` (the ML-KEM-768 recipient). Use the public device/session helpers to create,
retain and use these keys.

This is a coordinated change to the unreleased protocol. Examples and archives
must come from the matching Chronolog and Tendriller sources. There is no old
key importer, classical-only fallback, or algorithm negotiation to configure.

## Author application logic

- Keep **principal IDs** and **raw public keys** distinct. Programs, storage,
  authority and branch policies name every participant by its **64-hex (32-byte)
  principal ID** (`tx.author`, SQL `actor()`, `session.id`), derived from the
  key. Wire envelopes, device proofs and signature checks use the full
  **1,952-byte (3,904-hex) ML-DSA-65 public key** (`publicKey`), **3,309-byte
  (6,618-hex) signature**, and **1,184-byte (2,368-hex) ML-KEM-768 `wrapKey`**.
  Never truncate a public key at a signature boundary or validate a raw key with a
  32-byte hash check.
- Preserve the original signed operation for retries. Fresh ML-DSA signatures
  can differ even when their message is identical. Use the retained operation
  APIs; do not generate another signature and label it the same delivery.
- Put custom verified evidence under `chronolog:crypto`'s `crypto@6`
  `verifyMLDSA65(publicKeyHex, message, signatureHex)`. Bind the purpose,
  destination log and reviewed payload in the signed message, and check the
  signer's actual authority. Signature validity alone grants no role.
- Keep `minSuite: 'hpke-mlkem768-aes256gcm'` when spelling out a group's policy.
  It is the default and sole recipient encapsulation suite. Padding, author
  hiding, history sharing and removal rotation remain separate policy choices.

## Describe the actual protection

Application signatures and recipient lockboxes protect the authored protocol.
They do not change the browser's TLS stack, the host's TLS termination, a
WebRTC/DTLS connection, OAuth identity providers or a password manager's passkey
sync. Verify those dependencies before claiming the whole deployment is
post-quantum.

Tendriller's OAuth JWT interoperability uses `RS256` with RSA keys of at least
3,072 bits; that is a classical boundary. Browser Web Push still uses the
P-256 VAPID/ECDH standard. A push notification must not supply application
authority or expose a secret under an asserted post-quantum confidentiality
guarantee.

The reducer's `verifyP256` helper remains available for an explicitly selected
external WebAuthn integration. P-256 evidence is classical: do not make it the
sole grant of administrator authority or a substitute for ML-DSA signed
authorization. A passkey PRF can unlock locally derived ML-DSA/ML-KEM-768 keyring
keys, but that does not make the authenticator, account recovery or sync service
post-quantum. Choose the [governance model](../cookbooks/choose-page-governance/COOKBOOK.md)
and passkey offer
with that trust boundary visible.

## Verify a concrete build

Run the [packed peer check](../cookbooks/run-a-peer-application/checks/README.md)
against the exact clean-source archive. It exercises private authoring,
recipient key distribution, anonymous envelopes, retry and native persistence.
`npm run check` validates the collection and its isolated examples; it does not
run that archive check or qualify a deployed service.

Re-measure the actual browser/native/Worker combination and workload. Larger
signer keys affect member maps, signals, proofs, request limits and snapshots as
well as individual signatures. Prior Ed25519-era scale and latency measurements
do not establish the capacity of this protocol. The matching
[Chronolog design and remaining work](https://github.com/werg/chronolog/blob/HEAD/docs/POST_QUANTUM_CRYPTOGRAPHY.md)
records the implementation boundary, external dependencies and review needs.

## Why this changed

The [December 2, 2026 NSA release](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/)
calls for immediate acceleration of post-quantum adoption. Its public statement
does not identify a demonstrated Ed25519 break. The narrower inference about
256-bit elliptic curves comes from
[Filippo Valsorda's analysis](https://words.filippo.io/nsa-advisory/).
Chronolog adopts the standardized signature and post-quantum encapsulation choices
without treating that inference as a disclosed attack.
