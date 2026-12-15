import { ImageResponse } from "next/og";

export type PushIconVariant = "red" | "gold" | "blue" | "purple";

interface VariantPalette {
  borderColor: string;
  primaryFill: string;
  shadowFill: string;
  pomFill: string;
  pomHighlight: string;
  brimTop: string;
  brimBottom: string;
}

const VARIANT_PALETTES: Record<PushIconVariant, VariantPalette> = {
  red: {
    borderColor: "#2f3336",
    primaryFill: "#EF4444",
    shadowFill: "#DC2626",
    pomFill: "#FFFFFF",
    pomHighlight: "#F1F5F9",
    brimTop: "#F8FAFC",
    brimBottom: "#E2E8F0",
  },
  gold: {
    borderColor: "#785f0c",
    primaryFill: "#F5C518",
    shadowFill: "#CA8A04",
    pomFill: "#FEFCE8",
    pomHighlight: "#FEF08A",
    brimTop: "#FFFBEB",
    brimBottom: "#FDE68A",
  },
  blue: {
    borderColor: "#14537a",
    primaryFill: "#1D9BF0",
    shadowFill: "#0284C7",
    pomFill: "#F0F9FF",
    pomHighlight: "#BAE6FD",
    brimTop: "#F8FAFC",
    brimBottom: "#E0F2FE",
  },
  purple: {
    borderColor: "#4c227a",
    primaryFill: "#A855F7",
    shadowFill: "#7E22CE",
    pomFill: "#34D399",
    pomHighlight: "#A7F3D0",
    brimTop: "#F8FAFC",
    brimBottom: "#DDD6FE",
  },
};

export function createColoredSantaHatPngResponse(
  pixelSize: number,
  variant: PushIconVariant = "red"
): ImageResponse {
  const palette = VARIANT_PALETTES[variant];
  const circleSize = Math.round(pixelSize * 0.74);
  const svgSize = Math.round(pixelSize * 0.48);
  const borderWidth = Math.max(1, Math.round(pixelSize * 0.015));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#000000",
        }}
      >
        <div
          style={{
            width: circleSize,
            height: circleSize,
            borderRadius: "50%",
            backgroundColor: "#16181c",
            border: `${borderWidth}px solid ${palette.borderColor}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width={svgSize}
            height={svgSize}
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M5.5 20.5C6.2 12.8 11.4 7.5 18.2 7.5C21.8 7.5 24.4 9.1 26.2 11.8C24.1 11.4 22.3 12.1 21.1 13.7C19.2 16.2 19.6 18.8 20.3 20.5H5.5Z"
              fill={palette.primaryFill}
            />
            <path
              d="M18.2 7.5C21.8 7.5 24.4 9.1 26.2 11.8C24.1 11.4 22.3 12.1 21.1 13.7C19.8 15.4 19.5 17.3 19.8 18.9C17.2 15.8 15.9 11.8 16.7 7.7C17.2 7.6 17.7 7.5 18.2 7.5Z"
              fill={palette.shadowFill}
            />
            <path
              d="M19.2 8.2C22.4 8.2 25.1 10.1 26.1 13.1C24.3 13.2 22.9 14.1 22.1 15.4C21.2 12.9 20.1 10.3 19.2 8.2Z"
              fill={palette.shadowFill}
            />
            <circle cx="25.8" cy="14.2" r="3.1" fill={palette.pomFill} />
            <circle cx="25.2" cy="13.6" r="1.2" fill={palette.pomHighlight} />
            <rect
              x="4"
              y="19.5"
              width="18.5"
              height="5.2"
              rx="2.6"
              fill={palette.brimTop}
            />
            <rect
              x="4.8"
              y="22.4"
              width="16.9"
              height="2.1"
              rx="1.05"
              fill={palette.brimBottom}
            />
          </svg>
        </div>
      </div>
    ),
    {
      width: pixelSize,
      height: pixelSize,
    }
  );
}

export function createSantaHatPngResponse(pixelSize: number): ImageResponse {
  return createColoredSantaHatPngResponse(pixelSize, "red");
}

export function createMonochromeSantaHatBadgeResponse(
  pixelSize = 96
): ImageResponse {
  const svgSize = Math.round(pixelSize * 0.78);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "transparent",
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5.5 19.2C6.4 11.7 11.5 6.8 18.2 6.8C21.8 6.8 24.4 8.4 26.2 11.1C24.1 10.7 22.3 11.4 21.1 13C19.5 15.1 19.7 17.5 20.2 19.2H5.5Z"
            fill="#FFFFFF"
          />
          <circle cx="25.8" cy="13.8" r="3.2" fill="#FFFFFF" />
          <rect x="3.8" y="20.4" width="18.8" height="5.2" rx="2.6" fill="#FFFFFF" />
        </svg>
      </div>
    ),
    {
      width: pixelSize,
      height: pixelSize,
    }
  );
}
