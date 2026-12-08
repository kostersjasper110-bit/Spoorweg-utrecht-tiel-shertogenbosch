import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Lightbulb,
  LampCeiling,
  DoorOpen,
  Wind,
  Map as MapIcon,
} from 'lucide-react';
import type {
  CameraMode,
  HornTone,
  HudSnapshot,
  SignalAspect,
} from '../game/types';
import { LiveCorridorMap } from './LiveCorridorMap';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onSelectCamera: (mode: CameraMode) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSetThrottle: (val: number) => void;
  onHorn: (tone: HornTone) => void;
  onDoors: () => void;
  onCouple: () => void;
  onToggleWipers: () => void;
  onToggleLights: () => void;
  onToggleInteriorLights: () => void;
  onEmergencyBrake: () => void;
}

const CAMERA_MODES: Array<{ id: CameraMode; keyNum: string; label: string }> = [
  { id: 'cab', keyNum: '1', label: 'Cab' },
  { id: 'chase', keyNum: '2', label: 'Chase' },
  { id: 'nose', keyNum: '3', label: 'Bogie' },
  { id: 'aerial', keyNum: '4', label: 'Aerial' },
];

function SignalAspectBadge({
  aspect,
  distM,
}: {
  aspect: SignalAspect;
  distM: number | null;
}) {
  const isRed = aspect === 'red';
  const isOrange6 = aspect === 'orange_6';
  const isOrange = aspect === 'orange';
  const label = isRed
    ? 'Rood · Stop'
    : isOrange6
      ? 'Oranje 6 (60)'
      : isOrange
        ? 'Oranje (40)'
        : 'Groen';
  const dotBg = isRed
    ? 'bg-red-600'
    : isOrange || isOrange6
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  return (
    <div
      data-testid="hud-next-signal"
      className="border-l border-slate-900/15 pl-2.5 flex items-center gap-1.5"
    >
      <div className="flex flex-col items-center justify-center w-4 py-0.5 rounded bg-slate-900/85 border border-slate-700/70">
        <span className={`w-2 h-2 rounded-full ${dotBg}`} />
        {isOrange6 && (
          <span className="text-[8px] font-mono-tabular font-extrabold text-amber-300 leading-none mt-0.5">
            6
          </span>
        )}
      </div>
      <div>
        <div className="text-[9px] uppercase tracking-wider text-slate-600 font-bold">
          Sein {distM !== null ? `· ${distM}m` : ''}
        </div>
        <div
          className={`font-mono-tabular text-[11px] font-extrabold leading-none mt-0.5 whitespace-nowrap ${
            isRed
              ? 'text-red-700'
              : isOrange || isOrange6
                ? 'text-amber-700'
                : 'text-emerald-700'
          }`}
        >
          {label}
        </div>
      </div>
    </div>
  );
}

interface VerticalCabLeverProps {
  throttle: number;
  onChange: (val: number) => void;
}

const VerticalCabLever: React.FC<VerticalCabLeverProps> = ({ throttle, onChange }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const clampStep = (raw: number) => Math.round(Math.max(-1, Math.min(1, raw)) * 20) / 20;

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const fracFromTop = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    let val = 1 - fracFromTop * 2; // +1 at top, -1 at bottom
    if (Math.abs(val) < 0.06) val = 0; // Coast center notch detent
    onChange(clampStep(val));
  };

  // Handle top offset: +1 -> 6%, 0 -> 50%, -1 -> 94%
  const handleTopPct = 50 - throttle * 44;
  const isTraction = throttle > 0.02;
  const isBrake = throttle < -0.02;

  return (
    <div
      data-testid="vertical-throttle-lever"
      className="flex flex-col items-center gap-1.5 select-none bg-white/58 border border-slate-900/15 rounded-xl px-2 py-2.5 shadow-sm"
    >
      <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 leading-none">
        Gas +
      </span>

      {/* Long Vertical NS Quadrant Rail & Sliding T-Handle along far-left edge */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Vertical Throttle and Brake Lever"
        aria-orientation="vertical"
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round(throttle * 100)}
        onPointerDown={(e) => {
          e.preventDefault();
          draggingRef.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientY(e.clientY);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          e.currentTarget.blur();
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        onWheel={(e) => {
          e.preventDefault();
          onChange(clampStep(throttle + (e.deltaY < 0 ? 0.1 : -0.1)));
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(clampStep(throttle + 0.1));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(clampStep(throttle - 0.1));
          }
        }}
        className="relative w-12 h-[220px] sm:h-[246px] rounded-lg bg-white/45 border border-slate-900/20 shadow-inner cursor-ns-resize touch-none"
      >
        {/* Upper Traction Zone */}
        <div className="absolute inset-x-2.5 top-2 bottom-1/2 rounded-t bg-emerald-500/20 border-r border-emerald-600/25 pointer-events-none" />
        {/* Lower Brake Zone */}
        <div className="absolute inset-x-2.5 top-1/2 bottom-2 rounded-b bg-red-500/20 border-r border-red-600/25 pointer-events-none" />

        {/* Center Metallic Guide Slot */}
        <div className="absolute left-1/2 -translate-x-1/2 top-2 bottom-2 w-2 rounded-full bg-slate-800/25 border border-slate-700/35 pointer-events-none" />

        {/* Quadrant Tick Notches */}
        {[6, 17, 28, 39, 50, 61, 72, 83, 94].map((pct) => (
          <div
            key={pct}
            className={`absolute left-1.5 right-1.5 pointer-events-none ${
              pct === 50 ? 'bg-[#003082]/80 h-[2px]' : 'bg-slate-600/45 h-[1px]'
            }`}
            style={{ top: `${pct}%` }}
          />
        ))}

        {/* Ergonomic T-Bar Knob */}
        <div
          className={`absolute left-1 right-1 -translate-y-1/2 h-6 rounded-md border shadow-md flex flex-col items-center justify-center gap-[2px] pointer-events-none ${
            isBrake
              ? 'bg-red-600 border-red-200'
              : isTraction
                ? 'bg-[#FFC917] border-amber-700/50'
                : 'bg-slate-800 border-slate-300'
          }`}
          style={{ top: `${handleTopPct}%` }}
        >
          <span
            className={`w-6 h-[1.5px] rounded ${
              isTraction ? 'bg-slate-900/70' : 'bg-white/75'
            }`}
          />
          <span
            className={`w-6 h-[1.5px] rounded ${
              isTraction ? 'bg-slate-900/70' : 'bg-white/75'
            }`}
          />
        </div>
      </div>

      <span className="text-[10px] font-extrabold uppercase tracking-wide text-red-700 leading-none">
        Rem -
      </span>

      <div className="font-mono-tabular text-[11px] font-extrabold leading-tight text-center pt-0.5">
        {isTraction ? (
          <span className="text-emerald-700">+{Math.round(throttle * 100)}%</span>
        ) : isBrake ? (
          <span className="text-red-700">{Math.round(throttle * 100)}%</span>
        ) : (
          <span className="text-slate-800">0%</span>
        )}
        <div className="text-[9px] font-bold text-slate-600">
          {isTraction ? 'Tractie' : isBrake ? 'Rem' : 'Uitrol'}
        </div>
      </div>
    </div>
  );
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onSelectCamera,
  onToggleMute,
  onPause,
  onSetThrottle,
  onHorn,
  onDoors,
  onCouple,
  onToggleWipers,
  onToggleLights,
  onToggleInteriorLights,
  onEmergencyBrake,
}) => {
  const [deskOpen, setDeskOpen] = useState(true);
  const [mapOpen, setMapOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyN' && !e.repeat) {
        setMapOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const absDist = Math.abs(hud.distToNextStopM);
  const stopSigned =
    hud.distToNextStopM >= 0 ? `${hud.distToNextStopM} m` : `${absDist} m voorbij`;

  const showBoardingAction = hud.doorsCanOpen;
  const remainSec = Math.max(0, Math.ceil(hud.boardingRemainingS));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Next Station & Passenger Info (no crossing, no bakken, no score/euro) */}
        <div className="pointer-events-auto bg-white/62 border border-slate-900/15 rounded-xl px-3.5 py-2 shadow-sm min-w-[235px] max-w-[310px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[11px] uppercase tracking-wider text-[#003082] font-bold">
              Volgende Stop · {hud.stopsCompleted}/{hud.totalStops}
            </span>
            <span className="font-mono-tabular text-xs font-bold text-slate-700">
              {hud.routeProgressPct}%
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 mt-0.5">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 leading-none truncate">
              {hud.nextStationName}
            </h2>
            <span
              className={`font-mono-tabular text-base font-extrabold whitespace-nowrap ${
                hud.inStopZone ? 'text-[#003082]' : 'text-slate-800'
              }`}
            >
              {stopSigned}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-700 font-semibold font-mono-tabular">
            <span>Passagiers: {hud.passengersOnBoard}</span>
          </div>
        </div>

        {/* Top-Center: Scenario 1 Banner, Coupling Button, Station Stop & Doors */}
        <div className="flex flex-col items-center gap-2 max-w-[460px]">
          {hud.scenarioId === 'scenario_1' && hud.scenarioInstruction && (
            <div
              data-testid="scenario-banner"
              className="pointer-events-auto bg-white/72 border border-[#003082]/30 rounded-lg px-3.5 py-1.5 shadow-sm text-center"
            >
              <div className="flex items-center justify-center gap-2 mb-0.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#003082]">
                  Scenario 1
                </span>
                <span
                  data-testid="track-side-badge"
                  className={`px-1.5 py-[1px] rounded text-[10px] font-extrabold uppercase ${
                    hud.activeTrackSideLabel === 'Linkerspoor'
                      ? 'bg-[#FFC917] text-slate-950'
                      : hud.activeTrackSideLabel === 'Wissel'
                        ? 'bg-[#003082] text-white'
                        : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {hud.activeTrackSideLabel}
                </span>
                {hud.couplerGapM !== null && !hud.scenarioCoupled && (
                  <span
                    data-testid="coupler-gap-readout"
                    className="font-mono-tabular text-[10px] font-extrabold text-amber-800"
                  >
                    Koppeling: {hud.couplerGapM.toFixed(1)} m
                  </span>
                )}
              </div>
              <div className="text-[11px] font-bold text-slate-900 leading-snug">
                {hud.scenarioInstruction}
              </div>
            </div>
          )}

          {hud.canCouple && (
            <button
              type="button"
              data-testid="couple-button"
              onClick={(e) => {
                e.currentTarget.blur();
                onCouple();
              }}
              className="pointer-events-auto px-5 py-2 rounded-lg bg-[#FFC917]/95 hover:bg-[#FFC917] border border-amber-700/45 text-slate-950 font-display text-lg font-extrabold tracking-wide shadow-sm cursor-pointer"
            >
              Koppel Treinstellen ({hud.couplerGapM !== null ? `${hud.couplerGapM.toFixed(1)} m` : 'klaar'}) [G]
            </button>
          )}

          {showBoardingAction && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onDoors();
              }}
              className="pointer-events-auto px-5 py-2 rounded-lg bg-[#FFC917]/90 hover:bg-[#FFC917] border border-amber-700/35 text-slate-950 font-display text-lg font-extrabold tracking-wide shadow-sm cursor-pointer"
            >
              Open Deuren ({hud.doorSide === 'left' ? 'Links' : 'Rechts'}) [F]
            </button>
          )}

          {hud.doorsCanClose && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onDoors();
              }}
              className="pointer-events-auto px-5 py-2 rounded-lg bg-emerald-500/88 hover:bg-emerald-500 border border-emerald-800/30 text-white font-display text-lg font-extrabold tracking-wide shadow-sm cursor-pointer"
            >
              Sluit Deuren ({hud.doorSide === 'left' ? 'Links' : 'Rechts'}) [F]
            </button>
          )}

          {hud.doorsOpen && (
            <div className="pointer-events-auto bg-white/70 border border-[#003082]/35 rounded-xl px-4 py-2 shadow-sm min-w-[280px]">
              <div className="flex items-center justify-between gap-4 text-xs font-bold text-slate-900 mb-1">
                <span>
                  {hud.doorsCanClose
                    ? `Instappen gereed · Sluit deuren [F]`
                    : `Deuren open (${hud.doorSide === 'left' ? 'Links' : 'Rechts'}) · ${hud.nextStationName}`}
                </span>
                <span className="font-mono-tabular text-[#003082] whitespace-nowrap">
                  {hud.doorsCanClose ? 'Gereed' : `${remainSec}s · ${Math.round(hud.boardingProgress * 100)}%`}
                </span>
              </div>
              <div className="h-2 w-full bg-slate-900/15 rounded overflow-hidden">
                <div
                  className="h-full bg-[#003082]"
                  style={{ width: `${Math.round(hud.boardingProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {!hud.doorsOpen && hud.inStopZone && !hud.doorsCanOpen && (
            <div className="bg-white/68 border border-[#003082]/30 rounded-lg px-4 py-1.5 text-xs font-bold text-slate-900 shadow-sm">
              Perronzone — Stop volledig (0 km/u) om {hud.doorSide === 'left' ? 'linker' : 'rechter'} deuren te openen
            </div>
          )}

          {hud.lastStopFeedback && hud.elapsedTimeS - hud.lastStopFeedback.timestamp < 5.5 && (
            <div className="bg-emerald-50/78 border border-emerald-600/40 rounded-lg px-4 py-1.5 text-xs font-bold text-emerald-900 shadow-sm">
              {hud.lastStopFeedback.stationName}: {hud.lastStopFeedback.rating} ({hud.lastStopFeedback.errorM}m) · +{hud.lastStopFeedback.passengersBoarded} pax
            </div>
          )}
        </div>

        {/* Top-Right: Camera Modes, Live Map, Mute & Pause (Weather/Time pre-ride only) */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap justify-end">
            <div
              title="Sleep muis of gebruik ← / → om rond te kijken, Scroll voor zoom, V voor reset"
              className="flex items-center bg-white/60 border border-slate-900/15 rounded-lg p-1 gap-1 shadow-sm"
            >
              {CAMERA_MODES.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectCamera(cam.id);
                  }}
                  aria-label={`Camera ${cam.label}`}
                  className={`px-2 py-1 rounded text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    hud.cameraMode === cam.id
                      ? 'bg-[#FFC917]/90 text-slate-950'
                      : 'text-slate-800 hover:bg-white/75'
                  }`}
                >
                  {cam.keyNum} {cam.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-live-map"
              aria-pressed={mapOpen}
              onClick={(e) => {
                e.currentTarget.blur();
                setMapOpen((v) => !v);
              }}
              aria-label="Toggle Live Map"
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap shadow-sm ${
                mapOpen
                  ? 'bg-[#FFC917]/90 border-amber-700/35 text-slate-950'
                  : 'bg-white/60 border-slate-900/15 text-slate-900 hover:bg-white/80'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              <span>Kaart [N]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              className="p-2 rounded-lg bg-white/60 border border-slate-900/15 text-slate-900 hover:bg-white/80 cursor-pointer shadow-sm"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause Game"
              className="p-2 rounded-lg bg-white/60 border border-slate-900/15 text-slate-900 hover:bg-white/80 cursor-pointer shadow-sm"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {mapOpen && (
            <LiveCorridorMap
              trains={hud.liveMapTrains}
              signals={hud.liveMapSignals}
              onClose={() => setMapOpen(false)}
            />
          )}
        </div>
      </div>

      {/* Far-Left Edge Docked Vertical Throttle / Brake Lever (Longer Rail) */}
      <div className="fixed left-3 top-[54%] -translate-y-1/2 z-10 pointer-events-auto">
        <VerticalCabLever throttle={hud.throttle} onChange={onSetThrottle} />
      </div>

      {/* Compact Bottom-Center Translucent Driver Desk */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setDeskOpen((v) => !v);
          }}
          className="pointer-events-auto mb-1 px-2.5 py-0.5 rounded-t-md bg-white/58 border border-b-0 border-slate-900/15 text-[10px] font-bold text-slate-800 hover:bg-white/80 cursor-pointer"
        >
          {deskOpen ? '▾ Verberg Paneel' : '▴ Toon Paneel'}
        </button>

        {deskOpen && (
          <div className="pointer-events-auto bg-white/58 border border-slate-900/15 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-2.5 max-w-[92vw]">
            {/* Speedometer, ATB Limit & Next Signal Aspect */}
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2.5">
                <div>
                  <div className="text-[9px] uppercase tracking-wider text-slate-600 font-bold">
                    Snelheid
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span
                      data-testid="hud-speed"
                      className={`font-mono-tabular text-2xl font-extrabold leading-none ${
                        hud.overspeedWarning ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {hud.speedKmh}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700">km/u</span>
                  </div>
                </div>
                <div className="border-l border-slate-900/15 pl-2.5">
                  <div className="text-[9px] uppercase tracking-wider text-slate-600 font-bold">
                    ATB{hud.passedSignalAspect === 'orange_6' ? ' · Na 6' : hud.passedSignalAspect === 'orange' ? ' · Na Oranje' : ''}
                  </div>
                  <div
                    data-testid="hud-atb-limit"
                    className={`font-mono-tabular text-base font-extrabold leading-none mt-0.5 ${
                      hud.atbIntervening ? 'text-red-700' : 'text-[#003082]'
                    }`}
                  >
                    {hud.speedLimitKmh}
                  </div>
                </div>
                <SignalAspectBadge
                  aspect={hud.nextSignalAspect}
                  distM={hud.nextSignalDistM}
                />
              </div>

              {hud.wheelSlip && (
                <div className="text-[10px] font-bold text-amber-800">
                  Wielslip — Minder gas of rustiger remmen
                </div>
              )}
              {hud.atbIntervening ? (
                <div className="text-[10px] font-bold text-red-700">
                  ATB Noodrem actief!
                </div>
              ) : hud.atbBrakeCountdownS !== null ? (
                <div className="text-[10px] font-bold text-red-700">
                  ATB Te snel! Rem ≥30% binnen {hud.atbBrakeCountdownS.toFixed(1)}s
                </div>
              ) : hud.overspeedWarning && hud.throttle <= -0.3 ? (
                <div className="text-[10px] font-bold text-amber-800">
                  ATB ≥30% Rem actief — Noodrem voorkomen
                </div>
              ) : null}
            </div>

            {/* Compact Light Translucent Cab Action Buttons */}
            <div className="flex items-center gap-1 flex-wrap border-l border-slate-900/15 pl-2.5">
              <button
                type="button"
                tabIndex={-1}
                disabled={!hud.doorsCanOpen && !hud.doorsCanClose}
                title={
                  hud.doorsCanClose
                    ? `Sluit ${hud.doorSide === 'left' ? 'linker' : 'rechter'} deuren [F]`
                    : hud.doorsOpen
                      ? `Instappen bezig (${remainSec}s over)`
                      : hud.doorsCanOpen
                        ? `Open ${hud.doorSide === 'left' ? 'linker' : 'rechter'} deuren [F]`
                        : 'Stop volledig (0 km/u) langs een perron om deuren te openen'
                }
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDoors();
                }}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap ${
                  hud.doorsCanClose
                    ? 'bg-emerald-500/85 hover:bg-emerald-500 border-emerald-700/40 text-white cursor-pointer'
                    : hud.doorsOpen
                      ? 'bg-emerald-600/45 border-emerald-700/40 text-slate-900 cursor-not-allowed'
                      : hud.doorsCanOpen
                        ? 'bg-[#FFC917]/90 hover:bg-[#FFC917] border-amber-700/40 text-slate-950 cursor-pointer'
                        : 'bg-white/40 border-slate-900/15 text-slate-500 cursor-not-allowed'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                <span>
                  {hud.doorsCanClose
                    ? 'Sluit [F]'
                    : hud.doorsOpen
                      ? `Deuren (${remainSec}s)`
                      : 'Deuren [F]'}
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-pressed={hud.wipersOn}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleWipers();
                }}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  hud.wipersOn
                    ? 'bg-[#003082]/85 border-[#003082] text-white'
                    : 'bg-white/55 hover:bg-white/80 border-slate-900/15 text-slate-900'
                }`}
              >
                <Wind className="w-3.5 h-3.5" />
                <span>Wissers [K]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-pressed={hud.lightsOn}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleLights();
                }}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  hud.lightsOn
                    ? 'bg-[#FFC917]/85 border-amber-700/35 text-slate-950'
                    : 'bg-white/55 hover:bg-white/80 border-slate-900/15 text-slate-900'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Lichten [L]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="toggle-interior-lights"
                aria-pressed={hud.interiorLightsOn}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleInteriorLights();
                }}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  hud.interiorLightsOn
                    ? 'bg-[#FFC917]/85 border-amber-700/35 text-slate-950'
                    : 'bg-white/55 hover:bg-white/80 border-slate-900/15 text-slate-900'
                }`}
              >
                <LampCeiling className="w-3.5 h-3.5" />
                <span>Interieur [I]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onHorn('high');
                }}
                className="px-2 py-1.5 rounded-lg bg-white/55 hover:bg-white/80 border border-slate-900/15 text-[11px] font-bold text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Toeter H [H]
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onHorn('low');
                }}
                className="px-2 py-1.5 rounded-lg bg-white/55 hover:bg-white/80 border border-slate-900/15 text-[11px] font-bold text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Toeter L [J]
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onEmergencyBrake();
                }}
                className="px-2 py-1.5 rounded-lg bg-red-600/85 hover:bg-red-600 border border-red-800/35 text-[11px] font-extrabold text-white cursor-pointer whitespace-nowrap"
              >
                Noodrem [Space]
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
