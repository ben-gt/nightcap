// Shared door-code copy. Pass 2 unified the confirmation screen and the stay
// card into one mental model, so the demo-code notice must read identically in
// both places. It is shown ONLY when the booking's `codeSimulated` flag is
// true — i.e. the server's simulated lock driver issued the code — and
// disappears automatically once a real driver issues codes.

export const DEMO_CODE_NOTICE = "Demo code — this property's lock isn't connected yet.";

export const CODE_UNAVAILABLE_NOTICE = "Your door code isn't available yet.";
