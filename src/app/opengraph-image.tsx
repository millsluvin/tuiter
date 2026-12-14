import { ImageResponse } from "next/og";

export const alt = "Tuiter · Comunidad de Discord";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

function SantaHatSvg({ size: svgSize }: { size: number }) {
  return (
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
      <rect x="4" y="19.5" width="18.5" height="5.2" rx="2.6" fill="#F8FAFC" />
      <rect
        x="4.8"
        y="22.4"
        width="16.9"
        height="2.1"
        rx="1.05"
        fill="#E2E8F0"
      />
    </svg>
  );
}

export default function OpenGraphImage() {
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
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Resplandor azul superior derecho */}
        <div
          style={{
            position: "absolute",
            top: -140,
            right: -100,
            width: 520,
            height: 520,
            borderRadius: 9999,
            display: "flex",
            backgroundImage:
              "radial-gradient(circle, rgba(29, 155, 240, 0.28) 0%, rgba(29, 155, 240, 0) 70%)",
          }}
        />

        {/* Resplandor rojo navideño inferior izquierdo */}
        <div
          style={{
            position: "absolute",
            bottom: -160,
            left: -120,
            width: 520,
            height: 520,
            borderRadius: 9999,
            display: "flex",
            backgroundImage:
              "radial-gradient(circle, rgba(239, 68, 68, 0.24) 0%, rgba(239, 68, 68, 0) 70%)",
          }}
        />

        {/* Tarjeta central */}
        <div
          style={{
            width: 1060,
            height: 500,
            borderRadius: 36,
            backgroundColor: "#0a0c10",
            border: "1px solid #2f3336",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "48px 64px",
            position: "relative",
          }}
        >
          {/* Marca: icono gorro de Navidad + Tuiter */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 32,
            }}
          >
            <div
              style={{
                width: 132,
                height: 132,
                borderRadius: 9999,
                backgroundColor: "#16181c",
                border: "2px solid #2f3336",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SantaHatSvg size={90} />
            </div>

            <div
              style={{
                display: "flex",
                fontSize: 112,
                fontWeight: 700,
                color: "#e7e9ea",
                letterSpacing: "-0.04em",
                lineHeight: 1,
              }}
            >
              Tuiter
            </div>
          </div>

          {/* Subtítulo */}
          <div
            style={{
              marginTop: 28,
              display: "flex",
              fontSize: 30,
              color: "#8b98a5",
              textAlign: "center",
            }}
          >
            Microblogging y chat en tiempo real para amigos en Discord
          </div>

          {/* Píldoras inferiores */}
          <div
            style={{
              marginTop: 42,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                backgroundColor: "#16181c",
                border: "1px solid #2f3336",
                borderRadius: 9999,
                padding: "12px 24px",
                fontSize: 22,
                color: "#e7e9ea",
              }}
            >
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 9999,
                  backgroundColor: "#1d9bf0",
                  display: "flex",
                }}
              />
              <span>Feed en vivo</span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                backgroundColor: "#16181c",
                border: "1px solid #2f3336",
                borderRadius: 9999,
                padding: "12px 24px",
                fontSize: 22,
                color: "#e7e9ea",
              }}
            >
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 9999,
                  backgroundColor: "#34d399",
                  display: "flex",
                }}
              />
              <span>Chat en tiempo real</span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                backgroundColor: "#16181c",
                border: "1px solid #2f3336",
                borderRadius: 9999,
                padding: "12px 24px",
                fontSize: 22,
                color: "#e7e9ea",
              }}
            >
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 9999,
                  backgroundColor: "#fbbf24",
                  display: "flex",
                }}
              />
              <span>Salseo y confesiones</span>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
