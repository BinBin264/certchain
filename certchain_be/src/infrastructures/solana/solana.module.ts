import { Module } from '@nestjs/common';

import { SolanaAnchorService } from 'src/infrastructures/solana/solana-anchor.service';

@Module({
  providers: [SolanaAnchorService],
  exports: [SolanaAnchorService],
})
export class SolanaModule {}
