import React from 'react';

// Cambiar entre 'pan-only' y 'pan-and-elements' para comparar ambas versiones
export const APP_BG_ANIMATION_MODE: 'pan-only' | 'pan-and-elements' = 'pan-and-elements';

interface StadiumBackgroundProps {
  /** 'landing' = fondo fijo para pantalla de acceso/login; 'app' = fondo persistente animado tras las tarjetas */
  variant?: 'landing' | 'app';
  /** Fuerza el tratamiento oscuro en pantallas siempre oscuras (ej. AuthLanding) */
  forceDark?: boolean;
}

// Coordenadas proporcionales exactas (%) sobre la imagen base 1024x571
const FLOODLIGHT_TOWERS: ReadonlyArray<{
  left: string;
  top: string;
  width: string;
  height: string;
  dur: string;
  delay: string;
}> = [
    { left: '6.11%', top: '9.16%', width: '19%', height: '32%', dur: '3.9s', delay: '0s' },
    { left: '32.76%', top: '21.40%', width: '15%', height: '25%', dur: '4.8s', delay: '-1.6s' },
    { left: '93.76%', top: '11.03%', width: '19%', height: '32%', dur: '4.3s', delay: '-2.9s' },
  ];

// 7 destellos diminutos (2px-3px) repartidos estrictamente en la zona de gradas
const CROWD_FLASHES: ReadonlyArray<{
  left: string;
  top: string;
  size: number;
  dur: string;
  delay: string;
}> = [
    { left: '9.5%', top: '53.5%', size: 2, dur: '10.2s', delay: '-1.4s' },
    { left: '19.0%', top: '58.0%', size: 3, dur: '13.4s', delay: '-6.1s' },
    { left: '34.5%', top: '54.0%', size: 2, dur: '9.6s', delay: '-3.8s' },
    { left: '46.5%', top: '51.5%', size: 2, dur: '12.1s', delay: '-8.2s' },
    { left: '58.5%', top: '55.5%', size: 3, dur: '11.0s', delay: '-2.3s' },
    { left: '74.5%', top: '52.0%', size: 2, dur: '14.2s', delay: '-9.7s' },
    { left: '87.5%', top: '56.5%', size: 3, dur: '10.6s', delay: '-5.0s' },
  ];

/**
 * 3-frame pixel-art SVG sprite for the bottom-left corner flag waving gently in the breeze.
 * Positioned in exact 1024x571 image percentages so it stays locked to the corner flagpole.
 */
const CornerFlagSprite: React.FC = () => (
  <div
    className="absolute overflow-hidden"
    style={{
      left: '3.65%',
      top: '69.3%',
      width: '2.45%',
      height: '9.8%',
    }}
  >
    <div className="stadium-flag-strip flex w-[300%] h-full">
      {/* Frame 1: reposo / brisa suave */}
      <svg
        viewBox="0 0 12 24"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="w-1/3 h-full shrink-0 block"
      >
        {/* Contorno oscuro de la bandera */}
        <rect x="9" y="1" width="2" height="17" fill="#0B1912" />
        <rect x="7" y="3" width="2" height="14" fill="#0B1912" />
        <rect x="5" y="6" width="2" height="13" fill="#0B1912" />
        <rect x="3" y="10" width="2" height="10" fill="#0B1912" />
        <rect x="2" y="14" width="2" height="7" fill="#0B1912" />
        {/* Tela verde estadio */}
        <rect x="9" y="2" width="2" height="14" fill="#2A5B3E" />
        <rect x="7" y="4" width="2" height="12" fill="#234D34" />
        <rect x="5" y="8" width="2" height="10" fill="#1D412C" />
        <rect x="3" y="13" width="2" height="6" fill="#2A5B3E" />
        <rect x="8" y="5" width="1" height="6" fill="#3B7853" />
      </svg>

      {/* Frame 2: ondeo intermedio hacia la izquierda */}
      <svg
        viewBox="0 0 12 24"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="w-1/3 h-full shrink-0 block"
      >
        <rect x="9" y="1" width="2" height="16" fill="#0B1912" />
        <rect x="7" y="2" width="2" height="14" fill="#0B1912" />
        <rect x="4" y="5" width="3" height="13" fill="#0B1912" />
        <rect x="2" y="9" width="3" height="10" fill="#0B1912" />
        <rect x="1" y="12" width="2" height="7" fill="#0B1912" />
        <rect x="9" y="2" width="2" height="13" fill="#2A5B3E" />
        <rect x="7" y="3" width="2" height="12" fill="#2F6645" />
        <rect x="4" y="7" width="3" height="10" fill="#214A32" />
        <rect x="2" y="11" width="2" height="7" fill="#2B5E40" />
        <rect x="6" y="6" width="2" height="5" fill="#41825A" />
      </svg>

      {/* Frame 3: rizo de brisa en la punta */}
      <svg
        viewBox="0 0 12 24"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="w-1/3 h-full shrink-0 block"
      >
        <rect x="9" y="1" width="2" height="16" fill="#0B1912" />
        <rect x="6" y="2" width="3" height="14" fill="#0B1912" />
        <rect x="3" y="6" width="4" height="12" fill="#0B1912" />
        <rect x="1" y="9" width="3" height="9" fill="#0B1912" />
        <rect x="0" y="11" width="2" height="6" fill="#0B1912" />
        <rect x="9" y="2" width="2" height="13" fill="#2A5B3E" />
        <rect x="6" y="3" width="3" height="12" fill="#265438" />
        <rect x="3" y="7" width="3" height="9" fill="#2F6645" />
        <rect x="1" y="10" width="2" height="6" fill="#3B7853" />
        <rect x="4" y="8" width="2" height="4" fill="#498E63" />
      </svg>
    </div>
  </div>
);

/**
 * Persistent subtle night-stadium pixel-art background layer.
 * Mounted once outside tab views so horizontal pan and pixel-art micro-animations
 * never unmount or restart when navigating across app tabs.
 */
export const StadiumBackground: React.FC<StadiumBackgroundProps> = React.memo(
  ({ variant = 'app', forceDark = false }) => {
    const isLanding = variant === 'landing';
    const enablePan = !isLanding;
    const enableElements = !isLanding && APP_BG_ANIMATION_MODE === 'pan-and-elements';

    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
      >
        {/* Panning stage: scales 1.08 and drifts smoothly from -2.5% to +2.5% over 75s */}
        <div className={enablePan ? 'absolute inset-0 stadium-pan-layer' : 'absolute inset-0'}>
          {/* Exact 1024:571 cover frame so image + proportional % overlays NEVER misalign */}
          <div className="stadium-cover-frame">
            <picture className="block w-full h-full">
              <source srcSet="/brand/stadium-bg.webp" type="image/webp" />
              <img
                src="/brand/stadium-bg.jpg"
                alt=""
                decoding="async"
                fetchPriority={isLanding ? 'high' : 'low'}
                className={`block w-full h-full object-cover object-center transition-all duration-300 ${isLanding
                  ? forceDark
                    ? 'brightness-[1.08] saturate-[1.06]'
                    : 'brightness-[1.32] contrast-[0.95] saturate-[1.12] dark:saturate-[1.06] dark:brightness-[1.08] dark:contrast-100'
                  : 'brightness-[1.42] contrast-[1.06] saturate-[1.30] dark:saturate-[1.05] dark:brightness-[1.06] dark:contrast-100'
                  }`}
              />
            </picture>

            {/* Micro-animaciones pixel art en pasos discretos ('pan-and-elements') */}
            {enableElements && (
              <div className="absolute inset-0 opacity-55 dark:opacity-100 transition-opacity duration-300">
                {/* 1. 3 torres de focos con pulso discreto de halo en 3 pasos */}
                {FLOODLIGHT_TOWERS.map((tower, idx) => (
                  <div
                    key={`tower-${idx}`}
                    className="stadium-floodlight-glow absolute rounded-full"
                    style={
                      {
                        left: tower.left,
                        top: tower.top,
                        width: tower.width,
                        height: tower.height,
                        background:
                          'radial-gradient(circle, rgba(220, 252, 231, 0.34) 0%, rgba(134, 239, 172, 0.14) 38%, transparent 72%)',
                        '--pulse-dur': tower.dur,
                        '--pulse-delay': tower.delay,
                      } as React.CSSProperties
                    }
                  />
                ))}

                {/* 2. Destellos puntuales en las gradas (estilo flash de cámara lejano) */}
                {CROWD_FLASHES.map((flash, idx) => (
                  <span
                    key={`flash-${idx}`}
                    className="stadium-crowd-flash absolute bg-[#ECFEFF] shadow-[0_0_6px_1px_rgba(220,252,231,0.9)]"
                    style={
                      {
                        left: flash.left,
                        top: flash.top,
                        width: `${flash.size}px`,
                        height: `${flash.size}px`,
                        '--flash-dur': flash.dur,
                        '--flash-delay': flash.delay,
                      } as React.CSSProperties
                    }
                  />
                ))}

                {/* 3. Banderín de córner pixel art (3 fotogramas discretos de brisa) */}
                <CornerFlagSprite />
              </div>
            )}
          </div>
        </div>

        {/* Velos de legibilidad y gradación tonal por variante y tema */}
        {isLanding ? (
          forceDark ? (
            <>
              {/* Modo Oscuro Login: más denso detrás del texto izquierdo (~0.76) y más abierto hacia centro/derecha (~0.56 -> visibilidad ~0.38) */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(95deg, rgba(11, 20, 15, 0.78) 0%, rgba(11, 20, 15, 0.64) 48%, rgba(11, 20, 15, 0.56) 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 75% 70% at 72% 46%, rgba(34, 84, 54, 0.08) 0%, rgba(11, 20, 15, 0.42) 100%)',
                }}
              />
            </>
          ) : (
            <>
              {/* Modo Claro Login: velo piedra-verdoso (0.84) */}
              <div
                className="absolute inset-0 dark:hidden"
                style={{ backgroundColor: 'rgba(243, 245, 242, 0.84)' }}
              />
              {/* Modo Oscuro Login */}
              <div
                className="absolute inset-0 hidden dark:block"
                style={{
                  background:
                    'linear-gradient(95deg, rgba(11, 20, 15, 0.78) 0%, rgba(11, 20, 15, 0.64) 48%, rgba(11, 20, 15, 0.56) 100%)',
                }}
              />
              <div
                className="absolute inset-0 hidden dark:block"
                style={{
                  background:
                    'radial-gradient(ellipse 75% 70% at 72% 46%, rgba(34, 84, 54, 0.08) 0%, rgba(11, 20, 15, 0.42) 100%)',
                }}
              />
            </>
          )
        ) : (
          <>
            {/* Interior App — Modo Claro: velo menta-salvia ligero para conservar definición y color verde sin neblina blanquecina */}
            <div
              className="absolute inset-0 dark:hidden"
              style={{
                background:
                  'linear-gradient(180deg, rgba(232, 242, 235, 0.42) 0%, rgba(232, 242, 235, 0.32) 50%, rgba(232, 242, 235, 0.40) 100%)',
              }}
            />
            {/* Interior App — Modo Oscuro: velo verde oscuro (0.72 -> visibilidad efectiva ~0.26-0.28) */}
            <div
              className="absolute inset-0 hidden dark:block"
              style={{
                background:
                  'linear-gradient(180deg, rgba(11, 20, 15, 0.74) 0%, rgba(11, 20, 15, 0.70) 50%, rgba(11, 20, 15, 0.76) 100%)',
              }}
            />
          </>
        )}
      </div>
    );
  }
);

StadiumBackground.displayName = 'StadiumBackground';
