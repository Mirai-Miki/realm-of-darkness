import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { EffectsModule } from "./effects/effects.module";

@Module({
  imports: [EffectsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
