import { Module } from '@nestjs/common';
import { EquipmentModule } from '../master-data/equipment/equipment.module';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [EquipmentModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
