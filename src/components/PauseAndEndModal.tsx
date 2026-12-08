import React from 'react';
import { getStationById } from '../game/routeData';
import type { GameState, HudSnapshot, RouteMode } from '../game/types';

interface PauseAndEndModalProps {
  gameState: GameState;
  routeMode: RouteMode;
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onNextFullLine: () => void;
  onBackToTitle: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const PauseAndEndModal: React.FC<PauseAndEndModalProps> = ({
  gameState,
  routeMode,
  hud,
  onResume,
  onRestart,
  onNextFullLine,
  onBackToTitle,
}) => {
  if (gameState !== 'paused' && gameState !== 'gameover') return null;

  const isVictory = gameState === 'gameover';

  const originName = getStationById(hud.originStationId).name;
  const destName = getStationById(hud.destinationStationId).name;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/35 p-4">
      <div className="w-full max-w-md bg-white/82 border border-slate-900/20 rounded-xl p-6 shadow-xl text-slate-900">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#003082]">
          {isVictory
            ? hud.scenarioId === 'scenario_1'
              ? `Scenario 1 Voltooid · ${originName} – ${destName}`
              : `${originName} – ${destName} Voltooid`
            : 'Rit Gepauzeerd'}
        </div>
        <h2 className="font-display text-3xl font-extrabold text-slate-900 mt-1 mb-4">
          {isVictory ? `Aangekomen op ${hud.nextStationName}` : 'Treinbesturing Gepauzeerd'}
        </h2>

        {/* Key Run Metrics (Score & Euro completely removed) */}
        <div className="grid grid-cols-3 gap-2.5 mb-6">
          <div className="bg-white/68 border border-slate-900/15 rounded-lg p-3">
            <div className="text-[11px] font-bold text-slate-600">Stops</div>
            <div className="font-mono-tabular text-xl font-extrabold text-slate-900">
              {hud.stopsCompleted}/{hud.totalStops}
            </div>
          </div>
          <div className="bg-white/68 border border-slate-900/15 rounded-lg p-3">
            <div className="text-[11px] font-bold text-slate-600">Tijd</div>
            <div className="font-mono-tabular text-xl font-extrabold text-[#003082]">
              {formatDuration(hud.elapsedTimeS)}
            </div>
          </div>
          <div className="bg-white/68 border border-slate-900/15 rounded-lg p-3">
            <div className="text-[11px] font-bold text-slate-600">Passagiers</div>
            <div className="font-mono-tabular text-xl font-extrabold text-slate-900">
              {hud.totalPassengersBoarded}
            </div>
          </div>
        </div>

        {isVictory && (
          <div className="text-xs font-semibold text-slate-700 mb-5 font-mono-tabular">
            Precisiestops: {hud.perfectStopsCount}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {!isVictory ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 rounded-lg bg-[#FFC917]/90 hover:bg-[#FFC917] border border-amber-700/35 text-slate-950 font-extrabold text-sm cursor-pointer"
            >
              Rit Hervatten
            </button>
          ) : (
            routeMode === 'initial' && (
              <button
                type="button"
                onClick={onNextFullLine}
                className="w-full py-2.5 rounded-lg bg-[#FFC917]/90 hover:bg-[#FFC917] border border-amber-700/35 text-slate-950 font-extrabold text-sm cursor-pointer"
              >
                Door naar Volledige Route (Utrecht C →{' '}
                {hud.branch === 'den_bosch' ? "'s-Hertogenbosch" : 'Tiel'})
              </button>
            )
          )}

          <button
            type="button"
            data-start={isVictory ? 'true' : undefined}
            onClick={onRestart}
            className={`w-full py-2.5 rounded-lg font-extrabold text-sm cursor-pointer ${
              isVictory && routeMode === 'full'
                ? 'bg-[#FFC917]/90 hover:bg-[#FFC917] border border-amber-700/35 text-slate-950'
                : 'bg-[#003082]/90 hover:bg-[#003082] text-white'
            }`}
          >
            {isVictory ? 'Route Opnieuw Rijden' : 'Rit Opnieuw Starten'}
          </button>

          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2 rounded-lg text-slate-700 hover:text-slate-950 text-xs font-bold cursor-pointer"
          >
            Terug naar Hoofdmenu
          </button>
        </div>
      </div>
    </div>
  );
};
