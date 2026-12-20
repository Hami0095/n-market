import { Module } from "@nestjs/common";
import { HealthModule } from "./common/health/health.module";
import { DomainModule } from "./modules/domain.module";

@Module({ imports: [HealthModule, DomainModule] })
export class AppModule {}
