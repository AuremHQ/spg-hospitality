import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design_tokens.dart';
import '../models/walkin_model.dart';
import '../services/api_service.dart';
import '../services/walkin_api.dart';

/// Join the walk-in waitlist — Phase 4, blueprint Sections 4 and 19
/// item 8.
///
/// Party size + name + phone. On success the screen shows the
/// waitlist number (big) and the estimated wait, and offers "Check
/// my waitlist status". The app also notifies the customer (push +
/// WhatsApp) when the table is nearly ready and when it is ready —
/// those notifications come from the backend, not from this screen.
///
/// Joining a waitlist does not guarantee a table (Section 22): when
/// the table is ready the customer has 10 minutes to arrive or the
/// table is released.
class JoinWaitlistScreen extends StatefulWidget {
  const JoinWaitlistScreen({
    super.key,
    required this.restaurantId,
    required this.restaurantName,
    this.api,
  });

  final String restaurantId;
  final String restaurantName;

  /// Injected for widget tests; defaults to the real [ApiService].
  final WalkinApi? api;

  @override
  State<JoinWaitlistScreen> createState() => _JoinWaitlistScreenState();
}

class _JoinWaitlistScreenState extends State<JoinWaitlistScreen> {
  WalkinApi get _api => widget.api ?? ApiService.instance;

  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _partySizeController = TextEditingController(text: '2');

  Walkin? _joined;
  bool _submitting = false;

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _partySizeController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    try {
      final walkin = await _api.joinWalkin(
        widget.restaurantId,
        JoinWalkinRequest(
          partySize: int.parse(_partySizeController.text.trim()),
          guestName: _nameController.text.trim(),
          guestPhone: _phoneController.text.trim(),
        ),
      );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _joined = walkin;
      });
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('Join waitlist — ${widget.restaurantName}'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: _joined != null
            ? _JoinedCard(
                walkin: _joined!,
                restaurantName: widget.restaurantName,
                onCheckStatus: () {
                  Navigator.of(context).pushNamed(
                    '/my-waitlist',
                    arguments: <String, String>{
                      'restaurantId': widget.restaurantId,
                      'restaurantName': widget.restaurantName,
                      'walkinId': _joined!.id,
                    },
                  );
                },
              )
            : _JoinForm(
                formKey: _formKey,
                nameController: _nameController,
                phoneController: _phoneController,
                partySizeController: _partySizeController,
                submitting: _submitting,
                onSubmit: _submit,
              ),
      ),
    );
  }
}

class _JoinForm extends StatelessWidget {
  const _JoinForm({
    required this.formKey,
    required this.nameController,
    required this.phoneController,
    required this.partySizeController,
    required this.submitting,
    required this.onSubmit,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController nameController;
  final TextEditingController phoneController;
  final TextEditingController partySizeController;
  final bool submitting;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    return Form(
      key: formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'No booking? Join the waitlist and we will tell you when '
            'your table is ready.',
            style: SpgTokens.bodyMuted,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextFormField(
            controller: nameController,
            decoration: const InputDecoration(
              labelText: 'Your name',
              hintText: 'e.g. Teji Sandhu',
            ),
            textCapitalization: TextCapitalization.words,
            validator: validateGuestName,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextFormField(
            controller: phoneController,
            decoration: const InputDecoration(
              labelText: 'Mobile number',
              hintText: '10-digit mobile, e.g. 9811000000',
              prefixText: '+91 ',
            ),
            keyboardType: TextInputType.phone,
            inputFormatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(10),
            ],
            validator: validateGuestPhone,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextFormField(
            controller: partySizeController,
            decoration: const InputDecoration(
              labelText: 'Party size',
              hintText: 'How many people?',
            ),
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            validator: validatePartySize,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          const Text(
            'For more than 20 people, book a GROUP table instead.',
            style: SpgTokens.caption,
          ),
          const SizedBox(height: SpgTokens.gapLarge),
          ElevatedButton(
            onPressed: submitting ? null : onSubmit,
            child: Text(submitting ? 'Joining…' : 'Join waitlist'),
          ),
        ],
      ),
    );
  }
}

class _JoinedCard extends StatelessWidget {
  const _JoinedCard({
    required this.walkin,
    required this.restaurantName,
    required this.onCheckStatus,
  });

  final Walkin walkin;
  final String restaurantName;
  final VoidCallback onCheckStatus;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'You are on the waitlist',
            style: SpgTokens.headingSmall,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Text(
            'Your waitlist number',
            style: SpgTokens.bodyMuted,
            textAlign: TextAlign.center,
          ),
          Text(
            '${walkin.waitlistNumber}',
            style: SpgTokens.headingLarge,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Text(
            'Estimated wait: ${walkin.estimatedWaitLabel}',
            style: SpgTokens.body,
            textAlign: TextAlign.center,
          ),
          Text(
            'Party of ${walkin.partySize} · $restaurantName',
            style: SpgTokens.bodyMuted,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          const Text(
            'We will tell you when your table is nearly ready and '
            'when it is ready. When it is ready, you have 10 minutes '
            'to arrive or the table is released.',
            style: SpgTokens.caption,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          ElevatedButton(
            onPressed: onCheckStatus,
            child: const Text('Check my waitlist status'),
          ),
        ],
      ),
    );
  }
}
