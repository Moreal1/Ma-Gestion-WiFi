/**
 * Copie exacte et fidèle des données du classeur officiel
 * « Suivi_Abonnements_WiFi_Officiel.xlsx » (3 feuilles métier : Abonnés, Suivi Mensuel, Résumé).
 * Aucune donnée n'est inventée ou altérée.
 */

export const OFFICIAL_EXCEL_FILENAME = "Suivi_Abonnements_WiFi_Officiel.xlsx";

export const OFFICIAL_MONTH_HEADERS = [
  "Sept-25",
  "Oct-25",
  "Nov-25",
  "Déc-25",
  "Janv-26",
  "Févr-26",
  "Mars-26",
  "Avr-26",
  "Mai-26",
  "Juin-26",
  "Juil-26",
  "Août-26",
  "Sept-26",
  "Oct-26",
  "Nov-26",
  "Déc-26",
] as const;

export const OFFICIAL_MONTH_KEYS = [
  "2025-09",
  "2025-10",
  "2025-11",
  "2025-12",
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
  "2026-06",
  "2026-07",
  "2026-08",
  "2026-09",
  "2026-10",
  "2026-11",
  "2026-12",
] as const;

export interface OfficialAbonneRow {
  numero: number;
  nom: string;
  type: "Maison" | "Routeur partagé";
  dateDebut: string; // DD/MM/YYYY
  jourPaiement: number;
  montantMensuel: number;
  statut: "Actif" | "Suspendu";
  adresseIpWan: string;
}

export interface OfficialSuiviRow {
  numero: number;
  nom: string;
  type: "Maison" | "Routeur partagé";
  montantMensuel: number;
  dateDebut: string; // DD/MM/YYYY
  statutsParMois: Record<string, string>; // key: YYYY-MM -> "Payé" | "Non payé" | "En retard" | "N/A" | ""
  totalDuFeuille: number;
  totalPayeFeuille: number;
  resteAPayerFeuille: number;
  etatFeuille: string;
  hasFormulaBug?: boolean;
}

export interface OfficialResumeRow {
  mois: string;
  billingMonth: string;
  montantAttendu: number;
  montantEncaisse: number;
  resteAPercevoir: number;
  tauxRecouvrement: number;
}

export const OFFICIAL_ABONNES: OfficialAbonneRow[] = [
  { numero: 1, nom: "Maison 1 - Gueye_Family", type: "Maison", dateDebut: "09/09/2025", jourPaiement: 9, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.6" },
  { numero: 2, nom: "Maison 2 - Beug_Fallou", type: "Maison", dateDebut: "14/09/2025", jourPaiement: 14, montantMensuel: 10000, statut: "Suspendu", adresseIpWan: "192.168.1.7" },
  { numero: 3, nom: "Maison 3 - Diop_Family", type: "Maison", dateDebut: "28/09/2025", jourPaiement: 28, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.3" },
  { numero: 4, nom: "Maison 4 - Fall_Family", type: "Maison", dateDebut: "07/11/2025", jourPaiement: 7, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.4" },
  { numero: 5, nom: "Maison 5 - Ciss_Family2", type: "Maison", dateDebut: "16/01/2026", jourPaiement: 16, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.8" },
  { numero: 6, nom: "Maison 6 - Ndiaye_Family", type: "Maison", dateDebut: "20/03/2026", jourPaiement: 20, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.221" },
  { numero: 7, nom: "Maison 7 - Ciss_Family", type: "Maison", dateDebut: "04/04/2026", jourPaiement: 4, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.5" },
  { numero: 8, nom: "Maison 8 - Niang_Family", type: "Maison", dateDebut: "03/05/2026", jourPaiement: 3, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.10" },
  { numero: 9, nom: "Maison 9 - Yade_Family", type: "Maison", dateDebut: "30/05/2026", jourPaiement: 30, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.9" },
  { numero: 10, nom: "Maison 10 - Bamba", type: "Maison", dateDebut: "05/06/2026", jourPaiement: 5, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.11" },
  { numero: 11, nom: "Maison 11 - Sall_Family", type: "Maison", dateDebut: "31/08/2026", jourPaiement: 1, montantMensuel: 10000, statut: "Actif", adresseIpWan: "192.168.1.12" },
  { numero: 12, nom: "Assane", type: "Routeur partagé", dateDebut: "01/09/2025", jourPaiement: 1, montantMensuel: 2000, statut: "Actif", adresseIpWan: "Routeur maison" },
  { numero: 13, nom: "Soeur Assane", type: "Routeur partagé", dateDebut: "01/09/2025", jourPaiement: 1, montantMensuel: 2000, statut: "Actif", adresseIpWan: "Routeur maison" },
  { numero: 14, nom: "L'autre chez Assane", type: "Routeur partagé", dateDebut: "01/09/2025", jourPaiement: 1, montantMensuel: 2000, statut: "Actif", adresseIpWan: "Routeur maison" },
  { numero: 15, nom: "Fary", type: "Routeur partagé", dateDebut: "01/09/2025", jourPaiement: 1, montantMensuel: 2500, statut: "Actif", adresseIpWan: "Diop Family" },
];

function mapMonths(values: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  OFFICIAL_MONTH_KEYS.forEach((k, idx) => {
    out[k] = values[idx] ?? "";
  });
  return out;
}

export const OFFICIAL_SUIVI_MENSUEL: OfficialSuiviRow[] = [
  {
    numero: 1,
    nom: "Maison 1 - Gueye_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "09/09/2025",
    statutsParMois: mapMonths(["Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", ""]),
    totalDuFeuille: 160000,
    totalPayeFeuille: 150000,
    resteAPayerFeuille: 10000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 2,
    nom: "Maison 2 - Beug_Fallou",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "14/09/2025",
    statutsParMois: mapMonths(["Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Non payé", "Payé", "Non payé", "Non payé", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A"]),
    totalDuFeuille: 100000,
    totalPayeFeuille: 70000,
    resteAPayerFeuille: 30000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 3,
    nom: "Maison 3 - Diop_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "28/09/2025",
    statutsParMois: mapMonths(["Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", ""]),
    totalDuFeuille: 160000,
    totalPayeFeuille: 150000,
    resteAPayerFeuille: 10000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 4,
    nom: "Maison 4 - Fall_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "07/11/2025",
    statutsParMois: mapMonths(["N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "", ""]),
    totalDuFeuille: 140000,
    totalPayeFeuille: 120000,
    resteAPayerFeuille: 20000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 5,
    nom: "Maison 5 - Ciss_Family2",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "16/01/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "", ""]),
    totalDuFeuille: 120000,
    totalPayeFeuille: 100000,
    resteAPayerFeuille: 20000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 6,
    nom: "Maison 6 - Ndiaye_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "20/03/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "", ""]),
    totalDuFeuille: 100000,
    totalPayeFeuille: 80000,
    resteAPayerFeuille: 20000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 7,
    nom: "Maison 7 - Ciss_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "04/04/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", ""]),
    totalDuFeuille: 90000,
    totalPayeFeuille: 80000,
    resteAPayerFeuille: 10000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 8,
    nom: "Maison 8 - Niang_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "03/05/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", ""]),
    totalDuFeuille: 80000,
    totalPayeFeuille: 70000,
    resteAPayerFeuille: 10000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 9,
    nom: "Maison 9 - Yade_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "30/05/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "", ""]),
    totalDuFeuille: 70000,
    totalPayeFeuille: 50000,
    resteAPayerFeuille: 20000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 10,
    nom: "Maison 10 - Bamba",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "05/06/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", ""]),
    totalDuFeuille: 70000,
    totalPayeFeuille: 60000,
    resteAPayerFeuille: 10000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 11,
    nom: "Maison 11 - Sall_Family",
    type: "Maison",
    montantMensuel: 10000,
    dateDebut: "31/08/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "", ""]),
    totalDuFeuille: 0, // Formule absente dans V15 de la feuille Excel !
    totalPayeFeuille: 20000,
    resteAPayerFeuille: 0, // Formule absente dans X15 de la feuille Excel !
    etatFeuille: "A jour",
    hasFormulaBug: true,
  },
  {
    numero: 12,
    nom: "Assane",
    type: "Routeur partagé",
    montantMensuel: 2000,
    dateDebut: "14/09/2025",
    statutsParMois: mapMonths(["N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Non payé", "N/A", "N/A", "N/A", "N/A", "N/A"]),
    totalDuFeuille: 20000,
    totalPayeFeuille: 18000,
    resteAPayerFeuille: 2000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 13,
    nom: "Soeur Assane",
    type: "Routeur partagé",
    montantMensuel: 2000,
    dateDebut: "01/11/2025",
    statutsParMois: mapMonths(["N/A", "N/A", "Payé", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Non payé", "Non payé", "N/A", "N/A", "N/A", "N/A"]),
    totalDuFeuille: 16000,
    totalPayeFeuille: 12000,
    resteAPayerFeuille: 4000,
    etatFeuille: "Impayé en cours",
  },
  {
    numero: 14,
    nom: "L'autre chez Assane",
    type: "Routeur partagé",
    montantMensuel: 2000,
    dateDebut: "01/02/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "Payé", "N/A", "N/A", "N/A", "N/A"]),
    totalDuFeuille: 14000,
    totalPayeFeuille: 14000,
    resteAPayerFeuille: 0,
    etatFeuille: "A jour",
  },
  {
    numero: 15,
    nom: "Fary",
    type: "Routeur partagé",
    montantMensuel: 2500,
    dateDebut: "01/05/2026",
    statutsParMois: mapMonths(["N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "N/A", "Payé", "Payé", "Payé", "Non payé", "En retard", "Payé", "Payé", ""]),
    totalDuFeuille: 20000,
    totalPayeFeuille: 12500,
    resteAPayerFeuille: 7500,
    etatFeuille: "Impayé en cours",
  },
];

export const OFFICIAL_RESUME: OfficialResumeRow[] = [
  { mois: "Sept-25", billingMonth: "2025-09", montantAttendu: 30000, montantEncaisse: 30000, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Oct-25", billingMonth: "2025-10", montantAttendu: 32000, montantEncaisse: 32000, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Nov-25", billingMonth: "2025-11", montantAttendu: 44000, montantEncaisse: 44000, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Déc-25", billingMonth: "2025-12", montantAttendu: 42000, montantEncaisse: 42000, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Janv-26", billingMonth: "2026-01", montantAttendu: 52000, montantEncaisse: 52000, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Févr-26", billingMonth: "2026-02", montantAttendu: 56000, montantEncaisse: 56000, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Mars-26", billingMonth: "2026-03", montantAttendu: 66000, montantEncaisse: 56000, resteAPercevoir: 10000, tauxRecouvrement: 85 },
  { mois: "Avr-26", billingMonth: "2026-04", montantAttendu: 76000, montantEncaisse: 76000, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Mai-26", billingMonth: "2026-05", montantAttendu: 88500, montantEncaisse: 78500, resteAPercevoir: 10000, tauxRecouvrement: 89 },
  { mois: "Juin-26", billingMonth: "2026-06", montantAttendu: 108500, montantEncaisse: 98500, resteAPercevoir: 10000, tauxRecouvrement: 91 },
  { mois: "Juil-26", billingMonth: "2026-07", montantAttendu: 98500, montantEncaisse: 94500, resteAPercevoir: 4000, tauxRecouvrement: 96 },
  { mois: "Août-26", billingMonth: "2026-08", montantAttendu: 96500, montantEncaisse: 92000, resteAPercevoir: 4500, tauxRecouvrement: 95 },
  { mois: "Sept-26", billingMonth: "2026-09", montantAttendu: 102500, montantEncaisse: 100000, resteAPercevoir: 2500, tauxRecouvrement: 98 },
  { mois: "Oct-26", billingMonth: "2026-10", montantAttendu: 102500, montantEncaisse: 102500, resteAPercevoir: 0, tauxRecouvrement: 100 },
  { mois: "Nov-26", billingMonth: "2026-11", montantAttendu: 102500, montantEncaisse: 52500, resteAPercevoir: 50000, tauxRecouvrement: 51 },
  { mois: "Déc-26", billingMonth: "2026-12", montantAttendu: 102500, montantEncaisse: 0, resteAPercevoir: 102500, tauxRecouvrement: 0 },
];
