import { NotFoundException } from '@nestjs/common';
import { NotificationsAdminService } from './notifications-admin.service';
import { TEMPLATES } from './notifications.templates';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
  } as unknown as MockRepo;
}

describe('NotificationsAdminService (merge fix)', () => {
  let overrides: MockRepo;
  let budgets: MockRepo;
  let notifications: MockRepo;
  let service: NotificationsAdminService;

  beforeEach(() => {
    overrides = mockRepo();
    budgets = mockRepo();
    notifications = mockRepo();
    overrides.find.mockResolvedValue([]);
    overrides.findOne.mockResolvedValue(null);
    budgets.find.mockResolvedValue([]);
    budgets.findOne.mockResolvedValue(null);
    notifications.find.mockResolvedValue([]);
    service = new NotificationsAdminService(
      overrides as never,
      budgets as never,
      notifications as never,
    );
  });

  describe('templates', () => {
    it('lists every template in code, with the base text when there is no override', async () => {
      const listed = await service.listTemplates();
      expect(listed).toHaveLength(Object.keys(TEMPLATES).length);
      const assigned = listed.find((t) => t.key === 'trip_assigned');
      expect(assigned?.text).toContain('Your trip on {date} is assigned');
      expect(assigned?.updatedAt).toBeNull();
    });

    it('an override replaces the text and shows up in the list', async () => {
      overrides.find.mockResolvedValue([
        { key: 'trip_assigned', text: 'Custom text', updatedAt: new Date('2026-12-04T10:00:00Z') },
      ]);
      const listed = await service.listTemplates();
      expect(listed.find((t) => t.key === 'trip_assigned')).toMatchObject({
        text: 'Custom text',
        updatedAt: '2026-12-04T10:00:00.000Z',
      });
    });

    it('update stores the override; unknown keys 404', async () => {
      overrides.findOne.mockResolvedValue(null);
      const saved = await service.updateTemplate('trip_assigned', 'New text');
      expect(saved).toMatchObject({ key: 'trip_assigned', text: 'New text' });
      expect(overrides.save).toHaveBeenCalledWith(
        expect.objectContaining({ key: 'trip_assigned', text: 'New text' }),
      );
      await expect(service.updateTemplate('no_such_template', 'x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('effectiveText renders the override when one exists, else the base text', async () => {
      expect(
        await service.effectiveText('trip_assigned', {
          date: '2027-01-15',
          type: 'driver',
          id: 't-1',
        }),
      ).toBe('Your trip on 2027-01-15 is assigned — your driver is on the way. Trip t-1.');
      overrides.findOne.mockResolvedValue({ key: 'trip_assigned', text: 'Hi {type} on {date}.' });
      expect(
        await service.effectiveText('trip_assigned', {
          date: '2027-01-15',
          type: 'driver',
          id: 't-1',
        }),
      ).toBe('Hi driver on 2027-01-15.');
      await expect(service.effectiveText('no_such_template', {})).rejects.toThrow(
        'Unknown notification template',
      );
    });
  });

  describe('budgets', () => {
    it('empty budgets are null caps with zero used', async () => {
      const got = await service.getBudgets(new Date('2026-12-04T12:00:00Z'));
      expect(got).toMatchObject({
        whatsappMonthly: null,
        smsMonthly: null,
        pushMonthly: null,
        emailMonthly: null,
        whatsappUsed: 0,
        smsUsed: 0,
        pushUsed: 0,
        emailUsed: 0,
      });
    });

    it('counts sent/delivered/read this month per channel', async () => {
      notifications.find.mockResolvedValue([
        { channel: 'whatsapp' },
        { channel: 'whatsapp' },
        { channel: 'sms' },
        { channel: 'push' },
      ]);
      const got = await service.getBudgets(new Date('2026-12-04T12:00:00Z'));
      expect(got.whatsappUsed).toBe(2);
      expect(got.smsUsed).toBe(1);
      expect(got.pushUsed).toBe(1);
      expect(got.emailUsed).toBe(0);
    });

    it('update upserts only the channels given', async () => {
      budgets.findOne.mockResolvedValue(null);
      const got = await service.updateBudgets({ whatsappMonthly: 5000 });
      expect(budgets.save).toHaveBeenCalledWith(
        expect.objectContaining({ channel: 'whatsapp', monthlyCapInr: 5000 }),
      );
      expect(budgets.save).toHaveBeenCalledTimes(1);
      expect(got.whatsappUsed).toBe(0);
    });
  });
});
