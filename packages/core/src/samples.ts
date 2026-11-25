// Realistic but entirely FAKE sample cases used by the web app, the extension and the tests.
// No real person, ID or account is referenced.

export interface SampleCase {
  id: string;
  label: string;
  role: string;
  task: string;
  text: string;
}

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 'hr',
    label: 'HR complaint',
    role: 'HR manager',
    task: 'Draft a formal, empathetic reply to the employee and list the next steps under the Moroccan Labour Code.',
    text: `Subject: Complaint from Youssef Benali (Logistics, Casablanca site)

Youssef Benali, CIN BE 784512, called me on +212 661 23 45 67 yesterday. He says his manager Karim Tazi refused to pay his overtime for March (about 4 800 MAD) and publicly mocked his sick leave after his diabetes diagnosis.

Mr Benali has a medical certificate from Clinique Al Amal dated 12/03/2026. He wants the overtime paid to his account RIB 011 780 0000123456789012 34 and asks that the matter stay confidential. His email is y.benali.work@gmail.com and he lives at 27 Rue Ibn Batouta, 20250 Casablanca.

Benali says he is ready to meet HR on Monday.`,
  },
  {
    id: 'lawyer',
    label: 'Lawyer client note',
    role: 'Lawyer',
    task: 'Summarize this note in 3 bullet points.',
    text: `Client meeting note, Dossier n° 2026/0418

Client: Fatima Zahra El Idrissi (CIN AB123456), director of Argan Sud SARL. She is in a dispute with her former partner Omar Chraibi over 1 250 000 MAD transferred to IBAN MA64 0115 1900 0001 2345 6789 0123 without board approval.

Mrs El Idrissi can be reached at 06 12 34 56 78 or fz.elidrissi@argansud.ma. She wants to know if she can recover the funds before the hearing at the Commercial Court of Casablanca. Omar Chraibi's lawyer has not answered our letter.`,
  },
  {
    id: 'patient',
    label: 'Patient referral',
    role: 'Doctor',
    task: 'Translate this referral letter into French.',
    text: `Dear Dr Laila Bennani,

I am referring my patient Amina Ouazzani, born 04/09/1987, CNSS 123456789, for a cardiology review. She was treated for hypertension since 2021 and reports chest pain and migraines over the last two weeks. Her current treatment is amlodipine 5 mg.

Mrs Ouazzani lives at Residence Al Andalous, apt 14, Rabat, and her phone is +212 7 00 11 22 33. Please contact her husband Hamza Ouazzani if she is unreachable.

Kind regards,
Dr Mehdi Alaoui`,
  },
];

/** Default team policy used before Firestore loads (and for signed-out users). */
export const DEFAULT_CUSTOM_TERMS = ['Dossier n°', 'Benali'];
