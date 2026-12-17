import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface TeamMember {
  name: string;
  email?: string;
  phone?: string;
  college?: string;
}

interface WebRegisterPayload {
  name: string;
  email: string;
  phone?: string;
  college?: string;
  department?: string;
  year?: string;
  event_id?: string;
  event_code?: string;
  team_members?: TeamMember[];
  payment_method?: string;
  payment_reference?: string;
  upi_utr?: string;
  upi_ref_code?: string;
  upi_vpa?: string;
  payment_screenshot?: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
  otp?: string;
}

async function verifyRazorpaySignature(
  secret: string,
  orderId: string,
  paymentId: string,
  providedSignature: string
): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBytes = await crypto.subtle.sign("HMAC", key, enc.encode(`${orderId}|${paymentId}`));
  const expectedHex = Array.from(new Uint8Array(sigBytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const actualHex = providedSignature.trim().toLowerCase();
  if (expectedHex.length !== actualHex.length) return false;
  let diff = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    diff |= expectedHex.charCodeAt(i) ^ actualHex.charCodeAt(i);
  }
  return diff === 0;
}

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

function getOtpSalt(): string {
  return Deno.env.get("OTP_SALT") || "srishti27_secure_salt";
}

async function hashOtp(email: string, code: string): Promise<string> {
  const salt = getOtpSalt();
  const encoder = new TextEncoder();
  const data = encoder.encode(`${email.toLowerCase()}:${code.trim()}:${salt}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

serve(async (req: Request) => {
  // 1. Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 2. Only allow POST
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({ success: false, error: "Method not allowed. Use POST." }),
        { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Initialize Supabase Admin Client using server-side service role key
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceRoleKey = getServiceKey();

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge Function environment.");
      return new Response(
        JSON.stringify({ success: false, error: "Server configuration error." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const bearerToken = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    const { data: callerData } = bearerToken
      ? await supabase.auth.getUser(bearerToken)
      : { data: { user: null } };
    const verifiedCallerEmail = callerData.user?.email_confirmed_at && callerData.user.email
      ? callerData.user.email.trim().toLowerCase()
      : null;

    // 4. Parse request body
    let body: WebRegisterPayload;
    try {
      const rawBody = await req.text();
      if (rawBody.length > 280_000) {
        return new Response(
          JSON.stringify({ success: false, error: "Registration request is too large. Please upload a smaller screenshot." }),
          { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return new Response(
          JSON.stringify({ success: false, error: "A registration object is required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      body = parsed as WebRegisterPayload;
    } catch {
      return new Response(
        JSON.stringify({ success: false, error: "Invalid JSON body." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const {
      name,
      email,
      phone,
      college,
      department = "N/A",
      year = "N/A",
      event_id,
      event_code,
      team_members = [],
      payment_method,
      upi_utr,
      upi_ref_code,
      upi_vpa,
      payment_screenshot,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      otp
    } = body;

    // 5. Strict Input Validation & Sanitization
    if (!name || typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
      return new Response(
        JSON.stringify({ success: false, error: "Valid participant name (2 to 100 characters) is required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!cleanEmail || cleanEmail.length > 120 || !emailRegex.test(cleanEmail)) {
      return new Response(
        JSON.stringify({ success: false, error: "A valid email address is required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Verify Participant Identity (Session or OTP Verification)
    let isEmailVerified = false;
    if (verifiedCallerEmail && verifiedCallerEmail === cleanEmail) {
      isEmailVerified = true;
    } else if (otp && typeof otp === "string" && (otp.trim().length === 4 || otp.trim().length === 6)) {
      const otpInput = otp.trim();
      const { data: otpRecord } = await supabase
        .from("participant_otps")
        .select("*")
        .eq("email", cleanEmail)
        .maybeSingle();

      if (otpRecord && otpRecord.attempts < 5 && new Date(otpRecord.expires_at).getTime() > Date.now()) {
        const inputHash = await hashOtp(cleanEmail, otpInput);
        if (inputHash === otpRecord.otp_hash) {
          isEmailVerified = true;
          // Invalidate single-use OTP
          await supabase.from("participant_otps").delete().eq("email", cleanEmail);
        }
      }
    }

    if (!isEmailVerified) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Email verification required. Please verify your email with OTP before registering."
        }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const cleanPhone = phone ? String(phone).trim().replace(/[^\d+ -]/g, "").slice(0, 20) : null;
    const cleanCollege = college ? String(college).trim().slice(0, 150) : "N/A";
    const cleanDept = department ? String(department).trim().slice(0, 100) : "N/A";
    const cleanYear = year ? String(year).trim().slice(0, 50) : "N/A";
    const cleanPaymentMethod = typeof payment_method === "string" ? payment_method.trim().toLowerCase() : "";
    const cleanUpiUtr = typeof upi_utr === "string" ? upi_utr.replace(/[^A-Za-z0-9]/g, "").trim().slice(0, 32) : "";
    const cleanUpiCode = typeof upi_ref_code === "string" ? upi_ref_code.replace(/[^A-Za-z0-9-]/g, "").trim().slice(0, 32) : "";
    const cleanUpiVpa = typeof upi_vpa === "string" ? upi_vpa.trim().toLowerCase().slice(0, 100) : "";
    const cleanPaymentScreenshot = typeof payment_screenshot === "string" ? payment_screenshot.trim() : "";
    const cleanRzpOrderId = typeof razorpay_order_id === "string" ? razorpay_order_id.trim() : "";
    const cleanRzpPaymentId = typeof razorpay_payment_id === "string" ? razorpay_payment_id.trim() : "";
    const cleanRzpSignature = typeof razorpay_signature === "string" ? razorpay_signature.trim() : "";

    if (!event_id && !event_code) {
      return new Response(
        JSON.stringify({ success: false, error: "Either event_id or event_code is required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Verify Event Exists and is Open for Registration
    let eventQuery = supabase.from("events").select("*");
    if (event_id) {
      eventQuery = eventQuery.eq("id", event_id);
    } else {
      eventQuery = eventQuery.eq("event_code", event_code!.trim());
    }

    const { data: event, error: eventErr } = await eventQuery.maybeSingle();

    if (eventErr || !event) {
      return new Response(
        JSON.stringify({ success: false, error: "Event not found. Please verify the event code." }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Event status validation
    const openStatuses = ["upcoming", "ongoing", "scheduled", "active", "open"];
    if (event.status && !openStatuses.includes(String(event.status).toLowerCase())) {
      return new Response(
        JSON.stringify({ success: false, error: `Registration is closed. Event is currently marked as ${event.status}.` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Team validation
    if (team_members !== undefined && !Array.isArray(team_members)) {
      return new Response(
        JSON.stringify({ success: false, error: "Team members must be provided as a list." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const teamArray = Array.isArray(team_members) ? team_members : [];
    const totalTeamSize = 1 + teamArray.length;

    if (event.registration_type === "individual" && teamArray.length > 0) {
      return new Response(
        JSON.stringify({ success: false, error: "This is an individual event. Team members cannot be registered." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (event.max_team_size && totalTeamSize > event.max_team_size) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Team size (${totalTeamSize}) exceeds the maximum allowed size of ${event.max_team_size} for this event.`
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 7. Find or Create Participant Record
    let participantId: string;
    let participantCode: string;

    const { data: existingParticipant, error: pFindErr } = await supabase
      .from("participants")
      .select("id, participant_code, name, email, phone, college")
      .ilike("email", cleanEmail.replace(/[\\%_]/g, "\\$&"))
      .maybeSingle();

    if (pFindErr) {
      console.error("Participant lookup failed:", pFindErr);
      return new Response(
        JSON.stringify({ success: false, error: "Registration could not be completed. Please try again." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (existingParticipant) {
      participantId = existingParticipant.id;
      participantCode = existingParticipant.participant_code;
      if (verifiedCallerEmail === cleanEmail) {
        const { data: updatedParticipant, error: pUpdateErr } = await supabase
          .from("participants")
          .update({
            name: name.trim(),
            phone: cleanPhone,
            college: cleanCollege,
            department: cleanDept,
            year: cleanYear
          })
          .eq("id", existingParticipant.id)
          .select("id, participant_code, name, email, phone, college, department, year")
          .single();
        if (pUpdateErr || !updatedParticipant) {
          console.error("Failed to update participant:", pUpdateErr);
          return new Response(
            JSON.stringify({ success: false, error: "Failed to save participant profile. Please try again." }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        Object.assign(existingParticipant, updatedParticipant);
      }
    } else {
      // Use the database sequence so website codes match other SRISHTI clients.
      const { data: generatedCode, error: codeErr } = await supabase.rpc("fn_generate_participant_code");
      if (codeErr || typeof generatedCode !== "string" || !generatedCode) {
        console.error("Participant code generation failed:", codeErr);
        return new Response(
          JSON.stringify({ success: false, error: "Registration could not be completed. Please try again." }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      participantCode = generatedCode;

      const { data: newParticipant, error: pInsertErr } = await supabase
        .from("participants")
        .insert([{
          participant_code: participantCode,
          name: name.trim(),
          email: cleanEmail,
          phone: cleanPhone,
          college: cleanCollege,
          department: cleanDept,
          year: cleanYear
        }])
        .select("id, participant_code, name, email, phone, college, department, year")
        .single();

      if (pInsertErr || !newParticipant) {
        console.error("Failed to create participant:", pInsertErr);
        return new Response(
          JSON.stringify({ success: false, error: "Failed to create participant profile. Please try again." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      participantId = newParticipant.id;
    }

    // Ensure participant account exists in auth.users so they can receive official OTPs with shouldCreateUser: false
    try {
      await supabase.auth.admin.createUser({
        email: cleanEmail,
        email_confirm: true,
        user_metadata: { name: name.trim() }
      });
    } catch (_) {
      // User may already exist in auth.users
    }

    // 8. Duplicate Registration Check
    const { data: existingReg, error: regCheckErr } = await supabase
      .from("registrations")
      .select("id, status, payment_status")
      .eq("participant_id", participantId)
      .eq("event_id", event.id)
      .maybeSingle();

    if (regCheckErr) {
      console.error("Registration duplicate check failed:", regCheckErr);
      return new Response(
        JSON.stringify({ success: false, error: "Registration could not be completed. Please try again." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (existingReg) {
      if (existingReg.status === "registered") {
        return new Response(
          JSON.stringify({
            success: false,
            code: "DUPLICATE_REGISTRATION",
            error: `Participant is already registered for ${event.name}.`,
            data: {
              participant_code: participantCode,
              registration_id: existingReg.id,
              payment_status: existingReg.payment_status
            }
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // 9. Strict Payment Verification (UPI Pending Verification or Razorpay) & Anti-Cloning
    // Security Rules:
    // - DB event.registration_fee is the single source of truth.
    // - Paid UPI submissions ALWAYS start as payment_status = 'pending' until coordinator confirms credit.
    // - One UTR / payment_reference can NEVER be cloned/reused across users or events.
    const expectedFee = Math.max(0, Number(event.registration_fee || 0));
    let verifiedPaymentRef: string | null = null;
    let finalPaymentStatus: "verified" | "pending" = "verified";
    let finalPaymentMethod = expectedFee === 0 ? "waived" : "razorpay";

    if (expectedFee > 0) {
      if (cleanPaymentMethod === "upi" || cleanPaymentScreenshot || cleanUpiUtr) {
        const hasValidProof =
          cleanPaymentScreenshot.startsWith("data:image/") ||
          cleanPaymentScreenshot.startsWith("https://");

        if (!hasValidProof) {
          return new Response(
            JSON.stringify({
              success: false,
              error: "Please upload your payment screenshot before completing registration."
            }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Anti-cloning: if optional UTR is supplied, ensure it hasn't been used elsewhere
        if (cleanUpiUtr.length >= 6) {
          const { data: existingUtrMatch } = await supabase
            .from("registrations")
            .select("id")
            .or(`payment_reference.eq.${cleanUpiUtr},payment_reference.ilike.%UTR:${cleanUpiUtr}%`)
            .maybeSingle();

          if (existingUtrMatch) {
            return new Response(
              JSON.stringify({
                success: false,
                code: "PAYMENT_ALREADY_USED",
                error: "This UPI UTR number has already been submitted for another registration."
              }),
              { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }

        const resolvedCode = cleanUpiCode || `SRI-${String(event.event_code || "EVT").replace(/^SRI\d*-/i, "").slice(0, 5)}`;
        const resolvedVpa = cleanUpiVpa || "abhiramcs2007@okicici";

        // Store screenshot in fest-media bucket when base64 data URL is submitted
        let proofUrl = cleanPaymentScreenshot.startsWith("https://") ? cleanPaymentScreenshot : "";
        if (!proofUrl && cleanPaymentScreenshot.startsWith("data:image/")) {
          try {
            const match = cleanPaymentScreenshot.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
            if (match) {
              const mime = match[1].toLowerCase();
              const b64 = match[2];
              const bin = atob(b64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
              const path = `payment-proofs/${resolvedCode}_${Date.now()}.${ext}`;
              const { error: upErr } = await supabase.storage
                .from("fest-media")
                .upload(path, bytes, { contentType: mime, upsert: false });
              if (!upErr) {
                const { data: pubData } = supabase.storage.from("fest-media").getPublicUrl(path);
                if (pubData?.publicUrl) proofUrl = pubData.publicUrl;
              }
            }
          } catch (uploadErr) {
            console.warn("Could not upload screenshot to Storage:", uploadErr);
          }
        }
        if (!proofUrl && cleanPaymentScreenshot.length <= 45_000) {
          proofUrl = cleanPaymentScreenshot;
        }

        verifiedPaymentRef = `UTR:${cleanUpiUtr || "OPTIONAL"} | CODE:${resolvedCode} | TO:${resolvedVpa}${proofUrl ? ` | PROOF:${proofUrl}` : ""}`;
        finalPaymentStatus = "pending";
        finalPaymentMethod = "upi";

        // Increment usage counter on the selected UPI receiving account so checkout rotates at P2P limit (20)
        try {
          const { data: cfgRow } = await supabase
            .from("events")
            .select("id, rules_text")
            .eq("event_code", "UPI_ACCOUNTS_CONFIG")
            .maybeSingle();

          if (cfgRow?.id && cfgRow?.rules_text) {
            const accounts = JSON.parse(cfgRow.rules_text);
            if (Array.isArray(accounts)) {
              const updated = accounts.map((acc) =>
                String(acc?.upiId || "").trim().toLowerCase() === resolvedVpa
                  ? { ...acc, usedCount: Math.max(0, Number(acc.usedCount) || 0) + 1 }
                  : acc
              );
              await supabase
                .from("events")
                .update({ rules_text: JSON.stringify(updated) })
                .eq("id", cfgRow.id);
            }
          }
        } catch (cfgErr) {
          console.warn("Could not update UPI account counter:", cfgErr);
        }
      } else {
        if (!cleanRzpOrderId || !cleanRzpPaymentId || !cleanRzpSignature) {
          return new Response(
            JSON.stringify({
              success: false,
              error: "Verified UPI UTR or Razorpay payment is required before registration can be submitted."
            }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID")?.trim();
        const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET")?.trim();
        if (!razorpayKeyId || !razorpayKeySecret) {
          return new Response(
            JSON.stringify({ success: false, error: "Payment verification is not configured on the server." }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // 9a. Cryptographic HMAC-SHA256 signature verification
        const sigValid = await verifyRazorpaySignature(
          razorpayKeySecret,
          cleanRzpOrderId,
          cleanRzpPaymentId,
          cleanRzpSignature
        );
        if (!sigValid) {
          return new Response(
            JSON.stringify({ success: false, error: "Invalid payment signature. Registration rejected." }),
            { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // 9b. Anti-cloning / anti-replay check in DB
        const { data: reusedReg } = await supabase
          .from("registrations")
          .select("id")
          .eq("payment_reference", cleanRzpPaymentId)
          .maybeSingle();

        if (reusedReg) {
          return new Response(
            JSON.stringify({
              success: false,
              code: "PAYMENT_ALREADY_USED",
              error: "This Razorpay payment has already been used for another registration."
            }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // 9c. Direct server-to-server Razorpay Payment & Order lookup
        const basicAuth = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
        const [payRes, orderRes] = await Promise.all([
          fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(cleanRzpPaymentId)}`, {
            headers: { "Authorization": `Basic ${basicAuth}` }
          }),
          fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(cleanRzpOrderId)}`, {
            headers: { "Authorization": `Basic ${basicAuth}` }
          })
        ]);

        const payData = await payRes.json().catch(() => null);
        const orderData = await orderRes.json().catch(() => null);

        if (!payRes.ok || !orderRes.ok || !payData?.id || !orderData?.id) {
          return new Response(
            JSON.stringify({ success: false, error: "Could not verify payment with Razorpay." }),
            { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const expectedAmountPaise = Math.round(expectedFee * 100);
        if (
          payData.order_id !== cleanRzpOrderId ||
          Number(payData.amount) !== expectedAmountPaise ||
          Number(orderData.amount) !== expectedAmountPaise ||
          String(payData.currency || "").toUpperCase() !== "INR"
        ) {
          return new Response(
            JSON.stringify({ success: false, error: "Payment amount or order mismatch detected." }),
            { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const orderEventId = String(orderData.notes?.event_id || "");
        const orderEmail = String(orderData.notes?.participant_email || "").trim().toLowerCase();
        if (orderEventId !== String(event.id) || orderEmail !== cleanEmail) {
          return new Response(
            JSON.stringify({
              success: false,
              error: "Payment order does not match this event or participant account."
            }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        let finalPayStatus = String(payData.status || "").toLowerCase();
        if (finalPayStatus === "authorized") {
          const capRes = await fetch(
            `https://api.razorpay.com/v1/payments/${encodeURIComponent(cleanRzpPaymentId)}/capture`,
            {
              method: "POST",
              headers: {
                "Authorization": `Basic ${basicAuth}`,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({ amount: expectedAmountPaise, currency: "INR" })
            }
          );
          const capData = await capRes.json().catch(() => null);
          if (capRes.ok && capData?.status) {
            finalPayStatus = String(capData.status).toLowerCase();
          }
        }

        if (finalPayStatus !== "captured") {
          return new Response(
            JSON.stringify({
              success: false,
              error: `Payment is not captured (status: ${finalPayStatus || "unknown"}). No registration approved.`
            }),
            { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        verifiedPaymentRef = cleanRzpPaymentId;
        finalPaymentStatus = "verified";
        finalPaymentMethod = "razorpay";
      }
    }

    // 10. Insert Registration (strictly after payment verification)
    const registrationPayload = {
      participant_id: participantId,
      event_id: event.id,
      status: "registered",
      registration_source: "web",
      registered_by: null, // Null for self-service web registration
      payment_status: finalPaymentStatus,
      payment_method: finalPaymentMethod,
      payment_amount: expectedFee, // Strictly enforced from server database
      payment_reference: expectedFee > 0 ? verifiedPaymentRef : null,
      team_members: teamArray
    };

    const { data: createdReg, error: regInsertErr } = await supabase
      .from("registrations")
      .insert([registrationPayload])
      .select("*")
      .single();

    if (regInsertErr || !createdReg) {
      console.error("Failed to insert registration:", regInsertErr);
      if (regInsertErr?.code === "23505") {
        const isPayReplay = String(regInsertErr?.message || "").includes("payment_reference");
        return new Response(
          JSON.stringify({
            success: false,
            code: isPayReplay ? "PAYMENT_ALREADY_USED" : "DUPLICATE_REGISTRATION",
            error: isPayReplay
              ? "This Razorpay payment has already been used for another registration."
              : `Participant is already registered for ${event.name}.`
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return new Response(
          JSON.stringify({ success: false, error: "Failed to record event registration. Please try again." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Background automatic WhatsApp Pass Dispatch (STRICTLY only when verified)
    const participantPhone = existingParticipant?.phone || cleanPhone;
    if (finalPaymentStatus === "verified" && participantPhone) {
      try {
        fetch("https://trialrun2.onrender.com/send-pass", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: participantPhone,
            name: existingParticipant?.name || name.trim(),
            participantCode: participantCode,
            eventName: event.name || event.event_code,
            college: existingParticipant?.college || cleanCollege || "",
            passUrl: Deno.env.get("PUBLIC_PROFILE_URL") || "https://srishti27.in/profile"
          })
        }).catch(err => console.warn("WhatsApp background dispatch notice:", err));
      } catch (_) {}
    }

    // 11. Return Clean Success Response
    return new Response(
      JSON.stringify({
        success: true,
        message: finalPaymentStatus === "verified"
          ? "Registration completed successfully."
          : "Registration submitted successfully. Payment pending verification.",
        data: {
          registration_id: createdReg.id,
          status: createdReg.status,
          payment_status: createdReg.payment_status,
          payment_amount: createdReg.payment_amount,
          payment_reference: createdReg.payment_reference,
          participant: {
            id: participantId,
            participant_code: participantCode,
            name: existingParticipant?.name || name.trim(),
            email: cleanEmail,
            phone: existingParticipant?.phone || cleanPhone,
            college: existingParticipant?.college || cleanCollege,
            department: existingParticipant?.department || cleanDept,
            year: existingParticipant?.year || cleanYear
          },
          event: {
            id: event.id,
            event_code: event.event_code,
            name: event.name,
            category: event.category,
            venue: event.venue,
            date: event.date,
            start_time: event.start_time,
            registration_fee: expectedFee
          }
        }
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err: unknown) {
    console.error("Unexpected error in web-register:", err);
    return new Response(
      JSON.stringify({ success: false, error: "Registration could not be completed. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
