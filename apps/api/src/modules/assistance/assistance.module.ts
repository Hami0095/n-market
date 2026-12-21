import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AssistanceController } from "./assistance.controller";
import { AssistanceService } from "./assistance.service";

@Module({
  imports: [AuthModule],
  controllers: [AssistanceController],
  providers: [AssistanceService],
  exports: [AssistanceService],
})
export class AssistanceModule {}
