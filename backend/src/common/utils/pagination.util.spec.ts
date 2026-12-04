import { offsetOf, paginate, parsePagination } from './pagination.util';

describe('pagination.util', () => {
  it('defaults to page 1, limit 20', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 20 });
  });

  it('caps the limit at 100 and floors bad input', () => {
    expect(parsePagination({ page: '0', limit: '500' })).toEqual({ page: 1, limit: 100 });
    expect(parsePagination({ page: 'abc', limit: '-3' })).toEqual({ page: 1, limit: 20 });
  });

  it('computes offsets and totals', () => {
    expect(offsetOf({ page: 3, limit: 20 })).toBe(40);
    const result = paginate([1, 2], 45, { page: 2, limit: 20 });
    expect(result.totalPages).toBe(3);
    expect(result.total).toBe(45);
  });
});
