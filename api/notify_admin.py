import os
import json
import html
import smtplib
from datetime import datetime, timezone, timedelta
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from http.server import BaseHTTPRequestHandler

IST = timezone(timedelta(hours=5, minutes=30))
ALLOWED_EVENT_TYPES = {"signin", "admin_signin", "profile_created", "registration", "payment"}


def format_ist_now() -> str:
    return datetime.now(IST).strftime("%d %b %Y, %I:%M:%S %p IST")


def sanitize_text(val, max_len: int = 300) -> str:
    if val is None:
        return ""
    return str(val).strip()[:max_len]


def build_email(event_type: str, data: dict):
    now_str = format_ist_now()
    email = sanitize_text(data.get("email"), 150)
    name = sanitize_text(data.get("name"), 120)
    phone = sanitize_text(data.get("phone"), 40)
    college = sanitize_text(data.get("college"), 180)
    department = sanitize_text(data.get("department"), 120)
    year = sanitize_text(data.get("year"), 60)
    participant_code = sanitize_text(data.get("participant_code"), 60)
    event_name = sanitize_text(data.get("event_name"), 150)
    event_code = sanitize_text(data.get("event_code"), 60)
    amount = sanitize_text(data.get("amount"), 40)
    payment_status = sanitize_text(data.get("payment_status"), 40)
    payment_method = sanitize_text(data.get("payment_method"), 40)
    payment_reference = sanitize_text(data.get("payment_reference"), 300)
    proof_url = sanitize_text(data.get("proof_url"), 500)
    team_members = data.get("team_members")
    source = sanitize_text(data.get("source"), 80)

    if event_type == "admin_signin":
        tag = "ADMIN SIGN-IN"
        title = "Admin / Staff Signed In"
        subject = f"[SRISHTI 2.7] Admin Sign-In: {email or name or 'Staff'}"
        rows = [
            ("Email", html.escape(email or "N/A")),
            ("Source", html.escape(source or "Admin Dashboard")),
            ("Time", html.escape(now_str)),
        ]
    elif event_type == "profile_created":
        tag = "NEW PARTICIPANT PROFILE"
        title = "Participant Profile Created"
        subject = f"[SRISHTI 2.7] New Profile: {name or email} ({participant_code or 'NEW'})"
        rows = [
            ("Name", html.escape(name or "N/A")),
            ("Pass Code", html.escape(participant_code or "N/A")),
            ("Email", html.escape(email or "N/A")),
            ("Phone", html.escape(phone or "N/A")),
            ("College", html.escape(college or "N/A")),
            ("Dept / Year", html.escape(f"{department or 'N/A'} • {year or 'N/A'}")),
            ("Time", html.escape(now_str)),
        ]
    elif event_type in ("registration", "payment"):
        tag = "NEW REGISTRATION & PAYMENT" if event_type == "registration" else "PAYMENT UPDATE"
        display_event = event_name or event_code or "Event"
        display_amt = f"₹{amount}" if amount != "" else "₹0"
        title = f"{display_event} — {display_amt}"
        status_label = (payment_status or "pending").upper()
        subject = f"[SRISHTI 2.7] Registration: {display_event} — {name or email} ({display_amt} / {status_label})"

        if isinstance(team_members, list) and team_members:
            formatted = []
            for idx, m in enumerate(team_members[:10], start=1):
                if isinstance(m, dict):
                    m_name = html.escape(sanitize_text(m.get("name"), 80) or "Member")
                    m_college = html.escape(sanitize_text(m.get("college"), 140))
                    m_phone = html.escape(sanitize_text(m.get("phone"), 30))
                    m_email = html.escape(sanitize_text(m.get("email"), 120))
                    line = f"{idx}. {m_name}"
                    if m_college:
                        line += f" — {m_college}"
                    if m_phone:
                        line += f" ({m_phone})"
                    if m_email:
                        line += f" — {m_email}"
                    formatted.append(line)
                else:
                    formatted.append(f"{idx}. {html.escape(sanitize_text(m, 100))}")
            team_html = "<br/>".join(formatted)
        else:
            team_html = "Solo / None"

        badge_color = "#22c55e" if status_label == "VERIFIED" else "#f59e0b"
        status_html = f'<span style="color:{badge_color};font-weight:700;">{html.escape(status_label)}</span>'
        if payment_method:
            status_html += f" ({html.escape(payment_method)})"

        rows = [
            ("Event", html.escape(f"{display_event}{f' ({event_code})' if event_code else ''}")),
            ("Amount", html.escape(display_amt)),
            ("Payment Status", status_html),
        ]
        if payment_reference:
            rows.append(("Payment Ref", html.escape(payment_reference)))
        if proof_url.startswith("https://"):
            safe_url = html.escape(proof_url, quote=True)
            rows.append(("Payment Proof", f'<a href="{safe_url}" style="color:#38bdf8;">View Screenshot ↗</a>'))
        rows.extend([
            ("Participant", html.escape(f"{name or 'N/A'}{f' ({participant_code})' if participant_code else ''}")),
            ("Email", html.escape(email or "N/A")),
            ("Phone", html.escape(phone or "N/A")),
            ("College", html.escape(college or "N/A")),
            ("Dept / Year", html.escape(f"{department or 'N/A'} • {year or 'N/A'}")),
            ("Team Members", team_html),
            ("Time", html.escape(now_str)),
        ])
    else:  # signin
        tag = "NEW SIGN-IN"
        title = "Participant Signed In"
        subject = f"[SRISHTI 2.7] New Sign-In: {name or email or 'Participant'}"
        rows = [
            ("Email", html.escape(email or "N/A")),
            ("Name", html.escape(name or "Not yet provided")),
            ("Source", html.escape(source or "Website")),
            ("Time", html.escape(now_str)),
        ]

    rows_html = "".join(
        f"""<tr>
          <td style="padding:7px 14px 7px 0;color:#94a3b8;font-size:13px;vertical-align:top;white-space:nowrap;">{html.escape(label)}</td>
          <td style="padding:7px 0;color:#f8fafc;font-size:13px;font-weight:600;word-break:break-word;">{value}</td>
        </tr>"""
        for label, value in rows
    )

    recipient = os.environ.get("ADMIN_NOTIFY_EMAIL", "tsrknight@gmail.com")
    body_html = f"""<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#05070d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <div style="max-width:560px;margin:0 auto;background:#0b1020;border:1px solid #1e293b;border-radius:16px;padding:26px;">
    <div style="font-size:11px;letter-spacing:2px;color:#38bdf8;text-transform:uppercase;margin-bottom:6px;font-weight:700;">SRISHTI 2.7 // {html.escape(tag)}</div>
    <h2 style="margin:0 0 16px 0;font-size:20px;color:#ffffff;">{html.escape(title)}</h2>
    <table width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #1e293b;border-bottom:1px solid #1e293b;padding:8px 0;">
      {rows_html}
    </table>
    <div style="margin-top:16px;font-size:11px;color:#64748b;">Automated alert sent to {html.escape(recipient)}</div>
  </div>
</body>
</html>"""

    return recipient, subject, body_html


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status_code: int, payload: dict):
        self.send_response(status_code)
        self.send_header("Content-type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_POST(self):
        try:
            app_password = os.environ.get("SRISHTI_GMAIL_APP_PASSWORD")
            gmail_account = os.environ.get("SRISHTI_GMAIL_ACCOUNT", "srishti2.7stc@gmail.com")

            if not app_password:
                return self._send_json(500, {"success": False, "error": "Mail server is not configured."})

            content_length = int(self.headers.get("Content-Length", 0))
            if content_length <= 0 or content_length > 65536:
                return self._send_json(400, {"success": False, "error": "Invalid payload size."})

            post_data = self.rfile.read(content_length)
            body = json.loads(post_data.decode("utf-8"))

            event_type = sanitize_text(body.get("type"), 40).lower()
            if event_type not in ALLOWED_EVENT_TYPES:
                return self._send_json(400, {"success": False, "error": "Invalid notification type."})

            data = body.get("data") if isinstance(body.get("data"), dict) else body
            recipient, subject, body_html = build_email(event_type, data)

            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = f"Srishti Alerts <{gmail_account}>"
            msg["To"] = recipient
            msg.attach(MIMEText(body_html, "html"))

            with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
                server.login(gmail_account, app_password)
                server.sendmail(gmail_account, recipient, msg.as_string())

            return self._send_json(200, {"success": True})

        except Exception as e:
            return self._send_json(500, {"success": False, "error": str(e)})

    def do_OPTIONS(self):
        self.send_response(200, "ok")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "X-Requested-With, Content-type")
        self.end_headers()
