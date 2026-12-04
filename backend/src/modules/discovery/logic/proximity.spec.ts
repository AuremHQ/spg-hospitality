import { haversineKm, sortByDistance } from './proximity';

describe('haversineKm', () => {
  it('is zero for the same point', () => {
    expect(haversineKm(28.6315, 77.2167, 28.6315, 77.2167)).toBe(0);
  });
  it('Connaught Place → Mehrauli is roughly 13–15 km', () => {
    // CP (28.6315, 77.2167) to Qutub Minar area (28.5244, 77.1855).
    const km = haversineKm(28.6315, 77.2167, 28.5244, 77.1855);
    expect(km).toBeGreaterThan(11);
    expect(km).toBeLessThan(15);
  });
});

describe('sortByDistance', () => {
  const near = { name: 'near', latitude: 28.6315, longitude: 77.2167 };
  const far = { name: 'far', latitude: 28.5244, longitude: 77.1855 };
  const unlocated = { name: 'unlocated', latitude: null, longitude: null };

  it('sorts nearest first and returns distances', () => {
    const sorted = sortByDistance([far, near], 28.6315, 77.2167);
    expect(sorted[0].item.name).toBe('near');
    expect(sorted[0].distance_km).toBe(0);
    expect(sorted[1].item.name).toBe('far');
    expect(sorted[1].distance_km as number).toBeGreaterThan(0);
  });
  it('null-location restaurants sort last with distance null', () => {
    const sorted = sortByDistance([unlocated, far, near], 28.6315, 77.2167);
    expect(sorted.map((s) => s.item.name)).toEqual(['near', 'far', 'unlocated']);
    expect(sorted[2].distance_km).toBeNull();
  });
  it('does not mutate the input array', () => {
    const input = [far, near];
    sortByDistance(input, 28.6315, 77.2167);
    expect(input[0].name).toBe('far');
  });
  it('keeps original order for equal distances', () => {
    const a = { name: 'a', latitude: 28.6315, longitude: 77.2167 };
    const b = { name: 'b', latitude: 28.6315, longitude: 77.2167 };
    expect(sortByDistance([a, b], 28.6315, 77.2167).map((s) => s.item.name)).toEqual(['a', 'b']);
  });
});
