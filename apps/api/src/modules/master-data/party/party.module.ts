import { Module } from '@nestjs/common';
import { PartyController } from './party.controller';
import { PartyImportService } from './party-import.service';
import { PartyService } from './party.service';

@Module({
  controllers: [PartyController],
  providers: [PartyService, PartyImportService],
  exports: [PartyService],
})
export class PartyModule {}
