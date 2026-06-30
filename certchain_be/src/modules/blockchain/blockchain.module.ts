import { Module } from '@nestjs/common';
import { SolanaModule } from 'src/infrastructures/solana/solana.module';
import { BlockchainController } from './blockchain.controller';

@Module({
  imports: [SolanaModule],
  controllers: [BlockchainController],
})
export class BlockchainModule {}
