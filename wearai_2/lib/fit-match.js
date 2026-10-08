const MATCH_TOLERANCE_CM = 3;
const MATCH_DIMENSIONS = ['chest', 'waist', 'hip'];

function measuredDimensions(measurements) {
    return MATCH_DIMENSIONS
        .map(key => [key, Number(measurements?.[key])])
        .filter(([, value]) => Number.isFinite(value) && value > 0);
}

function matchesGarmentFit(buyer, garmentSize) {
    const targets = measuredDimensions(garmentSize);
    if (targets.length === 0) return false;

    return targets.every(([dimension, target]) => {
        const buyerMeasurement = Number(buyer.body_measurements?.[dimension]);
        return Number.isFinite(buyerMeasurement)
            && buyerMeasurement > 0
            && Math.abs(buyerMeasurement - target) <= MATCH_TOLERANCE_CM;
    });
}

module.exports = { matchesGarmentFit, measuredDimensions };