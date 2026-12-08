import React from 'react';
import { getTrainSpec, getUpgradeCost, getUpgradedTrainStats, VIRM_UNLOCK_COST } from '../game/storage';
import type { EngineUpgrades, TrainLiveryId, TrainModelId } from '../game/types';

interface UpgradeModalProps {
  upgrades: EngineUpgrades;
  selectedTrain: TrainModelId;
  selectedLivery: TrainLiveryId;
  onUpgradeStat: (key: 'tractionLevel' | 'brakeLevel' | 'topSpeedLevel' | 'comfortLevel') => void;
  onUnlockVirm: () => void;
  onSelectTrain: (model: TrainModelId, livery: TrainLiveryId) => void;
  onClose: () => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  upgrades,
  selectedTrain,
  selectedLivery,
  onUpgradeStat,
  onUnlockVirm,
  onSelectTrain,
  onClose,
}) => {
  const spec = getTrainSpec(selectedTrain, selectedLivery);
  const stats = getUpgradedTrainStats(spec, upgrades);

  const items: Array<{
    key: 'tractionLevel' | 'brakeLevel' | 'topSpeedLevel' | 'comfortLevel';
    title: string;
    detail: string;
    currentVal: string;
  }> = [
    {
      key: 'tractionLevel',
      title: 'Traction Motor Output',
      detail: 'Increases kW pull out of Utrecht Centraal and up the Lek Bridge ramp',
      currentVal: `${Math.round(stats.powerW / 1000)} kW`,
    },
    {
      key: 'brakeLevel',
      title: 'Regenerative & Disc Brakes',
      detail: 'Shorter stopping distances at platforms and wet-rail stability',
      currentVal: `${Math.round(stats.brakeForceN / 1000)} kN`,
    },
    {
      key: 'topSpeedLevel',
      title: 'ATB Speed Governor',
      detail: 'Raises maximum governed cruising speed (+10 km/h per tier)',
      currentVal: `${stats.maxSpeedKmh} km/h`,
    },
    {
      key: 'comfortLevel',
      title: 'Wide Doors & Passenger Comfort',
      detail: 'Faster station boarding and higher fare credits per passenger',
      currentVal: `${Math.round(stats.boardingSpeedMult * 100)}% speed`,
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl bg-[#091731] border border-[#244685] rounded-xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-700 pb-4 mb-5">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-white tracking-wide">
              Utrecht Rail Depot &amp; Upgrades
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Active Rolling Stock: {spec.name} · Earn Credits from accurate station stops and crossing safety
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase text-slate-400 font-semibold">Available Credits</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#FFC917]">
              €{upgrades.credits}
            </div>
          </div>
        </div>

        {/* Engine Upgrade Rows */}
        <div className="space-y-3 mb-6">
          {items.map((item) => {
            const level = upgrades[item.key];
            const cost = getUpgradeCost(level);
            const maxed = level >= 5;
            const canAfford = upgrades.credits >= cost && !maxed;

            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 bg-[#0d2044] border border-slate-700/80 rounded-lg px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-white text-sm">{item.title}</span>
                    <span className="font-mono-tabular text-xs text-sky-300">
                      Tier {level}/5 · {item.currentVal}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">{item.detail}</p>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onUpgradeStat(item.key)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    maxed
                      ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-700 cursor-default'
                      : canAfford
                        ? 'bg-[#FFC917] hover:bg-[#ffd647] text-[#061229] cursor-pointer'
                        : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  {maxed ? 'Maxed' : `Upgrade · €${cost}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Fleet Unlock: NS VIRM Double-Decker */}
        <div className="bg-[#0d2044] border border-[#2c5399] rounded-lg p-4 mb-6 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-white">
              NS VIRM Dubbeldekker (Classic &amp; NS Flow Livery)
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              2,200 kW Intercity double-decker carrying up to 420 passengers with +40% ticket fare bonus.
            </p>
          </div>
          {upgrades.unlockedVirm ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectTrain('virm', 'virm_classic')}
                className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  selectedTrain === 'virm' && selectedLivery === 'virm_classic'
                    ? 'bg-[#FFC917] text-[#061229]'
                    : 'bg-[#142c59] text-white border border-slate-600'
                }`}
              >
                Use Classic
              </button>
              <button
                type="button"
                onClick={() => onSelectTrain('virm', 'virm_flow')}
                className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  selectedTrain === 'virm' && selectedLivery === 'virm_flow'
                    ? 'bg-[#FFC917] text-[#061229]'
                    : 'bg-[#142c59] text-white border border-slate-600'
                }`}
              >
                Use Flow
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={upgrades.credits < VIRM_UNLOCK_COST}
              onClick={onUnlockVirm}
              className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${
                upgrades.credits >= VIRM_UNLOCK_COST
                  ? 'bg-[#FFC917] hover:bg-[#ffd647] text-[#061229] cursor-pointer'
                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
              }`}
            >
              Unlock VIRM · €{VIRM_UNLOCK_COST}
            </button>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-lg bg-[#003082] hover:bg-[#0040ad] text-white text-sm font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
