import React, { useState } from 'react';
import { LogIn, Play } from 'lucide-react';
import { ClubCrest } from '../components/ClubCrest';

interface AuthLandingProps {
  onGoogleLogin: () => Promise<void>;
  onStartDemo: (managerName: string) => void;
  authLoading: boolean;
  authError: string | null;
}

export const AuthLanding: React.FC<AuthLandingProps> = ({
  onGoogleLogin,
  onStartDemo,
  authLoading,
  authError,
}) => {
  const [managerName, setManagerName] = useState('Míster Rubén');

  return (
    <div className="min-h-screen bg-[#0D1A14] text-white flex flex-col justify-between">
      {/* Main Split Stage */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left Title & Auth CTAs (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Custom inline SVG retro-modern club crest & lockup */}
          <div className="flex items-center gap-3.5">
            <ClubCrest primaryColor="#15803D" secondaryColor="#FDE047" shortName="GOL" size={48} />
            <div>
              <div className="font-display text-3xl font-extrabold tracking-wide leading-none text-white">
                GOLCLUB
              </div>
              <div className="text-xs font-mono text-[#86EFAC] tracking-wider">
                SOCIAL FOOTBALL MANAGER
              </div>
            </div>
          </div>

          <h1 className="font-display text-5xl sm:text-6xl font-extrabold leading-[0.98] text-white text-balance">
            Gestiona tu club y compite cada día contra tus amigos.
          </h1>

          <p className="text-base text-[#B8C9BF] max-w-xl leading-relaxed">
            Crea ligas privadas de 10 a 20 equipos con relleno automático de Bots IA, entrena en 5 minijuegos arcade diarios para subir tus estadísticas, ficha por puja ciega y vive los partidos 2D en tiempo real.
          </p>

          {authError && (
            <div className="p-3.5 bg-[#7F1D1D]/50 border border-[#EF4444]/40 rounded-lg text-sm text-[#FECACA] max-w-md">
              {authError}
            </div>
          )}

          {/* Primary Actions */}
          <div className="pt-2 space-y-4 max-w-md">
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                data-start="true"
                onClick={() => onStartDemo(managerName.trim() || 'Míster')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Entrar en Liga Demo
              </button>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => void onGoogleLogin()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-white hover:bg-[#F1F5F2] text-[#14201A] text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Conectando...' : 'Entrar con Google'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <label htmlFor="demo-manager-name" className="text-xs text-[#9BB0A4] whitespace-nowrap">
                Tu nombre de mánager:
              </label>
              <input
                id="demo-manager-name"
                type="text"
                maxLength={28}
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                className="flex-1 px-3 py-1.5 text-sm bg-[#14251D] border border-[#284235] rounded-lg text-white focus:outline-none focus:border-[#86EFAC]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#1E3328] flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#8DA497]">
            <span>14 jugadores iniciales (40-65 OVR)</span>
            <span aria-hidden="true">·</span>
            <span>5 minijuegos en Canvas 60 FPS</span>
            <span aria-hidden="true">·</span>
            <span>Partidos 2D sincronizados</span>
          </div>
        </div>

        {/* Right Pitch Preview Card (5 cols) */}
        <div className="lg:col-span-5">
          <div className="bg-[#13241C] border border-[#253E31] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs font-mono text-[#86EFAC]">
              <span>BUCLE DIARIO DE LIGA</span>
              <span>10-20 CLUBES</span>
            </div>

            {/* Mini Retro Pitch Graphic */}
            <div className="relative h-44 pitch-stripes rounded-lg border-2 border-white/40 overflow-hidden flex items-center justify-center">
              <div className="absolute inset-2.5 border border-white/50 rounded-xs" />
              <div className="absolute left-1/2 top-2.5 bottom-2.5 border-l border-white/50" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-white/50" />
              {/* Scoreboard floating preview */}
              <div className="relative z-10 px-4 py-2 bg-[#0B1410]/90 border border-[#2D4739] rounded-lg text-center">
                <div className="font-mono text-xl font-bold text-white tabular-nums">
                  FBA 2 - 1 ROF
                </div>
                <div className="text-[11px] font-mono text-[#FDE047]">MIN 78&apos; · EN VIVO</div>
              </div>
            </div>

            <ol className="space-y-2.5 text-sm text-[#D1DDD6]">
              <li className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-bold text-[#86EFAC]">01.</span>
                <span>Entrena en Regate, Ataque, Defensa, Pases y Portería (3 intentos/día).</span>
              </li>
              <li className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-bold text-[#86EFAC]">02.</span>
                <span>Puja a ciegas en el mercado diario y gestiona salarios prorrateados.</span>
              </li>
              <li className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-bold text-[#86EFAC]">03.</span>
                <span>Amplía el estadio, firma patrocinadores y ajusta tu pizarra táctica.</span>
              </li>
            </ol>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#1B2E24] py-4 px-6 text-center text-xs text-[#738A7E]">
        GolClub · Gestión multijugador de ligas privadas de fútbol
      </footer>
    </div>
  );
};
