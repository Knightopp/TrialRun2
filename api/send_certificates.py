import base64
import json
import os
import re
import smtplib
import urllib.error
import urllib.request
from email.header import Header
from email.mime.image import MIMEImage
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from http.server import BaseHTTPRequestHandler

# Matches src/supabaseClient.js (pinned shared project)
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://sdkadflrxjdhxduwvrsz.supabase.co").rstrip("/")
SUPABASE_ANON_KEY = os.environ.get(
    "SUPABASE_ANON_KEY",
    os.environ.get("VITE_SUPABASE_ANON_KEY", "sb_publishable_WQB6od9EydJmJ_RmqncFuw_KzBjwg1w"),
)

EMAIL_RE = re.compile(r"^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$")
SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
MAX_BODY_BYTES = 5_000_000  # Guard against oversized bodies (Vercel caps ~4.5 MB)
MAX_ATTACHMENTS = 10


def clean_header_value(val, max_len: int = 200) -> str:
    return re.sub(r"[\r\n]+", " ", str(val or "")).strip()[:max_len]


def sanitize_filename(raw_name: str, mime_type: str, idx: int) -> str:
    base = os.path.basename(clean_header_value(raw_name, 120))
    base = SAFE_NAME_RE.sub("_", base).strip("._") or f"certificate_{idx}"
    ext = ".jpg" if mime_type == "image/jpeg" else ".png"
    stem = re.sub(r"\.(png|jpe?g)$", "", base, flags=re.IGNORECASE) or f"certificate_{idx}"
    return f"{stem[:80]}{ext}"


def verify_supabase_admin(bearer_token: str) -> tuple[bool, int, str]:
    """Verifies the caller's Supabase JWT has admin privileges via public.is_srishti_admin()."""
    if not bearer_token:
        return False, 401, "Missing admin session token. Please sign in to the Admin Panel."

    rpc_url = f"{SUPABASE_URL}/rest/v1/rpc/is_srishti_admin"
    req = urllib.request.Request(
        rpc_url,
        data=b"{}",
        method="POST",
        headers={
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": f"Bearer {bearer_token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "srishti-cert-mailer/1.0",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = resp.read().decode("utf-8", errors="replace").strip()
            is_admin = json.loads(raw) if raw else False
            if is_admin is True:
                return True, 200, ""
            return False, 403, "Forbidden: only SRISHTI admins can send certificates."
    except urllib.error.HTTPError as err:
        if err.code in (401, 403):
            return False, err.code, "Unauthorized: admin session is invalid or expired."
        return False, 502, f"Admin verification failed (HTTP {err.code})."
    except Exception:
        return False, 502, "Could not verify admin session right now."


def build_certificate_email_message(
    gmail_account: str,
    sender_name: str,
    to_email: str,
    subject: str,
    body_text: str,
    attachments: list[dict],
):
    msg = MIMEMultipart("mixed")
    msg["From"] = formataddr((str(Header(sender_name, "utf-8")), gmail_account)) if sender_name else gmail_account
    msg["To"] = to_email
    msg["Subject"] = Header(subject, "utf-8")

    msg.attach(MIMEText(body_text, "plain", "utf-8"))

    used_names = set()
    for idx, att in enumerate(attachments, start=1):
        mime_type = str(att.get("mimeType") or "image/png").lower().strip()
        if mime_type not in ("image/png", "image/jpeg"):
            raise ValueError(f"Unsupported attachment type: {mime_type}")

        raw_b64 = str(att.get("contentBase64") or "").strip()
        if "," in raw_b64 and raw_b64.startswith("data:"):
            raw_b64 = raw_b64.split(",", 1)[1]
        if not raw_b64:
            raise ValueError(f"Attachment #{idx} is empty.")

        try:
            img_bytes = base64.b64decode(raw_b64, validate=True)
        except Exception:
            raise ValueError(f"Attachment #{idx} contains invalid base64 image data.")

        filename = sanitize_filename(att.get("filename") or "", mime_type, idx)
        dedup = filename
        stem, ext = os.path.splitext(filename)
        n = 2
        while dedup.lower() in used_names:
            dedup = f"{stem}_{n}{ext}"
            n += 1
        used_names.add(dedup.lower())

        subtype = "jpeg" if mime_type == "image/jpeg" else "png"
        part = MIMEImage(img_bytes, _subtype=subtype, name=dedup)
        part.add_header("Content-Disposition", "attachment", filename=dedup)
        msg.attach(part)

    return msg, len(used_names)


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status_code: int, payload: dict):
        self.send_response(status_code)
        self.send_header("Content-type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "X-Requested-With, Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_OPTIONS(self):
        self._send_json(200, {"ok": True})

    def do_POST(self):
        try:
            app_password = os.environ.get("SRISHTI_GMAIL_APP_PASSWORD")
            gmail_account = os.environ.get("SRISHTI_GMAIL_ACCOUNT", "srishti2.7stc@gmail.com")
            if not app_password:
                return self._send_json(500, {"success": False, "error": "Site Gmail mailer (SRISHTI_GMAIL_APP_PASSWORD) is not configured on Vercel."})

            auth_header = self.headers.get("Authorization", "")
            bearer = auth_header[7:].strip() if auth_header.startswith("Bearer ") else ""
            ok, auth_status, auth_err = verify_supabase_admin(bearer)
            if not ok:
                return self._send_json(auth_status, {"success": False, "error": auth_err})

            content_length = int(self.headers.get("Content-Length", 0))
            if content_length <= 0:
                return self._send_json(400, {"success": False, "error": "Empty request body."})
            if content_length > MAX_BODY_BYTES:
                return self._send_json(413, {"success": False, "error": "Certificate bundle exceeds serverless payload limit."})

            post_data = self.rfile.read(content_length)
            body = json.loads(post_data.decode("utf-8"))

            to_email = clean_header_value(body.get("to"), 160)
            subject = clean_header_value(body.get("subject"), 200)
            body_text = str(body.get("body") or "").strip()[:10000]
            sender_name = clean_header_value(body.get("senderName") or "SRISHTI 2.7 Organizing Team", 100)
            attachments = body.get("attachments")

            if not to_email or not EMAIL_RE.match(to_email):
                return self._send_json(400, {"success": False, "error": "Valid recipient email address is required."})
            if not subject:
                return self._send_json(400, {"success": False, "error": "Email subject is required."})
            if not isinstance(attachments, list) or len(attachments) == 0:
                return self._send_json(400, {"success": False, "error": "At least one certificate attachment is required."})
            if len(attachments) > MAX_ATTACHMENTS:
                return self._send_json(400, {"success": False, "error": f"Maximum {MAX_ATTACHMENTS} attachments allowed per email."})

            msg, attached_count = build_certificate_email_message(
                gmail_account=gmail_account,
                sender_name=sender_name,
                to_email=to_email,
                subject=subject,
                body_text=body_text,
                attachments=attachments,
            )

            with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=25) as server:
                server.login(gmail_account, app_password)
                server.sendmail(gmail_account, to_email, msg.as_string())

            return self._send_json(200, {
                "success": True,
                "sentFrom": gmail_account,
                "to": to_email,
                "attachmentCount": attached_count,
            })
        except ValueError as ve:
            return self._send_json(400, {"success": False, "error": str(ve)})
        except Exception as e:
            return self._send_json(500, {"success": False, "error": str(e)})
