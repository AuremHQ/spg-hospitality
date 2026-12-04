import { renderTemplate, TEMPLATES } from './notifications.templates';

describe('notifications.templates', () => {
  it('renders every template without leaving placeholders', () => {
    const vars = {
      name: 'Teji',
      restaurant: 'Moets',
      hotel: 'Placeholder Hotel — CP',
      date: '2026-12-05',
      time: '19:30',
      checkIn: '2026-12-06',
      checkOut: '2026-12-08',
      id: 'bk_1',
      number: 3,
      minutes: 10,
      amount: 2500,
      code: '123456',
      message: 'hello',
      licence: 'FSSAI',
      type: 'driver',
      by: 'the customer',
    };
    for (const key of Object.keys(TEMPLATES)) {
      const rendered = renderTemplate(key, vars);
      expect(rendered).not.toMatch(/\{\w+\}/);
      expect(rendered.length).toBeGreaterThan(0);
    }
  });

  it('fills the booking confirmation template', () => {
    expect(
      renderTemplate('booking_confirmed', {
        name: 'Teji',
        restaurant: 'Dramz',
        date: '2026-12-05',
        time: '19:30',
        id: 'bk_9',
      }),
    ).toContain('Dramz');
  });

  it('throws for an unknown template', () => {
    expect(() => renderTemplate('nope', {})).toThrow('Unknown notification template');
  });
});
