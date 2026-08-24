import LegalDocument from '@/components/LegalDocument';

/**
 * Terms of Service — placeholder skeleton. The operator will supply the final
 * text; until then every section is a description of scope, not a term.
 */
export default function TermsScreen() {
  return (
    <LegalDocument
      title="Terms of Service"
      sections={[
        {
          heading: 'Who we are',
          body: 'To be completed: the legal name, ABN and contact details of the operator of Roadside Rooms.',
        },
        {
          heading: 'What the service does',
          body: 'To be completed: Roadside Rooms lets travellers find roadside accommodation and reserve a room. Reservations are made with the property; payment is made to the property on arrival.',
        },
        {
          heading: 'Bookings and cancellation',
          body: 'To be completed: how a reservation is confirmed, what the smart-lock code covers, check-in and check-out times, and how and when a reservation can be cancelled.',
        },
        {
          heading: 'Your responsibilities',
          body: 'To be completed: accurate guest details, photo ID at check-in, and conduct at the property.',
        },
        {
          heading: 'Data we collect',
          body: 'To be completed: see the Privacy Policy for what is collected and why.',
        },
        {
          heading: 'Contact',
          body: 'To be completed: how to reach the operator about these terms.',
        },
      ]}
    />
  );
}
