# Business Finder App

## WhatsApp CRM Setup

The WhatsApp CRM uses the official WhatsApp Business Platform / Cloud API for automated inbox sync and replies. The older WhatsApp bulk sender remains separate and uses its existing flow.

Required Cloud API values:

- `WHATSAPP_BUSINESS_ACCOUNT_ID`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- `WHATSAPP_API_VERSION` defaults to `v26.0`

You can set these as environment variables before starting Electron, or enter them in the WhatsApp CRM setup screen. Entered secrets are stored by the Electron backend only; the renderer receives only redacted configuration flags.

Webhook endpoints started by the Electron backend:

- `GET /webhooks/whatsapp` for Meta webhook verification
- `POST /webhooks/whatsapp` for incoming messages and delivery/read/failed status updates

The local default endpoint is `http://127.0.0.1:28783/webhooks/whatsapp`. Meta requires a public HTTPS webhook URL, so expose that local endpoint through a trusted tunnel or deploy equivalent backend routing, then add the public URL in Meta Developer settings.

### Built-in ngrok tunnel

The WhatsApp CRM setup screen includes an ngrok tunnel panel. The user can paste their own ngrok auth token, optionally enter a reserved/static ngrok domain, and click **Start**. The Electron backend starts ngrok inside the app and saves the generated public webhook URL back into the CRM settings.

Use the generated **Webhook URL** value in Meta Developer settings. Free ngrok URLs can change after every restart; use a reserved/static ngrok domain if the webhook URL must stay the same.

Contact chat actions now open or create a conversation inside the CRM. Sending from inside the app requires Cloud API mode; manual mode can only copy a `https://wa.me/<number>?text=<message>` preview link and does not sync inbox messages, delivery statuses, read receipts, or automated replies.
