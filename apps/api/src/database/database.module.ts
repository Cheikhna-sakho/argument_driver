import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.service';

// Global: injectable everywhere without importing the module again.
@Global()
@Module({
  providers: [DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}
