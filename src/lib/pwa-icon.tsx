import { ImageResponse } from "next/og";

export function createSantaHatPngResponse(pixelSize: number): ImageResponse {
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
            border: `${borderWidth}px solid #2f3336`,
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
              fill="#EF4444"
            />
            <path
              d="M18.2 7.5C21.8 7.5 24.4 9.1 26.2 11.8C24.1 11.4 22.3 12.1 21.1 13.7C19.8 15.4 19.5 17.3 19.8 18.9C17.2 15.8 15.9 11.8 16.7 7.7C17.2 7.6 17.7 7.5 18.2 7.5Z"
              fill="#DC2626"
            />
            <path
              d="M19.2 8.2C22.4 8.2 25.1 10.1 26.1 13.1C24.3 13.2 22.9 14.1 22.1 15.4C21.2 12.9 20.1 10.3 19.2 8.2Z"
              fill="#DC2626"
            />
            <circle cx="25.8" cy="14.2" r="3.1" fill="#FFFFFF" />
            <circle cx="25.2" cy="13.6" r="1.2" fill="#F1F5F9" />
            <rect
              x="4"
              y="19.5"
              width="18.5"
              height="5.2"
              rx="2.6"
              fill="#F8FAFC"
            />
            <rect
              x="4.8"
              y="22.4"
              width="16.9"
              height="2.1"
              rx="1.05"
              fill="#E2E8F0"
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
