-- Allow 'both' (Solo or Team) events and 'razorpay' payment method, and prevent Razorpay payment_id cloning/replay
ALTER TABLE public.events
  DROP CONSTRAINT IF EXISTS events_registration_type_check,
  ADD CONSTRAINT events_registration_type_check
    CHECK (registration_type = ANY (ARRAY['individual'::text, 'team'::text, 'both'::text]));

ALTER TABLE public.registrations
  DROP CONSTRAINT IF EXISTS registrations_payment_method_check,
  ADD CONSTRAINT registrations_payment_method_check
    CHECK (payment_method = ANY (ARRAY['upi'::text, 'cash'::text, 'waived'::text, 'online_gateway'::text, 'razorpay'::text]));

CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_unique_razorpay_payment_ref
  ON public.registrations (payment_reference)
  WHERE payment_method = 'razorpay' AND payment_reference IS NOT NULL;
