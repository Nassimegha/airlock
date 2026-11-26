// Realistic but entirely FAKE sample cases used by the web app, the extension and the tests.
// Every person, company and number is invented. Numbers use reserved or test ranges where they
// exist: US 555-01xx phones, Ofcom 07700 900xxx drama numbers, the SSA-voided SSN 219-09-9999,
// the HMRC-style example NI number, the standard example IBAN NL91 ABNA 0417 1643 00, and
// example.com / example.net / example.org addresses.

export interface SampleCase {
  id: string;
  label: string;
  role: string;
  task: string;
  text: string;
}

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 'clinic',
    label: 'US clinic referral',
    role: 'Doctor',
    task: 'Summarize this referral in 3 bullet points.',
    text: `Referral: Lakeside Family Clinic to Northshore Cardiology Associates

Patient: Emily Carter, DOB 03/14/1985, SSN 219-09-9999
Insurance: BlueRiver Health Insurance, Member ID: XJH-4471-2290
Phone (312) 555-0147, email emily.carter.home@example.com
Address: 1842 Maple Avenue, Apt 3B, Evanston, IL 60201

Ms Carter was diagnosed with type 2 diabetes in 2019 and has had chest pain on exertion for three weeks. She takes metformin 500 mg twice daily. Her resting ECG on 11/02/2026 was normal.

Emergency contact: her sister Laura Mitchell, (312) 555-0198.

Please see Ms Carter within two weeks.
Dr. Sarah Whitfield, MD`,
  },
  {
    id: 'hr',
    label: 'UK HR grievance',
    role: 'HR manager',
    task: 'Draft a formal, empathetic reply and list the next steps under UK employment law.',
    text: `Subject: Formal grievance from Oliver Bennett (Warehouse team, Leeds site)

Oliver Bennett, National Insurance number AB 12 34 56 C, phoned HR on 07700 900123 on Monday. He says his line manager, Rachel Hughes, refused to approve 36 hours of overtime for October (about £1,240) and made remarks about his sick leave after an anxiety disorder diagnosis.

Mr Bennett has a fit note from Kirkstall Medical Centre dated 02/10/2026. He asks for the back pay to go to sort code 20-45-77, account 41022389, and for the matter to stay confidential. His email is oliver.bennett@example.net and he lives at 14 Cavendish Road, Leeds LS6 2HQ.

Bennett can meet HR on Thursday.`,
  },
  {
    id: 'legal',
    label: 'EU law-firm memo',
    role: 'Lawyer',
    task: 'Translate this memo into French.',
    text: `Memo: Case No. 2026-CV-0418 (Project Falcon)

Client: Pieter van der Berg, managing director of Van der Berg Logistics B.V. (VAT NL123456789B01).
On 14 March 2026 he transferred EUR 1,250,000 from IBAN NL91 ABNA 0417 1643 00 to Costa Verde Importaciones S.L., whose director is Maria de la Cruz.

Mr van der Berg says the board approved the transfer; Ms de la Cruz disputes it and has stopped all deliveries. He can be reached at +31 6 1234 5678 or p.vanderberg@example.org.

Next step: file the claim before the hearing in Rotterdam. Keep everything about Project Falcon confidential.`,
  },
];

/** Default team terms used before Firestore loads (and for signed-out users). */
export const DEFAULT_CUSTOM_TERMS = ['Project Falcon', 'Case No.'];
