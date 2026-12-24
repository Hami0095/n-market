import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { SellersModule } from "./sellers/sellers.module";
import { CatalogModule } from "./catalog/catalog.module";
import { StoresModule } from "./stores/stores.module";
import { InstagramModule } from "./instagram/instagram.module";
import { CategoriesModule } from "./categories/categories.module";
import { SearchModule } from "./search/search.module";
import { CartModule } from "./cart/cart.module";
import { CheckoutModule } from "./checkout/checkout.module";
import { InventoryModule } from "./inventory/inventory.module";
import { OrdersModule } from "./orders/orders.module";
import { FulfilmentModule } from "./fulfilment/fulfilment.module";
import { PaymentsModule } from "./payments/payments.module";
import { LedgerModule } from "./ledger/ledger.module";
import { BillingModule } from "./billing/billing.module";
import { CommissionsModule } from "./commissions/commissions.module";
import { SettlementsModule } from "./settlements/settlements.module";
import { RefundsModule } from "./refunds/refunds.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { CouponsModule } from "./coupons/coupons.module";
import { AdminModule } from "./admin/admin.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { StorefrontModule } from "./storefront/storefront.module";
import { DelegationModule } from "./delegation/delegation.module";
import { AssistanceModule } from "./assistance/assistance.module";
import { OnboardingModule } from "./onboarding/onboarding.module";
import { ContentModule } from "./content/content.module";
import { FollowsModule } from "./follows/follows.module";
import { CreatorsModule } from "./creators/creators.module";

const modules = [
  AuthModule,
  UsersModule,
  SellersModule,
  CatalogModule,
  StoresModule,
  InstagramModule,
  CategoriesModule,
  SearchModule,
  CartModule,
  CheckoutModule,
  InventoryModule,
  OrdersModule,
  FulfilmentModule,
  PaymentsModule,
  LedgerModule,
  BillingModule,
  CommissionsModule,
  SettlementsModule,
  RefundsModule,
  NotificationsModule,
  ReviewsModule,
  CouponsModule,
  AdminModule,
  AnalyticsModule,
  StorefrontModule,
  DelegationModule,
  AssistanceModule,
  OnboardingModule,
  ContentModule,
  FollowsModule,
  CreatorsModule,
];

@Module({ imports: modules, exports: modules })
export class DomainModule {}
