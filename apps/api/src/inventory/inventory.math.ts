export function convertPacksToLooseUnits(
  packQuantity: number,
  looseUnitsPerPack: number,
): number {
  if (
    !Number.isFinite(packQuantity) ||
    !Number.isFinite(looseUnitsPerPack) ||
    packQuantity < 0 ||
    looseUnitsPerPack < 0
  ) {
    throw new Error('Pack and loose-units-per-pack must be non-negative numbers');
  }
  return packQuantity * looseUnitsPerPack;
}

export function convertLooseUnitsToPacks(
  looseUnits: number,
  looseUnitsPerPack: number,
): { packs: number; remainderLoose: number } {
  if (
    !Number.isFinite(looseUnits) ||
    !Number.isFinite(looseUnitsPerPack) ||
    looseUnits < 0 ||
    looseUnitsPerPack <= 0
  ) {
    throw new Error(
      'Loose units must be non-negative and loose-units-per-pack must be > 0',
    );
  }
  return {
    packs: Math.floor(looseUnits / looseUnitsPerPack),
    remainderLoose: looseUnits % looseUnitsPerPack,
  };
}
