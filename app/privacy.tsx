import LegalDocument from '@/components/LegalDocument';

/**
 * Privacy Policy — placeholder skeleton. The operator will supply the final
 * text; until then every section is a description of scope, not a policy.
 */
export default function PrivacyScreen() {
  return (
    <LegalDocument
      title="Privacy Policy"
      sections={[
        {
          heading: 'Who we are',
          body: 'To be completed: the operator responsible for your personal information and how to contact them.',
        },
        {
          heading: 'What the service does',
          body: 'To be completed: a plain-language summary of the app and why it needs personal information to work.',
        },
        {
          heading: 'Data we collect',
          body: 'To be completed: sign-in details (phone number or passkey email), guest details entered when reserving, reservation history, and approximate location if you allow it for the map.',
        },
        {
          heading: 'How we use and share it',
          body: 'To be completed: to sign you in, to pass your reservation to the property, and to comply with short-stay regulations. Who it is shared with and for how long it is kept.',
        },
        {
          heading: 'Bookings and cancellation',
          body: 'To be completed: what reservation data the property receives and what happens to it if you cancel.',
        },
        {
          heading: 'Contact',
          body: 'To be completed: how to access, correct or delete your information, and how to complain.',
        },
      ]}
    />
  );
}
