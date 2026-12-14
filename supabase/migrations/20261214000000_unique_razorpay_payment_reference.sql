-- Prevent any Razorpay payment_id from ever being cloned or reused across registrations
CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_unique_razorpay_payment_ref
  ON public.registrations (payment_reference)
  WHERE payment_method = 'razorpay' AND payment_reference IS NOT NULL;
