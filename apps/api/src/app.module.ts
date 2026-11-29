import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConversationsModule } from './conversations/conversations.module';
import { DatabaseModule } from './database/database.module';
import { EvalsModule } from './evals/evals.module';
import { HealthModule } from './health/health.module';
import { LlmModule } from './llm/llm.module';
import { ModulesModule } from './modules/modules.module';

@Module({
  imports: [
    // A single .env, at the monorepo root.
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../../.env' }),
    DatabaseModule,
    LlmModule,
    HealthModule,
    ModulesModule,
    EvalsModule,
    ConversationsModule,
  ],
})
export class AppModule {}
