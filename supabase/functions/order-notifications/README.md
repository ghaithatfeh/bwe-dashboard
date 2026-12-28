# WhatsApp order notifications

The database queues a message when an order is placed or its status changes.
Every minute `pg_cron` calls this function, which sends the waiting messages
through Twilio. The dashboard shows the result on each order.

| Event                                | Customer                  | Owner             |
| ------------------------------------ | ------------------------- | ----------------- |
| New order                            | yes                       | yes               |
| Confirmed, delivering, cancelled     | yes, after 2 minutes      | yes, with who did it |
| Processing, completed, moved back, restored | no                 | yes, with who did it |

Customers get the language they used at checkout. The owner gets Arabic
(`OWNER_LOCALE` in `messages.ts`). The owner's number is set in the dashboard
under Settings; while it is empty, only customers get messages.

## 1. Twilio templates

The texts are in `create-templates.ts`. Run these in this folder:

```
deno run create-templates.ts --preview
deno run --allow-net=content.twilio.com create-templates.ts
```

The first only shows the messages with example values. The second asks for the
Account SID and Auth Token, creates the 8 templates and submits them to
WhatsApp as Utility. It ends with the value for `TWILIO_TEMPLATES`. Run it
again to see whether they are approved.

An approved text can't be edited here: delete the template in Twilio, change
the text and run the script again.

## 2. Database

Apply `supabase/migrations/20261228120000_order_notifications.sql` **before**
deploying the website or the dashboard: the new website sends the order's
language, which the old `place_order()` rejects.

## 3. Function secrets

Under Edge Functions → Secrets in Supabase:

| Name                   | Value                                                               |
| ---------------------- | ------------------------------------------------------------------- |
| `TWILIO_ACCOUNT_SID`   | `AC…`                                                               |
| `TWILIO_AUTH_TOKEN`    | The account's auth token. Also used to verify delivery reports.     |
| `TWILIO_FROM`          | `whatsapp:+…` (the WhatsApp sender), or a Messaging Service `MG…`   |
| `TWILIO_TEMPLATES`     | The JSON printed by `create-templates.ts`                           |
| `NOTIFICATIONS_SECRET` | A long random string, e.g. from `openssl rand -hex 32`              |

Then deploy. The flag is needed because the callers have no Supabase login;
the function checks them itself.

```
supabase functions deploy order-notifications --no-verify-jwt
```

## 4. Turn it on

Run in the SQL editor, with the same random string as above:

```sql
SELECT vault.create_secret('https://<project>.supabase.co/functions/v1/order-notifications', 'order_notifications_url');
SELECT vault.create_secret('<NOTIFICATIONS_SECRET>', 'order_notifications_secret');
```

Messages queued in the 6 hours before this step are sent right away; older
ones are marked as failed.

To turn everything off: `SELECT cron.unschedule('send-order-notifications');`

## If messages don't arrive

- The order in the dashboard shows each message's state and Twilio's error.
- Stuck on "Waiting": check the function's logs, then
  `SELECT * FROM net._http_response ORDER BY id DESC LIMIT 5;`
- "Sent" but never "Delivered": Twilio accepted the message, but it has not
  reached the phone. A customer without WhatsApp ends up as "Failed".
