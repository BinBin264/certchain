# CertChain Smart Contract

Anchor/Solana program cho hệ thống CertChain. Program lưu trạng thái phát hành chứng chỉ trên blockchain bằng hash SHA-256 do backend/AI tạo ra.

## Program

- Program name: `cert_registry`
- Network đã deploy: Solana Devnet
- Program ID: `9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf`
- Framework: Anchor `0.32.1`

## Chức Năng On-Chain

1. `initialize_issuer`
   - Tạo `IssuerConfig` PDA cho một tổ chức phát hành.
   - Gắn tổ chức với ví authority.

2. `issue_certificate`
   - Tạo `CertificateRecord` PDA theo issuer + `certificate_id`.
   - Lưu `certificate_hash`, `metadata_uri`, `candidate_ref`, `issued_at`.
   - Chặn phát hành trùng `certificate_id` trong cùng issuer.

3. `revoke_certificate`
   - Đánh dấu chứng chỉ đã bị thu hồi.
   - Lưu `revoked_at` và `revoke_reason`.
   - Không xóa account để vẫn kiểm tra lịch sử được.

4. `update_metadata_uri`
   - Cập nhật link metadata off-chain.
   - Không đổi `certificate_hash`, nên nội dung gốc vẫn được bảo vệ bằng hash.

## Cấu Trúc

```text
certchain_sc/
  Anchor.toml
  Cargo.toml
  package.json
  programs/cert_registry/src/
    lib.rs
    constants.rs
    errors.rs
    instructions/
    state/
  tests/
```

## Yêu Cầu Môi Trường

```bash
solana --version
anchor --version
node --version
yarn --version
```

Khuyến nghị:

- Solana CLI đã cấu hình wallet.
- Anchor CLI tương thích `anchor-lang = 0.32.1`.
- Wallet devnet có SOL để deploy.

## Build

```bash
cd certchain_sc
NO_DNA=1 anchor build
```

Hoặc:

```bash
yarn build
```

## Test Local

```bash
cd certchain_sc
NO_DNA=1 anchor test
```

Hoặc:

```bash
yarn test
```

## Deploy Devnet

```bash
cd certchain_sc
solana config set --url devnet
solana config set --keypair ~/.config/solana/id.json
solana balance -u devnet
NO_DNA=1 anchor build
NO_DNA=1 anchor deploy --provider.cluster devnet --provider.wallet ~/.config/solana/id.json
```

Nếu thiếu SOL devnet:

```bash
solana airdrop 2 -u devnet
```

Nếu faucet bị rate limit, dùng faucet web Solana Devnet rồi kiểm tra lại:

```bash
solana balance -u devnet
```

## Kết Nối Backend

Sau khi deploy, copy IDL và cập nhật Program ID cho backend:

```bash
cp target/idl/cert_registry.json ../certchain_be/src/infrastructures/blockchain/idl/cert_registry.json
```

Các biến môi trường backend cần khớp:

```env
SOLANA_CLUSTER=devnet
SOLANA_RPC_URL=https://api.devnet.solana.com
SOLANA_PROGRAM_ID=9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf
SOLANA_WALLET_KEYPAIR_PATH=/absolute/path/to/wallet.json
```

## Luồng Hệ Thống

```text
Issuer upload certificate
-> AI OCR tạo full-text SHA-256 hash
-> Backend review/finalize certificate
-> Backend gọi issue_certificate lên Solana
-> Public verify bằng certificate_id/hash/upload file
-> Backend đối chiếu DB + on-chain CertificateRecord
```

## Ghi Chú

- `certificate_hash` là SHA-256 hex dài 64 ký tự.
- `certificate_id` dùng trong PDA seed nên giới hạn tối đa 32 bytes.
- Revoke là thao tác một chiều: đã revoke thì không mở lại trong smart contract hiện tại.
