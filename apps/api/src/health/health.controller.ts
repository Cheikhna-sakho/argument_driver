import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@app/shared';
import { DatabaseService } from '../database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get()
  async check(): Promise<HealthResponse> {
    try {
      await this.databaseService.$queryRaw`SELECT 1`;
      return { status: 'ok', db: 'ok' };
    } catch {
      return { status: 'ok', db: 'down' };
    }
  }
}
