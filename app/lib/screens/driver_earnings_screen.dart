import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/driver_guide_model.dart';
import '../services/api_service.dart';
import '../services/driver_api.dart';
import '../widgets/state_views.dart';

/// My earnings — the driver/guide's own view of the Model A flow
/// (Phase 6, blueprint Section 7).
///
/// Shows the fees they kept, the commission due to SPG, what has been
/// remitted/received, and the remittance history. The driver/guide
/// records a remittance here (amount + bank reference); a super admin
/// approves it — the app never decides. The remittance period
/// (weekly/monthly) is a backend setting (§16 Q3, still open), so no
/// period is shown here — only the rows themselves.
class DriverEarningsScreen extends StatefulWidget {
  const DriverEarningsScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  final DriverApi? api;

  @override
  State<DriverEarningsScreen> createState() => _DriverEarningsScreenState();
}

class _DriverEarningsScreenState extends State<DriverEarningsScreen> {
  DriverApi get _api => widget.api ?? ApiService.instance;

  List<CommissionRow> _commissions = <CommissionRow>[];
  List<RemittanceRow> _remittances = <RemittanceRow>[];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final commissions = await _api.getMyCommissions();
      final remittances = await _api.getMyRemittances();
      if (!mounted) return;
      setState(() {
        _commissions = commissions;
        _remittances = remittances;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  int get _feesKept =>
      _commissions.fold(0, (sum, row) => sum + row.fee);

  int get _commissionDue => _commissions
      .where((row) => row.status == 'due')
      .fold(0, (sum, row) => sum + row.commissionDue);

  int get _commissionReceived => _commissions
      .where((row) => row.status == 'received')
      .fold(0, (sum, row) => sum + row.commissionDue);

  List<CommissionRow> get _dueCommissions =>
      _commissions.where((row) => row.status == 'due').toList();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My earnings')),
      body: _loading
          ? const LoadingSkeleton(rows: 4)
          : _error != null
              ? ErrorView(message: _error!, onRetry: _load)
              : SingleChildScrollView(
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
                            _SummaryRow(
                              label: 'Fees you kept',
                              value: '₹$_feesKept',
                            ),
                            const SizedBox(height: SpgTokens.gapSmall),
                            _SummaryRow(
                              label: 'Commission due to SPG',
                              value: '₹$_commissionDue',
                            ),
                            const SizedBox(height: SpgTokens.gapSmall),
                            _SummaryRow(
                              label: 'Commission received by SPG',
                              value: '₹$_commissionReceived',
                            ),
                            const SizedBox(height: SpgTokens.gapSmall),
                            const Text(
                              'You keep the trip fee — it is paid to you '
                              'directly. Only the commission on that fee '
                              'goes to SPG, on the remittance schedule.',
                              style: SpgTokens.bodyMuted,
                            ),
                          ],
                        ),
                      ),
                      if (_dueCommissions.isNotEmpty) ...[
                        const SizedBox(height: SpgTokens.gapMedium),
                        _SubmitRemittanceCard(
                          dueCommissions: _dueCommissions,
                          api: _api,
                          onSubmitted: _load,
                        ),
                      ],
                      const SizedBox(height: SpgTokens.gapLarge),
                      const Text(
                        'Remittance history',
                        style: SpgTokens.headingSmall,
                      ),
                      const SizedBox(height: SpgTokens.gapSmall),
                      if (_remittances.isEmpty)
                        const Text(
                          'No remittances yet.',
                          style: SpgTokens.bodyMuted,
                        )
                      else
                        for (final row in _remittances)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: SpgTokens.gapMedium,
                            ),
                            child: Container(
                              decoration: SpgTokens.cardDecoration,
                              padding: const EdgeInsets.all(SpgTokens.margin),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '₹${row.amount}',
                                          style: SpgTokens.headingSmall,
                                        ),
                                      ),
                                      Text(
                                        row.statusLabel,
                                        style: SpgTokens.bodyMuted,
                                      ),
                                    ],
                                  ),
                                  if (row.bankRef != null &&
                                      row.bankRef!.isNotEmpty) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      'Bank ref: ${row.bankRef}',
                                      style: SpgTokens.bodyMuted,
                                    ),
                                  ],
                                  if (row.remittedAt != null) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      'Recorded: ${row.remittedAt}',
                                      style: SpgTokens.bodyMuted,
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                      const SizedBox(height: SpgTokens.gapLarge),
                      const Text(
                        'Commission history',
                        style: SpgTokens.headingSmall,
                      ),
                      const SizedBox(height: SpgTokens.gapSmall),
                      if (_commissions.isEmpty)
                        const Text(
                          'No trips recorded yet.',
                          style: SpgTokens.bodyMuted,
                        )
                      else
                        for (final row in _commissions)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: SpgTokens.gapMedium,
                            ),
                            child: Container(
                              decoration: SpgTokens.cardDecoration,
                              padding: const EdgeInsets.all(SpgTokens.margin),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Fee ₹${row.fee} · commission due ₹${row.commissionDue}',
                                          style: SpgTokens.body,
                                        ),
                                        if (row.tripDate != null) ...[
                                          const SizedBox(height: 4),
                                          Text(
                                            row.tripDate!,
                                            style: SpgTokens.bodyMuted,
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                  Text(
                                    row.statusLabel,
                                    style: SpgTokens.bodyMuted,
                                  ),
                                ],
                              ),
                            ),
                          ),
                    ],
                  ),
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
    return Row(
      children: [
        Expanded(child: Text(label, style: SpgTokens.body)),
        Text(value, style: SpgTokens.headingSmall),
      ],
    );
  }
}

/// Submit-remittance form: pick a due commission, enter the amount
/// paid and the bank reference. The super admin approves it later.
class _SubmitRemittanceCard extends StatefulWidget {
  const _SubmitRemittanceCard({
    required this.dueCommissions,
    required this.api,
    required this.onSubmitted,
  });

  final List<CommissionRow> dueCommissions;
  final DriverApi api;
  final VoidCallback onSubmitted;

  @override
  State<_SubmitRemittanceCard> createState() => _SubmitRemittanceCardState();
}

class _SubmitRemittanceCardState extends State<_SubmitRemittanceCard> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _bankRefController = TextEditingController();
  late String _selectedCommissionId;
  bool _submitting = false;
  String? _error;
  String? _success;

  @override
  void initState() {
    super.initState();
    _selectedCommissionId = widget.dueCommissions.first.id;
    _amountController.text =
        widget.dueCommissions.first.commissionDue.toString();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _bankRefController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
      _success = null;
    });
    try {
      await widget.api.submitRemittance(
        commissionId: _selectedCommissionId,
        amount: int.parse(_amountController.text.trim()),
        bankRef: _bankRefController.text.trim(),
      );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _success = 'Remittance recorded — SPG will approve it after '
            'checking the bank reference.';
      });
      widget.onSubmitted();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Record a remittance', style: SpgTokens.headingSmall),
            const SizedBox(height: SpgTokens.gapSmall),
            DropdownButtonFormField<String>(
              value: _selectedCommissionId,
              decoration: const InputDecoration(
                labelText: 'Commission to remit',
              ),
              items: widget.dueCommissions
                  .map(
                    (row) => DropdownMenuItem<String>(
                      value: row.id,
                      child: Text(
                        'Fee ₹${row.fee} — commission due ₹${row.commissionDue}',
                      ),
                    ),
                  )
                  .toList(),
              onChanged: (value) {
                if (value == null) return;
                final row = widget.dueCommissions.firstWhere(
                  (item) => item.id == value,
                );
                setState(() {
                  _selectedCommissionId = value;
                  _amountController.text = row.commissionDue.toString();
                });
              },
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            TextFormField(
              controller: _amountController,
              decoration: const InputDecoration(labelText: 'Amount (₹)'),
              keyboardType: TextInputType.number,
              validator: (value) {
                final amount = int.tryParse(value ?? '');
                if (amount == null || amount <= 0) {
                  return 'Enter the amount you paid';
                }
                return null;
              },
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            TextFormField(
              controller: _bankRefController,
              decoration: const InputDecoration(
                labelText: 'Bank reference',
              ),
              validator: (value) => value == null || value.trim().isEmpty
                  ? 'Enter the bank reference'
                  : null,
            ),
            if (_error != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Text(_error!, style: const TextStyle(color: SpgTokens.error)),
            ],
            if (_success != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Text(_success!, style: const TextStyle(color: SpgTokens.success)),
            ],
            const SizedBox(height: SpgTokens.gapMedium),
            ElevatedButton(
              onPressed: _submitting ? null : _submit,
              child: Text(_submitting ? 'Recording…' : 'Record remittance'),
            ),
          ],
        ),
      ),
    );
  }
}
