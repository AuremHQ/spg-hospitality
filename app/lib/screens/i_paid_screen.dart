import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

import '../design_tokens.dart';
import '../models/booking_model.dart';
import '../models/hotel_model.dart';
import '../models/payment_model.dart';
import '../services/api_service.dart';
import '../services/hotel_api.dart';
import '../services/payment_api.dart';
import '../widgets/state_views.dart';

/// "I paid" screen — Phase 3, blueprint Section 6.
///
/// The customer has already paid by scanning the restaurant's own UPI
/// QR in a UPI app (Google Pay, PhonePe, Paytm, BHIM). The money went
/// straight to the restaurant — the app never touches it. Here the
/// customer records the payment: the amount and the 12-digit UTR from
/// the UPI app, plus an optional payment screenshot.
///
/// Validation: amount must be whole rupees above ₹0; UTR must be
/// exactly 12 digits. A typed UTR proves nothing by itself — the
/// payment stays "pending" until the restaurant confirms receipt.
///
/// Bill split: one share at a time. After a share is recorded, the
/// screen shows the updated totals and offers "Add another share", so
/// each person at the table records their own share on the same
/// booking. The summary strip at the top shows recorded vs confirmed
/// vs remaining against the bill.
///
/// Screenshot: there is NO upload endpoint yet, so the picked image is
/// kept only as a local file path on this device (shown by name) and is
/// NOT sent to the backend — no fake upload call is invented. See the
/// TODO below. When the upload endpoint lands, upload first and pass
/// the returned URL as `screenshotUrl`.
class IPaidScreen extends StatefulWidget {
  const IPaidScreen({
    super.key,
    this.booking,
    this.hotelBooking,
    this.hotelName,
    this.api,
    this.hotelApi,
    this.pickScreenshot,
  }) : assert(
          booking != null || hotelBooking != null,
          'IPaidScreen needs a table booking or a hotel booking.',
        );

  /// Table booking (Phase 3). Exactly one of [booking] /
  /// [hotelBooking] is set.
  final Booking? booking;

  /// Hotel booking (Phase 5, Option A QR-direct — blueprint
  /// Section 8). When set, the screen records the payment via
  /// POST /hotel-bookings/:id/payments instead of the table-booking
  /// endpoint, and the copy says "hotel" instead of "restaurant".
  /// There is no hotel payment-history endpoint yet, so hotel mode
  /// shows the stay total instead of a recorded/confirmed summary.
  final HotelBooking? hotelBooking;

  /// Hotel display name, used in hotel mode.
  final String? hotelName;

  /// Injected for widget tests; defaults to the real [ApiService].
  final PaymentApi? api;

  /// Injected for widget tests; defaults to the real [ApiService].
  final HotelApi? hotelApi;

  /// Picks a screenshot image and returns its local path, or null when
  /// the customer cancels. Defaults to the gallery image picker.
  /// Injected so widget tests can fake a pick without a camera roll.
  final Future<String?> Function()? pickScreenshot;

  @override
  State<IPaidScreen> createState() => _IPaidScreenState();
}

class _IPaidScreenState extends State<IPaidScreen> {
  PaymentApi get _api => widget.api ?? ApiService.instance;

  HotelApi get _hotelApi => widget.hotelApi ?? ApiService.instance;

  /// True when recording a payment on a hotel booking (Phase 5).
  bool get _hotelMode => widget.hotelBooking != null;

  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _utrController = TextEditingController();

  BookingPayments? _history;
  bool _loadingHistory = true;
  String? _historyError;
  String? _screenshotPath;
  bool _submitting = false;
  Payment? _lastRecorded;

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _utrController.dispose();
    super.dispose();
  }

  Future<void> _loadHistory() async {
    // Hotel mode: no GET /hotel-bookings/:id/payments endpoint exists
    // yet, so there is no history to load — the stay total is shown
    // instead (see build). Never invent recorded payments.
    if (_hotelMode) {
      setState(() => _loadingHistory = false);
      return;
    }
    setState(() {
      _loadingHistory = true;
      _historyError = null;
    });
    try {
      final history = await _api.getBookingPayments(widget.booking!.id);
      if (!mounted) return;
      setState(() {
        _history = history;
        _loadingHistory = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loadingHistory = false;
        _historyError = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loadingHistory = false;
        _historyError = 'No connection. Check your internet and try again.';
      });
    }
  }

  Future<String?> _defaultPickScreenshot() async {
    final picked = await ImagePicker().pickImage(
      source: ImageSource.gallery,
    );
    return picked?.path;
  }

  Future<void> _attachScreenshot() async {
    final pick = widget.pickScreenshot ?? _defaultPickScreenshot;
    try {
      final path = await pick();
      if (path == null || !mounted) return;
      setState(() => _screenshotPath = path);
    } on Object {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not pick the screenshot. Try again.'),
        ),
      );
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    try {
      // TODO(screenshot-upload): there is no upload endpoint yet, so
      // the picked screenshot's local path is NOT sent — the backend
      // cannot store a file path from this device. When the upload
      // endpoint lands, upload the file at _screenshotPath first and
      // pass the returned URL as screenshotUrl in the request below.
      // Do NOT invent an upload call before then.
      final payment = _hotelMode
          ? await _hotelApi.recordHotelPayment(
              widget.hotelBooking!.id,
              CreatePaymentRequest(
                amount: int.parse(_amountController.text.trim()),
                utr: _utrController.text.trim(),
              ),
            )
          : await _api.createPayment(
              widget.booking!.id,
              CreatePaymentRequest(
                amount: int.parse(_amountController.text.trim()),
                utr: _utrController.text.trim(),
              ),
            );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _lastRecorded = payment;
      });
      await _loadHistory();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message)));
    } on Object {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No connection. Check your internet and try again.'),
        ),
      );
    }
  }

  void _addAnotherShare() {
    setState(() {
      _lastRecorded = null;
      _screenshotPath = null;
    });
    _amountController.clear();
    _utrController.clear();
  }

  String get _screenshotName {
    final path = _screenshotPath;
    if (path == null) return '';
    final parts = path.split('/');
    return parts.isEmpty ? path : parts.last;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('I paid')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _hotelMode
                        ? (widget.hotelName ??
                            widget.hotelBooking!.hotelLabel)
                        : widget.booking!.restaurantLabel,
                    style: SpgTokens.headingSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    _hotelMode
                        ? widget.hotelBooking!.stayLabel
                        : '${widget.booking!.dateLabel} · ${widget.booking!.timeLabel}',
                    style: SpgTokens.bodyMuted,
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  Text(
                    _hotelMode
                        ? 'Pay by scanning the hotel\'s own QR code in '
                            'your UPI app first — the money goes straight '
                            'to the hotel. Then record the payment here.'
                        : 'Pay by scanning the restaurant\'s own QR code in '
                            'your UPI app first — the money goes straight to the '
                            'restaurant. Then record the payment here.',
                    style: SpgTokens.bodyMuted,
                  ),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            if (_hotelMode)
              Container(
                decoration: SpgTokens.cardDecoration,
                padding: const EdgeInsets.all(SpgTokens.margin),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Total for your stay',
                      style: SpgTokens.headingSmall,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      widget.hotelBooking!.totalLabel,
                      style: SpgTokens.body.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              )
            else if (_loadingHistory)
              const LoadingSkeleton(rows: 1)
            else if (_historyError != null)
              ErrorView(message: _historyError!, onRetry: _loadHistory)
            else if (_history != null)
              _SummaryCard(summary: _history!.summary),
            const SizedBox(height: SpgTokens.gapMedium),
            if (_lastRecorded != null) ...[
              _RecordedCard(
                payment: _lastRecorded!,
                hotelMode: _hotelMode,
                onAddAnother: _addAnotherShare,
                onViewHistory: _hotelMode
                    ? null
                    : () {
                        Navigator.of(context).pushNamed(
                          '/payments',
                          arguments: <String, Object?>{
                            'booking': widget.booking!,
                          },
                        );
                      },
              ),
            ] else ...[
              _PaymentForm(
                formKey: _formKey,
                amountController: _amountController,
                utrController: _utrController,
                screenshotName: _screenshotName,
                onAttachScreenshot: _attachScreenshot,
                submitting: _submitting,
                onSubmit: _submit,
                hotelMode: _hotelMode,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({required this.summary});

  final PaymentSummary summary;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Payments on this booking', style: SpgTokens.headingSmall),
          const SizedBox(height: SpgTokens.gapSmall),
          _SummaryRow(label: 'Recorded', value: '₹${summary.totalRecorded}'),
          _SummaryRow(label: 'Confirmed', value: '₹${summary.totalConfirmed}'),
          if (summary.billKnown) ...[
            _SummaryRow(label: 'Bill total', value: '₹${summary.billAmount}'),
            _SummaryRow(
              label: 'Still to pay',
              value: '₹${summary.remaining ?? 0}',
            ),
          ] else
            const Text(
              'Bill total not set — the restaurant\'s bill is the real '
              'total.',
              style: SpgTokens.caption,
            ),
          if (summary.totalPending > 0)
            const SizedBox(height: 4),
          if (summary.totalPending > 0)
            Text(
              '₹${summary.totalPending} waiting for the restaurant to '
              'confirm.',
              style: SpgTokens.caption,
            ),
        ],
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Expanded(child: Text(label, style: SpgTokens.bodyMuted)),
          Text(
            value,
            style: SpgTokens.body.copyWith(fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}

class _RecordedCard extends StatelessWidget {
  const _RecordedCard({
    required this.payment,
    required this.hotelMode,
    required this.onAddAnother,
    required this.onViewHistory,
  });

  final Payment payment;

  /// Hotel mode: the copy says "hotel" and there is no payment
  /// history route yet, so [onViewHistory] is null and the button
  /// is hidden.
  final bool hotelMode;
  final VoidCallback onAddAnother;
  final VoidCallback? onViewHistory;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Icon(Icons.check_circle, size: 48, color: SpgTokens.success),
          const SizedBox(height: SpgTokens.gapSmall),
          Text(
            'Payment recorded — ${payment.amountLabel}',
            style: SpgTokens.headingSmall,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 4),
          Text(
            hotelMode
                ? 'The hotel will confirm receipt. Until then the '
                    'payment shows as pending.'
                : 'The restaurant will confirm receipt. Until then the '
                    'payment shows as pending.',
            style: SpgTokens.bodyMuted,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          ElevatedButton(
            onPressed: onAddAnother,
            child: const Text('Add another share'),
          ),
          if (onViewHistory != null) ...[
            const SizedBox(height: SpgTokens.gapSmall),
            OutlinedButton(
              onPressed: onViewHistory,
              child: const Text('View payment history'),
            ),
          ],
        ],
      ),
    );
  }
}

class _PaymentForm extends StatelessWidget {
  const _PaymentForm({
    required this.formKey,
    required this.amountController,
    required this.utrController,
    required this.screenshotName,
    required this.onAttachScreenshot,
    required this.submitting,
    required this.onSubmit,
    required this.hotelMode,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController amountController;
  final TextEditingController utrController;
  final String screenshotName;
  final VoidCallback onAttachScreenshot;
  final bool submitting;
  final VoidCallback onSubmit;

  /// Hotel mode: the split-bill hint is worded for a stay, not a table.
  final bool hotelMode;

  @override
  Widget build(BuildContext context) {
    return Form(
      key: formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            hotelMode
                ? 'Paying in parts? Record each payment here, one at a '
                    'time.'
                : 'Splitting the bill? Each person records their own share '
                    'here, one at a time.',
            style: SpgTokens.bodyMuted,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextFormField(
            controller: amountController,
            decoration: const InputDecoration(
              labelText: 'Amount paid (₹)',
              hintText: 'e.g. 1250',
              prefixText: '₹ ',
            ),
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            validator: validatePaymentAmount,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextFormField(
            controller: utrController,
            decoration: const InputDecoration(
              labelText: 'UTR — 12-digit UPI reference',
              hintText: 'e.g. 123456789012',
            ),
            keyboardType: TextInputType.number,
            inputFormatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(12),
            ],
            validator: validateUtr,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Text(
            hotelMode
                ? 'The UTR is in your UPI app, on the payment receipt — it is '
                    'a record for the hotel to check, not proof by itself.'
                : 'The UTR is in your UPI app, on the payment receipt — it is '
                    'a record for the restaurant to check, not proof by itself.',
            style: SpgTokens.caption,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          OutlinedButton.icon(
            onPressed: onAttachScreenshot,
            icon: const Icon(Icons.image_outlined),
            label: const Text('Attach payment screenshot (optional)'),
          ),
          if (screenshotName.isNotEmpty) ...[
            const SizedBox(height: SpgTokens.gapSmall),
            Text(
              'Attached: $screenshotName — saved on this device only, '
              'not uploaded yet.',
              style: SpgTokens.caption,
            ),
          ],
          const SizedBox(height: SpgTokens.gapLarge),
          ElevatedButton(
            onPressed: submitting ? null : onSubmit,
            child: Text(submitting ? 'Recording…' : 'Record payment'),
          ),
        ],
      ),
    );
  }
}
