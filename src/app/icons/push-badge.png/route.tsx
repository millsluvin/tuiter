import { createMonochromeSantaHatBadgeResponse } from "@/lib/pwa-icon";

export const dynamic = "force-static";

export function GET() {
  return createMonochromeSantaHatBadgeResponse(96);
}
