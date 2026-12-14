import { createSantaHatPngResponse } from "@/lib/pwa-icon";

export const dynamic = "force-static";

export function GET() {
  return createSantaHatPngResponse(512);
}
