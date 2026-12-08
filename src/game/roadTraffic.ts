export interface RoadCarState {
  lane: 1 | -1;
  posM: number;
  speedMs: number;
  maxSpeedMs: number;
  colorIndex: number;
  isVan: boolean;
}

export interface RoadTrafficTrack {
  id: string;
  halfLengthM: number;
  laneOffsetM: number;
  crossingId: string | null;
  stopOffsetM: number;
  cars: RoadCarState[];
}

export function createRoadCarTrack(opts: {
  id: string;
  halfLengthM: number;
  laneOffsetM: number;
  crossingId?: string | null;
  stopOffsetM?: number;
  carCount: number;
  seed?: number;
  initialSpeedMs?: number;
}): RoadTrafficTrack {
  const count = Math.max(0, opts.carCount);
  const cars: RoadCarState[] = [];
  let s = (opts.seed ?? 101) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  const span = opts.halfLengthM * 2;
  for (let i = 0; i < count; i++) {
    const lane: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const laneIdx = Math.floor(i / 2);
    const laneCount = Math.max(1, Math.ceil(count / 2));
    const slot = -opts.halfLengthM + ((laneIdx + 0.5) / laneCount) * span;
    let posM = slot + (rand() - 0.5) * Math.min(24, (span / laneCount) * 0.4);
    // Keep newly spawned cars outside AHOB crossing track deck itself
    if (opts.crossingId && Math.abs(posM) < (opts.stopOffsetM ?? 11) + 4) {
      posM = lane * -((opts.stopOffsetM ?? 11) + 12 + rand() * 14);
    }
    const maxSpeedMs = 12.5 + rand() * 5.0; // ~45..63 km/h realistic Dutch local road speeds
    cars.push({
      lane,
      posM,
      speedMs: opts.initialSpeedMs ?? maxSpeedMs * 0.85,
      maxSpeedMs,
      colorIndex: Math.floor(rand() * 8),
      isVan: rand() > 0.78,
    });
  }

  return {
    id: opts.id,
    halfLengthM: opts.halfLengthM,
    laneOffsetM: opts.laneOffsetM,
    crossingId: opts.crossingId ?? null,
    stopOffsetM: opts.stopOffsetM ?? 10,
    cars,
  };
}

/**
 * Advances all vehicles along a two-lane road segment.
 * When a linked AHOB crossing is closing or closed (`barrierClosedRatio > 0.05`),
 * approaching cars decelerate and queue cleanly behind the stop line without overlapping.
 */
export function stepRoadTrafficTrack(
  track: RoadTrafficTrack,
  dt: number,
  barrierClosedRatio: number,
): void {
  if (dt <= 0 || track.cars.length === 0) return;

  const mustStopForCrossing = Boolean(track.crossingId) && barrierClosedRatio > 0.05;
  const stopLineSigned = -(track.stopOffsetM + 2.4); // Car front bumper stops safely outside barrier
  const minCarCenterGap = 7.2; // 4.4m car + 2.8m following cushion

  for (const laneDir of [1, -1] as const) {
    const laneCars = track.cars.filter((c) => c.lane === laneDir);
    if (laneCars.length === 0) continue;

    // Sort front-most to rear-most along driving direction
    laneCars.sort((a, b) => laneDir * b.posM - laneDir * a.posM);

    for (let i = 0; i < laneCars.length; i++) {
      const car = laneCars[i];
      const signedPos = laneDir * car.posM;
      let targetSpeed = car.maxSpeedMs;

      // 1. Respect closed/closing AHOB crossing barriers if approaching from behind the stop line
      if (mustStopForCrossing && signedPos <= stopLineSigned + 0.5) {
        const distToStop = Math.max(0, stopLineSigned - signedPos);
        if (distToStop <= 0.3) {
          targetSpeed = 0;
        } else if (distToStop < 62) {
          targetSpeed = Math.min(targetSpeed, Math.sqrt(2 * 3.8 * Math.max(0, distToStop - 0.2)));
        }
      }

      // 2. Respect lead vehicle in same lane (queuing cleanly behind stopped cars)
      if (i > 0) {
        const lead = laneCars[i - 1];
        const centerGap = laneDir * lead.posM - signedPos;
        if (centerGap > 0 && centerGap < 38) {
          if (centerGap <= minCarCenterGap) {
            targetSpeed = 0;
          } else {
            const availGap = centerGap - minCarCenterGap;
            const followCap = lead.speedMs + Math.sqrt(2 * 3.5 * availGap);
            targetSpeed = Math.min(targetSpeed, followCap);
          }
        }
      }

      // Smooth longitudinal acceleration & braking
      if (car.speedMs < targetSpeed) {
        car.speedMs = Math.min(targetSpeed, car.speedMs + 4.2 * dt);
      } else {
        car.speedMs = Math.max(targetSpeed, car.speedMs - 8.2 * dt);
      }

      let nextSigned = signedPos + car.speedMs * dt;

      // Hard safety clamp at stop line & car ahead so vehicles never creep onto tracks or overlap
      if (mustStopForCrossing && signedPos <= stopLineSigned + 0.5 && nextSigned > stopLineSigned) {
        nextSigned = stopLineSigned;
        car.speedMs = 0;
      }
      if (i > 0) {
        const leadNextSigned = laneDir * laneCars[i - 1].posM;
        if (leadNextSigned - nextSigned < minCarCenterGap && leadNextSigned > signedPos) {
          nextSigned = Math.max(signedPos, leadNextSigned - minCarCenterGap);
          car.speedMs = Math.min(car.speedMs, laneCars[i - 1].speedMs);
        }
      }

      car.posM = laneDir * nextSigned;

      // Wrap off-horizon cleanly back to the far incoming end of the road
      if (laneDir === 1 && car.posM > track.halfLengthM) {
        const rearmostPos = laneCars[laneCars.length - 1].posM;
        car.posM = Math.min(-track.halfLengthM, rearmostPos - minCarCenterGap * 2.5);
      } else if (laneDir === -1 && car.posM < -track.halfLengthM) {
        const rearmostPos = laneCars[laneCars.length - 1].posM;
        car.posM = Math.max(track.halfLengthM, rearmostPos + minCarCenterGap * 2.5);
      }
    }
  }
}
