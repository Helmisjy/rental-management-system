import { Module } from '@nestjs/common';
import { ReferenceRateController } from './reference-rate.controller';
import { ReferenceRateService } from './reference-rate.service';

@Module({
  controllers: [ReferenceRateController],
  providers: [ReferenceRateService],
  exports: [ReferenceRateService],
})
export class ReferenceRateModule {}
