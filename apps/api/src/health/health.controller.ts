import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@app/shared';

@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
