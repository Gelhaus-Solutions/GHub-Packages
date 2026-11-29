# @ghub/sshsig

## 0.3.0

### Minor Changes

- e921dad: Signatures by certified keys (OpenSSH certificates, `ssh-keygen -s`), for signing sessions where one touch of the hardware key certifies a short-lived key. They count only where the caller passes `authorities` (each a key and the principals its certificates may name): the authority's signature over the certificate must hold, with user presence when the authority is an `sk-` key; the certificate must be a user certificate without critical options, name an allowed principal, and be valid at `at` (default now), with `graceSeconds` after its expiry. Without `authorities` such a signature is refused as before. `parseAllowedSigner` reads allowed_signers lines with `cert-authority` and `namespaces` and refuses lines with options it cannot honour; `signersFor` splits them into `allowed` and `authorities` for one namespace; `parseCertificateBlob` reads a certificate. `@ghub/sshsig/testing` adds `softwareEd25519Signer` and `softwareCertificate`, and every stand-in gains `signRaw`.
- cefa2f3: Passkey signatures: with `allowWebauthn`, an `sk-ecdsa-sha2-nistp256@openssh.com` key also verifies `webauthn-sk-ecdsa-sha2-nistp256@openssh.com` signatures, the format OpenSSH reads from a P-256 passkey used in a browser, signing directly or as a certificate authority. clientDataJSON must begin with the type, the challenge (the signed bytes) and the origin, as OpenSSH requires; attested data and unannounced extension data are refused. Without the option such a signature is refused as `webauthn_not_allowed`. `@ghub/sshsig/testing` adds `softwarePasskey`.

## 0.2.0

### Minor Changes

- 891f1e5: `sk-ecdsa-sha2-nistp256@openssh.com` keys and signatures (FIDO2 P-256, as a Secure Enclave key makes) verify like `sk-ssh-ed25519`, under the same user-presence and user-verification rules. `SK_ECDSA_P256` and `SshKeyType` name the types; for this one `SshPublicKey.key` is the 65-byte uncompressed point. A point off the curve, another curve, or an r or s that is not a minimal mpint is refused. `@ghub/sshsig/testing` adds `softwareSkEcdsaSigner`.

## 0.1.0

### Minor Changes

- 1365114: First release: SSHSIG verification for hardware-key signatures (sk-ssh-ed25519 and, when the caller opts in, ssh-ed25519), moved here from GMint so GMint and GLockdown share one implementation. Strict parsing, namespace and allowed-key checks, user presence and verification flags, and a software FIDO2 stand-in for tests. No dependencies.
