import { automaticBaseCost, commercialRound, costFromSource, costTrend, marginFromPrice, parseAmount, priceFromCost } from './price-update-calc';

describe('price update calc', () => {
  it('uses the published base cost, then the last purchase', () => {
    expect(automaticBaseCost(900, 500, 880)).toBe(900);
    expect(automaticBaseCost(null, 500, 900)).toBe(500);
    expect(automaticBaseCost(null, null, null)).toBeNull();
  });

  it('marks the last purchase as up or down against the prior one', () => {
    expect(costTrend(500, 900)).toMatchObject({ trendTone: 'down', trendText: '▼ -44.4%' });
    expect(costTrend(900, 500)).toMatchObject({ trendTone: 'up', trendText: '▲ +80.0%' });
    expect(costTrend(500, 500).trendTone).toBe('flat');
    expect(costTrend(500, null).trendTone).toBe('none');
  });

  it('prices like the Excel: box, dozen and pieces per box', () => {
    expect(priceFromCost(280, 32, { cost_divisor: 1, rounding: 'cost_unit' })).toBe(370);
    expect(priceFromCost(150, 40, { cost_divisor: 12, rounding: 'unit' })).toBe(18);
    expect(priceFromCost(350, 35, { cost_divisor: 24, rounding: 'cost_unit' })).toBe(19.7917);
    expect(priceFromCost(20, 15, null, 12, 1)).toBe(276);
    expect(commercialRound(202.5)).toBe(205);
  });

  it('takes the kilo cost from the box', () => {
    expect(costFromSource(280, 'divide', 9.4)).toBe(29.7872);
    expect(costFromSource(100, 'multiply', 2.2)).toBe(220);
    expect(costFromSource(29.7872, 'add', 6)).toBe(29.7872);
  });

  it('reads the margin back from a price, for the box and for the kilo', () => {
    expect(marginFromPrice(350, 280)).toBe(25);
    expect(marginFromPrice(18, 150, 12)).toBe(44);
    expect(marginFromPrice(276, 20, 1, 12, 1)).toBe(15);
    expect(marginFromPrice(37.23, 29.7872)).toBe(25);
    expect(marginFromPrice(10, 0)).toBeNull();
  });

  it('accepts a division as in Excel', () => {
    expect(parseAmount('375/9.4')).toBe(39.8936);
    expect(parseAmount('375/0')).toBe('invalid');
    expect(parseAmount('$1,250.50')).toBe(1250.5);
  });
});
