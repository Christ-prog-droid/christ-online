# Christ Online Services

An online service shop where customers login with an email link, choose a service, type their task, and pay online by bank card or transfer.

## Services

Fixed price, pay immediately:
- Printing
- Photocopy
- Lamination
- Online Registration
- Scanning

No fixed price, price communicated later, then pay online:
- CAC Registration
- OPay Card
- Graphics Design
- Banner
- Assignment

## How it works

1. Customer enters email on login.html
2. Supabase sends a login link to their email
3. Customer clicks the link and lands on dashboard.html
4. Customer selects a service and types the task
5. Fixed-price services go straight to Paystack payment
6. No-price services are saved as awaiting_price
7. Admin sets the amount in Supabase and changes status to awaiting_payment
8. Customer sees the amount in My Orders and pays by card or transfer
9. Paystack webhook marks the order as paid

## Tech

- HTML and JavaScript
- Supabase for login and database
- Paystack for card and bank transfer payment
- Vercel for hosting and API functions
- GitHub for code

## Files

- login.html - email login link page
- dashboard.html - services, task form, and My Orders
- api/create-payment.js - creates Paystack payment
- api/paystack-webhook.js - confirms payment and marks order paid
- package.json - project dependencies

## Environment variables in Vercel

- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- PAYSTACK_SECRET_KEY
- SITE_URL

Never put secret keys in GitHub. Only the Supabase publishable key belongs in the HTML files.
