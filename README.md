# Smart Document Converter & Services

A small multi-page website with a browser-based document converter, a typing-service request page, sample package cards, and a starter Razorpay checkout backend.

## Pages

- `index.html` — existing converter: TXT/PDF/DOCX/JPG/PNG import, editing, find/replace, statistics, copy, and TXT/DOCX/PDF export.
- `typing-service.html` — service descriptions and a request form. The form downloads a local `.txt` request summary; it does not email it or upload files.
- `premium.html` — editable sample Basic / Standard / Premium package cards and Razorpay checkout starter.

## Run the website locally

1. Keep the HTML, JS, and CSS files together in the same folder.
2. Open the folder in VS Code and run Live Server on `index.html` (normally port 5500). Use the navigation bar to open the other pages.
3. The converter uses browser-side libraries from CDNs, so an internet connection is required for those features.

## Configure the payment backend (Razorpay starter)

The checkout will not accept payments until you configure the backend. Do not expose a gateway secret in frontend code.

1. Install Node.js 18 or later.
2. Create a Razorpay account and use **test mode** while developing. In the Razorpay Dashboard, create API keys and copy the test Key ID and Key Secret.
3. In this project folder, open a terminal and run:
   ```bash
   npm install
   ```
4. Copy `.env.example` to `.env`. Fill in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` with your test credentials. Keep `.env` private; it is ignored by Git.
5. Start the API:
   ```bash
   npm start
   ```
   The API listens on `https://smart-document-hub-w9j5.onrender.com`. Check `https://smart-document-hub-w9j5.onrender.com` and confirm `paymentConfigured` is `true`.
6. Open the frontend through Live Server on `http://127.0.0.1:5500` or `http://localhost:5500`, then go to **Premium Package**, enter a name and email, and choose a package. The frontend asks the server to create an order; the secret remains on the server.
7. Test the checkout with Razorpay's current test-mode methods and verify the payment result in the Dashboard. Use only official gateway test instructions for the current supported test payment method.

### Before going live

This is an integration starter, not a production-ready commerce system. Before taking real payments:

- Complete business/account verification and configure production API keys securely in your hosting provider's environment settings.
- Serve the site and API over HTTPS; configure exact production origins in `ALLOWED_ORIGINS`.
- Implement persistent order records and customer/order status, idempotency, webhook signature verification, reconciliation, refund/cancellation handling, support contact, and audit logs.
- On the server, fetch the payment/order from Razorpay and verify captured status, currency, and amount against the saved order before granting access. A valid checkout signature alone must not be treated as proof of captured payment.
- Do not grant premium entitlements from a frontend-only success callback. Connect verified payments to a database and account/entitlement system.
- Publish accurate terms, privacy, refund/cancellation, pricing, and service-delivery information.
- Review security, rate limits, validation, logging, and applicable legal/tax requirements.

## Important implementation notes

- Package prices (₹199, ₹499, ₹999) and benefits are sample content. Edit both `premium.html` and the server-side `packages` object in `server.js` together if changing prices. The backend, not the browser, decides the payable amount.
- The verification route validates the checkout signature but intentionally does not create a database order or grant package access. Those production steps must be implemented before selling.
- Typing service requests are only downloaded to the user's device. Add a secure backend or business email workflow if requests need to be delivered automatically.
- Legacy `.doc` files are not supported; save them as `.docx` first. PDF text extraction reads selectable text; scanned PDFs need OCR separately. Image OCR is configured for English.
- The converter processes files in the browser. External libraries load from CDNs.

## Project files

`index.html`, `typing-service.html`, `premium.html`, `style.css`, `script.js`, `typing-service.js`, `premium.js`, `server.js`, `package.json`, `.env.example`, `.gitignore`, `README.md`.
