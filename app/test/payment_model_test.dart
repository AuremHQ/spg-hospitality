import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/call_model.dart';
import 'package:spg_hospitality/models/payment_model.dart';

void main() {
  group('Payment.fromJson', () {
    test('parses the contract shape', () {
      final payment = Payment.fromJson(<String, dynamic>{
        'id': 'p-1',
        'bookingId': 'b-fit-1',
        'restaurantId': 'r-moets',
        'restaurantName': 'Moets Since 1965',
        'amount': 1250,
        'method': 'UPI',
        'utr': '123456789012',
        'status': 'pending',
        'recordedAt': '2026-12-06T14:32:00.000Z',
      });

      expect(payment.id, 'p-1');
      expect(payment.amount, 1250);
      expect(payment.amountLabel, '₹1250');
      expect(payment.utr, '123456789012');
      expect(payment.isPending, isTrue);
      expect(payment.isConfirmed, isFalse);
      expect(payment.statusLabel, 'Pending — restaurant to confirm');
      expect(payment.restaurantLabel, 'Moets Since 1965');
    });

    test('accepts the Gemini spec spellings and upper-case status', () {
      final payment = Payment.fromJson(<String, dynamic>{
        'transaction_id': 'p-9',
        'booking_id': 'b-fit-1',
        'partner_id': 'r-moets',
        'gross_amount': 2000,
        'upi_ref_number': '999988887777',
        'settlement_status': 'PENDING',
        'createdAt': '2026-12-06T14:32:00.000Z',
      });

      expect(payment.id, 'p-9');
      expect(payment.amount, 2000);
      expect(payment.utr, '999988887777');
      expect(payment.status, 'pending');
    });

    test('confirmed / disputed / refunded labels', () {
      Payment withStatus(String status) => Payment(
        id: 'p-x',
        bookingId: 'b-1',
        restaurantId: 'r-1',
        amount: 100,
        utr: '123456789012',
        status: status,
        recordedAt: '2026-12-06T14:32:00.000Z',
      );

      expect(withStatus('confirmed').statusLabel, 'Confirmed');
      expect(withStatus('disputed').statusLabel, 'Disputed');
      expect(withStatus('refunded').statusLabel, 'Refunded');
      expect(withStatus('confirmed').isConfirmed, isTrue);
      expect(withStatus('disputed').isDisputed, isTrue);
    });
  });

  group('PaymentSummary', () {
    test('computes totals from the rows when there is no summary', () {
      const payments = <Payment>[
        Payment(
          id: 'p-1',
          bookingId: 'b-1',
          restaurantId: 'r-1',
          amount: 800,
          utr: '111122223333',
          status: 'pending',
          recordedAt: '2026-12-06T14:32:00.000Z',
        ),
        Payment(
          id: 'p-2',
          bookingId: 'b-1',
          restaurantId: 'r-1',
          amount: 1200,
          utr: '444455556666',
          status: 'confirmed',
          recordedAt: '2026-12-06T14:35:00.000Z',
        ),
      ];
      final summary = PaymentSummary.fromItems(
        payments,
        billAmount: 2500,
      );

      expect(summary.totalRecorded, 2000);
      expect(summary.totalConfirmed, 1200);
      expect(summary.totalPending, 800);
      expect(summary.remaining, 1300);
      expect(summary.billKnown, isTrue);
      expect(summary.isFullyPaid, isFalse);
    });

    test('remaining is null when the bill is unknown', () {
      const payments = <Payment>[
        Payment(
          id: 'p-1',
          bookingId: 'b-1',
          restaurantId: 'r-1',
          amount: 500,
          utr: '111122223333',
          status: 'confirmed',
          recordedAt: '2026-12-06T14:32:00.000Z',
        ),
      ];
      final summary = PaymentSummary.fromItems(payments);

      expect(summary.billKnown, isFalse);
      expect(summary.remaining, isNull);
      expect(summary.isFullyPaid, isFalse);
    });

    test('fully paid when confirmed payments cover the bill', () {
      final summary = PaymentSummary.fromJson(<String, dynamic>{
        'billAmount': 1000,
        'totalRecorded': 1000,
        'totalConfirmed': 1000,
        'totalPending': 0,
        'totalDisputed': 0,
      });

      expect(summary.isFullyPaid, isTrue);
      expect(summary.remaining, 0);
    });
  });

  group('validators', () {
    test('amount must be whole rupees above zero', () {
      expect(validatePaymentAmount(null), isNotNull);
      expect(validatePaymentAmount(''), isNotNull);
      expect(validatePaymentAmount('0'), 'Amount must be more than ₹0');
      expect(validatePaymentAmount('-5'), 'Amount must be more than ₹0');
      expect(validatePaymentAmount('12.5'), isNotNull);
      expect(validatePaymentAmount('abc'), isNotNull);
      expect(validatePaymentAmount('1250'), isNull);
    });

    test('UTR must be exactly 12 digits', () {
      expect(validateUtr(null), isNotNull);
      expect(validateUtr(''), isNotNull);
      expect(validateUtr('12345678901'), 'UTR is 12 digits long');
      expect(validateUtr('1234567890123'), 'UTR is 12 digits long');
      expect(validateUtr('12345678901a'), 'UTR is digits only');
      expect(validateUtr('123456789012'), isNull);
    });
  });

  group('CreatePaymentRequest', () {
    test('sends amount + utr, screenshotUrl stays null without upload', () {
      const request = CreatePaymentRequest(amount: 1250, utr: '123456789012');
      expect(request.toJson(), <String, dynamic>{
        'amount': 1250,
        'utr': '123456789012',
        'screenshotUrl': null,
      });
    });
  });

  group('RestaurantCall', () {
    test('duration labels', () {
      RestaurantCall withDuration(int? seconds) => RestaurantCall(
        id: 'c-1',
        restaurantId: 'r-1',
        startTime: '2026-12-05T13:05:00.000Z',
        durationSeconds: seconds,
        outcome: 'connected',
      );

      expect(withDuration(null).durationLabel, 'Did not connect');
      expect(withDuration(45).durationLabel, '45 sec');
      expect(withDuration(60).durationLabel, '1 min');
      expect(withDuration(125).durationLabel, '2 min 5 sec');
    });

    test('outcome labels', () {
      RestaurantCall withOutcome(String outcome) => RestaurantCall(
        id: 'c-1',
        restaurantId: 'r-1',
        startTime: '2026-12-05T13:05:00.000Z',
        outcome: outcome,
      );

      expect(withOutcome('connected').outcomeLabel, 'Connected');
      expect(withOutcome('missed').outcomeLabel, 'Missed');
      expect(withOutcome('voicemail').outcomeLabel, 'Voicemail');
      expect(withOutcome('connected').wasConnected, isTrue);
    });
  });

  group('CallNumber', () {
    test('dials the pooled number when the provider is up', () {
      const number = CallNumber(
        pooledNumber: '+91-11-4000-0001',
        providerAvailable: true,
      );
      expect(number.numberToDial, '+91-11-4000-0001');
      expect(number.hasFallback, isFalse);
    });

    test('dials the fallback number when the provider is down', () {
      const number = CallNumber(
        pooledNumber: '+91-11-4000-0001',
        providerAvailable: false,
        fallbackNumber: '+91-9811000000',
      );
      expect(number.numberToDial, '+91-9811000000');
      expect(number.hasFallback, isTrue);
    });
  });
}
