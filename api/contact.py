import os
import re
import json
import html
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from http.server import BaseHTTPRequestHandler

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def clean_header_value(val: str) -> str:
    return re.sub(r"[\r\n]+", " ", (val or "").strip())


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
                return self._send_json(500, {
                    "success": False,
                    "error": "Mail server is not configured. Please email srishti2.7stc@gmail.com directly."
                })

            content_length = int(self.headers.get("Content-Length", 0))
            if content_length <= 0 or content_length > 65536:
                return self._send_json(400, {"success": False, "error": "Invalid request payload size."})

            post_data = self.rfile.read(content_length)
            body = json.loads(post_data.decode("utf-8"))

            name = clean_header_value(str(body.get("name", "")))[:100]
            sender_email = clean_header_value(str(body.get("email", "")).lower())[:150]
            phone = clean_header_value(str(body.get("phone", "")))[:30]
            topic = clean_header_value(str(body.get("topic", "General Inquiry")))[:80] or "General Inquiry"
            message = str(body.get("message", "")).strip()[:3000]

            if len(name) < 2:
                return self._send_json(400, {"success": False, "error": "Please enter your full name."})
            if not EMAIL_RE.match(sender_email):
                return self._send_json(400, {"success": False, "error": "Please enter a valid email address."})
            if len(message) < 5:
                return self._send_json(400, {"success": False, "error": "Please enter a message (at least 5 characters)."})

            safe_name = html.escape(name)
            safe_email = html.escape(sender_email)
            safe_phone = html.escape(phone or "Not provided")
            safe_topic = html.escape(topic)
            safe_message = html.escape(message).replace("\n", "<br/>")

            html_body = f"""<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <div style="max-width:560px;margin:0 auto;background:#111115;border:1px solid #27272a;border-radius:14px;padding:28px;">
    <div style="font-size:11px;letter-spacing:2px;color:#38bdf8;text-transform:uppercase;margin-bottom:6px;">SRISHTI 2.7 // CONTACT DESK</div>
    <h2 style="margin:0 0 16px 0;font-size:20px;color:#ffffff;">New Inquiry: {safe_topic}</h2>
    <div style="border-top:1px solid #27272a;border-bottom:1px solid #27272a;padding:14px 0;margin-bottom:16px;font-size:14px;line-height:1.7;">
      <div><strong style="color:#a1a1aa;">From:</strong> {safe_name}</div>
      <div><strong style="color:#a1a1aa;">Email:</strong> <a href="mailto:{safe_email}" style="color:#38bdf8;">{safe_email}</a></div>
      <div><strong style="color:#a1a1aa;">Phone:</strong> {safe_phone}</div>
      <div><strong style="color:#a1a1aa;">Topic:</strong> {safe_topic}</div>
    </div>
    <div style="font-size:14px;line-height:1.65;color:#e4e4e7;">{safe_message}</div>
    <div style="margin-top:20px;font-size:11px;color:#71717a;">Reply directly to {safe_email} • St. Thomas College (Autonomous), Thrissur</div>
  </div>
</body>
</html>"""

            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"[SRISHTI 2.7 Contact] {topic} — {name}"
            msg["From"] = f"Srishti Contact Desk <{gmail_account}>"
            msg["To"] = gmail_account
            msg["Reply-To"] = sender_email
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
                server.login(gmail_account, app_password)
                server.sendmail(gmail_account, gmail_account, msg.as_string())

            return self._send_json(200, {
                "success": True,
                "message": "Your message has been delivered to srishti2.7stc@gmail.com!"
            })

        except Exception as e:
            return self._send_json(500, {"success": False, "error": str(e)})

    def do_OPTIONS(self):
        self.send_response(200, "ok")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "X-Requested-With, Content-type, Authorization")
        self.end_headers()
