import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    // Un seul .env, à la racine du monorepo
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../../.env' }),
  ],
  controllers: [HealthController],
})
export class AppModule {}
