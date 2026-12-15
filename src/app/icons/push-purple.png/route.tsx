import { createColoredSantaHatPngResponse } from "@/lib/pwa-icon";

export const dynamic = "force-static";

export function GET() {
  return createColoredSantaHatPngResponse(192, "purple");
}
