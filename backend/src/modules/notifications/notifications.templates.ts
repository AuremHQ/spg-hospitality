/**
 * Message templates (blueprint §9). WhatsApp templates must be approved by
 * Meta before use — Phase 4 files them. Placeholders are filled by the
 * notifications service; no free-form WhatsApp text is sent.
 */
export interface TemplateDef {
  key: string;
  text: string;
}

export const TEMPLATES: Record<string, TemplateDef> = {
  booking_created: {
    key: 'booking_created',
    text: 'Hi {name}, your table at {restaurant} is booked for {date} at {time}. Booking {id}.',
  },
  booking_confirmed: {
    key: 'booking_confirmed',
    text: 'Hi {name}, your booking at {restaurant} is confirmed for {date} at {time}. Booking {id}.',
  },
  booking_cancelled: {
    key: 'booking_cancelled',
    text: 'Hi {name}, your booking at {restaurant} for {date} at {time} was cancelled. Booking {id}.',
  },
  booking_reminder: {
    key: 'booking_reminder',
    text: 'Hi {name}, reminder: your table at {restaurant} is today at {time}. Booking {id}.',
  },
  table_ready: {
    key: 'table_ready',
    text: 'Hi {name}, your table at {restaurant} is ready. Please arrive in 10 minutes.',
  },
  waitlist_joined: {
    key: 'waitlist_joined',
    text: 'Hi {name}, you are #{number} on the waitlist at {restaurant}. Estimated wait {minutes} min.',
  },
  payment_recorded: {
    key: 'payment_recorded',
    text: 'Payment of Rs {amount} recorded for booking {id}. The restaurant will confirm receipt.',
  },
  payment_confirmed: {
    key: 'payment_confirmed',
    text: 'Hi {name}, your payment of Rs {amount} for booking {id} is confirmed. Receipt sent by email.',
  },
  payment_disputed: {
    key: 'payment_disputed',
    text: 'A payment dispute was raised for booking {id}. Our team will look into it.',
  },
  booking_call_started: {
    key: 'booking_call_started',
    text: 'SPG Hospitality Booking Call Active — your call to {restaurant} is connecting. Booking {id}.',
  },
  otp: {
    key: 'otp',
    text: 'Your SPG Hospitality login code is {code}. It expires in 10 minutes. Never share it.',
  },
  listing_approved: {
    key: 'listing_approved',
    text: 'Good news — your listing {name} is now live on SPG Hospitality.',
  },
  hotel_booking_created: {
    key: 'hotel_booking_created',
    text: 'Hi {name}, your room at {hotel} is booked for {checkIn} to {checkOut}. Booking {id}.',
  },
  hotel_booking_confirmed: {
    key: 'hotel_booking_confirmed',
    text: 'Hi {name}, your stay at {hotel} is confirmed for {checkIn} to {checkOut}. Booking {id}.',
  },
  hotel_booking_cancelled: {
    key: 'hotel_booking_cancelled',
    text: 'Hi {name}, your booking at {hotel} for {checkIn} to {checkOut} was cancelled. Booking {id}.',
  },
  hotel_checkin_reminder: {
    key: 'hotel_checkin_reminder',
    text: 'Hi {name}, reminder: you check in at {hotel} tomorrow ({checkIn}). Booking {id}.',
  },
  hotel_checkout_reminder: {
    key: 'hotel_checkout_reminder',
    text: 'Hi {name}, reminder: you check out of {hotel} today ({checkOut}). Booking {id}.',
  },
  hotel_review_request: {
    key: 'hotel_review_request',
    text: 'Hi {name}, how was your stay at {hotel}? Please rate it in the app. Booking {id}.',
  },
  test_notification: {
    key: 'test_notification',
    text: 'SPG Hospitality test notification: {message}',
  },
  trip_assigned: {
    key: 'trip_assigned',
    text: 'Your trip on {date} is assigned — your {type} is on the way. Trip {id}.',
  },
  trip_cancelled: {
    key: 'trip_cancelled',
    text: 'Your trip on {date} was cancelled by your {type}. We will help you find a replacement. Trip {id}.',
  },
  trip_cancelled_by_customer: {
    key: 'trip_cancelled_by_customer',
    text: 'The trip on {date} was cancelled by {by}. Trip {id}.',
  },
  trip_completed: {
    key: 'trip_completed',
    text: 'Your trip on {date} is complete — please rate your {type} in the app. Trip {id}.',
  },
  trip_sos: {
    key: 'trip_sos',
    text: 'SOS raised on trip {id} ({date}). Please check on the traveller now.',
  },
  licence_suspended: {
    key: 'licence_suspended',
    text: 'Restaurant {name} was suspended: {licence} licence expired on {date}. Please renew the licence to restore the listing.',
  },
};

export function renderTemplate(key: string, vars: Record<string, string | number>): string {
  const template = TEMPLATES[key];
  if (!template) throw new Error(`Unknown notification template: ${key}`);
  return template.text.replace(/\{(\w+)\}/g, (_match, name: string) =>
    name in vars ? String(vars[name]) : `{${name}}`,
  );
}

/** Channel order for urgent messages (blueprint §9): push → WhatsApp → SMS. */
export const URGENT_CHANNEL_ORDER = ['push', 'whatsapp', 'sms'] as const;
/** Non-urgent messages: WhatsApp or email is enough. */
export const NON_URGENT_CHANNELS = ['whatsapp', 'email'] as const;
