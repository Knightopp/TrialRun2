import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function getServiceKey(): string | null {
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, string>;
    return Object.values(keys).find((value) => typeof value === "string") ?? null;
  } catch {
    return null;
  }
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return json({ success: false, error: "Method not allowed. Use POST." }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceRoleKey = getServiceKey();
    const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID")?.trim();
    const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET")?.trim();

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return json({ success: false, error: "Server configuration error." }, 500);
    }
    if (!razorpayKeyId || !razorpayKeySecret) {
      return json({ success: false, error: "Payment gateway is not configured on the server." }, 500);
    }

    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const bearerToken = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearerToken) {
      return json({ success: false, error: "Verified sign-in session is required before payment." }, 401);
    }

    const { data: callerData, error: callerErr } = await supabase.auth.getUser(bearerToken);
    const verifiedCallerEmail =
      !callerErr && callerData?.user?.email_confirmed_at && callerData.user.email
        ? callerData.user.email.trim().toLowerCase()
        : null;

    if (!verifiedCallerEmail) {
      return json({ success: false, error: "Please verify your email via OTP before initiating payment." }, 401);
    }

    let body: { event_id?: string; event_code?: string; email?: string; team_size?: number };
    try {
      const parsed = JSON.parse(await req.text());
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return json({ success: false, error: "Invalid request payload." }, 400);
      }
      body = parsed;
    } catch {
      return json({ success: false, error: "Invalid JSON body." }, 400);
    }

    const cleanEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!cleanEmail || cleanEmail !== verifiedCallerEmail) {
      return json({
        success: false,
        error: "Authenticated email must match the participant email before payment."
      }, 403);
    }

    if (!body.event_id && !body.event_code) {
      return json({ success: false, error: "Either event_id or event_code is required." }, 400);
    }

    let eventQuery = supabase.from("events").select("*");
    if (body.event_id) {
      eventQuery = eventQuery.eq("id", body.event_id);
    } else {
      eventQuery = eventQuery.eq("event_code", String(body.event_code).trim());
    }

    const { data: event, error: eventErr } = await eventQuery.maybeSingle();
    if (eventErr || !event) {
      return json({ success: false, error: "Event not found." }, 404);
    }

    const openStatuses = ["upcoming", "ongoing", "scheduled", "active", "open"];
    if (event.status && !openStatuses.includes(String(event.status).toLowerCase())) {
      return json({
        success: false,
        error: `Registration is closed. Event is currently marked as ${event.status}.`
      }, 400);
    }

    const teamSize = Math.max(1, Number(body.team_size || 1));
    if (event.registration_type === "individual" && teamSize > 1) {
      return json({ success: false, error: "This is a solo event." }, 400);
    }
    if (event.max_team_size && teamSize > Number(event.max_team_size)) {
      return json({
        success: false,
        error: `Team size (${teamSize}) exceeds maximum allowed (${event.max_team_size}).`
      }, 400);
    }

    const expectedFee = Math.max(0, Number(event.registration_fee || 0));
    if (expectedFee <= 0) {
      return json({ success: false, error: "This event is free and does not require payment." }, 400);
    }

    // Prevent charging users who are already registered for this event
    const { data: existingParticipant } = await supabase
      .from("participants")
      .select("id")
      .ilike("email", cleanEmail.replace(/[\\%_]/g, "\\$&"))
      .maybeSingle();

    if (existingParticipant?.id) {
      const { data: existingReg } = await supabase
        .from("registrations")
        .select("id, status")
        .eq("participant_id", existingParticipant.id)
        .eq("event_id", event.id)
        .maybeSingle();

      if (existingReg?.status === "registered") {
        return json({
          success: false,
          code: "DUPLICATE_REGISTRATION",
          error: `You are already registered for ${event.name}.`
        }, 409);
      }
    }

    const amountPaise = Math.round(expectedFee * 100);
    const shortCode = String(event.event_code || event.id).replace(/[^A-Za-z0-9]/g, "").slice(0, 10);
    const receipt = `sri27_${shortCode}_${Date.now().toString(36)}`.slice(0, 40);

    const basicAuth = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${basicAuth}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt,
        payment_capture: 1,
        notes: {
          event_id: String(event.id),
          event_code: String(event.event_code || ""),
          participant_email: cleanEmail,
          team_size: String(teamSize)
        }
      })
    });

    const rzpData = await rzpRes.json().catch(() => null);
    if (!rzpRes.ok || !rzpData?.id) {
      console.error("Razorpay order creation failed:", rzpRes.status, rzpData);
      return json({
        success: false,
        error: rzpData?.error?.description || "Unable to create payment order. Please try again."
      }, 502);
    }

    return json({
      success: true,
      data: {
        order_id: rzpData.id,
        amount: rzpData.amount,
        currency: rzpData.currency,
        key_id: razorpayKeyId,
        event_name: event.name
      }
    });
  } catch (err) {
    console.error("Unexpected error in create-razorpay-order:", err);
    return json({ success: false, error: "Payment order initialization failed." }, 500);
  }
});
