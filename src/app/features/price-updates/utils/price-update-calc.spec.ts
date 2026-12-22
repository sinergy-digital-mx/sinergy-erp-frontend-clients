import { automaticBaseCost, costTrend } from './price-update-calc';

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
});
