import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { assert } from "chai";

import { CertRegistry } from "../target/types/cert_registry";

describe("cert_registry", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.CertRegistry as Program<CertRegistry>;
  const authority = provider.wallet.publicKey;
  const unauthorized = anchor.web3.Keypair.generate();

  const issuerName = "ABC Training Center";
  const issuerCode = "ABC-CTR";
  const certificateId = "CERT-2026-001";
  const candidateRef = "STU-2026-001";
  const certificateHash =
    "a3f5c812a4dc23d0c3fdf52b345e1fef7fb67d8a2c8f0f6db1ac0ecf7d51bb44";
  const metadataUri = "https://certchain.app/certificates/CERT-2026-001";
  const updatedMetadataUri =
    "https://certchain.app/certificates/CERT-2026-001?v=2";

  const [issuerConfig] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("issuer_config"), authority.toBuffer()],
    program.programId,
  );

  const certificatePda = (id: string) =>
    anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("certificate"), issuerConfig.toBuffer(), Buffer.from(id)],
      program.programId,
    )[0];

  const expectAnchorError = async (
    promise: Promise<unknown>,
    expectedCode: string,
  ) => {
    try {
      await promise;
      assert.fail(`Expected Anchor error ${expectedCode}`);
    } catch (error) {
      const anchorError = error as anchor.AnchorError;
      const actualCode = anchorError.error?.errorCode?.code;

      if (actualCode) {
        assert.equal(actualCode, expectedCode);
        return;
      }

      assert.include(String(error), expectedCode);
    }
  };

  before(async () => {
    const signature = await provider.connection.requestAirdrop(
      unauthorized.publicKey,
      anchor.web3.LAMPORTS_PER_SOL,
    );
    await provider.connection.confirmTransaction(signature);
  });

  it("initializes issuer successfully", async () => {
    await program.methods
      .initializeIssuer(issuerName, issuerCode)
      .accounts({
        issuerConfig,
        authority,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    const config = await program.account.issuerConfig.fetch(issuerConfig);
    assert.equal(config.authority.toBase58(), authority.toBase58());
    assert.equal(config.issuerName, issuerName);
    assert.equal(config.issuerCode, issuerCode);
    assert.isAbove(config.createdAt.toNumber(), 0);
  });

  it("issues certificate successfully", async () => {
    const certificateRecord = certificatePda(certificateId);

    await program.methods
      .issueCertificate(
        certificateId,
        certificateHash,
        metadataUri,
        candidateRef,
        new anchor.BN(1770000000),
      )
      .accounts({
        issuerConfig,
        certificateRecord,
        authority,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    const record =
      await program.account.certificateRecord.fetch(certificateRecord);

    assert.equal(record.issuer.toBase58(), issuerConfig.toBase58());
    assert.equal(record.certificateId, certificateId);
    assert.equal(record.certificateHash, certificateHash);
    assert.equal(record.metadataUri, metadataUri);
    assert.equal(record.candidateRef, candidateRef);
    assert.equal(record.issuedAt.toNumber(), 1770000000);
    assert.equal(record.revoked, false);
    assert.equal(record.revokedAt, null);
    assert.equal(record.revokeReason, null);
  });

  it("fails when issuing duplicate certificate", async () => {
    await expectAnchorError(
      program.methods
        .issueCertificate(
          certificateId,
          certificateHash,
          metadataUri,
          candidateRef,
          new anchor.BN(1770000000),
        )
        .accounts({
          issuerConfig,
          certificateRecord: certificatePda(certificateId),
          authority,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc(),
      "CertificateAlreadyExists",
    );
  });

  it("fails when unauthorized authority issues certificate", async () => {
    const unauthorizedCertificateId = "CERT-2026-UNAUTH";

    await expectAnchorError(
      program.methods
        .issueCertificate(
          unauthorizedCertificateId,
          certificateHash,
          metadataUri,
          candidateRef,
          new anchor.BN(1770000000),
        )
        .accounts({
          issuerConfig,
          certificateRecord: certificatePda(unauthorizedCertificateId),
          authority: unauthorized.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([unauthorized])
        .rpc(),
      "Unauthorized",
    );
  });

  it("revokes certificate successfully", async () => {
    const certificateRecord = certificatePda(certificateId);

    await program.methods
      .revokeCertificate(new anchor.BN(1770005000), "Certificate was voided.")
      .accounts({
        issuerConfig,
        certificateRecord,
        authority,
      })
      .rpc();

    const record =
      await program.account.certificateRecord.fetch(certificateRecord);

    assert.equal(record.revoked, true);
    assert.equal(record.revokedAt?.toNumber(), 1770005000);
    assert.equal(record.revokeReason, "Certificate was voided.");
  });

  it("fails when revoking certificate twice", async () => {
    await expectAnchorError(
      program.methods
        .revokeCertificate(new anchor.BN(1770006000), "Duplicate revoke.")
        .accounts({
          issuerConfig,
          certificateRecord: certificatePda(certificateId),
          authority,
        })
        .rpc(),
      "CertificateAlreadyRevoked",
    );
  });

  it("fails when unauthorized authority revokes certificate", async () => {
    await expectAnchorError(
      program.methods
        .revokeCertificate(new anchor.BN(1770007000), "Unauthorized revoke.")
        .accounts({
          issuerConfig,
          certificateRecord: certificatePda(certificateId),
          authority: unauthorized.publicKey,
        })
        .signers([unauthorized])
        .rpc(),
      "Unauthorized",
    );
  });

  it("updates metadata URI successfully", async () => {
    const certificateRecord = certificatePda(certificateId);

    await program.methods
      .updateMetadataUri(updatedMetadataUri)
      .accounts({
        issuerConfig,
        certificateRecord,
        authority,
      })
      .rpc();

    const record =
      await program.account.certificateRecord.fetch(certificateRecord);

    assert.equal(record.certificateId, certificateId);
    assert.equal(record.certificateHash, certificateHash);
    assert.equal(record.metadataUri, updatedMetadataUri);
  });

  it("fails when unauthorized authority updates metadata URI", async () => {
    await expectAnchorError(
      program.methods
        .updateMetadataUri("https://certchain.app/certificates/forged")
        .accounts({
          issuerConfig,
          certificateRecord: certificatePda(certificateId),
          authority: unauthorized.publicKey,
        })
        .signers([unauthorized])
        .rpc(),
      "Unauthorized",
    );
  });
});
