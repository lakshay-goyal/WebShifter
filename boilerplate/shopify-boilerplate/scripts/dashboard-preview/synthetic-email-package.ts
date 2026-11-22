/** Public fictional content for the isolated preview. Never imported by production routes. */
export function loadPreviewEmailPackage() {
  const subjects = [
    "Welcome to a little more possibility",
    "A few things we think you’ll love",
    "Find your next everyday favorite",
    "Made for the way you live",
    "A fresh perspective for your space",
    "Thank you for being here",
  ];
  const headings = [
    "Good things start here.",
    "A little inspiration, just for you.",
    "Find something that feels like you.",
    "Room for something new.",
    "Make your next move.",
    "You’re part of the story.",
  ];
  const footer =
    '<p style="font-size:11px;color:#647166">{{ store.name }}<br>{{ store.postal_address }}</p><p style="font-size:11px"><a href="{{ unsubscribe_url | url }}">Unsubscribe</a> · <a href="{{ preferences_url | url }}">Preferences</a></p>';
  const emails = Object.fromEntries(
    subjects.map((subject, index) => [
      `email_${index + 1}`,
      {
        subject,
        html: `<!doctype html><html><body style="margin:0;background:#f2f5ee;color:#233e32;font:15px/1.7 Arial"><div style="max-width:560px;margin:auto;background:white"><div style="padding:24px 32px;border-bottom:1px solid #e5ede7;font-size:17px;font-weight:bold">NORTHSTAR<span style="color:#08734f"> / </span></div><div style="padding:34px 32px;background:${index % 2 ? "#e6f0df" : "#075c3f"};color:${index % 2 ? "#233e32" : "#fff"}"><p style="font-size:10px;letter-spacing:2px">A NEW PERSPECTIVE</p><h1 style="font-size:32px;line-height:1.2;letter-spacing:-1px">${headings[index]}</h1><p>A thoughtful start to your next chapter.</p></div><div style="padding:26px 32px"><p>Hi {{ customer.first_name | default: "there" }},</p><p>Discover useful things, considered details and ideas for your everyday. Take a look around when you have a moment.</p><p><a style="display:inline-block;background:#075c3f;padding:12px 23px;border-radius:5px;color:white;text-decoration:none" href="{{ store.url | url }}">Explore the collection →</a></p></div><div style="padding:15px 32px;background:#f2f5ee">${footer}</div></div></body></html>`,
        text: `Hi {{ customer.first_name | default: "there" }},\n${headings[index]}\nExplore: {{ store.url | url }}\n{{ store.postal_address }}\nUnsubscribe: {{ unsubscribe_url | url }}\nPreferences: {{ preferences_url | url }}`,
      },
    ]),
  );
  return {
    schema: "agency-email-bundle/v1",
    emails,
    workflows: [0, 1].map((index) => ({
      schema: "urn:emailkit:workflow",
      schema_version: "1-0-0",
      status: "validated",
      workflow_id: `series_${index}`,
      trigger: { event: "customer.subscribed" },
      legal_class: "commercial",
      guard: {
        all: [{ fact: "consent.marketing_email", op: "eq", value: true }],
      },
      variables: [
        "customer.first_name",
        "store.name",
        "store.url",
        "store.postal_address",
        "unsubscribe_url",
        "preferences_url",
      ].map((path) => ({ path, required: true })),
      start_at: "first",
      steps: [
        {
          id: "first",
          type: "send_email",
          email_id: `email_${index * 3 + 1}`,
          next: "wait",
        },
        { id: "wait", type: "wait", duration: "PT86400S", next: "second" },
        {
          id: "second",
          type: "send_email",
          email_id: `email_${index * 3 + 2}`,
          next: "wait_again",
        },
        {
          id: "wait_again",
          type: "wait",
          duration: "PT172800S",
          next: "third",
        },
        {
          id: "third",
          type: "send_email",
          email_id: `email_${index * 3 + 3}`,
          next: "end",
        },
        { id: "end", type: "exit" },
      ],
    })),
  };
}
