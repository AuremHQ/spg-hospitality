import 'package:flutter/material.dart';

import '../models/call_model.dart';
import '../services/api_service.dart';
import '../services/call_api.dart';
import '../services/dialer.dart';

/// "Call restaurant" — Phase 3, blueprint Section 5.
///
/// The flow, in order:
/// 1. POST /restaurants/:id/call asks the backend for the number to
///    dial (the restaurant's pooled SPG number).
/// 2. FIRST the consent notice is shown, with the exact wording from
///    the blueprint: "This call is being recorded for SPG Hospitality
///    quality & booking confirmation". The call only proceeds after
///    the customer accepts.
/// 3. On accept the app dials the pooled number (`tel:` link). The
///    provider forwards it to the restaurant and records the call.
/// 4. If the backend says the provider is unavailable, the dialog
///    instead shows the restaurant's direct fallback number with a
///    note that the call is NOT recorded by SPG.
///
/// Nothing is dialled before the customer accepts. No number is ever
/// invented in the app — both numbers come from the backend.
class CallRestaurantButton extends StatefulWidget {
  const CallRestaurantButton({
    super.key,
    required this.restaurantId,
    required this.restaurantName,
    this.bookingId,
    this.api,
    this.onDial,
    this.filled = true,
  });

  final String restaurantId;
  final String restaurantName;
  final String? bookingId;

  /// Injected for widget tests; defaults to the real [ApiService].
  final CallApi? api;

  /// Injected for widget tests; defaults to [dialTel].
  final void Function(String number)? onDial;

  /// Filled (primary) or outlined button.
  final bool filled;

  @override
  State<CallRestaurantButton> createState() => _CallRestaurantButtonState();
}

class _CallRestaurantButtonState extends State<CallRestaurantButton> {
  CallApi get _api => widget.api ?? ApiService.instance;

  void _dial(String number) {
    if (widget.onDial != null) {
      widget.onDial!(number);
    } else {
      dialTel(number);
    }
  }

  Future<void> _startCall() async {
    late final CallNumber number;
    try {
      number = await _api.requestCallNumber(
        widget.restaurantId,
        bookingId: widget.bookingId,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message)));
      return;
    } on Object {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No connection. Check your internet and try again.'),
        ),
      );
      return;
    }
    if (!mounted) return;
    if (number.providerAvailable) {
      final accepted = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text('Call ${widget.restaurantName}'),
          content: const Text(
            'This call is being recorded for SPG Hospitality '
            'quality & booking confirmation.\n\n'
            'The call goes through SPG\'s number for this restaurant — '
            'the restaurant never sees your direct number.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Don\'t call'),
            ),
            TextButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('Call now'),
            ),
          ],
        ),
      );
      if (accepted == true) {
        _dial(number.pooledNumber);
      }
    } else {
      final dialled = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text('Call ${widget.restaurantName}'),
          content: Text(
            'SPG\'s call service is down right now, so this call goes '
            'direct to the restaurant on ${number.fallbackNumber ?? 'its own number'}.\n\n'
            'This call is not recorded by SPG.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Don\'t call'),
            ),
            TextButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('Call now'),
            ),
          ],
        ),
      );
      if (dialled == true) {
        _dial(number.numberToDial);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    const label = Text('Call restaurant');
    const icon = Icon(Icons.call_outlined);
    if (widget.filled) {
      return ElevatedButton.icon(
        onPressed: _startCall,
        icon: icon,
        label: label,
      );
    }
    return OutlinedButton.icon(
      onPressed: _startCall,
      icon: icon,
      label: label,
    );
  }
}
