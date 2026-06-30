import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SolanaAnchorService } from 'src/infrastructures/solana/solana-anchor.service';

@ApiTags('blockchain')
@Controller('blockchain')
export class BlockchainController {
  constructor(private readonly solana: SolanaAnchorService) {}

  @Get('status')
  @ApiOkResponse({ description: 'Current Solana devnet integration status.' })
  getStatus() {
    return this.solana.getDeploymentStatus();
  }
}
