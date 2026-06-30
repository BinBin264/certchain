import * as fs from 'fs';
import * as path from 'path';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnchorProvider, BN, Idl, Program, Wallet } from '@coral-xyz/anchor';
import {
  Commitment,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
} from '@solana/web3.js';
import * as nacl from 'tweetnacl';
import { certRegistryIdl } from './idl/cert-registry.idl';
import {
  BlockchainTransactionResult,
  IssueCertificateOnChainInput,
  OnChainCertificateRecord,
  RevokeCertificateOnChainInput,
} from './solana.types';

const ISSUER_CONFIG_SEED = 'issuer_config';
const CERTIFICATE_SEED = 'certificate';
const DEFAULT_DEVNET_RPC = 'https://api.devnet.solana.com';
const DEFAULT_PROGRAM_ID = '9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf';
const LOW_BALANCE_THRESHOLD_SOL = 2;

class KeypairWallet implements Wallet {
  readonly publicKey: PublicKey;
  readonly payer: Keypair;

  constructor(payer: Keypair) {
    this.payer = payer;
    this.publicKey = payer.publicKey;
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (tx instanceof VersionedTransaction) {
      tx.sign([this.payer]);
    } else {
      tx.partialSign(this.payer);
    }
    return tx;
  }

  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    return Promise.all(txs.map((tx) => this.signTransaction(tx)));
  }
}

@Injectable()
export class SolanaAnchorService {
  private readonly logger = new Logger(SolanaAnchorService.name);
  private readOnlyProgram: Program | null = null;
  private writeProgram: Program | null = null;
  private readOnlyProvider: AnchorProvider | null = null;
  private writeProvider: AnchorProvider | null = null;
  private authority: Keypair | null = null;
  private programId: PublicKey | null = null;

  constructor(private readonly config: ConfigService) {}

  async issueCertificate(
    input: IssueCertificateOnChainInput,
  ): Promise<BlockchainTransactionResult> {
    const program = this.getWriteProgram();
    const authority = this.getAuthority();
    const programId = this.getProgramId();
    const issuerConfigAddress = this.getIssuerConfigPda(authority.publicKey);
    const certificateRecordAddress = this.getCertificateRecordPda(
      issuerConfigAddress,
      input.certificateId,
    );

    await this.initializeIssuerIfNeeded(input.issuerName, input.issuerCode);

    const issuedAtSeconds = Math.floor(input.issuedAt.getTime() / 1000);
    const txSignature = await program.methods
      .issueCertificate(
        input.certificateId,
        input.certificateHash,
        input.metadataUri,
        input.candidateRef,
        new BN(issuedAtSeconds),
      )
      .accounts({
        issuerConfig: issuerConfigAddress,
        certificateRecord: certificateRecordAddress,
        authority: authority.publicKey,
        systemProgram: SystemProgram.programId,
      } as any)
      .rpc();

    return {
      network: this.getNetworkLabel(),
      programId: programId.toBase58(),
      issuerWalletAddress: authority.publicKey.toBase58(),
      issuerConfigAddress: issuerConfigAddress.toBase58(),
      certificateRecordAddress: certificateRecordAddress.toBase58(),
      txSignature,
      explorerUrl: this.getExplorerUrl(txSignature),
    };
  }

  async revokeCertificate(
    input: RevokeCertificateOnChainInput,
  ): Promise<BlockchainTransactionResult> {
    const program = this.getWriteProgram();
    const authority = this.getAuthority();
    const programId = this.getProgramId();
    const issuerConfigAddress = this.getIssuerConfigPda(authority.publicKey);
    const certificateRecordAddress = this.getCertificateRecordPda(
      issuerConfigAddress,
      input.certificateId,
    );

    const revokedAtSeconds = Math.floor(input.revokedAt.getTime() / 1000);
    const txSignature = await program.methods
      .revokeCertificate(new BN(revokedAtSeconds), input.reason)
      .accounts({
        issuerConfig: issuerConfigAddress,
        certificateRecord: certificateRecordAddress,
        authority: authority.publicKey,
      } as any)
      .rpc();

    return {
      network: this.getNetworkLabel(),
      programId: programId.toBase58(),
      issuerWalletAddress: authority.publicKey.toBase58(),
      issuerConfigAddress: issuerConfigAddress.toBase58(),
      certificateRecordAddress: certificateRecordAddress.toBase58(),
      txSignature,
      explorerUrl: this.getExplorerUrl(txSignature),
    };
  }

  async fetchCertificateRecord(
    certificateId: string,
    issuerWalletAddress?: string | null,
  ): Promise<OnChainCertificateRecord | null> {
    const program = this.getReadOnlyProgram();
    const authorityAddress = new PublicKey(
      issuerWalletAddress || this.getAuthority().publicKey.toBase58(),
    );
    const issuerConfigAddress = this.getIssuerConfigPda(authorityAddress);
    const certificateRecordAddress = this.getCertificateRecordPda(
      issuerConfigAddress,
      certificateId,
    );

    try {
      const record = await (program.account as any).certificateRecord.fetch(
        certificateRecordAddress,
      );

      return {
        certificateId: record.certificateId,
        certificateHash: record.certificateHash,
        metadataUri: record.metadataUri,
        candidateRef: record.candidateRef,
        issuedAt: new Date(record.issuedAt.toNumber() * 1000),
        revoked: record.revoked,
        revokedAt: record.revokedAt ? new Date(record.revokedAt.toNumber() * 1000) : null,
        revokeReason: record.revokeReason ?? null,
        issuerConfigAddress: issuerConfigAddress.toBase58(),
        certificateRecordAddress: certificateRecordAddress.toBase58(),
      };
    } catch (error) {
      this.logger.warn(`Unable to fetch on-chain certificate ${certificateId}: ${String(error)}`);
      return null;
    }
  }

  getStatus() {
    const programId = this.getConfiguredProgramId();
    const keypairPath = this.config.get<string>('SOLANA_ISSUER_KEYPAIR_PATH');

    return {
      cluster: this.getCluster(),
      rpcUrl: this.getRpcUrl(),
      network: this.getNetworkLabel(),
      programId,
      issuerKeypairPath: keypairPath ?? null,
      isConfigured: Boolean(programId && keypairPath),
      hasLocalIssuerKeypair: Boolean(keypairPath && fs.existsSync(this.expandHome(keypairPath))),
    };
  }

  getIssuerWalletAddress() {
    return this.getAuthority().publicKey.toBase58();
  }

  signMessage(message: string) {
    const signature = nacl.sign.detached(
      Buffer.from(message, 'utf8'),
      this.getAuthority().secretKey,
    );
    return Buffer.from(signature).toString('base64');
  }

  verifyMessageSignature(message: string, signatureBase64: string, publicKeyBase58: string) {
    try {
      return nacl.sign.detached.verify(
        Buffer.from(message, 'utf8'),
        Buffer.from(signatureBase64, 'base64'),
        new PublicKey(publicKeyBase58).toBytes(),
      );
    } catch {
      return false;
    }
  }

  async getDeploymentStatus() {
    const status = this.getStatus();
    const accountInfo = await this.getConnection().getAccountInfo(this.getProgramId());

    return {
      ...status,
      deployed: Boolean(accountInfo?.executable),
      programOwner: accountInfo?.owner.toBase58() ?? null,
      programLamports: accountInfo?.lamports ?? 0,
    };
  }

  async getAdminWalletStatus() {
    const status = this.getStatus();
    const authority = this.getAuthority();
    const connection = this.getConnection();
    const [walletLamports, programInfo] = await Promise.all([
      connection.getBalance(authority.publicKey),
      connection.getAccountInfo(this.getProgramId()),
    ]);
    const walletBalanceSol = walletLamports / 1_000_000_000;

    return {
      ...status,
      issuerWalletAddress: authority.publicKey.toBase58(),
      walletBalanceLamports: walletLamports,
      walletBalanceSol,
      lowBalanceThresholdSol: LOW_BALANCE_THRESHOLD_SOL,
      isLowBalance: walletBalanceSol < LOW_BALANCE_THRESHOLD_SOL,
      deployed: Boolean(programInfo?.executable),
      programLamports: programInfo?.lamports ?? 0,
      walletExplorerUrl: this.getExplorerAddressUrl(authority.publicKey.toBase58()),
      programExplorerUrl: this.getExplorerAddressUrl(this.getProgramId().toBase58()),
    };
  }

  private async initializeIssuerIfNeeded(issuerName: string, issuerCode: string) {
    const program = this.getWriteProgram();
    const authority = this.getAuthority();
    const issuerConfigAddress = this.getIssuerConfigPda(authority.publicKey);
    const accountInfo = await this.getConnection().getAccountInfo(issuerConfigAddress);

    if (accountInfo) return;

    this.logger.log(`Initializing issuer config ${issuerConfigAddress.toBase58()}`);
    await program.methods
      .initializeIssuer(issuerName, issuerCode)
      .accounts({
        issuerConfig: issuerConfigAddress,
        authority: authority.publicKey,
        systemProgram: SystemProgram.programId,
      } as any)
      .rpc();
  }

  private getWriteProgram(): Program {
    if (this.writeProgram) return this.writeProgram;

    const programId = this.getProgramId();
    const idl = {
      ...(certRegistryIdl as unknown as Idl),
      address: programId.toBase58(),
    } as Idl;

    this.writeProgram = new Program(idl, this.getWriteProvider());
    return this.writeProgram;
  }

  private getReadOnlyProgram(): Program {
    if (this.readOnlyProgram) return this.readOnlyProgram;

    const programId = this.getProgramId();
    const idl = {
      ...(certRegistryIdl as unknown as Idl),
      address: programId.toBase58(),
    } as Idl;

    this.readOnlyProgram = new Program(idl, this.getReadOnlyProvider());
    return this.readOnlyProgram;
  }

  private getWriteProvider(): AnchorProvider {
    if (this.writeProvider) return this.writeProvider;

    this.writeProvider = new AnchorProvider(
      this.getConnection(),
      new KeypairWallet(this.getAuthority()),
      {
        commitment: this.getCommitment(),
        preflightCommitment: this.getCommitment(),
      },
    );

    return this.writeProvider;
  }

  private getReadOnlyProvider(): AnchorProvider {
    if (this.readOnlyProvider) return this.readOnlyProvider;

    this.readOnlyProvider = new AnchorProvider(
      this.getConnection(),
      new KeypairWallet(Keypair.generate()),
      {
        commitment: this.getCommitment(),
        preflightCommitment: this.getCommitment(),
      },
    );

    return this.readOnlyProvider;
  }

  private getConnection(): Connection {
    return new Connection(this.getRpcUrl(), this.getCommitment());
  }

  private getAuthority(): Keypair {
    if (this.authority) return this.authority;

    const keypairPath = this.config.get<string>('SOLANA_ISSUER_KEYPAIR_PATH');
    if (!keypairPath) {
      throw new ServiceUnavailableException(
        'Solana issuer keypair is not configured. Set SOLANA_ISSUER_KEYPAIR_PATH in .env.',
      );
    }

    const resolvedPath = this.expandHome(keypairPath);
    if (!fs.existsSync(resolvedPath)) {
      throw new ServiceUnavailableException(
        `Solana issuer keypair file not found: ${resolvedPath}`,
      );
    }

    const secretKey = JSON.parse(fs.readFileSync(resolvedPath, 'utf8')) as number[];
    this.authority = Keypair.fromSecretKey(Uint8Array.from(secretKey));
    return this.authority;
  }

  private getProgramId(): PublicKey {
    if (this.programId) return this.programId;

    this.programId = new PublicKey(this.getConfiguredProgramId());
    return this.programId;
  }

  private getConfiguredProgramId() {
    return this.config.get<string>('SOLANA_PROGRAM_ID') ?? DEFAULT_PROGRAM_ID;
  }

  private getIssuerConfigPda(authority: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(ISSUER_CONFIG_SEED), authority.toBuffer()],
      this.getProgramId(),
    )[0];
  }

  private getCertificateRecordPda(issuerConfigAddress: PublicKey, certificateId: string) {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(CERTIFICATE_SEED), issuerConfigAddress.toBuffer(), Buffer.from(certificateId)],
      this.getProgramId(),
    )[0];
  }

  private getRpcUrl() {
    return this.config.get<string>('SOLANA_RPC_URL') ?? DEFAULT_DEVNET_RPC;
  }

  private getCluster() {
    return this.config.get<string>('SOLANA_CLUSTER') ?? 'devnet';
  }

  private getCommitment(): Commitment {
    return (this.config.get<string>('SOLANA_COMMITMENT') as Commitment) ?? 'confirmed';
  }

  private getNetworkLabel() {
    const cluster = this.getCluster();
    if (cluster === 'devnet') return 'Solana Devnet';
    if (cluster === 'testnet') return 'Solana Testnet';
    if (cluster === 'mainnet-beta') return 'Solana Mainnet';
    return `Solana ${cluster}`;
  }

  private getExplorerUrl(signature: string) {
    const cluster = this.getCluster();
    const suffix = cluster === 'mainnet-beta' ? '' : `?cluster=${cluster}`;
    return `https://explorer.solana.com/tx/${signature}${suffix}`;
  }

  private getExplorerAddressUrl(address: string) {
    const cluster = this.getCluster();
    const suffix = cluster === 'mainnet-beta' ? '' : `?cluster=${cluster}`;
    return `https://explorer.solana.com/address/${address}${suffix}`;
  }

  private expandHome(inputPath: string) {
    if (inputPath === '~') return process.env.HOME ?? inputPath;
    if (inputPath.startsWith('~/')) {
      return path.join(process.env.HOME ?? '', inputPath.slice(2));
    }
    return inputPath;
  }
}
