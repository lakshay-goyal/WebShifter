# Fictional example completion

27 graph nodes, 52 session message variants, 2 draft template variants, 7 included intents and 36 scenario cases across English and Hindi.

72/72 conversation simulations pass on the reference runtime engine (the same engine the Shopify plugin runs; the WordPress engine passes the same conversation vectors). These are synthetic tests, not live WhatsApp messages or provider approvals.

Regenerated through the agent CLI, not a script: `manifest record` for every stage, `simulate`, then `export --target shopify`, which wrote a runtime bundle with `meta.runtime_profile` `whatsapp/2`. Order tracking uses the `order_status` lookup: the platform adapter checks the order number against the phone number on the order. If the client has not switched order lookup on, the chat goes to a person. A language menu switches the conversation to Hindi.

Open work: client retention confirmation, provider setup and template approval, the client switching on order lookup (the Shopify `read_orders` scope, or WooCommerce), and acceptance evidence on a live number. go_live=false.
