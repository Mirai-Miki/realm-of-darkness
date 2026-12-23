import { Module } from "@nestjs/common";
import { EffectsController } from "./effects.controller";
import { EffectsService } from "./effects.service";

/**
 * NestJS module bundling effect catalog, sheet resolution, and homebrew CRUD endpoints.
 */
@Module({
  controllers: [EffectsController],
  providers: [EffectsService],
  exports: [EffectsService],
})
export class EffectsModule {}
