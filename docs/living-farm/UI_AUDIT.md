# Living Farm UI audit — pages still carrying old styling (2026-12-03)

Made by a script that starts at every route in `src/App.tsx`, follows the page's own components (not `components/ui` or layout), and counts old-style markup. It reads code, not screens, so a high score means "look here first", not a verdict.

Counted: old `Card`/`Badge` imports, heavy shadows, gradients/blur, hard-coded palette colours, framer-motion imports, text under 13 px (`text-xs`, `text-[1Npx]`), sideways scroll rows, emoji in code, English words typed directly in the markup.

| Score | Page | Route | Files | Card/Badge | Raw colour | Motion | Small text | Side scroll | Emoji | English in markup | Heaviest file |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 68 | AIChat | ai-chat, chat | 31 | 18 | 7 | 17 | 26 | 0 | 0 | 7 | components/chat/DataAuditCards.tsx |
| 37 | Schedule | schedule | 34 | 6 | 4 | 8 | 18 | 1 | 0 | 3 | components/schedule/VideoCard.tsx |
| 28 | AICommunityPage | community | 17 | 0 | 0 | 13 | 10 | 0 | 5 | 0 | components/community/PostCard.tsx |
| 19 | LandDetails | lands/:id | 10 | 2 | 0 | 2 | 14 | 1 | 0 | 0 | components/farm-intelligence/RiskEpisodeChips.tsx |
| 18 | NDVIAnalysis | lands/:id/ndvi, ndvi | 16 | 9 | 0 | 5 | 4 | 0 | 0 | 0 | components/land/sky/NeighbourCard.tsx |
| 17 | SoilHealthReport | lands/:id/soil | 8 | 1 | 0 | 5 | 11 | 0 | 0 | 0 | components/soil/SoilFetchPanel.tsx |
| 15 | AddLand | lands/add | 17 | 6 | 1 | 2 | 6 | 0 | 0 | 0 | components/land/ReviewCard.tsx |
| 14 | Market | market | 10 | 8 | 0 | 0 | 3 | 2 | 1 | 25 | components/marketplace/ProductGrid.tsx |
| 13 | Weather | weather | 6 | 5 | 0 | 4 | 3 | 1 | 0 | 1 | components/weather/LandAgronomyPanel.tsx |
| 12 | AIScheduleDashboard | ai-dashboard | 3 | 5 | 0 | 0 | 7 | 0 | 0 | 29 | pages/AIScheduleDashboard.tsx |
| 8 | Profile | profile | 6 | 3 | 0 | 0 | 5 | 0 | 0 | 0 | components/subscription/SubscriptionCard.tsx |
| 6 | ProactiveAlerts | proactive-alerts | 5 | 1 | 0 | 0 | 5 | 0 | 0 | 1 | components/land/AnchorClarificationCard.tsx |
| 6 | SubscriptionPage | subscription | 5 | 2 | 0 | 0 | 4 | 0 | 0 | 0 | components/subscription/PlanBadge.tsx |
| 6 | VideoReels | videos/legacy | 2 | 1 | 4 | 1 | 0 | 0 | 0 | 0 | pages/VideoReels.tsx |
| 5 | EditLand | lands/:id/edit | 6 | 3 | 0 | 0 | 2 | 0 | 0 | 0 | components/land/AreaDisplay.tsx |
| 3 | ReelsPage | videos, reels | 3 | 1 | 0 | 2 | 0 | 0 | 0 | 0 | pages/ReelsPage.tsx |
| 2 | Advisory | advisory | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | pages/Advisory.tsx |
| 2 | EnvDiagnostics | diagnostics/environment | 1 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | pages/EnvDiagnostics.tsx |
| 1 | AllFeatures | all | 4 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | components/home/FarmServicesHomeBlock.tsx |
| 1 | CropGrowthTracking | crop-growth, growth-tracking | 8 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | components/crop-growth/CropStage3D.tsx |
| 1 | FieldHome | home, home | 2 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | components/home/FarmServicesHomeBlock.tsx |
| 1 | LandCore | land | 2 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | components/soil/SoilVerdictCard.tsx |
| 1 | MyServiceRequests | services-near-me/requests | 3 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | pages/services/MyServiceRequests.tsx |
| 1 | NotificationSettingsPage | notifications/settings | 4 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | components/profile/InnerPageHeader.tsx |
| 1 | NurseryStorePage | services-near-me/nursery/:accountId | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | pages/services/ServiceProviders.tsx |
| 1 | ProfileEdit | profile/edit | 4 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | components/profile/InnerPageHeader.tsx |
| 1 | Schemes | schemes | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | pages/Schemes.tsx |
| 1 | ServiceProviders | services-near-me/:family | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | pages/services/ServiceProviders.tsx |
| 1 | SplashScreen | / | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | pages/SplashScreen.tsx |
| 1 | WorkspaceProfile | profile, profile | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | pages/identity/WorkspaceProfile.tsx |
| 0 | InstallPWA | /install | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |

Pages with score 0: Activate, Analytics, AskForWork, AuthScreen, ChooseRoles, DayView, ForgotPin, LandManagement, LanguageSelection, MobileAuth, NotFound, PermissionOnboarding, PinAuth, ProviderBusiness, ProviderDaysOff, ProviderEquipment, ProviderHours, ProviderNursery, ProviderProfileForm, ProviderRequests, ProviderServiceForm, ProviderServices, ServicesNearMe, SetPin.
