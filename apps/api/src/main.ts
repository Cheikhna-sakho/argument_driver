import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { ENV_DEFAULTS } from './common/constants/env.const';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.enableCors({ origin: config.get('WEB_ORIGIN', ENV_DEFAULTS.WEB_ORIGIN) });

  const port = config.get<number>('API_PORT', ENV_DEFAULTS.API_PORT);
  await app.listen(port);
  console.log(`API ready on http://localhost:${port}`);
}
bootstrap();
