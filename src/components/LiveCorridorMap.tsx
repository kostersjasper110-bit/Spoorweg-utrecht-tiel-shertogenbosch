import React from 'react';
import { STATIONS_FULL } from '../game/routeData';
import type { CorridorBranch, LiveMapSignal, LiveMapTrain, SignalAspect } from '../game/types';

interface LiveCorridorMapProps {
  trains: LiveMapTrain[];
  signals: LiveMapSignal[];
  onClose?: () => void;
}

const SHORT_NAMES: Record<string, string> = {
  utrecht_centraal: 'Ut',
  utrecht_vaartsche_rijn: 'Utvr',
  utrecht_lunetten: 'Utl',
  houten: 'Htn',
  houten_castellum: 'Htnc',
  culemborg: 'Cl',
  geldermalsen: 'Gdm',
  tiel_passewaaij: 'Tlpw',
  tiel: 'Tl',
  zaltbommel: 'Zbm',
  s_hertogenbosch: 'Ht',
};

const TRUNK_START_X = 20;
const GDM_X = 236;
const TRUNK_Y = 38;
const TIEL_END_X = 336;
const TIEL_Y = 20;
const DB_END_X = 404;
const DB_Y = 82;

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function projectToMap(
  distanceM: number,
  branch: 'common' | CorridorBranch = 'tiel',
): { x: number; y: number } {
  if (distanceM <= 30000) {
    const t = Math.max(0, Math.min(1, distanceM / 30000));
    return {
      x: TRUNK_START_X + t * (GDM_X - TRUNK_START_X),
      y: TRUNK_Y,
    };
  }
  if (branch === 'den_bosch') {
    const t = Math.max(0, Math.min(1, (distanceM - 30000) / 23200));
    const drop = smooth01(t / 0.34);
    return {
      x: GDM_X + t * (DB_END_X - GDM_X),
      y: TRUNK_Y + drop * (DB_Y - TRUNK_Y),
    };
  }
  const t = Math.max(0, Math.min(1, (distanceM - 30000) / 12600));
  const lift = smooth01(t / 0.45);
  return {
    x: GDM_X + t * (TIEL_END_X - GDM_X),
    y: TRUNK_Y + lift * (TIEL_Y - TRUNK_Y),
  };
}

function signalColor(aspect: SignalAspect): string {
  switch (aspect) {
    case 'red':
      return '#dc2626';
    case 'orange':
      return '#ea580c';
    case 'orange_6':
      return '#d97706';
    case 'green':
      return '#16a34a';
  }
}

export const LiveCorridorMap: React.FC<LiveCorridorMapProps> = ({
  trains,
  signals,
  onClose,
}) => {
  const freightCount = trains.filter((t) => t.kind === 'freight').length;
  const passengerCount = trains.filter((t) => t.kind === 'passenger').length;

  return (
    <div
      data-testid="live-corridor-map"
      className="pointer-events-auto bg-white/75 border border-slate-900/15 rounded-xl px-3.5 py-2.5 shadow-sm w-[370px] sm:w-[435px] text-slate-900"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#003082]">
            Live Spoorwegkaart
          </span>
          <span className="font-mono-tabular text-[10px] font-semibold text-slate-700">
            {passengerCount} Reizigers · {freightCount} Goederen
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            className="text-[10px] font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
          >
            [N] Verberg
          </button>
        )}
      </div>

      {/* Y-Bifurcated Corridor Schematic: Ut -> Gdm splitting to Tiel (upper) & 's-Hertogenbosch (lower) */}
      <div className="relative bg-slate-200/65 border border-slate-900/15 rounded-lg p-1.5 mb-2">
        <svg viewBox="0 0 426 112" className="w-full h-[106px] overflow-visible">
          {/* Main Trunk Ut -> Gdm */}
          <line
            x1={TRUNK_START_X}
            y1={TRUNK_Y}
            x2={GDM_X}
            y2={TRUNK_Y}
            stroke="#64748b"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Upper Tiel Branch Gdm -> Tl */}
          <path
            d={`M ${GDM_X} ${TRUNK_Y} C ${GDM_X + 22} ${TRUNK_Y}, ${GDM_X + 28} ${TIEL_Y}, ${GDM_X + 46} ${TIEL_Y} L ${TIEL_END_X} ${TIEL_Y}`}
            fill="none"
            stroke="#64748b"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Lower 's-Hertogenbosch Branch Gdm -> Zbm -> Ht */}
          <path
            d={`M ${GDM_X} ${TRUNK_Y} C ${GDM_X + 26} ${TRUNK_Y}, ${GDM_X + 34} ${DB_Y}, ${GDM_X + 60} ${DB_Y} L ${DB_END_X} ${DB_Y}`}
            fill="none"
            stroke="#64748b"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Block Signals */}
          {signals.map((sig) => {
            const pt = projectToMap(sig.distanceM, sig.branch ?? 'common');
            return (
              <g key={sig.id} transform={`translate(${pt.x}, ${pt.y})`}>
                <circle r="2.4" fill={signalColor(sig.aspect)} />
                {sig.aspect === 'orange_6' && (
                  <text
                    y="-4"
                    textAnchor="middle"
                    fontSize="6.5"
                    fontWeight="800"
                    fill="#92400e"
                  >
                    6
                  </text>
                )}
              </g>
            );
          })}

          {/* All 11 Corridor Stations */}
          {STATIONS_FULL.map((st, idx) => {
            const pt = projectToMap(st.distanceM, st.branch);
            const code = SHORT_NAMES[st.id] ?? st.shortCode;
            const labelAbove =
              st.branch === 'tiel'
                ? true
                : st.branch === 'den_bosch'
                  ? false
                  : idx % 2 === 0;
            const labelY = labelAbove ? pt.y - 10 : pt.y + 15;
            return (
              <g key={st.id}>
                <title>{`${st.name} (${(st.distanceM / 1000).toFixed(1)} km)`}</title>
                <rect
                  x={pt.x - 2}
                  y={pt.y - 4.5}
                  width="4"
                  height="9"
                  rx="1"
                  fill="#0f172a"
                />
                <text
                  x={pt.x}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="8.2"
                  fontWeight="700"
                  fill={st.branch === 'den_bosch' ? '#003082' : '#1e293b'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {code}
                </text>
              </g>
            );
          })}

          {/* Live Trains */}
          {trains.map((tr) => {
            const pt = projectToMap(tr.distanceM, tr.branch ?? 'tiel');
            const isPlayer = tr.kind === 'player';
            const isFreight = tr.kind === 'freight';
            if (isPlayer) {
              return (
                <g
                  key={tr.id}
                  data-testid={`map-train-${tr.id}`}
                  transform={`translate(${pt.x}, ${pt.y - 11})`}
                >
                  <title>{`${tr.label} · ${(tr.distanceM / 1000).toFixed(1)} km · ${tr.speedKmh} km/u`}</title>
                  <rect
                    x="-7"
                    y="-5"
                    width="14"
                    height="10"
                    rx="2"
                    fill="#FFC917"
                    stroke="#003082"
                    strokeWidth="1.2"
                  />
                  <text
                    y="2.5"
                    textAnchor="middle"
                    fontSize="7.5"
                    fontWeight="900"
                    fill="#0f172a"
                  >
                    {tr.direction === 1 ? '▶' : '◀'}
                  </text>
                </g>
              );
            }
            if (isFreight) {
              return (
                <g
                  key={tr.id}
                  data-testid={`map-train-${tr.id}`}
                  transform={`translate(${pt.x}, ${pt.y})`}
                >
                  <title>{`${tr.label} · ${(tr.distanceM / 1000).toFixed(1)} km · ${tr.speedKmh} km/u`}</title>
                  <rect
                    x="-9"
                    y="-4"
                    width="18"
                    height="8"
                    rx="1.5"
                    fill="#dc2626"
                    stroke="#ffffff"
                    strokeWidth="0.7"
                  />
                  <text y="2.3" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#ffffff">
                    {tr.direction === 1 ? 'G▶' : '◀G'}
                  </text>
                </g>
              );
            }
            return (
              <g
                key={tr.id}
                data-testid={`map-train-${tr.id}`}
                transform={`translate(${pt.x}, ${pt.y - 1})`}
              >
                <title>{`${tr.label} · ${(tr.distanceM / 1000).toFixed(1)} km · ${tr.speedKmh} km/u`}</title>
                <rect
                  x="-5.5"
                  y="-4"
                  width="11"
                  height="8"
                  rx="1.5"
                  fill="#003082"
                  stroke="#ffffff"
                  strokeWidth="0.6"
                />
                <text y="2.2" textAnchor="middle" fontSize="6.8" fontWeight="800" fill="#ffffff">
                  {tr.direction === 1 ? '▸' : '◂'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Train Telemetry Roster (Player + Sprinters + VIRM + Freight) */}
      <div className="space-y-1 max-h-[210px] overflow-y-auto pr-0.5">
        {trains.map((tr) => {
          const isVirmAi = tr.kind === 'passenger' && tr.label.toUpperCase().includes('VIRM');
          const badgeColor =
            tr.kind === 'player'
              ? 'bg-[#FFC917] text-slate-950'
              : tr.kind === 'freight'
                ? 'bg-red-600 text-white'
                : isVirmAi
                  ? 'bg-amber-600 text-white'
                  : 'bg-[#003082] text-white';
          const badgeText =
            tr.kind === 'player'
              ? 'JIJ'
              : tr.kind === 'freight'
                ? 'GOED'
                : isVirmAi
                  ? 'IC'
                  : 'SPR';
          return (
            <div
              key={tr.id}
              className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular bg-white/65 rounded px-2 py-0.5 border border-slate-900/12"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`px-1 py-[1px] rounded-[3px] text-[9px] font-extrabold ${badgeColor}`}>
                  {badgeText}
                </span>
                <span className="font-sans text-[11px] font-bold text-slate-900 truncate">
                  {tr.label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-slate-700 font-semibold">
                <span className="whitespace-nowrap">{(tr.distanceM / 1000).toFixed(1)} km</span>
                <span className="min-w-[58px] text-right font-extrabold text-slate-900 whitespace-nowrap">
                  {tr.speedKmh} km/u
                </span>
                {tr.holdingReason !== 'none' && (
                  <span className="text-[9px] font-bold text-amber-800 uppercase">
                    {tr.holdingReason === 'signal'
                      ? 'Sein'
                      : tr.holdingReason === 'station'
                        ? 'Stop'
                        : 'Wacht'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
