import React, { useState } from 'react';
import { ArrowLeftRight, Plus, X } from 'lucide-react';
import { getBranchForRoute, getStationsForSegment, STATIONS_FULL } from '../game/routeData';
import {
  canAddConsistUnit,
  getConsistLayout,
  getTrainSpec,
  getUnitCarCount,
} from '../game/storage';
import {
  MAX_CONSIST_CARS,
  type RouteMode,
  type ScenarioId,
  type SltUnitVariant,
  type TimeOfDay,
  type TrainLiveryId,
  type TrainModelId,
  type WeatherType,
} from '../game/types';

const SLT_PHOTO_PATH =
  '/assets/aistudio/_s-Hertogenbosch_SLT-6-2613_Sprinter_7638_Den_Haag__35564358415__119b3449.jpg';
const VIRM_PHOTO_PATH =
  '/assets/aistudio/NS_VIRM_m__treinen_in_verschillende_uitvoeringen_e87d7cfc.jpg';

interface TitleOverlayProps {
  scenarioId: ScenarioId;
  routeMode: RouteMode;
  originStationId: string;
  destinationStationId: string;
  trainModel: TrainModelId;
  consist: SltUnitVariant[];
  livery: TrainLiveryId;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  onSelectScenario: (scenarioId: ScenarioId) => void;
  onSelectStations: (originId: string, destinationId: string) => void;
  onSelectTrain: (model: TrainModelId, livery: TrainLiveryId) => void;
  onChangeConsist: (nextConsist: SltUnitVariant[]) => void;
  onSelectWeather: (weather: WeatherType) => void;
  onSelectTimeOfDay: (timeOfDay: TimeOfDay) => void;
  onStart: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherType; label: string }> = [
  { id: 'clear', label: 'Helder' },
  { id: 'morning_mist', label: 'Ochtendmist' },
  { id: 'rain', label: 'Regen' },
  { id: 'storm', label: 'Storm' },
  { id: 'golden_dusk', label: 'Avondgloed' },
];

const TIME_OPTIONS: Array<{ id: TimeOfDay; label: string }> = [
  { id: 'morning', label: 'Ochtend' },
  { id: 'day', label: 'Overdag' },
  { id: 'evening', label: 'Avond' },
  { id: 'night', label: 'Nacht' },
];

const CONSIST_PRESETS: Array<{ label: string; units: SltUnitVariant[] }> = [
  { label: 'SLT-4 (4)', units: ['slt4'] },
  { label: 'SLT-6 (6)', units: ['slt6'] },
  { label: '6 + 4 (10)', units: ['slt6', 'slt4'] },
  { label: '6 + 6 + 4 (16)', units: ['slt6', 'slt6', 'slt4'] },
];

const VIRM_STATIONS = STATIONS_FULL.filter(
  (st) => st.id === 'utrecht_centraal' || st.id === 's_hertogenbosch',
);

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  scenarioId,
  originStationId,
  destinationStationId,
  trainModel,
  consist,
  livery,
  weather,
  timeOfDay,
  onSelectScenario,
  onSelectStations,
  onSelectTrain,
  onChangeConsist,
  onSelectWeather,
  onSelectTimeOfDay,
  onStart,
}) => {
  const [sltImgError, setSltImgError] = useState(false);
  const [virmImgError, setVirmImgError] = useState(false);

  const isScenario1 = scenarioId === 'scenario_1';
  const isVirm = trainModel === 'virm';
  const maxAllowedCars = isScenario1 ? 12 : MAX_CONSIST_CARS;

  const { stations, direction } = getStationsForSegment(
    originStationId,
    destinationStationId,
    trainModel,
  );
  const branch = getBranchForRoute(originStationId, destinationStationId, trainModel);
  const startSt = stations[0];
  const endSt = stations[stations.length - 1];
  const distKm = (Math.abs(endSt.distanceM - startSt.distanceM) / 1000).toFixed(1);

  const layout = getConsistLayout(consist);
  const spec = getTrainSpec(trainModel, livery, layout.consist);
  const canAdd4 = layout.totalCars + 4 <= maxAllowedCars && canAddConsistUnit(layout.consist, 'slt4');
  const canAdd6 = layout.totalCars + 6 <= maxAllowedCars && canAddConsistUnit(layout.consist, 'slt6');

  const handleAddUnit = (unit: SltUnitVariant) => {
    const addCars = getUnitCarCount(unit);
    if (layout.totalCars + addCars > maxAllowedCars || !canAddConsistUnit(layout.consist, unit)) return;
    onChangeConsist([...layout.consist, unit]);
  };

  const handleRemoveUnit = (idx: number) => {
    if (layout.consist.length <= 1) return;
    onChangeConsist(layout.consist.filter((_, i) => i !== idx));
  };

  const directionText =
    direction === 1
      ? branch === 'den_bosch'
        ? "Richting 's-Hertogenbosch"
        : 'Richting Tiel'
      : 'Richting Utrecht';

  const selectableStations = isVirm ? VIRM_STATIONS : STATIONS_FULL;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Light translucent scrim framing the live 3D viewport */}
      <div
        className="absolute inset-y-0 left-0 w-full max-w-[660px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(248,250,252,0.88) 0%, rgba(248,250,252,0.72) 68%, rgba(248,250,252,0) 100%)',
        }}
      />

      {/* Main Left Menu Content */}
      <div className="relative z-10 flex-1 flex flex-col justify-center px-8 md:px-11 py-3 max-w-[590px] pointer-events-auto overflow-y-auto text-slate-900">
        {/* Bespoke Inline SVG Dutch Railway Title Lockup (no score/euro) */}
        <div className="mb-3">
          <svg
            viewBox="0 0 500 84"
            className="w-full max-w-[420px] h-auto"
            aria-label="Spoorweg Utrecht - Tiel & 's-Hertogenbosch 3D"
          >
            <rect x="2" y="8" width="52" height="34" rx="6" fill="#FFC917" stroke="#003082" strokeWidth="1.5" />
            <path
              d="M14 25 L23 16 M14 25 L23 34 M22 25 L41 25 M33 16 L42 25 L33 34"
              stroke="#003082"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <text
              x="66"
              y="29"
              fill="#003082"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="24"
              letterSpacing="0.9"
            >
              SPOORWEG UTRECHT – TIEL / DEN BOSCH
            </text>
            <text
              x="66"
              y="48"
              fill="#334155"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="600"
              fontSize="13"
              letterSpacing="0.3"
            >
              Nederlandse Spoorwegsimulator · Sprinter &amp; Intercity VIRM
            </text>
            <line x1="2" y1="62" x2="492" y2="62" stroke="rgba(0,48,130,0.22)" strokeWidth="1.5" />
            <text
              x="2"
              y="78"
              fill="#475569"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fontSize="11"
            >
              NS CORRIDOR · UTRECHT C ↔ GELDERMALSEN ↔ TIEL / &apos;S-HERTOGENBOSCH
            </text>
          </svg>
        </div>

        {/* Ritmodus Selector: Vrij Rijden vs Scenario 1 */}
        <div className="mb-2.5">
          <div className="text-xs font-bold text-slate-800 mb-1">Ritmodus</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="mode-free-drive"
              onClick={() => onSelectScenario('free_drive')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border text-left cursor-pointer transition-colors ${
                !isScenario1
                  ? 'bg-[#003082]/90 border-[#003082] text-white shadow-sm'
                  : 'bg-white/65 border-slate-900/15 text-slate-800 hover:bg-white/85'
              }`}
            >
              Vrij Rijden
            </button>
            <button
              type="button"
              data-testid="mode-scenario-1"
              onClick={() => onSelectScenario('scenario_1')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border text-left cursor-pointer transition-colors ${
                isScenario1
                  ? 'bg-[#FFC917]/95 border-amber-700/45 text-slate-950 shadow-sm'
                  : 'bg-white/65 border-slate-900/15 text-slate-800 hover:bg-white/85'
              }`}
            >
              Scenario 1: Koppelen &amp; Linkerspoor
            </button>
          </div>
          {isScenario1 && (
            <div
              data-testid="scenario-1-briefing"
              className="mt-1.5 rounded-lg bg-[#FFC917]/22 border border-amber-700/35 px-2.5 py-1.5 text-[11px] font-semibold text-slate-900 leading-snug"
            >
              Tiel → Utrecht Centraal: Koppel op station Culemborg achterop een vertraagde SLT-4,
              neem daarna het wissel naar het <strong>linkerspoor</strong> over Spoorbrug Culemborg
              en keer na Houten Castellum via het wissel terug naar het rechterspoor.
            </div>
          )}
        </div>

        {/* Origin & Destination Station Picker */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-slate-800">
              Traject ({distKm} km · {stations.length - 1} {stations.length - 1 === 1 ? 'stop' : 'stops'} ·{' '}
              {directionText})
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 mb-1.5">
            <div>
              <label htmlFor="origin-station" className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                Vertrekstation
              </label>
              <select
                id="origin-station"
                value={originStationId}
                disabled={isScenario1}
                onChange={(e) => {
                  const nextOrigin = e.target.value;
                  const nextDest = isVirm
                    ? nextOrigin === 's_hertogenbosch'
                      ? 'utrecht_centraal'
                      : 's_hertogenbosch'
                    : nextOrigin === destinationStationId
                      ? nextOrigin === 'tiel'
                        ? 'utrecht_centraal'
                        : 'tiel'
                      : destinationStationId;
                  onSelectStations(nextOrigin, nextDest);
                }}
                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold focus:outline-none ${
                  isScenario1
                    ? 'bg-white/45 border-slate-900/15 text-slate-600 cursor-not-allowed'
                    : 'bg-white/75 border-slate-900/20 text-slate-900 cursor-pointer focus:border-[#003082]'
                }`}
              >
                {selectableStations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={isScenario1}
              aria-label="Swap Origin and Destination"
              title={isScenario1 ? 'Vast traject in Scenario 1' : 'Richting omkeren'}
              onClick={() => onSelectStations(destinationStationId, originStationId)}
              className={`p-1.5 rounded-lg border ${
                isScenario1
                  ? 'bg-white/40 border-slate-900/10 text-slate-400 cursor-not-allowed'
                  : 'bg-white/70 hover:bg-white/90 border-slate-900/20 text-[#003082] cursor-pointer'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div>
              <label htmlFor="dest-station" className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                Eindbestemming
              </label>
              <select
                id="dest-station"
                value={destinationStationId}
                disabled={isScenario1}
                onChange={(e) => {
                  const nextDest = e.target.value;
                  const nextOrig = isVirm
                    ? nextDest === 's_hertogenbosch'
                      ? 'utrecht_centraal'
                      : 's_hertogenbosch'
                    : originStationId;
                  onSelectStations(nextOrig, nextDest);
                }}
                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold focus:outline-none ${
                  isScenario1
                    ? 'bg-white/45 border-slate-900/15 text-slate-600 cursor-not-allowed'
                    : 'bg-white/75 border-slate-900/20 text-slate-900 cursor-pointer focus:border-[#003082]'
                }`}
              >
                {selectableStations
                  .filter((st) => st.id !== originStationId)
                  .map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {!isScenario1 && (
            <div className="flex flex-wrap gap-1.5">
              {isVirm ? (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectStations('utrecht_centraal', 's_hertogenbosch')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      originStationId === 'utrecht_centraal' && destinationStationId === 's_hertogenbosch'
                        ? 'bg-[#003082]/90 border-[#003082] text-white'
                        : 'bg-white/62 border-slate-900/15 text-slate-800 hover:bg-white/85'
                    }`}
                  >
                    Utrecht C → &apos;s-Hertogenbosch (53.2 km · Direct)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStations('s_hertogenbosch', 'utrecht_centraal')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      originStationId === 's_hertogenbosch' && destinationStationId === 'utrecht_centraal'
                        ? 'bg-[#003082]/90 border-[#003082] text-white'
                        : 'bg-white/62 border-slate-900/15 text-slate-800 hover:bg-white/85'
                    }`}
                  >
                    &apos;s-Hertogenbosch → Utrecht C (53.2 km · Direct)
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectStations('utrecht_centraal', 'houten_castellum')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      originStationId === 'utrecht_centraal' && destinationStationId === 'houten_castellum'
                        ? 'bg-[#003082]/90 border-[#003082] text-white'
                        : 'bg-white/62 border-slate-900/15 text-slate-800 hover:bg-white/85'
                    }`}
                  >
                    Utrecht C → Houten Castellum (9.7 km)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStations('utrecht_centraal', 'tiel')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      originStationId === 'utrecht_centraal' && destinationStationId === 'tiel'
                        ? 'bg-[#003082]/90 border-[#003082] text-white'
                        : 'bg-white/62 border-slate-900/15 text-slate-800 hover:bg-white/85'
                    }`}
                  >
                    Utrecht C → Tiel (42.6 km)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStations('utrecht_centraal', 's_hertogenbosch')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      originStationId === 'utrecht_centraal' && destinationStationId === 's_hertogenbosch'
                        ? 'bg-[#003082]/90 border-[#003082] text-white'
                        : 'bg-white/62 border-slate-900/15 text-slate-800 hover:bg-white/85'
                    }`}
                  >
                    Utrecht C → &apos;s-Hertogenbosch (53.2 km)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStations('tiel', 'utrecht_centraal')}
                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      originStationId === 'tiel' && destinationStationId === 'utrecht_centraal'
                        ? 'bg-[#003082]/90 border-[#003082] text-white'
                        : 'bg-white/62 border-slate-900/15 text-slate-800 hover:bg-white/85'
                    }`}
                  >
                    Tiel → Utrecht C (42.6 km)
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Dutch Train Fleet Selector */}
        <div className="mb-3">
          <div className="text-xs font-bold text-slate-800 mb-1">Materieel</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="select-train-slt"
              onClick={() => onSelectTrain('slt', 'slt_sprinter')}
              className={`group text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                !isVirm
                  ? 'border-[#003082] bg-white/85 ring-2 ring-[#003082]/25 shadow-sm'
                  : 'border-slate-900/15 bg-white/60 hover:bg-white/85'
              }`}
            >
              <div className="relative h-16 w-full bg-slate-200 overflow-hidden">
                {!sltImgError ? (
                  <img
                    src={SLT_PHOTO_PATH}
                    alt="NS SLT Sprinter"
                    referrerPolicy="no-referrer"
                    onError={() => setSltImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#003082]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <span className="absolute bottom-1 left-2 text-xs font-bold text-white">
                  NS SLT Sprinter
                </span>
              </div>
              <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-800">
                SLT-4 &amp; SLT-6 · Koppelbaar t/m 16 bakken
              </div>
            </button>

            <button
              type="button"
              data-testid="select-train-virm"
              onClick={() =>
                onSelectTrain(
                  'virm',
                  livery === 'virm_classic' ? 'virm_classic' : 'virm_flow',
                )
              }
              className={`group text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                isVirm
                  ? 'border-[#003082] bg-white/85 ring-2 ring-[#003082]/25 shadow-sm'
                  : 'border-slate-900/15 bg-white/60 hover:bg-white/85'
              }`}
            >
              <div className="relative h-16 w-full bg-slate-200 overflow-hidden">
                {!virmImgError ? (
                  <img
                    src={VIRM_PHOTO_PATH}
                    alt="NS VIRM Double-Decker"
                    referrerPolicy="no-referrer"
                    onError={() => setVirmImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#003082]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <span className="absolute top-1 right-1.5 px-1.5 py-0.5 rounded bg-[#FFC917] text-slate-950 text-[10px] font-extrabold uppercase tracking-wide">
                  Intercity
                </span>
                <span className="absolute bottom-1 left-2 text-xs font-bold text-white">
                  NS VIRM Dubbeldekker
                </span>
              </div>
              <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-800">
                4 Dubbeldeks bakken · Ut ↔ Ht Direct
              </div>
            </button>
          </div>
        </div>

        {/* VIRM Intercity Livery Picker OR SLT Trein Samensteller */}
        {isVirm ? (
          <div
            data-testid="virm-configurator"
            className="mb-3 rounded-lg bg-white/65 border border-slate-900/15 p-2.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-extrabold text-[#003082]">
                NS VIRM-4 Dubbeldekker · Uitvoering
              </span>
              <span className="font-mono-tabular text-[11px] font-bold text-slate-700">
                4 bakken · 104 m · {spec.passengerCapacity} pax · 140 km/u
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="livery-virm-flow"
                onClick={() => onSelectTrain('virm', 'virm_flow')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border text-left cursor-pointer ${
                  livery !== 'virm_classic'
                    ? 'bg-[#003082]/90 border-[#003082] text-white'
                    : 'bg-white/70 border-slate-900/15 text-slate-800 hover:bg-white/90'
                }`}
              >
                NS Flow (Modern Geel/Wit)
              </button>
              <button
                type="button"
                data-testid="livery-virm-classic"
                onClick={() => onSelectTrain('virm', 'virm_classic')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border text-left cursor-pointer ${
                  livery === 'virm_classic'
                    ? 'bg-[#FFC917]/95 border-amber-700/45 text-slate-950'
                    : 'bg-white/70 border-slate-900/15 text-slate-800 hover:bg-white/90'
                }`}
              >
                NS Klassiek (Geel / Blauw)
              </button>
            </div>
          </div>
        ) : (
          <div
            data-testid="trein-samensteller"
            className="mb-3 rounded-lg bg-white/65 border border-slate-900/15 p-2.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-extrabold text-[#003082]">
                Trein Samensteller
              </span>
              <span
                data-testid="consist-summary"
                className="font-mono-tabular text-[11px] font-bold text-slate-700"
              >
                {layout.totalCars} / {maxAllowedCars} bakken{isScenario1 ? ' (+4 Culemborg)' : ''} · {Math.round(layout.totalLengthM)} m · {spec.passengerCapacity} pax
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              {layout.consist.map((unit, idx) => {
                const label = unit === 'slt4' ? 'SLT-4' : 'SLT-6';
                const canRemove = layout.consist.length > 1;
                return (
                  <React.Fragment key={`${unit}-${idx}`}>
                    {idx > 0 && (
                      <span className="text-[10px] font-bold text-slate-600" aria-hidden="true">
                        +
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!canRemove}
                      onClick={() => handleRemoveUnit(idx)}
                      title={canRemove ? `Verwijder ${label}` : 'Minimaal 1 treinstel vereist'}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-bold border ${
                        canRemove
                          ? 'bg-[#003082]/90 hover:bg-[#003082] border-[#003082] text-white cursor-pointer'
                          : 'bg-[#003082]/90 border-[#003082] text-white cursor-default'
                      }`}
                    >
                      <span>
                        {label} ({getUnitCarCount(unit)})
                      </span>
                      {canRemove && <X className="w-3 h-3 text-[#FFC917]" />}
                    </button>
                  </React.Fragment>
                );
              })}

              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  data-testid="add-slt4"
                  disabled={!canAdd4}
                  onClick={() => handleAddUnit('slt4')}
                  className={`inline-flex items-center gap-0.5 px-2 py-1 rounded text-[11px] font-bold border ${
                    canAdd4
                      ? 'bg-white/75 hover:bg-white border-slate-900/20 text-slate-900 cursor-pointer'
                      : 'bg-white/35 border-slate-900/10 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  <span>SLT-4</span>
                </button>
                <button
                  type="button"
                  data-testid="add-slt6"
                  disabled={!canAdd6}
                  onClick={() => handleAddUnit('slt6')}
                  className={`inline-flex items-center gap-0.5 px-2 py-1 rounded text-[11px] font-bold border ${
                    canAdd6
                      ? 'bg-white/75 hover:bg-white border-slate-900/20 text-slate-900 cursor-pointer'
                      : 'bg-white/35 border-slate-900/10 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  <span>SLT-6</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {CONSIST_PRESETS.map((preset) => {
                const presetCars = preset.units.reduce((sum, u) => sum + getUnitCarCount(u), 0);
                const disabledPreset = presetCars > maxAllowedCars;
                const active =
                  preset.units.length === layout.consist.length &&
                  preset.units.every((u, i) => u === layout.consist[i]);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={disabledPreset}
                    onClick={() => onChangeConsist([...preset.units])}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                      disabledPreset
                        ? 'bg-white/30 text-slate-400 border-slate-900/10 cursor-not-allowed'
                        : active
                          ? 'bg-[#FFC917]/90 text-slate-950 border-amber-700/35 cursor-pointer'
                          : 'bg-white/60 text-slate-800 border-slate-900/15 hover:bg-white/85 cursor-pointer'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Pre-ride only Time of Day Picker */}
        <div className="mb-2.5">
          <div className="text-xs font-bold text-slate-800 mb-1">Tijdstip (alleen vooraf instelbaar)</div>
          <div className="flex flex-wrap gap-1.5">
            {TIME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`time-option-${t.id}`}
                onClick={() => onSelectTimeOfDay(t.id)}
                className={`px-2.5 py-1 rounded text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                  timeOfDay === t.id
                    ? 'bg-[#FFC917]/90 text-slate-950 border-amber-700/35'
                    : 'bg-white/62 text-slate-800 border-slate-900/15 hover:bg-white/85'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pre-ride only Weather Picker */}
        <div className="mb-3">
          <div className="text-xs font-bold text-slate-800 mb-1">Weertype (alleen vooraf instelbaar)</div>
          <div className="flex flex-wrap gap-1.5">
            {WEATHER_OPTIONS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWeather(w.id)}
                className={`px-2.5 py-1 rounded text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                  weather === w.id
                    ? 'bg-[#FFC917]/90 text-slate-950 border-amber-700/35'
                    : 'bg-white/62 text-slate-800 border-slate-900/15 hover:bg-white/85'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Action CTA */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-7 py-2.5 rounded-lg bg-[#FFC917]/92 hover:bg-[#FFC917] border border-amber-700/35 text-slate-950 font-display text-xl font-extrabold tracking-wide transition-colors shadow-sm cursor-pointer whitespace-nowrap"
          >
            Start Rit
          </button>
        </div>
      </div>

      {/* Single Flat Borderless Light Translucent Control Hint Line */}
      <div className="relative z-10 px-8 md:px-11 py-2 bg-white/60 border-t border-slate-900/10 text-xs font-semibold text-slate-800 font-mono-tabular">
        W/S Gas &amp; Rem · Sleep/←→ Rondkijken · Scroll Zoom · H/J Toeter · F Deuren · K Wissers · L Lichten · I Interieur · N Kaart · C Camera
      </div>
    </div>
  );
};
