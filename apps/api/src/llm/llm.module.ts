import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createLlmProvider } from './create-llm-provider';
import { LLM_PROVIDER } from './llm-provider';

@Global()
@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [ConfigService],
      // Exécuté au démarrage : une config invalide empêche l'API de démarrer
      useFactory: (config: ConfigService) => createLlmProvider((key) => config.get<string>(key)),
    },
  ],
  exports: [LLM_PROVIDER],
})
export class LlmModule {}
