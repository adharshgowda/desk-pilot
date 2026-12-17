const cancelWords =
  /^(?:cancel|never\s*mind|stop|no|nope|abort|forget it|don't|do not|skip)\b/i;
const confirmWords =
  /^(?:yes|yeah|yep|yup|ok|okay|sure|go ahead|proceed|confirm|do it|yes please)\b/i;
const ordinals = [
  /^(?:1|one|first|1st|the first(?: one)?|option 1)$/i,
  /^(?:2|two|second|2nd|the second(?: one)?|option 2)$/i,
  /^(?:3|three|third|3rd|the third(?: one)?|option 3)$/i,
  /^(?:4|four|fourth|4th|the fourth(?: one)?|option 4)$/i,
];

function cleanCommand(text) {
  return String(text || "")
    .trim()
    .replace(/[.!?]+$/, "")
    .trim();
}

function needsClarification(input, { numbersActive = false } = {}) {
  const raw = cleanCommand(input);
  const lower = raw.toLowerCase().replace(/\s+/g, " ");
  if (!lower) return null;

  if (
    /^(?:open|launch|start)(?: (?:an? |the |my )?(?:app|program|something|it|this|that))?$/.test(
      lower,
    )
  ) {
    return {
      kind: "choose-command",
      question: "Which app, folder, or site would you like me to open?",
      options: [
        { label: "WhatsApp", command: "open whatsapp" },
        { label: "Email", command: "open email" },
        { label: "Chrome", command: "open chrome" },
        { label: "Downloads", command: "open downloads" },
      ],
    };
  }

  if (
    !numbersActive &&
    /^(?:click|tap|press)(?: (?:it|that|this|here|something|the button))?$/.test(
      lower,
    )
  ) {
    return {
      kind: "choose-command",
      question:
        "I'm not sure where to click. Should I show numbers on screen so you can pick?",
      options: [
        { label: "Show numbers", command: "show numbers" },
        { label: "Cancel", cancel: true },
      ],
    };
  }

  if (/^(?:type|write|enter)(?: (?:something|text|it|that))?$/.test(lower)) {
    return {
      kind: "fill-template",
      template: (reply) => "type " + reply,
      question: "What text would you like me to type?",
      options: [{ label: "Cancel", cancel: true }],
    };
  }

  if (
    /^(?:point|point (?:to|at)|highlight|show)(?: (?:it|that|something|a button))?$/.test(
      lower,
    )
  ) {
    return {
      kind: "fill-template",
      template: (reply) => "point to " + reply,
      question: "Which button or control should I highlight?",
      options: [
        { label: "Show numbers", command: "show numbers" },
        { label: "Cancel", cancel: true },
      ],
    };
  }

  if (
    /\b(?:delete|erase|remove|uninstall|format|shut\s*down|restart\s+(?:pc|computer|laptop)|empty\s+(?:trash|recycle\s*bin))\b/i.test(
      lower,
    )
  ) {
    return {
      kind: "confirm-command",
      question: `Before I do anything risky—do you confirm running “${raw}”?`,
      options: [
        { label: "Yes, do it", command: input, confirmed: true },
        { label: "Show numbers", command: "show numbers" },
        { label: "Cancel", cancel: true },
      ],
    };
  }

  return null;
}

function clarifyOpenMatches(query, matches) {
  if (!Array.isArray(matches) || matches.length <= 1) return null;
  const uniqueNames = [];
  const seen = new Set();
  for (const m of matches) {
    const key = String(m?.Name || "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniqueNames.push(m.Name);
    if (uniqueNames.length >= 4) break;
  }
  if (uniqueNames.length <= 1) return null;
  return {
    kind: "choose-command",
    question: `I found multiple matches for “${query}”. Which one should I open?`,
    options: [
      ...uniqueNames.map((name) => ({ label: name, command: "open " + name })),
      { label: "Cancel", cancel: true },
    ],
  };
}

function clarifyMissingApp(query) {
  return {
    kind: "choose-command",
    question: `I couldn't find “${query}” installed on your laptop. Should I search Google for it?`,
    options: [
      {
        label: "Search Google",
        command:
          "open https://www.google.com/search?q=" + encodeURIComponent(query),
        confirmed: true,
      },
      { label: "Cancel", cancel: true },
    ],
  };
}

function clarifyPointingAmbiguity(label, count) {
  return {
    kind: "choose-command",
    question: `I see ${count} controls matching “${label}”. Want me to show numbers so you can pick one?`,
    options: [
      { label: "Show numbers", command: "show numbers" },
      { label: "Cancel", cancel: true },
    ],
  };
}

function isQuestion(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed || trimmed.length > 400) return false;
  if (/\?\s*$/.test(trimmed)) return true;
  return /^(?:which|what|could you clarify|please clarify|do you mean|do you want me to|would you like me to|should i)\b/i.test(
    trimmed,
  );
}

function resolveClarification(pending, reply) {
  if (!pending) return null;
  const text = String(reply || "").trim();
  if (!text) return null;
  if (cancelWords.test(text)) return { cancelled: true };

  const options = Array.isArray(pending.options) ? pending.options : [];
  const nonCancel = options.filter((o) => !o.cancel);

  for (let i = 0; i < ordinals.length && i < nonCancel.length; i++) {
    if (ordinals[i].test(text)) {
      const opt = nonCancel[i];
      return opt.cancel
        ? { cancelled: true }
        : { command: opt.command, confirmed: !!opt.confirmed };
    }
  }

  if (confirmWords.test(text) && nonCancel.length >= 1) {
    const first = nonCancel[0];
    return { command: first.command, confirmed: true };
  }

  const lower = cleanCommand(text).toLowerCase();
  const matchedOption = options.find(
    (o) =>
      o.label.toLowerCase() === lower ||
      (!o.cancel && o.label.toLowerCase().includes(lower) && lower.length >= 2),
  );
  if (matchedOption) {
    return matchedOption.cancel
      ? { cancelled: true }
      : {
          command: matchedOption.command,
          confirmed: !!matchedOption.confirmed,
        };
  }

  if (
    pending.kind === "fill-template" &&
    typeof pending.template === "function"
  ) {
    return { command: pending.template(text), confirmed: true };
  }

  if (pending.kind === "ai-followup") {
    return { forward: `User clarification for your question: ${text}` };
  }

  return null;
}

module.exports = {
  needsClarification,
  clarifyOpenMatches,
  clarifyMissingApp,
  clarifyPointingAmbiguity,
  isQuestion,
  resolveClarification,
};
