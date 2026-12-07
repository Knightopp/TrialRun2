/**
 * Srishti 2.7 — Cybernetic Digital Entry Pass Email Template Generator
 * Embeds the 1:1 high-resolution cybernetic card image via CID inline attachment,
 * with graceful fallback for universal inbox compatibility.
 */

export function generateEntryPassEmailHtml({
  attendeeName = 'Participant',
  college = 'St Thomas College Thrissur',
  passCode = 'SRI27-PASS',
  eventName = 'FEST PASS',
  status = 'VERIFIED'
}) {
  const isVerified = String(status).toUpperCase() === 'VERIFIED';
  const qrFallbackUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(passCode)}&margin=4`;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Srishti 2.7 Entry Pass</title>
</head>
<body style="margin: 0; padding: 25px 0; background-color: #030406; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #ffffff;">
  
  <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #030406;">
    <tr>
      <td align="center" style="padding: 10px;">
        
        <!-- Header message -->
        <table cellpadding="0" cellspacing="0" border="0" style="max-width: 660px; width: 100%; margin-bottom: 22px; text-align: center;">
          <tr>
            <td align="center">
              <img src="https://srishti2-7.vercel.app/assets/logo.png" width="56" height="56" alt="Srishti 2.7 Logo" style="display: block; margin: 0 auto 12px auto; width: 56px; height: 56px; object-fit: contain; border: 0;" />
              <p style="color: #a1a1aa; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; margin: 0 0 6px 0;">Official Srishti 2.7 Pass</p>
              <h2 style="color: #ffffff; font-size: 22px; margin: 0; font-weight: 800; letter-spacing: -0.3px;">YOUR DIGITAL DELEGATE PASS</h2>
            </td>
          </tr>
        </table>

        <!-- 1:1 CYBERNETIC PASS IMAGE (EMBEDDED INLINE VIA CID) -->
        <table cellpadding="0" cellspacing="0" border="0" width="660" style="max-width: 660px; width: 100%; margin: 0 auto; text-align: center;">
          <tr>
            <td align="center" style="padding: 0;">
              <img src="cid:srishti_entry_pass" alt="Srishti 2.7 Entry Pass" style="width: 100%; max-width: 660px; height: auto; border-radius: 16px; display: block; margin: 0 auto; box-shadow: 0 20px 50px rgba(0,0,0,0.85); border: 1px solid #27272a;" />
            </td>
          </tr>
        </table>

        <!-- Fallback / Accessible Information Box -->
        <table cellpadding="0" cellspacing="0" border="0" width="660" style="max-width: 660px; width: 100%; margin-top: 22px; background-color: #080a0f; border-radius: 14px; border: 1px solid #1e222d;">
          <tr>
            <td style="padding: 24px 28px;">
              <table cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td valign="middle">
                    <div style="font-size: 10px; color: #71717a; letter-spacing: 2px; font-weight: bold; text-transform: uppercase;">DELEGATE</div>
                    <div style="font-size: 21px; color: #ffffff; font-weight: 800; margin: 4px 0 2px 0; text-transform: uppercase;">${attendeeName}</div>
                    <div style="font-size: 13px; color: #a1a1aa;">${college}</div>
                  </td>
                  <td align="right" valign="middle">
                    <div style="font-size: 10px; color: #71717a; letter-spacing: 2px; font-weight: bold; text-transform: uppercase;">PASS CODE</div>
                    <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace; font-size: 20px; color: #ffffff; font-weight: 800; margin: 4px 0 4px 0;">${passCode}</div>
                    <div style="font-size: 12px; color: ${isVerified ? '#ffffff' : '#a1a1aa'}; font-weight: 700; letter-spacing: 0.8px;">
                      ${isVerified ? '● VERIFIED' : '● PENDING'}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        <!-- Instructions & Portal Button -->
        <table cellpadding="0" cellspacing="0" border="0" style="max-width: 660px; width: 100%; margin-top: 25px; text-align: center;">
          <tr>
            <td>
              <p style="color: #71717a; font-size: 13px; line-height: 1.55; margin: 0 0 20px 0;">
                Present this digital pass or QR code at the registration desk for instant venue access.
                The card is also attached as a high-resolution PNG image to this email.
              </p>
              <div>
                <a href="https://srishti2-7.vercel.app/profile" target="_blank" style="display: inline-block; background-color: #ffffff; color: #000000; text-decoration: none; padding: 13px 32px; border-radius: 10px; font-weight: 700; font-size: 14px; letter-spacing: 0.2px;">
                  Open Delegate Portal &rarr;
                </a>
              </div>
              <p style="color: #52525b; font-size: 11px; margin-top: 28px;">
                &copy; 2026 SRISHTI 2.7 &bull; Department of Computer Science &bull; St. Thomas College (Autonomous), Thrissur
              </p>
            </td>
          </tr>
        </table>

      </td>
    </tr>
  </table>

</body>
</html>
  `;
}
