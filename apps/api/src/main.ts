import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.enableCors({ origin: config.get('WEB_ORIGIN', 'http://localhost:3000') });

  const port = config.get<number>('API_PORT', 3001);
  await app.listen(port);
  console.log(`API prête sur http://localhost:${port}`);
}
bootstrap();
